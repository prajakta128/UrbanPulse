/* ============================================================
   admin.js — UrbanPulse Admin Control Panel
   Fix 1: Session token exchange — secret entered once, token
          used for all subsequent admin API calls.
   Fix 2: All protected fetch() calls include X-Admin-Token.
   ============================================================ */

const ADMIN = (() => {
  let initialized  = false;
  let _adminToken  = '';       // in-memory session token from /api/admin/token
  let _authed      = false;    // true once token has been verified

  const NODES = [
    { id: 'signal1', label: 'N-01', loc: 'Main St & 1st Ave' },
    { id: 'signal2', label: 'N-02', loc: 'Main St & 3rd Ave' },
    { id: 'signal3', label: 'N-03', loc: 'Main St & 5th Ave' },
    { id: 'signal4', label: 'N-04', loc: 'Park Blvd & 1st Ave' },
    { id: 'signal5', label: 'N-05', loc: 'Park Blvd & 3rd Ave' },
    { id: 'signal6', label: 'N-06', loc: 'Park Blvd & 5th Ave' },
  ];

  const pausedNodes = new Set();

  /* ── Auth headers for every protected call ── */
  function authHeaders(extra = {}) {
    return {
      'Content-Type':  'application/json',
      'X-Admin-Token': _adminToken,
      ...extra,
    };
  }

  /* ── Init ── */
  function init() {
    if (initialized) return;
    initialized = true;
    buildLoginOverlay();
    buildNodeGrid();

    API.on('config_update', (cfg) => {
      if (cfg.neighbor_influence_weight !== undefined)
        syncSlider('adm-neighbor-weight', 'adm-nw-val', cfg.neighbor_influence_weight, v => parseFloat(v).toFixed(2));
      if (cfg.decision_interval_seconds !== undefined)
        syncSlider('adm-decision-int', 'adm-di-val', cfg.decision_interval_seconds, v => v + 's');
      if (cfg.max_neighbor_adjustment_seconds !== undefined)
        syncSlider('adm-max-adj', 'adm-ma-val', cfg.max_neighbor_adjustment_seconds, v => v + 's');
    });
  }

  /* ── Login overlay — shown until token is obtained ── */
  function buildLoginOverlay() {
    const overlay = document.getElementById('admin-login-overlay');
    if (!overlay) return;

    // Try restoring token from sessionStorage (survives tab refresh, not browser close)
    const saved = sessionStorage.getItem('urbanpulse_admin_token');
    if (saved) {
      _adminToken = saved;
      _authed = true;
      overlay.style.display = 'none';
      loadCurrentConfig();
      return;
    }
    overlay.style.display = 'flex';
  }

  /* ── Exchange secret for session token ── */
  async function login() {
    const input = document.getElementById('admin-secret-input');
    const secret = input ? input.value.trim() : '';
    if (!secret) { toast('Enter the admin secret'); return; }

    const btn = document.getElementById('admin-login-btn');
    if (btn) { btn.textContent = 'Verifying…'; btn.disabled = true; }

    try {
      const res = await fetch('/api/admin/token', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ secret }),
      });
      const data = await res.json();
      if (res.ok && data.token) {
        _adminToken = data.token;
        _authed     = true;
        sessionStorage.setItem('urbanpulse_admin_token', _adminToken);
        const overlay = document.getElementById('admin-login-overlay');
        if (overlay) overlay.style.display = 'none';
        if (input)   input.value = '';   // clear secret from DOM immediately
        toast('✓ Authenticated — session valid for 8 hours');
        loadCurrentConfig();
      } else {
        toast('✗ Wrong secret — try again');
        if (btn) { btn.textContent = 'Sign in'; btn.disabled = false; }
      }
    } catch (e) {
      toast('⚠ Could not reach backend');
      if (btn) { btn.textContent = 'Sign in'; btn.disabled = false; }
    }
  }

  function logout() {
    _adminToken = '';
    _authed     = false;
    sessionStorage.removeItem('urbanpulse_admin_token');
    const overlay = document.getElementById('admin-login-overlay');
    if (overlay) overlay.style.display = 'flex';
    toast('Signed out');
  }

  /* ── Guard: block action if not authenticated ── */
  function requireAuth(action) {
    if (!_authed || !_adminToken) {
      toast('Sign in first');
      return false;
    }
    return true;
  }

  function syncSlider(sliderId, valId, value, fmt) {
    const s = document.getElementById(sliderId);
    const v = document.getElementById(valId);
    if (s) s.value = value;
    if (v) v.textContent = fmt(value);
  }

  /* ── Load current config from backend ── */
  async function loadCurrentConfig() {
    try {
      const cfg = await fetch('/api/admin/config', {
        headers: authHeaders(),
      }).then(r => r.json());
      const sw = cfg.swarm_settings || {};
      syncSlider('adm-neighbor-weight', 'adm-nw-val',
        sw.neighbor_influence_weight ?? 0.15, v => parseFloat(v).toFixed(2));
      syncSlider('adm-decision-int', 'adm-di-val',
        sw.decision_interval_seconds ?? 4, v => v + 's');
      syncSlider('adm-max-adj', 'adm-ma-val',
        sw.max_neighbor_adjustment_seconds ?? 5, v => v + 's');
      // Update status bar
      const si = document.getElementById('adm-stat-interval');
      const sw2 = document.getElementById('adm-stat-weight');
      if (si) si.textContent = (sw.decision_interval_seconds ?? 4) + 's';
      if (sw2) sw2.textContent = parseFloat(sw.neighbor_influence_weight ?? 0.15).toFixed(2);
      (cfg.paused_nodes || []).forEach(sid => pausedNodes.add(sid));
      updateNodeCards();
    } catch (e) {
      // Backend offline or token expired — sliders stay at defaults
    }
  }

  const DISTRICTS = {
    signal1:'downtown', signal2:'downtown',
    signal3:'midtown',  signal4:'midtown',
    signal5:'residential', signal6:'residential',
  };

  /* ── Build node grid ── */
  function buildNodeGrid() {
    const grid = document.getElementById('admin-node-grid');
    if (!grid) return;
    grid.innerHTML = NODES.map(n => `
      <div class="adm-node" id="adm-node-${n.id}">
        <div class="adm-node-top">
          <div>
            <div class="adm-node-id">${n.label}</div>
            <div class="adm-node-addr">${n.loc}</div>
          </div>
          <span class="adm-node-badge adm-badge-run" id="adm-node-status-${n.id}">Running</span>
        </div>
        <div class="adm-node-district">${DISTRICTS[n.id] || 'unknown'}</div>
        <div class="adm-node-actions">
          <button class="adm-node-btn pause"  onclick="ADMIN.pauseNode('${n.id}')">Pause</button>
          <button class="adm-node-btn resume" onclick="ADMIN.resumeNode('${n.id}')">Resume</button>
        </div>
      </div>`).join('');
  }

  function updateNodeCards() {
    let pausedCount = 0;
    NODES.forEach(n => {
      const badge = document.getElementById(`adm-node-status-${n.id}`);
      if (!badge) return;
      const isPaused = pausedNodes.has(n.id);
      if (isPaused) pausedCount++;
      badge.textContent  = isPaused ? 'Paused'  : 'Running';
      badge.className    = 'adm-node-badge ' + (isPaused ? 'adm-badge-pause' : 'adm-badge-run');
    });
    const ps = document.getElementById('adm-stat-paused');
    if (ps) ps.textContent = pausedCount;
    const ns = document.getElementById('adm-stat-nodes');
    if (ns) ns.textContent = NODES.length - pausedCount;
  }

  /* ── Apply swarm config — includes auth header ── */
  async function applySwarmConfig() {
    if (!requireAuth()) return;
    const nw = parseFloat(document.getElementById('adm-neighbor-weight')?.value ?? 0.15);
    const di = parseInt(document.getElementById('adm-decision-int')?.value       ?? 4);
    const ma = parseInt(document.getElementById('adm-max-adj')?.value             ?? 5);

    try {
      const res = await fetch('/api/admin/config', {
        method:  'POST',
        headers: authHeaders(),
        body:    JSON.stringify({
          neighbor_influence_weight:       nw,
          decision_interval_seconds:       di,
          max_neighbor_adjustment_seconds: ma,
        }),
      });
      const data = await res.json();
      if (res.status === 401) { toast('Session expired — sign in again'); logout(); return; }
      if (data.status === 'updated') {
        toast('✓ Swarm parameters applied live — agents will pick up in next poll cycle');
      } else {
        toast('⚠ Backend offline — changes not persisted');
      }
    } catch (e) {
      toast('⚠ Could not reach backend');
    }
  }

  /* ── Pause / Resume — include auth header ── */
  async function pauseNode(signalId) {
    if (!requireAuth()) return;
    try {
      const res = await fetch(`/api/admin/pause/${signalId}`, {
        method: 'POST', headers: authHeaders(),
      });
      if (res.status === 401) { toast('Session expired — sign in again'); logout(); return; }
      pausedNodes.add(signalId);
      updateNodeCards();
      const n = NODES.find(x => x.id === signalId);
      toast(`⏸ ${n?.label || signalId} paused`);
    } catch (e) {
      toast('⚠ Could not reach backend');
    }
  }

  async function resumeNode(signalId) {
    if (!requireAuth()) return;
    try {
      const res = await fetch(`/api/admin/resume/${signalId}`, {
        method: 'POST', headers: authHeaders(),
      });
      if (res.status === 401) { toast('Session expired — sign in again'); logout(); return; }
      pausedNodes.delete(signalId);
      updateNodeCards();
      const n = NODES.find(x => x.id === signalId);
      toast(`▶ ${n?.label || signalId} resumed`);
    } catch (e) {
      toast('⚠ Could not reach backend');
    }
  }

  async function resumeAll() {
    await Promise.all([...pausedNodes].map(sid => resumeNode(sid)));
    toast('▶ All nodes resumed');
  }

  /* ── Emergency corridor — include auth header ── */
  async function triggerCorridor(route, defaultDuration) {
    if (!requireAuth()) return;
    const dur = parseInt(document.getElementById('adm-emg-dur')?.value ?? defaultDuration);
    try {
      const res = await fetch('/api/admin/emergency', {
        method:  'POST',
        headers: authHeaders(),
        body:    JSON.stringify({ route, duration_cycles: dur }),
      });
      if (res.status === 401) { toast('Session expired — sign in again'); logout(); return; }
      const data = await res.json();
      if (data.status === 'corridor_activated') {
        const labels = route.map(sid => NODES.find(x => x.id === sid)?.label || sid);
        toast(`Corridor activated: ${labels.join(' → ')} (${dur} cycles)`);
      }
    } catch (e) {
      toast('⚠ Backend offline — visual demo only');
      if (typeof SIM !== 'undefined') SIM.triggerEmergency();
    }
  }

  function toast(msg) {
    const el = document.getElementById('admin-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  return { init, login, logout, applySwarmConfig, pauseNode, resumeNode, resumeAll, triggerCorridor };
})();
