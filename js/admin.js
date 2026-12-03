/* ==========================================================================
   RÁDIO EBS CIDADELA - PAINEL DE ADMINISTRAÇÃO 
   Ranking de Músicas Mais Pedidas, Gestão do Linktree, Podcasts e KPIs
   ========================================================================== */

document.addEventListener('DOMContentLoaded', async () => {
  if (!window.db || typeof window.db.ready !== 'function') {
    document.body.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;min-height:100vh;background:#070913;color:#fff;text-align:center;padding:2rem;"><div><i class="ri-error-warning-fill" style="font-size:4rem;color:#ef4444;margin-bottom:1rem;display:block;"></i><h2 style="font-size:1.5rem;margin-bottom:0.5rem;">Erro de Ligação</h2><p style="color:var(--text-muted);">Não foi possível ligar aos serviços do painel. Verifica a ligação e recarrega a página.</p><button onclick="location.reload()" style="margin-top:1.5rem;padding:0.8rem 2rem;background:var(--primary-blue);color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:1rem;">Recarregar</button></div></div>';
    return;
  }
  try {
    await window.db.ready();
  } catch (error) {
    console.error('Falha ao inicializar base de dados:', error);
    document.body.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;min-height:100vh;background:#070913;color:#fff;text-align:center;padding:2rem;"><div><i class="ri-error-warning-fill" style="font-size:4rem;color:#ef4444;margin-bottom:1rem;display:block;"></i><h2 style="font-size:1.5rem;margin-bottom:0.5rem;">Erro de Base de Dados</h2><p style="color:var(--text-muted);">' + escapeHtml(error.message || 'Erro desconhecido') + '</p><button onclick="location.reload()" style="margin-top:1.5rem;padding:0.8rem 2rem;background:var(--primary-blue);color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:1rem;">Recarregar</button></div></div>';
    return;
  }
  initAdminAuth();
  initAdminTabs();
});

/* ==========================================================================
   SISTEMA DE FUNÇÕES & PERMISSÕES GRANULARES
   ========================================================================== */
const ALL_PERMISSIONS = [
  'access_aovivo',
  'manage_rundowns',
  'manage_songs',
  'manage_podcasts',
  'manage_announcements',
  'manage_links',
  'manage_messages',
  'manage_polls',
  'manage_calendar',
  'manage_tasks',
  'manage_memos',
  'manage_users',
  'system_config'
];

const ROLE_PRESETS = {
  super_admin: {
    title: 'Super Administrador',
    description: 'Acesso total irrestrito a todas as ferramentas, dados e gestão de utilizadores.',
    badgeClass: 'role-badge-super-admin',
    icon: 'ri-shield-star-fill',
    permissions: ALL_PERMISSIONS.reduce((acc, p) => ({ ...acc, [p]: true }), {})
  },
  editor: {
    title: 'Coordenador Editorial',
    description: 'Gestão completa de emissões, guiões, músicas, podcasts, notícias, agenda e tarefas.',
    badgeClass: 'role-badge-editor',
    icon: 'ri-edit-2-fill',
    permissions: {
      access_aovivo: true,
      manage_rundowns: true,
      manage_songs: true,
      manage_podcasts: true,
      manage_announcements: true,
      manage_links: true,
      manage_messages: true,
      manage_polls: true,
      manage_calendar: true,
      manage_tasks: true,
      manage_memos: true,
      manage_users: false,
      system_config: false
    }
  },
  broadcaster: {
    title: 'Locutor / Apresentador',
    description: 'Acesso focado no estúdio: Cockpit Ao Vivo, teleprompter, consulta de músicas e recados.',
    badgeClass: 'role-badge-broadcaster',
    icon: 'ri-mic-fill',
    permissions: {
      access_aovivo: true,
      manage_rundowns: false,
      manage_songs: true,
      manage_podcasts: false,
      manage_announcements: false,
      manage_links: false,
      manage_messages: false,
      manage_polls: false,
      manage_calendar: true,
      manage_tasks: true,
      manage_memos: true,
      manage_users: false,
      system_config: false
    }
  },
  technician: {
    title: 'Técnico de Som / Produção',
    description: 'Estúdio Ao Vivo, podcasts, alinhamentos técnicos e tarefas de produção.',
    badgeClass: 'role-badge-technician',
    icon: 'ri-sound-module-fill',
    permissions: {
      access_aovivo: true,
      manage_rundowns: true,
      manage_songs: false,
      manage_podcasts: true,
      manage_announcements: false,
      manage_links: false,
      manage_messages: false,
      manage_polls: false,
      manage_calendar: true,
      manage_tasks: true,
      manage_memos: true,
      manage_users: false,
      system_config: false
    }
  },
  social: {
    title: 'Comunicação & Redes',
    description: 'Gestão de mensagens de alunos, votações/sondagens escolares, notícias e links.',
    badgeClass: 'role-badge-social',
    icon: 'ri-share-forward-fill',
    permissions: {
      access_aovivo: false,
      manage_rundowns: false,
      manage_songs: false,
      manage_podcasts: false,
      manage_announcements: true,
      manage_links: true,
      manage_messages: true,
      manage_polls: true,
      manage_calendar: true,
      manage_tasks: true,
      manage_memos: true,
      manage_users: false,
      system_config: false
    }
  },
  custom: {
    title: 'Personalizado',
    description: 'Permissões modulares configuradas à medida para as funções específicas do membro.',
    badgeClass: 'role-badge-custom',
    icon: 'ri-settings-4-fill',
    permissions: {}
  }
};

window.currentUserProfile = null;

window.hasPermission = function (permissionKey) {
  if (!window.currentUserProfile) return true; // Fallback
  if (window.currentUserProfile.roleKey === 'super_admin') return true;
  if (window.currentUserProfile.status === 'suspended') return false;
  return Boolean(window.currentUserProfile.permissions && window.currentUserProfile.permissions[permissionKey]);
};

window.applyUserPermissionsToUI = function () {
  const profile = window.currentUserProfile;
  if (!profile) return;

  // Atualizar card do utilizador na sidebar
  const avatarEl = document.getElementById('sidebarUserAvatar');
  const nameEl = document.getElementById('sidebarUserName');
  const roleEl = document.getElementById('sidebarUserRole');

  if (avatarEl) {
    const initials = (profile.name || 'Admin').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || 'AD';
    avatarEl.textContent = initials;
    avatarEl.className = `sidebar-user-avatar avatar-bg-${profile.avatarColor || 'indigo'}`;
  }
  if (nameEl) nameEl.textContent = profile.name || 'Administrador';
  if (roleEl) {
    const preset = ROLE_PRESETS[profile.roleKey] || ROLE_PRESETS.super_admin;
    roleEl.innerHTML = `<i class="${preset.icon}"></i> ${escapeHtml(profile.roleTitle || preset.title)}`;
    roleEl.className = `sidebar-user-role ${preset.badgeClass}`;
  }

  // Filtrar itens de navegação e botões com data-permission
  document.querySelectorAll('[data-permission]').forEach(el => {
    const permKey = el.dataset.permission;
    if (permKey) {
      const allowed = window.hasPermission(permKey);
      el.style.display = allowed ? '' : 'none';
    }
  });
};

/* ---------- Segurança reforçada: política de palavra-passe, bloqueio e inatividade ---------- */
window.validateStrongPassword = function (pw) {
  if (!pw || pw.length < 12) return 'A palavra-passe deve ter pelo menos 12 caracteres.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) return 'Usa letras maiúsculas e minúsculas.';
  if (!/\d/.test(pw)) return 'Inclui pelo menos um número.';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Inclui pelo menos um símbolo (ex.: !@#$%&*).';
  if (/(.)\1{3,}/.test(pw) || /(1234|abcd|qwer|password|radio|cidadela)/i.test(pw)) return 'Evita sequências, repetições e palavras previsíveis.';
  return '';
};

window.generateStrongPassword = function (length = 20) {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*?-_+='];
  const all = sets.join('');
  const rnd = n => { const a = new Uint32Array(1); const max = Math.floor(0xFFFFFFFF / n) * n; do { crypto.getRandomValues(a); } while (a[0] >= max); return a[0] % n; };
  const out = sets.map(c => c[rnd(c.length)]);
  while (out.length < length) out.push(all[rnd(all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = rnd(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
};

const LOGIN_LOCK_KEY = 'adminLoginGuard';
function getLoginGuard() {
  try { return JSON.parse(localStorage.getItem(LOGIN_LOCK_KEY)) || { fails: 0, until: 0 }; } catch (e) { return { fails: 0, until: 0 }; }
}
function registerLoginFailure() {
  const g = getLoginGuard();
  g.fails += 1;
  g.last = Date.now();
  if (g.fails >= 3) g.until = Date.now() + Math.min(15 * 60 * 1000, 30000 * Math.pow(2, g.fails - 3));
  localStorage.setItem(LOGIN_LOCK_KEY, JSON.stringify(g));
}

function startIdleLogout(auth, minutes = 30) {
  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (auth.currentUser) { await auth.signOut(); window.location.reload(); }
    }, minutes * 60 * 1000);
  };
  ['click', 'keydown', 'mousemove', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, reset, { passive: true }));
  reset();
}

async function initAdminAuth() {
  const overlay = document.getElementById('adminAuthModal');
  const inputEmail = document.getElementById('adminEmailInput');
  const inputPassword = document.getElementById('adminPasswordInput');
  const btnLogin = document.getElementById('btnLogin');
  const authAlert = document.getElementById('authAlert');
  document.getElementById('btnLogout')?.addEventListener('click', logoutAdmin);
  const auth = window.firebaseServices.auth;

  if (!auth) {
    if (authAlert) authAlert.innerHTML = '<span style="color:#ef4444">SDK de autenticação indisponível.</span>';
    return;
  }

  await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
  auth.onAuthStateChanged(async user => {
    if (!user) {
      window.currentUserProfile = null;
      if (overlay) overlay.classList.add('active');
      return;
    }
    // Só entra quem as regras do servidor reconhecem como admin (/admins/{email} ativo).
    try {
      await window.firebaseServices.firestore.collection('admins').doc(String(user.email || '').toLowerCase()).get();
    } catch (denied) {
      if (window.auditLog) window.auditLog('admin_access_denied', { code: denied && denied.code || '' });
      alert('Esta conta não tem permissão para aceder ao painel.');
      await auth.signOut();
      window.location.reload();
      return;
    }
    try {
      await window.db.loadPrivateCollections();
    } catch (error) {
      console.warn('Aviso ao sincronizar coleções privadas do Firestore:', error);
    }

    // Identificar e inicializar o perfil RBAC do utilizador autenticado
    const users = window.db.getAdminUsers();
    let matchedUser = users.find(u => u.email && u.email.toLowerCase() === (user.email || '').toLowerCase());

    if (!matchedUser && users.length > 0) {
      alert('Esta conta não está autorizada a aceder ao painel.');
      await auth.signOut();
      window.location.reload();
      return;
    }

    if (!matchedUser) {
      // Primeira conta ou Super Admin padrão
      matchedUser = {
        id: user.uid,
        name: user.displayName || (user.email ? user.email.split('@')[0] : 'Admin'),
        email: user.email || '',
        roleKey: 'super_admin',
        roleTitle: 'Super Administrador',
        status: 'active',
        position: 'Administrador Geral',
        avatarColor: 'indigo',
        permissions: ALL_PERMISSIONS.reduce((acc, p) => ({ ...acc, [p]: true }), {})
      };
      window.db.saveAdminUser(matchedUser);
    }

    if (matchedUser.status === 'suspended') {
      alert('Esta conta de utilizador foi suspensa pelos administradores da rádio. O acesso ao painel foi bloqueado.');
      await auth.signOut();
      window.location.reload();
      return;
    }

    window.currentUserProfile = matchedUser;
    startIdleLogout(auth, 15);

    if (overlay) {
      overlay.classList.remove('active');
    }
    if (authAlert) {
      authAlert.innerHTML = '';
    }
    loadAdminDashboard();
    window.applyUserPermissionsToUI();
  });

  const handleEnterKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      btnLogin?.click();
    }
  };
  inputEmail?.addEventListener('keydown', handleEnterKey);
  inputPassword?.addEventListener('keydown', handleEnterKey);

  if (btnLogin) {
    btnLogin.addEventListener('click', async () => {
      const email = (inputEmail?.value || '').trim();
      const password = inputPassword?.value || '';

      if (!email || !password) {
        if (authAlert) {
          authAlert.innerHTML = '<span style="color: #ef4444; font-size: 0.85rem;"><i class="ri-error-warning-line"></i> Por favor preenche o email e a palavra-passe.</span>';
        }
        return;
      }

      const guard = getLoginGuard();
      if (guard.until > Date.now()) {
        const secs = Math.ceil((guard.until - Date.now()) / 1000);
        if (authAlert) authAlert.innerHTML = `<span style="color: #ef4444; font-size: 0.85rem;"><i class="ri-lock-line"></i> Acesso temporariamente bloqueado. Tenta novamente em ${secs}s.</span>`;
        return;
      }

      btnLogin.disabled = true;
      if (authAlert) authAlert.innerHTML = '<span style="color: var(--text-muted); font-size: 0.85rem;"><i class="ri-loader-4-line ri-spin"></i> A autenticar...</span>';
      try {
        await auth.signInWithEmailAndPassword(email, password);
        localStorage.removeItem(LOGIN_LOCK_KEY);
      } catch (error) {
        registerLoginFailure();
        if (window.auditLog) window.auditLog('login_failed', { attemptedEmail: email.slice(0, 140), code: error.code || '' });
        console.error('Firebase Auth sign-in error:', error.code, error.message, error);
        let msg = 'Email ou palavra-passe inválidos.';
        if (error.code === 'auth/invalid-credential' || error.code === 'auth/invalid-login-credentials') {
          msg = 'Credenciais incorretas (email ou palavra-passe incorretos).';
        } else if (error.code === 'auth/user-not-found') {
          msg = 'Credenciais incorretas.';
        } else if (error.code === 'auth/wrong-password') {
          msg = 'Credenciais incorretas.';
        } else if (error.code === 'auth/too-many-requests') {
          msg = 'Demasiadas tentativas falhadas. Aguarda alguns minutos.';
        } else if (error.code === 'auth/operation-not-allowed') {
          msg = 'O método Email/Password não está ativado no Firebase Console (Authentication > Sign-in method).';
        } else if (error.code === 'auth/invalid-email') {
          msg = 'Formato de email inválido.';
        } else if (error.code === 'auth/user-disabled') {
          msg = 'Esta conta foi desativada no Firebase Authentication.';
        }
        if (authAlert) {
          authAlert.innerHTML = `<span style="color: #ef4444; font-size: 0.85rem; line-height: 1.35; display: inline-block;"><i class="ri-error-warning-line"></i> ${msg}</span>`;
        }
      }
      btnLogin.disabled = false;
    });
  }

}

async function logoutAdmin() {
  await window.firebaseServices.auth.signOut();
  window.location.reload();
}

function initAdminTabs() {
  document.querySelectorAll('.sidebar-nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      if (target) switchAdminSection(target);
    });
  });
  initAoVivoClock();
}

function loadAdminDashboard() {
  adminDashboardReady = true;
  try { updateKPIs(); } catch (e) { console.error('Erro em updateKPIs:', e); }
  try { renderSongRankingTable(); } catch (e) { console.error('Erro em renderSongRankingTable:', e); }
  try { renderAdminLinksTable(); } catch (e) { console.error('Erro em renderAdminLinksTable:', e); }
  try { renderAdminPodcastsTable(); } catch (e) { console.error('Erro em renderAdminPodcastsTable:', e); }
  try { renderAdminAnnouncementsTable(); } catch (e) { console.error('Erro em renderAdminAnnouncementsTable:', e); }
  try { renderAdminMessagesTable(); } catch (e) { console.error('Erro em renderAdminMessagesTable:', e); }
  // Initialize Google Calendar (replaces old renderSharedCalendar)
  try {
    if (typeof GCal !== 'undefined') {
      window.CALENDAR_CATEGORY_COLORS = CALENDAR_CATEGORY_COLORS;
      GCal.init();
    }
  } catch (e) { console.error('Erro em GCal.init:', e); }
  try { renderAdminUsersTable(); } catch (e) { console.error('Erro em renderAdminUsersTable:', e); }
  try { renderRundownsList(); } catch (e) { console.error('Erro em renderRundownsList:', e); }
  try { renderTeamMemos(); } catch (e) { console.error('Erro em renderTeamMemos:', e); }
  try { renderTasksView(); } catch (e) { console.error('Erro em renderTasksView:', e); }
  try { renderAdminPollsTable(); } catch (e) { console.error('Erro em renderAdminPollsTable:', e); }
  try { if (typeof renderAdminNerdAlert === 'function') renderAdminNerdAlert(); } catch (e) { console.error('Erro em renderAdminNerdAlert:', e); }
  try { if (typeof renderAdminTeamMembers === 'function') renderAdminTeamMembers(); } catch (e) { console.error('Erro em renderAdminTeamMembers:', e); }
  try { if (typeof renderAdminSabesQueSection === 'function') renderAdminSabesQueSection(); } catch (e) { console.error('Erro em renderAdminSabesQueSection:', e); }
  try { if (typeof renderAdminEconomiaSection === 'function') renderAdminEconomiaSection(); } catch (e) { console.error('Erro em renderAdminEconomiaSection:', e); }
  try { renderAdminOverview(); } catch (e) { console.error('Erro em renderAdminOverview:', e); }
  try { renderAoVivo(); } catch (e) { console.error('Erro em renderAoVivo:', e); }
  try { initIntervalBellTimer(); } catch (e) { console.error('Erro em initIntervalBellTimer:', e); }
}


function updateKPIs() {
  const suggestions = window.db.getSuggestions();
  const pending = suggestions.filter(s => s.status === 'pending');
  const links = window.db.getLinks().filter(l => l.active !== false);
  const unreadMessages = window.db.getMessages().filter(message => message.status === 'unread');
  const activeTasks = window.db.getTasks ? window.db.getTasks().filter(t => t.status !== 'done') : [];
  const activeNerd = window.db.getActiveNerdChallenge ? window.db.getActiveNerdChallenge() : null;
  const nerdSubs = window.db.getNerdSubmissions ? window.db.getNerdSubmissions(activeNerd ? activeNerd.id : null) : [];

  const sideSongs = document.getElementById('sideKpiSongs');
  const sideMessages = document.getElementById('sideKpiMessages');
  const sideLinks = document.getElementById('sideKpiLinks');
  const badgeSongs = document.getElementById('sideNavBadgeSongs');
  const badgeMessages = document.getElementById('sideNavBadgeMessages');
  const badgeTasks = document.getElementById('sideNavBadgeTasks');
  const badgeNerd = document.getElementById('sideNavBadgeNerd');

  if (sideSongs) sideSongs.innerText = pending.length;
  if (sideMessages) sideMessages.innerText = unreadMessages.length;
  if (sideLinks) sideLinks.innerText = links.length;

  if (badgeSongs) {
    badgeSongs.innerText = pending.length > 0 ? pending.length : '';
  }
  if (badgeMessages) {
    badgeMessages.innerText = unreadMessages.length > 0 ? unreadMessages.length : '';
  }
  if (badgeTasks) {
    badgeTasks.innerText = activeTasks.length > 0 ? activeTasks.length : '';
  }
  if (badgeNerd) {
    badgeNerd.innerText = activeNerd ? (nerdSubs.length > 0 ? String(nerdSubs.length) : 'ON') : '';
  }
}

/* ==========================================================================
   1. GESTÃO E RANKING DAS MÚSICAS MAIS SUGERIDAS
   ========================================================================== */
const audioPreviewObj = { paused: true };
let audioPreviewRequest = 0;
let activePreviewSongKey = null;
let currentSongFilterState = {
  status: 'all',
  source: 'all',
  safety: 'all',
  sort: 'most_requested',
  search: ''
};

function formatSongRequestDate(latestTs, firstTs = 0, count = 1) {
  const ts = Number(latestTs) || Number(firstTs) || 0;
  if (!ts || ts <= 0) return null;
  try {
    const dt = new Date(ts);
    if (isNaN(dt.getTime())) return null;
    const d = String(dt.getDate()).padStart(2, '0');
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const y = dt.getFullYear();
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const shortDate = `${d}/${m}/${y}`;
    const label = `${shortDate} · ${hh}:${mm}`;
    const fullPt = new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(dt);
    let tooltip = count > 1 ? `Último pedido: ${fullPt}` : `Pedida em: ${fullPt}`;
    if (count > 1 && firstTs && firstTs !== latestTs) {
      const fdt = new Date(Number(firstTs));
      if (!isNaN(fdt.getTime())) {
        const firstPt = new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(fdt);
        tooltip += ` | 1º pedido: ${firstPt}`;
      }
    }
    return { label, shortDate, tooltip };
  } catch (_) {
    return null;
  }
}
window.formatSongRequestDate = formatSongRequestDate;

function buildGroupedSongsList(suggestions) {
  const map = new Map();
  (suggestions || []).forEach(item => {
    if (!item) return;
    const rawTitle = String(item.songTitle || item.title || '').trim();
    const rawArtist = String(item.artist || '').trim();
    if (!rawTitle && !rawArtist) return;

    const displayTitle = rawTitle || 'Música sem título';
    const displayArtist = rawArtist || 'Artista não especificado';
    const artwork = item.artwork || item.cover || 'assets/logo-radio.jpg';
    const previewUrl = item.previewUrl || '';
    const key = `${displayTitle.toLowerCase()}___${displayArtist.toLowerCase()}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        songTitle: displayTitle,
        title: displayTitle,
        artist: displayArtist,
        artwork,
        cover: artwork,
        previewUrl,
        count: 0,
        ids: [],
        dtClasses: [],
        studentIdentities: [],
        requests: [],
        hasWeb: false,
        hasDT: false,
        latestTimestamp: 0,
        firstTimestamp: 0,
        status: item.status || 'pending',
        isExplicit: false,
        explicitOverrides: []
      });
    }

    const group = map.get(key);
    group.count += 1;
    if (item.id) group.ids.push(item.id);
    if (!group.previewUrl && previewUrl) group.previewUrl = previewUrl;
    if (group.artwork === 'assets/logo-radio.jpg' && artwork !== 'assets/logo-radio.jpg') group.artwork = artwork;

    const ts = (() => {
      const raw = item.timestamp !== undefined ? item.timestamp : item.createdAt;
      if (typeof raw === 'number' && !isNaN(raw)) return raw;
      if (raw && typeof raw.toMillis === 'function') return raw.toMillis();
      if (raw && typeof raw.seconds === 'number') return raw.seconds * 1000;
      if (typeof raw === 'string' && raw.trim()) {
        const n = Number(raw);
        if (!isNaN(n) && n > 0) return n;
        const parsed = Date.parse(raw);
        if (!isNaN(parsed)) return parsed;
      }
      const m = String(item.id || '').match(/(\d{13})/);
      return m ? Number(m[1]) : 0;
    })();
    if (ts > group.latestTimestamp) group.latestTimestamp = ts;
    if (ts > 0 && (!group.firstTimestamp || ts < group.firstTimestamp)) group.firstTimestamp = ts;

    // Parsing rigoroso e profissional de quem pediu:
    const rawTeacher = String(item.teacherName || item.studentName || item.name || '').trim();
    const rawClass = String(item.studentClass || '').trim();
    const isDt = item.source === 'dt';

    let studentName = '';
    let studentMeta = '';

    if (isDt) {
      studentName = rawTeacher ? `Prof. ${rawTeacher.replace(/^Prof\.?\s*/i, '')}` : 'Diretor de Turma';
      studentMeta = rawClass ? `Turma ${rawClass}` : 'Sugestão DT';
    } else {
      const alunoMatch = rawTeacher.match(/^Aluno:\s*([^(]+)(?:\(([^)]+)\))?/i);
      if (alunoMatch) {
        studentName = alunoMatch[1].trim();
        studentMeta = alunoMatch[2] ? alunoMatch[2].trim() : (rawClass ? `Turma ${rawClass}` : '');
      } else if (rawTeacher) {
        studentName = rawTeacher;
        studentMeta = rawClass ? `Turma ${rawClass}` : '';
      } else if (rawClass) {
        studentName = 'Aluno';
        studentMeta = `Turma ${rawClass}`;
      } else {
        studentName = 'Aluno da Escola';
        studentMeta = 'Web';
      }
    }

    let dateFormatted = 'Data recente';
    let timeFormatted = '';
    if (ts > 0) {
      const dt = new Date(ts);
      if (!isNaN(dt.getTime())) {
        dateFormatted = new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(dt);
        timeFormatted = new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit' }).format(dt);
      }
    }

    const fullWho = studentMeta ? `${studentName} (${studentMeta})` : studentName;
    const fullWhen = timeFormatted ? `${dateFormatted} às ${timeFormatted}` : dateFormatted;

    group.requests.push({
      id: item.id || '',
      name: studentName,
      meta: studentMeta,
      who: fullWho,
      when: fullWhen,
      dateFormatted,
      timeFormatted,
      timestamp: ts,
      isDt,
      source: item.source || 'web'
    });

    if (item.source === 'dt') {
      group.hasDT = true;
      if (rawClass) {
        const dtLabel = rawTeacher ? `${rawClass} (${rawTeacher})` : rawClass;
        if (!group.dtClasses.includes(dtLabel)) group.dtClasses.push(dtLabel);
      }
    } else {
      group.hasWeb = true;
      if (!group.studentIdentities.includes(fullWho)) {
        group.studentIdentities.push(fullWho);
      }
    }

    if (typeof item.explicit === 'boolean') {
      group.explicitOverrides.push(item.explicit);
    }

    // Se houver algum pedido pendente no grupo, mantém o estado pendente em destaque
    if (item.status === 'pending') group.status = 'pending';
  });

  map.forEach(group => {
    const dictExplicit = typeof window.isExplicitSong === 'function'
      ? window.isExplicitSong(group.songTitle, group.artist)
      : false;
    group.isExplicit = group.trackExplicitness === 'explicit' || dictExplicit;
    group.requests.sort((a, b) => b.timestamp - a.timestamp);
  });

  return Array.from(map.values());
}
window.buildGroupedSongsList = buildGroupedSongsList;
window.updateKPIs = updateKPIs;

// A página 'Músicas Pedidas' vive agora em js/songs-hub.js (+ js/explicit-engine.js)
function renderSongRankingTable() {
  if (window.SongsHub) window.SongsHub.render();
}

window.playAudioPreview = function (url, songKey = '') {
  if (window.WavePlayer) window.WavePlayer.playKey(songKey || url, 'songs');
};

window.stopAudioPreview = function () {
  if (window.WavePlayer) window.WavePlayer.stop();
};

window.changeGroupStatus = function (ids, newStatus) {
  (ids || []).forEach(id => window.db.updateSuggestionStatus(id, newStatus));
  updateKPIs();
  renderSongRankingTable();
  if (typeof renderAoVivoSongs === 'function') renderAoVivoSongs(currentAoVivoSongFilter);
};

window.deleteSongGroup = function (ids, songTitle) {
  if (!confirm(`Eliminar os pedidos da música "${songTitle}"?`)) return;
  (ids || []).forEach(id => {
    if (window.db.cache && Array.isArray(window.db.cache.suggestions)) {
      window.db.cache.suggestions = window.db.cache.suggestions.filter(s => s.id !== id);
    }
    window.db.remove('suggestions', id).catch(console.error);
  });
  updateKPIs();
  renderSongRankingTable();
  if (typeof renderAoVivoSongs === 'function') renderAoVivoSongs(currentAoVivoSongFilter);
  showToast(`Pedidos de "${songTitle}" eliminados.`, 'info');
};

window.copyTopSongsPlaylist = function () {
  const grouped = buildGroupedSongsList(window.db.getSuggestions())
    .filter(s => s.status === 'pending')
    .sort((a, b) => b.count - a.count);

  if (grouped.length === 0) {
    showToast('Não existem músicas pendentes para copiar.', 'warning');
    return;
  }

  const text = grouped
    .map((s, idx) => `${idx + 1}. ${s.songTitle} — ${s.artist} (${s.count}x)`)
    .join('\n');

  navigator.clipboard.writeText(text).then(() => {
    showToast(`Alinhamento com ${grouped.length} música(s) pendentes copiado!`, 'success');
  }).catch(() => {
    showToast('Não foi possível copiar para a área de transferência.', 'error');
  });
};

window.exportSongsRankingCSV = function () {
  const grouped = buildGroupedSongsList(window.db.getSuggestions()).sort((a, b) => b.count - a.count);
  if (grouped.length === 0) {
    showToast('Não existem músicas para exportar.', 'warning');
    return;
  }

  const escCsv = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const rows = [
    ['Posicao', 'Titulo', 'Artista', 'Pedidos', 'Estado', 'Quem Pediu', 'Quando Pediu', 'Origem'],
    ...grouped.map((s, idx) => [
      idx + 1,
      s.songTitle,
      s.artist,
      s.count,
      s.status,
      (s.requests && s.requests.length) ? s.requests.map(r => r.who).join('; ') : (s.studentIdentities || []).join('; ') || 'Aluno',
      (s.requests && s.requests.length) ? s.requests.map(r => r.when).join('; ') : (formatSongRequestDate(s.latestTimestamp)?.label || ''),
      [s.hasWeb ? 'Alunos' : '', ...s.dtClasses.map(c => `DT ${c}`)].filter(Boolean).join(' | ')
    ])
  ];

  const csv = '\uFEFF' + rows.map(r => r.map(escCsv).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `radio-wave-ranking-musicas-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Ranking exportado em CSV!', 'success');
};

window.clearAllSuggestions = function () {
  if (confirm('Tens a certeza de que queres eliminar TODAS as sugestões de música?')) {
    stopAudioPreview();
    window.db.clearSuggestions();
    updateKPIs();
    renderSongRankingTable();
  }
};

/* ==========================================================================
   2. GESTÃO DO LINKTREE (LINKS RÁPIDOS)
   ========================================================================== */
function renderAdminLinksTable() {
  const tbody = document.getElementById('linksAdminTbody');
  if (!tbody) return;

  const links = window.db.getLinks();
  if (links.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">Nenhum link configurado.</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  links.forEach(link => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <i class="${link.icon || 'ri-link'}"></i> <strong>${escapeHtml(link.title)}</strong>
        ${link.subtitle ? `<br><small style="color: var(--text-muted);">${escapeHtml(link.subtitle)}</small>` : ''}
      </td>
      <td style="font-size: 0.85rem;"><a href="${link.url}" target="_blank">${escapeHtml(link.url)}</a></td>
      <td>${link.badge ? `<span class="linktree-badge">${escapeHtml(link.badge)}</span>` : '-'}</td>
      <td>
        <span class="status-badge ${link.active !== false ? 'status-played' : 'status-archived'}">
          ${link.active !== false ? 'Ativo' : 'Inativo'}
        </span>
      </td>
      <td>
        <button class="btn-action" onclick="toggleLinkActive('${link.id}')"><i class="ri-toggle-line"></i> Alternar</button>
        <button class="btn-action" style="color: #ef4444;" onclick="deleteLinkItem('${link.id}')"><i class="ri-delete-bin-line"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.toggleLinkActive = function (id) {
  window.db.toggleLink(id);
  updateKPIs();
  renderAdminLinksTable();
};

window.deleteLinkItem = function (id) {
  if (confirm('Eliminar este link do Linktree?')) {
    window.db.deleteLink(id);
    updateKPIs();
    renderAdminLinksTable();
  }
};

window.saveNewLink = function (e) {
  e.preventDefault();
  const title = document.getElementById('linkTitleInput').value.trim();
  const subtitle = document.getElementById('linkSubInput').value.trim();
  const url = document.getElementById('linkUrlInput').value.trim();
  const icon = document.getElementById('linkIconInput').value.trim() || 'ri-link';
  const badge = document.getElementById('linkBadgeInput').value.trim();

  if (!title || !url) {
    showToast('Por favor, preenche o título e o URL do link.', 'warning');
    return;
  }

  window.db.addLink({ title, subtitle, url, icon, badge });
  document.getElementById('addLinkForm').reset();
  closeModal('addLinkModal');
  updateKPIs();
  renderAdminLinksTable();
  showToast('Link adicionado com sucesso ao Linktree!', 'success');
};

/* ==========================================================================
   3. GESTÃO DE PODCASTS & SPOTIFY
   ========================================================================== */

window.parseSpotifyUrl = function (url) {
  if (!url) return null;
  const cleanUrl = url.trim();

  // Caso seja código embed iframe <iframe src="...">
  const iframeMatch = cleanUrl.match(/src=["']([^"']+)["']/i);
  if (iframeMatch) {
    const src = iframeMatch[1];
    return { isSpotify: src.includes('spotify.com'), embedUrl: src, originalUrl: src };
  }

  // spotify:episode:ID ou spotify:show:ID
  const uriMatch = cleanUrl.match(/spotify:(episode|show):([a-zA-Z0-9]+)/i);
  if (uriMatch) {
    const type = uriMatch[1];
    const id = uriMatch[2];
    return {
      isSpotify: true,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
      originalUrl: `https://open.spotify.com/${type}/${id}`
    };
  }

  // https://open.spotify.com/episode/ID ou /show/ID
  const httpMatch = cleanUrl.match(/open\.spotify\.com\/(episode|show)\/([a-zA-Z0-9]+)/i);
  if (httpMatch) {
    const type = httpMatch[1];
    const id = httpMatch[2];
    return {
      isSpotify: true,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
      originalUrl: cleanUrl.split('?')[0]
    };
  }

  // https://open.spotify.com/embed/episode/ID
  if (cleanUrl.includes('open.spotify.com/embed/')) {
    return { isSpotify: true, embedUrl: cleanUrl, originalUrl: cleanUrl };
  }

  return { isSpotify: false, embedUrl: null, originalUrl: cleanUrl, audioUrl: cleanUrl };
};

let _spotifyOembedTimer = null;
let _spotifyShowTimer = null;

async function fetchSpotifyOembed(url) {
  const clean = String(url || '').trim();
  if (!/open\.spotify\.com\/(episode|show)\//i.test(clean)) return null;
  try {
    const res = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(clean));
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

function smartDetectEpisodeMeta(titleText) {
  const t = String(titleText || '').toLowerCase();
  const catSel = document.getElementById('podCategoryInput');
  const portalSel = document.getElementById('podPortalInput');
  const discInput = document.getElementById('podDisciplineInput');
  if (!catSel) return;

  // Só deteta automaticamente se o utilizador ainda estiver no valor por defeito ('Geral')
  if (catSel.value && catSel.value !== 'Geral') return;

  const customShows = window.db && window.db.getPodcastShows ? window.db.getPodcastShows() : [];
  const matchedShow = customShows.find(sh => sh.title && t.includes(sh.title.toLowerCase()));
  if (matchedShow) {
    catSel.value = matchedShow.title;
    if (typeof togglePodDisciplineField === 'function') togglePodDisciplineField();
    return;
  }

  if (t.includes('sabias que') || t.includes('sabes que')) {
    catSel.value = 'Sabias que';
    if (typeof togglePodDisciplineField === 'function') togglePodDisciplineField();
    const disciplines = ['Economia', 'Matemática', 'História', 'Biologia', 'Física', 'Química', 'Português', 'Geografia', 'Inglês', 'Filosofia', 'Ciências'];
    const foundDisc = disciplines.find(d => t.includes(d.toLowerCase()));
    if (discInput && !discInput.value.trim()) discInput.value = foundDisc || 'Economia';
    if (portalSel && (!foundDisc || foundDisc === 'Economia')) portalSel.value = 'economia';
  } else if (t.includes('mito ou verdade')) {
    catSel.value = 'Mito ou verdade';
    if (portalSel) portalSel.value = 'economia';
  } else if (t.includes('nerd alert') || t.includes('alerta nerd')) {
    catSel.value = 'Nerd Alert';
  } else if (t.includes('economia')) {
    catSel.value = 'Economia';
    if (portalSel) portalSel.value = 'economia';
  }
}

window.autoFillPodcastShowFromSpotify = function (val) {
  if (_spotifyShowTimer) clearTimeout(_spotifyShowTimer);
  if (!/open\.spotify\.com\/(episode|show)\//i.test(String(val || ''))) return;
  _spotifyShowTimer = setTimeout(async () => {
    const data = await fetchSpotifyOembed(val);
    if (!data) return;
    const titleEl = document.getElementById('showTitleInput');
    const coverEl = document.getElementById('showCoverInput');
    let filled = false;
    if (titleEl && !titleEl.value.trim() && data.title) {
      titleEl.value = data.title.trim();
      recommendPodcastShowStyle(titleEl.value);
      filled = true;
    }
    if (coverEl && !coverEl.value.trim() && data.thumbnail_url) {
      coverEl.value = data.thumbnail_url;
      updatePodcastShowCoverPreview(data.thumbnail_url);
      filled = true;
    }
    if (filled) showToast('Nome e capa preenchidos automaticamente do Spotify!', 'success');
  }, 260);
};

window.handlePodcastUrlInput = function (value) {
  const previewWrapper = document.getElementById('podPreviewWrapper');
  const previewContainer = document.getElementById('podPreviewFrameContainer');
  const previewBadge = document.getElementById('podPreviewBadge');
  if (!previewWrapper || !previewContainer) return;

  if (!value || value.trim().length < 5) {
    previewWrapper.style.display = 'none';
    previewContainer.innerHTML = '';
    return;
  }

  const parsed = window.parseSpotifyUrl(value);
  previewWrapper.style.display = 'block';

  if (parsed && parsed.isSpotify && parsed.embedUrl) {
    if (previewBadge) previewBadge.innerHTML = '<i class="ri-spotify-fill" style="color:#1db954;"></i> Spotify Embed · Auto-fill';
    previewContainer.innerHTML = `
      <iframe src="${parsed.embedUrl}" width="100%" height="152" frameBorder="0" allowfullscreen=""
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy" style="border-radius: 12px;"></iframe>
    `;
    if (_spotifyOembedTimer) clearTimeout(_spotifyOembedTimer);
    _spotifyOembedTimer = setTimeout(async () => {
      const data = await fetchSpotifyOembed(parsed.originalUrl || value);
      if (!data) return;
      const titleInput = document.getElementById('podTitleInput');
      const thumbInput = document.getElementById('podThumbnailInput');
      let autoFilled = [];
      if (titleInput && !titleInput.value.trim() && data.title) {
        titleInput.value = data.title.trim();
        autoFilled.push('título');
        smartDetectEpisodeMeta(data.title);
      }
      if (thumbInput && !thumbInput.value.trim() && data.thumbnail_url) {
        thumbInput.value = data.thumbnail_url;
        updatePodThumbPreview(data.thumbnail_url);
        autoFilled.push('capa');
      }
      if (autoFilled.length) {
        showToast(`Preenchido automaticamente do Spotify (${autoFilled.join(' e ')})!`, 'success');
      }
    }, 260);
  } else {
    if (previewBadge) previewBadge.innerHTML = '<i class="ri-volume-up-line"></i> Áudio Direto';
    previewContainer.innerHTML = `
      <audio controls src="${value}" style="width: 100%; border-radius: 8px; margin-top: 0.25rem;">
        O teu navegador não suporta este áudio.
      </audio>
    `;
  }
};

window.handlePodCoverFileUpload = async function (file) {
  if (!file || typeof window.imageFileToBase64 !== 'function') return;
  const statusEl = document.getElementById('podThumbStatus');
  if (statusEl) statusEl.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> A converter foto para Base64...';
  try {
    const res = await window.imageFileToBase64(file, {
      maxWidth: 640,
      maxHeight: 640,
      quality: 0.84,
      maxBase64Chars: 240000
    });
    const thumbInput = document.getElementById('podThumbnailInput');
    if (thumbInput) thumbInput.value = res.dataUrl;
    updatePodThumbPreview(res.dataUrl, res.sizeKB);
    showToast(`Capa do episódio convertida para Base64 (${res.sizeKB} KB).`, 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao carregar imagem.', 'error');
  }
};

window.updatePodThumbPreview = function (val, sizeKB = null) {
  const preview = document.getElementById('podThumbPreview');
  const statusEl = document.getElementById('podThumbStatus');
  const clean = String(val || '').trim();
  if (preview) {
    preview.src = clean || 'assets/logo-radio.jpg';
  }
  if (statusEl) {
    if (clean.startsWith('data:image/')) {
      const kb = sizeKB || Math.max(1, Math.round((clean.length * 0.75) / 1024));
      statusEl.innerHTML = `<i class="ri-checkbox-circle-fill" style="color:#34d399;"></i> Foto Base64 pronta (${kb} KB — alojamento gratuito)`;
    } else if (clean) {
      statusEl.innerHTML = '<i class="ri-link" style="color:#38bdf8;"></i> URL externo configurado';
    } else {
      statusEl.innerHTML = '<i class="ri-image-line"></i> Alojamento 100% gratuito em Base64 ou ligação direta.';
    }
  }
};

window.clearPodCoverImage = function () {
  const thumbInput = document.getElementById('podThumbnailInput');
  const fileInput = document.getElementById('podCoverFileInput');
  if (thumbInput) thumbInput.value = '';
  if (fileInput) fileInput.value = '';
  updatePodThumbPreview('');
};

window.togglePodDisciplineField = function () {
  setTimeout(() => { if (typeof refreshEpisodeSmartSuggestions === 'function') refreshEpisodeSmartSuggestions(true); }, 0);
  const cat = String(document.getElementById('podCategoryInput')?.value || '').trim().toLowerCase();
  const field = document.getElementById('podDisciplineField');
  if (field) field.style.display = cat === 'sabias que' ? '' : 'none';
  const dl = document.getElementById('podDisciplineList');
  if (dl && window.db && window.db.getPodcasts) {
    const names = new Set(['Economia']);
    window.db.getPodcasts().forEach(p => { if (p.discipline) names.add(String(p.discipline).trim()); });
    dl.innerHTML = Array.from(names).map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
  }
};

function syncPodcastShowOptions() {
  const shows = window.db && window.db.getPodcastShows ? window.db.getPodcastShows() : [];
  const catSel = document.getElementById('podCategoryInput');
  if (catSel) {
    let grp = catSel.querySelector('optgroup[data-custom-shows]');
    if (!grp) {
      grp = document.createElement('optgroup');
      grp.label = 'Podcasts Criados';
      grp.setAttribute('data-custom-shows', 'true');
      catSel.insertBefore(grp, catSel.firstChild);
    }
    const prev = catSel.value;
    grp.innerHTML = shows.map(sh => `<option value="${escapeHtml(sh.title)}" data-show-id="${escapeHtml(sh.id)}">${escapeHtml(sh.title)}</option>`).join('');
    grp.style.display = shows.length ? '' : 'none';
    if (prev && Array.from(catSel.options).some(o => o.value === prev)) catSel.value = prev;
  }
  const filterSel = document.getElementById('adminPodShowFilter');
  if (filterSel) {
    const prevF = filterSel.value || 'all';
    const fixed = ['Nerd Alert', 'Sabias que', 'Mito ou verdade', 'Economia', 'Entrevistas', 'Debates', 'Música', 'Ciência & Escola', 'Emissão Especial', 'Desporto', 'Geral'];
    const names = [...shows.map(sh => sh.title), ...fixed.filter(f => !shows.some(sh => sh.title.toLowerCase() === f.toLowerCase()))];
    filterSel.innerHTML = '<option value="all">Todos os podcasts</option>' + names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    if (Array.from(filterSel.options).some(o => o.value === prevF)) filterSel.value = prevF;
  }
}

const BUILTIN_PODCAST_SHOWS = [
  { builtInKey: 'nerd', title: 'Nerd Alert', description: 'Desafios, enigmas e curiosidades para os mais curiosos da escola.', color: '#d97706', icon: 'ri-flashlight-fill', portal: 'main' },
  { builtInKey: 'sabias', title: 'Sabias que', description: 'Curiosidades rápidas por disciplina, em formato de podcast.', color: '#7c3aed', icon: 'ri-lightbulb-flash-line', portal: 'economia' },
  { builtInKey: 'economia', title: 'Economia em Frequência', description: 'O projeto temático de economia da Rádio Wave: mitos, verdades e literacia financeira.', color: '#15803d', icon: 'ri-line-chart-line', portal: 'economia' },
  { builtInKey: 'mito', title: 'Mito ou verdade', description: 'Economia em Frequência: desmontamos mitos financeiros e factos económicos.', color: '#16a34a', icon: 'ri-scales-3-line', portal: 'economia' }
];

const SHOW_ICON_CHOICES = [
  'ri-mic-2-fill', 'ri-flashlight-fill', 'ri-lightbulb-flash-line', 'ri-scales-3-line',
  'ri-line-chart-line', 'ri-music-2-fill', 'ri-chat-voice-fill', 'ri-trophy-fill', 'ri-book-open-line'
];

let _showUserTouchedStyle = false;

window.updatePodcastShowCoverPreview = function (val) {
  const img = document.getElementById('showCoverPreview');
  if (img) img.src = (val && val.trim()) ? val.trim() : 'assets/logo-radio.jpg';
};

window.selectPodcastShowIcon = function (iconClass) {
  _showUserTouchedStyle = true;
  const input = document.getElementById('showIconInput');
  if (input) input.value = iconClass;
  renderPodcastShowIconPicker(iconClass);
};

function renderPodcastShowIconPicker(selected) {
  const wrap = document.getElementById('showIconPicker');
  if (!wrap) return;
  const cur = selected || document.getElementById('showIconInput')?.value || 'ri-mic-2-fill';
  wrap.innerHTML = SHOW_ICON_CHOICES.map(ic => `
    <button type="button" class="btn-action btn-sm"
      style="padding: 0.4rem 0.55rem; ${ic === cur ? 'background: rgba(29,185,84,0.22); border-color: #1db954; color: #34d399;' : ''}"
      onclick="selectPodcastShowIcon('${ic}')" title="${ic}">
      <i class="${ic}"></i>
    </button>`).join('');
}

window.recommendPodcastShowStyle = function (titleText) {
  if (_showUserTouchedStyle) return;
  const t = String(titleText || '').toLowerCase();
  let icon = 'ri-mic-2-fill', color = '#1db954', portal = null;
  if (t.includes('nerd') || t.includes('alerta')) { icon = 'ri-flashlight-fill'; color = '#d97706'; }
  else if (t.includes('sabias') || t.includes('curios')) { icon = 'ri-lightbulb-flash-line'; color = '#7c3aed'; }
  else if (t.includes('mito') || t.includes('verdade')) { icon = 'ri-scales-3-line'; color = '#15803d'; portal = 'economia'; }
  else if (t.includes('econom') || t.includes('dinheiro')) { icon = 'ri-line-chart-line'; color = '#16a34a'; portal = 'economia'; }
  else if (t.includes('músic') || t.includes('music')) { icon = 'ri-music-2-fill'; color = '#a855f7'; }
  else if (t.includes('desport') || t.includes('futebol')) { icon = 'ri-trophy-fill'; color = '#0284c7'; }
  else if (t.includes('debate') || t.includes('entrev') || t.includes('convers')) { icon = 'ri-chat-voice-fill'; color = '#e4232a'; }
  else if (t.includes('livro') || t.includes('histór') || t.includes('escola')) { icon = 'ri-book-open-line'; color = '#ea580c'; }
  const iconEl = document.getElementById('showIconInput');
  const colorEl = document.getElementById('showColorInput');
  const portalEl = document.getElementById('showPortalInput');
  if (iconEl) iconEl.value = icon;
  if (colorEl) colorEl.value = color;
  if (portal && portalEl) portalEl.value = portal;
  renderPodcastShowIconPicker(icon);
};

window.openPodcastShowModal = function (id = '', builtInKey = '') {
  _showUserTouchedStyle = false;
  const modalTitle = document.getElementById('podcastShowModalTitle');
  const idInput = document.getElementById('showIdInput');
  const biInput = document.getElementById('showBuiltInKeyInput');
  const titleInput = document.getElementById('showTitleInput');
  const descInput = document.getElementById('showDescInput');
  const coverInput = document.getElementById('showCoverInput');
  const colorInput = document.getElementById('showColorInput');
  const iconInput = document.getElementById('showIconInput');
  const portalInput = document.getElementById('showPortalInput');
  const deleteBtn = document.getElementById('showDeleteBtn');
  const spotInput = document.getElementById('showSpotifyUrlInput');
  if (spotInput) spotInput.value = '';

  const savedShows = window.db && window.db.getPodcastShows ? window.db.getPodcastShows() : [];
  let sh = id ? savedShows.find(s => String(s.id) === String(id)) : null;
  if (!sh && builtInKey) {
    sh = savedShows.find(s => s.builtInKey === builtInKey) || BUILTIN_PODCAST_SHOWS.find(b => b.builtInKey === builtInKey);
  }

  if (sh) {
    _showUserTouchedStyle = true;
    if (modalTitle) modalTitle.textContent = sh.builtInKey ? `Personalizar "${sh.title}"` : 'Editar Podcast';
    if (idInput) idInput.value = sh.id || '';
    if (biInput) biInput.value = sh.builtInKey || builtInKey || '';
    if (titleInput) titleInput.value = sh.title || '';
    if (descInput) descInput.value = sh.description || '';
    if (coverInput) coverInput.value = sh.cover || '';
    if (colorInput) colorInput.value = sh.color || '#1db954';
    if (iconInput) iconInput.value = sh.icon || 'ri-mic-2-fill';
    if (portalInput) portalInput.value = sh.portal || 'main';
    updatePodcastShowCoverPreview(sh.cover || '');
    renderPodcastShowIconPicker(sh.icon || 'ri-mic-2-fill');
    if (deleteBtn) deleteBtn.style.display = 'inline-flex';
  } else {
    if (modalTitle) modalTitle.textContent = 'Criar Novo Podcast';
    if (idInput) idInput.value = '';
    if (biInput) biInput.value = '';
    if (titleInput) titleInput.value = '';
    if (descInput) descInput.value = '';
    if (coverInput) coverInput.value = '';
    if (colorInput) colorInput.value = '#1db954';
    if (iconInput) iconInput.value = 'ri-mic-2-fill';
    if (portalInput) portalInput.value = 'main';
    updatePodcastShowCoverPreview('');
    renderPodcastShowIconPicker('ri-mic-2-fill');
    if (deleteBtn) deleteBtn.style.display = 'none';
  }
  if (colorInput && !colorInput.dataset.bound) {
    colorInput.dataset.bound = '1';
    colorInput.addEventListener('input', () => { _showUserTouchedStyle = true; });
  }
  openModal('podcastShowModal');
};

window.handlePodcastShowCoverUpload = async function (inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  try {
    if (typeof window.imageFileToBase64 !== 'function') {
      showToast('Conversor Base64 indisponível.', 'error');
      return;
    }
    showToast('A otimizar capa...', 'info');
    const converted = await window.imageFileToBase64(file, { maxWidth: 900, maxHeight: 900, quality: 0.84 });
    const coverInput = document.getElementById('showCoverInput');
    if (coverInput && converted?.dataUrl) {
      coverInput.value = converted.dataUrl;
      updatePodcastShowCoverPreview(converted.dataUrl);
      showToast(`Capa pronta (${converted.sizeKB} KB)!`, 'success');
    }
  } catch (err) {
    showToast(err.message || 'Erro ao carregar capa.', 'error');
  } finally {
    inputEl.value = '';
  }
};

window.savePodcastShowForm = async function (event) {
  event.preventDefault();
  const id = document.getElementById('showIdInput')?.value?.trim() || '';
  const builtInKey = document.getElementById('showBuiltInKeyInput')?.value?.trim() || '';
  const title = document.getElementById('showTitleInput')?.value?.trim() || '';
  const description = document.getElementById('showDescInput')?.value?.trim() || '';
  const cover = document.getElementById('showCoverInput')?.value?.trim() || '';
  const color = document.getElementById('showColorInput')?.value?.trim() || '#1db954';
  const icon = document.getElementById('showIconInput')?.value?.trim() || 'ri-mic-2-fill';
  const portal = document.getElementById('showPortalInput')?.value || 'main';

  if (!title) {
    showToast('Indica o nome do podcast.', 'warning');
    return;
  }
  const saved = window.db.savePodcastShow({
    id: id || (builtInKey ? ('show-builtin-' + builtInKey) : undefined),
    builtInKey,
    title,
    description,
    cover,
    color,
    icon,
    portal,
    hidden: false
  });
  if (saved && saved._writePromise) {
    try { await saved._writePromise; } catch (_) {}
  }
  closeModal('podcastShowModal');
  renderAdminPodcastsTable();
  showToast(id || builtInKey ? `Podcast "${title}" personalizado!` : `Podcast "${title}" criado! Já podes adicionar episódios do Spotify.`, 'success');
};

window.deleteOpenPodcastShow = function () {
  const id = document.getElementById('showIdInput')?.value || '';
  const bi = document.getElementById('showBuiltInKeyInput')?.value || '';
  if (!id && !bi) return;
  deletePodcastShowItem(id, bi);
  closeModal('podcastShowModal');
};

window.deletePodcastShowItem = function (id, builtInKey = '') {
  if (!confirm('Remover este podcast do site e do painel? Os episódios já publicados não são apagados.')) return;
  if (builtInKey) {
    window.db.savePodcastShow({
      id: id || ('show-builtin-' + builtInKey),
      builtInKey,
      title: builtInKey,
      hidden: true
    });
  } else if (id) {
    window.db.deletePodcastShow(id);
  }
  renderAdminPodcastsTable();
  showToast('Podcast removido.', 'info');
};

function getMergedAdminShows() {
  const saved = window.db && window.db.getPodcastShows ? window.db.getPodcastShows() : [];
  const customOnly = saved.filter(s => !s.builtInKey && !s.hidden);
  const builtIns = BUILTIN_PODCAST_SHOWS.map(b => {
    const override = saved.find(s => s.builtInKey === b.builtInKey || (!s.builtInKey && s.title && s.title.toLowerCase() === b.title.toLowerCase()));
    if (override && override.hidden) return null;
    return override ? { ...b, ...override, builtInKey: b.builtInKey } : b;
  }).filter(Boolean);
  return [...customOnly, ...builtIns];
}

function renderAdminPodcastShowsGrid() {
  const grid = document.getElementById('podcastShowsAdminGrid');
  if (!grid || !window.db) return;
  const episodes = window.db.getPodcasts ? window.db.getPodcasts() : [];
  const allCards = getMergedAdminShows();

  grid.innerHTML = allCards.map(sh => {
    const eps = episodes.filter(e =>
      (sh.id && e.showId === sh.id) ||
      String(e.category || '').trim().toLowerCase() === sh.title.toLowerCase() ||
      (sh.builtInKey === 'sabias' && String(e.category || '').trim().toLowerCase() === 'sabias que') ||
      (sh.builtInKey === 'nerd' && String(e.category || '').trim().toLowerCase() === 'nerd alert') ||
      (sh.builtInKey === 'mito' && String(e.category || '').trim().toLowerCase() === 'mito ou verdade')
    );
    const thumb = sh.cover || (eps[0] && eps[0].thumbnail) || '';
    const safeTitle = escapeJs(sh.title);
    const safePortal = escapeJs(sh.portal || 'main');
    const safeId = escapeJs(sh.id || '');
    const safeBi = escapeJs(sh.builtInKey || '');
    return `
      <div style="display: flex; flex-direction: column; justify-content: space-between; gap: 0.75rem; padding: 0.95rem; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.09); border-top: 3px solid ${escapeHtml(sh.color || '#1db954')};">
        <div style="display: flex; gap: 0.75rem; align-items: center;">
          <div style="width: 54px; height: 54px; border-radius: 10px; overflow: hidden; flex-shrink: 0; background: ${escapeHtml(sh.color || '#1db954')}22; display: grid; place-items: center; color: ${escapeHtml(sh.color || '#1db954')}; font-size: 1.45rem;">
            ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" style="width:100%;height:100%;object-fit:cover;" onerror="this.remove()">` : `<i class="${escapeHtml(sh.icon || 'ri-mic-2-fill')}"></i>`}
          </div>
          <div style="min-width: 0; flex: 1;">
            <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
              <strong style="font-size: 0.96rem; color: #fff;">${escapeHtml(sh.title)}</strong>
              <span style="font-size: 0.7rem; padding: 0.1rem 0.45rem; border-radius: 99px; background: rgba(29,185,84,0.16); color: #34d399; font-weight: 700;">${eps.length} ep${eps.length === 1 ? '' : 's'}.</span>
            </div>
            <p style="margin: 0.2rem 0 0; font-size: 0.78rem; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(sh.description || 'Sem descrição')}</p>
          </div>
        </div>
        <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
          <button type="button" class="btn-action btn-sm" style="flex: 1; justify-content: center; background: rgba(29,185,84,0.15); color: #1db954; border-color: rgba(29,185,84,0.35);"
            onclick="openPodcastModal(null, '${safePortal}', '${safeTitle}')">
            <i class="ri-spotify-fill"></i> + Episódio Spotify
          </button>
          <button type="button" class="btn-action btn-sm" onclick="openPodcastShowModal('${safeId}', '${safeBi}')" title="Personalizar podcast (capa, cor, nome, descrição)">
            <i class="ri-edit-line"></i>
          </button>
          <button type="button" class="btn-action btn-sm" style="color: #ef4444;" onclick="deletePodcastShowItem('${safeId}', '${safeBi}')" title="Remover podcast"><i class="ri-delete-bin-line"></i></button>
        </div>
      </div>`;
  }).join('');
}

window.refreshEpisodeSmartSuggestions = function (autoFillEmpty = false) {
  const bar = document.getElementById('podSmartBar');
  const chips = document.getElementById('podSmartChips');
  if (!bar || !chips || !window.db) return;

  const cat = String(document.getElementById('podCategoryInput')?.value || '').trim();
  const shows = getMergedAdminShows();
  const matchedShow = shows.find(sh => sh.title.toLowerCase() === cat.toLowerCase());
  const prevEps = (window.db.getPodcasts ? window.db.getPodcasts() : [])
    .filter(p => String(p.category || '').trim().toLowerCase() === cat.toLowerCase());
  const lastEp = prevEps[0];

  const hostsEl = document.getElementById('podHostsInput');
  const durEl = document.getElementById('podDurationInput');
  const descEl = document.getElementById('podDescInput');
  const thumbEl = document.getElementById('podThumbnailInput');
  const portalEl = document.getElementById('podPortalInput');

  // Auto-preenche campos ainda vazios com o que aprender dos episódios anteriores e do programa
  if (autoFillEmpty) {
    if (hostsEl && !hostsEl.value.trim() && lastEp?.hosts) hostsEl.value = lastEp.hosts;
    if (durEl && !durEl.value.trim() && lastEp?.duration) durEl.value = lastEp.duration;
    if (thumbEl && !thumbEl.value.trim() && matchedShow?.cover) {
      thumbEl.value = matchedShow.cover;
      updatePodThumbPreview(matchedShow.cover);
    }
    if (portalEl && matchedShow?.portal) portalEl.value = matchedShow.portal;
  }

  const suggestions = [];
  if (lastEp?.hosts && hostsEl && hostsEl.value.trim() !== lastEp.hosts) {
    suggestions.push({ label: `Locutores: ${lastEp.hosts}`, fn: `document.getElementById('podHostsInput').value='${escapeJs(lastEp.hosts)}';refreshEpisodeSmartSuggestions(false);` });
  }
  if (lastEp?.duration && durEl && durEl.value.trim() !== lastEp.duration) {
    suggestions.push({ label: `Duração habitual: ${lastEp.duration}`, fn: `document.getElementById('podDurationInput').value='${escapeJs(lastEp.duration)}';refreshEpisodeSmartSuggestions(false);` });
  }
  if (matchedShow?.description && descEl && !descEl.value.trim()) {
    suggestions.push({ label: 'Usar descrição do programa', fn: `document.getElementById('podDescInput').value='${escapeJs(matchedShow.description)}';refreshEpisodeSmartSuggestions(false);` });
  }
  if (matchedShow?.cover && thumbEl && thumbEl.value.trim() !== matchedShow.cover) {
    suggestions.push({ label: 'Usar capa do programa', fn: `document.getElementById('podThumbnailInput').value='${escapeJs(matchedShow.cover)}';updatePodThumbPreview('${escapeJs(matchedShow.cover)}');refreshEpisodeSmartSuggestions(false);` });
  }

  if (suggestions.length === 0) {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = '';
  chips.innerHTML = suggestions.map(sg =>
    `<button type="button" class="btn-action btn-sm" style="font-size:0.75rem;padding:0.25rem 0.6rem;" onclick="${sg.fn}"><i class="ri-magic-line"></i> ${escapeHtml(sg.label)}</button>`
  ).join('');
};

window.openPodcastModal = function (id = null, defaultPortal = 'main', defaultCategory = '') {
  syncPodcastShowOptions();
  const modal = document.getElementById('addPodcastModal');
  const form = document.getElementById('addPodcastForm');
  const titleEl = document.getElementById('podcastModalTitle');
  const deleteBtn = document.getElementById('podDeleteBtn');
  if (!modal || !form) return;

  form.reset();
  document.getElementById('podIdInput').value = '';
  document.getElementById('podPreviewWrapper').style.display = 'none';
  document.getElementById('podPreviewFrameContainer').innerHTML = '';
  const portalEl = document.getElementById('podPortalInput');
  if (portalEl) portalEl.value = defaultPortal || 'main';
  updatePodThumbPreview('');
  const discEl = document.getElementById('podDisciplineInput');
  if (discEl) discEl.value = '';

  if (id) {
    const pod = window.db.getPodcast ? window.db.getPodcast(id) : window.db.getPodcasts().find(p => p.id === id);
    if (pod) {
      if (titleEl) titleEl.innerText = 'Editar Episódio de Podcast';
      if (deleteBtn) deleteBtn.style.display = 'inline-flex';

      document.getElementById('podIdInput').value = pod.id;
      document.getElementById('podUrlInput').value = pod.spotifyUrl || pod.audioUrl || pod.originalUrl || '';
      document.getElementById('podTitleInput').value = pod.title || '';
      document.getElementById('podCategoryInput').value = pod.category || 'Geral';
      if (portalEl) portalEl.value = pod.portal || 'main';
      document.getElementById('podHostsInput').value = pod.hosts || '';
      if (discEl) discEl.value = pod.discipline || '';
      togglePodDisciplineField();
      document.getElementById('podDateInput').value = pod.date || '';
      document.getElementById('podDurationInput').value = pod.duration || '';
      document.getElementById('podDescInput').value = pod.description || '';
      const thumbVal = pod.thumbnail || pod.image || '';
      const thumbInput = document.getElementById('podThumbnailInput');
      if (thumbInput) {
        thumbInput.value = thumbVal;
      }
      updatePodThumbPreview(thumbVal);
      document.getElementById('podFeaturedInput').checked = !!pod.featured;

      window.handlePodcastUrlInput(pod.spotifyUrl || pod.audioUrl || pod.originalUrl || '');
      openModal('addPodcastModal');
      return;
    }
  }

  if (titleEl) titleEl.innerText = defaultPortal === 'economia'
    ? (defaultCategory ? `Novo Episódio — ${defaultCategory}` : 'Novo Podcast — Economia em Frequência')
    : 'Novo Episódio de Podcast';
  if (deleteBtn) deleteBtn.style.display = 'none';

  // Data atual pré-preenchida
  const now = new Date();
  const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  document.getElementById('podDateInput').value = `${now.getDate()} ${months[now.getMonth()]}, ${now.getFullYear()}`;
  document.getElementById('podCategoryInput').value = defaultCategory || (defaultPortal === 'economia' ? 'Mito ou verdade' : 'Geral');
  if (discEl && String(defaultCategory).toLowerCase() === 'sabias que') discEl.value = 'Economia';
  togglePodDisciplineField();
  const thumbInput = document.getElementById('podThumbnailInput');
  if (thumbInput) thumbInput.value = '';
  document.getElementById('podFeaturedInput').checked = false;
  refreshEpisodeSmartSuggestions(true);

  openModal('addPodcastModal');
};

function renderAdminPodcastsTable() {
  syncPodcastShowOptions();
  renderAdminPodcastShowsGrid();
  const tbody = document.getElementById('podcastsAdminTbody');
  if (!tbody) return;

  const filterVal = document.getElementById('adminPodShowFilter')?.value || 'all';
  let list = window.db.getPodcasts();
  if (filterVal !== 'all') {
    list = list.filter(p => String(p.category || '').trim().toLowerCase() === filterVal.toLowerCase());
  }
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 2rem;">Ainda não foram adicionados episódios de podcast. Clica em "Novo Episódio" para publicar via Spotify.</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  list.forEach(pod => {
    const isSpotify = pod.isSpotify || (pod.spotifyUrl && pod.spotifyUrl.includes('spotify')) || (pod.audioUrl && pod.audioUrl.includes('spotify'));
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <div style="display: flex; flex-direction: column; gap: 0.2rem;">
          <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
            <span class="blog-tag" style="background: rgba(168, 85, 247, 0.15); color: #c084fc; font-size: 0.72rem; padding: 0.15rem 0.45rem; border-radius: 4px;">
              ${escapeHtml(pod.category || 'Podcast')}
            </span>
            ${(pod.portal === 'economia' || pod.portal === 'both') ? `<span class="blog-tag" style="background: rgba(16, 185, 129, 0.15); color: #34d399; font-size: 0.7rem; padding: 0.12rem 0.42rem; border-radius: 4px;">${pod.portal === 'both' ? 'Principal + Economia' : 'Economia em Frequência'}</span>` : ''}
            <strong style="color: #ffffff; font-size: 0.95rem;">${escapeHtml(pod.title)}</strong>
          </div>
          ${pod.hosts ? `<small style="color: var(--text-muted); font-size: 0.78rem;"><i class="ri-user-voice-line"></i> ${escapeHtml(pod.hosts)}</small>` : ''}
        </div>
      </td>
      <td>
        ${isSpotify
        ? `<a href="${escapeHtml(pod.originalUrl || pod.spotifyUrl || pod.audioUrl)}" target="_blank" rel="noopener noreferrer" class="linktree-badge" style="background: rgba(29, 185, 84, 0.15); color: #1db954; display: inline-flex; align-items: center; gap: 0.3rem; text-decoration: none;">
              <i class="ri-spotify-fill"></i> Spotify
            </a>`
        : `<span class="linktree-badge" style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; display: inline-flex; align-items: center; gap: 0.3rem;">
              <i class="ri-volume-up-line"></i> Áudio MP3
            </span>`
      }
      </td>
      <td style="font-size: 0.85rem; color: var(--text-secondary);">
        <div>${escapeHtml(pod.date || 'Recente')}</div>
        <small style="color: var(--text-muted);">${escapeHtml(pod.duration || '--')}</small>
      </td>
      <td>
        ${pod.featured
        ? '<span class="status-badge status-played" style="background: rgba(245, 158, 11, 0.15); color: #fbbf24;"><i class="ri-star-fill"></i> Sim</span>'
        : '<span style="color: var(--text-muted); font-size: 0.8rem;">Não</span>'
      }
      </td>
      <td>
        <div style="display: flex; gap: 0.35rem;">
          <button class="btn-action" onclick="openPodcastModal('${pod.id}')" title="Editar episódio"><i class="ri-edit-line"></i> Editar</button>
          <button class="btn-action" style="color: #ef4444;" onclick="deletePodcastItem('${pod.id}')" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.deletePodcastItem = function (id) {
  if (confirm('Tens a certeza de que queres eliminar este episódio de podcast?')) {
    window.db.deletePodcast(id);
    updateKPIs();
    renderAdminPodcastsTable();
    showToast('Episódio de podcast eliminado.', 'info');
  }
};

window.deleteCurrentOpenPodcast = function () {
  const id = document.getElementById('podIdInput').value;
  if (!id) return;
  if (confirm('Tens a certeza de que queres eliminar este episódio?')) {
    window.db.deletePodcast(id);
    closeModal('addPodcastModal');
    updateKPIs();
    renderAdminPodcastsTable();
    showToast('Episódio de podcast eliminado com sucesso.', 'info');
  }
};

window.saveNewPodcast = function (e) {
  e.preventDefault();
  const id = document.getElementById('podIdInput').value.trim();
  const rawUrl = document.getElementById('podUrlInput').value.trim();
  const title = document.getElementById('podTitleInput').value.trim();
  const catSel = document.getElementById('podCategoryInput');
  const category = catSel.value.trim() || 'Geral';
  const showId = catSel.selectedOptions?.[0]?.dataset?.showId || '';
  const hosts = document.getElementById('podHostsInput').value.trim();
  const date = document.getElementById('podDateInput').value.trim();
  const duration = document.getElementById('podDurationInput').value.trim() || '20 min';
  const description = document.getElementById('podDescInput')?.value?.trim() || '';
  const thumbEl = document.getElementById('podThumbnailInput');
  const thumbnail = thumbEl?.value?.trim() || '';
  const portal = document.getElementById('podPortalInput')?.value || 'main';
  const featured = document.getElementById('podFeaturedInput').checked;
  const discipline = category.toLowerCase() === 'sabias que' ? (document.getElementById('podDisciplineInput')?.value?.trim() || 'Economia') : '';

  if (!title || !rawUrl) {
    showToast('Por favor, preenche o título e a ligação do episódio.', 'warning');
    return;
  }

  const parsed = window.parseSpotifyUrl(rawUrl);
  const podcastData = {
    title,
    category,
    showId,
    discipline,
    portal,
    hosts,
    date,
    duration,
    description,
    thumbnail,
    featured,
    isSpotify: parsed ? parsed.isSpotify : false,
    spotifyUrl: parsed && parsed.isSpotify ? parsed.originalUrl : null,
    embedUrl: parsed ? parsed.embedUrl : null,
    audioUrl: parsed && !parsed.isSpotify ? parsed.audioUrl : (parsed?.embedUrl || rawUrl),
    originalUrl: parsed ? parsed.originalUrl : rawUrl
  };

  if (id) {
    if (window.db.updatePodcast) {
      window.db.updatePodcast(id, podcastData);
    } else {
      window.db.deletePodcast(id);
      window.db.addPodcast({ id, ...podcastData });
    }
    showToast('Episódio de podcast atualizado com sucesso!', 'success');
  } else {
    window.db.addPodcast(podcastData);
    showToast('Episódio de podcast publicado com sucesso!', 'success');
  }

  document.getElementById('addPodcastForm').reset();
  closeModal('addPodcastModal');
  updateKPIs();
  renderAdminPodcastsTable();
  if (typeof renderAdminEconomiaSection === 'function') renderAdminEconomiaSection();
};

let activeAnnouncementFilter = 'all';

// Recupera rascunhos guardados no editor editorial (localStorage)
function getLocalEditorDrafts() {
  const drafts = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('wave_editor_draft_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && (parsed.title || parsed.content)) {
            const articleId = key === 'wave_editor_draft_new' ? '' : key.replace('wave_editor_draft_', '');
            drafts.push({
              id: articleId ? `draft_${articleId}` : 'draft_new',
              targetArticleId: articleId,
              localDraftKey: key,
              title: parsed.title ? `[Rascunho] ${parsed.title}` : '[Rascunho Sem Título]',
              excerpt: parsed.excerpt || (parsed.content ? parsed.content.replace(/<[^>]+>/g, '').slice(0, 120) + '...' : 'Rascunho guardado localmente no dispositivo'),
              category: parsed.category || 'Rascunho Editorial',
              author: parsed.author || 'Equipa da Rádio',
              date: parsed.savedAt ? new Date(parsed.savedAt).toLocaleDateString('pt-PT') : 'Local',
              readTime: parsed.readTime || '1 min',
              image: parsed.image || 'assets/logo-radio.jpg',
              visibility: 'draft',
              isLocalDraft: true
            });
          }
        } catch (_) {}
      }
    }
  } catch (_) {}
  return drafts;
}

window.discardLocalEditorDraft = function (key) {
  if (confirm('Eliminar permanentemente este rascunho guardado no dispositivo?')) {
    try {
      localStorage.removeItem(key);
    } catch (_) {}
    renderAdminAnnouncementsTable();
    showToast('Rascunho descartado com sucesso.', 'info');
  }
};

window.filterAdminAnnouncements = function (filterMode = 'all') {
  activeAnnouncementFilter = filterMode;
  document.querySelectorAll('[data-ann-filter]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-ann-filter') === filterMode);
  });
  renderAdminAnnouncementsTable();
};

function renderAdminAnnouncementsTable() {
  const tbody = document.getElementById('announcementsAdminTbody');
  if (!tbody) return;

  const query = (document.getElementById('annSearchInput')?.value || '').trim().toLowerCase();
  const dbList = window.db.getAnnouncements ? window.db.getAnnouncements() : [];
  const localDrafts = getLocalEditorDrafts();
  let list = [...localDrafts, ...dbList];

  if (activeAnnouncementFilter === 'public') {
    list = list.filter(a => !a.isLocalDraft && a.visibility !== 'draft' && a.status !== 'draft' && a.isDraft !== true && a.visibility !== 'internal' && a.onAir !== true && !a.broadcastDate);
  } else if (activeAnnouncementFilter === 'internal') {
    list = list.filter(a => !a.isLocalDraft && (a.visibility === 'internal' || a.onAir === true || Boolean(a.broadcastDate)));
  } else if (activeAnnouncementFilter === 'draft') {
    list = list.filter(a => a.isLocalDraft || a.visibility === 'draft' || a.status === 'draft' || a.isDraft === true);
  }

  if (query) {
    list = list.filter(a =>
      String(a.title || '').toLowerCase().includes(query) ||
      String(a.category || a.tag || '').toLowerCase().includes(query) ||
      String(a.author || '').toLowerCase().includes(query) ||
      String(a.excerpt || '').toLowerCase().includes(query)
    );
  }

  if (list.length === 0) {
    const emptyMsg = activeAnnouncementFilter === 'draft'
      ? 'Nenhum rascunho encontrado. Podes guardar rascunhos no Estúdio Editorial com Ctrl+S.'
      : 'Nenhum artigo encontrado. Clica em "Estúdio Editorial Completo" para escrever uma notícia com fotos.';
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="admin-empty-cell">
          <i class="ri-newspaper-line"></i>
          ${escapeHtml(emptyMsg)}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = '';
  list.forEach(ann => {
    const isDraft = ann.isLocalDraft || ann.visibility === 'draft' || ann.status === 'draft' || ann.isDraft === true;
    const isInternal = !isDraft && (ann.visibility === 'internal' || ann.onAir === true || Boolean(ann.broadcastDate));
    const isBase64 = String(ann.image || '').startsWith('data:image/');
    const coverSrc = ann.image || 'assets/logo-radio.jpg';
    const tr = document.createElement('tr');

    let statusBadgeHtml = '';
    if (ann.isLocalDraft) {
      statusBadgeHtml = `<span class="status-badge" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); font-size: 0.72rem;"><i class="ri-draft-line"></i> Rascunho no Navegador</span>`;
    } else if (isDraft) {
      statusBadgeHtml = `<span class="status-badge" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); font-size: 0.72rem;"><i class="ri-draft-line"></i> Rascunho Privado</span>`;
    } else if (isInternal) {
      statusBadgeHtml = `<span class="status-badge status-pending" style="font-size: 0.72rem;"><i class="ri-mic-line"></i> Aviso em Antena</span>`;
    } else {
      statusBadgeHtml = `<span class="status-badge status-played" style="font-size: 0.72rem;"><i class="ri-global-line"></i> Público no Site${isBase64 ? ' • Base64' : ''}</span>`;
    }

    let actionsHtml = '';
    if (ann.isLocalDraft) {
      actionsHtml = `
        <a class="btn-action" href="admin-editor.html${ann.targetArticleId ? '?id=' + encodeURIComponent(ann.targetArticleId) : ''}" style="border-color: #f59e0b; color: #fbbf24;" title="Retomar edição deste rascunho"><i class="ri-edit-2-line"></i> Retomar Rascunho</a>
        <button class="btn-action" type="button" style="color: #ef4444;" onclick="discardLocalEditorDraft('${escapeHtml(ann.localDraftKey)}')" title="Descartar rascunho"><i class="ri-delete-bin-line"></i></button>
      `;
    } else {
      actionsHtml = `
        ${!isInternal && !isDraft ? `<a class="btn-action" href="artigo.html?id=${encodeURIComponent(ann.id)}" target="_blank" title="Ver página do artigo"><i class="ri-eye-line"></i> Ver</a>` : ''}
        <a class="btn-action" href="admin-editor.html?id=${encodeURIComponent(ann.id)}" style="border-color: rgba(56, 189, 248, 0.35); color: #7dd3fc;" title="Abrir no Estúdio Editorial Completo"><i class="ri-quill-pen-line"></i> Estúdio</a>
        <button class="btn-action" type="button" onclick="openAnnouncementModal('${escapeHtml(ann.id)}')" title="Edição rápida"><i class="ri-edit-line"></i></button>
        <button class="btn-action" type="button" onclick="duplicateAnnouncementItem('${escapeHtml(ann.id)}')" title="Duplicar artigo"><i class="ri-file-copy-line"></i></button>
        <button class="btn-action" type="button" style="color: #ef4444;" onclick="deleteAnnouncementItem('${escapeHtml(ann.id)}')" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
      `;
    }

    tr.innerHTML = `
      <td>
        <div style="display: flex; align-items: center; gap: 0.85rem;">
          <img src="${escapeHtml(coverSrc)}" alt="" style="width: 64px; height: 44px; border-radius: 8px; object-fit: cover; border: 1px solid rgba(255,255,255,0.14); flex-shrink: 0;" onerror="this.onerror=null;this.src='assets/logo-radio.jpg';">
          <div style="min-width: 0;">
            <strong style="display: block; color: #ffffff; font-size: 0.95rem;">
              ${escapeHtml(ann.title)}
              ${ann.featured ? '<span class="badge" style="background: rgba(245,158,11,0.18); color: #fbbf24; font-size: 0.68rem; margin-left: 0.35rem;"><i class="ri-star-fill"></i> Destaque</span>' : ''}
            </strong>
            <small style="color: var(--text-muted); display: block; max-width: 420px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              ${escapeHtml(ann.excerpt || '')}
            </small>
            ${(ann.imageSource || ann.coverCredit) ? `<small style="color: #38bdf8; font-size: 0.72rem; display: block; margin-top: 0.15rem;"><i class="ri-camera-lens-line"></i> Foto: ${escapeHtml(ann.imageSource || ann.coverCredit)}</small>` : ''}
          </div>
        </div>
      </td>
      <td>
        <div style="display: flex; flex-direction: column; gap: 0.3rem; align-items: flex-start;">
          <span class="blog-tag">${escapeHtml(ann.category || ann.tag || 'Notícia')}</span>
          ${(ann.portal === 'economia' || ann.portal === 'both') ? `<span class="blog-tag" style="background: rgba(16, 185, 129, 0.16); color: #34d399; font-size: 0.7rem;">${ann.portal === 'both' ? 'Principal + Economia' : 'Economia em Frequência'}</span>` : ''}
          ${statusBadgeHtml}
        </div>
      </td>
      <td style="font-size: 0.85rem;">
        <div style="color: #e2e8f0; font-weight: 500;">${escapeHtml(ann.author || 'Equipa da Rádio')}</div>
        <small style="color: var(--text-muted);">${escapeHtml(ann.date || '')} • ${escapeHtml(ann.readTime || '2 min')}</small>
      </td>
      <td style="text-align: right;">
        <div style="display: inline-flex; gap: 0.35rem; flex-wrap: wrap; justify-content: flex-end;">
          ${actionsHtml}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.deleteAnnouncementItem = function (id) {
  if (confirm('Eliminar este artigo permanentemente?')) {
    window.db.deleteAnnouncement(id);
    renderAdminAnnouncementsTable();
    renderAdminOverview();
    showToast('Artigo eliminado.', 'info');
  }
};

window.duplicateAnnouncementItem = function (id) {
  const orig = window.db.getAnnouncementById(id);
  if (!orig) return;
  const { id: _oldId, createdAt: _oldCreated, ...rest } = orig;
  window.db.addAnnouncement({
    ...rest,
    title: `${orig.title} (Cópia)`
  });
  renderAdminAnnouncementsTable();
  showToast('Artigo duplicado com sucesso!', 'success');
};

function renderAdminMessagesTable() {
  const sidebar = document.getElementById('messagesSidebar');
  const detail = document.getElementById('messageDetailPanel');
  if (!sidebar || !detail) return;

  const messages = window.db.getMessages();

  if (!messages.length) {
    sidebar.innerHTML = '<div class="admin-empty-cell"><i class="ri-chat-smile-2-line"></i> Ainda não recebemos mensagens.</div>';
    detail.innerHTML = '<div class="message-detail-empty"><i class="ri-mail-open-line"></i><strong>Sem mensagens</strong><span>As mensagens recebidas aparecerão aqui.</span></div>';
    return;
  }

  const selectedId = detail.dataset.selectedId || messages[0].id;
  const selectedMessage = messages.find(item => item.id === selectedId) || messages[0];

  sidebar.innerHTML = messages.map(message => {
    const isUnread = message.status === 'unread';
    const isSelected = selectedMessage && selectedMessage.id === message.id;
    const author = message.name || message.senderName || 'Sem nome';
    const group = message.studentClass || message.senderGroup || 'Sem turma';
    const shortText = String(message.message || '').replace(/\s+/g, ' ').trim();
    return `
      <button class="message-list-item ${isSelected ? 'active' : ''} ${isUnread ? 'unread' : ''}" type="button" data-message-id="${message.id}" onclick="selectMessage('${message.id}')">
        <div class="message-list-topline">
          <strong>${escapeHtml(author)}</strong>
          <span>${new Date(message.createdAt || Date.now()).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' })}</span>
        </div>
        <span class="message-list-subject">${escapeHtml(group)}</span>
        <p>${escapeHtml(shortText.length > 110 ? `${shortText.slice(0, 107)}...` : shortText)}</p>
      </button>
    `;
  }).join('');

  detail.dataset.selectedId = selectedMessage.id;
  const received = new Date(selectedMessage.createdAt || Date.now()).toLocaleString('pt-PT', { dateStyle: 'long', timeStyle: 'short' });
  const canMarkRead = selectedMessage.status === 'unread';
  const detailAuthor = selectedMessage.name || selectedMessage.senderName || 'Sem nome';
  const detailGroup = selectedMessage.studentClass || selectedMessage.senderGroup || 'Sem turma';
  detail.innerHTML = `
    <div class="message-detail-header">
      <div>
        <span class="message-detail-label">De</span>
        <h3>${escapeHtml(detailAuthor)}</h3>
      </div>
      <div class="message-detail-actions">
        ${canMarkRead ? `<button class="btn-action" onclick="markMessageRead('${selectedMessage.id}')"><i class="ri-check-line"></i> Marcar como lida</button>` : ''}
        <button class="btn-action danger-action" onclick="deleteMessageItem('${selectedMessage.id}')"><i class="ri-delete-bin-line"></i> Eliminar</button>
      </div>
    </div>
    <div class="message-detail-meta">
      <span><i class="ri-mail-line"></i> ${escapeHtml(selectedMessage.email || 'Sem email')}</span>
      <span><i class="ri-graduation-cap-line"></i> ${escapeHtml(detailGroup)}</span>
      <span><i class="ri-calendar-line"></i> ${escapeHtml(received)}</span>
    </div>
    <div class="message-detail-body">
      <p>${escapeHtml(selectedMessage.message || 'Mensagem vazia.')}</p>
    </div>
  `;
}

window.selectMessage = function (id) {
  const detail = document.getElementById('messageDetailPanel');
  if (!detail) return;
  detail.dataset.selectedId = id;
  renderAdminMessagesTable();
  if (id) {
    const item = window.db.getMessages().find(message => message.id === id);
    if (item && item.status === 'unread') {
      window.db.updateMessageStatus(id, 'read');
      updateKPIs();
      renderAdminOverview();
    }
  }
};

window.markMessageRead = function (id) {
  window.db.updateMessageStatus(id, 'read');
  updateKPIs();
  renderAdminMessagesTable();
  if (typeof GCal !== 'undefined') GCal.render();
  renderAdminUsersTable();
  renderAdminOverview();
};

window.deleteMessageItem = function (id) {
  if (confirm('Eliminar esta mensagem?')) {
    window.db.deleteMessage(id);
    updateKPIs();
    renderAdminMessagesTable();
    if (typeof GCal !== 'undefined') GCal.render();
    renderAdminUsersTable();
    renderAdminOverview();
    showToast('Mensagem eliminada com sucesso.', 'info');
  }
};

window.openAnnouncementModal = function (id = '', defaultPortal = 'main') {
  const form = document.getElementById('addAnnouncementForm');
  if (!form) return;
  form.reset();

  const titleEl = document.getElementById('annModalTitle');
  const idInput = document.getElementById('annIdInput');
  const portalEl = document.getElementById('annPortalInput');
  const tagEl = document.getElementById('annTagInput');
  const todayStr = new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' });

  if (idInput) idInput.value = '';
  document.getElementById('annAuthorInput').value = 'Equipa da Rádio • EBS Cidadela';
  document.getElementById('annDateInput').value = todayStr;
  document.getElementById('annVisibilityInput').value = 'public';
  if (portalEl) portalEl.value = defaultPortal || 'main';
  if (tagEl && defaultPortal === 'economia') tagEl.value = 'Economia';
  document.getElementById('annImageInput').value = '';
  document.getElementById('annExcerptInput').value = '';
  updateAnnModalCoverPreview('');

  if (id) {
    const ann = window.db.getAnnouncementById(id);
    if (ann) {
      if (titleEl) titleEl.textContent = 'Editar Artigo Rápido';
      if (idInput) idInput.value = ann.id;
      document.getElementById('annTagInput').value = ann.category || ann.tag || 'Notícia';
      document.getElementById('annVisibilityInput').value = ann.visibility === 'internal' ? 'internal' : 'public';
      if (portalEl) portalEl.value = ann.portal || 'main';
      document.getElementById('annTitleInput').value = ann.title || '';
      document.getElementById('annAuthorInput').value = ann.author || 'Equipa da Rádio • EBS Cidadela';
      document.getElementById('annDateInput').value = ann.date || todayStr;
      document.getElementById('annImageInput').value = ann.image || '';
      const srcInput = document.getElementById('annImageSourceInput');
      if (srcInput) srcInput.value = ann.imageSource || ann.coverCredit || ann.coverSource || '';
      document.getElementById('annExcerptInput').value = ann.excerpt || '';
      const plainContent = String(ann.content || '').replace(/<\/p>\s*<p>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').trim();
      document.getElementById('annContentInput').value = plainContent || ann.excerpt || '';
      updateAnnModalCoverPreview(ann.image || '');
    }
  } else {
    const srcInput = document.getElementById('annImageSourceInput');
    if (srcInput) srcInput.value = '';
    if (titleEl) {
      titleEl.textContent = defaultPortal === 'economia' ? 'Publicação Rápida — Economia em Frequência' : 'Publicação Rápida de Artigo';
    }
  }

  openModal('addAnnouncementModal');
};

window.handleAnnModalCoverUpload = async function (file) {
  if (!file || typeof window.imageFileToBase64 !== 'function') return;
  const statusEl = document.getElementById('annCoverStatus');
  if (statusEl) statusEl.textContent = 'A converter foto para Base64...';
  try {
    const res = await window.imageFileToBase64(file, {
      maxWidth: 1100,
      maxHeight: 850,
      quality: 0.84,
      maxBase64Chars: 310000
    });
    const input = document.getElementById('annImageInput');
    if (input) input.value = res.dataUrl;
    updateAnnModalCoverPreview(res.dataUrl, res.sizeKB);
    showToast(`Fotografia de capa convertida para Base64 (${res.sizeKB} KB).`, 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao converter imagem.', 'error');
  }
};

window.updateAnnModalCoverPreview = function (val, sizeKB = null) {
  const preview = document.getElementById('annCoverPreview');
  const statusEl = document.getElementById('annCoverStatus');
  const clean = String(val || '').trim();
  if (preview) {
    preview.src = clean || 'assets/logo-radio.jpg';
  }
  if (statusEl) {
    if (clean.startsWith('data:image/')) {
      const kb = sizeKB || Math.max(1, Math.round((clean.length * 0.75) / 1024));
      statusEl.textContent = `Foto Base64 pronta (${kb} KB — alojamento gratuito)`;
      statusEl.style.color = '#34d399';
    } else if (clean) {
      statusEl.textContent = 'URL externo configurado';
      statusEl.style.color = '#38bdf8';
    } else {
      statusEl.textContent = 'Capa padrão ativa';
      statusEl.style.color = 'var(--text-muted)';
    }
  }
};

window.clearAnnModalCover = function () {
  const input = document.getElementById('annImageInput');
  const fileInput = document.getElementById('annCoverFileInput');
  if (input) input.value = '';
  if (fileInput) fileInput.value = '';
  updateAnnModalCoverPreview('');
};

window.openFullEditorFromModal = function () {
  const id = document.getElementById('annIdInput')?.value?.trim();
  if (id) {
    window.location.href = `admin-editor.html?id=${encodeURIComponent(id)}`;
    return;
  }
  const portalVal = document.getElementById('annPortalInput')?.value || 'main';
  const visVal = document.getElementById('annVisibilityInput')?.value || 'public';
  // Guardar rascunho temporário para abrir diretamente no editor completo
  const draft = {
    title: document.getElementById('annTitleInput')?.value?.trim() || '',
    category: document.getElementById('annTagInput')?.value || 'Notícia',
    author: document.getElementById('annAuthorInput')?.value?.trim() || 'Equipa da Rádio • EBS Cidadela',
    date: document.getElementById('annDateInput')?.value?.trim() || '',
    image: document.getElementById('annImageInput')?.value?.trim() || '',
    imageSource: document.getElementById('annImageSourceInput')?.value?.trim() || '',
    excerpt: document.getElementById('annExcerptInput')?.value?.trim() || '',
    visibility: visVal === 'internal' ? 'internal' : (portalVal === 'economia' ? 'economia' : (portalVal === 'both' ? 'both' : 'public')),
    portal: portalVal,
    content: (document.getElementById('annContentInput')?.value || '')
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map(p => `<p>${escapeHtml(p.trim())}</p>`)
      .join('') || '<p>Começa a escrever o teu artigo...</p>',
    savedAt: Date.now()
  };
  try {
    localStorage.setItem('wave_editor_draft_new', JSON.stringify(draft));
  } catch (_) {}
  window.location.href = portalVal === 'economia' ? 'admin-editor.html?portal=economia' : 'admin-editor.html';
};

window.saveNewAnnouncement = function (e) {
  e.preventDefault();
  const id = document.getElementById('annIdInput')?.value?.trim() || '';
  const tag = document.getElementById('annTagInput').value.trim() || 'Notícia';
  const visibility = document.getElementById('annVisibilityInput')?.value || 'public';
  const portal = document.getElementById('annPortalInput')?.value || 'main';
  const title = document.getElementById('annTitleInput').value.trim();
  const author = document.getElementById('annAuthorInput')?.value?.trim() || 'Equipa da Rádio • EBS Cidadela';
  const date = document.getElementById('annDateInput')?.value?.trim() || new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' });
  const image = document.getElementById('annImageInput')?.value?.trim() || 'assets/logo-radio.jpg';
  const imageSource = document.getElementById('annImageSourceInput')?.value?.trim() || '';
  const excerptInput = document.getElementById('annExcerptInput')?.value?.trim() || '';
  const rawContent = document.getElementById('annContentInput').value.trim();

  if (!title || !rawContent) {
    showToast('Por favor, indica o título e o conteúdo do artigo.', 'warning');
    return;
  }

  const formattedHtml = rawContent.startsWith('<')
    ? rawContent
    : rawContent.split(/\n\s*\n/).map(p => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

  const words = rawContent.split(/\s+/).filter(Boolean).length;
  const readTime = `${Math.max(1, Math.ceil(words / 180))} min de leitura`;
  const excerpt = excerptInput || (rawContent.length > 155 ? `${rawContent.slice(0, 152)}...` : rawContent);

  const payload = {
    id: id || undefined,
    tag,
    category: tag,
    visibility,
    portal,
    onAir: visibility === 'internal',
    broadcastDate: visibility === 'internal' ? localDateKey(new Date()) : '',
    title,
    author,
    date,
    image,
    imageSource,
    coverCredit: imageSource,
    excerpt,
    content: formattedHtml,
    readTime
  };

  window.db.saveAnnouncement(payload);
  document.getElementById('addAnnouncementForm').reset();
  closeModal('addAnnouncementModal');
  renderAdminAnnouncementsTable();
  if (typeof renderAdminEconomiaSection === 'function') renderAdminEconomiaSection();
  renderAdminOverview();
  showToast(id ? 'Artigo atualizado com sucesso!' : 'Artigo publicado com sucesso!', 'success');
};

/* ==========================================================================
   4. MODAIS E NAVEGAÇÃO ENTRE SEÇÕES
/* ==========================================================================
   SISTEMA MODAL & TOAST NOTIFICATIONS (HIGH-END UI/UX)
   ========================================================================== */
window.openModal = function (id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.add('active');
    const win = modal.querySelector('.modal-window');
    if (win) win.scrollTop = 0;
    setTimeout(() => {
      const input = modal.querySelector('input:not([type="hidden"]), textarea, select');
      if (input) input.focus();
    }, 80);
  }
};

window.closeModal = function (id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.remove('active');
  }
};

// Fechar modais ao pressionar ESC
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'Esc') {
    document.querySelectorAll('.modal-overlay.active').forEach(modal => {
      modal.classList.remove('active');
    });
  }
});

// Fechar modal ao clicar fora da janela (no backdrop)
document.addEventListener('click', (e) => {
  if (e.target && e.target.classList.contains('modal-overlay') && e.target.id !== 'adminAuthModal') {
    e.target.classList.remove('active');
  }
});

/* Toast Notification Manager */
window.showToast = function (message, type = 'success', title = '') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast-item toast-${type}`;

  const iconMap = {
    success: 'ri-checkbox-circle-fill',
    error: 'ri-error-warning-fill',
    info: 'ri-information-fill',
    warning: 'ri-alert-fill'
  };
  const iconClass = iconMap[type] || 'ri-information-fill';

  const defaultTitles = {
    success: 'Sucesso',
    error: 'Atenção',
    info: 'Informação',
    warning: 'Aviso'
  };
  const toastTitle = title || defaultTitles[type] || 'Notificação';

  toast.innerHTML = `
    <div class="toast-icon"><i class="${iconClass}"></i></div>
    <div class="toast-body">
      <strong>${escapeHtml(toastTitle)}</strong>
      <span>${escapeHtml(message)}</span>
    </div>
    <button type="button" class="toast-close-btn" aria-label="Fechar notificação" onclick="this.closest('.toast-item').remove()"><i class="ri-close-line"></i></button>
  `;

  const dismiss = () => {
    toast.classList.add('toast-hiding');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 260);
  };

  const closeBtn = toast.querySelector('.toast-close-btn');
  if (closeBtn) {
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      dismiss();
    };
  }

  container.appendChild(toast);
  setTimeout(dismiss, 4200);
};

/* Sincronização de Seletores Interativos de Tarefa */
window.selectTaskPriority = function (priority) {
  const select = document.getElementById('taskPriorityInput');
  if (select) select.value = priority;
  document.querySelectorAll('#taskPriorityChips .chip-selector-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-val') === priority);
  });
};

window.selectTaskStatus = function (status) {
  const select = document.getElementById('taskStatusInput');
  if (select) select.value = status;
  document.querySelectorAll('#taskStatusChips .chip-selector-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-val') === status);
  });
};

window.selectTaskWeek = function (week) {
  const select = document.getElementById('taskWeekInput');
  if (select) select.value = week;
  document.querySelectorAll('#taskWeekChips .chip-selector-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-val') === week);
  });
};

window.syncTaskChipsFromSelects = function () {
  const priority = document.getElementById('taskPriorityInput')?.value || 'normal';
  const status = document.getElementById('taskStatusInput')?.value || 'todo';
  const week = document.getElementById('taskWeekInput')?.value || 'this_week';
  selectTaskPriority(priority);
  selectTaskStatus(status);
  selectTaskWeek(week);
};

function escapeJs(str) {
  return String(str == null ? '' : str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/\r?\n/g, ' ');
}

function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* ===========================================================================
   CALENDÁRIO PARTILHADO E UTILIZADORES
   =========================================================================== */
let selectedCalendarDate = localDateKey(new Date());
let adminDashboardReady = false;

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const CALENDAR_CATEGORY_COLORS = {
  'Direção & Escola': { color: 'rose', hex: '#f43f5e', icon: 'ri-building-line' },
  'Associação de Estudantes': { color: 'amber', hex: '#f59e0b', icon: 'ri-team-line' },
  'Clubes & Desporto': { color: 'emerald', hex: '#10b981', icon: 'ri-football-line' },
  'Efeméride & Comemoração': { color: 'purple', hex: '#a855f7', icon: 'ri-calendar-todo-line' },
  'Emissão Especial': { color: 'cyan', hex: '#06b6d4', icon: 'ri-mic-line' },
  'Aviso Geral': { color: 'blue', hex: '#38bdf8', icon: 'ri-information-line' },
  'Reunião / Produção': { color: 'slate', hex: '#94a3b8', icon: 'ri-briefcase-line' }
};

window.onCalendarCategoryChange = function (category) {
  const colorSelect = document.getElementById('calendarEventColorInput');
  if (!colorSelect) return;
  const match = CALENDAR_CATEGORY_COLORS[category];
  if (match) {
    colorSelect.value = match.color;
  }
};

window.calendarDragStart = function (event, eventId) {
  if (!event || !event.dataTransfer) return;
  event.dataTransfer.setData('text/plain', eventId);
  event.dataTransfer.effectAllowed = 'move';
};

window.calendarAllowDrop = function (event) {
  if (!event) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
};

window.calendarDropOnDay = function (event, dateKey) {
  if (!event || !event.dataTransfer) return;
  event.preventDefault();
  const eventId = event.dataTransfer.getData('text/plain');
  if (!eventId) return;
  window.db.updateCalendarEventDate(eventId, dateKey);
  selectedCalendarDate = dateKey;
  renderSharedCalendar();
};

function renderSharedCalendar() {
  if (typeof GCal !== 'undefined' && typeof GCal.render === 'function') {
    window.CALENDAR_CATEGORY_COLORS = CALENDAR_CATEGORY_COLORS;
    GCal.render();
  }
}

window.selectCalendarDate = function (dateKey) {
  selectedCalendarDate = dateKey || localDateKey(new Date());
  renderSharedCalendar();
};

window.goToCurrentMonth = () => {
  selectedCalendarDate = localDateKey(new Date());
  if (typeof GCal !== 'undefined' && typeof GCal.goToday === 'function') GCal.goToday();
  else renderSharedCalendar();
};

function populateCalendarUserSelect(selectedId = '') {
  const select = document.getElementById('calendarEventUserInput');
  if (!select) return;
  select.innerHTML = `<option value="">Sem responsável</option>${window.db.getAdminUsers().map(user => `<option value="${user.id}">${escapeHtml(user.name)}</option>`).join('')}`;
  select.value = selectedId;
}

window.openCalendarEventModal = function (id = '', date = '') {
  const item = id ? window.db.getCalendarEvents().find(event => event.id === id) : null;
  const selectedDate = item?.date || date || localDateKey(new Date());
  const dateItems = window.db.getCalendarEvents().filter(event => event.date === selectedDate);
  const dateItem = !item && selectedDate ? window.db.getCalendarEvents().find(event => event.date === selectedDate && event.readOnly) : null;
  const selectedItem = item || dateItem || null;
  const isReadOnly = Boolean(selectedItem && selectedItem.readOnly);
  const form = document.getElementById('calendarEventForm');
  form.reset();
  const dateList = document.getElementById('calendarEventDateList');
  if (dateList) {
    const existing = dateItems.filter(event => event.id !== (selectedItem?.id || ''));
    dateList.style.display = (!selectedItem && dateItems.length > 0) || (selectedItem && existing.length > 0) ? 'block' : 'none';
    dateList.innerHTML = dateItems.length ? `<div class="calendar-date-list-label">Eventos neste dia</div>${dateItems.map(event => `<button type="button" class="calendar-date-list-item ${event.id === selectedItem?.id ? 'active' : ''}" data-event-id="${event.id}" onclick="openCalendarEventModal('${event.id}', '${selectedDate}')"><span>${escapeHtml(event.eventType || event.category || 'Agenda')}</span><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(event.startTime || 'Todo o dia')}</small></button>`).join('')}<button type="button" class="btn-action calendar-date-add" onclick="openCalendarEventModal('', '${selectedDate}')">Adicionar outro evento</button>` : '<div class="calendar-date-list-empty">Sem eventos neste dia.</div>';
  }
  const badgeEl = document.getElementById('gcalDialogBadge');
  if (badgeEl) {
    badgeEl.innerHTML = isReadOnly
      ? '<i class="ri-information-line"></i> Dia Temático'
      : (selectedItem ? '<i class="ri-edit-line"></i> Editar Evento' : '<i class="ri-add-circle-fill"></i> Novo Evento');
  }

  document.getElementById('calendarEventIdInput').value = selectedItem?.id || '';
  document.getElementById('calendarEventTitleInput').value = selectedItem?.title || '';
  document.getElementById('calendarEventDateInput').value = selectedItem?.date || selectedDate;

  const categoryVal = selectedItem?.category || selectedItem?.eventType || 'Aviso Geral';
  const typeInput = document.getElementById('calendarEventTypeInput');
  if (typeInput) typeInput.value = categoryVal;

  const colorInput = document.getElementById('calendarEventColorInput');
  if (colorInput) {
    colorInput.value = selectedItem?.color || CALENDAR_CATEGORY_COLORS[categoryVal]?.color || 'blue';
  }

  const leadTimeInput = document.getElementById('calendarEventLeadTimeInput');
  if (leadTimeInput) {
    leadTimeInput.value = String(selectedItem?.leadTimeDays ?? selectedItem?.leadTime ?? 3);
  }

  document.getElementById('calendarEventStatusInput').value = selectedItem?.status || 'planeado';
  document.getElementById('calendarEventStartInput').value = selectedItem?.startTime || '';
  document.getElementById('calendarEventEndInput').value = selectedItem?.endTime || '';
  document.getElementById('calendarEventNotesInput').value = selectedItem?.notes || '';
  document.getElementById('calendarEventDeleteButton').style.display = selectedItem && !isReadOnly ? 'block' : 'none';
  const submitButton = document.getElementById('calendarEventSubmitButton');
  if (submitButton) {
    submitButton.disabled = isReadOnly;
    submitButton.style.display = isReadOnly ? 'none' : 'inline-flex';
  }
  const notice = document.getElementById('calendarEventReadOnlyNotice');
  if (notice) notice.style.display = isReadOnly ? 'block' : 'none';
  const fields = [
    document.getElementById('calendarEventTitleInput'),
    document.getElementById('calendarEventDateInput'),
    document.getElementById('calendarEventTypeInput'),
    document.getElementById('calendarEventColorInput'),
    document.getElementById('calendarEventLeadTimeInput'),
    document.getElementById('calendarEventStatusInput'),
    document.getElementById('calendarEventStartInput'),
    document.getElementById('calendarEventEndInput'),
    document.getElementById('calendarEventNotesInput'),
    document.getElementById('calendarEventUserInput')
  ];
  fields.forEach(field => {
    if (field) field.disabled = isReadOnly;
  });
  populateCalendarUserSelect(selectedItem?.assignedUserId || '');
  if (isReadOnly) {
    document.getElementById('calendarEventUserInput').value = '';
  } else if (selectedItem?.assignedUserId) {
    document.getElementById('calendarEventUserInput').value = selectedItem.assignedUserId;
  }
  openModal('calendarEventModal');
};

window.saveCalendarEvent = function (event) {
  event.preventDefault();
  const id = document.getElementById('calendarEventIdInput').value;
  const title = document.getElementById('calendarEventTitleInput').value.trim();
  const date = document.getElementById('calendarEventDateInput').value;
  const category = document.getElementById('calendarEventTypeInput').value || 'Aviso Geral';
  const color = document.getElementById('calendarEventColorInput').value || 'blue';
  const leadTimeDays = parseInt(document.getElementById('calendarEventLeadTimeInput').value || '3', 10);
  const status = document.getElementById('calendarEventStatusInput').value || 'planeado';
  const assignedUserId = document.getElementById('calendarEventUserInput').value;
  const assignedUser = window.db.getAdminUsers().find(user => user.id === assignedUserId);
  if (!title || !date) return;
  window.db.saveCalendarEvent({
    id: id || undefined,
    title,
    date,
    eventType: category,
    category,
    color,
    leadTimeDays,
    status,
    assignedUserId,
    assignedUserName: assignedUser?.name || '',
    startTime: document.getElementById('calendarEventStartInput').value,
    endTime: document.getElementById('calendarEventEndInput').value,
    notes: document.getElementById('calendarEventNotesInput').value.trim()
  });
  closeModal('calendarEventModal');
  renderSharedCalendar();
  if (typeof renderAgendaTopicsBar === 'function') {
    renderAgendaTopicsBar(aoVivoSelectedDate, true);
    renderAgendaTopicsBar(editorialSelectedDate, false);
  }
};

window.deleteOpenCalendarEvent = function () {
  const id = document.getElementById('calendarEventIdInput').value;
  if (id && confirm('Eliminar este evento do calendário partilhado?')) {
    window.db.deleteCalendarEvent(id);
    closeModal('calendarEventModal');
    renderSharedCalendar();
  }
};
/* ==========================================================================
   GESTÃO DE UTILIZADORES & MATRIZ DE PERMISSÕES
   ========================================================================== */
let activeUserRoleFilter = 'all';
let userSearchQuery = '';

window.filterUsersByRole = function (roleKey) {
  activeUserRoleFilter = roleKey;
  document.querySelectorAll('.rbac-filter-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.role === roleKey);
  });
  renderAdminUsersTable();
};

window.filterAdminUsersTable = function () {
  const input = document.getElementById('userSearchInput');
  userSearchQuery = input ? input.value.trim().toLowerCase() : '';
  renderAdminUsersTable();
};

function renderAdminUsersTable() {
  const tbody = document.getElementById('adminUsersTbody');
  if (!tbody) return;

  const users = window.db.getAdminUsers();

  // Atualizar contadores de estatísticas RBAC
  const statTotal = document.getElementById('statTotalUsers');
  const statAdmins = document.getElementById('statSuperAdmins');
  const statLocutores = document.getElementById('statBroadcasters');
  const statCustom = document.getElementById('statCustomRoles');

  if (statTotal) statTotal.textContent = users.length;
  if (statAdmins) statAdmins.textContent = users.filter(u => u.roleKey === 'super_admin').length;
  if (statLocutores) statLocutores.textContent = users.filter(u => u.roleKey === 'broadcaster').length;
  if (statCustom) statCustom.textContent = users.filter(u => u.roleKey !== 'super_admin' && u.roleKey !== 'broadcaster').length;

  // Filtragem
  let filtered = users;
  if (activeUserRoleFilter !== 'all') {
    filtered = filtered.filter(u => u.roleKey === activeUserRoleFilter);
  }
  if (userSearchQuery) {
    filtered = filtered.filter(u =>
      (u.name && u.name.toLowerCase().includes(userSearchQuery)) ||
      (u.email && u.email.toLowerCase().includes(userSearchQuery)) ||
      (u.position && u.position.toLowerCase().includes(userSearchQuery))
    );
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="admin-empty-cell" style="text-align: center; padding: 2.5rem !important;">
          <i class="ri-team-line" style="font-size: 2rem; color: #a78bfa; margin-bottom: 0.5rem; display: inline-block;"></i>
          <p style="margin: 0; font-weight: 500;">Nenhum membro encontrado com os filtros selecionados.</p>
          <small style="color: var(--text-muted);">Clica em "+ Novo Utilizador" para adicionar um membro à equipa.</small>
        </td>
      </tr>
    `;
    return;
  }

  const currentEmail = (window.currentUserProfile?.email || '').toLowerCase();

  tbody.innerHTML = filtered.map(user => {
    const isSelf = user.email && user.email.toLowerCase() === currentEmail;
    const initials = (user.name || 'Admin').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || 'AD';
    const preset = ROLE_PRESETS[user.roleKey] || ROLE_PRESETS.super_admin;
    const isSuspended = user.status === 'suspended';

    // Resumo de permissões ativas
    let permsSummaryHtml = '';
    if (user.roleKey === 'super_admin') {
      permsSummaryHtml = '<span class="rbac-perm-chip perm-chip-full"><i class="ri-sparkling-fill"></i> Acesso Total (13)</span>';
    } else {
      const activeCount = Object.values(user.permissions || {}).filter(Boolean).length;
      const chips = [];
      if (user.permissions?.access_aovivo) chips.push('Ao Vivo');
      if (user.permissions?.manage_rundowns) chips.push('Guiões');
      if (user.permissions?.manage_songs) chips.push('Músicas');
      if (user.permissions?.manage_podcasts) chips.push('Podcasts');
      if (user.permissions?.manage_messages) chips.push('Mensagens');
      if (user.permissions?.manage_calendar) chips.push('Agenda');
      if (user.permissions?.manage_tasks) chips.push('Tarefas');
      if (user.permissions?.manage_polls) chips.push('Votações');
      if (user.permissions?.manage_users) chips.push('Utilizadores');

      if (chips.length === 0) {
        permsSummaryHtml = '<span class="rbac-perm-chip perm-chip-none">Sem permissões</span>';
      } else {
        const displayChips = chips.slice(0, 3).map(c => `<span class="rbac-perm-chip">${c}</span>`).join('');
        const extra = chips.length > 3 ? `<span class="rbac-perm-chip perm-chip-more">+${chips.length - 3}</span>` : '';
        permsSummaryHtml = `<div style="display: flex; gap: 0.3rem; flex-wrap: wrap; align-items: center;">${displayChips}${extra} <small style="color: var(--text-muted); font-size: 0.72rem;">(${activeCount}/13)</small></div>`;
      }
    }

    return `
      <tr class="${isSuspended ? 'row-suspended' : ''}">
        <td>
          <div class="rbac-user-cell">
            <div class="rbac-avatar avatar-bg-${user.avatarColor || 'indigo'}">${escapeHtml(initials)}</div>
            <div class="rbac-user-details">
              <strong>${escapeHtml(user.name)} ${isSelf ? '<span class="badge" style="font-size: 0.65rem; background: rgba(59,130,246,0.2); color: #60a5fa;">Tu</span>' : ''}</strong>
              <small>${escapeHtml(user.position || 'Membro da Equipa')}</small>
            </div>
          </div>
        </td>
        <td>
          <div style="display: flex; flex-direction: column;">
            <a href="mailto:${escapeHtml(user.email)}" class="rbac-email-link"><i class="ri-mail-line"></i> ${escapeHtml(user.email || 'Sem email')}</a>
            <small style="color: var(--text-muted); font-size: 0.72rem; margin-top: 0.15rem;">ID: ${escapeHtml(user.id)}</small>
          </div>
        </td>
        <td>
          <span class="role-badge ${preset.badgeClass}">
            <i class="${preset.icon}"></i> ${escapeHtml(user.roleTitle || preset.title)}
          </span>
        </td>
        <td>${permsSummaryHtml}</td>
        <td>
          <span class="rbac-status-badge ${isSuspended ? 'status-suspended' : 'status-active'}">
            ${isSuspended ? '<i class="ri-pause-circle-line"></i> Suspensa' : '<i class="ri-checkbox-circle-line"></i> Ativa'}
          </span>
        </td>
        <td style="text-align: right;">
          <div class="table-actions" style="justify-content: flex-end;">
            <button class="btn-action" onclick="openUserModal('${escapeHtml(user.id)}')" title="Editar dados e permissões">
              <i class="ri-edit-line"></i> Editar
            </button>
            ${!isSelf ? `
              <button class="btn-action ${isSuspended ? 'success-action' : 'warning-action'}" onclick="toggleUserStatus('${escapeHtml(user.id)}')" title="${isSuspended ? 'Reativar conta' : 'Suspender acesso'}">
                <i class="${isSuspended ? 'ri-play-circle-line' : 'ri-pause-circle-line'}"></i>
              </button>
              <button class="btn-action danger-action" onclick="deleteAdminUserItem('${escapeHtml(user.id)}')" title="Eliminar utilizador">
                <i class="ri-delete-bin-line"></i>
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

window.openUserModal = function (id = '') {
  const user = id ? window.db.getAdminUsers().find(item => item.id === id) : null;
  const form = document.getElementById('adminUserForm');
  form.reset();

  const isEditing = Boolean(user);
  const currentEmail = (window.currentUserProfile?.email || '').toLowerCase();
  const isSelf = isEditing && user.email && user.email.toLowerCase() === currentEmail;

  document.getElementById('adminUserIdInput').value = user?.id || '';
  document.getElementById('adminUserNameInput').value = user?.name || '';
  document.getElementById('adminUserPositionInput').value = user?.position || '';
  document.getElementById('adminUserEmailInput').value = user?.email || '';
  document.getElementById('adminUserAvatarColorInput').value = user?.avatarColor || 'indigo';
  document.getElementById('adminUserStatusInput').value = user?.status || 'active';
  document.getElementById('adminUserPasswordInput').value = '';

  const roleSelect = document.getElementById('adminUserRoleSelect');
  const initialRoleKey = user?.roleKey || (user?.role === 'Administrador' ? 'super_admin' : (user?.role || 'super_admin'));
  roleSelect.value = initialRoleKey;

  document.getElementById('adminUserModalTitle').textContent = isEditing ? `Editar: ${user.name}` : 'Novo Utilizador da Equipa';
  document.getElementById('adminUserPasswordHint').textContent = isEditing ? '(deixa em branco para manter a atual)' : '(mínimo 12, com maiúsculas, números e símbolos)';

  const resetPassWrap = document.getElementById('adminUserResetPassWrap');
  if (resetPassWrap) {
    resetPassWrap.style.display = isEditing && user?.email ? 'block' : 'none';
  }

  const deleteBtn = document.getElementById('adminUserDeleteBtn');
  if (deleteBtn) {
    deleteBtn.style.display = isEditing && !isSelf ? 'inline-flex' : 'none';
  }

  // Preencher matriz de permissões
  if (isEditing && user.permissions) {
    ALL_PERMISSIONS.forEach(permKey => {
      const chk = document.getElementById(`perm_${permKey}`);
      if (chk) chk.checked = Boolean(user.permissions[permKey]);
    });
  } else {
    // Aplicar preset padrão (super_admin para nova conta ou preset correspondente)
    const preset = ROLE_PRESETS[initialRoleKey] || ROLE_PRESETS.super_admin;
    ALL_PERMISSIONS.forEach(permKey => {
      const chk = document.getElementById(`perm_${permKey}`);
      if (chk) chk.checked = Boolean(preset.permissions[permKey]);
    });
  }

  updateRoleDescriptionText(initialRoleKey);
  openModal('adminUserModal');
};

function updateRoleDescriptionText(roleKey) {
  const descEl = document.getElementById('adminUserRoleDescText');
  if (!descEl) return;
  const preset = ROLE_PRESETS[roleKey] || ROLE_PRESETS.custom;
  descEl.textContent = preset.description;
}

window.onAdminUserRolePresetChange = function (roleKey) {
  updateRoleDescriptionText(roleKey);

  if (roleKey !== 'custom') {
    const preset = ROLE_PRESETS[roleKey];
    if (preset) {
      ALL_PERMISSIONS.forEach(permKey => {
        const chk = document.getElementById(`perm_${permKey}`);
        if (chk) chk.checked = Boolean(preset.permissions[permKey]);
      });
    }
  }
};

window.onPermissionCheckboxChange = function () {
  const roleSelect = document.getElementById('adminUserRoleSelect');
  if (roleSelect && roleSelect.value !== 'custom') {
    // Se o admin alterar checkboxes manualmente, marca como Perfil Personalizado
    roleSelect.value = 'custom';
    updateRoleDescriptionText('custom');
  }
};

window.toggleAllPermissions = function (checked) {
  ALL_PERMISSIONS.forEach(permKey => {
    const chk = document.getElementById(`perm_${permKey}`);
    if (chk) chk.checked = checked;
  });
  const roleSelect = document.getElementById('adminUserRoleSelect');
  if (roleSelect) {
    roleSelect.value = checked ? 'super_admin' : 'custom';
    updateRoleDescriptionText(roleSelect.value);
  }
};

window.saveAdminUser = async function (event) {
  event.preventDefault();
  const id = document.getElementById('adminUserIdInput').value;
  const name = document.getElementById('adminUserNameInput').value.trim();
  const position = document.getElementById('adminUserPositionInput').value.trim();
  const email = document.getElementById('adminUserEmailInput').value.trim();
  const password = document.getElementById('adminUserPasswordInput')?.value?.trim();
  const avatarColor = document.getElementById('adminUserAvatarColorInput').value;
  const status = document.getElementById('adminUserStatusInput').value;
  const roleKey = document.getElementById('adminUserRoleSelect').value;
  const rolePreset = ROLE_PRESETS[roleKey] || ROLE_PRESETS.custom;
  const roleTitle = rolePreset.title;

  if (!name || !email) return;

  const submitBtn = event.target.querySelector('button[type="submit"]');
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> A guardar...';
  }

  // Se foi inserida uma palavra-passe, registar automaticamente a conta no Firebase Authentication
  let authMessage = '';
  if (password) {
    const pwError = window.validateStrongPassword(password);
    if (pwError) {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
      alert(pwError + '\n\nSugestão: ' + window.generateStrongPassword());
      return;
    }

    try {
      const options = window.firebaseServices?.app?.options || (typeof firebase !== 'undefined' && firebase.apps.length ? firebase.app().options : null);
      if (options && typeof firebase !== 'undefined') {
        const tempAppName = 'userProvisioningApp_' + Date.now();
        const tempApp = firebase.initializeApp(options, tempAppName);
        try {
          await tempApp.auth().createUserWithEmailAndPassword(email, password);
          authMessage = ' (Conta criada com sucesso no Firebase Authentication)';
        } catch (authErr) {
          console.warn('Firebase Auth provisioning info:', authErr);
          if (authErr.code === 'auth/email-already-in-use') {
            authMessage = ' (A conta já existia no Firebase Authentication)';
          } else {
            authMessage = ` (Aviso no Firebase Auth: ${authErr.message || authErr.code})`;
          }
        } finally {
          await tempApp.delete();
        }
      }
    } catch (err) {
      console.warn('Erro ao aprovisionar conta no Firebase Auth:', err);
    }
  }

  // Construir mapa de permissões modulares
  const permissions = {};
  ALL_PERMISSIONS.forEach(permKey => {
    const chk = document.getElementById(`perm_${permKey}`);
    permissions[permKey] = chk ? chk.checked : false;
  });

  const userData = {
    id: id || undefined,
    name,
    position: position || 'Membro da Equipa',
    email,
    avatarColor,
    status,
    roleKey,
    roleTitle,
    permissions
  };

  const saved = window.db.saveAdminUser(userData);

  // Se o utilizador editado for o utilizador atual, atualizar a sessão
  if (window.currentUserProfile && window.currentUserProfile.email && window.currentUserProfile.email.toLowerCase() === email.toLowerCase()) {
    window.currentUserProfile = { ...window.currentUserProfile, ...saved };
    window.applyUserPermissionsToUI();
  }

  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalBtnHtml;
  }

  closeModal('adminUserModal');
  renderAdminUsersTable();
  if (typeof populateCalendarUserSelect === 'function') populateCalendarUserSelect();
  showToast((id ? 'Perfil e permissões do membro atualizados!' : 'Novo membro registado com sucesso!') + authMessage, authMessage.includes('Aviso') ? 'warning' : 'success');
};

window.sendCurrentModalUserPasswordReset = async function () {
  const email = document.getElementById('adminUserEmailInput')?.value?.trim();
  if (!email) {
    alert('Por favor introduz o email do utilizador.');
    return;
  }
  if (!confirm(`Enviar email de reposição de palavra-passe para ${email}?`)) return;
  try {
    const auth = window.firebaseServices?.auth || (typeof firebase !== 'undefined' ? firebase.auth() : null);
    if (!auth) throw new Error('Serviço de autenticação não inicializado.');
    await auth.sendPasswordResetEmail(email);
    showToast(`Email de reposição de palavra-passe enviado para ${email}!`, 'success');
  } catch (err) {
    console.error('Erro ao enviar reposição:', err);
    showToast(`Erro ao enviar reposição: ${err.message}`, 'error');
  }
};

window.toggleUserStatus = function (id) {
  const user = window.db.getAdminUsers().find(u => u.id === id);
  if (!user) return;

  const currentEmail = (window.currentUserProfile?.email || '').toLowerCase();
  if (user.email && user.email.toLowerCase() === currentEmail) {
    showToast('Não podes suspender a tua própria conta em sessão.', 'warning');
    return;
  }

  const nextStatus = user.status === 'suspended' ? 'active' : 'suspended';
  const actionText = nextStatus === 'suspended' ? 'suspender o acesso deste membro' : 'reativar a conta deste membro';

  if (confirm(`Tens a certeza de que pretendes ${actionText}?`)) {
    window.db.updateAdminUserStatus(id, nextStatus);
    renderAdminUsersTable();
    showToast(nextStatus === 'suspended' ? 'Acesso do membro suspenso.' : 'Conta do membro reativada.', 'info');
  }
};

window.deleteOpenAdminUser = function () {
  const id = document.getElementById('adminUserIdInput').value;
  if (!id) return;
  deleteAdminUserItem(id);
  closeModal('adminUserModal');
};

window.deleteAdminUserItem = function (id) {
  const user = window.db.getAdminUsers().find(u => u.id === id);
  const currentEmail = (window.currentUserProfile?.email || '').toLowerCase();
  if (user && user.email && user.email.toLowerCase() === currentEmail) {
    showToast('Não podes eliminar a tua própria conta em sessão.', 'warning');
    return;
  }

  if (confirm('Eliminar esta conta de utilizador permanentemente? Os eventos e registos históricos existentes mantêm o nome associado.')) {
    window.db.deleteAdminUser(id);
    renderAdminUsersTable();
    if (typeof populateCalendarUserSelect === 'function') populateCalendarUserSelect();
    showToast('Conta de utilizador eliminada com sucesso.', 'info');
  }
};

document.addEventListener('radio-db-updated', event => {
  if (!adminDashboardReady) return;
  const collection = event.detail?.collection;
  if (collection === 'calendarEvents') { renderSharedCalendar(); renderAdminOverview(); }
  if (collection === 'adminUsers') { renderAdminUsersTable(); renderSharedCalendar(); renderAdminOverview(); }
  if (collection === 'rundowns') {
    if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(aoVivoSelectedDate);
    if (typeof loadAoVivoDailyScript === 'function') loadAoVivoDailyScript();
    if (typeof renderEditorialDailyScript === 'function') renderEditorialDailyScript();
    if (typeof renderRundownsList === 'function') renderRundownsList();
  }
  if (collection === 'teamMemos') { renderTeamMemos(); }
  if (collection === 'announcements') {
    try { if (typeof renderAoVivoOnAirList === 'function') renderAoVivoOnAirList(); } catch (_) {}
    renderAdminAnnouncementsTable();
    renderAdminOverview();
    updateKPIs();
  }
  if (collection === 'messages') {
    renderAdminMessagesTable();
    renderAdminOverview();
    updateKPIs();
  }
  if (collection === 'podcasts') {
    renderAdminPodcastsTable();
    renderAdminOverview();
    updateKPIs();
  }
  if (collection === 'links') {
    renderAdminLinksTable();
    updateKPIs();
  }
  if (collection === 'tasks') {
    renderTasksView();
    updateKPIs();
  }
  if (collection === 'polls') {
    renderAdminPollsTable();
  }
  if (collection === 'nerdChallenges' || collection === 'nerdSubmissions') {
    if (typeof renderAdminNerdAlert === 'function') renderAdminNerdAlert();
    updateKPIs();
  }
  if (collection === 'suggestions') {
    clearTimeout(window._adminSuggestionsDebounceTimer);
    window._adminSuggestionsDebounceTimer = setTimeout(() => {
      renderSongRankingTable();
      if (typeof renderAoVivoSongs === 'function') renderAoVivoSongs(currentAoVivoSongFilter);
      updateKPIs();
    }, 150);
  }
});
/* ===========================================================================
   CENTRO DE OPERAÇÕES: BRIEFING DIÁRIO E SEMANAL
   =========================================================================== */
function parseLocalDate(dateValue) {
  if (!dateValue) return null;
  if (dateValue instanceof Date) return Number.isNaN(dateValue.getTime()) ? null : dateValue;
  if (typeof dateValue === 'number') {
    const parsed = new Date(dateValue);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof dateValue === 'string') {
    const value = dateValue.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, month, day] = value.split('-').map(Number);
      return new Date(year, month - 1, day);
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

function isSameLocalDay(dateValue, compareDate = new Date()) {
  const parsed = parseLocalDate(dateValue);
  if (!parsed) return false;
  return parsed.getFullYear() === compareDate.getFullYear()
    && parsed.getMonth() === compareDate.getMonth()
    && parsed.getDate() === compareDate.getDate();
}

function buildTodayRelevantItems() {
  const today = new Date();
  const todayKey = localDateKey(today);
  const items = [];

  window.db.getCalendarEvents().filter(item => item.date === todayKey).forEach(item => {
    items.push({
      date: parseLocalDate(item.date) || today,
      title: item.title,
      type: item.category || (item.source === 'editorial' ? 'Efeméride' : 'Agenda'),
      time: item.startTime || 'Todo o dia',
      notes: item.notes || item.assignedUserName || 'Sem notas adicionais.',
      source: 'calendar'
    });
  });

  window.db.getInternalAnnouncements().filter(item => {
    return (item.createdAt && isSameLocalDay(item.createdAt, today)) || (typeof item.date === 'string' && isSameLocalDay(item.date, today)) || (item.broadcastDate && item.broadcastDate === localDateKey(today));
  }).forEach(item => {
    items.push({
      date: parseLocalDate(item.date) || parseLocalDate(item.createdAt) || today,
      title: item.title,
      type: item.category || item.tag || 'Notícia',
      time: 'Novo',
      notes: item.excerpt || 'Novo conteúdo publicado para hoje.',
      source: 'announcement'
    });
  });

  window.db.getPodcasts().filter(item => {
    return (item.createdAt && isSameLocalDay(item.createdAt, today)) || (typeof item.date === 'string' && isSameLocalDay(item.date, today));
  }).forEach(item => {
    items.push({
      date: parseLocalDate(item.date) || parseLocalDate(item.createdAt) || today,
      title: item.title,
      type: 'Podcast',
      time: item.duration || 'Episódio',
      notes: item.description || 'Episódio novo disponível.',
      source: 'podcast'
    });
  });

  window.db.getMessages().filter(item => item.createdAt && isSameLocalDay(item.createdAt, today)).forEach(item => {
    items.push({
      date: parseLocalDate(item.createdAt) || today,
      title: item.name || 'Mensagem da comunidade',
      type: 'Comunidade',
      time: new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.createdAt)),
      notes: item.message || 'Mensagem recebida.',
      source: 'message'
    });
  });

  return items.sort((a, b) => a.date.getTime() - b.date.getTime());
}

function renderAdminOverview() {
  const greeting = document.getElementById('dailyGreeting');
  if (!greeting) return;
  const now = new Date();
  const today = localDateKey(now);
  const hour = now.getHours();
  greeting.textContent = hour < 12 ? 'Bom dia, equipa.' : hour < 19 ? 'Boa tarde, equipa.' : 'Boa noite, equipa.';
  document.getElementById('dailyDateLabel').textContent = new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);

  const calendarEvents = window.db.getCalendarEvents();
  const relevantToday = buildTodayRelevantItems();
  const todayCount = document.getElementById('todayEventsCount');
  if (todayCount) todayCount.textContent = relevantToday.length;
  const todayList = document.getElementById('todayEventsList');
  todayList.innerHTML = relevantToday.length ? relevantToday.map(item => `<div class="brief-timeline-item"><span class="brief-timeline-time">${escapeHtml(item.time || 'Hoje')}</span><div><span class="brief-event-type">${escapeHtml(item.type)}</span><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.notes || 'Sem notas adicionais.')}</p></div></div>`).join('') : '<div class="brief-empty"><i class="ri-sun-line"></i><strong>Dia livre na agenda</strong><span>Podes preparar a emissão ou criar um aviso.</span></div>';

  const weekEnd = new Date(now); weekEnd.setDate(now.getDate() + (7 - ((now.getDay() + 6) % 7) - 1));
  const endKey = localDateKey(weekEnd);
  const weekEvents = calendarEvents.filter(item => item.date >= today && item.date <= endKey).slice(0, 7);
  const weekList = document.getElementById('weekEventsList');
  weekList.innerHTML = weekEvents.length ? weekEvents.map(item => `<button class="brief-week-item" onclick="openCalendarEventModal('${item.readOnly ? '' : item.id}', '${item.date}')"><span>${new Intl.DateTimeFormat('pt-PT', { weekday: 'short', day: 'numeric' }).format(parseLocalDate(item.date) || new Date(`${item.date}T00:00`)).replace('.', '')}</span><strong>${escapeHtml(item.title)}</strong><i class="ri-arrow-right-s-line"></i></button>`).join('') : '<div class="brief-empty"><i class="ri-calendar-check-line"></i><strong>Semana sem compromissos</strong><span>Adiciona eventos ao calendário partilhado.</span></div>';

  const onAirNotes = window.db.getInternalAnnouncements().filter(item => item.broadcastDate === today || (item.onAir === true && item.broadcastDate === today));
  const onAirList = document.getElementById('onAirNotesList');
  onAirList.innerHTML = onAirNotes.length ? onAirNotes.map(item => `
    <div class="brief-onair-item" onclick="openAoVivoPrompter('${escapeHtml(item.id)}')">
      <i class="ri-mic-fill" style="color: #f43f5e;"></i>
      <span>
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.excerpt || item.category || 'Clique para abrir no Teleprompter')}</small>
      </span>
      <button class="brief-prompter-launch-btn" title="Ler no Teleprompter" onclick="event.stopPropagation(); openAoVivoPrompter('${escapeHtml(item.id)}')"><i class="ri-fullscreen-line"></i></button>
    </div>
  `).join('') : '<div class="brief-empty brief-empty-compact"><i class="ri-mic-2-line"></i><strong>Sem avisos preparados</strong><span>Prepara um aviso rápido para ler hoje.</span></div>';

  const messages = window.db.getMessages().slice(0, 3);
  const messagesList = document.getElementById('briefMessagesList');
  messagesList.innerHTML = messages.length ? messages.map(item => `<div class="brief-message"><span class="brief-message-avatar">${escapeHtml((item.name || '?').slice(0, 1).toUpperCase())}</span><p><strong>${escapeHtml(item.name || 'Anónimo')}</strong>${escapeHtml(item.message || '')}</p><span class="${item.status === 'unread' ? 'brief-unread-dot' : ''}"></span></div>`).join('') : '<div class="brief-empty brief-empty-compact"><i class="ri-chat-1-line"></i><strong>Sem mensagens novas</strong></div>';

  const highlights = calendarEvents.filter(item => item.source === 'editorial' && item.date >= today).slice(0, 4);
  const highlightsList = document.getElementById('editorialHighlightsList');
  highlightsList.innerHTML = highlights.map(item => `<button class="editorial-highlight" onclick="openDailyBriefEditor('${item.date}')"><span>${new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' }).format(parseLocalDate(item.date) || new Date(`${item.date}T00:00`)).replace('.', '')}</span><div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.category)}</small></div><i class="ri-quill-pen-line"></i></button>`).join('') || '<div class="brief-empty brief-empty-compact"><i class="ri-star-smile-line"></i><strong>Sem efemérides próximas</strong></div>';

  renderTeamMemos();
}

window.openDailyBriefEditor = function (date = localDateKey(new Date())) {
  window.location.href = `admin-editor.html?brief=${encodeURIComponent(date)}`;
};

/* ==========================================================================
   NAVEGAÇÃO EDITORIAL & MODO AO VIVO
   ========================================================================== */
let currentAdminMode = 'editorial';
let currentAoVivoSongFilter = 'pending';

window.switchAdminMode = function (mode) {
  if (mode === 'aovivo' && !window.hasPermission('access_aovivo')) {
    alert('Acesso Restrito: A tua conta não tem permissão para aceder ao Cockpit de Estúdio Ao Vivo.');
    return;
  }

  currentAdminMode = mode;
  const zoneEditorial = document.getElementById('zoneEditorial');
  const zoneAoVivo = document.getElementById('zoneAoVivo');
  const adminTopbar = document.getElementById('adminTopbar');
  const btnEditorial = document.getElementById('btnModeEditorial');
  const btnAoVivo = document.getElementById('btnModeAoVivo');

  document.querySelectorAll('.aovivo-capsule-btn').forEach(btn => {
    const isLive = btn.textContent.includes('Ao Vivo');
    btn.classList.toggle('active', mode === 'aovivo' ? isLive : !isLive);
  });

  if (mode === 'aovivo') {
    document.body.classList.add('mode-aovivo-active');
    if (zoneEditorial) zoneEditorial.style.display = 'none';
    if (adminTopbar) adminTopbar.style.display = 'none';
    if (zoneAoVivo) {
      zoneAoVivo.style.display = 'flex';
      zoneAoVivo.style.animation = 'fadeInUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
    }
    if (btnEditorial) {
      btnEditorial.classList.remove('active');
      btnEditorial.setAttribute('aria-selected', 'false');
    }
    if (btnAoVivo) {
      btnAoVivo.classList.add('active');
      btnAoVivo.setAttribute('aria-selected', 'true');
    }
    renderAoVivo();
  } else {
    document.body.classList.remove('mode-aovivo-active');
    if (zoneAoVivo) {
      zoneAoVivo.style.display = 'none';
    }
    if (adminTopbar) {
      adminTopbar.style.display = 'flex';
    }
    if (zoneEditorial) {
      zoneEditorial.style.display = 'flex';
      zoneEditorial.style.animation = 'fadeInUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
    }
    if (btnEditorial) {
      btnEditorial.classList.add('active');
      btnEditorial.setAttribute('aria-selected', 'true');
    }
    if (btnAoVivo) {
      btnAoVivo.classList.remove('active');
      btnAoVivo.setAttribute('aria-selected', 'false');
    }
  }
};

window.switchAdminSection = function (target) {
  const SECTION_PERMISSIONS = {
    'sec-guioes': 'manage_rundowns',
    'sec-musicas': 'manage_songs',
    'sec-mensagens': 'manage_messages',
    'sec-calendario': 'manage_calendar',
    'sec-anuncios': 'manage_announcements',
    'sec-sabes-que': 'manage_announcements',
    'sec-economia': 'manage_announcements',
    'sec-podcasts': 'manage_podcasts',
    'sec-links': 'manage_links',
    'sec-tarefas': 'manage_tasks',
    'sec-votacoes': 'manage_polls',
    'sec-nerd-alert': 'manage_polls',
    'sec-utilizadores': 'manage_users'
  };

  const reqPerm = SECTION_PERMISSIONS[target];
  if (reqPerm && !window.hasPermission(reqPerm)) {
    alert('Acesso Restrito: A tua conta não tem permissão para aceder a esta secção.');
    return;
  }

  document.querySelectorAll('.sidebar-nav-item').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.target === target);
  });
  document.querySelectorAll('.admin-section').forEach(section => {
    if (section.id === target) {
      section.style.display = 'block';
      section.style.animation = 'fadeInUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards';
    } else {
      section.style.display = 'none';
      section.style.animation = '';
    }
  });
  if (target === 'sec-resumo') { renderAdminOverview(); renderTeamMemos(); }
  if (target === 'sec-guioes') renderEditorialDailyScript();
  if (target === 'sec-calendario') {
    // Initialize Google Calendar on first open, then just re-render
    if (typeof GCal !== 'undefined') {
      window.CALENDAR_CATEGORY_COLORS = CALENDAR_CATEGORY_COLORS;
      GCal.render();
    }
  }
  if (target === 'sec-musicas') renderSongRankingTable();
  if (target === 'sec-mensagens') renderAdminMessagesTable();
  if (target === 'sec-links') renderAdminLinksTable();
  if (target === 'sec-podcasts') renderAdminPodcastsTable();
  if (target === 'sec-anuncios') renderAdminAnnouncementsTable();
  if (target === 'sec-sabes-que' && typeof renderAdminSabesQueSection === 'function') renderAdminSabesQueSection();
  if (target === 'sec-economia' && typeof renderAdminEconomiaSection === 'function') renderAdminEconomiaSection();
  if (target === 'sec-utilizadores') renderAdminUsersTable();
  if (target === 'sec-tarefas') renderTasksView();
  if (target === 'sec-votacoes') renderAdminPollsTable();
  if (target === 'sec-nerd-alert' && typeof renderAdminNerdAlert === 'function') renderAdminNerdAlert();
};


/* ==========================================================================
   CONSOLA DE EMISSÃO AO VIVO
   Guião por dia + Músicas Pedidas + Relógio de Estúdio
   ========================================================================== */
let aoVivoClockTimer = null;
let aoVivoSelectedDate = localDateKey(new Date());
let aoVivoFontSize = 16; // px
let aoVivoSaveDebounceTimer = null;
let lastAoVivoClockMinute = -1;

function initAoVivoClock() {
  updateAoVivoClock();
  if (!aoVivoClockTimer) {
    aoVivoClockTimer = setInterval(updateAoVivoClock, 1000);
  }
}

function updateAoVivoClock() {
  const clockEl = document.getElementById('aoVivoClock');
  const dateEl = document.getElementById('aoVivoDate');
  const now = new Date();

  if (clockEl) {
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    clockEl.textContent = `${hours}:${minutes}:${seconds}`;
  }

  if (dateEl) {
    dateEl.textContent = new Intl.DateTimeFormat('pt-PT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(now);
  }

  const currentMinute = now.getMinutes();
  const readerDisplay = document.getElementById('aoVivoScriptDisplay');
  const rawContent = readerDisplay && readerDisplay.dataset.rawContent ? readerDisplay.dataset.rawContent : '';

  // Re-render script tags only when minute changes to optimize CPU/DOM
  if (rawContent && /\[hora\]|xx:xx/i.test(rawContent) && currentMinute !== lastAoVivoClockMinute) {
    lastAoVivoClockMinute = currentMinute;
    readerDisplay.style.fontSize = `${aoVivoFontSize}px`;
    const readIndexes = Array.from(readerDisplay.querySelectorAll('.guiao-item-live.is-read')).map((node) => {
      const parent = node.parentElement;
      return Array.from(parent.children).indexOf(node);
    });

    readerDisplay.innerHTML = formatScriptForAoVivoReading(rawContent);

    const refreshedItems = readerDisplay.querySelectorAll('.guiao-item-live');
    readIndexes.forEach((index) => {
      if (refreshedItems[index]) {
        refreshedItems[index].classList.add('is-read');
      }
    });
  }
}

// Fullscreen toggle for laptop cockpit
window.toggleAoVivoFullscreen = function () {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => { });
  } else {
    if (document.exitFullscreen) document.exitFullscreen();
  }
};

// Main Ao Vivo Renderer
function renderAoVivo() {
  initAoVivoClock();
  if (typeof initIntervalBellTimer === 'function') initIntervalBellTimer();
  const datePicker = document.getElementById('aoVivoDatePicker');
  if (datePicker) {
    datePicker.value = aoVivoSelectedDate;
  }
  if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(aoVivoSelectedDate);
  loadAoVivoDailyScript();
  renderAoVivoSongs(currentAoVivoSongFilter);
  if (typeof renderAoVivoOnAirList === 'function') renderAoVivoOnAirList();
}

// Date navigation: Past, Today, Future
window.changeAoVivoDate = function (deltaDays) {
  const parts = aoVivoSelectedDate.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + deltaDays);
  aoVivoSelectedDate = localDateKey(d);

  const datePicker = document.getElementById('aoVivoDatePicker');
  if (datePicker) datePicker.value = aoVivoSelectedDate;
  if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(aoVivoSelectedDate);
  loadAoVivoDailyScript();
};

window.setAoVivoDateToday = function () {
  aoVivoSelectedDate = localDateKey(new Date());
  const datePicker = document.getElementById('aoVivoDatePicker');
  if (datePicker) datePicker.value = aoVivoSelectedDate;
  if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(aoVivoSelectedDate);
  loadAoVivoDailyScript();
};

window.onAoVivoDatePickerChange = function (newDate) {
  if (!newDate) return;
  aoVivoSelectedDate = newDate;
  if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(aoVivoSelectedDate);
  loadAoVivoDailyScript();
};

// ==========================================================================
// AGENDA TOPICS ENGINE: AUTO-GENERATE & SUGGEST FROM CALENDAR BY LEAD TIME
// ==========================================================================
function getDaysDifference(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return 999;
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const date1 = new Date(y1, m1 - 1, d1);
  const date2 = new Date(y2, m2 - 1, d2);
  const diffTime = date2.getTime() - date1.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

function formatDateShort(dateKey) {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' }).format(date);
  } catch (e) {
    return dateKey;
  }
}

function getCalendarTopicsForDate(dateKey) {
  const events = window.db.getCalendarEvents();
  const relevantTopics = [];

  events.forEach(item => {
    if (!item.date || !item.title) return;
    const diffDays = getDaysDifference(dateKey, item.date);
    const leadTime = parseInt(item.leadTimeDays ?? item.leadTime ?? 3, 10);

    // An event is relevant if it happens today (diffDays === 0) 
    // OR if it's in the future and within the lead time window (diffDays > 0 && diffDays <= leadTime)
    if (diffDays >= 0 && diffDays <= leadTime) {
      const catConfig = CALENDAR_CATEGORY_COLORS[item.category || item.eventType] || { color: item.color || 'blue', hex: '#38bdf8', icon: 'ri-calendar-event-line' };
      const colorKey = item.color || catConfig.color || 'blue';

      let timingLabel = '';
      let timingTag = '';
      if (diffDays === 0) {
        timingLabel = 'Hoje' + (item.startTime ? ` às ${item.startTime}` : '');
        timingTag = 'Hoje';
      } else if (diffDays === 1) {
        timingLabel = 'Amanhã' + (item.startTime ? ` às ${item.startTime}` : '');
        timingTag = 'Amanhã';
      } else {
        const dateFormatted = formatDateShort(item.date);
        timingLabel = `Em ${diffDays} dias (${dateFormatted})`;
        timingTag = `Em ${diffDays}d`;
      }

      const categoryName = item.category || item.eventType || 'Aviso';
      const bulletText = `• [${categoryName}] ${item.title} (${timingLabel})${item.notes ? ` — ${item.notes}` : ''}`;

      relevantTopics.push({
        id: item.id,
        title: item.title,
        category: categoryName,
        color: colorKey,
        diffDays,
        timingLabel,
        timingTag,
        bulletText,
        notes: item.notes || '',
        startTime: item.startTime || ''
      });
    }
  });

  // Sort: today first (0), then tomorrow (1), etc.
  relevantTopics.sort((a, b) => a.diffDays - b.diffDays);
  return relevantTopics;
}
window.getCalendarTopicsForDate = getCalendarTopicsForDate;

function generateDefaultScriptTemplate(dateKey) {
  const topics = getCalendarTopicsForDate(dateKey);

  // Format date human readable (e.g., Segunda-feira, 15 de Setembro)
  let formattedDateStr = dateKey;
  let weekdayStr = 'Terça-feira';
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    formattedDateStr = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long' }).format(dateObj);
    const rawWeekday = new Intl.DateTimeFormat('pt-PT', { weekday: 'long' }).format(dateObj);
    weekdayStr = rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);
  } catch (e) { }

  // Explicit category classification:
  // Eventos: Efeméride & Comemoração, Emissão Especial, Clubes & Desporto, Reunião / Produção, ou eventos sem categoria de aviso
  // Avisos: Direção & Escola, Associação de Estudantes, Aviso Geral
  const isNoticeCategory = (cat) => {
    return cat === 'Direção & Escola' || cat === 'Associação de Estudantes' || cat === 'Aviso Geral' || cat === 'Aviso';
  };

  const eventsTopics = topics.filter(t => !isNoticeCategory(t.category));
  const noticesTopics = topics.filter(t => isNoticeCategory(t.category));

  const eventsLines = eventsTopics.length > 0
    ? eventsTopics.map(t => `- ${t.title}${t.notes ? `: ${t.notes}` : ''}`).join('\n')
    : 'Sem eventos hoje';

  const noticesLines = noticesTopics.length > 0
    ? noticesTopics.map(t => `- ${t.title}${t.notes ? `: ${t.notes}` : ''}`).join('\n')
    : 'Sem avisos hoje';

  return `[Inicio da Emissão]
- Bom dia Cidadela! São xx:xx, ${weekdayStr}, ${formattedDateStr}

[Eventos]
${eventsLines}

[Avisos]
${noticesLines}

[Musica Começa]`;
}

function renderAgendaTopicsBar(dateKey, isAoVivo = false) {
  const chipsContainer = document.getElementById(isAoVivo ? 'aoVivoAgendaChips' : 'editorialAgendaChips');
  if (!chipsContainer) return;

  const topics = getCalendarTopicsForDate(dateKey);
  const countEl = document.getElementById('editorialAlertCount');

  if (countEl) {
    countEl.textContent = topics.length > 0 ? `${topics.length} ${topics.length === 1 ? 'item' : 'itens'}` : 'Nenhum aviso';
  }

  if (topics.length === 0) {
    chipsContainer.innerHTML = '<span style="font-size: 0.76rem; color: var(--text-muted); font-style: italic;">Nenhum evento do calendário agendado com aviso para este dia.</span>';
    return;
  }

  chipsContainer.innerHTML = topics.map((t, idx) => `
    <div class="agenda-topic-chip chip-${escapeHtml(t.color)}" onclick="insertSingleTopicToScript(${idx}, ${isAoVivo})" title="Clica para inserir este tópico no cursor do guião">
      <span class="chip-tag">${escapeHtml(t.category)}</span>
      <span>${escapeHtml(t.title)}</span>
      <span class="chip-timing"><i class="ri-time-line"></i> ${escapeHtml(t.timingTag)}</span>
    </div>
  `).join('');
}

window.insertSingleTopicToScript = function (topicIndex, isAoVivo = false) {
  const dateKey = isAoVivo ? aoVivoSelectedDate : editorialSelectedDate;
  const topics = getCalendarTopicsForDate(dateKey);
  const topic = topics[topicIndex];
  if (!topic) return;

  const textareaId = isAoVivo ? 'aoVivoScriptContent' : 'editorialScriptContent';
  const textarea = document.getElementById(textareaId);
  if (!textarea) return;

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  const before = text.substring(0, start);
  const after = text.substring(end);

  const needsNewline = before.length > 0 && !before.endsWith('\n');
  const insertion = (needsNewline ? '\n' : '') + topic.bulletText + '\n';

  textarea.value = before + insertion + after;
  textarea.selectionStart = textarea.selectionEnd = start + insertion.length;
  textarea.focus();

  if (isAoVivo) {
    autoSaveAoVivoScript();
  } else {
    autoSaveEditorialScript();
  }
};

window.syncEditorialTopicsFromCalendar = function () {
  syncTopicsFromCalendar(false);
};

function syncTopicsFromCalendar(isAoVivo = false) {
  const dateKey = isAoVivo ? aoVivoSelectedDate : editorialSelectedDate;
  const textareaId = isAoVivo ? 'aoVivoScriptContent' : 'editorialScriptContent';
  const textarea = document.getElementById(textareaId);
  if (!textarea) return;

  const topics = getCalendarTopicsForDate(dateKey);
  if (topics.length === 0) {
    alert('Não há eventos no calendário com aviso ativo para este dia.');
    return;
  }

  const existingText = textarea.value.trim();
  const topicsBlock = topics.map(t => t.bulletText).join('\n');

  if (!existingText) {
    textarea.value = `• Abertura da emissão & Boas-vindas\n${topicsBlock}\n• Anúncio das músicas mais pedidas pelos alunos\n• Fecho da emissão`;
  } else {
    // Append after existing text
    textarea.value = existingText + '\n\n' + topicsBlock;
  }

  if (isAoVivo) {
    autoSaveAoVivoScript();
  } else {
    autoSaveEditorialScript();
  }
}

// ==========================================================================
// AO VIVO SCRIPT MANAGEMENT
// ==========================================================================
function loadAoVivoDailyScript() {
  const titleDisplay = document.getElementById('aoVivoScriptTitleDisplay');
  const readerDisplay = document.getElementById('aoVivoScriptDisplay');
  if (!readerDisplay) return;

  const script = window.db.getDailyScript(aoVivoSelectedDate);
  if (titleDisplay) {
    titleDisplay.textContent = script.title || `Emissão • ${formatDateHuman(aoVivoSelectedDate)}`;
  }

  let content = script.content;
  if (content === undefined || content === null || content.trim() === '') {
    content = generateDefaultScriptTemplate(aoVivoSelectedDate);
  }

  readerDisplay.dataset.rawContent = content;

  // Render content with rich formatting for studio reading
  readerDisplay.style.fontSize = `${aoVivoFontSize}px`;
  readerDisplay.innerHTML = formatScriptForAoVivoReading(content);
}

function formatScriptForAoVivoReading(rawText) {
  if (!rawText) return '<div class="aovivo-empty">Sem guião preparado para esta data.</div>';

  const lines = rawText.split('\n');
  let html = '';

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      html += '<div class="guiao-line-gap"></div>';
      return;
    }

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const headingText = escapeHtml(trimmed);
      html += `<h3 class="guiao-heading-live">${headingText}</h3>`;
    } else if (trimmed.startsWith('## ')) {
      const headingText = escapeHtml(trimmed.replace(/^##\s*/, ''));
      html += `<h3 class="guiao-heading-live">${headingText}</h3>`;
    } else if (trimmed.startsWith('> ')) {
      const quoteText = escapeHtml(trimmed.replace(/^>\s*/, ''));
      html += `<div class="guiao-quote-live">${quoteText}</div>`;
    } else if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || /^\d+\.\s/.test(trimmed)) {
      const bulletContent = trimmed.replace(/^([•\-]||\d+\.)\s*/, '');
      const formattedLine = parseTagsInLine(escapeHtml(bulletContent));
      html += `
        <div class="guiao-item-live" onclick="this.classList.toggle('is-read')" title="Clique para marcar como lido na emissão">
          <span class="guiao-bullet-dot"></span>
          <div class="guiao-item-text">${formattedLine}</div>
        </div>`;
    } else {
      const formattedLine = parseTagsInLine(escapeHtml(trimmed));
      html += `<p class="guiao-p-live">${formattedLine}</p>`;
    }
  });

  return html;
}

function parseTagsInLine(textStr) {
  const now = new Date();
  const currentHoursMinutes = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return textStr
    .replace(/\[hora\]/gi, `<strong style="color: #38bdf8; font-weight: 800;"><i class="ri-time-line"></i> ${currentHoursMinutes}</strong>`)
    .replace(/xx:xx/gi, `<strong style="color: #38bdf8; font-weight: 800;"><i class="ri-time-line"></i> ${currentHoursMinutes}</strong>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

function formatDateHuman(dateKey) {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long' }).format(date);
  } catch (e) {
    return dateKey;
  }
}

window.autoSaveAoVivoScript = function () {
  const titleInput = document.getElementById('aoVivoScriptTitle');
  const textarea = document.getElementById('aoVivoScriptContent');
  const statusEl = document.getElementById('aoVivoSaveStatus');

  if (statusEl) {
    statusEl.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> A guardar...';
    statusEl.style.color = '#fcd34d';
  }

  if (aoVivoSaveDebounceTimer) clearTimeout(aoVivoSaveDebounceTimer);

  aoVivoSaveDebounceTimer = setTimeout(() => {
    const title = titleInput ? titleInput.value.trim() : '';
    const content = textarea ? textarea.value : '';

    window.db.saveDailyScript({
      id: `script-${aoVivoSelectedDate}`,
      date: aoVivoSelectedDate,
      title: title || `Emissão • ${formatDateHuman(aoVivoSelectedDate)}`,
      content: content
    });

    if (statusEl) {
      statusEl.innerHTML = '<i class="ri-check-line"></i> Guardado';
      statusEl.style.color = '#86efac';
    }
  }, 400);
};

window.adjustAoVivoFontSize = function (delta) {
  aoVivoFontSize = Math.max(14, Math.min(32, aoVivoFontSize + delta));
  const readerDisplay = document.getElementById('aoVivoScriptDisplay');
  if (readerDisplay) {
    readerDisplay.style.fontSize = `${aoVivoFontSize}px`;
    const rawContent = readerDisplay.dataset.rawContent || '';
    if (rawContent) {
      readerDisplay.innerHTML = formatScriptForAoVivoReading(rawContent);
    }
  }
};

// ==========================================================================
// ALINHAMENTO AO VIVO (GUIÃO + MÚSICAS ESCOLHIDAS - TABELA OFICIAL WAVE)
// ==========================================================================
let aoVivoViewMode = 'table';

window.setAoVivoViewMode = function (mode) {
  aoVivoViewMode = mode;
  const tabTable = document.getElementById('tabAoVivoTable');
  const tabPrompter = document.getElementById('tabAoVivoTeleprompter');
  const viewTable = document.getElementById('aoVivoTableView');
  const viewPrompter = document.getElementById('aoVivoPrompterView');

  if (tabTable) tabTable.classList.toggle('active', mode === 'table');
  if (tabPrompter) tabPrompter.classList.toggle('active', mode === 'prompter');
  if (viewTable) viewTable.style.display = mode === 'table' ? 'block' : 'none';
  if (viewPrompter) viewPrompter.style.display = mode === 'prompter' ? 'block' : 'none';
};

function formatAoVivoEmissionDate(dateKey) {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return `DIA DA EMISSÃO: ${d} de ${months[date.getMonth()]} ${y}`;
  } catch (e) {
    return `DIA DA EMISSÃO: ${dateKey}`;
  }
}

function parseDurationSeconds(durStr) {
  if (!durStr) return 0;
  const clean = String(durStr).trim();
  const parts = clean.split(':').map(p => parseInt(p, 10));
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return (parts[0] * 60) + parts[1];
  }
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return (parts[0] * 3600) + (parts[1] * 60) + parts[2];
  }
  const numeric = parseInt(clean, 10);
  return !isNaN(numeric) ? numeric : 0;
}

function formatDurationHuman(totalSec) {
  if (!totalSec || totalSec <= 0) return '0:00';
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

window.renderAoVivoRundown = function (dateKey = aoVivoSelectedDate) {
  const tbody = document.getElementById('aoVivoRundownTbody');
  const titleEl = document.getElementById('aoVivoEmissionTitle');
  const durationEl = document.getElementById('aoVivoRundownDuration');
  const itemsCountEl = document.getElementById('aoVivoRundownItemsCount');

  if (titleEl) {
    titleEl.textContent = formatAoVivoEmissionDate(dateKey);
  }

  if (!tbody) return;

  const rundown = (window.db && typeof window.db.getDailyRundown === 'function')
    ? window.db.getDailyRundown(dateKey)
    : { items: [] };

  const items = Array.isArray(rundown?.items) ? rundown.items : [];

  let totalSeconds = 0;
  items.forEach(it => {
    if (it.duration) {
      totalSeconds += parseDurationSeconds(it.duration);
    }
  });

  if (durationEl) {
    durationEl.innerHTML = `<i class="ri-time-line"></i> Duração: ${formatDurationHuman(totalSeconds)}`;
  }
  if (itemsCountEl) {
    const nonIntervalCount = items.filter(it => it.type !== 'interval').length;
    itemsCountEl.innerHTML = `<i class="ri-list-check"></i> ${nonIntervalCount} ${nonIntervalCount === 1 ? 'item' : 'itens'}`;
  }

  if (items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; padding: 2.5rem 1rem; color: #94a3b8;">
          <div style="font-size: 2.4rem; color: #38bdf8; margin-bottom: 0.5rem;"><i class="ri-play-list-2-line"></i></div>
          <p style="font-size: 1rem; font-weight: 700; color: #f1f5f9; margin: 0 0 0.4rem;">Sem alinhamento preparado para esta data</p>
          <p style="font-size: 0.8rem; margin: 0 0 1.2rem; color: #64748b;">Adiciona músicas dos pedidos à direita com <strong>+ Guião</strong>, cria linhas ou carrega o modelo base.</p>
          <div style="display: inline-flex; gap: 0.6rem; flex-wrap: wrap; justify-content: center;">
            <button type="button" class="btn-action btn-sm" onclick="openAddRundownItemModal()"><i class="ri-add-line"></i> Linha / Item</button>
            <button type="button" class="btn-action btn-sm" onclick="addRundownIntervalBlock()"><i class="ri-pause-circle-line"></i> Intervalo</button>
            <button type="button" class="btn-action btn-sm" onclick="loadDefaultTemplateRundown()" style="color: #38bdf8; border-color: rgba(56, 189, 248, 0.4);"><i class="ri-magic-line"></i> Carregar Modelo Oficial</button>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = items.map((item, idx) => {
    if (item.type === 'interval') {
      return `
        <tr class="rundown-interval-row rs-row" draggable="true" data-idx="${idx}">
          <td colspan="4" class="rundown-interval-cell">
            <div class="rundown-interval-wrap">
              <span class="rs-drag-handle no-print" title="Arrastar para reordenar"><i class="ri-draggable"></i></span>
              <span class="rundown-interval-title">${escapeHtml(item.title || 'Intervalo')}</span>
              <div class="rundown-interval-actions no-print">
                <button type="button" class="rundown-icon-btn" onclick="moveRundownItem(${idx}, -1)" title="Mover para cima" ${idx === 0 ? 'disabled style="opacity:0.3;"' : ''}><i class="ri-arrow-up-s-line"></i></button>
                <button type="button" class="rundown-icon-btn" onclick="moveRundownItem(${idx}, 1)" title="Mover para baixo" ${idx === items.length - 1 ? 'disabled style="opacity:0.3;"' : ''}><i class="ri-arrow-down-s-line"></i></button>
                <button type="button" class="rundown-icon-btn" onclick="openEditRundownItemModal(${idx})" title="Editar intervalo"><i class="ri-pencil-line"></i></button>
                <button type="button" class="rundown-icon-btn" style="color:#f87171;" onclick="deleteRundownItem(${idx})" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
              </div>
            </div>
          </td>
        </tr>
      `;
    }

    const isOnAir = item.status === 'on_air';
    const isPlayed = item.status === 'played';
    const rowClass = isOnAir ? 'is-on-air-row' : (isPlayed ? 'is-played-row' : '');
    const displayOrder = (item.order !== undefined && item.order !== null && String(item.order).trim() !== '') ? item.order : (idx + 1);

    const titleText = String(item.title || '');
    const subtitleText = String(item.artist || item.description || '');
    const hasLiveHighlight = Boolean(item.highlightLive) || titleText.includes('(fazer live)') || subtitleText.includes('(fazer live)');

    const cleanedTitle = titleText.replace(/\(?fazer live\)?/gi, '').trim();

    let kindPill = '';
    if (item.type === 'jingle') kindPill = '<span class="rundown-kind-pill is-jingle">Jingle</span>';
    else if (item.type === 'talk') kindPill = '<span class="rundown-kind-pill is-talk">Fala</span>';
    else if (item.type === 'rubrica') kindPill = '<span class="rundown-kind-pill is-rubrica">Rubrica</span>';
    else kindPill = '<span class="rundown-kind-pill is-music">Música</span>';

    let statusBtnHtml = '';
    if (isOnAir) {
      statusBtnHtml = `
        <button type="button" class="rundown-status-toggle-btn is-on-air" onclick="toggleRundownItemStatus(${idx})" title="NO AR! Clique para marcar como Emitida">
          <span class="aovivo-live-pulse" style="width:7px; height:7px;"></span> NO AR
        </button>
      `;
    } else if (isPlayed) {
      statusBtnHtml = `
        <button type="button" class="rundown-status-toggle-btn is-played" onclick="toggleRundownItemStatus(${idx})" title="Emitida! Clique para reabrir">
          <i class="ri-check-line"></i> Feito
        </button>
      `;
    } else {
      statusBtnHtml = `
        <button type="button" class="rundown-status-toggle-btn is-pending" onclick="toggleRundownItemStatus(${idx})" title="Pendente. Clique para colocar NO AR">
          <i class="ri-play-line"></i> Emitir
        </button>
      `;
    }

    const isExplicit = Boolean(item.isExplicit) || (typeof window.isExplicitSong === 'function' && window.isExplicitSong(item.title, item.artist));
    const explicitBadge = isExplicit ? '<span class="song-explicit-tag live-explicit-tag" title="ALERTA: Conteúdo Explícito [E] — Não emitir em contexto escolar!">E</span>' : '';

    return `
      <tr class="rs-row ${rowClass}" draggable="true" data-idx="${idx}">
        <td class="rundown-order-cell">
          <div class="rs-order-wrap">
            <span class="rs-drag-handle no-print" title="Arrastar linha"><i class="ri-draggable"></i></span>
            <span>${escapeHtml(String(displayOrder))}</span>
          </div>
        </td>
        <td class="rundown-desc-cell">
          <div class="rundown-item-title-line">
            ${kindPill}
            ${explicitBadge}
            <span class="rundown-item-name">${escapeHtml(cleanedTitle || item.title)}</span>
            ${hasLiveHighlight ? '<span class="rundown-live-tag">(fazer live)</span>' : ''}
          </div>
          ${subtitleText ? `<div class="rundown-item-subtitle">${escapeHtml(subtitleText)}</div>` : ''}
        </td>
        <td class="rundown-duration-cell">${escapeHtml(item.duration || '')}</td>
        <td class="rundown-actions-cell no-print">
          <div class="rundown-row-btn-group">
            ${statusBtnHtml}
            <button type="button" class="rundown-icon-btn" onclick="moveRundownItem(${idx}, -1)" title="Subir" ${idx === 0 ? 'disabled style="opacity:0.3;"' : ''}><i class="ri-arrow-up-s-line"></i></button>
            <button type="button" class="rundown-icon-btn" onclick="moveRundownItem(${idx}, 1)" title="Descer" ${idx === items.length - 1 ? 'disabled style="opacity:0.3;"' : ''}><i class="ri-arrow-down-s-line"></i></button>
            <button type="button" class="rundown-icon-btn" onclick="openEditRundownItemModal(${idx})" title="Editar"><i class="ri-pencil-line"></i></button>
            <button type="button" class="rundown-icon-btn" style="color:#f87171;" onclick="deleteRundownItem(${idx})" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
};

window.addSongToAoVivoRundown = function (songTitle, artist, isExplicit) {
  const dateKey = aoVivoSelectedDate;
  const rundown = window.db.getDailyRundown(dateKey);
  const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];

  let maxOrder = 0;
  items.forEach(it => {
    const num = parseInt(it.order, 10);
    if (!isNaN(num) && num > maxOrder) maxOrder = num;
  });
  const nextOrder = maxOrder > 0 ? (maxOrder + 1) : (items.length + 1);

  const newItem = {
    id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    order: nextOrder,
    type: 'music',
    title: String(songTitle || '').trim(),
    artist: String(artist || '').trim(),
    description: '',
    duration: '',
    status: 'pending',
    isExplicit: Boolean(isExplicit)
  };

  items.push(newItem);
  window.db.saveDailyRundown(dateKey, items);
  renderAoVivoRundown(dateKey);
  showToast(`"${songTitle}" adicionada ao Alinhamento de ${formatDateHuman(dateKey)}!`, 'success');
};

window.openAddRundownItemModal = function () {
  const form = document.getElementById('aoVivoRundownItemForm');
  if (form) form.reset();
  const editIdxInput = document.getElementById('rundownItemEditIndex');
  if (editIdxInput) editIdxInput.value = '-1';
  const modalTitle = document.getElementById('aoVivoRundownModalTitle');
  if (modalTitle) modalTitle.textContent = 'Adicionar Linha ao Alinhamento';

  const rundown = window.db.getDailyRundown(aoVivoSelectedDate);
  const items = Array.isArray(rundown?.items) ? rundown.items : [];
  let maxOrder = 0;
  items.forEach(it => {
    const num = parseInt(it.order, 10);
    if (!isNaN(num) && num > maxOrder) maxOrder = num;
  });
  const orderInput = document.getElementById('rundownItemOrder');
  if (orderInput) orderInput.value = maxOrder > 0 ? (maxOrder + 1) : (items.length + 1);

  onRundownTypeChange('music');
  openModal('aoVivoRundownItemModal');
};

window.openEditRundownItemModal = function (idx) {
  const rundown = window.db.getDailyRundown(aoVivoSelectedDate);
  const items = Array.isArray(rundown?.items) ? rundown.items : [];
  const item = items[idx];
  if (!item) return;

  const form = document.getElementById('aoVivoRundownItemForm');
  if (form) form.reset();

  const editIdxInput = document.getElementById('rundownItemEditIndex');
  if (editIdxInput) editIdxInput.value = String(idx);

  const modalTitle = document.getElementById('aoVivoRundownModalTitle');
  if (modalTitle) modalTitle.textContent = 'Editar Linha do Alinhamento';

  const typeRadios = document.querySelectorAll('input[name="rundownItemType"]');
  typeRadios.forEach(r => {
    r.checked = r.value === (item.type || 'talk');
  });

  const titleInput = document.getElementById('rundownItemTitle');
  if (titleInput) titleInput.value = item.title || '';

  const artistInput = document.getElementById('rundownItemArtist');
  if (artistInput) artistInput.value = item.artist || item.description || '';

  const durationInput = document.getElementById('rundownItemDuration');
  if (durationInput) durationInput.value = item.duration || '';

  const orderInput = document.getElementById('rundownItemOrder');
  if (orderInput) orderInput.value = item.order !== undefined ? item.order : (idx + 1);

  const liveCheckbox = document.getElementById('rundownItemHighlightLive');
  if (liveCheckbox) {
    liveCheckbox.checked = Boolean(item.highlightLive) || String(item.title).includes('(fazer live)') || String(item.artist).includes('(fazer live)');
  }

  onRundownTypeChange(item.type || 'talk');
  openModal('aoVivoRundownItemModal');
};

window.onRundownTypeChange = function (type) {
  const groupSubtitle = document.getElementById('groupRundownSubtitle');
  const groupDuration = document.getElementById('groupRundownDuration');
  const groupLive = document.getElementById('groupRundownLiveHighlight');
  const titleInput = document.getElementById('rundownItemTitle');

  if (type === 'interval') {
    if (groupSubtitle) groupSubtitle.style.display = 'none';
    if (groupDuration) groupDuration.style.display = 'none';
    if (groupLive) groupLive.style.display = 'none';
    if (titleInput && (!titleInput.value || titleInput.value === 'Intervalo')) {
      titleInput.value = '2º Intervalo';
    }
  } else {
    if (groupSubtitle) groupSubtitle.style.display = 'block';
    if (groupDuration) groupDuration.style.display = 'block';
    if (groupLive) groupLive.style.display = 'block';
  }
};

window.saveAoVivoRundownItemForm = function (e) {
  if (e) e.preventDefault();
  const editIdx = parseInt(document.getElementById('rundownItemEditIndex')?.value, 10);
  const typeRadio = document.querySelector('input[name="rundownItemType"]:checked');
  const type = typeRadio ? typeRadio.value : 'talk';
  const title = (document.getElementById('rundownItemTitle')?.value || '').trim();
  const artist = (document.getElementById('rundownItemArtist')?.value || '').trim();
  const duration = (document.getElementById('rundownItemDuration')?.value || '').trim();
  const orderVal = document.getElementById('rundownItemOrder')?.value;
  const highlightLive = Boolean(document.getElementById('rundownItemHighlightLive')?.checked);

  if (!title) {
    alert('Por favor introduz o título da linha.');
    return;
  }

  const dateKey = aoVivoSelectedDate;
  const rundown = window.db.getDailyRundown(dateKey);
  const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];

  const parsedOrder = (orderVal !== '' && !isNaN(parseInt(orderVal, 10)))
    ? parseInt(orderVal, 10)
    : (editIdx >= 0 ? items[editIdx].order : (items.length + 1));

  const entry = {
    id: editIdx >= 0 && items[editIdx] ? items[editIdx].id : `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    order: parsedOrder,
    type: type,
    title: title,
    artist: type === 'interval' ? '' : artist,
    description: '',
    duration: type === 'interval' ? '' : duration,
    highlightLive: highlightLive,
    status: editIdx >= 0 && items[editIdx] ? items[editIdx].status : 'pending',
    isExplicit: editIdx >= 0 && items[editIdx] ? Boolean(items[editIdx].isExplicit) : false
  };

  if (editIdx >= 0 && editIdx < items.length) {
    items[editIdx] = { ...items[editIdx], ...entry };
  } else {
    items.push(entry);
  }

  window.db.saveDailyRundown(dateKey, items);
  renderAoVivoRundown(dateKey);
  closeModal('aoVivoRundownItemModal');
  showToast('Linha do alinhamento guardada com sucesso!', 'success');
};

window.addRundownIntervalBlock = function () {
  const name = prompt('Nome do Intervalo:', '2º Intervalo');
  if (name === null) return;
  const cleanName = name.trim() || '2º Intervalo';

  const dateKey = aoVivoSelectedDate;
  const rundown = window.db.getDailyRundown(dateKey);
  const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];

  items.push({
    id: `item-${Date.now()}-interval`,
    order: items.length + 1,
    type: 'interval',
    title: cleanName,
    artist: '',
    duration: '',
    status: 'pending'
  });

  window.db.saveDailyRundown(dateKey, items);
  renderAoVivoRundown(dateKey);
  showToast(`Bloco "${cleanName}" adicionado ao alinhamento!`, 'info');
};

window.moveRundownItem = function (idx, direction) {
  const dateKey = aoVivoSelectedDate;
  const rundown = window.db.getDailyRundown(dateKey);
  const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];
  const targetIdx = idx + direction;

  if (targetIdx < 0 || targetIdx >= items.length) return;

  const temp = items[idx];
  items[idx] = items[targetIdx];
  items[targetIdx] = temp;

  window.db.saveDailyRundown(dateKey, items);
  renderAoVivoRundown(dateKey);
};

window.toggleRundownItemStatus = function (idx) {
  const dateKey = aoVivoSelectedDate;
  const rundown = window.db.getDailyRundown(dateKey);
  const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];
  const item = items[idx];
  if (!item) return;

  if (item.status === 'on_air') {
    item.status = 'played';
  } else if (item.status === 'played') {
    item.status = 'pending';
  } else {
    items.forEach(it => {
      if (it.status === 'on_air') it.status = 'played';
    });
    item.status = 'on_air';
  }

  window.db.saveDailyRundown(dateKey, items);
  renderAoVivoRundown(dateKey);
};

window.deleteRundownItem = function (idx) {
  try {
    if (window.RundownStudio && typeof window.RundownStudio.deleteItem === 'function') {
      const studioDate = typeof window.RundownStudio.getDate === 'function' ? window.RundownStudio.getDate() : aoVivoSelectedDate;
      if (studioDate) aoVivoSelectedDate = studioDate;
      if (window.RundownStudio.deleteItem(idx)) return;
    }
    const dateKey = (window.RundownStudio && typeof window.RundownStudio.getDate === 'function' ? window.RundownStudio.getDate() : null) || aoVivoSelectedDate;
    const rundown = window.db.getDailyRundown(dateKey);
    const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];
    const i = Number(idx);
    if (isNaN(i) || i < 0 || i >= items.length) return;

    items.splice(i, 1);
    if (items.length === 0) {
      try { localStorage.setItem(`wave_rundown_cleared_${dateKey}`, 'true'); } catch (_) {}
    }
    window.db.saveDailyRundown(dateKey, items);
    try { if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(dateKey); } catch (_) {}
    try { if (window.RundownStudio && typeof window.RundownStudio.render === 'function') window.RundownStudio.render(); } catch (_) {}
    showToast('Linha eliminada.', 'info');
  } catch (err) {
    console.error('Erro ao eliminar linha do guião:', err);
    showToast('Não foi possível remover esta linha. Tenta novamente.', 'error');
  }
};

window.clearAoVivoRundown = function () {
  if (!confirm(`Tens a certeza de que queres limpar todo o alinhamento de ${formatDateHuman(aoVivoSelectedDate)}?`)) return;
  try {
    localStorage.setItem(`wave_rundown_cleared_${aoVivoSelectedDate}`, 'true');
  } catch (_) {}
  window.db.saveDailyRundown(aoVivoSelectedDate, []);
  renderAoVivoRundown(aoVivoSelectedDate);
  if (window.RundownStudio && typeof window.RundownStudio.render === 'function') window.RundownStudio.render();
  showToast('Alinhamento limpo.', 'info');
};

window.printAoVivoRundown = function () {
  window.print();
};

window.loadDefaultTemplateRundown = function () {
  if (!confirm(`Carregar a estrutura base da emissão (apenas jingles, abertura e intervalo, sem músicas pré-definidas) em ${formatDateHuman(aoVivoSelectedDate)}?`)) return;

  const templateItems = [
    { order: 1, type: 'jingle', title: 'Jingle Rádio Wave', artist: '', duration: '1:43', highlightLive: false, status: 'pending' },
    { order: 2, type: 'talk', title: 'Abertura da Emissão', artist: 'Boas-vindas e destaques do dia', duration: '1:00', highlightLive: true, status: 'pending' },
    { order: 3, type: 'rubrica', title: 'Dica do dia', artist: 'Curiosidade ou efeméride escolar', duration: '0:25', highlightLive: false, status: 'pending' },
    { order: '', type: 'interval', title: '2º Intervalo', artist: '', duration: '', highlightLive: false, status: 'pending' },
    { order: 4, type: 'jingle', title: 'Fim da Emissão - Jingle', artist: '', duration: '0:30', highlightLive: false, status: 'pending' }
  ];

  window.db.saveDailyRundown(aoVivoSelectedDate, templateItems);
  renderAoVivoRundown(aoVivoSelectedDate);
  if (window.RundownStudio && typeof window.RundownStudio.render === 'function') window.RundownStudio.render();
  showToast('Estrutura base carregada (sem músicas)! Agora podes adicionar as tuas músicas.', 'success');
};

// ==========================================================================
// EDITORIAL SCRIPT MANAGEMENT
// ==========================================================================
let editorialSelectedDate = localDateKey(new Date());
let editorialSaveDebounceTimer = null;

window.openDailyScriptFromCalendar = function (dateKey) {
  if (!dateKey) return;
  editorialSelectedDate = dateKey;
  switchAdminSection('sec-guioes');
  window.renderEditorialDailyScript();
};

window.renderEditorialDailyScript = function () {
  const datePicker = document.getElementById('editorialDatePicker');
  if (datePicker) {
    datePicker.value = editorialSelectedDate;
  }
  loadEditorialDailyScript();
};

function setEditorialStatusState(state = 'saved') {
  const statusEl = document.getElementById('editorialSaveStatus');
  const pillEl = document.getElementById('editorialStatusPill');

  if (statusEl) {
    if (state === 'saving') {
      statusEl.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> A guardar...';
      statusEl.style.color = '#fcd34d';
    } else {
      statusEl.innerHTML = '<i class="ri-check-line"></i> Guardado';
      statusEl.style.color = '#86efac';
    }
  }

  if (pillEl) {
    pillEl.textContent = state === 'saving' ? 'A guardar' : 'Rascunho';
  }
}

function loadEditorialDailyScript() {
  const titleInput = document.getElementById('editorialScriptTitle');
  const textarea = document.getElementById('editorialScriptContent');
  const statusEl = document.getElementById('editorialSaveStatus');
  if (!textarea) return;

  renderAgendaTopicsBar(editorialSelectedDate, false);

  const script = window.db.getDailyScript(editorialSelectedDate);
  if (titleInput) {
    titleInput.value = script.title || `Emissão • ${formatDateHuman(editorialSelectedDate)}`;
  }

  let content = script.content;
  if (content === undefined || content === null || content.trim() === '') {
    content = generateDefaultScriptTemplate(editorialSelectedDate);
  }

  textarea.value = content;

  if (statusEl) {
    setEditorialStatusState('saved');
  }
}

window.changeEditorialDate = function (deltaDays) {
  const parts = editorialSelectedDate.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + deltaDays);
  editorialSelectedDate = localDateKey(d);

  const datePicker = document.getElementById('editorialDatePicker');
  if (datePicker) datePicker.value = editorialSelectedDate;
  loadEditorialDailyScript();
};

window.setEditorialDateToday = function () {
  editorialSelectedDate = localDateKey(new Date());
  const datePicker = document.getElementById('editorialDatePicker');
  if (datePicker) datePicker.value = editorialSelectedDate;
  loadEditorialDailyScript();
};

window.onEditorialDatePickerChange = function (newDate) {
  if (!newDate) return;
  editorialSelectedDate = newDate;
  loadEditorialDailyScript();
};

window.autoSaveEditorialScript = function () {
  const titleInput = document.getElementById('editorialScriptTitle');
  const textarea = document.getElementById('editorialScriptContent');
  const statusEl = document.getElementById('editorialSaveStatus');

  if (statusEl) {
    setEditorialStatusState('saving');
  }

  if (editorialSaveDebounceTimer) clearTimeout(editorialSaveDebounceTimer);

  editorialSaveDebounceTimer = setTimeout(() => {
    const title = titleInput ? titleInput.value.trim() : '';
    const content = textarea ? textarea.value : '';

    window.db.saveDailyScript({
      id: `script-${editorialSelectedDate}`,
      date: editorialSelectedDate,
      title: title || `Emissão • ${formatDateHuman(editorialSelectedDate)}`,
      content: content
    });

    if (statusEl) {
      setEditorialStatusState('saved');
    }
  }, 400);
};

window.resetEditorialToTemplate = function () {
  if (!confirm('Queres repor o guião deste dia para o template padrão com base nos eventos agendados?')) return;
  const titleInput = document.getElementById('editorialScriptTitle');
  const textarea = document.getElementById('editorialScriptContent');
  if (titleInput) titleInput.value = `Emissão • ${formatDateHuman(editorialSelectedDate)}`;
  if (textarea) textarea.value = generateDefaultScriptTemplate(editorialSelectedDate);
  window.autoSaveEditorialScript();
  showToast('Template padrão reposto para este dia.', 'info');
};

window.saveEditorialScriptExplicit = function () {
  if (editorialSaveDebounceTimer) clearTimeout(editorialSaveDebounceTimer);
  const titleInput = document.getElementById('editorialScriptTitle');
  const textarea = document.getElementById('editorialScriptContent');
  const title = titleInput ? titleInput.value.trim() : '';
  const content = textarea ? textarea.value : '';

  window.db.saveDailyScript({
    id: `script-${editorialSelectedDate}`,
    date: editorialSelectedDate,
    title: title || `Emissão • ${formatDateHuman(editorialSelectedDate)}`,
    content: content
  });

  setEditorialStatusState('saved');
  showToast('Guião guardado com sucesso!', 'success');
};

window.formatEditorialText = function (action) {
  const textarea = document.getElementById('editorialScriptContent');
  if (!textarea) return;

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  const selectedText = text.substring(start, end);
  const before = text.substring(0, start);
  const after = text.substring(end);

  let replacement = '';
  let newCursorPos = start;

  switch (action) {
    case 'bold':
      replacement = selectedText ? `**${selectedText}**` : '**Texto em Negrito**';
      newCursorPos = selectedText ? start + replacement.length : start + 2;
      break;
    case 'italic':
      replacement = selectedText ? `*${selectedText}*` : '*Texto em Itálico*';
      newCursorPos = selectedText ? start + replacement.length : start + 1;
      break;
    case 'heading': {
      const needsNewline = before.length > 0 && !before.endsWith('\n');
      replacement = (needsNewline ? '\n\n' : '') + '## ' + (selectedText || 'Título da Secção');
      newCursorPos = start + replacement.length;
      break;
    }
    case 'bullet': {
      const needsNewline = before.length > 0 && !before.endsWith('\n');
      replacement = (needsNewline ? '\n' : '') + '• ' + (selectedText || '');
      newCursorPos = start + replacement.length;
      break;
    }
    case 'number': {
      const needsNewline = before.length > 0 && !before.endsWith('\n');
      replacement = (needsNewline ? '\n' : '') + '1. ' + (selectedText || '');
      newCursorPos = start + replacement.length;
      break;
    }
    case 'quote': {
      const needsNewline = before.length > 0 && !before.endsWith('\n');
      replacement = (needsNewline ? '\n' : '') + '> ' + (selectedText || 'Nota / Lembrete importante para o locutor');
      newCursorPos = start + replacement.length;
      break;
    }
    case 'tag-cama':
      replacement = '[CAMA SONORA SUAVE] ';
      newCursorPos = start + replacement.length;
      break;
    case 'tag-jingle':
      replacement = '[JINGLE DE ABERTURA] ';
      newCursorPos = start + replacement.length;
      break;
    case 'tag-pausa':
      replacement = '[PAUSA 2s] ';
      newCursorPos = start + replacement.length;
      break;
    default:
      return;
  }

  textarea.value = before + replacement + after;
  textarea.selectionStart = textarea.selectionEnd = newCursorPos;
  textarea.focus();
  autoSaveEditorialScript();
};


function renderAoVivoSongs(filterStatus = 'pending') {
  currentAoVivoSongFilter = filterStatus;
  const listEl = document.getElementById('aoVivoSongsList');
  const countEl = document.getElementById('aoVivoSongsCount');
  if (!listEl) return;

  const suggestions = window.db.getSuggestions() || [];
  const groupedList = buildGroupedSongsList(suggestions);

  const rankedList = groupedList.filter(song => {
    if (filterStatus === 'clean') {
      return song.status === 'pending' && !song.isExplicit;
    }
    if (filterStatus !== 'all' && song.status !== filterStatus) {
      return false;
    }
    return true;
  }).sort((a, b) => b.count - a.count);

  const finalCount = filterStatus === 'pending'
    ? suggestions.filter(s => s && s.status === 'pending').length
    : rankedList.length;
  if (countEl) countEl.textContent = finalCount;
  const tabCountEl = document.getElementById('aoVivoSongsCountTab');
  if (tabCountEl) tabCountEl.textContent = finalCount;

  if (rankedList.length === 0) {
    const emptyMsg = filterStatus === 'clean'
      ? 'Nenhuma música pendente sem conteúdo explícito.'
      : `Nenhuma música com estado "${filterStatus}"`;
    listEl.innerHTML = `<div class="aovivo-empty"><i class="ri-music-2-line"></i> ${emptyMsg}</div>`;
    return;
  }

  listEl.innerHTML = rankedList.map((song, idx) => {
    const isPlayed = song.status === 'played';
    const isExplicit = song.isExplicit;
    const firstReq = (song.requests && song.requests[0]) || null;
    const reqWho = firstReq ? firstReq.who : (song.studentIdentities && song.studentIdentities[0] ? song.studentIdentities[0] : (song.dtClasses.length ? `DT ${song.dtClasses[0]}` : 'Aluno'));
    const reqWhen = firstReq && firstReq.when ? firstReq.when : '';
    const dateInfo = formatSongRequestDate(song.latestTimestamp, song.firstTimestamp, song.count);
    const reqTag = ` · <span style="color:#7dd3fc;" title="Pedido por ${escapeHtml(reqWho)}${reqWhen ? ' em ' + escapeHtml(reqWhen) : ''}"><i class="ri-user-smile-line"></i> ${escapeHtml(reqWho)}</span>`;
    const dateTag = dateInfo ? ` · <span style="color:#cbd5e1;" title="${escapeHtml(dateInfo.tooltip)}"><i class="ri-time-line"></i> ${escapeHtml(dateInfo.shortDate)}</span>` : '';
    return `
      <div class="musica-live-card ${isPlayed ? 'is-played' : ''} ${isExplicit ? 'is-explicit-danger' : ''}" draggable="true" data-drag-type="song" data-pick-song="${escapeHtml(song.songTitle)}" data-pick-artist="${escapeHtml(song.artist)}" data-pick-exp="${isExplicit ? '1' : '0'}" data-pick-preview="${escapeHtml(song.previewUrl || '')}" data-pick-art="${escapeHtml(song.artwork || '')}" data-wp-row="${escapeHtml(song.key)}" title="Arrasta para a posição desejada na tabela ou clica em + Guião">
        <span class="rs-card-grip no-print" aria-hidden="true"><i class="ri-draggable"></i></span>
        <div class="musica-live-rank">#${idx + 1}</div>
        <div class="musica-live-thumb">
          <button type="button" class="wp-thumb-btn ${song.previewUrl ? '' : 'is-nopreview'}" data-wp-key="${escapeHtml(song.key)}" ${song.previewUrl ? `onclick="WavePlayer.playKey(this.dataset.wpKey, 'aovivo')"` : 'tabindex="-1"'} title="${song.previewUrl ? 'Ouvir prévia (30s)' : 'Sem prévia disponível'}">
            <img src="${escapeHtml(song.artwork || 'assets/logo-radio.jpg')}" alt="${escapeHtml(song.songTitle)}" onerror="this.onerror=null;this.src='assets/logo-radio.jpg';" loading="lazy">
            <i class="ri-play-fill"></i>
          </button>
        </div>
        <div class="musica-live-info">
          <span class="musica-live-title" style="display: flex; align-items: center; gap: 0.25rem;">
            ${isExplicit ? '<span class="song-explicit-tag live-explicit-tag" title="ALERTA: Conteúdo Explícito [E] — Não emitir em contexto escolar!">E</span>' : ''}
            <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(song.songTitle)}</span>
          </span>
          <span class="musica-live-artist">${escapeHtml(song.artist)}${reqTag}${dateTag}</span>
        </div>
        <div class="musica-live-actions">
          <span class="musica-live-votes"><i class="ri-fire-fill"></i> ${song.count}</span>
          <button type="button" class="musica-live-btn-add-rundown" onclick="addSongToAoVivoRundown('${escapeHtml(song.songTitle).replace(/'/g, "\\'")}', '${escapeHtml(song.artist).replace(/'/g, "\\'")}', ${isExplicit})" title="Adicionar este pedido diretamente ao Alinhamento oficial da emissão">
            <i class="ri-play-list-add-line"></i> + Guião
          </button>
          <button class="musica-live-btn-play" onclick="toggleAoVivoSongStatus(['${song.ids.join("','")}'], '${isPlayed ? 'pending' : 'played'}')" title="${isPlayed ? 'Reabrir pedido' : 'Marcar como tocada no outro PC'}">
            <i class="${isPlayed ? 'ri-checkbox-circle-fill' : 'ri-play-circle-line'}"></i> ${isPlayed ? 'Tocada' : 'Tocar'}
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (window.WavePlayer) {
    window.WavePlayer.setQueue('aovivo', rankedList.map(s => ({
      key: s.key, url: s.previewUrl, title: s.songTitle, artist: s.artist, artwork: s.artwork, explicit: s.isExplicit
    })));
  }
}

window.filterAoVivoSongs = function (status) {
  document.querySelectorAll('#aoVivoSongsPanel .musicas-filter-chip').forEach(btn => {
    btn.classList.toggle('active', btn.id === `filterAoVivo${status.charAt(0).toUpperCase() + status.slice(1)}`);
  });
  renderAoVivoSongs(status);
};

window.toggleAoVivoSongStatus = function (ids, newStatus) {
  ids.forEach(id => window.db.updateSuggestionStatus(id, newStatus));
  updateKPIs();
  renderAoVivoSongs(currentAoVivoSongFilter);
  renderSongRankingTable();
};
/* Contas Firebase reais: criação, alteração e eliminação através de endpoints HTTP CORS-safe. */
/* ==========================================================================
   SOUNDBOARD DE ESTÚDIO & MOTOR DE ÁUDIO WEB (FX & BGM CAMA SONORA)
   ========================================================================== */
let audioCtx = null;
let bgmOscillators = [];
let bgmGainNode = null;
let bgmFilterNode = null;
let isBgmPlaying = false;
let bgmVolume = 0.35;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

window.playSoundFX = function (type) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (type === 'jingle') {
    // Fanfarra arpejada em 4 notas (Dó Maior: C5, E5, G5, C6) com reverb
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);

      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.4, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + (i === 3 ? 0.9 : 0.4));

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + (i === 3 ? 0.95 : 0.45));
    });
  } else if (type === 'applause') {
    // Ruído filtrado dinâmico simulando aplausos e euforia
    const bufferSize = Math.floor(ctx.sampleRate * 2.5);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 1.8));
    }
    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.Q.setValueAtTime(1.5, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.5, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

    whiteNoise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    whiteNoise.start(now);
  } else if (type === 'alert') {
    // Alerta sonoro de jornalismo / breaking news
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);

    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174, now + 0.18);
    osc.frequency.setValueAtTime(880, now + 0.36);
    osc.frequency.setValueAtTime(1318, now + 0.54);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.92);
  } else if (type === 'drumroll') {
    // Rufar acelerado de tarola seguido de prato de ataque
    const count = 18;
    for (let i = 0; i < count; i++) {
      const hitTime = now + (i * 0.045);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180 + Math.random() * 40, hitTime);
      gain.gain.setValueAtTime(0.01 + (i / count) * 0.25, hitTime);
      gain.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(hitTime);
      osc.stop(hitTime + 0.045);
    }
    const crashTime = now + (count * 0.045);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, crashTime);
    gain.gain.setValueAtTime(0.45, crashTime);
    gain.gain.exponentialRampToValueAtTime(0.001, crashTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(crashTime);
    osc.stop(crashTime + 0.85);
  } else if (type === 'pips') {
    // Sinal horário padrão da rádio: 5 bips curtos + 1 bip longo
    for (let i = 0; i < 5; i++) {
      const pipTime = now + i * 0.5;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, pipTime);
      gain.gain.setValueAtTime(0.3, pipTime);
      gain.gain.setValueAtTime(0.001, pipTime + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(pipTime);
      osc.stop(pipTime + 0.11);
    }
    const finalTime = now + 2.5;
    const finalOsc = ctx.createOscillator();
    const finalGain = ctx.createGain();
    finalOsc.type = 'sine';
    finalOsc.frequency.setValueAtTime(880, finalTime);
    finalGain.gain.setValueAtTime(0.4, finalTime);
    finalGain.gain.exponentialRampToValueAtTime(0.001, finalTime + 0.6);
    finalOsc.connect(finalGain);
    finalGain.connect(ctx.destination);
    finalOsc.start(finalTime);
    finalOsc.stop(finalTime + 0.62);
  } else if (type === 'sweeper') {
    // Efeito whoosh de transição de bloco
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, now);
    filter.frequency.exponentialRampToValueAtTime(3500, now + 0.4);
    filter.frequency.exponentialRampToValueAtTime(100, now + 0.8);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.87);
  }
};

window.toggleSoundboardBGM = function () {
  const btn = document.getElementById('soundboardBgmBtn');
  const icon = document.getElementById('soundboardBgmIcon');
  const label = document.getElementById('soundboardBgmLabel');

  if (isBgmPlaying) {
    stopSoundboardBGM();
    if (btn) btn.classList.remove('active');
    if (icon) icon.className = 'ri-music-fill';
    if (label) label.textContent = 'Cama Sonora (BGM)';
  } else {
    startSoundboardBGM();
    if (btn) btn.classList.add('active');
    if (icon) icon.className = 'ri-stop-circle-fill';
    if (label) label.textContent = 'A Tocar Cama Sonora';
  }
};

function startSoundboardBGM() {
  const ctx = getAudioContext();
  if (!ctx) return;

  stopSoundboardBGM();
  isBgmPlaying = true;

  bgmGainNode = ctx.createGain();
  bgmGainNode.gain.setValueAtTime(bgmVolume, ctx.currentTime);

  bgmFilterNode = ctx.createBiquadFilter();
  bgmFilterNode.type = 'lowpass';
  bgmFilterNode.frequency.setValueAtTime(950, ctx.currentTime);

  bgmFilterNode.connect(bgmGainNode);
  bgmGainNode.connect(ctx.destination);

  // Acorde Pad quente e suave (Cmaj9 arpeggio chord bed)
  const chordFreqs = [130.81, 196.00, 246.94, 293.66, 329.63];
  bgmOscillators = chordFreqs.map((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.connect(bgmFilterNode);
    osc.start();
    return osc;
  });
}

function stopSoundboardBGM() {
  if (bgmOscillators.length) {
    bgmOscillators.forEach(osc => {
      try { osc.stop(); osc.disconnect(); } catch (e) { }
    });
    bgmOscillators = [];
  }
  if (bgmGainNode) {
    try { bgmGainNode.disconnect(); } catch (e) { }
    bgmGainNode = null;
  }
  isBgmPlaying = false;
}

/* ==========================================================================
   TELEPROMPTER DE ESTÚDIO AO VIVO (LEITOR DE EMISSÃO)
   ========================================================================== */
let currentPrompterNoticeId = null;
let prompterFontSize = 1.75; // rem
let prompterTimerInterval = null;
let prompterTimerSeconds = 0;
let isPrompterTimerRunning = false;

window.openPrompterModal = function (noticeIdOrData) { return window.openAoVivoPrompter(noticeIdOrData); };
window.openAoVivoPrompter = function (noticeIdOrData) {
  let notice = null;
  if (typeof noticeIdOrData === 'string') {
    notice = window.db.getInternalAnnouncements().find(a => a.id === noticeIdOrData);
    if (!notice) {
      notice = window.db.getCalendarEvents().find(e => e.id === noticeIdOrData);
    }
  } else if (noticeIdOrData && typeof noticeIdOrData === 'object') {
    notice = noticeIdOrData;
  }

  if (!notice) {
    notice = {
      id: 'demo',
      title: 'Aviso de Emissão Escolar',
      content: 'Atenção comunidade escolar! [CAMA SONORA]\n\nEstão abertas as inscrições para as atividades da Rádio Escolar da EBS Cidadela. [PAUSA 2s]\n\nSe gostas de música, jornalismo, podcasting ou técnica de som, junta-te à nossa equipa! Visita a sala da rádio no intervalo grande para mais informações. [EFEITO JINGLE]\n\nFica ligado à melhor música na tua rádio escolar!',
      speaker: 'Locutor Principal',
      cue: 'Cama Sonora Suave'
    };
  }

  currentPrompterNoticeId = notice.id || null;

  const titleEl = document.getElementById('prompterTitle');
  const bodyEl = document.getElementById('prompterBody');
  const speakerEl = document.getElementById('prompterSpeaker');
  const cueTagEl = document.getElementById('prompterCueTag');
  const estDurEl = document.getElementById('prompterEstDuration');
  const wordCountEl = document.getElementById('prompterWordCount');

  if (titleEl) titleEl.textContent = notice.title || 'Aviso para Ler';
  if (speakerEl) speakerEl.innerHTML = `<i class="ri-user-voice-line"></i> Locutor: ${escapeHtml(notice.speaker || notice.userName || 'Todos')}`;
  if (cueTagEl) cueTagEl.innerHTML = `<i class="ri-sound-module-line"></i> Cama Sonora: ${escapeHtml(notice.cue || 'Recomendada')}`;

  const rawText = notice.content || notice.body || notice.excerpt || notice.notes || notice.title || '';

  const formattedHtml = formatPrompterText(rawText);
  if (bodyEl) {
    bodyEl.innerHTML = formattedHtml;
    bodyEl.style.fontSize = `${prompterFontSize}rem`;
  }

  const words = rawText.trim().split(/\s+/).filter(Boolean).length;
  const estSeconds = Math.round((words / 130) * 60);
  const estMins = Math.floor(estSeconds / 60);
  const estSecsRemainder = estSeconds % 60;

  if (wordCountEl) wordCountEl.textContent = `${words} palavras`;
  if (estDurEl) estDurEl.textContent = `Est: ~${estMins > 0 ? `${estMins}m ` : ''}${estSecsRemainder}s`;

  stopPrompterAutoScroll();
  resetPrompterTimer();
  const bodyScroll = document.getElementById('prompterBody');
  if (bodyScroll) bodyScroll.scrollTop = 0;
  prompterQueue = getAllOnAirNotices();
  prompterQueueIdx = prompterQueue.findIndex(n => n.id === String(currentPrompterNoticeId));
  if (prompterQueueIdx < 0) prompterQueueIdx = 0;
  syncPrompterQueueUI();

  const modal = document.getElementById('aoVivoPrompterModal');
  if (modal) modal.classList.add('active');
};

function formatPrompterText(text) {
  let formatted = escapeHtml(text);

  formatted = formatted.replace(/\[CAMA SONORA\]/gi, '<span class="prompter-cue-badge prompter-cue-bgm"><i class="ri-music-fill"></i> CAMA SONORA</span>');
  formatted = formatted.replace(/\[EFEITO[^\]]*\]|\[JINGLE[^\]]*\]/gi, match => `<span class="prompter-cue-badge prompter-cue-fx"><i class="ri-sound-module-line"></i> ${match.replace(/[\[\]]/g, '')}</span>`);
  formatted = formatted.replace(/\[PAUSA[^\]]*\]/gi, match => `<span class="prompter-cue-badge prompter-cue-pause"><i class="ri-pause-circle-line"></i> ${match.replace(/[\[\]]/g, '')}</span>`);
  formatted = formatted.replace(/\[ALERTA[^\]]*\]/gi, match => `<span class="prompter-cue-badge prompter-cue-alert"><i class="ri-alarm-warning-fill"></i> ${match.replace(/[\[\]]/g, '')}</span>`);

  const paragraphs = formatted.split(/\n\s*\n/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
  return paragraphs || `<p>${formatted}</p>`;
}

/* ==========================================================================
   AVISOS AO VIVO (PAINEL ROBUSTO + TELEPROMPTER COM AUTO-SCROLL & ATALHOS)
   ========================================================================== */
let aoVivoRightTab = 'songs';
let aoVivoNoticeFilter = 'unread';
let aoVivoNoticeSearch = '';
let prompterQueue = [];
let prompterQueueIdx = 0;
let prompterAutoScrollRaf = 0;
let prompterAutoScrollOn = false;
let prompterLastFrameTs = 0;

try {
  const savedFs = parseFloat(localStorage.getItem('wave_prompter_fontsize'));
  if (!isNaN(savedFs) && savedFs >= 1.1 && savedFs <= 3.2) prompterFontSize = savedFs;
} catch (_) {}

function getReadNoticesStorageKey(dateKey = aoVivoSelectedDate) {
  return `wave_notices_read_${dateKey || localDateKey(new Date())}`;
}

function getReadNoticesSet(dateKey = aoVivoSelectedDate) {
  try {
    const arr = JSON.parse(localStorage.getItem(getReadNoticesStorageKey(dateKey)) || '[]');
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch (_) {
    return new Set();
  }
}

function saveReadNoticesSet(set, dateKey = aoVivoSelectedDate) {
  try {
    localStorage.setItem(getReadNoticesStorageKey(dateKey), JSON.stringify(Array.from(set)));
  } catch (_) {}
}

function setNoticeReadState(id, isRead, dateKey = aoVivoSelectedDate) {
  if (!id) return;
  const set = getReadNoticesSet(dateKey);
  if (isRead) set.add(String(id)); else set.delete(String(id));
  saveReadNoticesSet(set, dateKey);
}

function getAllOnAirNotices() {
  if (!window.db) return [];
  const raw = typeof window.db.getInternalAnnouncements === 'function'
    ? window.db.getInternalAnnouncements()
    : (typeof window.db.getAnnouncements === 'function' ? window.db.getAnnouncements().filter(a => a && a.onAir) : []);
  const readSet = getReadNoticesSet(aoVivoSelectedDate);
  const todayKey = aoVivoSelectedDate || localDateKey(new Date());

  return (raw || []).filter(Boolean).map(n => {
    const id = String(n.id || '');
    const bDate = String(n.broadcastDate || n.date || '').slice(0, 10);
    const isToday = Boolean(bDate && bDate === todayKey);
    const isRead = readSet.has(id);
    const text = String(n.content || n.body || n.excerpt || n.notes || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const estSec = Math.max(5, Math.round((words / 130) * 60));
    return { ...n, id, bDate, isToday, isRead, text, words, estSec };
  }).sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
    if (a.isToday !== b.isToday) return a.isToday ? -1 : 1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

window.switchAoVivoRightTab = function (tab) {
  aoVivoRightTab = tab === 'notices' ? 'notices' : 'songs';
  const songsPanel = document.getElementById('aoVivoSongsPanel');
  const noticesPanel = document.getElementById('aoVivoNoticesPanel');
  const tabSongs = document.getElementById('tabAoVivoRightSongs');
  const tabNotices = document.getElementById('tabAoVivoRightNotices');
  const isNotices = aoVivoRightTab === 'notices';
  if (songsPanel) songsPanel.style.display = isNotices ? 'none' : 'flex';
  if (noticesPanel) noticesPanel.style.display = isNotices ? 'flex' : 'none';
  if (tabSongs) { tabSongs.classList.toggle('active', !isNotices); tabSongs.setAttribute('aria-selected', String(!isNotices)); }
  if (tabNotices) { tabNotices.classList.toggle('active', isNotices); tabNotices.setAttribute('aria-selected', String(isNotices)); }
  if (isNotices) renderAoVivoOnAirList();
};

window.openAoVivoNoticesQuick = function () {
  if (aoVivoRightTab === 'notices') {
    openNextUnreadPrompter();
  } else {
    switchAoVivoRightTab('notices');
  }
};

window.setAoVivoNoticeFilter = function (filter) {
  aoVivoNoticeFilter = filter || 'unread';
  document.querySelectorAll('#aoVivoNoticeFilters [data-notice-filter]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.noticeFilter === aoVivoNoticeFilter);
  });
  renderAoVivoOnAirList();
};

window.onAoVivoNoticesSearch = function (val) {
  aoVivoNoticeSearch = String(val || '').trim().toLowerCase();
  renderAoVivoOnAirList();
};

window.toggleAoVivoNoticeRead = function (id) {
  const readSet = getReadNoticesSet(aoVivoSelectedDate);
  const next = !readSet.has(String(id));
  setNoticeReadState(id, next, aoVivoSelectedDate);
  renderAoVivoOnAirList();
  showToast(next ? 'Aviso marcado como lido.' : 'Aviso reaberto para leitura.', 'info');
};

window.addNoticeToAoVivoRundown = function (id) {
  const notice = getAllOnAirNotices().find(n => n.id === String(id));
  if (!notice) return;
  const dateKey = (window.RundownStudio && typeof window.RundownStudio.getDate === 'function' ? window.RundownStudio.getDate() : null) || aoVivoSelectedDate;
  const rundown = window.db.getDailyRundown(dateKey);
  const items = Array.isArray(rundown?.items) ? [...rundown.items] : [];
  const mins = Math.floor(notice.estSec / 60);
  const secs = notice.estSec % 60;
  items.push({
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    order: items.filter(i => i.type !== 'interval').length + 1,
    type: 'talk',
    title: `Aviso: ${notice.title}`,
    artist: notice.text.slice(0, 180),
    description: notice.text,
    duration: `${mins}:${String(secs).padStart(2, '0')}`,
    highlightLive: true,
    status: 'pending'
  });
  window.db.saveDailyRundown(dateKey, items);
  try { if (typeof renderAoVivoRundown === 'function') renderAoVivoRundown(dateKey); } catch (_) {}
  try { if (window.RundownStudio && typeof window.RundownStudio.render === 'function') window.RundownStudio.render(); } catch (_) {}
  showToast(`Aviso "${notice.title}" adicionado ao alinhamento!`, 'success');
};

window.openNextUnreadPrompter = function () {
  const all = getAllOnAirNotices();
  const unread = all.filter(n => !n.isRead);
  const target = unread[0] || all[0];
  if (!target) {
    showToast('Não há avisos preparados. Clica em "+ Novo Aviso" para criar um!', 'info');
    return;
  }
  openAoVivoPrompter(target.id);
};

window.renderAoVivoOnAirList = function () {
  const listEl = document.getElementById('aoVivoNoticesList');
  const all = getAllOnAirNotices();
  const unreadCount = all.filter(n => !n.isRead).length;

  const badge = document.getElementById('aoVivoNoticesUnreadBadge');
  if (badge) {
    badge.textContent = unreadCount;
    badge.classList.toggle('has-unread', unreadCount > 0);
  }
  const topLabel = document.getElementById('aoVivoNoticesTopLabel');
  if (topLabel) topLabel.textContent = unreadCount > 0 ? `Avisos (${unreadCount} por ler)` : `Avisos (${all.length})`;

  const readNextBtn = document.getElementById('btnAoVivoReadNext');
  if (readNextBtn) readNextBtn.disabled = all.length === 0;

  if (!listEl) return;

  let filtered = all;
  if (aoVivoNoticeFilter === 'unread') filtered = filtered.filter(n => !n.isRead);
  else if (aoVivoNoticeFilter === 'today') filtered = filtered.filter(n => n.isToday);
  else if (aoVivoNoticeFilter === 'read') filtered = filtered.filter(n => n.isRead);

  if (aoVivoNoticeSearch) {
    filtered = filtered.filter(n =>
      `${n.title || ''} ${n.text || ''} ${n.speaker || ''} ${n.cue || ''}`.toLowerCase().includes(aoVivoNoticeSearch)
    );
  }

  if (filtered.length === 0) {
    const emptyMsg = aoVivoNoticeFilter === 'unread' && all.length > 0
      ? 'Todos os avisos já foram lidos em antena! Excelente emissão.'
      : 'Sem avisos nesta vista. Cria um aviso rápido ou altera o filtro.';
    listEl.innerHTML = `<div class="aovivo-empty"><i class="ri-checkbox-circle-line" style="color:#34d399;"></i><span>${emptyMsg}</span></div>`;
    return;
  }

  listEl.innerHTML = filtered.map(n => {
    const safeId = escapeJs(n.id);
    const estLabel = n.estSec >= 60 ? `~${Math.floor(n.estSec / 60)}m ${n.estSec % 60}s` : `~${n.estSec}s`;
    const preview = n.text.length > 170 ? n.text.slice(0, 170) + '…' : n.text;
    return `
      <article class="av-notice-card ${n.isRead ? 'is-read' : ''} ${n.isToday ? 'is-today' : ''}" id="aoVivoNotice_${escapeHtml(n.id)}">
        <div class="av-notice-top">
          <div class="av-notice-badges">
            ${n.isToday ? '<span class="av-badge-today"><i class="ri-calendar-check-line"></i> HOJE</span>' : (n.bDate ? `<span class="av-badge-date">${escapeHtml(n.bDate)}</span>` : '')}
            ${n.isRead ? '<span class="av-badge-read"><i class="ri-check-double-line"></i> Lido</span>' : '<span class="av-badge-pending"><i class="ri-radio-button-line"></i> Por ler</span>'}
            <span class="av-badge-time"><i class="ri-time-line"></i> ${estLabel}</span>
          </div>
          <button type="button" class="av-notice-icon-btn" onclick="openQuickNoticeModal('${safeId}')" title="Editar aviso"><i class="ri-edit-line"></i></button>
        </div>
        <h4 class="av-notice-title">${escapeHtml(n.title || 'Aviso em Antena')}</h4>
        <div class="av-notice-meta">
          <span><i class="ri-user-voice-line"></i> ${escapeHtml(n.speaker || 'Locutor')}</span>
          ${n.cue ? `<span><i class="ri-sound-module-line"></i> ${escapeHtml(n.cue)}</span>` : ''}
        </div>
        ${preview ? `<p class="av-notice-preview">${escapeHtml(preview)}</p>` : ''}
        <div class="av-notice-actions">
          <button type="button" class="btn-submit-main btn-sm" style="flex:1;justify-content:center;" onclick="openAoVivoPrompter('${safeId}')">
            <i class="ri-mic-fill"></i> Ler no Teleprompter
          </button>
          <button type="button" class="btn-action btn-sm" onclick="toggleAoVivoNoticeRead('${safeId}')" title="${n.isRead ? 'Marcar como por ler' : 'Marcar como lido'}">
            <i class="${n.isRead ? 'ri-restart-line' : 'ri-check-double-line'}"></i>
          </button>
          <button type="button" class="btn-action btn-sm" onclick="addNoticeToAoVivoRundown('${safeId}')" title="Inserir no alinhamento do dia">
            <i class="ri-play-list-add-line"></i>
          </button>
        </div>
      </article>`;
  }).join('');
};

function syncPrompterQueueUI() {
  const posEl = document.getElementById('prompterQueuePos');
  const prevBtn = document.getElementById('prompterPrevBtn');
  const nextBtn = document.getElementById('prompterNextBtn');
  const total = prompterQueue.length || 1;
  const idx = Math.max(0, Math.min(total - 1, prompterQueueIdx));
  if (posEl) posEl.textContent = `${idx + 1} / ${total}`;
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx >= total - 1;
}

window.navigatePrompterNotice = function (delta) {
  if (!prompterQueue.length) return;
  const nextIdx = prompterQueueIdx + delta;
  if (nextIdx < 0 || nextIdx >= prompterQueue.length) return;
  stopPrompterAutoScroll();
  openAoVivoPrompter(prompterQueue[nextIdx]);
};

function prompterAutoScrollStep(ts) {
  if (!prompterAutoScrollOn) return;
  const body = document.getElementById('prompterBody');
  if (!body) { stopPrompterAutoScroll(); return; }
  if (!prompterLastFrameTs) prompterLastFrameTs = ts;
  const dt = Math.min(0.1, (ts - prompterLastFrameTs) / 1000);
  prompterLastFrameTs = ts;
  const pxPerSec = Number(document.getElementById('prompterScrollSpeed')?.value || 36);
  body.scrollTop += pxPerSec * dt;
  if (body.scrollTop + body.clientHeight >= body.scrollHeight - 2) {
    stopPrompterAutoScroll();
    return;
  }
  prompterAutoScrollRaf = requestAnimationFrame(prompterAutoScrollStep);
}

function stopPrompterAutoScroll() {
  prompterAutoScrollOn = false;
  prompterLastFrameTs = 0;
  if (prompterAutoScrollRaf) cancelAnimationFrame(prompterAutoScrollRaf);
  prompterAutoScrollRaf = 0;
  const btn = document.getElementById('prompterAutoScrollBtn');
  const icon = document.getElementById('prompterAutoScrollIcon');
  if (btn) btn.classList.remove('is-active');
  if (icon) icon.className = 'ri-play-circle-line';
}

window.togglePrompterAutoScroll = function () {
  if (prompterAutoScrollOn) {
    stopPrompterAutoScroll();
    pausePrompterTimer();
  } else {
    prompterAutoScrollOn = true;
    prompterLastFrameTs = 0;
    const btn = document.getElementById('prompterAutoScrollBtn');
    const icon = document.getElementById('prompterAutoScrollIcon');
    if (btn) btn.classList.add('is-active');
    if (icon) icon.className = 'ri-pause-circle-fill';
    startPrompterTimer();
    prompterAutoScrollRaf = requestAnimationFrame(prompterAutoScrollStep);
  }
};

(function bindPrompterEnhancementsOnce() {
  if (window.__prompterEnhanced) return;
  window.__prompterEnhanced = true;
  document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('aoVivoPrompterModal');
    if (!modal || !modal.classList.contains('active')) return;
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.code === 'Space') { e.preventDefault(); togglePrompterAutoScroll(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); navigatePrompterNotice(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); navigatePrompterNotice(1); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); adjustPrompterFontSize(2); }
    else if (e.key === '-') { e.preventDefault(); adjustPrompterFontSize(-2); }
    else if (e.key.toLowerCase() === 'l') { e.preventDefault(); markCurrentPrompterAsRead(true); }
    else if (e.key === 'Escape') { e.preventDefault(); closePrompterModal(); }
  });
  document.addEventListener('wheel', (e) => {
    if (prompterAutoScrollOn && e.target && e.target.closest && e.target.closest('#prompterBody')) {
      stopPrompterAutoScroll();
    }
  }, { passive: true });
})();

window.adjustPrompterFontSize = function (delta) {
  prompterFontSize = Math.max(1.1, Math.min(3.2, prompterFontSize + (delta * 0.15)));
  try { localStorage.setItem('wave_prompter_fontsize', String(prompterFontSize.toFixed(2))); } catch (_) {}
  const bodyEl = document.getElementById('prompterBody');
  if (bodyEl) bodyEl.style.fontSize = `${prompterFontSize}rem`;
};

window.togglePrompterTimer = function () {
  if (isPrompterTimerRunning) {
    pausePrompterTimer();
  } else {
    startPrompterTimer();
  }
};

function startPrompterTimer() {
  isPrompterTimerRunning = true;
  const icon = document.getElementById('prompterTimerIcon');
  if (icon) icon.className = 'ri-pause-fill';

  if (!prompterTimerInterval) {
    prompterTimerInterval = setInterval(() => {
      prompterTimerSeconds++;
      updatePrompterTimerDisplay();
    }, 1000);
  }
}

function pausePrompterTimer() {
  isPrompterTimerRunning = false;
  const icon = document.getElementById('prompterTimerIcon');
  if (icon) icon.className = 'ri-play-fill';
  if (prompterTimerInterval) {
    clearInterval(prompterTimerInterval);
    prompterTimerInterval = null;
  }
}

function resetPrompterTimer() {
  pausePrompterTimer();
  prompterTimerSeconds = 0;
  updatePrompterTimerDisplay();
}

function updatePrompterTimerDisplay() {
  const display = document.getElementById('prompterTimerDisplay');
  if (!display) return;
  const mins = String(Math.floor(prompterTimerSeconds / 60)).padStart(2, '0');
  const secs = String(prompterTimerSeconds % 60).padStart(2, '0');
  display.textContent = `${mins}:${secs}`;
}

window.closePrompterModal = function () {
  stopPrompterAutoScroll();
  pausePrompterTimer();
  const modal = document.getElementById('aoVivoPrompterModal');
  if (modal) modal.classList.remove('active');
};

window.markCurrentPrompterAsRead = function (advanceNext = false) {
  stopPrompterAutoScroll();
  if (currentPrompterNoticeId && currentPrompterNoticeId !== 'demo') {
    setNoticeReadState(currentPrompterNoticeId, true, aoVivoSelectedDate);
    renderAoVivoOnAirList();
  }
  if (advanceNext) {
    const nextUnread = getAllOnAirNotices().find(n => !n.isRead && n.id !== String(currentPrompterNoticeId));
    if (nextUnread) {
      showToast('Marcado como lido — a abrir o próximo aviso!', 'success');
      openAoVivoPrompter(nextUnread.id);
      return;
    }
    showToast('Todos os avisos foram lidos!', 'success');
  }
  closePrompterModal();
};

/* ==========================================================================
   PREPARAÇÃO RÁPIDA DE AVISO PARA LER
   ========================================================================== */
window.openQuickNoticeModal = function (id = '') {
  document.getElementById('quickNoticeForm').reset();
  document.getElementById('quickNoticeIdInput').value = id || '';
  document.getElementById('quickNoticeDate').value = localDateKey(new Date());

  if (id) {
    const notice = window.db.getInternalAnnouncements().find(a => a.id === id);
    if (notice) {
      document.getElementById('quickNoticeTitle').value = notice.title || '';
      document.getElementById('quickNoticeDate').value = notice.broadcastDate || localDateKey(new Date());
      document.getElementById('quickNoticeSpeaker').value = notice.speaker || '';
      document.getElementById('quickNoticeCue').value = notice.cue || 'Cama Sonora Suave';
      document.getElementById('quickNoticeBody').value = notice.content || notice.excerpt || '';
    }
  }
  updateQuickNoticeStats();
  openModal('quickNoticeModal');
};

window.insertNoticeTag = function (tag) {
  const textarea = document.getElementById('quickNoticeBody');
  if (!textarea) return;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  textarea.value = text.substring(0, start) + ' ' + tag + ' ' + text.substring(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + tag.length + 2;
  updateQuickNoticeStats();
};

window.updateQuickNoticeStats = function () {
  const textarea = document.getElementById('quickNoticeBody');
  const statsEl = document.getElementById('quickNoticeStats');
  if (!textarea || !statsEl) return;
  const words = textarea.value.trim().split(/\s+/).filter(Boolean).length;
  const estSeconds = Math.round((words / 130) * 60);
  statsEl.textContent = `${words} palavras • ~${estSeconds}s de leitura estimada`;
};

window.saveQuickNoticeForm = function (event) {
  event.preventDefault();
  const id = document.getElementById('quickNoticeIdInput').value;
  const title = document.getElementById('quickNoticeTitle').value.trim();
  const broadcastDate = document.getElementById('quickNoticeDate').value;
  const speaker = document.getElementById('quickNoticeSpeaker').value.trim();
  const cue = document.getElementById('quickNoticeCue').value;
  const content = document.getElementById('quickNoticeBody').value.trim();

  if (!title || !content) {
    showToast('Por favor, indica o título e o texto do aviso.', 'warning');
    return;
  }

  const announcement = {
    id: id || undefined,
    title,
    broadcastDate,
    date: broadcastDate,
    category: 'Aviso em Antena',
    speaker,
    cue,
    content,
    excerpt: content.substring(0, 120) + (content.length > 120 ? '...' : ''),
    onAir: true,
    published: true
  };

  window.db.saveAnnouncement(announcement);
  closeModal('quickNoticeModal');
  renderAdminOverview();
  if (typeof renderAoVivoOnAirList === 'function') renderAoVivoOnAirList();
  renderAoVivo();
  showToast(id ? 'Aviso atualizado com sucesso!' : 'Novo aviso preparado para emissão!', 'success');
};

/* ==========================================================================
   CONSTRUTOR DE GUIÕES & ALINHAMENTOS DE EMISSÃO (RUNDOWN BUILDER)
   ========================================================================== */
let currentRundownBlocks = [];

window.renderRundownsList = function () {
  const container = document.getElementById('rundownsListGrid');
  if (!container) return;

  const rundowns = window.db.getRundowns();
  if (rundowns.length === 0) {
    container.innerHTML = `
      <div class="brief-empty">
        <i class="ri-file-list-3-line"></i>
        <strong>Nenhum alinhamento criado</strong>
        <span>Usa os modelos acima para criar o alinhamento da emissão.</span>
      </div>
    `;
    return;
  }

  container.innerHTML = rundowns.map(r => {
    const totalBlocks = (r.blocks || []).length;
    const dateFormatted = r.date ? new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' }).format(new Date(r.date + 'T00:00')) : '';
    return `
      <div class="rundown-card">
        <div class="rundown-card-top">
          <span class="rundown-tag"><i class="ri-calendar-line"></i> ${escapeHtml(dateFormatted)} • ${escapeHtml(r.time || 'Emissão')}</span>
          <span class="rundown-dur-badge"><i class="ri-time-line"></i> ${escapeHtml(r.totalDuration || '15:00')}</span>
        </div>
        <h3 class="rundown-card-title">${escapeHtml(r.title)}</h3>
        <div class="rundown-card-meta">
          <span><i class="ri-layout-grid-line"></i> ${totalBlocks} blocos</span>
          <span><i class="ri-user-voice-line"></i> ${escapeHtml(r.author || 'Equipa da Rádio')}</span>
        </div>
        <div class="rundown-card-actions">
          <button class="btn-action" onclick="openEditRundownModal('${escapeHtml(r.id)}')"><i class="ri-edit-line"></i> Editar</button>
          <button class="btn-action" onclick="openAoVivoPrompter(getPrompterDataFromRundown('${escapeHtml(r.id)}'))" title="Abrir no Teleprompter"><i class="ri-mic-line"></i> Ler no Ar</button>
        </div>
      </div>
    `;
  }).join('');
};

window.getPrompterDataFromRundown = function (id) {
  const rundown = window.db.getRundowns().find(r => r.id === id);
  if (!rundown) return null;
  const content = (rundown.blocks || []).map((b, idx) => {
    return `[BLOCO ${idx + 1}: ${b.type.toUpperCase()}] - ${b.title}\n${b.cue ? `[${b.cue.toUpperCase()}]\n` : ''}${b.content || b.notes || 'Sem texto adicional.'}`;
  }).join('\n\n');

  return {
    id: rundown.id,
    title: rundown.title,
    content,
    speaker: rundown.author || 'Equipa',
    cue: 'Alinhamento Completo'
  };
};

window.openNewRundownModal = function (template = 'blank') {
  document.getElementById('rundownForm').reset();
  document.getElementById('rundownIdInput').value = '';
  document.getElementById('rundownDateInput').value = localDateKey(new Date());
  document.getElementById('rundownModalTitle').textContent = 'Novo Alinhamento de Emissão';
  document.getElementById('rundownDeleteBtn').style.display = 'none';

  if (template === 'morning' || template === 'today') {
    document.getElementById('rundownTitleInput').value = 'Emissão Intervalo da Manhã (10:00 - 10:20)';
    document.getElementById('rundownTimeInput').value = '10:00 - 10:20';
    currentRundownBlocks = [
      { id: 'b1', type: 'jingle', title: 'Jingle de Abertura da Rádio', duration: '00:15', cue: '[JINGLE]', notes: 'Disparar jingle oficial no Soundboard' },
      { id: 'b2', type: 'talk', title: 'Abertura & Destaques do Dia', duration: '01:30', cue: '[CAMA SONORA]', content: 'Muito bom dia Cidadela! [CAMA SONORA]\nEstamos no ar com a emissão do intervalo da manhã. Hoje temos as novidades do desporto escolar e as músicas mais pedidas pelos alunos!' },
      { id: 'b3', type: 'music', title: 'Música #1 Top Pedidos', duration: '03:15', cue: '', notes: 'Música mais votada no site' },
      { id: 'b4', type: 'talk', title: 'Avisos da Associação de Estudantes', duration: '01:15', cue: '[CAMA SONORA]', content: 'Atenção alunos! Lembramos que as inscrições para o torneio de futsal terminam esta sexta-feira na sala da AE.' },
      { id: 'b5', type: 'music', title: 'Música #2 Sugestão da Semana', duration: '03:00', cue: '', notes: 'Música ritmada' },
      { id: 'b6', type: 'talk', title: 'Despedida & Encerramento', duration: '00:45', cue: '[EFEITO JINGLE]', content: 'Está quase a tocar para as aulas. Continuem a enviar as vossas músicas pelo nosso site. Boa semana a todos!' }
    ];
  } else if (template === 'lunch') {
    document.getElementById('rundownTitleInput').value = 'Emissão do Almoço (13:15 - 14:00)';
    document.getElementById('rundownTimeInput').value = '13:15 - 14:00';
    currentRundownBlocks = [
      { id: 'b1', type: 'jingle', title: 'Vinheta Oficial Cidadela', duration: '00:15', cue: '[JINGLE]', notes: 'Jingle' },
      { id: 'b2', type: 'talk', title: 'Abertura da Emissão do Almoço', duration: '02:00', cue: '[CAMA SONORA]', content: 'Boa tarde a toda a escola! Estamos em direto para acompanhar a tua hora de almoço.' },
      { id: 'b3', type: 'interview', title: 'Entrevista / Rubrica de Alunos', duration: '05:00', cue: '[CAMA SONORA]', content: 'Hoje recebemos os nossos convidados especiais para falar sobre o projeto de ciências.' },
      { id: 'b4', type: 'contest', title: 'Passatempo / Quiz da Rádio', duration: '03:00', cue: '[ALERTA]', content: 'Hora do passatempo! Quem souber a resposta à pergunta do dia venha ao estúdio ganhar o brinde da rádio!' }
    ];
  } else {
    currentRundownBlocks = [
      { id: 'b1', type: 'talk', title: 'Bloco de Abertura', duration: '01:30', cue: '[CAMA SONORA]', content: 'Texto de abertura da emissão...' }
    ];
  }

  renderRundownBlocks();
  openModal('rundownModal');
};

window.openEditRundownModal = function (id) {
  const rundown = window.db.getRundowns().find(r => r.id === id);
  if (!rundown) return;

  document.getElementById('rundownForm').reset();
  document.getElementById('rundownIdInput').value = rundown.id;
  document.getElementById('rundownTitleInput').value = rundown.title || '';
  document.getElementById('rundownDateInput').value = rundown.date || localDateKey(new Date());
  document.getElementById('rundownTimeInput').value = rundown.time || '';
  document.getElementById('rundownModalTitle').textContent = 'Editar Alinhamento de Emissão';
  document.getElementById('rundownDeleteBtn').style.display = 'inline-flex';

  currentRundownBlocks = (rundown.blocks || []).map((b, idx) => ({ ...b, id: b.id || `blk_${Date.now()}_${idx}` }));
  renderRundownBlocks();
  openModal('rundownModal');
};

window.addRundownBlock = function (type) {
  const blockTypes = {
    talk: { title: 'Novo Bloco de Fala / Aviso', duration: '01:30', cue: '[CAMA SONORA]', content: 'Texto a ler pelo locutor...' },
    music: { title: 'Música Selecionada', duration: '03:20', cue: '', notes: 'Nome do artista & tema' },
    jingle: { title: 'Jingle / Vinheta', duration: '00:15', cue: '[JINGLE]', notes: 'Disparar som no soundboard' },
    interview: { title: 'Entrevista em Estúdio', duration: '04:00', cue: '[CAMA SONORA]', notes: 'Convidado e tópicos' },
    contest: { title: 'Passatempo & Linha Aberta', duration: '02:30', cue: '[ALERTA]', notes: 'Pergunta e prémio' }
  };

  const defaultData = blockTypes[type] || blockTypes.talk;
  currentRundownBlocks.push({
    id: `blk_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    type,
    ...defaultData
  });

  renderRundownBlocks();
};

window.removeRundownBlock = function (blockId) {
  currentRundownBlocks = currentRundownBlocks.filter(b => b.id !== blockId);
  renderRundownBlocks();
};

function renderRundownBlocks() {
  const container = document.getElementById('rundownBlocksList');
  if (!container) return;

  if (currentRundownBlocks.length === 0) {
    container.innerHTML = '<div style="text-align:center; padding: 1.5rem; color: var(--text-muted);">Nenhum bloco no alinhamento. Clica num dos botões acima para adicionar.</div>';
    calculateRundownTotalTime();
    return;
  }

  const typeIcons = {
    talk: 'ri-mic-line',
    music: 'ri-music-2-line',
    jingle: 'ri-broadcast-line',
    interview: 'ri-user-voice-line',
    contest: 'ri-trophy-line'
  };

  container.innerHTML = currentRundownBlocks.map((block, idx) => {
    return `
      <div class="rundown-block-item" data-block-id="${block.id}">
        <div class="rundown-block-header">
          <div class="rundown-block-num">#${idx + 1}</div>
          <div class="rundown-block-type-badge type-${block.type}"><i class="${typeIcons[block.type] || 'ri-mic-line'}"></i> ${block.type.toUpperCase()}</div>
          <input type="text" class="rundown-block-title-input" value="${escapeHtml(block.title || '')}" placeholder="Título do bloco" onchange="updateBlockField('${block.id}', 'title', this.value)">
          <input type="text" class="rundown-block-dur-input" value="${escapeHtml(block.duration || '01:00')}" placeholder="mm:ss" title="Duração estimada" onchange="updateBlockField('${block.id}', 'duration', this.value)">
          <button type="button" class="rundown-block-del-btn" onclick="removeRundownBlock('${block.id}')" title="Remover bloco"><i class="ri-delete-bin-line"></i></button>
        </div>
        ${block.type === 'talk' ? `
          <textarea class="rundown-block-content-area" rows="2" placeholder="Texto para o locutor ler no teleprompter..." onchange="updateBlockField('${block.id}', 'content', this.value)">${escapeHtml(block.content || '')}</textarea>
        ` : `
          <input type="text" class="rundown-block-notes-input" value="${escapeHtml(block.notes || '')}" placeholder="Notas técnicas, artista ou orientações..." onchange="updateBlockField('${block.id}', 'notes', this.value)">
        `}
      </div>
    `;
  }).join('');

  calculateRundownTotalTime();
}

window.updateBlockField = function (blockId, field, value) {
  const block = currentRundownBlocks.find(b => b.id === blockId);
  if (block) {
    block[field] = value;
    if (field === 'duration') calculateRundownTotalTime();
  }
};

function calculateRundownTotalTime() {
  let totalSeconds = 0;
  currentRundownBlocks.forEach(b => {
    const durStr = b.duration || '00:00';
    const parts = durStr.split(':').map(Number);
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      totalSeconds += parts[0] * 60 + parts[1];
    } else if (parts.length === 1 && !isNaN(parts[0])) {
      totalSeconds += parts[0] * 60;
    }
  });

  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const label = document.getElementById('rundownModalTotalTime');
  if (label) label.textContent = timeFormatted;
  return timeFormatted;
}

window.saveRundownForm = function (event) {
  event.preventDefault();
  const id = document.getElementById('rundownIdInput').value;
  const title = document.getElementById('rundownTitleInput').value.trim();
  const date = document.getElementById('rundownDateInput').value;
  const time = document.getElementById('rundownTimeInput').value.trim();
  const totalDuration = calculateRundownTotalTime();

  if (!title) {
    showToast('Por favor, indica o título da emissão.', 'warning');
    return;
  }

  const rundown = {
    id: id || undefined,
    title,
    date,
    time,
    totalDuration,
    blocks: currentRundownBlocks,
    author: 'Equipa da Rádio',
    updatedAt: Date.now()
  };

  window.db.saveRundown(rundown);
  closeModal('rundownModal');
  renderRundownsList();
  showToast(id ? 'Alinhamento da emissão atualizado!' : 'Novo alinhamento guardado com sucesso!', 'success');
};

window.deleteOpenRundown = function () {
  const id = document.getElementById('rundownIdInput').value;
  if (!id) return;
  if (confirm('Eliminar este alinhamento de emissão?')) {
    window.db.deleteRundown(id);
    closeModal('rundownModal');
    renderRundownsList();
    showToast('Alinhamento de emissão eliminado.', 'info');
  }
};

window.printOpenRundown = function () {
  window.print();
};

/* ==========================================================================
   MURAL DE RECADOS DA EQUIPA
   ========================================================================== */
window.renderTeamMemos = function () {
  const container = document.getElementById('teamMemosGrid');
  if (!container) return;

  const memos = window.db.getTeamMemos();
  if (memos.length === 0) {
    container.innerHTML = '<div style="grid-column: 1 / -1; padding: 1rem; color: var(--text-muted); font-size: 0.85rem;">Nenhum recado no mural da equipa. Clica em "Novo Recado" para deixar uma nota para os colegas.</div>';
    return;
  }

  container.innerHTML = memos.map(m => {
    const colorClass = `memo-color-${m.color || 'amber'}`;
    const dateFormatted = m.createdAt ? new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' }).format(new Date(m.createdAt)) : '';
    const memoTitle = m.title || 'Recado da Equipa';
    const memoBody = m.content || m.text || '';
    return `
      <div class="team-memo-card ${colorClass}" onclick="openEditTeamMemoModal('${escapeHtml(m.id)}')">
        <div class="team-memo-top">
          <strong class="team-memo-title">${escapeHtml(memoTitle)}</strong>
          <span class="team-memo-author">${escapeHtml(m.author || 'Equipa')}</span>
        </div>
        <p class="team-memo-body">${escapeHtml(memoBody)}</p>
        <div class="team-memo-footer">
          <span><i class="ri-time-line"></i> ${escapeHtml(dateFormatted)}</span>
          <i class="ri-edit-line" style="opacity: 0.6;"></i>
        </div>
      </div>
    `;
  }).join('');
};

window.openNewTeamMemoModal = function () {
  document.getElementById('teamMemoForm').reset();
  document.getElementById('teamMemoIdInput').value = '';
  document.getElementById('teamMemoModalTitle').textContent = 'Novo Recado da Equipa';
  document.getElementById('teamMemoDeleteBtn').style.display = 'none';
  openModal('teamMemoModal');
};

window.openEditTeamMemoModal = function (id) {
  const memo = window.db.getTeamMemos().find(m => m.id === id);
  if (!memo) return;

  document.getElementById('teamMemoForm').reset();
  document.getElementById('teamMemoIdInput').value = memo.id;
  document.getElementById('teamMemoTitleInput').value = memo.title || 'Recado da Equipa';
  document.getElementById('teamMemoContentInput').value = memo.content || memo.text || '';
  document.getElementById('teamMemoAuthorInput').value = memo.author || '';
  document.getElementById('teamMemoColorInput').value = memo.color || 'amber';
  document.getElementById('teamMemoModalTitle').textContent = 'Editar Recado da Equipa';
  document.getElementById('teamMemoDeleteBtn').style.display = 'inline-flex';

  openModal('teamMemoModal');
};

window.saveTeamMemoForm = function (event) {
  event.preventDefault();
  const id = document.getElementById('teamMemoIdInput').value;
  const title = document.getElementById('teamMemoTitleInput').value.trim();
  const content = document.getElementById('teamMemoContentInput').value.trim();
  const author = document.getElementById('teamMemoAuthorInput').value.trim();
  const color = document.getElementById('teamMemoColorInput').value;

  if (!title || !content) {
    showToast('Por favor, indica o título e a mensagem do recado.', 'warning');
    return;
  }

  const memo = {
    id: id || undefined,
    title,
    content,
    author,
    color,
    createdAt: Date.now()
  };

  window.db.saveTeamMemo(memo);
  closeModal('teamMemoModal');
  renderTeamMemos();
  showToast(id ? 'Recado atualizado com sucesso!' : 'Novo recado afixado no mural!', 'success');
};

window.deleteOpenTeamMemo = function () {
  const id = document.getElementById('teamMemoIdInput').value;
  if (!id) return;
  if (confirm('Eliminar este recado do mural?')) {
    window.db.deleteTeamMemo(id);
    closeModal('teamMemoModal');
    renderTeamMemos();
    showToast('Recado eliminado.', 'info');
  }
};

/* ==========================================================================
   TEMPORIZADOR DO TOQUE DE INTERVALO ESCOLAR
   ========================================================================== */
let bellTimerInterval = null;

function initIntervalBellTimer() {
  updateIntervalBellTimer();
  if (!bellTimerInterval) {
    bellTimerInterval = setInterval(updateIntervalBellTimer, 1000);
  }
}

function updateIntervalBellTimer() {
  const countdownEl = document.getElementById('aoVivoBellCountdown');
  if (!countdownEl) return;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const currentSeconds = now.getSeconds();

  // Horários de toque na escola (em minutos a partir da meia-noite)
  // 08:30 (510), 10:00 (600), 10:20 (620), 11:50 (710), 12:10 (730), 13:15 (795), 14:15 (855), 15:35 (935), 15:55 (955), 17:15 (1035)
  const bellTimes = [510, 600, 620, 710, 730, 795, 855, 935, 955, 1035];

  let nextBell = bellTimes.find(m => m > currentMinutes);
  if (!nextBell) {
    countdownEl.textContent = 'Fim do Dia';
    return;
  }

  const diffMinutes = nextBell - currentMinutes - 1;
  const diffSeconds = 60 - currentSeconds;

  const mStr = String(Math.max(0, diffMinutes)).padStart(2, '0');
  const sStr = String(diffSeconds === 60 ? 0 : diffSeconds).padStart(2, '0');
  countdownEl.textContent = `${mStr}:${sStr}`;
}

/* ==========================================================================
   GESTÃO DE TAREFAS DA EQUIPA (ORGANIZAÇÃO POR SEMANA E ATIVIDADE)
   ========================================================================== */
let currentTaskViewMode = 'week'; // 'week' | 'activity'
let currentTaskActivityFilter = 'all';

window.switchTaskView = function (mode) {
  currentTaskViewMode = mode;
  const btnWeek = document.getElementById('taskViewWeek');
  const btnActivity = document.getElementById('taskViewActivity');
  const filterBar = document.getElementById('tasksActivityFilters');

  if (btnWeek) btnWeek.classList.toggle('active', mode === 'week');
  if (btnActivity) btnActivity.classList.toggle('active', mode === 'activity');
  if (filterBar) filterBar.style.display = mode === 'activity' ? 'flex' : 'none';

  renderTasksView();
};

window.filterTasksByActivity = function (activity) {
  currentTaskActivityFilter = activity;
  document.querySelectorAll('.tasks-filter-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.activity === activity);
  });
  renderTasksView();
};

window.renderTasksView = function () {
  const container = document.getElementById('tasksBoard');
  if (!container) return;

  const tasks = window.db.getTasks ? window.db.getTasks() : [];
  updateKPIs();

  if (currentTaskViewMode === 'week') {
    renderTasksByWeek(container, tasks);
  } else {
    renderTasksByActivity(container, tasks);
  }
};

function renderTaskCard(task) {
  const isDone = task.status === 'done';
  const isInProgress = task.status === 'in_progress';
  const priorityLabels = { urgent: 'Urgente ', high: 'Alta', normal: 'Normal', low: 'Baixa' };
  const priorityColors = { urgent: 'priority-urgent', high: 'priority-high', normal: 'priority-normal', low: 'priority-low' };
  const priorityClass = priorityColors[task.priority] || 'priority-normal';

  const activityIcons = {
    'Emissão': 'ri-radio-line',
    'Produção': 'ri-mic-line',
    'Redes Sociais': 'ri-smartphone-line',
    'Reuniões': 'ri-calendar-event-line',
    'Técnica': 'ri-tools-line',
    'Outros': 'ri-checkbox-circle-line'
  };
  const actIcon = activityIcons[task.activity] || 'ri-task-line';

  let dateLabel = '';
  if (task.dueDate) {
    const d = new Date(task.dueDate);
    dateLabel = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' }).format(d);
  }

  return `
    <div class="task-card ${isDone ? 'task-card-done' : ''} ${priorityClass}" id="task-${escapeHtml(task.id)}">
      <div class="task-card-header">
        <span class="task-activity-pill"><i class="${actIcon}"></i> ${escapeHtml(task.activity || 'Geral')}</span>
        <span class="task-priority-pill ${priorityClass}">${priorityLabels[task.priority] || 'Normal'}</span>
      </div>
      <h4 class="task-card-title ${isDone ? 'task-title-strike' : ''}">${escapeHtml(task.title)}</h4>
      ${task.description ? `<p class="task-card-desc">${escapeHtml(task.description)}</p>` : ''}
      <div class="task-card-meta">
        ${task.assignee ? `<span class="task-assignee"><i class="ri-user-smile-line"></i> ${escapeHtml(task.assignee)}</span>` : '<span class="task-assignee" style="opacity: 0.5;"><i class="ri-team-line"></i> Equipa</span>'}
        ${dateLabel ? `<span class="task-date"><i class="ri-time-line"></i> ${escapeHtml(dateLabel)}</span>` : ''}
      </div>
      <div class="task-card-actions">
        <button type="button" class="task-status-btn ${isDone ? 'btn-status-done' : isInProgress ? 'btn-status-progress' : 'btn-status-todo'}" onclick="toggleTaskStatus('${escapeHtml(task.id)}', '${task.status || 'todo'}')">
          ${isDone ? '<i class="ri-checkbox-circle-fill"></i> Concluída' : isInProgress ? '<i class="ri-loader-2-line"></i> Em Curso' : '<i class="ri-checkbox-blank-circle-line"></i> A Fazer'}
        </button>
        <button type="button" class="task-action-icon-btn" onclick="openEditTaskModal('${escapeHtml(task.id)}')" title="Editar">
          <i class="ri-edit-line"></i>
        </button>
      </div>
    </div>
  `;
}

function renderTasksByWeek(container, tasks) {
  const weeks = [
    { id: 'this_week', title: 'Esta Semana', icon: 'ri-calendar-check-line', color: '#3b82f6' },
    { id: 'next_week', title: 'Semana Seguinte', icon: 'ri-calendar-2-line', color: '#8b5cf6' },
    { id: 'backlog', title: 'Futuro / Backlog', icon: 'ri-inbox-archive-line', color: '#64748b' }
  ];

  container.className = 'tasks-board tasks-board-week';
  container.innerHTML = weeks.map(w => {
    const colTasks = tasks.filter(t => (t.week || 'this_week') === w.id);
    const completedCount = colTasks.filter(t => t.status === 'done').length;

    return `
      <div class="tasks-column">
        <div class="tasks-column-header">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <i class="${w.icon}" style="color: ${w.color};"></i>
            <h3>${w.title}</h3>
          </div>
          <span class="tasks-count-badge">${completedCount}/${colTasks.length}</span>
        </div>
        <div class="tasks-list">
          ${colTasks.length === 0 ? '<div class="tasks-empty-placeholder">Nenhuma tarefa aqui.<br><small>Clica em "+ Nova Tarefa" para adicionar.</small></div>' : colTasks.map(renderTaskCard).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderTasksByActivity(container, tasks) {
  let filtered = tasks;
  if (currentTaskActivityFilter !== 'all') {
    filtered = tasks.filter(t => t.activity === currentTaskActivityFilter);
  }

  const statuses = [
    { id: 'todo', title: 'A Fazer', icon: 'ri-checkbox-blank-circle-line', color: '#94a3b8' },
    { id: 'in_progress', title: 'Em Curso', icon: 'ri-loader-4-line', color: '#38bdf8' },
    { id: 'done', title: 'Concluídas', icon: 'ri-checkbox-circle-fill', color: '#34d399' }
  ];

  container.className = 'tasks-board tasks-board-activity';
  container.innerHTML = statuses.map(st => {
    const colTasks = filtered.filter(t => (t.status || 'todo') === st.id);

    return `
      <div class="tasks-column">
        <div class="tasks-column-header">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <i class="${st.icon}" style="color: ${st.color};"></i>
            <h3>${st.title}</h3>
          </div>
          <span class="tasks-count-badge">${colTasks.length}</span>
        </div>
        <div class="tasks-list">
          ${colTasks.length === 0 ? '<div class="tasks-empty-placeholder">Sem tarefas neste estado.</div>' : colTasks.map(renderTaskCard).join('')}
        </div>
      </div>
    `;
  }).join('');
}

window.openTaskModal = function () {
  document.getElementById('taskForm').reset();
  document.getElementById('taskIdInput').value = '';
  document.getElementById('taskModalTitle').textContent = 'Nova Tarefa da Equipa';
  document.getElementById('taskDeleteBtn').style.display = 'none';
  syncTaskChipsFromSelects();
  openModal('taskModal');
};

window.openEditTaskModal = function (id) {
  const task = (window.db.getTasks ? window.db.getTasks() : []).find(t => t.id === id);
  if (!task) return;

  document.getElementById('taskForm').reset();
  document.getElementById('taskIdInput').value = task.id;
  document.getElementById('taskTitleInput').value = task.title || '';
  document.getElementById('taskDescriptionInput').value = task.description || '';
  document.getElementById('taskActivityInput').value = task.activity || 'Emissão';
  document.getElementById('taskPriorityInput').value = task.priority || 'normal';
  document.getElementById('taskWeekInput').value = task.week || 'this_week';
  document.getElementById('taskStatusInput').value = task.status || 'todo';
  document.getElementById('taskDueDateInput').value = task.dueDate || '';
  document.getElementById('taskAssigneeInput').value = task.assignee || '';

  syncTaskChipsFromSelects();
  document.getElementById('taskModalTitle').textContent = 'Editar Tarefa';
  document.getElementById('taskDeleteBtn').style.display = 'inline-flex';
  openModal('taskModal');
};

window.saveTaskForm = function (event) {
  event.preventDefault();
  const id = document.getElementById('taskIdInput').value;
  const title = document.getElementById('taskTitleInput').value.trim();
  const description = document.getElementById('taskDescriptionInput').value.trim();
  const activity = document.getElementById('taskActivityInput').value;
  const priority = document.getElementById('taskPriorityInput').value;
  const week = document.getElementById('taskWeekInput').value;
  const status = document.getElementById('taskStatusInput').value;
  const dueDate = document.getElementById('taskDueDateInput').value;
  const assignee = document.getElementById('taskAssigneeInput').value.trim();

  if (!title) {
    showToast('Por favor, indica o título da tarefa.', 'warning');
    return;
  }

  const task = {
    id: id || undefined,
    title,
    description,
    activity,
    priority,
    week,
    status,
    dueDate,
    assignee,
    createdAt: Date.now()
  };

  window.db.saveTask(task);
  closeModal('taskModal');
  renderTasksView();
  showToast(id ? 'Tarefa atualizada com sucesso!' : 'Nova tarefa criada com sucesso!', 'success');
};

window.deleteOpenTask = function () {
  const id = document.getElementById('taskIdInput').value;
  if (!id) return;
  if (confirm('Eliminar esta tarefa da equipa?')) {
    window.db.deleteTask(id);
    closeModal('taskModal');
    renderTasksView();
    showToast('Tarefa eliminada com sucesso.', 'info');
  }
};

window.toggleTaskStatus = function (id, currentStatus) {
  const nextStatus = currentStatus === 'todo' ? 'in_progress' : currentStatus === 'in_progress' ? 'done' : 'todo';
  window.db.updateTaskStatus(id, nextStatus);
  renderTasksView();
  showToast('Estado da tarefa atualizado.', 'info');
};

/* ==========================================================================
   SISTEMA DE VOTAÇÕES E SONDAGENS ESCOLARES (POLLS)
   ========================================================================== */
window.renderAdminPollsTable = async function () {
  const container = document.getElementById('pollsGrid');
  if (!container) return;

  const polls = window.db.getPolls ? window.db.getPolls() : [];

  if (polls.length === 0) {
    container.innerHTML = `
      <div class="card-panel" style="grid-column: 1 / -1; text-align: center; padding: 2.5rem 1rem; color: var(--text-muted);">
        <i class="ri-bar-chart-2-line" style="font-size: 2.5rem; color: #a78bfa; margin-bottom: 0.5rem; display: inline-block;"></i>
        <h3 style="margin-bottom: 0.25rem; font-size: 1.1rem;">Ainda não existem votações criadas</h3>
        <p style="font-size: 0.85rem; max-width: 420px; margin: 0 auto 1.25rem;">Cria a tua primeira sondagem para recolher opiniões dos alunos ou de toda a comunidade.</p>
        <button class="btn-submit-main" onclick="openPollModal()"><i class="ri-add-line"></i> Criar Nova Votação</button>
      </div>
    `;
    return;
  }

  container.innerHTML = '<div style="grid-column: 1 / -1; padding: 1rem; color: var(--text-muted);"><i class="ri-loader-4-line ri-spin"></i> A carregar sondagens e votos...</div>';

  const renderedCards = await Promise.all(polls.map(async (p) => {
    const isClosed = p.closed || (p.closingDate && new Date(p.closingDate).setHours(23, 59, 59, 999) < Date.now());
    const audienceLabels = {
      all: 'Público Geral',
      school_process: 'Alunos (N.º Processo)',
      school_class: 'Alunos (Ano/Turma)'
    };
    const audienceLabel = audienceLabels[p.audience] || 'Público';

    const voteCounts = await window.db.getPollVoteCounts(p.id);
    const totalVotes = Object.values(voteCounts).reduce((acc, c) => acc + c, 0);

    const dateFormatted = p.createdAt ? new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(p.createdAt)) : '';

    return `
      <div class="poll-admin-card ${isClosed ? 'poll-closed' : ''}">
        <div class="poll-card-header">
          <div style="display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap;">
            <span class="poll-badge ${isClosed ? 'poll-badge-closed' : 'poll-badge-active'}">
              ${isClosed ? 'Encerrada' : 'Aberta'}
            </span>
            <span class="poll-audience-tag">${audienceLabel}</span>
          </div>
          <span class="poll-votes-counter"><i class="ri-user-voice-line"></i> ${totalVotes} ${totalVotes === 1 ? 'voto' : 'votos'}</span>
        </div>

        <h3 class="poll-card-question">${escapeHtml(p.question)}</h3>
        ${p.description ? `<p class="poll-card-desc">${escapeHtml(p.description)}</p>` : ''}

        <div class="poll-options-preview">
          ${(p.options || []).map((opt, idx) => {
      const count = voteCounts[idx] || 0;
      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      return `
              <div class="poll-opt-bar-wrapper">
                <div class="poll-opt-info">
                  <span class="poll-opt-text">${escapeHtml(opt)}</span>
                  <span class="poll-opt-stats">${count} (${pct}%)</span>
                </div>
                <div class="poll-opt-progress-track">
                  <div class="poll-opt-progress-fill" style="width: ${pct}%;"></div>
                </div>
              </div>
            `;
    }).join('')}
        </div>

        <div class="poll-card-footer">
          <span class="poll-card-date"><i class="ri-time-line"></i> ${dateFormatted}</span>
          <div class="poll-actions-group">
            <button class="btn-action" onclick="copyPollShareLink('${escapeHtml(p.id)}')" title="Copiar link para partilhar com alunos"><i class="ri-share-forward-line"></i> Link</button>
            <button class="btn-action" onclick="viewPollDetailsModal('${escapeHtml(p.id)}')" title="Ver detalhes completos"><i class="ri-pie-chart-line"></i></button>
            <button class="btn-action" onclick="openEditPollModal('${escapeHtml(p.id)}')" title="Editar"><i class="ri-edit-line"></i></button>
            <button class="btn-action danger-action" onclick="deletePollDirect('${escapeHtml(p.id)}')" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
          </div>
        </div>
      </div>
    `;
  }));

  container.innerHTML = renderedCards.join('');
};

window.openPollModal = function () {
  document.getElementById('pollForm').reset();
  document.getElementById('pollIdInput').value = '';
  document.getElementById('pollModalTitle').textContent = 'Nova Votação / Sondagem';
  document.getElementById('pollDeleteBtn').style.display = 'none';

  const container = document.getElementById('pollOptionsContainer');
  container.innerHTML = '';
  // Start with 2 default empty options
  addPollOptionInput('Sim');
  addPollOptionInput('Não');

  openModal('pollModal');
};

window.openEditPollModal = function (id) {
  const poll = (window.db.getPolls ? window.db.getPolls() : []).find(p => p.id === id);
  if (!poll) return;

  document.getElementById('pollForm').reset();
  document.getElementById('pollIdInput').value = poll.id;
  document.getElementById('pollQuestionInput').value = poll.question || '';
  document.getElementById('pollDescriptionInput').value = poll.description || '';
  document.getElementById('pollAudienceInput').value = poll.audience || 'all';
  document.getElementById('pollVoteLimitInput').value = poll.voteLimit || 'single';
  document.getElementById('pollClosingDateInput').value = poll.closingDate || '';
  document.getElementById('pollStatusInput').value = poll.closed ? 'closed' : 'active';

  const container = document.getElementById('pollOptionsContainer');
  container.innerHTML = '';
  (poll.options || []).forEach(opt => addPollOptionInput(opt));
  if ((poll.options || []).length === 0) {
    addPollOptionInput('');
    addPollOptionInput('');
  }

  document.getElementById('pollModalTitle').textContent = 'Editar Votação';
  document.getElementById('pollDeleteBtn').style.display = 'inline-flex';
  openModal('pollModal');
};

window.addPollOptionInput = function (value = '') {
  const container = document.getElementById('pollOptionsContainer');
  if (!container) return;

  const count = container.children.length + 1;
  const row = document.createElement('div');
  row.className = 'poll-option-row';
  row.style.display = 'flex';
  row.style.gap = '0.5rem';
  row.style.alignItems = 'center';
  row.innerHTML = `
    <span style="font-size: 0.85rem; color: var(--text-muted); width: 24px; text-align: center;">${count}.</span>
    <input type="text" class="form-input-lg poll-option-input" placeholder="Opção ${count}" value="${escapeHtml(value)}" required style="flex: 1;">
    <button type="button" class="btn-action danger-action" style="padding: 0.35rem 0.5rem;" onclick="removePollOptionInput(this)" title="Remover opção"><i class="ri-delete-bin-line"></i></button>
  `;
  container.appendChild(row);
};

window.removePollOptionInput = function (btn) {
  const container = document.getElementById('pollOptionsContainer');
  if (!container) return;
  if (container.children.length <= 2) {
    alert('Uma votação tem de ter pelo menos 2 opções.');
    return;
  }
  const row = btn.closest('.poll-option-row');
  if (row) row.remove();
  // Re-number labels
  Array.from(container.children).forEach((r, idx) => {
    const label = r.querySelector('span');
    if (label) label.textContent = `${idx + 1}.`;
  });
};

window.savePollForm = function (event) {
  event.preventDefault();
  const id = document.getElementById('pollIdInput').value;
  const question = document.getElementById('pollQuestionInput').value.trim();
  const description = document.getElementById('pollDescriptionInput').value.trim();
  const audience = document.getElementById('pollAudienceInput').value;
  const voteLimit = document.getElementById('pollVoteLimitInput').value;
  const closingDate = document.getElementById('pollClosingDateInput').value;
  const isClosed = document.getElementById('pollStatusInput').value === 'closed';

  const optionInputs = document.querySelectorAll('#pollOptionsContainer .poll-option-input');
  const options = Array.from(optionInputs).map(inp => inp.value.trim()).filter(Boolean);

  if (!question || options.length < 2) {
    showToast('Preenche a pergunta e pelo menos duas opções válidas.', 'warning');
    return;
  }

  const poll = {
    id: id || undefined,
    question,
    description,
    audience,
    voteLimit,
    closingDate,
    closed: isClosed,
    options,
    createdAt: Date.now()
  };

  window.db.savePoll(poll);
  closeModal('pollModal');
  renderAdminPollsTable();
  showToast(id ? 'Votação atualizada com sucesso!' : 'Nova votação criada e publicada!', 'success');
};

window.deleteOpenPoll = function () {
  const id = document.getElementById('pollIdInput').value;
  if (!id) return;
  if (confirm('Eliminar esta votação e todos os seus dados?')) {
    window.db.deletePoll(id);
    closeModal('pollModal');
    renderAdminPollsTable();
    showToast('Votação eliminada.', 'info');
  }
};

window.onPollAudienceChange = function (audience) {
  const limitSelect = document.getElementById('pollVoteLimitInput');
  if (limitSelect && (audience === 'school_process' || audience === 'school_class')) {
    limitSelect.value = 'single';
  }
};

window.deletePollDirect = function (id) {
  if (confirm('Eliminar esta votação permanentemente?')) {
    window.db.deletePoll(id);
    renderAdminPollsTable();
    showToast('Votação eliminada.', 'info');
  }
};

let currentViewedPollId = null;

window.viewPollDetailsModal = async function (id) {
  const poll = (window.db.getPolls ? window.db.getPolls() : []).find(p => p.id === id);
  if (!poll) return;

  currentViewedPollId = id;
  const isClosed = poll.closed || (poll.closingDate && new Date(poll.closingDate).setHours(23, 59, 59, 999) < Date.now());

  document.getElementById('pollResultBadge').textContent = isClosed ? 'Votação Encerrada' : 'Votação Aberta';
  document.getElementById('pollResultTitle').textContent = poll.question;
  document.getElementById('pollResultDesc').textContent = poll.description || `Criada em ${new Date(poll.createdAt).toLocaleDateString('pt-PT')}`;

  const contentEl = document.getElementById('pollResultsContent');
  contentEl.innerHTML = '<div style="padding: 1rem; color: var(--text-muted);"><i class="ri-loader-4-line ri-spin"></i> A calcular votos...</div>';

  openModal('pollResultsModal');

  const voteCounts = await window.db.getPollVoteCounts(id);
  const totalVotes = Object.values(voteCounts).reduce((acc, c) => acc + c, 0);

  contentEl.innerHTML = `
    <div style="background: rgba(255,255,255,0.03); border: 1px solid var(--border-color); border-radius: 8px; padding: 0.85rem 1rem; display: flex; justify-content: space-between; align-items: center;">
      <span style="font-size: 0.9rem; color: var(--text-muted);"><i class="ri-group-line"></i> Total de Participantes / Votos:</span>
      <strong style="font-size: 1.15rem; color: var(--text-bright);">${totalVotes}</strong>
    </div>
    <div style="display: flex; flex-direction: column; gap: 0.75rem;">
      ${(poll.options || []).map((opt, idx) => {
    const count = voteCounts[idx] || 0;
    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    return `
          <div class="poll-result-bar-card">
            <div style="display: flex; justify-content: space-between; margin-bottom: 0.35rem; font-size: 0.9rem;">
              <span style="font-weight: 500; color: var(--text-bright);">${escapeHtml(opt)}</span>
              <span style="font-weight: 600; color: #a78bfa;">${count} votos (${pct}%)</span>
            </div>
            <div class="poll-opt-progress-track" style="height: 10px;">
              <div class="poll-opt-progress-fill" style="width: ${pct}%; background: linear-gradient(90deg, #8b5cf6, #3b82f6);"></div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
};

window.copyPollShareLink = function (pollId) {
  const currentPath = window.location.href.substring(0, window.location.href.lastIndexOf('/') + 1);
  const shareUrl = `${currentPath}vote.html?id=${encodeURIComponent(pollId)}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(shareUrl).then(() => {
      showToast('Link de votação copiado para a área de transferência!', 'success', 'Link Copiado');
    }).catch(() => {
      prompt('Copia o link da votação:', shareUrl);
    });
  } else {
    prompt('Copia o link da votação:', shareUrl);
  }
};

window.copyCurrentPollShareLink = function () {
  if (currentViewedPollId) {
    copyPollShareLink(currentViewedPollId);
  }
};

/* ==========================================================================
   TIMEOUT DE SESSÃO
   ========================================================================== */
const SESSION_CONFIG = {
  IDLE_TIMEOUT_MS: 30 * 60 * 1000,
  WARNING_BEFORE_MS: 5 * 60 * 1000,
  CHECK_INTERVAL_MS: 1000
};

let _sessionTimer = null;
let _sessionCountdown = null;
let _sessionWarningShown = false;
let _lastActivity = Date.now();

const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];

function _resetSessionTimer() {
  _lastActivity = Date.now();
  if (_sessionWarningShown) {
    dismissSessionTimeout();
  }
}

function _startSessionMonitor() {
  ACTIVITY_EVENTS.forEach(evt => {
    document.addEventListener(evt, _resetSessionTimer, { passive: true });
  });

  _sessionTimer = setInterval(() => {
    const elapsed = Date.now() - _lastActivity;
    const total = SESSION_CONFIG.IDLE_TIMEOUT_MS;
    const warnAt = total - SESSION_CONFIG.WARNING_BEFORE_MS;

    if (elapsed >= warnAt && !_sessionWarningShown) {
      _sessionWarningShown = true;
      const modal = document.getElementById('sessionTimeoutModal');
      if (modal) {
        modal.classList.add('active');
        const progress = document.getElementById('sessionTimeoutProgress');
        const countdown = document.getElementById('sessionTimeoutCountdown');
        if (progress) progress.style.width = '0%';
        if (countdown) countdown.textContent = Math.ceil(SESSION_CONFIG.WARNING_BEFORE_MS / 60000) + ' minutos';
      }
    }

    if (elapsed >= total) {
      clearInterval(_sessionTimer);
      forceLogout();
      return;
    }

    const remaining = total - elapsed;
    const pct = (remaining / total) * 100;
    const progress = document.getElementById('sessionTimeoutProgress');
    const countdown = document.getElementById('sessionTimeoutCountdown');
    if (progress) progress.style.width = pct + '%';
    if (countdown) {
      const secs = Math.ceil(remaining / 1000);
      if (secs >= 60) {
        countdown.textContent = Math.floor(secs / 60) + ' min ' + (secs % 60) + ' s';
      } else {
        countdown.textContent = secs + ' s';
      }
    }
  }, SESSION_CONFIG.CHECK_INTERVAL_MS);
}

window.dismissSessionTimeout = function () {
  _sessionWarningShown = false;
  _lastActivity = Date.now();
  const modal = document.getElementById('sessionTimeoutModal');
  if (modal) modal.classList.remove('active');
};

window.forceLogout = function () {
  if (_sessionTimer) clearInterval(_sessionTimer);
  if (_sessionCountdown) clearInterval(_sessionCountdown);
  if (window.firebaseServices && window.firebaseServices.auth) {
    window.firebaseServices.auth.signOut().catch(() => { });
  }
  window.location.href = 'admin.html';
};

/* ==========================================================================
   DETEÇÃO DE OFFLINE
   ========================================================================== */
function _updateOfflineStatus() {
  const banner = document.getElementById('offlineBanner');
  if (!banner) return;
  if (navigator.onLine) {
    banner.style.display = 'none';
    showToast('Ligação à internet restabelecida.', 'success', 'Online');
  } else {
    banner.style.display = 'block';
    showToast('Sem ligação à internet. As alterações serão guardadas localmente.', 'warning', 'Offline');
  }
}

document.addEventListener('online', _updateOfflineStatus);
document.addEventListener('offline', _updateOfflineStatus);

/* ==========================================================================
   ATALHOS DE TECLADO
   ========================================================================== */
document.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
    return;
  }

  const ctrl = e.ctrlKey || e.metaKey;

  if (ctrl && e.key === 's') {
    e.preventDefault();
    const submitBtn = document.querySelector('.modal-window form button[type="submit"]');
    if (submitBtn && document.querySelector('.modal-overlay.active')) {
      submitBtn.click();
    }
    return;
  }

  if (ctrl && e.key === 'n') {
    e.preventDefault();
    const addBtns = document.querySelectorAll('[data-add-handler]');
    if (addBtns.length > 0) addBtns[0].click();
    return;
  }

  if (e.altKey && e.key === 'c') { e.preventDefault(); openModal('calendarEventModal'); }
  if (e.altKey && e.key === 'g') { e.preventDefault(); openModal('rundownModal'); }
  if (e.altKey && e.key === 'v') { e.preventDefault(); switchAdminMode('aovivo'); }
  if (e.altKey && e.key === 'u') { e.preventDefault(); openModal('adminUserModal'); }
});

/* ==========================================================================
   REGISTO DE AUDITORIA LOCAL
   ========================================================================== */
window.logAdminAction = function (action, details, severity = 'info') {
  const entry = {
    action,
    details: typeof details === 'string' ? details : JSON.stringify(details),
    severity,
    timestamp: Date.now(),
    user: (window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser && window.firebaseServices.auth.currentUser.uid) || 'unknown',
    url: window.location.href
  };
  try {
    const log = JSON.parse(localStorage.getItem('adminAuditLog') || '[]');
    log.push(entry);
    if (log.length > 2000) log.splice(0, log.length - 2000);
    localStorage.setItem('adminAuditLog', JSON.stringify(log));
  } catch (_) { }
};

/* ==========================================================================
   BOTÃO COM ESTADO DE CARREGAMENTO
   ========================================================================== */
window.setButtonLoading = function (btn, loading, originalText) {
  if (!btn) return;
  if (loading) {
    btn.dataset.originalText = btn.textContent;
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> ' + (originalText || 'A carregar...');
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.originalText || originalText || '';
  }
};

/* ==========================================================================
   ENVIO DE FORMULÁRIO COM TRATAMENTO DE ERROS
   ========================================================================== */
/* ==========================================================================
   MONITORIZAÇÃO DE AUTENTICAÇÃO
   ========================================================================== */
function _monitorAuthState() {
  const auth = window.firebaseServices && window.firebaseServices.auth;
  if (!auth) return;

  let wasAuthenticated = false;

  if (auth.currentUser) {
    wasAuthenticated = true;
    try { auth.currentUser.getIdTokenResult(true).catch(() => { }); } catch (_) { }
  }

  auth.onAuthStateChanged((user) => {
    if (!user) {
      if (wasAuthenticated) {
        showToast('Sessão encerrada.', 'warning', 'Sessão Terminada');
        logAdminAction('auth_state_change', 'Utilizador desautenticado', 'warning');
        setTimeout(() => { window.location.href = 'admin.html'; }, 1500);
      }
      return;
    }
    wasAuthenticated = true;
    try { user.getIdTokenResult(true).catch(() => { }); } catch (_) { }
  });
}

/* ==========================================================================
   TRATAMENTO GLOBAL DE ERROS
   ========================================================================== */
window.addEventListener('error', (event) => {
  console.error('Erro global:', event.error);
  logAdminAction('global_error', {
    message: event.message,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno
  }, 'error');
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Promessa rejeitada não tratada:', event.reason);
  logAdminAction('unhandled_rejection', {
    reason: String(event.reason)
  }, 'error');
});

/* ==========================================================================
   AUTO-SAVE DE RASCUNHOS DE FORMULÁRIOS
   ========================================================================== */
/* ==========================================================================
   REVERIFICAÇÃO DE PERMISSÕES
   ========================================================================== */
async function _recheckPermissions() {
  const auth = window.firebaseServices && window.firebaseServices.auth;
  if (!auth || !auth.currentUser) return;

  try {
    const token = await auth.currentUser.getIdTokenResult();
    const claims = token.claims || {};
    const hasAdminClaim = claims.admin === true || claims.super_admin === true;
    const hasAnyPerm = Object.values(claims.permissions || {}).some(v => v === true);
    const hasProfilePerm = window.currentUserProfile && window.currentUserProfile.status !== 'suspended';

    if (!hasAdminClaim && !hasAnyPerm && !hasProfilePerm) {
      showToast('A tua permissão de administrador não foi detetada. Contacta o administrador.', 'error', 'Sem Permissões');
      logAdminAction('permission_check', 'Utilizador sem permissões de admin', 'error');
    }
  } catch (_) { }
}

/* ==========================================================================
   EXPORTAÇÃO DE DADOS DE BACKUP
   ========================================================================== */
/* ==========================================================================
   INICIALIZAÇÃO DE SESSÃO E ERROS
   ========================================================================== */
function initSessionGuards() {
  _startSessionMonitor();
  _updateOfflineStatus();
  logAdminAction('session_start', 'Painel de administração aberto', 'info');
  _monitorAuthState();
  _recheckPermissions();
}

function _checkStorageQuota() {
  try {
    const testKey = '__storage_test__';
    localStorage.setItem(testKey, 'x');
    localStorage.removeItem(testKey);
    return true;
  } catch (e) {
    showToast('Espaço de armazenamento local cheio. Alguns recursos podem não funcionar.', 'error', 'Armazenamento Cheio');
    logAdminAction('storage_quota', 'localStorage quota exceeded', 'error');
    return false;
  }
}

_checkStorageQuota();

initSessionGuards();

/* ==========================================================================
   MODO ESCURO EXCLUSIVO NO PAINEL DE ADMINISTRAÇÃO
   ========================================================================== */
document.documentElement.setAttribute('data-theme', 'dark');

/* ==========================================================================
   GESTÃO DE NERD ALERT (DESAFIOS E SUBMISSÕES COM HORA EXATA)
   ========================================================================== */
let selectedNerdChallengeFilter = 'all';
let selectedNerdSubmissionStatusFilter = 'all';

function normalizeNerdAnswerText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function evaluateNerdSubmissionCorrectness(submission, challenge) {
  if (!submission) return false;
  if (submission.status === 'correct') return true;
  if (submission.status === 'incorrect') return false;
  if (challenge && challenge.expectedAnswer && String(challenge.expectedAnswer).trim()) {
    const normSub = normalizeNerdAnswerText(submission.answer);
    const normExpected = normalizeNerdAnswerText(challenge.expectedAnswer);
    if (normSub && normExpected && (normSub === normExpected || normSub.includes(normExpected))) {
      return true;
    }
  }
  return false;
}

function formatNerdExactTimestamp(ms) {
  const d = new Date(Number(ms) || Date.now());
  const pad2 = (n) => String(n).padStart(2, '0');
  const pad3 = (n) => String(n).padStart(3, '0');
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`;
}

window.renderAdminNerdAlert = function () {
  if (!window.db || typeof window.db.getNerdChallenges !== 'function') return;

  const challenges = window.db.getNerdChallenges();
  const activeChallenge = window.db.getActiveNerdChallenge();
  const statusBadge = document.getElementById('nerdSiteStatusBadge');

  if (statusBadge) {
    if (activeChallenge) {
      statusBadge.style.background = 'rgba(16, 185, 129, 0.2)';
      statusBadge.style.color = '#34d399';
      statusBadge.style.border = '1px solid rgba(52, 211, 153, 0.45)';
      statusBadge.innerHTML = `<i class="ri-checkbox-blank-circle-fill" style="font-size: 0.5rem;"></i> Ativo no site: ${escapeHtml(activeChallenge.title || 'Desafio')}`;
    } else {
      statusBadge.style.background = 'rgba(148, 163, 184, 0.16)';
      statusBadge.style.color = 'var(--text-muted)';
      statusBadge.style.border = '1px solid rgba(148, 163, 184, 0.3)';
      statusBadge.innerHTML = '<i class="ri-eye-off-line"></i> Oculto no site (Nenhum desafio ativo)';
    }
  }

  // Atualizar seletor de desafios para a tabela de respostas
  const selectEl = document.getElementById('nerdSubmissionsChallengeSelect');
  if (selectEl) {
    const prevValue = selectedNerdChallengeFilter;
    selectEl.innerHTML = '<option value="all">Todos os Desafios</option>' +
      challenges.map(c => `<option value="${escapeHtml(c.id)}">${c.active ? '● [ATIVO] ' : ''}${escapeHtml(c.title || 'Desafio')}</option>`).join('');
    if (prevValue !== 'all' && challenges.some(c => c.id === prevValue)) {
      selectEl.value = prevValue;
    } else if (activeChallenge && prevValue === 'all' && challenges.length === 1) {
      selectEl.value = activeChallenge.id;
      selectedNerdChallengeFilter = activeChallenge.id;
    } else {
      selectEl.value = 'all';
      selectedNerdChallengeFilter = 'all';
    }
  }

  renderNerdChallengesGrid(challenges);
  renderNerdSubmissionsTable();
};

function renderNerdChallengesGrid(challenges) {
  const grid = document.getElementById('nerdChallengesAdminGrid');
  if (!grid) return;

  if (!challenges || challenges.length === 0) {
    grid.innerHTML = `
      <div class="card-panel" style="grid-column: 1 / -1; text-align: center; padding: 2.5rem 1.5rem;">
        <i class="ri-flashlight-line" style="font-size: 2.4rem; color: #f59e0b; display: block; margin-bottom: 0.5rem;"></i>
        <h3 style="margin: 0 0 0.35rem;">Sem desafios Alerta Nerd criados</h3>
        <p style="color: var(--text-muted); font-size: 0.9rem; max-width: 48ch; margin: 0 auto 1.15rem;">
          Quando criares e ativares um desafio aqui, a página <code>nerd-alert.html</code> fica imediatamente visível no menu do site para os alunos responderem.
        </p>
        <button class="btn-submit-main" onclick="openNerdChallengeModal()">
          <i class="ri-add-line"></i> Criar Primeiro Desafio
        </button>
      </div>`;
    return;
  }

  const allSubs = window.db.getNerdSubmissions();

  grid.innerHTML = challenges.map(c => {
    const subsForChallenge = allSubs.filter(s => s.challengeId === c.id);
    const correctSubs = subsForChallenge.filter(s => evaluateNerdSubmissionCorrectness(s, c));
    const firstWinner = correctSubs.length > 0 ? correctSubs[0] : null;

    return `
      <article class="card-panel poll-admin-card" style="display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; padding: 1.25rem; border: 1px solid ${c.active ? 'rgba(245, 158, 11, 0.55)' : 'rgba(148, 163, 184, 0.16)'};">
        <div>
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.7rem;">
            <span class="badge" style="background: ${c.active ? 'rgba(16, 185, 129, 0.2)' : 'rgba(148, 163, 184, 0.15)'}; color: ${c.active ? '#34d399' : 'var(--text-muted)'}; border: 1px solid ${c.active ? 'rgba(52, 211, 153, 0.4)' : 'rgba(148, 163, 184, 0.25)'};">
              ${c.active ? '● Ativo no Site' : 'Inativo / Oculto'}
            </span>
            <span style="font-size: 0.78rem; color: var(--text-muted);">
              <i class="ri-inbox-archive-line"></i> ${subsForChallenge.length} resposta${subsForChallenge.length === 1 ? '' : 's'}
            </span>
          </div>

          <h3 style="margin: 0 0 0.45rem; font-size: 1.1rem;">${c.portal === 'economia' ? '<span class="badge" style="margin-right:.4rem;background:rgba(251,191,36,.18);color:#fbbf24;">ECONOMIA</span>' : ''}${escapeHtml(c.title || 'Desafio Alerta Nerd')}</h3>
          <p style="margin: 0 0 0.75rem; font-size: 0.88rem; color: var(--text-muted); line-height: 1.45;">${escapeHtml(c.question || '')}</p>

          ${c.expectedAnswer ? `<div style="font-size: 0.78rem; padding: 0.4rem 0.65rem; border-radius: 6px; background: rgba(56, 189, 248, 0.12); color: #38bdf8; margin-bottom: 0.5rem;"><strong>Resposta esperada:</strong> ${escapeHtml(c.expectedAnswer)}</div>` : ''}

          ${firstWinner ? `
            <div style="font-size: 0.8rem; padding: 0.5rem 0.7rem; border-radius: 8px; background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(52, 211, 153, 0.35); color: #6ee7b7;">
              <i class="ri-trophy-fill" style="color: #fbbf24;"></i> <strong>1.º a acertar:</strong> ${escapeHtml(firstWinner.fullName)} (${escapeHtml(firstWinner.studentClass)}) — <span style="font-family: monospace;">${formatNerdExactTimestamp(firstWinner.submittedAt)}</span>
            </div>
          ` : ''}
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.45rem; flex-wrap: wrap; padding-top: 0.75rem; border-top: 1px solid rgba(148, 163, 184, 0.14);">
          <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
            <button type="button" class="btn-action" onclick="toggleNerdChallengeStatus('${escapeHtml(c.id)}')" style="${c.active ? 'color: #f59e0b;' : 'color: #34d399;'}">
              <i class="${c.active ? 'ri-eye-off-line' : 'ri-flashlight-fill'}"></i> ${c.active ? 'Desativar' : 'Ativar no Site'}
            </button>
            <button type="button" class="btn-action" onclick="onNerdChallengeFilterChange('${escapeHtml(c.id)}')">
              <i class="ri-list-Ordered"></i> Ver Respostas (${subsForChallenge.length})
            </button>
          </div>
          <div style="display: flex; gap: 0.35rem;">
            <button type="button" class="btn-action" onclick="openNerdChallengeModal('${escapeHtml(c.id)}')" title="Editar desafio">
              <i class="ri-edit-line"></i>
            </button>
            <button type="button" class="btn-action danger-action" onclick="deleteNerdChallengeItem('${escapeHtml(c.id)}')" title="Eliminar desafio">
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

window.onNerdChallengeFilterChange = function (challengeId) {
  selectedNerdChallengeFilter = challengeId || 'all';
  const selectEl = document.getElementById('nerdSubmissionsChallengeSelect');
  if (selectEl && selectEl.value !== selectedNerdChallengeFilter) {
    selectEl.value = selectedNerdChallengeFilter;
  }
  renderNerdSubmissionsTable();
};

window.setNerdSubmissionStatusFilter = function (status) {
  selectedNerdSubmissionStatusFilter = status || 'all';
  document.querySelectorAll('[data-nerd-sub-filter]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nerdSubFilter === selectedNerdSubmissionStatusFilter);
  });
  renderNerdSubmissionsTable();
};

window.renderNerdSubmissionsTable = function () {
  const tbody = document.getElementById('nerdSubmissionsTbody');
  const winnerBanner = document.getElementById('nerdFirstWinnerBanner');
  if (!tbody || !window.db) return;

  const challenges = window.db.getNerdChallenges();
  const challengesById = new Map(challenges.map(c => [c.id, c]));

  const challengeIdFilter = selectedNerdChallengeFilter === 'all' ? null : selectedNerdChallengeFilter;
  const rawSubs = window.db.getNerdSubmissions(challengeIdFilter); // Já ordenadas por submittedAt ASC (mais rápida primeiro)

  // Calcular a 1.ª pessoa que acertou dentro do filtro de desafio selecionado
  const allCorrectInScope = rawSubs.filter(sub => evaluateNerdSubmissionCorrectness(sub, challengesById.get(sub.challengeId)));
  const firstWinner = allCorrectInScope.length > 0 ? allCorrectInScope[0] : null;

  if (winnerBanner) {
    if (firstWinner) {
      const ch = challengesById.get(firstWinner.challengeId);
      winnerBanner.style.display = 'block';
      winnerBanner.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 0.85rem;">
            <div style="width: 44px; height: 44px; border-radius: 10px; background: rgba(251, 191, 36, 0.2); color: #fbbf24; display: flex; align-items: center; justify-content: center; font-size: 1.45rem; flex-shrink: 0;">
              <i class="ri-trophy-fill"></i>
            </div>
            <div>
              <div style="font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: #6ee7b7; font-weight: 700;">
                1.ª Pessoa a Acertar ${ch ? `· ${escapeHtml(ch.title)}` : ''}
              </div>
              <div style="font-size: 1.05rem; font-weight: 700;">
                ${escapeHtml(firstWinner.fullName || `${firstWinner.firstName} ${firstWinner.lastName}`)}
                <span style="font-size: 0.85rem; color: #a7f3d0; font-weight: 600;">(${escapeHtml(firstWinner.studentClass)})</span>
                · <a href="mailto:${escapeHtml(firstWinner.email)}" style="color: #38bdf8; font-size: 0.85rem;">${escapeHtml(firstWinner.email)}</a>
              </div>
              <div style="font-size: 0.84rem; color: var(--text-muted); margin-top: 0.15rem;">
                Resposta: <strong>"${escapeHtml(firstWinner.answer)}"</strong>
              </div>
            </div>
          </div>
          <div style="text-align: right; font-family: monospace; background: rgba(0,0,0,0.28); padding: 0.45rem 0.8rem; border-radius: 8px; border: 1px solid rgba(52, 211, 153, 0.35);">
            <small style="display: block; font-size: 0.68rem; color: #6ee7b7; text-transform: uppercase;">Hora Exata de Entrega</small>
            <strong style="font-size: 0.95rem; color: #fff;">${formatNerdExactTimestamp(firstWinner.submittedAt)}</strong>
          </div>
        </div>
      `;
    } else {
      winnerBanner.style.display = 'none';
      winnerBanner.innerHTML = '';
    }
  }

  const searchInput = document.getElementById('nerdSubSearchInput');
  const query = String(searchInput?.value || '').trim().toLowerCase();

  const filteredSubs = rawSubs.filter(sub => {
    const ch = challengesById.get(sub.challengeId);
    const isCorrect = evaluateNerdSubmissionCorrectness(sub, ch);

    if (selectedNerdSubmissionStatusFilter === 'correct' && !isCorrect) return false;
    if (selectedNerdSubmissionStatusFilter === 'pending' && sub.status !== 'pending') return false;

    if (query) {
      const hay = `${sub.fullName || ''} ${sub.firstName || ''} ${sub.lastName || ''} ${sub.studentClass || ''} ${sub.email || ''} ${sub.answer || ''} ${sub.challengeTitle || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  if (filteredSubs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2.25rem;">Nenhuma resposta registada para os critérios selecionados.</td></tr>';
    return;
  }

  tbody.innerHTML = filteredSubs.map((sub) => {
    const arrivalOrder = rawSubs.findIndex(item => item.id === sub.id) + 1;
    const ch = challengesById.get(sub.challengeId);
    const isCorrect = evaluateNerdSubmissionCorrectness(sub, ch);
    const isFirstWinner = firstWinner && firstWinner.id === sub.id;

    let statusPill = '<span class="status-badge status-pending">Por Validar</span>';
    if (isFirstWinner) {
      statusPill = '<span class="status-badge status-played" style="background: rgba(245, 158, 11, 0.22); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.45);"><i class="ri-trophy-fill"></i> 1.º a Acertar!</span>';
    } else if (isCorrect) {
      statusPill = '<span class="status-badge status-played"><i class="ri-check-double-line"></i> Acertou</span>';
    } else if (sub.status === 'incorrect') {
      statusPill = '<span class="status-badge status-archived"><i class="ri-close-circle-line"></i> Incorreta</span>';
    }

    return `
      <tr style="${isFirstWinner ? 'background: rgba(16, 185, 129, 0.09);' : ''}">
        <td>
          <div style="display: flex; align-items: center; gap: 0.55rem;">
            <span style="font-weight: 800; font-size: 0.95rem; color: ${isFirstWinner ? '#fbbf24' : 'var(--cascais-blue)'};">#${arrivalOrder}</span>
            <div>
              <strong style="display: block; font-family: monospace; font-size: 0.86rem;">${formatNerdExactTimestamp(sub.submittedAt)}</strong>
              <small style="font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(ch ? ch.title : (sub.challengeTitle || 'Desafio'))}</small>
            </div>
          </div>
        </td>
        <td>
          <strong>${escapeHtml(sub.fullName || `${sub.firstName || ''} ${sub.lastName || ''}`.trim())}</strong>
          <span style="display: inline-block; margin-left: 0.35rem; font-size: 0.74rem; padding: 0.1rem 0.45rem; border-radius: 4px; background: rgba(56, 189, 248, 0.15); color: #38bdf8; font-weight: 700;">
            ${escapeHtml(sub.studentClass || '—')}
          </span>
        </td>
        <td>
          <a href="mailto:${escapeHtml(sub.email || '')}" style="color: #38bdf8; font-size: 0.85rem;">${escapeHtml(sub.email || '—')}</a>
        </td>
        <td style="max-width: 320px; overflow-wrap: anywhere;">
          <div style="font-weight: 600;">${escapeHtml(sub.answer || '')}</div>
        </td>
        <td>${statusPill}</td>
        <td style="text-align: right; white-space: nowrap;">
          <button type="button" class="btn-action" title="Marcar como Resposta Certa" onclick="markNerdSubmissionStatus('${escapeHtml(sub.id)}', 'correct')" style="color: #34d399;">
            <i class="ri-check-line"></i> Certa
          </button>
          <button type="button" class="btn-action" title="Marcar como Incorreta" onclick="markNerdSubmissionStatus('${escapeHtml(sub.id)}', 'incorrect')" style="color: #f87171;">
            <i class="ri-close-line"></i> Errada
          </button>
          <button type="button" class="btn-action danger-action" title="Eliminar resposta" onclick="deleteNerdSubmissionItem('${escapeHtml(sub.id)}')">
            <i class="ri-delete-bin-line"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
};

window.openNerdChallengeModal = function (id = '') {
  const modalTitle = document.getElementById('nerdChallengeModalTitle');
  const idInput = document.getElementById('nerdChallengeIdInput');
  const titleInput = document.getElementById('nerdChallengeTitleInput');
  const activeInput = document.getElementById('nerdChallengeActiveInput');
  const questionInput = document.getElementById('nerdChallengeQuestionInput');
  const expectedInput = document.getElementById('nerdChallengeExpectedAnswerInput');
  const hintInput = document.getElementById('nerdChallengeHintInput');
  const prizeInput = document.getElementById('nerdChallengePrizeInput');
  const imageInput = document.getElementById('nerdChallengeImageInput');
  const deleteBtn = document.getElementById('nerdChallengeDeleteBtn');
  const portalInput = document.getElementById('nerdChallengePortalInput');

  if (id) {
    const existing = window.db.getNerdChallenges().find(c => c.id === id);
    if (!existing) return;
    if (modalTitle) modalTitle.textContent = 'Editar Desafio Alerta Nerd';
    if (idInput) idInput.value = existing.id;
    if (titleInput) titleInput.value = existing.title || '';
    if (activeInput) activeInput.value = existing.active ? 'true' : 'false';
    if (questionInput) questionInput.value = existing.question || '';
    if (expectedInput) expectedInput.value = existing.expectedAnswer || '';
    if (hintInput) hintInput.value = existing.hint || '';
    if (prizeInput) prizeInput.value = existing.prize || '';
    if (imageInput) imageInput.value = existing.image || '';
    if (portalInput) portalInput.value = existing.portal || 'main';
    if (deleteBtn) deleteBtn.style.display = 'inline-flex';
  } else {
    if (modalTitle) modalTitle.textContent = 'Novo Desafio Alerta Nerd';
    if (idInput) idInput.value = '';
    if (titleInput) titleInput.value = '';
    if (activeInput) activeInput.value = 'true';
    if (questionInput) questionInput.value = '';
    if (expectedInput) expectedInput.value = '';
    if (hintInput) hintInput.value = '';
    if (prizeInput) prizeInput.value = '';
    if (imageInput) imageInput.value = '';
    if (portalInput) portalInput.value = 'main';
    if (deleteBtn) deleteBtn.style.display = 'none';
  }

  openModal('nerdChallengeModal');
};

window.handleNerdChallengeImageUpload = async function (inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  try {
    if (typeof window.imageFileToBase64 !== 'function') {
      showToast('Conversor Base64 indisponível.', 'error');
      return;
    }
    showToast('A otimizar imagem para Base64...', 'info');
    const converted = await window.imageFileToBase64(file, { maxWidth: 1100, maxHeight: 1100, quality: 0.84 });
    const imageInput = document.getElementById('nerdChallengeImageInput');
    if (imageInput && converted?.dataUrl) {
      imageInput.value = converted.dataUrl;
      showToast(`Imagem pronta (${converted.sizeKB} KB em Base64)!`, 'success');
    }
  } catch (err) {
    showToast(err.message || 'Erro ao converter imagem.', 'error');
  } finally {
    inputEl.value = '';
  }
};

window.saveNerdChallengeForm = async function (event) {
  event.preventDefault();
  const id = document.getElementById('nerdChallengeIdInput')?.value?.trim() || '';
  const title = document.getElementById('nerdChallengeTitleInput')?.value?.trim() || '';
  const active = document.getElementById('nerdChallengeActiveInput')?.value === 'true';
  const question = document.getElementById('nerdChallengeQuestionInput')?.value?.trim() || '';
  const expectedAnswer = document.getElementById('nerdChallengeExpectedAnswerInput')?.value?.trim() || '';
  const hint = document.getElementById('nerdChallengeHintInput')?.value?.trim() || '';
  const prize = document.getElementById('nerdChallengePrizeInput')?.value?.trim() || '';
  const image = document.getElementById('nerdChallengeImageInput')?.value?.trim() || '';
  const portal = document.getElementById('nerdChallengePortalInput')?.value === 'economia' ? 'economia' : 'main';

  if (!title || !question) {
    showToast('Preenche o título e a pergunta do desafio.', 'warning');
    return;
  }

  const saved = window.db.saveNerdChallenge({
    id: id || undefined,
    title,
    active,
    question,
    expectedAnswer,
    hint,
    prize,
    image,
    portal
  });

  if (saved && saved._writePromise) {
    try { await saved._writePromise; } catch (_) {}
  }

  closeModal('nerdChallengeModal');
  renderAdminNerdAlert();
  updateKPIs();
  showToast(active ? 'Desafio guardado e ATIVO no site!' : 'Desafio guardado (oculto no site).', 'success');
};

window.toggleNerdChallengeStatus = async function (id) {
  const updated = window.db.toggleNerdChallengeActive(id);
  if (updated && updated._writePromise) {
    try { await updated._writePromise; } catch (_) {}
  }
  renderAdminNerdAlert();
  updateKPIs();
  if (updated) {
    showToast(updated.active ? 'Desafio ativado! A página Alerta Nerd está agora visível no site.' : 'Desafio desativado e ocultado do site.', 'info');
  }
};

window.deleteOpenNerdChallenge = function () {
  const id = document.getElementById('nerdChallengeIdInput')?.value;
  if (!id) return;
  deleteNerdChallengeItem(id);
  closeModal('nerdChallengeModal');
};

window.deleteNerdChallengeItem = function (id) {
  if (!confirm('Eliminar este desafio Alerta Nerd?')) return;
  window.db.deleteNerdChallenge(id);
  renderAdminNerdAlert();
  updateKPIs();
  showToast('Desafio eliminado.', 'info');
};

window.markNerdSubmissionStatus = function (id, status) {
  window.db.updateNerdSubmissionStatus(id, status);
  renderAdminNerdAlert();
  showToast(status === 'correct' ? 'Resposta marcada como CERTA!' : 'Resposta marcada como incorreta.', 'success');
};

window.deleteNerdSubmissionItem = function (id) {
  if (!confirm('Eliminar esta submissão de aluno?')) return;
  window.db.deleteNerdSubmission(id);
  renderAdminNerdAlert();
  updateKPIs();
  showToast('Submissão eliminada.', 'info');
};

window.exportNerdSubmissionsCSV = function () {
  const challengeIdFilter = selectedNerdChallengeFilter === 'all' ? null : selectedNerdChallengeFilter;
  const subs = window.db.getNerdSubmissions(challengeIdFilter);
  if (!subs.length) {
    showToast('Não existem respostas para exportar.', 'warning');
    return;
  }
  const challengesById = new Map(window.db.getNerdChallenges().map(c => [c.id, c]));
  const headers = ['Ordem', 'Hora Exata', 'ISO Timestamp', 'Desafio', 'Nome', 'Apelido', 'Turma', 'Email', 'Resposta', 'Validacao'];
  const rows = subs.map((s, idx) => {
    const ch = challengesById.get(s.challengeId);
    const isCorrect = evaluateNerdSubmissionCorrectness(s, ch);
    const cols = [
      idx + 1,
      formatNerdExactTimestamp(s.submittedAt),
      s.submittedAtIso || '',
      ch ? ch.title : (s.challengeTitle || ''),
      s.firstName || '',
      s.lastName || '',
      s.studentClass || '',
      s.email || '',
      s.answer || '',
      isCorrect ? 'CERTA' : (s.status === 'incorrect' ? 'INCORRETA' : 'POR VALIDAR')
    ];
    return cols.map(val => `"${String(val).replace(/"/g, '""')}"`).join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nerd-alert-respostas-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

/* ==========================================================================
   GESTÃO DA PÁGINA PÚBLICA DA EQUIPA (equipa.html — FOTO, NOME E CARGO)
   ========================================================================== */

document.addEventListener('radio-db-updated', (e) => {
  if (!e.detail || e.detail.collection === 'teamMembers') {
    if (typeof renderAdminTeamMembers === 'function') renderAdminTeamMembers();
  }
});

function getAdminTeamInitials(name) {
  const parts = String(name || 'WR').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

window.renderAdminTeamMembers = function () {
  const grid = document.getElementById('teamMembersAdminGrid');
  if (!grid || !window.db || typeof window.db.getTeamMembers !== 'function') return;

  const members = window.db.getTeamMembers();

  if (members.length === 0) {
    grid.innerHTML = `
      <div class="card-panel" style="grid-column: 1 / -1; text-align: center; padding: 2.5rem 1.5rem;">
        <i class="ri-team-line" style="font-size: 2.4rem; color: #f472b6; display: block; margin-bottom: 0.6rem;"></i>
        <h3 style="margin: 0 0 0.35rem;">Ainda não adicionaste membros à página da Equipa</h3>
        <p style="color: var(--text-muted); font-size: 0.88rem; max-width: 520px; margin: 0 auto 1.2rem;">
          Adiciona o nome e o cargo de cada elemento da rádio. As fotografias podem ser carregadas agora ou adicionadas mais tarde quando estiverem prontas (convertidas gratuitamente para Base64).
        </p>
        <button class="btn-submit-main" onclick="openTeamMemberModal()">
          <i class="ri-user-add-line"></i> Adicionar Primeiro Membro
        </button>
      </div>
    `;
    return;
  }

  grid.innerHTML = members.map(member => {
    const hasPhoto = Boolean(member.photo && String(member.photo).trim());
    const initials = getAdminTeamInitials(member.name);
    const safeId = escapeHtml(member.id);

    return `
      <div class="card-panel" style="padding: 1.15rem 1.25rem; display: flex; flex-direction: column; gap: 0.9rem;">
        <div style="display: flex; align-items: center; gap: 0.95rem;">
          <div style="width: 68px; height: 68px; border-radius: 12px; overflow: hidden; flex-shrink: 0; background: #1e293b; border: 2px solid ${hasPhoto ? 'rgba(52, 211, 153, 0.45)' : 'rgba(244, 114, 182, 0.4)'}; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.35rem; color: #f8fafc; position: relative;">
            ${hasPhoto ? `
              <img src="${escapeHtml(member.photo)}" alt="${escapeHtml(member.name)}" style="width: 100%; height: 100%; object-fit: cover;">
            ` : `
              <span>${escapeHtml(initials)}</span>
            `}
          </div>
          <div style="min-width: 0; flex: 1;">
            <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.25rem;">
              <span class="badge ${hasPhoto ? 'badge-success' : 'badge-warning'}" style="font-size: 0.66rem;">
                <i class="${hasPhoto ? 'ri-camera-check-line' : 'ri-camera-off-line'}"></i> ${hasPhoto ? 'Com Foto' : 'Sem Foto (Avatar)'}
              </span>
              ${member.bio ? `<span class="badge" style="font-size: 0.66rem; background: rgba(228, 35, 42, 0.22); color: #fda4af; border: 1px solid rgba(228, 35, 42, 0.45);">${escapeHtml(member.bio)}</span>` : ''}
              ${member.socialEnabled && member.socialUrl ? `<span class="badge badge-info" style="font-size: 0.66rem;"><i class="ri-share-box-line"></i> Rede Social Ativa</span>` : ''}
              <span class="badge" style="font-size: 0.66rem; background: rgba(148, 163, 184, 0.14);">Ordem #${Number(member.order) || 10}</span>
            </div>
            <h4 style="margin: 0; font-size: 1.05rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(member.name)}</h4>
            <div style="font-size: 0.82rem; color: #f472b6; font-weight: 600; margin-top: 0.15rem;">${escapeHtml(member.role || 'Equipa Rádio Wave')}</div>
            ${member.socialEnabled && member.socialUrl ? `<div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.15rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"><i class="ri-link"></i> ${escapeHtml(member.socialUrl)}</div>` : ''}
          </div>
        </div>

        <div style="display: flex; gap: 0.45rem; flex-wrap: wrap; margin-top: auto; padding-top: 0.65rem; border-top: 1px solid rgba(148, 163, 184, 0.14);">
          <label class="btn-action" style="flex: 1; justify-content: center; cursor: pointer; margin: 0; border-color: rgba(236, 72, 153, 0.4); color: #f472b6;" title="Carregar ou atualizar fotografia deste membro (PNG/JPG para Base64)">
            <i class="ri-upload-cloud-2-line"></i> ${hasPhoto ? 'Trocar Foto' : 'Carregar Foto'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display: none;" onchange="quickUploadTeamMemberPhoto('${safeId}', this)">
          </label>
          <button type="button" class="btn-action" onclick="openTeamMemberModal('${safeId}')" title="Editar dados">
            <i class="ri-edit-line"></i> Editar
          </button>
          <button type="button" class="btn-action danger-action" onclick="deleteTeamMemberItem('${safeId}')" title="Eliminar membro">
            <i class="ri-delete-bin-line"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
};

window.updateTeamMemberModalPhotoPreview = function (photoValue) {
  const val = String(photoValue || '').trim();
  const imgEl = document.getElementById('teamMemberPhotoPreviewImg');
  const initialsEl = document.getElementById('teamMemberPhotoPreviewInitials');
  const clearBtn = document.getElementById('teamMemberClearPhotoBtn');
  const statusEl = document.getElementById('teamMemberPhotoStatus');

  if (val) {
    if (imgEl) {
      imgEl.src = val;
      imgEl.style.display = 'block';
    }
    if (initialsEl) initialsEl.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'inline-flex';
    if (statusEl) {
      if (val.startsWith('data:image/')) {
        const kb = Math.max(1, Math.round((val.length * 0.75) / 1024));
        statusEl.textContent = `Fotografia pronta em Base64 gratuito (${kb} KB).`;
        statusEl.style.color = '#34d399';
      } else {
        statusEl.textContent = 'Fotografia definida por URL.';
        statusEl.style.color = '#38bdf8';
      }
    }
  } else {
    if (imgEl) {
      imgEl.src = '';
      imgEl.style.display = 'none';
    }
    if (initialsEl) {
      const nameVal = document.getElementById('teamMemberNameInput')?.value || '';
      initialsEl.innerHTML = nameVal.trim() ? escapeHtml(getAdminTeamInitials(nameVal)) : '<i class="ri-user-smile-line"></i>';
      initialsEl.style.display = 'inline';
    }
    if (clearBtn) clearBtn.style.display = 'none';
    if (statusEl) {
      statusEl.textContent = 'Se deixares sem foto, o site mostra um avatar com as iniciais até carregares a fotografia.';
      statusEl.style.color = 'var(--text-muted)';
    }
  }
};

window.clearTeamMemberPhoto = function () {
  const input = document.getElementById('teamMemberPhotoInput');
  const fileInput = document.getElementById('teamMemberPhotoFileInput');
  if (input) input.value = '';
  if (fileInput) fileInput.value = '';
  updateTeamMemberModalPhotoPreview('');
};

window.handleTeamMemberPhotoUpload = async function (inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file || typeof window.imageFileToBase64 !== 'function') return;
  try {
    showToast('A otimizar fotografia do membro para Base64...', 'info');
    const res = await window.imageFileToBase64(file, {
      maxWidth: 640,
      maxHeight: 720,
      quality: 0.84,
      maxBase64Chars: 240000
    });
    const photoInput = document.getElementById('teamMemberPhotoInput');
    if (photoInput) photoInput.value = res.dataUrl;
    updateTeamMemberModalPhotoPreview(res.dataUrl);
    showToast(`Fotografia carregada (${res.sizeKB} KB em Base64).`, 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao carregar a fotografia.', 'error');
  } finally {
    inputEl.value = '';
  }
};

window.quickUploadTeamMemberPhoto = async function (memberId, inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file || !memberId || typeof window.imageFileToBase64 !== 'function') return;
  const existing = window.db.getTeamMembers().find(m => m.id === memberId);
  if (!existing) return;

  try {
    showToast(`A carregar foto de ${existing.name}...`, 'info');
    const res = await window.imageFileToBase64(file, {
      maxWidth: 640,
      maxHeight: 720,
      quality: 0.84,
      maxBase64Chars: 240000
    });
    const saved = window.db.saveTeamMember({
      ...existing,
      photo: res.dataUrl
    });
    if (saved && saved._writePromise) {
      try { await saved._writePromise; } catch (_) {}
    }
    renderAdminTeamMembers();
    showToast(`Fotografia de ${existing.name} atualizada com sucesso!`, 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao atualizar a fotografia.', 'error');
  } finally {
    inputEl.value = '';
  }
};

window.toggleTeamMemberSocialInput = function (checked) {
  const wrap = document.getElementById('teamMemberSocialUrlWrap');
  if (wrap) {
    wrap.style.display = checked ? 'block' : 'none';
  }
};

window.openTeamMemberModal = function (id = null) {
  const members = window.db.getTeamMembers();
  const existing = id ? members.find(m => m.id === id) : null;

  document.getElementById('teamMemberModalTitle').textContent = existing
    ? 'Editar Membro da Equipa'
    : 'Adicionar Membro da Equipa';

  document.getElementById('teamMemberIdInput').value = existing ? existing.id : '';
  document.getElementById('teamMemberNameInput').value = existing ? (existing.name || '') : '';
  document.getElementById('teamMemberRoleInput').value = existing ? (existing.role || '') : '';
  document.getElementById('teamMemberBioInput').value = existing ? (existing.bio || '') : '';
  document.getElementById('teamMemberOrderInput').value = existing && Number.isFinite(Number(existing.order))
    ? Number(existing.order)
    : (members.length + 1);
  document.getElementById('teamMemberPhotoInput').value = existing ? (existing.photo || '') : '';

  const socialEnabled = Boolean(existing && existing.socialEnabled);
  const socialCheck = document.getElementById('teamMemberSocialEnabledInput');
  const socialUrlInput = document.getElementById('teamMemberSocialUrlInput');
  if (socialCheck) socialCheck.checked = socialEnabled;
  if (socialUrlInput) socialUrlInput.value = existing ? (existing.socialUrl || '') : '';
  toggleTeamMemberSocialInput(socialEnabled);

  updateTeamMemberModalPhotoPreview(existing ? (existing.photo || '') : '');

  const delBtn = document.getElementById('teamMemberDeleteBtn');
  if (delBtn) delBtn.style.display = existing ? 'inline-flex' : 'none';

  const modal = document.getElementById('teamMemberModal');
  if (modal) modal.classList.add('active');
};

window.saveTeamMemberForm = async function (event) {
  event.preventDefault();
  const id = document.getElementById('teamMemberIdInput')?.value?.trim() || '';
  const name = document.getElementById('teamMemberNameInput')?.value?.trim() || '';
  const role = document.getElementById('teamMemberRoleInput')?.value?.trim() || '';
  const bio = document.getElementById('teamMemberBioInput')?.value?.trim() || '';
  const order = Number(document.getElementById('teamMemberOrderInput')?.value) || 10;
  const photo = document.getElementById('teamMemberPhotoInput')?.value?.trim() || '';
  const socialEnabled = Boolean(document.getElementById('teamMemberSocialEnabledInput')?.checked);
  const socialUrl = document.getElementById('teamMemberSocialUrlInput')?.value?.trim() || '';

  if (!name || !role) {
    showToast('Preenche pelo menos o nome e o cargo do membro.', 'warning');
    return;
  }

  if (socialEnabled && !socialUrl) {
    showToast('Indica o link ou @ da rede social, ou desativa a opção de abrir rede social.', 'warning');
    return;
  }

  const saved = window.db.saveTeamMember({
    id: id || undefined,
    name,
    role,
    bio,
    order,
    photo,
    socialEnabled: socialEnabled && Boolean(socialUrl),
    socialUrl
  });

  if (saved && saved._writePromise) {
    try { await saved._writePromise; } catch (_) {}
  }

  closeModal('teamMemberModal');
  renderAdminTeamMembers();
  showToast(`Membro "${name}" guardado na página da Equipa!`, 'success');
};

window.deleteOpenTeamMember = function () {
  const id = document.getElementById('teamMemberIdInput')?.value;
  if (!id) return;
  deleteTeamMemberItem(id);
  closeModal('teamMemberModal');
};

window.deleteTeamMemberItem = function (id) {
  if (!confirm('Remover este membro da página pública da Equipa?')) return;
  window.db.deleteTeamMember(id);
  renderAdminTeamMembers();
  showToast('Membro removido da equipa.', 'info');
};

/* ==========================================================================
   MODO DE MANUTENÇÃO DO SITE (ATIVAR / DESATIVAR A QUALQUER MOMENTO NO ADMIN)
   ========================================================================== */
function renderAdminMaintenanceUI() {
  if (!window.db || typeof window.db.getSiteMaintenance !== 'function') return;
  const state = window.db.getSiteMaintenance();
  const isEnabled = Boolean(state.enabled);

  // 1. Botão na Topbar Editorial
  const topBtn = document.getElementById('btnTopbarMaintenance');
  const topDot = document.getElementById('topbarMaintDot');
  const topLabel = document.getElementById('topbarMaintLabel');
  if (topBtn && topDot && topLabel) {
    if (isEnabled) {
      topBtn.style.borderColor = 'rgba(245, 158, 11, 0.65)';
      topBtn.style.background = 'rgba(245, 158, 11, 0.14)';
      topBtn.style.color = '#fbbf24';
      topDot.style.background = '#f59e0b';
      topDot.style.boxShadow = '0 0 10px #f59e0b';
      topLabel.textContent = 'EM MANUTENÇÃO';
    } else {
      topBtn.style.borderColor = 'rgba(16, 185, 129, 0.4)';
      topBtn.style.background = '';
      topBtn.style.color = '#34d399';
      topDot.style.background = '#10b981';
      topDot.style.boxShadow = '0 0 8px #10b981';
      topLabel.textContent = 'Site Online';
    }
  }

  // 2. Botão na Topbar Ao Vivo
  const aoVivoBtn = document.getElementById('btnAoVivoMaintenance');
  const aoVivoLabel = document.getElementById('aoVivoMaintLabel');
  if (aoVivoBtn && aoVivoLabel) {
    if (isEnabled) {
      aoVivoBtn.style.borderColor = 'rgba(245, 158, 11, 0.65)';
      aoVivoBtn.style.color = '#fbbf24';
      aoVivoLabel.textContent = 'Em Manutenção';
    } else {
      aoVivoBtn.style.borderColor = '';
      aoVivoBtn.style.color = '';
      aoVivoLabel.textContent = 'Manutenção';
    }
  }

  // 3. Modal de Controlo de Manutenção
  const statusBox = document.getElementById('maintModalStatusBox');
  const statusIcon = document.getElementById('maintModalStatusIcon');
  const statusTitle = document.getElementById('maintModalStatusTitle');
  const statusSub = document.getElementById('maintModalStatusSub');
  const toggleBtn = document.getElementById('btnToggleMaintenanceNow');
  const msgInput = document.getElementById('maintenanceCustomMsgInput');

  if (statusBox && statusIcon && statusTitle && statusSub && toggleBtn) {
    if (isEnabled) {
      statusBox.style.background = 'rgba(245, 158, 11, 0.12)';
      statusBox.style.borderColor = 'rgba(245, 158, 11, 0.45)';
      statusIcon.style.background = 'rgba(245, 158, 11, 0.22)';
      statusIcon.style.color = '#fbbf24';
      statusIcon.innerHTML = '<i class="ri-tools-fill"></i>';
      statusTitle.textContent = 'Site em Manutenção (Bloqueado ao Público)';
      statusSub.textContent = 'Os visitantes são redirecionados para manutencao.html. O Admin permanece acessível.';
      toggleBtn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
      toggleBtn.innerHTML = '<i class="ri-lock-unlock-line"></i> Desativar Manutenção (Abrir Site)';
    } else {
      statusBox.style.background = 'rgba(16, 185, 129, 0.1)';
      statusBox.style.borderColor = 'rgba(16, 185, 129, 0.35)';
      statusIcon.style.background = 'rgba(16, 185, 129, 0.2)';
      statusIcon.style.color = '#34d399';
      statusIcon.innerHTML = '<i class="ri-checkbox-circle-fill"></i>';
      statusTitle.textContent = 'Site Público Online';
      statusSub.textContent = 'Todos os visitantes podem navegar normalmente no site.';
      toggleBtn.style.background = '';
      toggleBtn.innerHTML = '<i class="ri-tools-fill"></i> Ativar Manutenção Agora';
    }
  }

  if (msgInput && document.activeElement !== msgInput) {
    msgInput.value = state.message || '';
  }
}

window.openSiteMaintenanceModal = function () {
  renderAdminMaintenanceUI();
  const modal = document.getElementById('siteMaintenanceModal');
  if (modal) modal.classList.add('active');
};

window.toggleSiteMaintenanceNow = async function () {
  if (!window.db || typeof window.db.getSiteMaintenance !== 'function') return;
  const current = window.db.getSiteMaintenance();
  const nextEnabled = !current.enabled;
  const msgInput = document.getElementById('maintenanceCustomMsgInput');
  const message = msgInput ? msgInput.value.trim() : current.message;
  const userEmail = window.firebaseServices?.auth?.currentUser?.email || 'Admin';

  const saved = window.db.setSiteMaintenance(nextEnabled, {
    message,
    updatedBy: userEmail
  });

  renderAdminMaintenanceUI();

  if (saved && saved._writePromise) {
    try { await saved._writePromise; } catch (_) {}
  }

  if (nextEnabled) {
    showToast('Modo de Manutenção ATIVADO! O site público encontra-se agora trancado para visitantes.', 'warning');
  } else {
    showToast('Modo de Manutenção DESATIVADO! O site está novamente aberto ao público.', 'success');
  }
};

window.saveMaintenanceCustomMessage = async function () {
  if (!window.db || typeof window.db.getSiteMaintenance !== 'function') return;
  const current = window.db.getSiteMaintenance();
  const msgInput = document.getElementById('maintenanceCustomMsgInput');
  const message = msgInput ? msgInput.value.trim() : '';
  const userEmail = window.firebaseServices?.auth?.currentUser?.email || 'Admin';

  const saved = window.db.setSiteMaintenance(current.enabled, {
    message,
    updatedBy: userEmail
  });

  if (saved && saved._writePromise) {
    try { await saved._writePromise; } catch (_) {}
  }

  renderAdminMaintenanceUI();
  showToast('Mensagem da página de manutenção atualizada!', 'success');
};

window.copyMaintenanceUnlockLink = function () {
  const baseUrl = window.location.href.replace(/\/admin\.html.*$/i, '/index.html');
  const unlockUrl = `${baseUrl}?unlock=OlhaAOnda1@`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(unlockUrl).then(() => {
      showToast('Link de acesso direto copiado para a área de transferência!', 'success');
    }).catch(() => {});
  }
};

/* ==========================================================================
   VISIBILIDADE DO SITE & GESTÃO DE PÁGINAS EM BETA (FEATURE FLAGS)
   ========================================================================== */
const ADMIN_CONFIGURABLE_PAGES = [
  { key: 'economia.html', title: 'Economia em Frequência', desc: 'Canal temático com 3 podcasts e rubrica Sabias que... Economia', icon: 'ri-money-dollar-circle-line', colorClass: 'is-emerald' },
  { key: 'sabes-que.html', title: 'Sabias que... (Disciplinas)', desc: 'Arquivo geral de curiosidades e factos educativos por disciplina', icon: 'ri-lightbulb-line', colorClass: 'is-amber' },
  { key: 'podcasts.html', title: 'Podcasts Oficiais', desc: 'Catálogo geral de programas de rádio e leitor multimédia', icon: 'ri-headphone-line', colorClass: 'is-purple' },
  { key: 'noticias.html', title: 'Notícias & Blog', desc: 'Mural de novidades escolares, artigos com capa e fontes', icon: 'ri-newspaper-line', colorClass: 'is-sky' },
  { key: 'pedir-musica.html', title: 'Pedir Música (Alunos)', desc: 'Formulário aberto de sugestões de músicas para os intervalos', icon: 'ri-music-2-line', colorClass: 'is-amber' },
  { key: 'DT.html', title: 'Diretores de Turma (DTs)', desc: 'Portal exclusivo para DTs enviarem as 10 músicas semanais da turma', icon: 'ri-graduation-cap-line', colorClass: 'is-sky' },
  { key: 'vote.html', title: 'Votações & Sondagens', desc: 'Página pública de sondagens interativas da rádio', icon: 'ri-bar-chart-2-line', colorClass: 'is-purple' },
  { key: 'nerd-alert.html', title: 'Alerta Nerd (Desafios)', desc: 'Página de resposta cronológica ao desafio ativo', icon: 'ri-flashlight-line', colorClass: 'is-amber' },
  { key: 'equipa.html', title: 'Equipa da Rádio', desc: 'Apresentação dos alunos locutores, técnicos e coordenação', icon: 'ri-team-line', colorClass: 'is-emerald' },
  { key: 'mensagem.html', title: 'Fala Connosco (Mensagens)', desc: 'Canal direto de envio de mensagens para o estúdio da rádio', icon: 'ri-chat-1-line', colorClass: 'is-sky' }
];

const ADMIN_CONFIGURABLE_SECTIONS = [
  { key: 'home-news', title: 'Mural de Notícias na Homepage', desc: 'Grelha de artigos em destaque na página inicial (index.html)', page: 'index.html', icon: 'ri-newspaper-line' },
  { key: 'home-podcasts', title: 'Últimos Episódios na Homepage', desc: 'Grelha dos episódios mais recentes na página inicial (index.html)', page: 'index.html', icon: 'ri-headphone-line' },
  { key: 'home-sabias-que', title: 'Secção Sabias que... na Homepage', desc: 'Grelha de curiosidades rápidas na página inicial (index.html)', page: 'index.html', icon: 'ri-lightbulb-line' },
  { key: 'home-manifesto', title: 'Manifesto "Feita por alunos"', desc: 'Bloco institucional no final da página inicial (index.html)', page: 'index.html', icon: 'ri-information-line' },
  { key: 'econ-sabias-que', title: 'Rubrica Sabias que... Economia', desc: 'Secção de curiosidades na página de Economia em Frequência', page: 'economia.html', icon: 'ri-lightbulb-flash-line' },
  { key: 'econ-podcasts', title: '3 Podcasts de Economia', desc: 'Bloco com as 3 séries temáticas de áudio em Economia', page: 'economia.html', icon: 'ri-mic-line' }
];

window.openSiteVisibilityModal = function () {
  renderAdminVisibilityUI();
  const modal = document.getElementById('siteVisibilityModal');
  if (modal) modal.classList.add('active');
};

function renderAdminVisibilityUI() {
  if (!window.db || typeof window.db.getSiteVisibility !== 'function') return;
  const state = window.db.getSiteVisibility();
  const pages = state.pages || {};
  const sections = state.sections || {};

  // 1. Atualizar botão e badge na Topbar
  const hiddenPagesCount = Object.keys(pages).filter(k => pages[k] === false).length;
  const topBadge = document.getElementById('topbarVisBadge');
  if (topBadge) {
    if (hiddenPagesCount > 0) {
      topBadge.textContent = `${hiddenPagesCount} Beta`;
      topBadge.style.display = 'inline-block';
    } else {
      topBadge.style.display = 'none';
    }
  }

  // 2. Renderizar Grelha de Páginas
  const pagesContainer = document.getElementById('visPagesGrid');
  if (pagesContainer) {
    pagesContainer.innerHTML = ADMIN_CONFIGURABLE_PAGES.map(item => {
      const isVisible = pages[item.key] !== false;
      return `
        <div class="vis-item-card ${isVisible ? '' : 'is-hidden-beta'}">
          <div class="vis-item-left">
            <div class="vis-item-icon ${item.colorClass || ''}">
              <i class="${item.icon || 'ri-file-line'}"></i>
            </div>
            <div class="vis-item-info">
              <strong>${escapeHtml(item.title)}</strong>
              <small>${escapeHtml(item.desc)} &bull; <code>${item.key}</code></small>
            </div>
          </div>
          <div class="vis-item-actions">
            <a href="${item.key}?preview=beta" target="_blank" rel="noopener" class="btn-action btn-sm" title="Testar página como administrador">
              <i class="ri-external-link-line"></i> Testar
            </a>
            <span class="vis-badge ${isVisible ? 'is-public' : 'is-beta'}">
              <i class="${isVisible ? 'ri-check-line' : 'ri-flask-line'}"></i>
              ${isVisible ? 'Público' : 'Oculto (Beta)'}
            </span>
            <label class="vis-switch" title="${isVisible ? 'Clique para ocultar esta página do público geral (Modo Beta)' : 'Clique para tornar esta página pública para todos'}">
              <input type="checkbox" ${isVisible ? 'checked' : ''} onchange="toggleAdminPageVisibility('${item.key}')">
              <span class="vis-slider"></span>
            </label>
          </div>
        </div>
      `;
    }).join('');
  }

  // 3. Renderizar Grelha de Secções
  const sectionsContainer = document.getElementById('visSectionsGrid');
  if (sectionsContainer) {
    sectionsContainer.innerHTML = ADMIN_CONFIGURABLE_SECTIONS.map(item => {
      const isVisible = sections[item.key] !== false;
      return `
        <div class="vis-item-card ${isVisible ? '' : 'is-hidden-beta'}">
          <div class="vis-item-left">
            <div class="vis-item-icon">
              <i class="${item.icon || 'ri-layout-line'}"></i>
            </div>
            <div class="vis-item-info">
              <strong>${escapeHtml(item.title)}</strong>
              <small>${escapeHtml(item.desc)} &bull; <code>${item.page}</code></small>
            </div>
          </div>
          <div class="vis-item-actions">
            <span class="vis-badge ${isVisible ? 'is-public' : 'is-beta'}">
              <i class="${isVisible ? 'ri-check-line' : 'ri-eye-off-line'}"></i>
              ${isVisible ? 'Visível' : 'Oculta'}
            </span>
            <label class="vis-switch" title="${isVisible ? 'Clique para ocultar esta secção' : 'Clique para mostrar esta secção'}">
              <input type="checkbox" ${isVisible ? 'checked' : ''} onchange="toggleAdminSectionVisibility('${item.key}')">
              <span class="vis-slider"></span>
            </label>
          </div>
        </div>
      `;
    }).join('');
  }

  // 4. Aviso de atualização
  const notice = document.getElementById('visLastUpdatedNotice');
  if (notice && state.updatedAt) {
    const d = new Date(state.updatedAt);
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    notice.textContent = `Atualizado às ${timeStr} por ${state.updatedBy || 'Admin'}`;
  }
}

window.toggleAdminPageVisibility = async function (pageKey) {
  if (!window.db || typeof window.db.togglePageVisibility !== 'function') return;
  const current = window.db.getSiteVisibility();
  const willBeVisible = !(current.pages[pageKey] !== false);
  const userEmail = window.firebaseServices?.auth?.currentUser?.email || 'Admin';

  const pageDef = ADMIN_CONFIGURABLE_PAGES.find(p => p.key === pageKey);
  const pageName = pageDef ? pageDef.title : pageKey;

  const res = window.db.togglePageVisibility(pageKey, willBeVisible);
  renderAdminVisibilityUI();

  if (res && res._writePromise) {
    try { await res._writePromise; } catch (_) {}
  }

  if (willBeVisible) {
    showToast(`Página "${pageName}" agora está PÚBLICA e visível para todos no site!`, 'success');
  } else {
    showToast(`Página "${pageName}" está agora OCULTA (Modo Beta). Apenas administradores conseguem aceder.`, 'warning');
  }
};

window.toggleAdminSectionVisibility = async function (sectionKey) {
  if (!window.db || typeof window.db.toggleSectionVisibility !== 'function') return;
  const current = window.db.getSiteVisibility();
  const willBeVisible = !(current.sections[sectionKey] !== false);

  const secDef = ADMIN_CONFIGURABLE_SECTIONS.find(s => s.key === sectionKey);
  const secName = secDef ? secDef.title : sectionKey;

  const res = window.db.toggleSectionVisibility(sectionKey, willBeVisible);
  renderAdminVisibilityUI();

  if (res && res._writePromise) {
    try { await res._writePromise; } catch (_) {}
  }

  if (willBeVisible) {
    showToast(`Secção "${secName}" agora está visível no site!`, 'success');
  } else {
    showToast(`Secção "${secName}" foi ocultada do site!`, 'info');
  }
};

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(renderAdminMaintenanceUI, 300);
  setTimeout(renderAdminVisibilityUI, 300);
});
document.addEventListener('radio-maintenance-updated', () => {
  renderAdminMaintenanceUI();
});
document.addEventListener('radio-visibility-updated', () => {
  renderAdminVisibilityUI();
});
document.addEventListener('radio-db-updated', (e) => {
  const col = e && e.detail && e.detail.collection;
  if (!col || col === 'announcements' || col === 'siteMaintenance') {
    renderAdminMaintenanceUI();
  }
  if (!col || col === 'announcements' || col === 'siteVisibility') {
    renderAdminVisibilityUI();
  }
  if (!col || col === 'announcements' || col === 'sabesQue') {
    if (typeof renderAdminSabesQueSection === 'function') renderAdminSabesQueSection();
    if (typeof renderAdminEconomiaSection === 'function') renderAdminEconomiaSection();
  }
  if (!col || col === 'podcasts') {
    if (typeof renderAdminEconomiaSection === 'function') renderAdminEconomiaSection();
  }
});

/* ==========================================================================
   GESTÃO DE "SABES QUE..." & "ECONOMIA EM FREQUÊNCIA"
   ========================================================================== */
function renderAdminSabesQueSection() {
  const grid = document.getElementById('sabesQueAdminGrid');
  const filterSelect = document.getElementById('sabesQueAdminDisciplineFilter');
  const searchInput = document.getElementById('sabesQueAdminSearch');
  if (!grid || !window.db || typeof window.db.getSabesQue !== 'function') return;

  const disciplines = window.db.getSabesQueDisciplines ? window.db.getSabesQueDisciplines() : ['Economia'];
  if (filterSelect) {
    const prevVal = filterSelect.value || 'all';
    filterSelect.innerHTML = '<option value="all">Todas as Disciplinas</option>' +
      disciplines.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
    if (Array.from(filterSelect.options).some(o => o.value === prevVal)) {
      filterSelect.value = prevVal;
    }
  }

  const activeDisc = filterSelect ? filterSelect.value : 'all';
  const query = (searchInput?.value || '').trim().toLowerCase();
  let list = window.db.getSabesQue(activeDisc === 'all' ? null : activeDisc);

  if (query) {
    list = list.filter(item =>
      `${item.title} ${item.content} ${item.discipline} ${item.author}`.toLowerCase().includes(query)
    );
  }

  if (list.length === 0) {
    grid.innerHTML = `
      <div class="card-panel" style="grid-column: 1 / -1; text-align: center; padding: 2.5rem;">
        <i class="ri-lightbulb-flash-line" style="font-size: 2rem; color: #fbbf24; display: block; margin-bottom: 0.6rem;"></i>
        <strong style="display: block; font-size: 1.05rem; margin-bottom: 0.3rem;">Ainda não existem curiosidades "Sabias que..."</strong>
        <span style="color: var(--text-muted); font-size: 0.88rem;">Clica em "Novo Sabias que..." para adicionar a primeira curiosidade de Economia ou de qualquer outra disciplina.</span>
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map(item => {
    const safeId = escapeHtml(item.id);
    return `
      <div class="card-panel" style="display: flex; flex-direction: column; gap: 0.65rem;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
          <span class="blog-tag" style="background: rgba(245, 158, 11, 0.16); color: #fbbf24;">
            <i class="ri-lightbulb-flash-line"></i> Sabias que... ${escapeHtml(item.discipline)}
          </span>
          <small style="color: var(--text-muted); font-size: 0.76rem;">${escapeHtml(item.date || '')}</small>
        </div>
        ${item.image ? `<img src="${escapeHtml(item.image)}" alt="" style="width: 100%; height: 140px; object-fit: cover; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12);" onerror="this.style.display='none'">` : ''}
        <h3 style="margin: 0; font-size: 1.05rem; color: #ffffff;">${escapeHtml(item.title)}</h3>
        <p style="margin: 0; font-size: 0.86rem; color: var(--text-secondary); line-height: 1.5; flex: 1;">${escapeHtml(item.content.length > 180 ? item.content.slice(0, 177) + '...' : item.content)}</p>
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding-top: 0.65rem; border-top: 1px solid rgba(255,255,255,0.08);">
          <small style="color: var(--text-muted);">${escapeHtml(item.author || 'Rádio Wave')}</small>
          <div style="display: flex; gap: 0.35rem;">
            <button type="button" class="btn-action" onclick="openSabesQueModal('${safeId}')"><i class="ri-edit-line"></i> Editar</button>
            <button type="button" class="btn-action" style="color: #ef4444;" onclick="deleteSabesQueItem('${safeId}')"><i class="ri-delete-bin-line"></i></button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.onSabesQueDisciplineSelectChange = function (val) {
  const wrap = document.getElementById('sqCustomDisciplineWrap');
  const input = document.getElementById('sqCustomDisciplineInput');
  const isNew = val === '__new__';
  if (wrap) wrap.style.display = isNew ? 'block' : 'none';
  if (input) {
    input.required = isNew;
    if (isNew) input.focus();
  }
};

// "Sabias que" é um podcast: novos episódios criam-se no formulário de podcast (só os textos antigos continuam editáveis/eliminável aqui)
const legacyOpenSabesQueModal = function (id = '', presetDiscipline = '') {
  const form = document.getElementById('sabesQueForm');
  const modalTitle = document.getElementById('sabesQueModalTitle');
  const delBtn = document.getElementById('sqDeleteBtn');
  const discSelect = document.getElementById('sqDisciplineSelect');
  if (!form || !discSelect) return;

  form.reset();
  document.getElementById('sqIdInput').value = '';
  document.getElementById('sqAuthorInput').value = 'Equipa da Rádio • EBS Cidadela';
  onSabesQueDisciplineSelectChange('Economia');

  const disciplines = window.db && window.db.getSabesQueDisciplines ? window.db.getSabesQueDisciplines() : ['Economia'];
  discSelect.innerHTML = disciplines.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('') +
    '<option value="__new__">+ Nova Disciplina...</option>';

  if (id && window.db && window.db.getSabesQueById) {
    const item = window.db.getSabesQueById(id);
    if (item) {
      if (modalTitle) modalTitle.textContent = 'Editar "Sabias que..."';
      if (delBtn) delBtn.style.display = 'inline-flex';
      document.getElementById('sqIdInput').value = item.id;
      if (Array.from(discSelect.options).some(o => o.value === item.discipline)) {
        discSelect.value = item.discipline;
      } else {
        const opt = document.createElement('option');
        opt.value = item.discipline;
        opt.textContent = item.discipline;
        discSelect.insertBefore(opt, discSelect.lastElementChild);
        discSelect.value = item.discipline;
      }
      document.getElementById('sqTitleInput').value = item.title || '';
      document.getElementById('sqContentInput').value = item.content || '';
      document.getElementById('sqAuthorInput').value = item.author || 'Equipa da Rádio • EBS Cidadela';
      document.getElementById('sqSourceInput').value = item.source || '';
      document.getElementById('sqImageInput').value = item.image || '';
      openModal('sabesQueModal');
      return;
    }
  }

  if (modalTitle) modalTitle.textContent = presetDiscipline ? `Novo "Sabias que... ${presetDiscipline}"` : 'Novo "Sabias que..."';
  if (delBtn) delBtn.style.display = 'none';
  if (presetDiscipline && Array.from(discSelect.options).some(o => o.value === presetDiscipline)) {
    discSelect.value = presetDiscipline;
  }
  openModal('sabesQueModal');
};

window.openSabesQueModal = function (id = '', presetDiscipline = '') {
  if (id) return legacyOpenSabesQueModal(id, presetDiscipline);
  return window.openPodcastModal(null, 'economia', 'Sabias que');
};

window.handleSabesQueImageUpload = async function (file) {
  if (!file || typeof window.imageFileToBase64 !== 'function') return;
  try {
    const res = await window.imageFileToBase64(file, {
      maxWidth: 1000,
      maxHeight: 800,
      quality: 0.82,
      maxBase64Chars: 280000
    });
    const input = document.getElementById('sqImageInput');
    if (input) input.value = res.dataUrl;
    showToast(`Imagem convertida para Base64 (${res.sizeKB} KB).`, 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao converter imagem.', 'error');
  }
};

window.clearSabesQueImage = function () {
  const input = document.getElementById('sqImageInput');
  const fileInput = document.getElementById('sqImageFileInput');
  if (input) input.value = '';
  if (fileInput) fileInput.value = '';
};

window.saveSabesQueForm = async function (e) {
  e.preventDefault();
  const id = document.getElementById('sqIdInput')?.value?.trim() || '';
  const discSelectVal = document.getElementById('sqDisciplineSelect')?.value || 'Economia';
  const customDisc = document.getElementById('sqCustomDisciplineInput')?.value?.trim() || '';
  const discipline = discSelectVal === '__new__' ? customDisc : discSelectVal;
  const title = document.getElementById('sqTitleInput')?.value?.trim() || '';
  const content = document.getElementById('sqContentInput')?.value?.trim() || '';
  const author = document.getElementById('sqAuthorInput')?.value?.trim() || 'Equipa da Rádio • EBS Cidadela';
  const source = document.getElementById('sqSourceInput')?.value?.trim() || '';
  const image = document.getElementById('sqImageInput')?.value?.trim() || '';

  if (!discipline || !title || !content) {
    showToast('Preenche a disciplina, o título e a explicação.', 'warning');
    return;
  }

  const saved = window.db.saveSabesQue({
    id: id || undefined,
    discipline,
    title,
    content,
    author,
    source,
    image
  });

  if (saved && saved._writePromise) {
    try { await saved._writePromise; } catch (_) {}
  }

  closeModal('sabesQueModal');
  renderAdminSabesQueSection();
  renderAdminEconomiaSection();
  showToast(`"Sabias que... ${discipline}" guardado com sucesso!`, 'success');
};

window.deleteSabesQueItem = function (id) {
  if (!confirm('Eliminar esta curiosidade "Sabias que..."?')) return;
  window.db.deleteSabesQue(id);
  renderAdminSabesQueSection();
  renderAdminEconomiaSection();
  showToast('Curiosidade eliminada.', 'info');
};

window.deleteOpenSabesQue = function () {
  const id = document.getElementById('sqIdInput')?.value?.trim();
  if (!id) return;
  deleteSabesQueItem(id);
  closeModal('sabesQueModal');
};

function renderAdminEconomiaSection() {
  const mitoEl = document.getElementById('adminEconListMito');
  const jovensEl = document.getElementById('adminEconListJovens');
  const sustEl = document.getElementById('adminEconListSust');
  const factsEl = document.getElementById('adminEconFactsList');
  if (!window.db) return;

  const facts = window.db.getSabesQue ? window.db.getSabesQue('Economia') : [];
  const podcasts = window.db.getEconomyPodcasts ? window.db.getEconomyPodcasts() : [];

  const normCat = (cat) => String(cat || '').trim().toLowerCase();

  const mitoPods = podcasts.filter(p => normCat(p.category).includes('mito'));
  const jovensPods = podcasts.filter(p => normCat(p.category).includes('sabias'));
  const sustPods = podcasts.filter(p => normCat(p.category).includes('sustentab') || normCat(p.category).includes('verde'));

  const fc = document.getElementById('adminEconFactsCount');
  const fBadge = document.getElementById('adminEconFactsBadge');
  const pcMito = document.getElementById('adminEconCountMito');
  const pcJovens = document.getElementById('adminEconCountJovens');
  const pcSust = document.getElementById('adminEconCountSust');

  if (fc) fc.textContent = facts.length;
  if (fBadge) fBadge.textContent = `${facts.length} curiosidade${facts.length === 1 ? '' : 's'}`;
  if (pcMito) pcMito.textContent = mitoPods.length;
  if (pcJovens) pcJovens.textContent = jovensPods.length;
  if (pcSust) pcSust.textContent = sustPods.length;

  const renderShowList = (el, showList, defaultCategory, iconClass, colorHex) => {
    if (!el) return;
    if (showList.length === 0) {
      el.innerHTML = `
        <div class="econ-admin-empty-state">
          <div class="econ-admin-empty-icon" style="background: rgba(${colorHex}, 0.12); color: rgb(${colorHex});">
            <i class="${iconClass}"></i>
          </div>
          <strong>Sem episódios gravados</strong>
          <span>Ainda não foram publicados episódios nesta série.</span>
          <button type="button" class="btn-action btn-sm" onclick="openPodcastModal(null, 'economia', '${defaultCategory}')" style="margin-top: 0.35rem;">
            <i class="ri-add-line"></i> Adicionar Episódio
          </button>
        </div>
      `;
      return;
    }

    el.innerHTML = showList.map(p => `
      <div class="econ-item-card">
        <div class="econ-item-thumb">
          ${p.thumbnail ? `<img src="${escapeHtml(p.thumbnail)}" alt="" onerror="this.onerror=null;this.src='assets/logo-radio.jpg';">` : `<div class="econ-item-thumb-placeholder" style="color: rgb(${colorHex});"><i class="${iconClass}"></i></div>`}
        </div>
        <div class="econ-item-info">
          <strong class="econ-item-title" title="${escapeHtml(p.title)}">${escapeHtml(p.title)}</strong>
          <div class="econ-item-meta">
            <span>${escapeHtml(p.date || 'Recente')}</span>
            ${p.duration ? `<span>• ${escapeHtml(p.duration)}</span>` : ''}
          </div>
        </div>
        <div class="econ-item-actions">
          ${(p.spotifyUrl || p.audioUrl) ? `<a href="${escapeHtml(p.spotifyUrl || p.audioUrl)}" target="_blank" rel="noopener" class="btn-action" title="Ouvir áudio"><i class="ri-play-fill"></i></a>` : ''}
          <button type="button" class="btn-action" onclick="openPodcastModal('${escapeHtml(p.id)}')" title="Editar episódio"><i class="ri-edit-line"></i></button>
          <button type="button" class="btn-action" style="color: #ef4444;" onclick="deletePodcastItem('${escapeHtml(p.id)}')" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
        </div>
      </div>
    `).join('');
  };

  renderShowList(mitoEl, mitoPods, 'Mito ou verdade', 'ri-scales-3-line', '52, 211, 153');
  renderShowList(jovensEl, jovensPods, 'Sabias que', 'ri-lightbulb-flash-line', '251, 191, 36');
  renderShowList(sustEl, sustPods, 'Economia e sustentabilidade', 'ri-leaf-line', '192, 132, 252');

  // Curiosidades
  if (factsEl) {
    if (facts.length === 0) {
      factsEl.innerHTML = `
        <div class="econ-admin-empty-state is-full" style="grid-column: 1 / -1; width: 100%;">
          <div class="econ-admin-empty-icon is-amber"><i class="ri-lightbulb-line"></i></div>
          <strong>Sem curiosidades de Economia publicadas</strong>
          <span>Clica no botão abaixo para adicionar a primeira curiosidade sobre finanças ou mercados.</span>
          <button type="button" class="btn-action btn-sm" onclick="openSabesQueModal('', 'Economia')" style="margin-top: 0.35rem;">
            <i class="ri-add-line"></i> Publicar 1ª Curiosidade
          </button>
        </div>
      `;
    } else {
      factsEl.innerHTML = facts.map(f => `
        <div class="econ-fact-card">
          <div class="econ-fact-icon"><i class="ri-lightbulb-flash-fill"></i></div>
          <div class="econ-fact-content">
            <strong class="econ-fact-title">${escapeHtml(f.title)}</strong>
            <p class="econ-fact-text">${escapeHtml(f.fact || f.description || '')}</p>
            <small class="econ-fact-date">${escapeHtml(f.date || 'Recente')}</small>
          </div>
          <div class="econ-fact-actions">
            <button type="button" class="btn-action" onclick="openSabesQueModal('${escapeHtml(f.id)}')" title="Editar"><i class="ri-edit-line"></i> Editar</button>
            <button type="button" class="btn-action" style="color: #ef4444;" onclick="deleteSabesQueItem('${escapeHtml(f.id)}')" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
          </div>
        </div>
      `).join('');
    }
  }
}
