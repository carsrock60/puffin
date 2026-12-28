/* Puffin appearance contract — classic script loaded in <head> for no-flash theming.
 * Persists under localStorage["puffin.appearance.v1"] and drives:
 *   html.dark, html[data-accent], html[data-density], html[data-reduce-motion]
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'puffin.appearance.v1';
  var ACCENTS = ['lime', 'violet', 'emerald', 'rose', 'amber'];
  var THEMES = ['light', 'dark', 'system'];
  var DENSITIES = ['comfortable', 'compact'];
  var PAGE_COLORS = { light: '#fafafa', dark: '#0d0e10' };
  var DEFAULTS = Object.freeze({
    theme: 'light',
    accent: 'lime',
    density: 'comfortable',
    reduceMotion: false
  });

  var state = null;
  var boundDocuments = typeof WeakSet === 'function' ? new WeakSet() : null;
  var systemListenerBound = false;

  function safeStorage() {
    try {
      return global.localStorage || null;
    } catch (error) {
      return null;
    }
  }

  function sanitize(raw) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var theme = THEMES.indexOf(input.theme) !== -1 ? input.theme : DEFAULTS.theme;
    var accent = ACCENTS.indexOf(input.accent) !== -1 ? input.accent : DEFAULTS.accent;
    var density = DENSITIES.indexOf(input.density) !== -1 ? input.density : DEFAULTS.density;
    var reduceMotion = input.reduceMotion === true;
    return { theme: theme, accent: accent, density: density, reduceMotion: reduceMotion };
  }

  function load() {
    var storage = safeStorage();
    if (!storage) return sanitize(null);
    try {
      var text = storage.getItem(STORAGE_KEY);
      if (!text) return sanitize(null);
      return sanitize(JSON.parse(text));
    } catch (error) {
      return sanitize(null);
    }
  }

  function save(next) {
    var storage = safeStorage();
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      /* Storage may be full or blocked; appearance still applies for this session. */
    }
  }

  function systemPrefersDark() {
    try {
      return typeof global.matchMedia === 'function' &&
        global.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (error) {
      return false;
    }
  }

  function resolveTheme(theme) {
    if (theme === 'system') return systemPrefersDark() ? 'dark' : 'light';
    return theme === 'dark' ? 'dark' : 'light';
  }

  function updateThemeColor(isDark, doc) {
    if (!doc || typeof doc.querySelector !== 'function') return;
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    meta.setAttribute('content', isDark ? PAGE_COLORS.dark : PAGE_COLORS.light);
  }

  function announce(doc, message) {
    if (!doc) return;
    var status = doc.getElementById('appearance-status');
    if (!status) return;
    status.textContent = '';
    status.textContent = message;
  }

  function apply(next, options) {
    var doc = (options && options.document) || global.document;
    var resolved = sanitize(next);
    state = resolved;
    if (!doc || !doc.documentElement) return state;

    var isDark = resolveTheme(resolved.theme) === 'dark';
    var root = doc.documentElement;

    root.classList.toggle('dark', isDark);
    root.setAttribute('data-accent', resolved.accent);
    root.setAttribute('data-density', resolved.density);
    root.setAttribute('data-reduce-motion', resolved.reduceMotion ? 'true' : 'false');

    updateThemeColor(isDark, doc);
    syncControls(doc, resolved, isDark);

    if (options && options.announce && options.message) {
      announce(doc, options.message);
    }
    return state;
  }

  function syncControls(doc, current, isDark) {
    if (!doc) return;

    var toggle = doc.getElementById('theme-toggle');
    if (toggle) {
      toggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      toggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      toggle.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    }

    var radios = doc.querySelectorAll('[data-appearance-option]');
    for (var i = 0; i < radios.length; i += 1) {
      var radio = radios[i];
      var option = radio.getAttribute('data-appearance-option');
      var value = radio.value !== undefined ? radio.value : radio.getAttribute('value');
      if (option === 'theme') {
        radio.checked = value === current.theme;
      } else if (option === 'accent') {
        radio.checked = value === current.accent;
      } else if (option === 'density') {
        radio.checked = value === current.density;
      }
    }

    var motion = doc.getElementById('appearance-reduce-motion');
    if (motion && 'checked' in motion) {
      motion.checked = current.reduceMotion;
    }

    var hint = doc.getElementById('appearance-motion-hint');
    if (hint) {
      hint.textContent = current.reduceMotion
        ? 'Transitions and skeleton shimmer are off.'
        : 'Transitions follow your system setting.';
    }
  }

  function commit(patch, message) {
    var next = sanitize(Object.assign({}, state || load(), patch));
    save(next);
    return apply(next, { announce: true, message: message });
  }

  function setTheme(theme, options) {
    var value = THEMES.indexOf(theme) !== -1 ? theme : DEFAULTS.theme;
    var label = value === 'system' ? 'system' : value;
    return commit({ theme: value }, options && options.message ? options.message : 'Theme set to ' + label + '.');
  }

  function setAccent(accent, options) {
    var value = ACCENTS.indexOf(accent) !== -1 ? accent : DEFAULTS.accent;
    return commit({ accent: value }, options && options.message ? options.message : 'Accent set to ' + value + '.');
  }

  function setDensity(density, options) {
    var value = DENSITIES.indexOf(density) !== -1 ? density : DEFAULTS.density;
    return commit({ density: value }, options && options.message ? options.message : 'Density set to ' + value + '.');
  }

  function setReduceMotion(enabled, options) {
    var value = enabled === true;
    return commit(
      { reduceMotion: value },
      options && options.message ? options.message : value ? 'Reduced motion enabled.' : 'Reduced motion disabled.'
    );
  }

  function toggleTheme() {
    var current = state || load();
    var nextTheme = resolveTheme(current.theme) === 'dark' ? 'light' : 'dark';
    return setTheme(nextTheme);
  }

  function reset() {
    var next = sanitize(null);
    save(next);
    return apply(next, { announce: true, message: 'Appearance reset to defaults.' });
  }

  function bindControls(doc) {
    if (!doc) return;
    if (boundDocuments) {
      if (boundDocuments.has(doc)) return;
      boundDocuments.add(doc);
    } else if (doc.__puffinAppearanceBound) {
      return;
    } else {
      doc.__puffinAppearanceBound = true;
    }

    doc.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('#theme-toggle')) {
        toggleTheme();
        return;
      }
      if (target.closest('#appearance-reset')) {
        reset();
      }
    });

    doc.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) return;
      if (target.id === 'appearance-reduce-motion') {
        setReduceMotion(target.checked === true);
        return;
      }
      var option = target.getAttribute('data-appearance-option');
      if (!option) return;
      var value = target.value;
      if (option === 'theme') setTheme(value);
      else if (option === 'accent') setAccent(value);
      else if (option === 'density') setDensity(value);
    });

    if (!systemListenerBound && typeof global.matchMedia === 'function') {
      try {
        var query = global.matchMedia('(prefers-color-scheme: dark)');
        var onChange = function () {
          var current = state || load();
          if (current.theme === 'system') apply(current);
        };
        if (typeof query.addEventListener === 'function') query.addEventListener('change', onChange);
        else if (typeof query.addListener === 'function') query.addListener(onChange);
        systemListenerBound = true;
      } catch (error) {
        /* matchMedia is unavailable; system theme simply falls back to light. */
      }
    }
  }

  function init(options) {
    var doc = (options && options.document) || global.document;
    var next = load();
    var applied = apply(next, { document: doc });
    bindControls(doc);
    return applied;
  }

  function getState() {
    return state ? Object.assign({}, state) : load();
  }

  global.PuffinAppearance = {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULTS: DEFAULTS,
    ACCENTS: ACCENTS,
    THEMES: THEMES,
    DENSITIES: DENSITIES,
    PAGE_COLORS: PAGE_COLORS,
    load: load,
    save: save,
    sanitize: sanitize,
    resolveTheme: resolveTheme,
    apply: apply,
    init: init,
    getState: getState,
    setTheme: setTheme,
    setAccent: setAccent,
    setDensity: setDensity,
    setReduceMotion: setReduceMotion,
    toggleTheme: toggleTheme,
    reset: reset
  };

  /* Apply immediately when parsed in <head> so there is no theme flash. */
  if (global.document && global.document.documentElement) {
    if (global.document.readyState === 'loading') {
      apply(load());
      global.document.addEventListener(
        'DOMContentLoaded',
        function () {
          init();
        },
        { once: true }
      );
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
