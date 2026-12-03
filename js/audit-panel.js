/* ==========================================================================
  PAINEL DE AUDITORIA - só leitura. Mostra tudo o que o audit-log.js regista,
  organizado por pessoa/dispositivo. Nunca usa innerHTML com dados (anti-XSS).
  ========================================================================== */
(function () {
  'use strict';

  const CSS = `
  #auditPanel{position:fixed;inset:0;z-index:99999;background:#07080f;color:#e6e8ef;font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;flex-direction:column}
  #auditPanel *{box-sizing:border-box}
  #auditPanel button,#auditPanel select,#auditPanel input{font:inherit;color:inherit;background:#12141f;border:1px solid #2a2e42;border-radius:8px;padding:6px 10px}
  #auditPanel button{cursor:pointer}#auditPanel button:hover{background:#1b1e30}
  #auditPanel .ap-top{display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid #1f2234;background:#0a0b14;flex-wrap:wrap}
  #auditPanel .ap-top h1{font-size:15px;margin:0 8px 0 0;font-weight:700;letter-spacing:.2px}
  #auditPanel .ap-top input{flex:1;min-width:180px}
  #auditPanel .ap-main{flex:1;display:flex;min-height:0}
  #auditPanel .ap-side{width:310px;border-right:1px solid #1f2234;overflow:auto;background:#090a12;flex-shrink:0}
  #auditPanel .ap-content{flex:1;overflow:auto;padding:14px 18px;min-width:0}
  #auditPanel .ap-person{display:flex;gap:10px;padding:10px 12px;border-bottom:1px solid #151827;cursor:pointer;align-items:center}
  #auditPanel .ap-person:hover{background:#10121d}#auditPanel .ap-person.sel{background:#171a2b;box-shadow:inset 3px 0 0 #6366f1}
  #auditPanel .ap-av{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff;flex-shrink:0}
  #auditPanel .ap-pn{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #auditPanel .ap-ps{color:#8a90a8;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #auditPanel .ap-badge{display:inline-block;padding:1px 7px;border-radius:99px;font-size:11px;margin-left:4px;background:#1e2236;color:#b6bbd0}
  #auditPanel .ap-badge.hi{background:#4a1519;color:#ffb4b8}#auditPanel .ap-badge.md{background:#4a3a15;color:#ffd98a}#auditPanel .ap-badge.ok{background:#12381f;color:#8ff0b0}
  #auditPanel .ap-tabs{display:flex;gap:4px;margin:0 0 14px;flex-wrap:wrap;border-bottom:1px solid #1f2234;padding-bottom:8px}
  #auditPanel .ap-tab{padding:6px 12px;border-radius:8px;cursor:pointer;color:#9aa0b8}
  #auditPanel .ap-tab.on{background:#6366f1;color:#fff}
  #auditPanel .ap-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-bottom:16px}
  #auditPanel .ap-kpi{background:#0f111c;border:1px solid #1f2234;border-radius:12px;padding:12px}
  #auditPanel .ap-kpi b{display:block;font-size:19px}#auditPanel .ap-kpi span{color:#8a90a8;font-size:11.5px}
  #auditPanel .ap-card{background:#0f111c;border:1px solid #1f2234;border-radius:12px;padding:14px;margin-bottom:14px}
  #auditPanel .ap-card h3{margin:0 0 10px;font-size:13px;color:#aab0ca;text-transform:uppercase;letter-spacing:.6px}
  #auditPanel .ap-kv{display:grid;grid-template-columns:200px 1fr;gap:4px 12px}
  #auditPanel .ap-kv div:nth-child(odd){color:#8a90a8}#auditPanel .ap-kv div:nth-child(even){word-break:break-word}
  #auditPanel table{width:100%;border-collapse:collapse}
  #auditPanel th{text-align:left;color:#8a90a8;font-weight:600;padding:6px 8px;border-bottom:1px solid #1f2234;position:sticky;top:0;background:#0f111c;white-space:nowrap}
  #auditPanel td{padding:6px 8px;border-bottom:1px solid #161929;vertical-align:top}
  #auditPanel tr.ap-row{cursor:pointer}#auditPanel tr.ap-row:hover td{background:#12141f}
  #auditPanel .ap-alert{padding:8px 12px;border-radius:8px;margin-bottom:6px;border-left:4px solid #6366f1;background:#12141f}
  #auditPanel .ap-alert.hi{border-color:#ef4444;background:#2a1215}#auditPanel .ap-alert.md{border-color:#f59e0b;background:#2a2112}
  #auditPanel .ap-bars{display:flex;align-items:flex-end;gap:3px;height:90px}
  #auditPanel .ap-bar{flex:1;background:#6366f1;border-radius:3px 3px 0 0;min-height:2px;position:relative}
  #auditPanel .ap-bar.off{background:#ef4444}
  #auditPanel .ap-lbl{display:flex;gap:3px;color:#6b7190;font-size:10px}#auditPanel .ap-lbl span{flex:1;text-align:center}
  #auditPanel .ap-hbar{display:flex;align-items:center;gap:8px;margin:3px 0}
  #auditPanel .ap-hbar i{display:block;height:8px;background:#6366f1;border-radius:4px}
  #auditPanel pre{white-space:pre-wrap;word-break:break-word;background:#05060c;border:1px solid #1f2234;border-radius:8px;padding:10px;margin:6px 0;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;max-height:420px;overflow:auto}
  #auditPanel .ap-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
  #auditPanel .ap-chip{padding:3px 10px;border-radius:99px;border:1px solid #2a2e42;cursor:pointer;color:#9aa0b8}#auditPanel .ap-chip.on{background:#6366f1;border-color:#6366f1;color:#fff}
  #auditPanel .ap-del{color:#ff8a92}#auditPanel .ap-add{color:#8ff0b0}#auditPanel .ap-muted{color:#8a90a8}
  #auditPanel .ap-sess{background:#0b0d17;border:1px dashed #262a40;border-radius:8px;padding:6px 10px;margin:14px 0 6px;color:#aab0ca;font-weight:600}
  @media(max-width:800px){#auditPanel .ap-side{width:120px}#auditPanel .ap-kv{grid-template-columns:1fr}}
  `;

  const COLORS = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16', '#f97316', '#3b82f6'];
  const LABELS = {
    login: ['🔓', 'Iniciou sessão'], login_failed: ['⛔', 'Login falhado'], logout: ['🔒', 'Terminou sessão'],
    data_write: ['✏️', 'Alterou dados'], data_delete: ['🗑️', 'Apagou dados'], click: ['👆', 'Clique'], form_submit: ['📨', 'Submeteu formulário'],
    navigate: ['🧭', 'Navegou'], visibility: ['👁️', 'Visibilidade da aba'], js_error: ['🐞', 'Erro JavaScript'], page_close: ['🚪', 'Fechou a página'],
    page_load: ['📄', 'Abriu a página'], heartbeat: ['💓', 'Sessão ativa'], permission_denied: ['🚫', 'Acesso negado pelo servidor'],
    promise_rejection: ['⚠️', 'Erro assíncrono'], user_copy: ['📋', 'Copiou'], user_cut: ['✂️', 'Cortou'], user_paste: ['📥', 'Colou'],
    user_contextmenu: ['🖱️', 'Menu de contexto'], user_print: ['🖨️', 'Imprimiu'], beforeprint: ['🖨️', 'Imprimiu'], shortcut: ['⌨️', 'Atalho'],
    devtools_open: ['🛠️', 'Abriu DevTools'], devtools_close: ['🛠️', 'Fechou DevTools'], field_change: ['📝', 'Alterou campo'],
    modal_open: ['🪟', 'Abriu janela'], modal_close: ['🪟', 'Fechou janela'], dom_injection: ['☠️', 'Elemento injetado no DOM'],
    csp_violation: ['🛡️', 'Violação da CSP'], storage_tamper: ['🧨', 'Adulteração do armazenamento'], network_offline: ['📴', 'Ficou offline'],
    network_online: ['📶', 'Voltou online'], window_focus: ['🎯', 'Janela em foco'], window_blur: ['💤', 'Janela sem foco'], token_refresh: ['🔁', 'Token renovado'],
    new_device: ['🆕', 'Dispositivo novo'], ip_changed: ['🌐', 'IP mudou'], audit_view: ['🔎', 'Abriu a auditoria'], audit_export: ['📤', 'Exportou a auditoria'],
    device_profile: ['💻', 'Perfil do dispositivo'], behavior_profile: ['🧠', 'Perfil comportamental'], admin_access_denied: ['🚷', 'Acesso ao painel negado']
  };
  const CATS = {
    Tudo: () => true,
    Sessão: e => /^(login|login_failed|logout|token_refresh|page_load|page_close|heartbeat|admin_access_denied|new_device|ip_changed)$/.test(e),
    Dados: e => /^(data_write|data_delete|form_submit|field_change)$/.test(e),
    Navegação: e => /^(click|navigate|modal_open|modal_close|visibility|window_focus|window_blur)$/.test(e),
    Segurança: e => /^(login_failed|permission_denied|dom_injection|csp_violation|storage_tamper|devtools_open|devtools_close|shortcut|admin_access_denied|new_device|ip_changed|js_error|promise_rejection|user_copy|user_cut|user_paste|user_print|beforeprint|user_contextmenu)$/.test(e),
    Perfil: e => /^(device_profile|behavior_profile)$/.test(e)
  };

  const el = (tag, attrs, kids) => {
    const e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(k => {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k === 'style') e.style.cssText = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(c => { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  };
  const cut = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
  const tryJson = s => { if (!s) return null; if (typeof s !== 'string') return s; try { return JSON.parse(s); } catch (e) { return null; } };
  const dateOf = x => (x.serverTime && x.serverTime.toDate ? x.serverTime.toDate() : (x.clientTime ? new Date(x.clientTime) : null));
  const fmt = d => d ? d.toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'medium' }) : '—';
  const fmtDur = sec => { sec = Math.max(0, Math.round(sec || 0)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + 'h ' : '') + (m || h ? m + 'm ' : '') + s + 's'; };
  const uniq = a => Array.from(new Set(a.filter(v => v !== '' && v != null)));
  const geoStr = g => g ? [g.city, g.region, g.country].filter(Boolean).join(', ') + (g.isp ? ' · ' + g.isp : '') : '';
  const devShort = x => { const d = x.device || {}; const ua = d.userAgent || ''; const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'; return [br, d.platform, d.model].filter(Boolean).join(' · '); };

  function describe(x) {
    const d = x.details || {};
    switch (x.event) {
      case 'data_write': {
        const ch = tryJson(d.changesJson) || {}; const keys = Object.keys(ch);
        return (d.isNew ? 'Criou ' : 'Editou ') + (d.collection || '?') + '/' + (d.docId || '?') + (keys.length ? ' — campos: ' + keys.join(', ') : '');
      }
      case 'data_delete': return 'Apagou ' + (d.collection || '?') + '/' + (d.docId || '?');
      case 'click': return '“' + (d.text || d.id || d.tag) + '”' + (d.rowText ? ' · linha: ' + cut(d.rowText, 70) : '') + (d.action ? ' → ' + cut(d.action, 60) : '');
      case 'field_change': return (d.id || '?') + ' = ' + cut(d.value, 80);
      case 'login': return 'Conta ' + (d.email || x.email) + ' · método ' + (d.method || '') + (d.accountCreated ? ' · conta criada ' + d.accountCreated : '');
      case 'login_failed': return 'Email tentado: ' + (d.attemptedEmail || '?') + ' · ' + (d.code || '');
      case 'modal_open': case 'modal_close': return d.id || '';
      case 'js_error': return cut(d.message, 100) + ' (' + (d.file || '') + ':' + (d.line || '') + ')';
      case 'permission_denied': return cut(d.message, 120);
      case 'dom_injection': return (d.tag || '') + ' ' + (d.src || d.snippet || '');
      case 'csp_violation': return (d.directive || '') + ' bloqueou ' + (d.blocked || '');
      case 'ip_changed': return (d.from || '') + ' → ' + (d.to || '');
      case 'shortcut': return d.key || '';
      case 'navigate': return d.hash || '';
      case 'form_submit': return d.form || '';
      case 'heartbeat': return 'online há ' + fmtDur(d.onlineSec) + ' · ' + (d.visible || '');
      case 'behavior_profile': return (d.typingCpm || 0) + ' car./min · ' + (d.keystrokes || 0) + ' teclas · ' + (d.clicks || 0) + ' cliques · rato ' + (d.mouseDistancePx || 0) + 'px';
      case 'device_profile': return 'Recolha completa do dispositivo (' + (d.reason || '') + ')';
      default: return cut(JSON.stringify(d), 140);
    }
  }

  function computeAlerts(rows) {
    const A = [];
    const add = (lvl, text) => A.push({ lvl: lvl, text: text });
    const by = ev => rows.filter(r => r.event === ev);
    const emails = uniq(rows.map(r => r.email));
    if (emails.length > 1) add('md', 'Este dispositivo usou ' + emails.length + ' contas diferentes: ' + emails.join(', '));
    const names = uniq(rows.map(r => r.profileName));
    if (names.length > 1) add('md', 'Vários nomes de perfil no mesmo dispositivo: ' + names.join(', '));
    const failed = by('login_failed'); if (failed.length >= 3) add('hi', failed.length + ' logins falhados (emails tentados: ' + uniq(failed.map(r => (r.details || {}).attemptedEmail)).join(', ') + ')');
    else if (failed.length) add('md', failed.length + ' login(s) falhado(s)');
    ['dom_injection', 'csp_violation', 'storage_tamper', 'permission_denied', 'admin_access_denied'].forEach(ev => { const n = by(ev).length; if (n) add('hi', n + '× ' + LABELS[ev][1]); });
    const dt = by('devtools_open').length; if (dt) add('md', 'DevTools aberto ' + dt + ' vez(es)');
    const sc = by('shortcut').length; if (sc) add('info', sc + ' atalho(s) sensíveis (F12, Ctrl+U, Ctrl+S…)');
    const ipc = by('ip_changed').length; if (ipc) add('md', 'IP mudou ' + ipc + ' vez(es) durante sessões');
    const countries = uniq(rows.map(r => r.geo && r.geo.country)); if (countries.length > 1) add('md', 'Acessos de vários países: ' + countries.join(', '));
    const isps = uniq(rows.map(r => r.geo && r.geo.isp)); if (isps.length > 2) add('info', 'Vários operadores de rede: ' + isps.join(', '));
    const dels = by('data_delete').length; if (dels >= 5) add('hi', dels + ' apagamentos de dados'); else if (dels) add('info', dels + ' apagamento(s) de dados');
    const wd = rows.filter(r => r.event === 'device_profile' && r.details && r.details.profile && r.details.profile.webdriver); if (wd.length) add('hi', 'Browser automatizado (webdriver) detetado');
    const off = rows.filter(r => { const d = dateOf(r); return d && (d.getHours() < 6) && /^(data_write|data_delete|login)$/.test(r.event); }); if (off.length) add('md', off.length + ' ação(ões) feitas entre as 00h e as 06h');
    const nd = by('new_device').length; if (nd) add('info', 'Dispositivo visto pela primeira vez');
    const skew = rows.map(r => { const s = dateOf(r), c = r.clientTime ? new Date(r.clientTime) : null; return s && c ? Math.abs(s - c) / 60000 : 0; }).filter(m => m > 10); if (skew.length) add('md', 'Relógio do dispositivo desfasado do servidor em ' + skew.length + ' evento(s) (>10 min) — possível manipulação da hora');
    const fps = uniq(rows.map(r => r.fingerprint)); if (fps.length > 1) add('info', 'Mais de uma impressão digital associada (' + fps.length + '): browsers/dispositivos diferentes ou atualização do browser');
    return A;
  }

  function sessionsOf(rows) {
    const m = {};
    rows.forEach(r => {
      const k = r.sessionId || '?';
      const s = m[k] || (m[k] = { id: k, rows: [], first: null, last: null, email: '', ip: '', geo: '', dev: '', fp: '', maxSec: 0, writes: 0, deletes: 0, clicks: 0 });
      s.rows.push(r); const d = dateOf(r);
      if (d) { if (!s.first || d < s.first) s.first = d; if (!s.last || d > s.last) s.last = d; }
      if (r.email) s.email = r.email; if (r.ip) s.ip = r.ip; if (r.geo) s.geo = geoStr(r.geo); s.dev = devShort(r); s.fp = r.fingerprint || s.fp;
      if (r.ctx && r.ctx.sessionSec > s.maxSec) s.maxSec = r.ctx.sessionSec;
      if (r.event === 'data_write') s.writes++; if (r.event === 'data_delete') s.deletes++; if (r.event === 'click') s.clicks++;
    });
    return Object.values(m).sort((a, b) => (b.last || 0) - (a.last || 0));
  }

  function kv(pairs) {
    const g = el('div', { class: 'ap-kv' });
    pairs.forEach(p => { if (p[1] === '' || p[1] == null) return; g.appendChild(el('div', { text: p[0] })); g.appendChild(el('div', { text: typeof p[1] === 'object' ? JSON.stringify(p[1]) : String(p[1]) })); });
    return g;
  }
  const card = (title, kid) => el('div', { class: 'ap-card' }, [el('h3', { text: title }), kid]);

  window.openAuditPanel = async function (fs, COL) {
    const old = document.getElementById('auditPanel'); if (old) old.remove();
    if (!document.getElementById('auditPanelCss')) { const st = el('style', { id: 'auditPanelCss' }); st.textContent = CSS; document.head.appendChild(st); }

    const root = el('div', { id: 'auditPanel' });
    const search = el('input', { placeholder: 'Pesquisar: email, nome, IP, cidade, dispositivo, evento, coleção…' });
    const range = el('select', {}, [['1', 'Último dia'], ['7', '7 dias'], ['30', '30 dias'], ['0', 'Tudo']].map(o => el('option', { value: o[0], text: o[1] })));
    range.value = '0';
    const groupSel = el('select', {}, [['device', 'Agrupar por dispositivo'], ['account', 'Agrupar por conta'], ['ip', 'Agrupar por IP']].map(o => el('option', { value: o[0], text: o[1] })));
    const btnReload = el('button', { text: '↻ Atualizar' });
    const btnMore = el('button', { text: '+ Carregar mais' });
    const btnCsv = el('button', { text: '⬇ CSV' });
    const btnJson = el('button', { text: '⬇ JSON' });
    const btnClose = el('button', { text: '✕ Fechar', onclick: () => root.remove() });
    const top = el('div', { class: 'ap-top' }, [el('h1', { text: '🛡 Auditoria' }), search, range, groupSel, btnReload, btnMore, btnCsv, btnJson, btnClose]);
    const side = el('div', { class: 'ap-side' });
    const content = el('div', { class: 'ap-content', text: 'A carregar…' });
    root.append(top, el('div', { class: 'ap-main' }, [side, content]));
    document.body.appendChild(root);
    document.addEventListener('keydown', function esc(e) { if (!document.getElementById('auditPanel')) { document.removeEventListener('keydown', esc); return; } if (e.key === 'Escape') root.remove(); });

    let rows = [], lastDoc = null, selected = '__all__', tab = 'Visão geral', cat = 'Tudo';
    const PAGE = 3000;

    async function load(more) {
      try {
        let q = fs.collection(COL).orderBy('serverTime', 'desc').limit(PAGE);
        if (more && lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        const add = snap.docs.map(d => { const x = d.data(); x._id = d.id; return x; });
        if (snap.docs.length) lastDoc = snap.docs[snap.docs.length - 1];
        rows = more ? rows.concat(add) : add;
        btnMore.disabled = snap.docs.length < PAGE;
      } catch (e) { content.textContent = 'Erro a ler registos: ' + (e.message || e); throw e; }
    }

    const gkey = x => groupSel.value === 'account' ? (x.email || '(sem conta)') : groupSel.value === 'ip' ? (x.ip || '(sem IP)') : (x.fingerprint || x.deviceId || '(desconhecido)');
    function scoped() {
      const days = +range.value; const since = days ? Date.now() - days * 86400000 : 0;
      const q = search.value.trim().toLowerCase();
      return rows.filter(x => {
        const d = dateOf(x); if (since && d && d.getTime() < since) return false;
        if (q) { const hay = [x.event, x.email, x.profileName, x.role, x.ip, geoStr(x.geo), x.fingerprint, x.deviceId, devShort(x), x.page, JSON.stringify(x.details || {})].join(' ').toLowerCase(); if (!hay.includes(q)) return false; }
        return true;
      });
    }

    function renderSide() {
      side.textContent = '';
      const sc = scoped(); const groups = {};
      sc.forEach(x => { const k = gkey(x); (groups[k] || (groups[k] = [])).push(x); });
      const list = Object.keys(groups).map(k => ({ k: k, rows: groups[k], last: Math.max.apply(null, groups[k].map(r => (dateOf(r) || 0) * 1)) })).sort((a, b) => b.last - a.last);
      const all = el('div', { class: 'ap-person' + (selected === '__all__' ? ' sel' : ''), onclick: () => { selected = '__all__'; render(); } }, [
        el('div', { class: 'ap-av', style: 'background:#334155', text: '∑' }),
        el('div', { style: 'min-width:0' }, [el('div', { class: 'ap-pn', text: 'Todos' }), el('div', { class: 'ap-ps', text: sc.length + ' eventos · ' + list.length + ' ' + (groupSel.value === 'account' ? 'contas' : groupSel.value === 'ip' ? 'IPs' : 'dispositivos') })])
      ]);
      side.appendChild(all);
      list.forEach((g, i) => {
        const r0 = g.rows[0]; const al = computeAlerts(g.rows); const hi = al.filter(a => a.lvl === 'hi').length, md = al.filter(a => a.lvl === 'md').length;
        const emails = uniq(g.rows.map(r => r.email)), names = uniq(g.rows.map(r => r.profileName));
        const title = groupSel.value === 'ip' ? g.k : (names[0] || emails[0] || g.k.slice(0, 12));
        const sub = groupSel.value === 'account' ? (devShort(r0) + ' · ' + (r0.ip || '')) : (emails.join(', ') || 'sem conta') + (groupSel.value === 'ip' ? '' : ' · ' + (r0.ip || ''));
        const badges = el('div', { class: 'ap-ps' }, [fmt(new Date(g.last)), el('span', { class: 'ap-badge', text: g.rows.length + ' ev' })]);
        if (hi) badges.appendChild(el('span', { class: 'ap-badge hi', text: '⚠ ' + hi }));
        if (md) badges.appendChild(el('span', { class: 'ap-badge md', text: '! ' + md }));
        side.appendChild(el('div', { class: 'ap-person' + (selected === g.k ? ' sel' : ''), onclick: () => { selected = g.k; render(); } }, [
          el('div', { class: 'ap-av', style: 'background:' + COLORS[i % COLORS.length], text: (title[0] || '?').toUpperCase() }),
          el('div', { style: 'min-width:0' }, [el('div', { class: 'ap-pn', text: title }), el('div', { class: 'ap-ps', text: sub }), badges])
        ]));
      });
      return groups;
    }

    /* ---------- abas ---------- */
    function tabOverview(rs) {
      const frag = el('div');
      const sess = sessionsOf(rs); const first = rs.reduce((m, r) => { const d = dateOf(r); return d && (!m || d < m) ? d : m; }, null); const last = rs.reduce((m, r) => { const d = dateOf(r); return d && (!m || d > m) ? d : m; }, null);
      const cnt = ev => rs.filter(r => r.event === ev).length;
      const totalSec = sess.reduce((a, s) => a + s.maxSec, 0);
      const kp = [['Eventos', rs.length], ['Sessões', sess.length], ['Tempo total online', fmtDur(totalSec)], ['Alterações de dados', cnt('data_write')], ['Apagamentos', cnt('data_delete')], ['Cliques', cnt('click')], ['Logins', cnt('login')], ['Logins falhados', cnt('login_failed')], ['Primeira atividade', fmt(first)], ['Última atividade', fmt(last)]];
      frag.appendChild(el('div', { class: 'ap-grid' }, kp.map(k => el('div', { class: 'ap-kpi' }, [el('b', { text: String(k[1]) }), el('span', { text: k[0] })]))));

      const al = computeAlerts(rs);
      const alBox = el('div'); if (!al.length) alBox.appendChild(el('div', { class: 'ap-muted', text: '✅ Sem alertas automáticos.' }));
      al.sort((a, b) => ({ hi: 0, md: 1, info: 2 }[a.lvl] - { hi: 0, md: 1, info: 2 }[b.lvl])).forEach(a => alBox.appendChild(el('div', { class: 'ap-alert ' + a.lvl, text: (a.lvl === 'hi' ? '🔴 ' : a.lvl === 'md' ? '🟠 ' : 'ℹ️ ') + a.text })));
      frag.appendChild(card('Alertas automáticos', alBox));

      // identidade
      const id = kv([
        ['Contas (emails)', uniq(rs.map(r => r.email)).join(', ')],
        ['Nomes no painel', uniq(rs.map(r => r.profileName)).join(', ')],
        ['Cargos', uniq(rs.map(r => r.role)).join(', ')],
        ['UIDs Firebase', uniq(rs.map(r => r.uid)).join(', ')],
        ['Impressões digitais', uniq(rs.map(r => r.fingerprint)).join(', ')],
        ['IDs de dispositivo (cookie)', uniq(rs.map(r => r.deviceId)).join(', ')],
        ['IPs', uniq(rs.map(r => r.ip)).join(', ')],
        ['Localizações', uniq(rs.map(r => geoStr(r.geo))).join(' | ')],
        ['Operadores (ISP/Org)', uniq(rs.map(r => r.geo && (r.geo.isp || r.geo.org))).join(', ')],
        ['Dispositivos / browsers', uniq(rs.map(devShort)).join(' | ')],
        ['Resoluções de ecrã', uniq(rs.map(r => r.device && r.device.screen)).join(', ')],
        ['Idiomas', uniq(rs.map(r => r.device && r.device.language)).join(', ')],
        ['Fusos horários', uniq(rs.map(r => r.device && r.device.timezone)).join(', ')]
      ]);
      frag.appendChild(card('Quem é (todos os dados de identificação)', id));

      // heatmap por hora
      const hours = new Array(24).fill(0); rs.forEach(r => { const d = dateOf(r); if (d) hours[d.getHours()]++; });
      const mx = Math.max.apply(null, hours.concat([1]));
      const bars = el('div', { class: 'ap-bars' }, hours.map((h, i) => el('div', { class: 'ap-bar' + (i < 6 ? ' off' : ''), style: 'height:' + Math.max(2, h / mx * 100) + '%', title: i + 'h: ' + h + ' eventos' })));
      const lbl = el('div', { class: 'ap-lbl' }, hours.map((h, i) => el('span', { text: i % 3 === 0 ? String(i) : '' })));
      frag.appendChild(card('Atividade por hora do dia (hora local; a vermelho 00h–06h)', el('div', {}, [bars, lbl])));

      // top eventos e coleções
      const top = {}; rs.forEach(r => { top[r.event] = (top[r.event] || 0) + 1; });
      const tl = Object.keys(top).sort((a, b) => top[b] - top[a]).slice(0, 12); const tm = top[tl[0]] || 1;
      const tbox = el('div'); tl.forEach(k => tbox.appendChild(el('div', { class: 'ap-hbar' }, [el('span', { style: 'width:210px', text: ((LABELS[k] || ['•'])[0]) + ' ' + ((LABELS[k] || [0, k])[1]) }), el('i', { style: 'width:' + (top[k] / tm * 260) + 'px' }), el('span', { class: 'ap-muted', text: String(top[k]) })])));
      frag.appendChild(card('Ações mais frequentes', tbox));

      const colls = {}; rs.filter(r => r.event === 'data_write' || r.event === 'data_delete').forEach(r => { const c = (r.details || {}).collection || '?'; (colls[c] || (colls[c] = { w: 0, d: 0 }))[r.event === 'data_write' ? 'w' : 'd']++; });
      const cb = el('div'); const ck = Object.keys(colls); if (!ck.length) cb.appendChild(el('div', { class: 'ap-muted', text: 'Sem alterações de dados.' }));
      ck.forEach(c => cb.appendChild(el('div', { text: c + ' — ' + colls[c].w + ' escrita(s), ' + colls[c].d + ' apagamento(s)' })));
      frag.appendChild(card('Coleções mexidas', cb));
      return frag;
    }

    function tabTimeline(rs) {
      const frag = el('div');
      const chips = el('div', { class: 'ap-chips' }, Object.keys(CATS).map(c => el('span', { class: 'ap-chip' + (c === cat ? ' on' : ''), text: c, onclick: () => { cat = c; render(); } })));
      frag.appendChild(chips);
      const list = rs.filter(r => CATS[cat](r.event)).filter(r => r.event !== 'heartbeat' || cat === 'Tudo' || cat === 'Sessão');
      const sess = sessionsOf(list);
      sess.slice(0, 60).forEach(s => {
        frag.appendChild(el('div', { class: 'ap-sess', text: '📍 Sessão ' + fmt(s.first) + ' → ' + fmt(s.last) + ' · ' + (s.email || 'sem conta') + ' · ' + (s.ip || '') + ' · ' + (s.geo || '') + ' · ' + s.dev }));
        const tb = el('table'); tb.appendChild(el('tr', {}, ['Hora', 'Evento', 'O que aconteceu', 'Onde'].map(h => el('th', { text: h }))));
        s.rows.sort((a, b) => (dateOf(b) || 0) - (dateOf(a) || 0)).slice(0, 400).forEach(r => {
          const L = LABELS[r.event] || ['•', r.event]; const detail = el('tr', { style: 'display:none' }, [el('td', { colspan: '4' }, [el('pre', { text: JSON.stringify(Object.assign({}, r, { _id: undefined, serverTime: (dateOf(r) || '').toString() }), null, 2) })])]);
          const tr = el('tr', { class: 'ap-row', onclick: () => { detail.style.display = detail.style.display === 'none' ? '' : 'none'; } }, [
            el('td', { text: (dateOf(r) || new Date()).toLocaleTimeString('pt-PT') }), el('td', { text: L[0] + ' ' + L[1] }), el('td', { text: describe(r) }), el('td', { class: 'ap-muted', text: (r.ctx && r.ctx.section) || r.page || '' })
          ]);
          tb.appendChild(tr); tb.appendChild(detail);
        });
        frag.appendChild(tb);
      });
      if (!sess.length) frag.appendChild(el('div', { class: 'ap-muted', text: 'Sem eventos nesta categoria.' }));
      return frag;
    }

    function tabChanges(rs) {
      const frag = el('div');
      const list = rs.filter(r => r.event === 'data_write' || r.event === 'data_delete').sort((a, b) => (dateOf(b) || 0) - (dateOf(a) || 0));
      if (!list.length) return el('div', { class: 'ap-muted', text: 'Sem alterações de dados neste âmbito.' });
      list.slice(0, 300).forEach(r => {
        const d = r.details || {}; const isDel = r.event === 'data_delete';
        const head = el('div', { class: 'ap-sess' }, [(isDel ? '🗑️ APAGOU ' : (d.isNew ? '➕ CRIOU ' : '✏️ EDITOU ')) + (d.collection || '?') + '/' + (d.docId || '?') + '  —  ' + fmt(dateOf(r)) + '  —  ' + (r.profileName ? r.profileName + ' (' + r.email + ')' : r.email || 'sem conta') + '  —  ' + (r.ip || '') + ' · ' + devShort(r)]);
        const box = el('div', { class: 'ap-card' });
        if (isDel) {
          const doc = tryJson(d.deletedJson);
          box.appendChild(doc ? el('pre', { text: JSON.stringify(doc, null, 2) }) : el('div', { class: 'ap-muted', text: 'Conteúdo anterior não disponível.' }));
        } else {
          const ch = tryJson(d.changesJson) || {}; const keys = Object.keys(ch);
          if (!keys.length) box.appendChild(el('div', { class: 'ap-muted', text: 'Sem diferenças detetadas (ou valor anterior desconhecido). Dados enviados: ' + JSON.stringify(d.data || {}).slice(0, 400) }));
          else {
            const tb = el('table'); tb.appendChild(el('tr', {}, ['Campo', 'Antes', 'Depois'].map(h => el('th', { text: h }))));
            keys.forEach(k => tb.appendChild(el('tr', {}, [el('td', { text: k }), el('td', { class: 'ap-del', text: ch[k].de == null ? '—' : (typeof ch[k].de === 'object' ? JSON.stringify(ch[k].de) : String(ch[k].de)) }), el('td', { class: 'ap-add', text: typeof ch[k].para === 'object' ? JSON.stringify(ch[k].para) : String(ch[k].para) })])));
            box.appendChild(tb);
          }
        }
        frag.appendChild(head); frag.appendChild(box);
      });
      return frag;
    }

    function tabSessions(rs) {
      const tb = el('table'); tb.appendChild(el('tr', {}, ['Início', 'Fim', 'Duração', 'Conta', 'IP', 'Local', 'Dispositivo', 'Eventos', 'Alterações', 'Apagamentos', 'Cliques'].map(h => el('th', { text: h }))));
      sessionsOf(rs).forEach(s => tb.appendChild(el('tr', {}, [fmt(s.first), fmt(s.last), fmtDur(s.maxSec || (s.last - s.first) / 1000), s.email, s.ip, s.geo, s.dev, s.rows.length, s.writes, s.deletes, s.clicks].map(c => el('td', { text: String(c == null ? '' : c) })))));
      return card('Sessões', tb);
    }

    function tabDevice(rs) {
      const frag = el('div');
      const prof = rs.filter(r => r.event === 'device_profile').sort((a, b) => (dateOf(b) || 0) - (dateOf(a) || 0))[0];
      const any = rs.slice().sort((a, b) => (dateOf(b) || 0) - (dateOf(a) || 0))[0] || {};
      const d = any.device || {};
      frag.appendChild(card('Dispositivo (último evento)', kv([
        ['User-Agent', d.userAgent], ['Plataforma', d.platform], ['Modelo', d.model], ['Versão do SO', d.osVersion], ['Arquitetura', d.arch], ['Browsers (marcas)', d.brands],
        ['GPU', d.gpu], ['Ecrã', d.screen], ['Núcleos CPU', d.cores], ['Memória (GB)', d.memoryGb], ['Toque (pontos)', d.touch], ['Idioma', d.language], ['Idiomas', d.languages],
        ['Fuso horário', d.timezone], ['Desvio UTC (min)', d.tzOffset], ['Ligação', d.connection], ['Tipos de letra detetados', d.fonts]
      ])));
      frag.appendChild(card('Rede e localização', kv([
        ['IP', any.ip], ['País', any.geo && any.geo.country], ['Região', any.geo && any.geo.region], ['Cidade', any.geo && any.geo.city], ['ISP', any.geo && any.geo.isp], ['Organização', any.geo && any.geo.org], ['ASN', any.geo && any.geo.asn],
        ['Impressão digital', any.fingerprint], ['ID de dispositivo', any.deviceId], ['ID do separador', any.tabId]
      ])));
      if (prof && prof.details && prof.details.profile) {
        const p = prof.details.profile; const flat = [];
        Object.keys(p).forEach(k => { if (k === 'fpParts') return; flat.push([k, p[k]]); });
        frag.appendChild(card('Perfil profundo (' + fmt(dateOf(prof)) + ')', kv(flat)));
        if (p.fpParts) frag.appendChild(card('Componentes da impressão digital', kv(Object.keys(p.fpParts).map(k => [k, p.fpParts[k]]))));
      } else frag.appendChild(el('div', { class: 'ap-muted', text: 'Ainda sem perfil profundo para este âmbito (é recolhido no login).' }));
      return frag;
    }

    function tabBehavior(rs) {
      const b = rs.filter(r => r.event === 'behavior_profile').map(r => r.details || {});
      if (!b.length) return el('div', { class: 'ap-muted', text: 'Sem dados comportamentais ainda (recolhidos a cada 2 min de atividade).' });
      const avg = k => b.reduce((a, x) => a + (+x[k] || 0), 0) / b.length;
      const sum = k => b.reduce((a, x) => a + (+x[k] || 0), 0);
      const frag = el('div');
      frag.appendChild(el('div', { class: 'ap-grid' }, [['Velocidade média (car./min)', Math.round(avg('typingCpm'))], ['Intervalo entre teclas (ms)', Math.round(avg('avgKeyGapMs'))], ['Variação do ritmo (ms)', Math.round(avg('keyGapSdMs'))], ['% de correções (Backspace)', (avg('backspaceRatio') * 100).toFixed(1) + '%'], ['Teclas totais', sum('keystrokes')], ['Cliques totais', sum('clicks')], ['Duplos cliques', sum('doubleClicks')], ['Rato (px)', Math.round(sum('mouseDistancePx'))], ['Scroll (px)', Math.round(sum('scrollPx'))]].map(k => el('div', { class: 'ap-kpi' }, [el('b', { text: String(k[1]) }), el('span', { text: k[0] })]))));
      frag.appendChild(card('Nota', el('div', { class: 'ap-muted', text: 'A cadência de escrita e o movimento do rato ajudam a reconhecer a mesma pessoa em contas diferentes. Nunca é guardado o que foi escrito, só o ritmo.' })));
      return frag;
    }

    function tabRaw(rs) {
      const frag = el('div');
      const data = rs.slice(0, 300).map(r => Object.assign({}, r, { _id: undefined, serverTime: (dateOf(r) || '').toString() }));
      frag.appendChild(el('div', { class: 'ap-muted', text: 'Últimos ' + data.length + ' eventos em JSON.' }));
      frag.appendChild(el('pre', { text: JSON.stringify(data, null, 2) }));
      return frag;
    }

    const TABS = { 'Visão geral': tabOverview, 'Cronologia': tabTimeline, 'Alterações': tabChanges, 'Sessões': tabSessions, 'Dispositivo & Rede': tabDevice, 'Comportamento': tabBehavior, 'JSON': tabRaw };

    function currentRows(groups) {
      return selected === '__all__' ? scoped() : (groups[selected] || []);
    }

    function render() {
      const groups = renderSide();
      if (selected !== '__all__' && !groups[selected]) selected = '__all__';
      const rs = currentRows(groups).slice().sort((a, b) => (dateOf(b) || 0) - (dateOf(a) || 0));
      content.textContent = '';
      const title = selected === '__all__' ? 'Todos' : selected;
      content.appendChild(el('div', { style: 'font-size:18px;font-weight:700;margin-bottom:10px', text: (selected === '__all__' ? '📊 Visão global' : '👤 ' + (uniq(rs.map(r => r.profileName))[0] || uniq(rs.map(r => r.email))[0] || title.slice(0, 20))) + '  ·  ' + rs.length + ' eventos carregados' }));
      content.appendChild(el('div', { class: 'ap-tabs' }, Object.keys(TABS).map(t => el('div', { class: 'ap-tab' + (t === tab ? ' on' : ''), text: t, onclick: () => { tab = t; render(); } }))));
      content.appendChild(TABS[tab](rs));
      root.__rows = rs;
    }

    const csvEsc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
    btnCsv.addEventListener('click', () => {
      const rs = root.__rows || []; const heads = ['Hora', 'Evento', 'Email', 'Nome', 'Cargo', 'IP', 'Local', 'ISP', 'Impressão digital', 'ID dispositivo', 'Dispositivo', 'User-Agent', 'Sessão', 'Página', 'Secção', 'Descrição', 'Detalhes JSON'];
      const out = [heads.map(csvEsc).join(',')].concat(rs.map(r => [(dateOf(r) || '').toString(), r.event, r.email, r.profileName, r.role, r.ip, geoStr(r.geo), r.geo && r.geo.isp, r.fingerprint, r.deviceId, devShort(r), r.device && r.device.userAgent, r.sessionId, r.page, r.ctx && r.ctx.section, describe(r), JSON.stringify(r.details || {})].map(csvEsc).join(',')));
      dl('auditoria.csv', '\ufeff' + out.join('\n'), 'text/csv');
      if (window.auditLog) window.auditLog('audit_export', { format: 'csv', rows: rs.length });
    });
    btnJson.addEventListener('click', () => {
      const rs = (root.__rows || []).map(r => Object.assign({}, r, { _id: undefined, serverTime: (dateOf(r) || '').toString() }));
      dl('auditoria.json', JSON.stringify(rs, null, 2), 'application/json');
      if (window.auditLog) window.auditLog('audit_export', { format: 'json', rows: rs.length });
    });
    function dl(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = new Date().toISOString().slice(0, 10) + '-' + name; a.click(); }

    let tmr; search.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(render, 200); });
    range.addEventListener('change', render); groupSel.addEventListener('change', () => { selected = '__all__'; render(); });
    btnReload.addEventListener('click', async () => { content.textContent = 'A carregar…'; lastDoc = null; try { await load(false); render(); } catch (e) {} });
    btnMore.addEventListener('click', async () => { try { await load(true); render(); } catch (e) {} });

    try { await load(false); render(); } catch (e) { return; }
    if (window.auditLog) window.auditLog('audit_view', { rows: rows.length });
  };
})();
