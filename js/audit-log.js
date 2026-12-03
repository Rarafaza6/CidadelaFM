/* ==========================================================================
  REGISTO DE AUDITORIA (APPEND-ONLY) - PAINEL ADMIN
  Coleção Firestore `auditLogs`: as regras só permitem CRIAR e LER (admin).
  Update/Delete estão bloqueados para todos. A hora é a do servidor.
  ========================================================================== */
(function () {
  'use strict';
  if (!window.firebaseServices || !window.firebaseServices.firestore) return;

  const fs = window.firebaseServices.firestore;
  const auth = window.firebaseServices.auth;
  const COL = 'auditLogs';
  const QUEUE_KEY = 'auditQueue_v1';
  const SKIP_KEYS = /pass|senha|token|secret/i;

  const rid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const cut = (v, n) => String(v == null ? '' : v).slice(0, n || 200);

  let deviceId = '';
  try {
    deviceId = localStorage.getItem('auditDeviceId') || '';
    if (!deviceId) { deviceId = rid(); localStorage.setItem('auditDeviceId', deviceId); }
  } catch (e) { deviceId = 'unknown-' + rid(); }
  const sessionId = rid();
  let seq = 0;
  let publicIp = '';

  fetch('https://api.ipify.org?format=json', { cache: 'no-store' })
    .then(r => r.json()).then(j => { publicIp = cut(j.ip, 64); }).catch(() => {});


  /* ---- Identificação do dispositivo (impressão digital estável) ---- */
  let fingerprint = '';
  let fpParts = {};
  let geo = null;

  async function sha256(str) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
      return 'weak-' + (h >>> 0).toString(16);
    }
  }

  async function computeFingerprint() {
    const parts = {};
    try {
      const n = navigator;
      parts.ua = n.userAgent;
      parts.lang = (n.languages || [n.language]).join(',');
      parts.tz = (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone + '|' + new Date().getTimezoneOffset();
      parts.scr = [screen.width, screen.height, screen.availWidth, screen.availHeight, screen.colorDepth, window.devicePixelRatio].join('x');
      parts.hw = [n.hardwareConcurrency, n.deviceMemory, n.maxTouchPoints].join('|');
      parts.plat = n.platform;
      parts.vendor = n.vendor;
      if (n.userAgentData && n.userAgentData.getHighEntropyValues) {
        const h = await n.userAgentData.getHighEntropyValues(['architecture', 'bitness', 'model', 'platformVersion', 'fullVersionList']);
        parts.model = h.model || '';
        parts.arch = (h.architecture || '') + (h.bitness || '');
        parts.osv = h.platformVersion || '';
        parts.brands = (h.fullVersionList || []).map(b => b.brand + '/' + b.version).join(',');
      }
    } catch (e) {}
    try {
      const c = document.createElement('canvas'); c.width = 240; c.height = 60;
      const x = c.getContext('2d');
      x.textBaseline = 'top'; x.font = '16px Arial'; x.fillStyle = '#f60'; x.fillRect(10, 5, 100, 30);
      x.fillStyle = '#069'; x.fillText('Radio Cidadela \u2603 fp 1.0', 4, 17);
      x.fillStyle = 'rgba(102,204,0,0.7)'; x.fillText('Radio Cidadela \u2603 fp 1.0', 6, 21);
      parts.canvas = await sha256(c.toDataURL());
    } catch (e) {}
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) { parts.gpu = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) + ' | ' + gl.getParameter(ext.UNMASKED_RENDERER_WEBGL); }
    } catch (e) {}
    try {
      const fonts = ['Arial', 'Calibri', 'Cambria', 'Consolas', 'Courier New', 'Georgia', 'Helvetica', 'Impact', 'Lucida Console', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Ubuntu', 'Roboto', 'DejaVu Sans', 'Liberation Sans', 'Noto Sans', 'San Francisco', 'Menlo', 'Monaco', 'Comic Sans MS', 'Palatino'];
      const c = document.createElement('canvas').getContext('2d');
      const base = 'monospace'; c.font = '72px ' + base;
      const w0 = c.measureText('mmmmmmmmmmlli').width;
      parts.fonts = fonts.filter(f => { c.font = '72px "' + f + '",' + base; return c.measureText('mmmmmmmmmmlli').width !== w0; }).join(',');
    } catch (e) {}
    fpParts = parts;
    fingerprint = (await sha256(JSON.stringify(parts))).slice(0, 24);
  }
  computeFingerprint();

  fetch('https://ipwho.is/', { cache: 'no-store' })
    .then(r => r.json())
    .then(j => { if (j && j.success !== false) { geo = { city: cut(j.city, 60), region: cut(j.region, 60), country: cut(j.country, 60), isp: cut(j.connection && j.connection.isp, 80), org: cut(j.connection && j.connection.org, 80), asn: j.connection && j.connection.asn || 0 }; if (!publicIp && j.ip) publicIp = cut(j.ip, 64); } })
    .catch(() => {});

  function currentProfile() {
    try {
      const p = window.currentUserProfile || {};
      return { profileName: cut(p.name, 80), role: cut(p.roleTitle || p.roleKey, 60) };
    } catch (e) { return { profileName: '', role: '' }; }
  }


  /* ---- Contexto de cada evento ---- */
  let tabId = '';
  try { tabId = sessionStorage.getItem('auditTabId') || ''; if (!tabId) { tabId = rid(); sessionStorage.setItem('auditTabId', tabId); } } catch (e) { tabId = 'tab-' + rid(); }
  const sessionStart = Date.now();
  let activeMs = 0, lastAct = Date.now();
  ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(t => window.addEventListener(t, () => {
    const n = Date.now(); if (n - lastAct < 30000) activeMs += (n - lastAct); lastAct = n;
  }, { passive: true, capture: true }));
  function currentSection() {
    try {
      const a = document.querySelector('.sidebar-nav-item.active, .sidebar-nav-item[aria-current="true"]');
      if (a) return cut(a.innerText.trim(), 60) + ' (' + (a.dataset.target || '') + ')';
      const v = Array.from(document.querySelectorAll('section[id], .admin-section')).find(e => e.offsetParent !== null && !e.hidden);
      return v ? (v.id || '') : '';
    } catch (e) { return ''; }
  }
  function eventCtx() {
    return {
      section: currentSection(),
      viewport: window.innerWidth + 'x' + window.innerHeight,
      scrollY: Math.round(window.scrollY || 0),
      sessionSec: Math.round((Date.now() - sessionStart) / 1000),
      activeSec: Math.round(activeMs / 1000),
      idleSec: Math.round((Date.now() - lastAct) / 1000),
      visible: document.visibilityState,
      focus: document.hasFocus(),
      historyLen: history.length,
      online: navigator.onLine,
      localTime: new Date().toString()
    };
  }

  function deviceInfo() {
    const n = navigator;
    return {
      userAgent: cut(n.userAgent, 300),
      platform: cut((n.userAgentData && n.userAgentData.platform) || n.platform, 60),
      language: cut(n.language, 20),
      timezone: cut((Intl.DateTimeFormat().resolvedOptions() || {}).timeZone, 60),
      screen: screen.width + 'x' + screen.height + '@' + (window.devicePixelRatio || 1),
      cores: n.hardwareConcurrency || 0,
      memoryGb: n.deviceMemory || 0,
      touch: n.maxTouchPoints || 0,
      online: n.onLine,
      gpu: cut(fpParts.gpu, 120),
      model: cut(fpParts.model, 60),
      osVersion: cut(fpParts.osv, 30),
      arch: cut(fpParts.arch, 20),
      brands: cut(fpParts.brands, 160),
      languages: cut(fpParts.lang, 80),
      tzOffset: new Date().getTimezoneOffset(),
      fonts: cut(fpParts.fonts, 200),
      connection: cut(navigator.connection && (navigator.connection.effectiveType + '/' + navigator.connection.downlink + 'Mbps'), 40),
      referrer: cut(document.referrer, 160)
    };
  }

  function readQueue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY)) || []; } catch (e) { return []; } }
  function saveQueue(q) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-500))); } catch (e) {} }

  function send(entry) {
    const clean = Object.assign({}, entry); delete clean._a;
    const doc = Object.assign({}, clean, { serverTime: firebase.firestore.FieldValue.serverTimestamp() });
    return fs.collection(COL).add(doc);
  }

  let flushing = false;
  async function flush() {
    if (flushing) return;
    flushing = true;
    try {
      let q = readQueue();
      let i = 0;
      while (i < q.length) {
        const entry = q[i];
        const u = auth && auth.currentUser;
        if (!u && entry.event !== 'login_failed') { i++; continue; } // espera pelo login
        if (!entry.fingerprint) entry.fingerprint = fingerprint;
        if (!entry.ip) entry.ip = publicIp;
        if (!entry.geo && geo) entry.geo = geo;
        if (u && !entry.profileName) { const pr = currentProfile(); entry.profileName = pr.profileName; entry.role = pr.role; }
        if (u && entry.event !== 'login_failed' && !entry.uid) { entry.uid = u.uid; entry.email = cut(u.email, 140); entry.preLogin = true; }
        try { await send(entry); q.splice(i, 1); saveQueue(q); }
        catch (e) {
          entry._a = (entry._a || 0) + 1;
          if (entry._a >= 5 && e && e.code === 'permission-denied') q.splice(i, 1); else i++;
          saveQueue(q);
        }
      }
    } finally { flushing = false; }
  }

  window.auditLog = function (event, details) {
    try {
      const u = auth && auth.currentUser;
      const entry = {
        event: cut(event, 60),
        uid: u ? u.uid : '',
        email: u ? cut(u.email, 140) : '',
        deviceId: deviceId,
        sessionId: sessionId,
        seq: ++seq,
        clientTime: new Date().toISOString(),
        page: cut(location.pathname + location.hash, 200),
        ip: publicIp,
        fingerprint: fingerprint,
        profileName: currentProfile().profileName,
        role: currentProfile().role,
        geo: geo || null,
        tabId: tabId,
        ctx: eventCtx(),
        device: deviceInfo(),
        details: details && typeof details === 'object' ? JSON.parse(JSON.stringify(details, (k, v) => SKIP_KEYS.test(k) ? '[omitido]' : (typeof v === 'string' ? cut(v, 300) : v))) : {}
      };
      const q = readQueue(); q.push(entry); saveQueue(q);
      return flush();
    } catch (e) { return Promise.resolve(); }
  };

  /* ---- Ações sobre dados: escrever / apagar ---- */
  function summarize(data) {
    const out = {};
    if (!data || typeof data !== 'object') return out;
    Object.keys(data).slice(0, 40).forEach(k => {
      const v = data[k];
      if (SKIP_KEYS.test(k)) out[k] = '[omitido]';
      else if (typeof v === 'string') out[k] = v.startsWith('data:') ? '[ficheiro/base64 ' + v.length + ' chars]' : cut(v, 160);
      else if (typeof v === 'number' || typeof v === 'boolean' || v == null) out[k] = v;
      else out[k] = '[' + (Array.isArray(v) ? 'lista ' + v.length : 'objeto') + ']';
    });
    return out;
  }

  function snap(data, max) {
    // cópia segura (sem passwords, base64 resumido), usada para antes/depois e documentos apagados
    const out = {};
    if (!data || typeof data !== 'object') return out;
    Object.keys(data).slice(0, 80).forEach(k => {
      const v = data[k];
      if (SKIP_KEYS.test(k)) out[k] = '[omitido]';
      else if (typeof v === 'string') out[k] = v.startsWith('data:') ? '[base64 ' + v.length + ' chars]' : cut(v, max || 600);
      else if (typeof v === 'number' || typeof v === 'boolean' || v == null) out[k] = v;
      else { try { out[k] = JSON.parse(JSON.stringify(v, (kk, vv) => SKIP_KEYS.test(kk) ? '[omitido]' : (typeof vv === 'string' ? (vv.startsWith('data:') ? '[base64]' : cut(vv, 300)) : vv))); const t = JSON.stringify(out[k]); if (t && t.length > 1500) out[k] = '[' + (Array.isArray(v) ? 'lista ' + v.length : 'objeto') + ' ' + t.length + ' chars] ' + t.slice(0, 600); } catch (e) { out[k] = '[complexo]'; } }
    });
    return out;
  }
  const same = (x, y) => { try { return JSON.stringify(x) === JSON.stringify(y); } catch (e) { return false; } };
  const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

  function hookDb() {
    const db = window.db;
    if (!db || db.__audited) return !!(db && db.__audited);
    const w = db.write && db.write.bind(db);
    const r = db.remove && db.remove.bind(db);
    if (w) db.write = async function (name, id, data) {
      if (name !== COL && auth && auth.currentUser) {
        let before = null;
        try { const d = await withTimeout(fs.collection(name).doc(id).get(), 1200); before = d && d.exists ? d.data() : (d ? {} : null); } catch (e) { before = null; }
        const after = snap(data);
        const changed = {};
        const prev = before ? snap(before) : {};
        Object.keys(after).forEach(k => { if (!same(prev[k], after[k])) changed[k] = { de: prev[k] === undefined ? null : prev[k], para: after[k] }; });
        window.auditLog('data_write', {
          collection: name, docId: id,
          isNew: before !== null && Object.keys(before).length === 0,
          beforeKnown: before !== null,
          changedFields: Object.keys(changed),
          changesJson: JSON.stringify(changed).slice(0, 60000),
          data: summarize(data)
        });
      }
      return w(name, id, data);
    };
    if (r) db.remove = async function (name, id) {
      if (name !== COL && auth && auth.currentUser) {
        let before = null;
        try { const d = await withTimeout(fs.collection(name).doc(id).get(), 1200); before = d && d.exists ? d.data() : null; } catch (e) { before = null; }
        window.auditLog('data_delete', { collection: name, docId: id, deletedJson: before ? JSON.stringify(snap(before, 800)).slice(0, 60000) : '' });
      }
      return r(name, id);
    };
    db.__audited = true;
    return true;
  }
  if (!hookDb()) { let t = 0; const iv = setInterval(() => { if (hookDb() || ++t > 100) clearInterval(iv); }, 100); }

  /* ---- Autenticação ---- */
  let loggedIn = false;
  if (auth) {
    auth.onAuthStateChanged(async u => {
      if (u && !loggedIn) {
        loggedIn = true;
        let claims = {};
        try { const t = await u.getIdTokenResult(); claims = { signInProvider: t.signInProvider, authTime: t.authTime, issuedAt: t.issuedAtTime, expires: t.expirationTime, emailVerified: !!(t.claims && t.claims.email_verified) }; } catch (e) {}
        window.auditLog('login', { method: 'password', uid: u.uid, email: u.email, displayName: u.displayName || '', emailVerified: u.emailVerified, accountCreated: u.metadata && u.metadata.creationTime, lastSignIn: u.metadata && u.metadata.lastSignInTime, providers: (u.providerData || []).map(x => x.providerId).join(','), claims: claims });
        logDeviceProfile('login');
        installViewer();
      }
    });
    const so = auth.signOut.bind(auth);
    auth.signOut = async function () {
      try { await Promise.race([window.auditLog('logout', {}), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
      return so();
    };
  }

  /* ---- Cliques, formulários, navegação, erros, visibilidade ---- */
  const authed = () => !!(auth && auth.currentUser);
  function cssPath(el) {
    const parts = [];
    for (let i = 0; el && el.nodeType === 1 && i < 5; i++, el = el.parentElement) {
      let p = el.tagName.toLowerCase();
      if (el.id) { p += '#' + el.id; parts.unshift(p); break; }
      if (el.classList && el.classList.length) p += '.' + Array.from(el.classList).slice(0, 2).join('.');
      parts.unshift(p);
    }
    return cut(parts.join(' > '), 200);
  }
  document.addEventListener('click', e => {
    if (!authed()) return;
    const el = e.target.closest && e.target.closest('button, a, [onclick], .sidebar-nav-item, input[type=submit]');
    if (!el || el.closest('#auditViewer') || el.closest('#auditPanel')) return;
    const row = el.closest('tr, .card, li, [data-id]');
    window.auditLog('click', {
      tag: el.tagName, id: el.id || '', text: cut((el.innerText || el.value || el.title || '').trim(), 80),
      action: cut(el.getAttribute('onclick') || el.dataset.target || el.getAttribute('href') || '', 160),
      path: cssPath(el),
      rowId: row ? cut(row.dataset && (row.dataset.id || row.dataset.key) || row.id || '', 80) : '',
      rowText: row ? cut(row.innerText.replace(/\s+/g, ' ').trim(), 140) : '',
      pos: Math.round(e.clientX) + ',' + Math.round(e.clientY),
      button: e.button, trusted: e.isTrusted
    });
  }, true);
  document.addEventListener('submit', e => {
    if (!authed()) return;
    window.auditLog('form_submit', { form: e.target.id || e.target.getAttribute('name') || '' });
  }, true);
  window.addEventListener('hashchange', () => authed() && window.auditLog('navigate', { hash: location.hash }));
  document.addEventListener('visibilitychange', () => authed() && window.auditLog('visibility', { state: document.visibilityState }));
  window.addEventListener('error', e => authed() && window.auditLog('js_error', { message: e.message, file: e.filename, line: e.lineno }));
  window.addEventListener('pagehide', () => { if (authed()) window.auditLog('page_close', {}); });
  window.addEventListener('online', flush);
  setInterval(flush, 15000);
  flush();


  /* ---- Segurança e comportamento (registo alargado) ---- */
  const ai = () => authed();
  const lastPerm = {};
  const sec = (ev, d) => ai() && window.auditLog(ev, d);

  // Dispositivo novo / mudança de IP durante a sessão
  try {
    const known = JSON.parse(localStorage.getItem('auditKnownDevices') || '[]');
    if (!known.includes(deviceId)) { known.push(deviceId); localStorage.setItem('auditKnownDevices', JSON.stringify(known.slice(-20))); window.__auditNewDevice = true; }
  } catch (e) {}
  let ipSeen = '';
  setInterval(() => {
    if (!publicIp) return;
    if (!ipSeen) { ipSeen = publicIp; if (window.__auditNewDevice) sec('new_device', {}); return; }
    if (publicIp !== ipSeen) { sec('ip_changed', { from: ipSeen, to: publicIp }); ipSeen = publicIp; }
  }, 5000);
  setInterval(() => { fetch('https://api.ipify.org?format=json', { cache: 'no-store' }).then(r => r.json()).then(j => { publicIp = cut(j.ip, 64); }).catch(() => {}); }, 120000);

  // Heartbeat + duração da sessão
  const t0 = Date.now();
  setInterval(() => sec('heartbeat', { onlineSec: Math.round((Date.now() - t0) / 1000), visible: document.visibilityState }), 60000);

  // Erros de permissão / rejeições (tentativas negadas pelo Firestore)
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason || {};
    const code = r.code || '';
    const key = code + (r.message || '');
    if (Date.now() - (lastPerm[key] || 0) < 5000) return;
    lastPerm[key] = Date.now();
    sec(code === 'permission-denied' ? 'permission_denied' : 'promise_rejection', { code: code, message: cut(r.message || r, 200) });
  });

  // Ações de utilizador suspeitas ou sensíveis
  ['copy', 'cut', 'paste', 'contextmenu', 'beforeprint'].forEach(t => document.addEventListener(t, () => sec('user_' + t, {}), true));
  window.addEventListener('beforeprint', () => sec('user_print', {}));
  document.addEventListener('keydown', e => {
    const k = (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + e.key;
    if (/^F12$|^Ctrl\+Shift\+[IJC]$|^Ctrl\+[uUsSpP]$/.test(k)) sec('shortcut', { key: k });
  }, true);
  // Heurística de DevTools aberto
  let devOpen = false;
  setInterval(() => {
    const open = (window.outerWidth - window.innerWidth > 200) || (window.outerHeight - window.innerHeight > 200);
    if (open !== devOpen) { devOpen = open; sec('devtools_' + (open ? 'open' : 'close'), {}); }
  }, 3000);

  // Alterações em campos (nome do campo, nunca o valor de passwords)
  document.addEventListener('change', e => {
    const t = e.target;
    if (!ai() || !t || !t.tagName) return;
    const isPw = t.type === 'password' || SKIP_KEYS.test(t.id || t.name || '');
    sec('field_change', { id: t.id || t.name || '', type: t.type || t.tagName, value: isPw ? '[omitido]' : (t.type === 'file' ? ((t.files && t.files[0] && t.files[0].name) || '') : cut(t.value, 80)) });
  }, true);

  // Modais abertos / secções visíveis
  new MutationObserver(ms => {
    if (!ai()) return;
    ms.forEach(m => {
      if (m.type === 'attributes' && m.attributeName === 'class' && m.target.classList && m.target.classList.contains('modal-overlay') && m.target.id !== 'adminAuthModal') {
        sec(m.target.classList.contains('active') ? 'modal_open' : 'modal_close', { id: m.target.id });
      }
    });
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });

  // Scripts/iframes injetados no DOM (possível XSS)
  new MutationObserver(ms => {
    ms.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType === 1 && /^(SCRIPT|IFRAME|OBJECT|EMBED)$/.test(n.tagName)) {
        const src = n.src || '';
        if (src && /^https:\/\/(www\.gstatic\.com|cdn\.jsdelivr\.net|www\.googletagmanager\.com|calendar\.google\.com|www\.youtube\.com|open\.spotify\.com)/.test(src)) return;
        sec('dom_injection', { tag: n.tagName, src: cut(src, 200), snippet: cut(n.outerHTML, 200) });
      }
    }));
  }).observe(document.documentElement, { childList: true, subtree: true });

  // Violações de CSP
  document.addEventListener('securitypolicyviolation', e => window.auditLog('csp_violation', { directive: e.violatedDirective, blocked: cut(e.blockedURI, 200) }));

  // Adulteração do armazenamento local
  window.addEventListener('storage', e => { if (e.key && /^audit/.test(e.key)) sec('storage_tamper', { key: e.key }); });

  // Rede / sessão
  window.addEventListener('offline', () => sec('network_offline', {}));
  window.addEventListener('online', () => sec('network_online', {}));
  window.addEventListener('focus', () => sec('window_focus', {}));
  window.addEventListener('blur', () => sec('window_blur', {}));
  if (auth) auth.onIdTokenChanged(u => { if (u && loggedIn) sec('token_refresh', {}); });

  // Carregamento da página
  window.addEventListener('load', () => {
    const nav = (performance.getEntriesByType('navigation') || [])[0] || {};
    window.auditLog('page_load', { referrer: cut(document.referrer, 200), loadMs: Math.round(nav.duration || 0), navType: nav.type || '' });
  });


  /* ---- Perfil profundo do dispositivo (1x por sessão) ---- */
  async function deepDevice() {
    const o = {};
    const n = navigator;
    const mq = q => { try { return matchMedia(q).matches; } catch (e) { return null; } };
    try {
      o.cookiesEnabled = n.cookieEnabled; o.doNotTrack = n.doNotTrack || window.doNotTrack || '';
      o.webdriver = !!n.webdriver; o.pdfViewer = !!n.pdfViewerEnabled; o.mobile = n.userAgentData ? !!n.userAgentData.mobile : null;
      o.plugins = Array.from(n.plugins || []).map(p => p.name).slice(0, 12).join(', ');
      o.mimeTypes = (n.mimeTypes || []).length;
      o.languages = (n.languages || []).join(',');
      o.colorScheme = mq('(prefers-color-scheme: dark)') ? 'dark' : 'light';
      o.reducedMotion = mq('(prefers-reduced-motion: reduce)');
      o.pointer = mq('(pointer: coarse)') ? 'coarse' : mq('(pointer: fine)') ? 'fine' : 'none';
      o.hover = mq('(hover: hover)'); o.hdr = mq('(dynamic-range: high)'); o.p3 = mq('(color-gamut: p3)');
      o.orientation = screen.orientation ? screen.orientation.type : '';
      o.screenFull = [screen.width, screen.height, screen.availWidth, screen.availHeight, screen.colorDepth, screen.pixelDepth, window.devicePixelRatio].join(' / ');
      o.window = [window.innerWidth, window.innerHeight, window.outerWidth, window.outerHeight, window.screenX, window.screenY].join(' / ');
      o.locale = Intl.DateTimeFormat().resolvedOptions().locale + ' | ' + Intl.DateTimeFormat().resolvedOptions().calendar + ' | ' + Intl.NumberFormat().resolvedOptions().numberingSystem;
      o.tz = Intl.DateTimeFormat().resolvedOptions().timeZone + ' (UTC' + (-new Date().getTimezoneOffset() / 60) + ')';
      o.localTime = new Date().toString();
      o.historyLen = history.length;
      o.referrer = document.referrer;
      o.secureContext = window.isSecureContext;
      o.origin = location.origin;
      o.title = document.title;
      if (performance && performance.memory) o.jsHeapMB = Math.round(performance.memory.jsHeapSizeLimit / 1048576);
      if (n.connection) o.net = { type: n.connection.type, effective: n.connection.effectiveType, downlink: n.connection.downlink, rtt: n.connection.rtt, saveData: n.connection.saveData };
    } catch (e) {}
    try { if (n.getBattery) { const b = await withTimeout(n.getBattery(), 1500); if (b) o.battery = { level: Math.round(b.level * 100), charging: b.charging }; } } catch (e) {}
    try { if (n.storage && n.storage.estimate) { const q = await withTimeout(n.storage.estimate(), 1500); if (q) o.storage = { usageMB: Math.round(q.usage / 1048576), quotaGB: Math.round(q.quota / 1073741824) }; } } catch (e) {}
    try { if (n.mediaDevices && n.mediaDevices.enumerateDevices) { const d = await withTimeout(n.mediaDevices.enumerateDevices(), 1500); if (d) o.mediaDevices = d.reduce((a, x) => { a[x.kind] = (a[x.kind] || 0) + 1; return a; }, {}); } } catch (e) {}
    try {
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (AC) {
        const ctx = new AC(1, 4400, 44100); const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = 10000;
        const comp = ctx.createDynamicsCompressor(); osc.connect(comp); comp.connect(ctx.destination); osc.start(0);
        const buf = await withTimeout(ctx.startRendering(), 1500);
        if (buf) { const d = buf.getChannelData(0); let sum = 0; for (let i = 3500; i < 4400; i++) sum += Math.abs(d[i]); o.audioFp = (await sha256(String(sum))).slice(0, 16); }
      }
    } catch (e) {}
    try { const gl = document.createElement('canvas').getContext('webgl'); if (gl) { o.webgl = { version: gl.getParameter(gl.VERSION), shading: gl.getParameter(gl.SHADING_LANGUAGE_VERSION), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) }; } } catch (e) {}
    o.fpParts = fpParts;
    return o;
  }
  async function logDeviceProfile(reason) {
    try { const d = await deepDevice(); window.auditLog('device_profile', { reason: reason, profile: d }); } catch (e) {}
  }

  /* ---- Perfil comportamental (cadência de escrita e rato, sem registar o que é escrito) ---- */
  const beh = { keys: 0, back: 0, gaps: [], lastKey: 0, mouseMoves: 0, dist: 0, lx: null, ly: null, clicks: 0, scroll: 0, lastScroll: 0, dbl: 0 };
  document.addEventListener('keydown', e => {
    const now = Date.now(); beh.keys++; if (e.key === 'Backspace' || e.key === 'Delete') beh.back++;
    if (beh.lastKey && now - beh.lastKey < 2000) beh.gaps.push(now - beh.lastKey);
    if (beh.gaps.length > 500) beh.gaps.shift(); beh.lastKey = now;
  }, true);
  document.addEventListener('mousemove', e => {
    beh.mouseMoves++;
    if (beh.lx !== null) beh.dist += Math.hypot(e.clientX - beh.lx, e.clientY - beh.ly);
    beh.lx = e.clientX; beh.ly = e.clientY;
  }, { passive: true, capture: true });
  document.addEventListener('click', () => { beh.clicks++; }, true);
  document.addEventListener('dblclick', () => { beh.dbl++; }, true);
  window.addEventListener('scroll', () => { const y = window.scrollY; beh.scroll += Math.abs(y - beh.lastScroll); beh.lastScroll = y; }, { passive: true });
  function flushBehavior(reason) {
    if (!authed() || (beh.keys + beh.mouseMoves + beh.clicks) < 5) return;
    const g = beh.gaps; const avg = g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0;
    const sd = g.length ? Math.sqrt(g.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / g.length) : 0;
    window.auditLog('behavior_profile', {
      reason: reason, keystrokes: beh.keys, backspaceRatio: beh.keys ? +(beh.back / beh.keys).toFixed(3) : 0,
      avgKeyGapMs: Math.round(avg), keyGapSdMs: Math.round(sd), typingCpm: avg ? Math.round(60000 / avg) : 0,
      mouseMoves: beh.mouseMoves, mouseDistancePx: Math.round(beh.dist), clicks: beh.clicks, doubleClicks: beh.dbl, scrollPx: Math.round(beh.scroll)
    });
    beh.keys = beh.back = beh.mouseMoves = beh.dist = beh.clicks = beh.scroll = beh.dbl = 0; beh.gaps = []; beh.lx = null;
  }
  setInterval(() => flushBehavior('periodic'), 120000);
  window.addEventListener('pagehide', () => flushBehavior('close'));

  /* ---- Visualizador só de leitura ---- */
  function installViewer() {
    if (document.getElementById('auditViewerBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'auditViewerBtn';
    btn.textContent = '🛡 Registos';
    btn.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:99998;padding:8px 12px;border-radius:8px;border:1px solid #444;background:#111;color:#fff;cursor:pointer;font:12px sans-serif';
    btn.addEventListener('click', () => (window.openAuditPanel ? window.openAuditPanel(fs, COL) : openViewer()));
    document.body.appendChild(btn);
  }

  async function openViewer() {
    let box = document.getElementById('auditViewer');
    if (box) box.remove();
    box = document.createElement('div');
    box.id = 'auditViewer';
    box.style.cssText = 'position:fixed;inset:2%;z-index:99999;background:#0b0d17;color:#e5e7eb;border:1px solid #444;border-radius:12px;display:flex;flex-direction:column;font:12px sans-serif;box-shadow:0 10px 40px #000';
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;padding:10px;border-bottom:1px solid #333;align-items:center;flex-wrap:wrap';
    const title = document.createElement('strong'); title.textContent = 'Auditoria (só leitura, não apagável)';
    const filter = document.createElement('input'); filter.placeholder = 'Filtrar por email, IP, dispositivo, evento…'; filter.style.cssText = 'flex:1;min-width:200px;padding:6px;background:#111;color:#fff;border:1px solid #444;border-radius:6px';
    const bLog = document.createElement('button'); bLog.textContent = 'Eventos';
    const bDev = document.createElement('button'); bDev.textContent = 'Quem é quem (dispositivos)';
    const csv = document.createElement('button'); csv.textContent = 'Exportar CSV';
    const close = document.createElement('button'); close.textContent = 'Fechar';
    close.addEventListener('click', () => box.remove());
    bar.append(title, filter, bLog, bDev, csv, close);
    const body = document.createElement('div'); body.style.cssText = 'overflow:auto;flex:1;padding:6px';
    body.textContent = 'A carregar…';
    box.append(bar, body);
    document.body.appendChild(box);

    let rows = [];
    try {
      const snap = await fs.collection(COL).orderBy('serverTime', 'desc').limit(2000).get();
      rows = snap.docs.map(d => { const x = d.data(); x._id = d.id; return x; });
    } catch (e) { body.textContent = 'Erro a ler registos: ' + (e.message || e); return; }

    const when = x => (x.serverTime && x.serverTime.toDate ? x.serverTime.toDate() : null);
    const whenStr = x => { const d = when(x); return d ? d.toISOString().replace('T', ' ').slice(0, 19) + 'Z' : ''; };
    const geoStr = x => x.geo ? [x.geo.city, x.geo.region, x.geo.country].filter(Boolean).join(', ') + (x.geo.isp ? ' · ' + x.geo.isp : '') : '';
    const devStr = x => { const d = x.device || {}; return [d.platform, d.model, d.osVersion].filter(Boolean).join(' ') + ' · ' + (d.screen || ''); };
    const line = x => [
      whenStr(x), x.event, x.email, x.profileName, x.role, x.ip, geoStr(x), x.fingerprint, x.deviceId,
      devStr(x), cut((x.device && x.device.userAgent) || '', 140), (x.device && x.device.gpu) || '', x.page, JSON.stringify(x.details || {})
    ];
    const heads = ['Hora (servidor)', 'Evento', 'Email', 'Nome no painel', 'Cargo', 'IP', 'Localização · ISP', 'Impressão digital', 'ID dispositivo', 'Dispositivo', 'Browser', 'GPU', 'Página', 'Detalhes'];
    let mode = 'log';

    function th(h) { const e = document.createElement('th'); e.textContent = h; e.style.cssText = 'text-align:left;padding:4px;border-bottom:1px solid #333;position:sticky;top:0;background:#0b0d17;white-space:nowrap'; return e; }
    function td(c, w) { const e = document.createElement('td'); e.textContent = c; e.title = c; e.style.cssText = 'padding:4px;border-bottom:1px solid #222;max-width:' + (w || 220) + 'px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; return e; }

    function showDetail(x) {
      const m = document.createElement('div');
      m.style.cssText = 'position:fixed;inset:8%;z-index:100000;background:#05060c;border:1px solid #666;border-radius:10px;padding:12px;overflow:auto;white-space:pre-wrap;font:12px monospace;color:#e5e7eb';
      const c = document.createElement('button'); c.textContent = 'Fechar'; c.addEventListener('click', () => m.remove());
      const copy = Object.assign({}, x); delete copy._id;
      if (copy.serverTime && copy.serverTime.toDate) copy.serverTime = copy.serverTime.toDate().toISOString();
      const pre = document.createElement('div'); pre.textContent = JSON.stringify(copy, null, 2);
      m.append(c, pre); document.body.appendChild(m);
    }

    function renderLog() {
      const f = filter.value.toLowerCase();
      body.textContent = '';
      const tb = document.createElement('table'); tb.style.cssText = 'width:100%;border-collapse:collapse';
      const head = document.createElement('tr'); heads.forEach(h => head.appendChild(th(h))); tb.appendChild(head);
      rows.forEach(x => {
        const cells = line(x);
        if (f && !cells.join(' ').toLowerCase().includes(f)) return;
        const tr = document.createElement('tr'); tr.style.cursor = 'pointer';
        cells.forEach(c => tr.appendChild(td(c)));
        tr.addEventListener('click', () => showDetail(x));
        tb.appendChild(tr);
      });
      body.appendChild(tb);
    }

    // Agrupa por impressão digital: mostra quem usou cada dispositivo (útil quando partilham contas)
    function renderDevices() {
      const f = filter.value.toLowerCase();
      const map = {};
      rows.forEach(x => {
        const k = x.fingerprint || x.deviceId || '?';
        const g = map[k] || (map[k] = { fp: k, emails: new Set(), names: new Set(), ips: new Set(), geos: new Set(), ev: 0, first: null, last: null, dev: devStr(x), ua: (x.device && x.device.userAgent) || '', failed: 0, writes: 0 });
        if (x.email) g.emails.add(x.email); if (x.profileName) g.names.add(x.profileName);
        if (x.ip) g.ips.add(x.ip); const gs = geoStr(x); if (gs) g.geos.add(gs);
        g.ev++; if (x.event === 'login_failed') g.failed++; if (x.event === 'data_write' || x.event === 'data_delete') g.writes++;
        const d = when(x); if (d) { if (!g.first || d < g.first) g.first = d; if (!g.last || d > g.last) g.last = d; }
      });
      body.textContent = '';
      const tb = document.createElement('table'); tb.style.cssText = 'width:100%;border-collapse:collapse';
      const head = document.createElement('tr');
      ['Impressão digital', 'Contas usadas', 'Nomes no painel', 'IPs', 'Localizações', 'Dispositivo', 'Browser', 'Eventos', 'Escritas/apagados', 'Logins falhados', 'Primeiro', 'Último'].forEach(h => head.appendChild(th(h)));
      tb.appendChild(head);
      Object.values(map).sort((a, b) => (b.last || 0) - (a.last || 0)).forEach(g => {
        const cells = [g.fp, [...g.emails].join(', '), [...g.names].join(', '), [...g.ips].join(', '), [...g.geos].join(' | '), g.dev, cut(g.ua, 120), g.ev, g.writes, g.failed, g.first ? g.first.toISOString().slice(0, 19) + 'Z' : '', g.last ? g.last.toISOString().slice(0, 19) + 'Z' : ''];
        if (f && !cells.join(' ').toLowerCase().includes(f)) return;
        const tr = document.createElement('tr');
        if ((g.emails.size > 1) || g.failed > 2) tr.style.background = '#3a1215';
        cells.forEach(c => tr.appendChild(td(String(c), 260)));
        tb.appendChild(tr);
      });
      body.appendChild(tb);
    }

    const render = () => (mode === 'log' ? renderLog() : renderDevices());
    bLog.addEventListener('click', () => { mode = 'log'; render(); });
    bDev.addEventListener('click', () => { mode = 'dev'; render(); });
    filter.addEventListener('input', render);
    csv.addEventListener('click', () => {
      const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
      const data = [heads.map(esc).join(',')].concat(rows.map(x => line(x).map(esc).join(','))).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + data], { type: 'text/csv' }));
      a.download = 'auditoria-' + new Date().toISOString().slice(0, 10) + '.csv';
      a.click();
      window.auditLog('audit_export', { rows: rows.length });
    });
    render();
    window.auditLog('audit_view', { rows: rows.length });
  }
})();
