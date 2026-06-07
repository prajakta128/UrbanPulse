/* ============================================================
   api.js — All backend communication
   Single place to change BASE_URL if server moves
   ============================================================ */

const API = (() => {
  const BASE = window.location.origin; // works whether served from Flask or file://

  let _sse      = null;
  let _handlers = {};
  let _connected = false;

  // ── HTTP helpers ────────────────────────────────────────────
  async function get(path) {
    const r = await fetch(BASE + path);
    return r.json();
  }

  // ── SSE connection ──────────────────────────────────────────
  function connect() {
    if (_sse) return;
    _sse = new EventSource(BASE + '/events');

    _sse.addEventListener('init', e => {
      _connected = true;
      _emit('connected', JSON.parse(e.data));
    });

    _sse.addEventListener('signal_update', e => {
      _emit('signal_update', JSON.parse(e.data));
    });

    _sse.addEventListener('swarm_message', e => {
      _emit('swarm_message', JSON.parse(e.data));
    });

    _sse.addEventListener('emergency_preempt', e => {
      _emit('emergency_preempt', JSON.parse(e.data));
    });

    _sse.addEventListener('config_update', e => {
      _emit('config_update', JSON.parse(e.data));
    });

    _sse.onerror = () => {
      _connected = false;
      _emit('disconnected', {});
      // Reconnect in 3s
      _sse.close();
      _sse = null;
      setTimeout(connect, 3000);
    };
  }

  function on(event, fn) {
    if (!_handlers[event]) _handlers[event] = [];
    _handlers[event].push(fn);
  }

  function _emit(event, data) {
    (_handlers[event] || []).forEach(fn => fn(data));
  }

  // ── Fetch endpoints ─────────────────────────────────────────
  function getSignals()     { return get('/api/signals'); }
  function getGlobal()      { return get('/api/global'); }
  function getConfig()      { return get('/api/config_public'); }
  function getHistory()     { return get('/api/history'); }
  function getChain()       { return get('/api/chain'); }
  function getChainLength() { return get('/api/chain_length'); }
  function getMetrics()     { return get('/api/metrics'); }
  function getDistricts()   { return get('/api/districts'); }   // Task 14
  function getMLStats()     { return get('/api/ml_stats'); }

  return { connect, on, get, getSignals, getGlobal, getConfig, getHistory, getChain, getChainLength, getMetrics, getDistricts, getMLStats };
})();
