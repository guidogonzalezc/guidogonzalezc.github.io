/**
 * Interactive dragon wing for the portfolio.
 *
 * A web version of the logic in the wing breakdown: finger chains, guides
 * halfway between neighbouring fingers, a surface through them and pins that
 * follow that surface. One value, `open` (0 folded, 1 open), drives everything.
 * It is drawn from scratch here; it is not an export of the Maya rig.
 */
(function () {
  'use strict';

  // Rig colours, sampled from the Maya viewport capture.
  const BLUE = '#0000ff', CYAN = '#64dcff', YELLOW = '#feff8c', GREEN = '#43ffa3';
  const NV = 18, NU = 14, NARM = 30, SIDES = 12;

  // Finger angles in degrees, measured from the forearm. Index 0 is the finger closest to the body.
  const FINGERS = [
    { open: 134, folded: 172, bend: [16, -12], length: 3.1, delay: .24 },
    { open: 56, folded: 167, bend: [10, -11], length: 3.8, delay: .16 },
    { open: 20, folded: 162, bend: [-8, -10], length: 5.4, delay: .08 },
    { open: -2, folded: 157, bend: [-13, -9], length: 6.1, delay: 0 }
  ];
  // The arm runs off the left edge towards the body; the skin only reaches the first part of the upper arm.
  const ELBOW = [-3.45, -.75, 0], UPPER = 9, FORE = 3.6, REACH = 2.3;

  const rad = d => d * Math.PI / 180;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const dir = (deg, lift) => [Math.cos(rad(deg)) * Math.cos(lift), Math.sin(rad(deg)) * Math.cos(lift), Math.sin(lift)];

  /** Returns the point at `t` (0 to 1) along an evenly sampled curve. */
  function at(curve, t) {
    const x = clamp(t, 0, 1) * (curve.length - 1), i = Math.min(curve.length - 2, Math.floor(x));
    return lerp(curve[i], curve[i + 1], x - i);
  }

  /**
   * Solves the skeleton for one opening value.
   * @param {number} open Opening, 0 folded to 1 open. A little overshoot is fine.
   * @param {number} flap Wing beat offset in radians.
   * @returns {{arm: number[][], edge: number[][], fingers: number[][][]}} Curves sampled from the wrist outwards.
   */
  function pose(open, flap) {
    const o = smooth(open) + Math.max(0, open - 1) * .6;
    const upper = dir(mix(-9, 11, o), 0), fore = mix(52, 8, o);
    const elbow = add(ELBOW, [mix(-.2, 0, o), mix(-.55, 0, o), 0]);
    const wrist = add(elbow, dir(fore, flap * .8), FORE);
    // Wrist to body, with the elbow rounded by a quadratic curve so the skin does not break there.
    const along = d => {
      const R = .9, a = lerp(elbow, wrist, R / FORE), b = add(elbow, upper, -R);
      if (d < FORE - R) return lerp(wrist, elbow, d / FORE);
      if (d > FORE + R) return add(elbow, upper, FORE - d);
      const t = (d - FORE + R) / (2 * R); return lerp(lerp(a, elbow, t), lerp(elbow, b, t), t);
    };
    const run = length => Array.from({ length: NARM + 1 }, (_, i) => along(i / NARM * length));
    const arm = run(FORE + UPPER), edge = run(FORE + REACH);
    const fingers = FINGERS.map((f, n) => {
      const own = smooth((open - f.delay) / (1 - .24)) + Math.max(0, open - 1) * .5;
      const angle = fore + mix(f.folded, f.open, own), bend = mix(f.bend[1], f.bend[0], own) + 62 * Math.sin(Math.PI * clamp(own, 0, 1));
      const layer = (1 - own) * (n - 1.5) * .07;
      let p = add(wrist, [0, 0, layer * 2]);
      const curve = [p];
      for (let i = 1; i <= NV; i++) {
        const t = i / NV;
        p = add(p, dir(angle + bend * (t - .3), layer + own * (.16 - .5 * t) + flap * (1 + t)), f.length / NV);
        curve.push(p);
      }
      return curve;
    });
    return { arm, edge, fingers };
  }

  const rest = pose(1, 0);
  const pairs = p => [[p.edge, p.fingers[0]], [p.fingers[0], p.fingers[1]], [p.fingers[1], p.fingers[2]], [p.fingers[2], p.fingers[3]]];
  const restPairs = pairs(rest);

  /**
   * Point on the membrane between two curves.
   * The skin keeps its open width, so any chord that gets shorter hangs as a fold.
   */
  function skin(pair, restPair, u, v) {
    const hang = 4 * u * (1 - u), t = v * (1 - .17 * hang);
    const a = at(pair[0], t), b = at(pair[1], t);
    const chord = len(sub(b, a)), full = len(sub(at(restPair[1], t), at(restPair[0], t)));
    const slack = Math.sqrt(Math.max(0, full * full - chord * chord));
    const s = Math.sin(Math.PI * u), depth = s * (slack * .2 + chord * .05 * t);
    return add(lerp(a, b, u), [depth * .1, -depth * .25, -depth]);
  }

  const VS = `attribute vec3 p;attribute vec3 n;attribute vec3 k;uniform vec4 cam;uniform vec4 lens;uniform vec2 shift;
    varying vec3 vn;varying vec3 vk;varying float vz;
    vec3 turn(vec3 q){q=vec3(q.x*cam.x+q.z*cam.y,q.y,q.z*cam.x-q.x*cam.y);return vec3(q.x,q.y*cam.z-q.z*cam.w,q.z*cam.z+q.y*cam.w);}
    void main(){vec3 q=turn(p);vn=turn(n);vk=k;vz=q.z;float w=lens.z-q.z;
      gl_Position=vec4((q.x*lens.x+shift.x*w),(q.y*lens.y+shift.y*w),(w-lens.z)*.08*w,w);}`;
  const FS = `precision mediump float;varying vec3 vn;varying vec3 vk;varying float vz;uniform float alpha;
    void main(){float bone=step(1.5,vk.z);vec3 n=normalize(vn);n*=mix(n.z<0.?-1.:1.,1.,bone);
      vec3 key=normalize(vec3(-.45,.75,.55)),fill=normalize(vec3(.8,-.2,.5));
      float d=max(0.,dot(n,key)),f=max(0.,dot(n,fill)),b=max(0.,dot(-n,key));
      float rim=pow(1.-clamp(abs(n.z),0.,1.),3.);
      float skin=.15+.58*d+.1*f+.2*b+.16*rim;
      float cord=1.-smoothstep(0.,.09,min(vk.x,1.-vk.x));
      float vein=pow(abs(sin(vk.x*18.8+sin(vk.y*7.)*.5)),24.)*.035;
      skin=skin*(1.-.22*cord)-vein+.05*smoothstep(.93,1.,vk.y);
      float body=.14+.66*d+.14*f+pow(max(0.,dot(reflect(-key,n),vec3(0.,0.,1.))),18.)*.16;
      float c=mix(skin,body,bone)+vz*.012;float a=mix(alpha,1.,bone);
      gl_FragColor=vec4(vec3(c)*a,a);}`;

  /** Compiles the shader pair, or returns null where WebGL fails. */
  function program(gl) {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s);
    }
    gl.linkProgram(pr);
    return gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
  }

  /**
   * Mounts a wing inside an element.
   * @param {HTMLElement} root Positioned container. Without WebGL it gets the class "still".
   * @param {Object} opts
   * @param {(open: number, dragging: boolean) => void} [opts.onChange] Called on every drawn frame.
   * @param {() => number[]} opts.frame Returns [half width, half height, x, y] of the scene to fit.
   * @param {number} [opts.start] Opening on load. @param {Object} [opts.layers] Visible layers.
   */
  window.createWing = function (root, opts) {
    const mesh = document.createElement('canvas'), curves = document.createElement('canvas');
    root.append(mesh, curves);
    const gl = mesh.getContext('webgl', { antialias: true, premultipliedAlpha: true }), ctx = curves.getContext('2d');
    const pr = gl && program(gl);
    if (!pr) { root.classList.add('still'); return null; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const layers = Object.assign({ skin: 1, rig: 1, guides: 0, surface: 0, pins: 1 }, opts.layers), shown = { ...layers };
    let target = opts.start ?? 1, open = calm.matches ? target : opts.from ?? target, speed = 0;
    let yaw = 0, tilt = 0, aimYaw = 0, aimTilt = 0, W = 1, H = 1, dpr = 1, raf = 0, last = 0, visible = true, dragging = false, clock = 0;

    // Static topology: four skin panels, four fingers, the arm and a thumb.
    const tubes = [...FINGERS.map((_, i) => ({ n: NV, r: t => mix(.1, .04, t) * (.86 + .5 * Math.exp(-(((t * 3 + .5) % 1 - .5) ** 2) * 46)) * (t > .97 ? .55 : 1), pick: p => p.fingers[i] })),
      { n: NARM, r: t => { const d = t * (FORE + UPPER); return .15 + .17 * Math.sin(Math.PI * clamp((d - .3) / 3, 0, 1)) ** 1.5 + .4 * smooth((d - 3.3) / 2.6) + .5 * smooth((d - 6) / 5); }, pick: p => p.arm },
      { n: 6, r: t => mix(.12, .015, t), pick: p => { const w = p.fingers[3][0], d = norm(sub(p.fingers[3][3], w)); return Array.from({ length: 7 }, (_, i) => add(w, [d[0] * .82 + d[1] * .35, d[1] * .82 - d[0] * .35, .3 - i * .05], i / 6 * .95)); } }];
    const count = 4 * (NU + 1) * (NV + 1) + tubes.reduce((s, t) => s + (t.n + 1) * SIDES, 0);
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), kind = new Float32Array(count * 3), index = [];
    let base = 0;
    for (let p = 0; p < 4; p++) {
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const k = base + j * (NU + 1) + i;
        kind.set([i / NU, j / NV, 1], k * 3);
        if (i < NU && j < NV) index.push(k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1);
      }
      base += (NU + 1) * (NV + 1);
    }
    const skinIndices = index.length;
    for (const t of tubes) {
      for (let j = 0; j <= t.n; j++) for (let i = 0; i < SIDES; i++) {
        const k = base + j * SIDES + i, q = base + j * SIDES + (i + 1) % SIDES;
        kind.set([0, 0, 2], k * 3);
        if (j < t.n) index.push(k, q, k + SIDES, q, q + SIDES, k + SIDES);
      }
      base += (t.n + 1) * SIDES;
    }
    gl.useProgram(pr);
    const buffer = (data, name) => {
      const b = gl.createBuffer(), a = gl.getAttribLocation(pr, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0);
      return b;
    };
    const posB = buffer(pos, 'p'), norB = buffer(nor, 'n'); buffer(kind, 'k');
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    const uni = n => gl.getUniformLocation(pr, n), U = { cam: uni('cam'), lens: uni('lens'), shift: uni('shift'), alpha: uni('alpha') };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    /** Rebuilds vertex positions and normals for the current pose. */
    function build(p) {
      const pp = pairs(p), row = NU + 1;
      let b = 0;
      pp.forEach((pair, n) => {
        for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) pos.set(skin(pair, restPairs[n], i / NU, j / NV), (b + j * row + i) * 3);
        const g = (i, j) => { const k = (b + clamp(j, 0, NV) * row + clamp(i, 0, NU)) * 3; return [pos[k], pos[k + 1], pos[k + 2]]; };
        for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
          const jj = Math.max(1, j);
          nor.set(norm(cross(sub(g(i + 1, jj), g(i - 1, jj)), sub(g(i, jj + 1), g(i, jj - 1)))), (b + j * row + i) * 3);
        }
        b += row * (NV + 1);
      });
      for (const t of tubes) {
        const c = t.pick(p);
        for (let j = 0; j <= t.n; j++) {
          const tan = norm(sub(c[Math.min(t.n, j + 1)], c[Math.max(0, j - 1)])), side = norm(cross(tan, [0, 0, 1])), up = cross(side, tan), r = t.r(j / t.n);
          for (let i = 0; i < SIDES; i++) {
            const a = i / SIDES * Math.PI * 2, n = add([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], up, Math.sin(a)), k = (b + j * SIDES + i) * 3;
            pos.set(add(c[j], n, r), k); nor.set(n, k);
          }
        }
        b += (t.n + 1) * SIDES;
      }
    }

    /** Draws control curves and construction layers over the mesh. */
    function drawCurves(p, px) {
      const dash = Math.max(1, W / 1500), line = (pts, close) => { ctx.beginPath(); pts.forEach((q, i) => { const s = px(q); i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }); if (close) ctx.closePath(); ctx.stroke(); };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineJoin = 'round';
      const pp = pairs(p), box = (a, b, r) => {
        const t = norm(sub(b, a)), s = norm(cross(t, [0, 0, 1])), u = cross(s, t), ring = c => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => add(add(c, s, x * r), u, y * r));
        const A = ring(a), B = ring(b); line(A, true); line(B, true); A.forEach((q, i) => line([q, B[i]]));
      };
      if (shown.surface > .01) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = dash; ctx.globalAlpha = shown.surface * .55;
        pp.forEach((pair, n) => {
          for (const u of [.25, .5, .75]) line(Array.from({ length: 13 }, (_, j) => skin(pair, restPairs[n], u, j / 12)));
          for (const v of [.2, .4, .6, .8, 1]) line(Array.from({ length: 13 }, (_, i) => skin(pair, restPairs[n], i / 12, v)));
        });
      }
      if (shown.guides > .01) {
        ctx.globalAlpha = shown.guides; ctx.strokeStyle = YELLOW; ctx.fillStyle = YELLOW;
        pp.forEach(pair => {
          ctx.lineWidth = dash * 2.2; line([.12, .34, .56, .78, 1].map(t => lerp(at(pair[0], t), at(pair[1], t), .5)));
          ctx.lineWidth = dash;
          for (const t of [.34, .56, .78, 1]) {
            const a = at(pair[0], t), b = at(pair[1], t), m = px(lerp(a, b, .5));
            ctx.setLineDash([4, 5]); line([a, b]); ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(m[0], m[1], 4 * dash, 0, 7); ctx.fill();
          }
        });
      }
      if (shown.rig > .01) {
        ctx.globalAlpha = shown.rig; ctx.strokeStyle = BLUE; ctx.lineWidth = dash * 1.5;
        p.fingers.forEach(f => { for (let s = 0; s < 3; s++) box(at(f, s / 3 + .012), at(f, (s + 1) / 3 - .012), mix(.15, .09, s / 2)); });
        const el = p.edge[Math.round(NARM * FORE / (FORE + REACH))], w = p.fingers[1][0], ax = norm(sub(p.arm[0], p.arm[2])), s = norm(cross(ax, [0, 0, 1])), u = cross(s, ax);
        line(Array.from({ length: 25 }, (_, i) => add(add(el, s, Math.cos(i / 12 * Math.PI) * .5), u, Math.sin(i / 12 * Math.PI) * .5)));
        ctx.strokeStyle = dragging ? GREEN : BLUE; ctx.lineWidth = dash * (dragging ? 2.6 : 1.9);
        box(add(w, ax, -.3), add(w, ax, .3), .32);
      }
      if (shown.pins > .01) {
        ctx.globalAlpha = shown.pins; ctx.strokeStyle = CYAN; ctx.lineWidth = dash * 1.4;
        pp.forEach((pair, n) => [.42, .64, .86].forEach(v => {
          const c = skin(pair, restPairs[n], .5, v), e = .02, n3 = norm(cross(sub(skin(pair, restPairs[n], .5 + e, v), c), sub(skin(pair, restPairs[n], .5, v + e), c)));
          const up = norm(add([0, 1, 0], n3, .35 * Math.sign(n3[2] || 1))), s = norm(cross(up, [.15, 0, 1])), m = add(c, up, .3), r = .1;
          line([c, add(c, up, .2)]);
          line([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => add(add(m, s, x * r), up, y * r)), true);
        }));
      }
      ctx.globalAlpha = 1;
    }

    /** Draws one frame and schedules the next while something moves. */
    function draw(now) {
      raf = 0;
      const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
      if (calm.matches) { open = target; speed = 0; Object.assign(shown, layers); yaw = tilt = 0; }
      else {
        speed += ((target - open) * 46 - speed * 10.5) * dt; open = clamp(open + speed * dt, 0, 1.12);
        for (const k in layers) shown[k] += (layers[k] - shown[k]) * Math.min(1, dt * 7);
        yaw += (aimYaw - yaw) * dt * 4; tilt += (aimTilt - tilt) * dt * 4; clock += dt;
      }
      const flap = calm.matches ? 0 : Math.sin(clock * 1.15) * .035 * smooth(open), p = pose(open, flap); build(p);
      const [hw, hh, cx, cy] = opts.frame(W, H), dist = 17, half = Math.max(hh, hw * H / W), ly = dist / half, lx = ly * H / W;
      const cy1 = Math.cos(-.2 + yaw), sy1 = Math.sin(-.2 + yaw), cx1 = Math.cos(.22 + tilt), sx1 = Math.sin(.22 + tilt), sx = -cx / dist * lx, sy = -cy / dist * ly;
      gl.viewport(0, 0, mesh.width, mesh.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(U.cam, cy1, sy1, cx1, sx1); gl.uniform4f(U.lens, lx, ly, dist, 0); gl.uniform2f(U.shift, sx, sy); gl.uniform1f(U.alpha, shown.skin);
      gl.bindBuffer(gl.ARRAY_BUFFER, posB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, norB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nor);
      gl.drawElements(gl.TRIANGLES, index.length - skinIndices, gl.UNSIGNED_SHORT, skinIndices * 2);
      if (shown.skin > .01) gl.drawElements(gl.TRIANGLES, skinIndices, gl.UNSIGNED_SHORT, 0);
      drawCurves(p, q => {
        const x = q[0] * cy1 + q[2] * sy1, z0 = q[2] * cy1 - q[0] * sy1, y = q[1] * cx1 - z0 * sx1, w = dist - (z0 * cx1 + q[1] * sx1);
        return [(x * lx / w + sx + 1) * W / 2, (1 - (y * ly / w + sy)) * H / 2];
      });
      opts.onChange?.(clamp(open, 0, 1.05), dragging);
      if (!calm.matches) wake();
    }
    const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw); };

    new ResizeObserver(() => {
      W = root.clientWidth || 1; H = root.clientHeight || 1; dpr = Math.min(2, devicePixelRatio || 1);
      for (const c of [mesh, curves]) { c.width = W * dpr; c.height = H * dpr; }
      wake();
    }).observe(root);
    new IntersectionObserver(e => { visible = e[0].isIntersecting; last = performance.now(); wake(); }).observe(root);
    document.addEventListener('visibilitychange', () => { last = performance.now(); wake(); });
    calm.addEventListener('change', wake);

    // Dragging sideways opens or folds the wing; vertical swipes still scroll the page.
    let grab = null;
    root.addEventListener('pointerdown', e => { if (e.button) return; grab = [e.clientX, target]; dragging = true; root.setPointerCapture(e.pointerId); wake(); });
    root.addEventListener('pointermove', e => {
      const r = root.getBoundingClientRect();
      if (e.pointerType === 'mouse') { aimYaw = ((e.clientX - r.left) / r.width - .5) * .32; aimTilt = ((e.clientY - r.top) / r.height - .5) * .2; }
      if (grab) { target = clamp(grab[1] + (e.clientX - grab[0]) / Math.min(r.width, 900) * 1.5, 0, 1); opts.onTarget?.(target); wake(); }
    });
    for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, () => { grab = null; dragging = false; wake(); });
    root.addEventListener('pointerleave', () => { aimYaw = aimTilt = 0; });

    return {
      /** Sets the opening the wing moves to, 0 to 1. */
      setOpen(value) { target = clamp(value, 0, 1); wake(); },
      /** Fades layers in or out: skin, rig, guides, surface, pins (0 to 1). */
      setLayers(next) { Object.assign(layers, next); wake(); }
    };
  };
})();
