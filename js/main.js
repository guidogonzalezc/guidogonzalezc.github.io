// Shared navigation, featured backgrounds, scroll reveals and language links.
(function () {
  'use strict';
  var root = document.documentElement;
  root.setAttribute('data-theme', 'black');
  var motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  function syncMotion() {
    root.classList.toggle('motion-enabled', !motionPreference.matches);
  }
  syncMotion();
  motionPreference.addEventListener('change', syncMotion);

  // Collapse only after the menu button is available, keeping no-JS navigation usable.
  document.querySelectorAll('.nav').forEach(function (nav, index) {
    var links = nav.querySelector('.nav-links');
    if (!links) return;
    links.id = links.id || 'navigation-' + index;
    var button = document.createElement('button');
    button.className = 'nav-menu';
    button.type = 'button';
    var menuName = root.lang === 'es' || root.lang === 'ca' ? 'Menú' : 'Menu';
    var closeName = root.lang === 'es' ? 'Cerrar' : root.lang === 'ca' ? 'Tanca' : 'Close';
    button.textContent = menuName + ' +';
    button.setAttribute('aria-controls', links.id);
    button.setAttribute('aria-expanded', 'false');
    nav.insertBefore(button, links);
    function closeMenu() {
      links.classList.remove('is-open');
      button.setAttribute('aria-expanded', 'false');
      button.textContent = menuName + ' +';
    }
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') !== 'true';
      links.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? closeName + ' −' : menuName + ' +';
    });
    links.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });
    nav.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        button.focus();
      }
    });
  });
  root.classList.add('menu-ready');
  // Preserve the current section when switching between static language pages.
  var locale = (window.location.pathname.match(/^\/(es|ca)(?:\/|$)/) || [null, 'en'])[1];
  var languageLinks = document.querySelectorAll('.language-switch [data-locale]');
  function syncLanguageLinks() {
    languageLinks.forEach(function (link) {
      var lang = link.getAttribute('data-locale');
      var prefix = lang === 'en' ? '/' : '/' + lang + '/';
      link.setAttribute('href', prefix + (window.location.hash || ''));
      if (lang === locale) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }
  if (languageLinks.length) {
    syncLanguageLinks();
    window.addEventListener('hashchange', syncLanguageLinks);
  }

  /**
   * Remembers the homepage language, so the English-only articles link back to it.
   * Storage can be unavailable (private mode); the links then keep their English address.
   */
  function syncArticleLinks() {
    try {
      if (languageLinks.length) {
        localStorage.setItem('gg-locale', locale);
        return;
      }
      var saved = localStorage.getItem('gg-locale');
      if (saved !== 'es' && saved !== 'ca') return;
      document.querySelectorAll('a[href^="../index.html"]').forEach(function (link) {
        link.setAttribute('href', '/' + saved + '/' + link.hash);
      });
    } catch (error) { /* Keep the default links. */ }
  }
  syncArticleLinks();


  function initSceneRotation(controls) {
    var scenes = Array.from(document.querySelectorAll('[data-scene]'));
    var markers = Array.from(controls.querySelectorAll('[data-slide]'));
    var rotationControl = controls.querySelector('.scene-autoplay');
    var credit = document.querySelector('.scene-credit');
    var category = document.querySelector('#scene-category');
    var title = document.querySelector('#scene-title');
    var pauseLabel = rotationControl.getAttribute('aria-label');
    var currentScene = 0;
    var sceneTimer;
    var pendingScene;
    var scenePaused = motionPreference.matches;

    // Inactive images stay inert until selected. Wait for decoding before the crossfade.
    async function showScene(selected, automatic) {
      var scene = scenes[selected];
      var request = { automatic: automatic };
      pendingScene = request;
      clearTimeout(sceneTimer);

      var template = scene.querySelector('template');
      if (template) {
        template.replaceWith(template.content.cloneNode(true));
        scene.hidden = false;
      }
      var image = scene.querySelector('img');
      var ready = true;
      try {
        await image.decode();
      } catch {
        ready = false;
      }
      if (pendingScene !== request) return;
      pendingScene = null;

      if (ready) {
        scenes[currentScene].classList.remove('is-active');
        markers[currentScene].setAttribute('aria-pressed', 'false');
        scene.classList.add('is-active');
        markers[selected].setAttribute('aria-pressed', 'true');
        currentScene = selected;

        var url = new URL(credit.href);
        url.searchParams.set('t', scene.dataset.time);
        credit.href = url.href;
        category.textContent = scene.dataset.category;
        title.textContent = scene.dataset.title;
      }
      scheduleScene();
    }

    function scheduleScene() {
      clearTimeout(sceneTimer);
      if (scenePaused || document.hidden) {
        if (pendingScene && pendingScene.automatic) pendingScene = null;
        return;
      }
      if (pendingScene) return;
      sceneTimer = setTimeout(function () {
        showScene((currentScene + 1) % scenes.length, true);
      }, 10000);
    }

    function updateRotationControl() {
      var label = scenePaused ? rotationControl.dataset.resumeLabel : pauseLabel;
      rotationControl.textContent = scenePaused ? '▷' : 'Ⅱ';
      rotationControl.setAttribute('aria-label', label);
      rotationControl.title = label;
      scheduleScene();
    }

    function pauseOnKeyboardFocus(event) {
      if (!scenePaused && event.target.matches(':focus-visible')) {
        scenePaused = true;
        updateRotationControl();
      }
    }

    controls.addEventListener('focusin', pauseOnKeyboardFocus);
    credit.addEventListener('focusin', pauseOnKeyboardFocus);
    rotationControl.addEventListener('click', function () {
      scenePaused = !scenePaused;
      updateRotationControl();
    });
    document.addEventListener('visibilitychange', scheduleScene);
    motionPreference.addEventListener('change', function () {
      if (motionPreference.matches) {
        scenePaused = true;
        updateRotationControl();
      }
    });
    markers.forEach(function (button) {
      button.addEventListener('click', function () {
        showScene(Number(button.dataset.slide), false);
      });
    });
    root.classList.add('scenes-ready');
    controls.hidden = false;
    updateRotationControl();
  }

  var sceneControls = document.querySelector('.scene-controls');
  if (sceneControls) initSceneRotation(sceneControls);

  var reelPlay = document.querySelector('.reel-play');
  if (reelPlay) {
    var reel = reelPlay.closest('.reel');
    reelPlay.hidden = false;
    reelPlay.addEventListener('click', function () {
      var player = reel.querySelector('template').content.firstElementChild.cloneNode(true);
      reel.replaceChildren(player);
      player.focus();
    });
  }

  // One frame per scroll update; no continuously running animation loop.
  var hero = document.querySelector('.cinema-hero, .case-hero');
  var homeNav = document.querySelector('.home-nav');
  var chapterLinks = Array.from(document.querySelectorAll('.case-toc nav a'));
  var chapters = chapterLinks.map(function (link) { return document.querySelector(link.getAttribute('href')); });
  var scrollFrame = 0;
  function updateScroll() {
    scrollFrame = 0;
    if (homeNav) {
      var distance = root.scrollHeight - window.innerHeight;
      homeNav.style.setProperty('--read-progress', distance > 0 ? Math.min(1, window.scrollY / distance) : 0);
      homeNav.classList.toggle('is-scrolled', window.scrollY > 40);
    }
    if (hero) {
      var offset = !motionPreference.matches && finePointer.matches && window.innerWidth > 700 ? Math.min(window.scrollY, hero.offsetHeight) * 0.075 : 0;
      hero.style.setProperty('--hero-offset', offset + 'px');
    }
    if (chapters.length) {
      var current = -1;
      chapters.forEach(function (chapter, index) {
        if (chapter && chapter.getBoundingClientRect().top <= 180) current = index;
      });
      chapterLinks.forEach(function (link, index) {
        if (index === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
  }
  function requestScrollUpdate() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
  }
  if (hero || homeNav) {
    window.addEventListener('scroll', requestScrollUpdate, { passive: true });
    window.addEventListener('resize', requestScrollUpdate, { passive: true });
    motionPreference.addEventListener('change', requestScrollUpdate);
    finePointer.addEventListener('change', requestScrollUpdate);
    updateScroll();
  }

  // A restrained light follows the pointer within project images on desktop.
  document.querySelectorAll('.project-image').forEach(function (image) {
    var pointerFrame = 0;
    var pointerX = 0;
    var pointerY = 0;
    image.addEventListener('pointermove', function (event) {
      if (motionPreference.matches || !finePointer.matches) return;
      var bounds = image.getBoundingClientRect();
      pointerX = (event.clientX - bounds.left) / bounds.width * 100;
      pointerY = (event.clientY - bounds.top) / bounds.height * 100;
      if (!pointerFrame) {
        pointerFrame = requestAnimationFrame(function () {
          pointerFrame = 0;
          image.style.setProperty('--light-x', pointerX + '%');
          image.style.setProperty('--light-y', pointerY + '%');
        });
      }
    });
    image.addEventListener('pointerleave', function () {
      cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
    });
  });

  document.querySelectorAll('.discipline-grid, .project-grid, .more-projects-grid, .experience-list, .cv-details, .notes-section, .case-summary-grid').forEach(function (group) {
    group.querySelectorAll('.reveal').forEach(function (element, index) {
      element.style.setProperty('--reveal-delay', Math.min(index * 90, 270) + 'ms');
    });
  });
  var reducedMotion = motionPreference.matches;
  if ('IntersectionObserver' in window && !reducedMotion) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('shown');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.04 });
    document.querySelectorAll('.reveal').forEach(function (element) {
      // Very tall article blocks must also reveal on small screens.
      observer.observe(element);
    });
    root.classList.add('motion-ready');
  }
})();
