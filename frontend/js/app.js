/* ============================================================
   app2.js — UrbanPulse Application Router
   Clean 2-page routing with light/dark theme support
   ============================================================ */

const APP = (() => {
  const PAGES = ['sim', 'dash', 'admin'];
  let current    = 'sim';
  let simReady   = false;
  let dashReady  = false;
  let darkMode   = false; // Default: light (professional default)

  function init() {
    // Restore theme preference
    try {
      const saved = localStorage.getItem('urbanpulse-theme');
      if (saved === 'dark') { darkMode = true; applyTheme(false); }
    } catch (e) {}

    // Route to hash or default
    const hash = window.location.hash.replace('#', '');
    showPage(PAGES.includes(hash) ? hash : 'sim', true);

    window.addEventListener('hashchange', () => {
      const p = window.location.hash.replace('#', '');
      if (PAGES.includes(p) && p !== current) showPage(p);
    });

    // Connect to backend SSE
    API.connect();

    API.on('connected', () => {
      document.getElementById('nav-status-text').textContent = 'System Active';
    });
    API.on('disconnected', () => {
      document.getElementById('nav-status-text').textContent = 'Reconnecting';
    });
  }

  function showPage(page, initial = false) {
    if (page === current && !initial) return;
    current = page;
    window.location.hash = page;

    document.querySelectorAll('.nav-tab').forEach(t =>
      t.classList.toggle('active', t.dataset.page === page)
    );
    document.querySelectorAll('.page[data-page]').forEach(el =>
      el.style.display = el.dataset.page === page ? '' : 'none'
    );

    if (page === 'sim'  && !simReady)  { simReady  = true; if (typeof SIM   !== 'undefined') SIM.init();   }
    if (page === 'dash' && !dashReady) { dashReady = true; if (typeof DASH  !== 'undefined') DASH.init();  }
    if (page === 'admin')              {                   if (typeof ADMIN !== 'undefined') ADMIN.init();  }
  }

  function toggleTheme() {
    darkMode = !darkMode;
    applyTheme(true);
    try { localStorage.setItem('urbanpulse-theme', darkMode ? 'dark' : 'light'); } catch (e) {}
    if (typeof DASH !== 'undefined' && typeof DASH.reTheme === 'function') DASH.reTheme();
  }

  function applyTheme(animate) {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    const sunIcon  = document.getElementById('theme-icon-sun');
    const moonIcon = document.getElementById('theme-icon-moon');
    if (sunIcon && moonIcon) {
      sunIcon.style.display  = darkMode ? '' : 'none';
      moonIcon.style.display = darkMode ? 'none' : '';
    }
  }

  return { init, showPage, toggleTheme };
})();

document.addEventListener('DOMContentLoaded', () => APP.init());
