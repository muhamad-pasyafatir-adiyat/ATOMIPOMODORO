/* =========================================================
   AtomiPomo — Application Logic
   Full Pomodoro Timer App with Auth, Dashboard, Timer, PiP
   ========================================================= */

// ===== CONFIGURATION =====
const CONFIG = {
  FOCUS_DURATION: 25 * 60,       // 25 minutes
  SHORT_BREAK: 5 * 60,           // 5 minutes
  LONG_BREAK: 15 * 60,           // 15 minutes
  SESSIONS_BEFORE_LONG: 4,       // Long break after 4 focus sessions
  DAILY_TARGET: 8,               // Daily session target
  CIRCLE_CIRCUMFERENCE: 2 * Math.PI * 140, // ≈ 879.65
  STORAGE_KEYS: {
    USERS: 'atomipomo_users',
    SESSION: 'atomipomo_session',
    STATS: 'atomipomo_stats',
    SETTINGS: 'atomipomo_settings',
  },
};

// =========================================================
// SETTINGS MANAGER
// =========================================================
class SettingsManager {
  constructor() {
    this.focusDuration = 25; 
    this.longBreakInterval = 4;
    this.load();
  }

  load() {
    try {
      const stored = localStorage.getItem(CONFIG.STORAGE_KEYS.SETTINGS);
      if (stored) {
        const data = JSON.parse(stored);
        if (data.focusDuration) this.focusDuration = data.focusDuration;
        if (data.longBreakInterval) this.longBreakInterval = data.longBreakInterval;
      }
    } catch (e) {
      console.error('Failed to load settings', e);
    }
    CONFIG.FOCUS_DURATION = this.focusDuration * 60;
    CONFIG.SESSIONS_BEFORE_LONG = this.longBreakInterval;
  }

  save(focusDuration, longBreakInterval) {
    this.focusDuration = parseInt(focusDuration);
    this.longBreakInterval = parseInt(longBreakInterval);
    CONFIG.FOCUS_DURATION = this.focusDuration * 60;
    CONFIG.SESSIONS_BEFORE_LONG = this.longBreakInterval;
    try {
      localStorage.setItem(CONFIG.STORAGE_KEYS.SETTINGS, JSON.stringify({
        focusDuration: this.focusDuration,
        longBreakInterval: this.longBreakInterval
      }));
    } catch (e) {
      console.error('Failed to save settings', e);
    }
  }
}

// ===== DOM HELPERS =====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ===== UTILITIES =====
function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getToday() {
  return new Date().toISOString().split('T')[0];
}

function getGreeting() {
  const h = new Date().getHours();
  const moon = `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
  const sun = `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
  const sunCloud = `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/><path d="M8 12a4 4 0 1 1 8 0"/><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
  const sunset = `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/><path d="M22 17H2"/><path d="M22 21H2"/><path d="M8 17a4 4 0 0 1 8 0"/></svg>`;

  if (h < 5) return `Selamat Malam ${moon}`;
  if (h < 12) return `Selamat Pagi ${sun}`;
  if (h < 15) return `Selamat Siang ${sunCloud}`;
  if (h < 18) return `Selamat Sore ${sunset}`;
  return `Selamat Malam ${moon}`;
}

// =========================================================
// SOUND MANAGER — Web Audio API chime
// =========================================================
class SoundManager {
  constructor() {
    this.ctx = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playFocusChime() {
    this._ensureContext();
    const now = this.ctx.currentTime;
    // Pleasant ascending chime: C5 → E5 → G5 → C6
    const notes = [523.25, 659.25, 783.99, 1046.5];
    this._playNotes(notes, now);
  }

  playBreakChime() {
    this._ensureContext();
    const now = this.ctx.currentTime;
    // Gentle descending chime: C6 → G5 → E5 → C5
    const notes = [1046.5, 783.99, 659.25, 523.25];
    this._playNotes(notes, now);
  }

  _playNotes(notes, now) {
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.18);
      gain.gain.setValueAtTime(0, now + i * 0.18);
      gain.gain.linearRampToValueAtTime(0.25, now + i * 0.18 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 1.0);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 1.0);
    });
  }

  playClick() {
    this._ensureContext();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }
}

// =========================================================
// AUTH MANAGER — localStorage-based authentication
// =========================================================
class AuthManager {
  constructor() {
    this.currentUser = null;
  }

  init() {
    const session = localStorage.getItem(CONFIG.STORAGE_KEYS.SESSION);
    if (session) {
      try {
        this.currentUser = JSON.parse(session);
        return true;
      } catch {
        localStorage.removeItem(CONFIG.STORAGE_KEYS.SESSION);
      }
    }
    return false;
  }

  _getUsers() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.USERS) || '{}');
    } catch {
      return {};
    }
  }

  register(name, email, password) {
    const users = this._getUsers();
    if (users[email]) {
      throw new Error('Email sudah terdaftar. Silakan login.');
    }
    if (password.length < 6) {
      throw new Error('Password minimal 6 karakter.');
    }
    users[email] = { name: name.trim(), email, password };
    localStorage.setItem(CONFIG.STORAGE_KEYS.USERS, JSON.stringify(users));
    this._setSession({ name: name.trim(), email });
  }

  login(email, password) {
    const users = this._getUsers();
    const user = users[email];
    if (!user || user.password !== password) {
      throw new Error('Email atau password salah.');
    }
    this._setSession({ name: user.name, email: user.email });
  }

  _setSession(userData) {
    this.currentUser = userData;
    localStorage.setItem(CONFIG.STORAGE_KEYS.SESSION, JSON.stringify(userData));
  }

  logout() {
    this.currentUser = null;
    localStorage.removeItem(CONFIG.STORAGE_KEYS.SESSION);
  }
}

// =========================================================
// STATS MANAGER — Track study sessions & streaks
// =========================================================
class StatsManager {
  constructor() {
    this._load();
  }

  _load() {
    try {
      this.data = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.STATS) || '{"sessions":[]}');
    } catch {
      this.data = { sessions: [] };
    }
    if (!Array.isArray(this.data.sessions)) {
      this.data.sessions = [];
    }
  }

  _save() {
    localStorage.setItem(CONFIG.STORAGE_KEYS.STATS, JSON.stringify(this.data));
  }

  addSession(type, durationMinutes) {
    const session = {
      id: Date.now(),
      date: getToday(),
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      type,                   // 'focus' | 'short-break' | 'long-break'
      duration: durationMinutes,
    };
    this.data.sessions.push(session);
    this._save();
    return session;
  }

  getSessionsByPeriod(period) {
    const today = new Date();
    today.setHours(0,0,0,0);
    const todayStr = getToday();
    
    return this.data.sessions.filter(s => {
      if (period === 'daily') return s.date === todayStr;
      
      const sessionDate = new Date(s.date);
      sessionDate.setHours(0,0,0,0);
      const diffTime = Math.abs(today - sessionDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (period === 'weekly') return diffDays <= 7;
      if (period === 'monthly') return diffDays <= 30;
      return true;
    });
  }

  getPeriodFocusSessions(period) {
    return this.getSessionsByPeriod(period).filter(s => s.type === 'focus');
  }

  getPeriodMinutes(period) {
    return this.getPeriodFocusSessions(period).reduce((sum, s) => sum + s.duration, 0);
  }

  getStreak() {
    let streak = 0;
    const date = new Date();
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const dateStr = date.toISOString().split('T')[0];
      const has = this.data.sessions.some(s => s.date === dateStr && s.type === 'focus');
      if (has) {
        streak++;
        date.setDate(date.getDate() - 1);
      } else {
        // If it's today and no session yet, don't break streak from yesterday
        if (streak === 0 && dateStr === getToday()) {
          date.setDate(date.getDate() - 1);
          continue;
        }
        break;
      }
    }
    return streak;
  }

  getTotalFocusSessions() {
    return this.data.sessions.filter(s => s.type === 'focus').length;
  }

  getRecentSessionsByPeriod(period, limit = 10) {
    return this.getSessionsByPeriod(period)
      .reverse()
      .slice(0, limit);
  }
}

// =========================================================
// NOTIFICATION MANAGER — Browser Notification API
// =========================================================
class NotificationManager {
  constructor() {
    this.permission = 'default';
  }

  async requestPermission() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      this.permission = await Notification.requestPermission();
    } else {
      this.permission = Notification.permission;
    }
  }

  send(title, body, icon = '🍅') {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon });
      } catch {
        // Notification failed silently
      }
    }
  }
}

// =========================================================
// TIMER MANAGER — Core Pomodoro timer logic
// =========================================================
class TimerManager {
  constructor() {
    this.state = 'idle';           // idle | running | paused
    this.type = 'focus';           // focus | short-break | long-break
    this.totalSeconds = CONFIG.FOCUS_DURATION;
    this.remainingSeconds = CONFIG.FOCUS_DURATION;
    this.completedPomodoros = 0;
    this._intervalId = null;

    // Callbacks
    this.onTick = null;            // (remaining, total) => {}
    this.onComplete = null;        // (type, completedCount) => {}
    this.onStateChange = null;     // (state) => {}
  }

  setType(type) {
    if (this.state !== 'idle') return;
    this.type = type;
    switch (type) {
      case 'focus':
        this.totalSeconds = CONFIG.FOCUS_DURATION;
        break;
      case 'short-break':
        this.totalSeconds = CONFIG.SHORT_BREAK;
        break;
      case 'long-break':
        this.totalSeconds = CONFIG.LONG_BREAK;
        break;
    }
    this.remainingSeconds = this.totalSeconds;
    this.onTick?.(this.remainingSeconds, this.totalSeconds);
  }

  start() {
    if (this.state === 'running') return;
    if (this.state === 'idle') {
      this.remainingSeconds = this.totalSeconds;
    }
    this.state = 'running';
    this.onStateChange?.(this.state);

    this._intervalId = setInterval(() => {
      this.remainingSeconds--;
      this.onTick?.(this.remainingSeconds, this.totalSeconds);

      if (this.remainingSeconds <= 0) {
        this._complete();
      }
    }, 1000);
  }

  pause() {
    if (this.state !== 'running') return;
    clearInterval(this._intervalId);
    this.state = 'paused';
    this.onStateChange?.(this.state);
  }

  stop() {
    clearInterval(this._intervalId);
    this.state = 'idle';
    this.remainingSeconds = this.totalSeconds;
    this.onTick?.(this.remainingSeconds, this.totalSeconds);
    this.onStateChange?.(this.state);
  }

  toggle() {
    switch (this.state) {
      case 'idle':    this.start(); break;
      case 'running': this.pause(); break;
      case 'paused':  this.start(); break;
    }
  }

  _complete() {
    clearInterval(this._intervalId);
    if (this.type === 'focus') {
      this.completedPomodoros++;
    }
    const completedType = this.type;
    const count = this.completedPomodoros;

    this.state = 'idle';
    this.remainingSeconds = this.totalSeconds;

    this.onComplete?.(completedType, count);
    this.onStateChange?.(this.state);
  }

  getProgress() {
    if (this.totalSeconds === 0) return 0;
    return 1 - (this.remainingSeconds / this.totalSeconds);
  }
}

// =========================================================
// TOAST — In-app toast notifications
// =========================================================
function showToast(message, type = 'info', duration = 3500) {
  const container = $('#toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  toast.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('leaving');
    toast.addEventListener('animationend', () => toast.remove());
  }, duration);
}

// =========================================================
// COMPLETION MODAL
// =========================================================
function showCompletionModal(type, onAction) {
  const isBreak = type !== 'focus';
  const emoji = isBreak 
    ? `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/></svg>`
    : `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/></svg>`;
  const title = isBreak ? 'Istirahat Selesai!' : 'Sesi Fokus Selesai!';
  const body = isBreak
    ? 'Waktunya kembali fokus belajar!'
    : 'Kerja bagus! Waktunya istirahat sejenak.';
  const primaryLabel = isBreak ? 'Mulai Fokus' : 'Mulai Istirahat';
  const secondaryLabel = 'Kembali ke Dashboard';

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-icon">${emoji}</div>
      <h2>${title}</h2>
      <p>${body}</p>
      <div class="modal-actions">
        <button class="btn-secondary" id="modal-secondary">${secondaryLabel}</button>
        <button class="btn btn-primary" id="modal-primary">${primaryLabel}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#modal-primary').addEventListener('click', () => {
    overlay.remove();
    onAction?.('continue');
  });
  overlay.querySelector('#modal-secondary').addEventListener('click', () => {
    overlay.remove();
    onAction?.('dashboard');
  });
}

// =========================================================
// MAIN APP — Orchestrates everything
// =========================================================
class App {
  constructor() {
    this.settings = new SettingsManager();
    this.auth = new AuthManager();
    this.timer = new TimerManager();
    this.stats = new StatsManager();
    this.sound = new SoundManager();
    this.notifications = new NotificationManager();
    this.pipWindow = null;
    this.currentPeriod = 'daily';
  }

  // ---------- Initialization ----------
  init() {
    this._bindAuthEvents();
    this._bindNavEvents();
    this._bindTimerEvents();
    this._bindMobileEvents();
    this._bindDashboardEvents();
    this._bindSettingsEvents();

    if (this.auth.init()) {
      this._showApp();
    } else {
      this._showAuth();
    }
  }

  // ---------- AUTH ----------
  _bindAuthEvents() {
    // Login form
    $('#login-form-el').addEventListener('submit', (e) => {
      e.preventDefault();
      const email = $('#login-email').value.trim();
      const password = $('#login-password').value;
      try {
        this.auth.login(email, password);
        this.sound.playClick();
        this._showApp();
        showToast('Login berhasil! Selamat belajar 🎉', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Register form
    $('#register-form-el').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#register-name').value.trim();
      const email = $('#register-email').value.trim();
      const password = $('#register-password').value;
      const confirm = $('#register-confirm').value;

      if (password !== confirm) {
        showToast('Password tidak cocok!', 'error');
        return;
      }
      try {
        this.auth.register(name, email, password);
        this.sound.playClick();
        this._showApp();
        showToast(`Selamat datang, ${name}! Akun berhasil dibuat`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Toggle auth forms
    $('#show-register').addEventListener('click', (e) => {
      e.preventDefault();
      this._toggleAuthForm('register');
    });
    $('#show-login').addEventListener('click', (e) => {
      e.preventDefault();
      this._toggleAuthForm('login');
    });

    // Logout
    $('#logout-btn').addEventListener('click', () => {
      this.auth.logout();
      this.timer.stop();
      this._showAuth();
      showToast('Logout berhasil', 'info');
    });
  }

  _toggleAuthForm(which) {
    if (which === 'register') {
      $('#login-form').classList.remove('active');
      $('#register-form').classList.add('active');
    } else {
      $('#register-form').classList.remove('active');
      $('#login-form').classList.add('active');
    }
  }

  _showAuth() {
    $('#auth-page').classList.add('active');
    $('#app-page').classList.remove('active');
    // Clear form inputs
    $$('#auth-page input').forEach(i => (i.value = ''));
    this._toggleAuthForm('login');
  }

  _showApp() {
    $('#auth-page').classList.remove('active');
    $('#app-page').classList.add('active');
    this._updateUserUI();
    this._updateDashboard();
    this.notifications.requestPermission();
    this._switchView('dashboard');
  }

  _updateUserUI() {
    const user = this.auth.currentUser;
    if (!user) return;
    $('#user-name').textContent = user.name;
    $('#user-email').textContent = user.email;
    $('#user-avatar').textContent = user.name.charAt(0).toUpperCase();
    $('#greeting').innerHTML = `${getGreeting().replace(/<\/svg>.*/, '</svg>')} ${user.name.split(' ')[0]}!`;
  }

  // ---------- NAVIGATION ----------
  _bindNavEvents() {
    $$('.nav-link').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const view = link.dataset.view;
        this._switchView(view);
        this._closeMobileSidebar();
      });
    });

    $('#go-to-timer').addEventListener('click', () => {
      this._switchView('timer');
    });
  }

  _switchView(viewName) {
    // Update nav
    $$('.nav-link').forEach(l => l.classList.remove('active'));
    const activeLink = $(`.nav-link[data-view="${viewName}"]`);
    if (activeLink) activeLink.classList.add('active');

    // Update views
    $$('.view').forEach(v => v.classList.remove('active'));
    const activeView = $(`#${viewName}-view`);
    if (activeView) activeView.classList.add('active');

    // Refresh dashboard data when switching to it
    if (viewName === 'dashboard') {
      this._updateDashboard();
    }

    // Initialize timer circle when switching to timer view
    if (viewName === 'timer' && this.timer.state === 'idle') {
      this._updateTimerCircle(0);
      this._updateTimerLabel();
    }
  }

  // ---------- MOBILE ----------
  _bindMobileEvents() {
    const toggle = $('#mobile-toggle');
    const overlay = $('#sidebar-overlay');

    if (toggle) {
      toggle.addEventListener('click', () => {
        $('#sidebar').classList.toggle('open');
        overlay.classList.toggle('active');
      });
    }

    if (overlay) {
      overlay.addEventListener('click', () => {
        this._closeMobileSidebar();
      });
    }
  }

  _closeMobileSidebar() {
    $('#sidebar').classList.remove('open');
    $('#sidebar-overlay').classList.remove('active');
  }

  // ---------- DASHBOARD ----------
  _bindDashboardEvents() {
    $$('.progress-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        $$('.progress-tab').forEach(t => t.classList.remove('active'));
        e.target.classList.add('active');
        this.currentPeriod = e.target.dataset.period;
        this.sound.playClick();
        this._updateDashboard();
      });
    });
  }

  _bindSettingsEvents() {
    const modal = $('#settings-modal');
    
    $('#settings-btn')?.addEventListener('click', () => {
      this.sound.playClick();
      modal.classList.remove('hidden');
      
      $$('#focus-duration-options .settings-option').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.val) === this.settings.focusDuration);
      });
      $$('#interval-options .settings-option').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.val) === this.settings.longBreakInterval);
      });
    });
    
    $('#close-settings')?.addEventListener('click', () => {
      modal.classList.add('hidden');
    });

    $$('#focus-duration-options .settings-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        $$('#focus-duration-options .settings-option').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        this.sound.playClick();
      });
    });

    $$('#interval-options .settings-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        $$('#interval-options .settings-option').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        this.sound.playClick();
      });
    });

    $('#save-settings-btn')?.addEventListener('click', () => {
      const focus = $('#focus-duration-options .active').dataset.val;
      const interval = $('#interval-options .active').dataset.val;
      this.settings.save(focus, interval);
      
      if (this.timer.state === 'idle' && this.timer.type === 'focus') {
        this.timer.setType('focus');
        this._updateTimerLabel();
      }
      
      modal.classList.add('hidden');
      this.sound.playClick();
      showToast('Pengaturan berhasil disimpan!', 'success');
    });
  }

  // ---------- DASHBOARD ----------
  _updateDashboard() {
    const period = this.currentPeriod;
    const sessions = this.stats.getPeriodFocusSessions(period);
    const minutes = this.stats.getPeriodMinutes(period);
    const streak = this.stats.getStreak();
    const total = this.stats.getTotalFocusSessions();
    const target = period === 'daily' ? CONFIG.DAILY_TARGET : period === 'weekly' ? CONFIG.DAILY_TARGET * 7 : CONFIG.DAILY_TARGET * 30;

    // Stats cards
    $('#stat-sessions').textContent = sessions.length;
    // Keep the "min" suffix in stat-minutes
    $('#stat-minutes').innerHTML = `${minutes}<small style="font-size:0.5em;color:var(--text-muted);margin-left:2px">min</small>`;
    $('#stat-streak').textContent = streak;
    $('#stat-total').textContent = total;

    const labels = {
      daily: { title: 'Progress Hari Ini', sessionLabel: 'Sesi Hari Ini' },
      weekly: { title: 'Progress Minggu Ini', sessionLabel: 'Sesi Minggu Ini' },
      monthly: { title: 'Progress Bulan Ini', sessionLabel: 'Sesi Bulan Ini' }
    };
    $('#progress-title').textContent = labels[period].title;
    $('#label-sessions').textContent = labels[period].sessionLabel;
    $('#dashboard-subtitle').textContent = `Berikut ringkasan belajar kamu ${period === 'daily' ? 'hari ini' : period === 'weekly' ? 'minggu ini' : 'bulan ini'}`;

    // Progress bar
    const progressPct = Math.min((sessions.length / target) * 100, 100);
    $('#daily-progress').style.width = `${progressPct}%`;
    $('#progress-text').textContent = `${sessions.length} dari ${target} sesi target tercapai`;

    // Recent sessions
    this._renderRecentSessions(period);

    // Update greeting
    this._updateUserUI();
  }

  _renderRecentSessions(period) {
    const container = $('#recent-sessions');
    const recent = this.stats.getRecentSessionsByPeriod(period, 8);

    if (recent.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="icon-lg"><circle cx="12" cy="12" r="4" fill="#ef4444" stroke="#ef4444" /><path d="M12 8c-1.5 0-2-1.5-2-1.5s.5-1.5 2-1.5 2 1.5 2 1.5-.5 1.5-2 1.5z" fill="#22c55e" stroke="#22c55e"/><ellipse cx="12" cy="12" rx="10" ry="3" transform="rotate(45 12 12)" stroke="#3b82f6"/><ellipse cx="12" cy="12" rx="10" ry="3" transform="rotate(-45 12 12)" stroke="#3b82f6"/></svg></span>
          <p>Belum ada sesi untuk periode ini.</p>
          <p>Mulai belajar untuk melihat progress kamu!</p>
        </div>`;
      return;
    }

    container.innerHTML = recent.map((s) => {
      const typeLabel = s.type === 'focus' ? 'Fokus' : s.type === 'short-break' ? 'Istirahat' : 'Istirahat Panjang';
      const badgeClass = s.type === 'focus' ? 'focus' : 'break';
      return `
        <div class="session-item">
          <span class="session-type-badge ${badgeClass}">${typeLabel}</span>
          <span class="session-duration">${s.duration} menit</span>
          <span class="session-time">${s.time}</span>
        </div>`;
    }).join('');
  }

  // ---------- TIMER ----------
  _bindTimerEvents() {
    // Start/Pause toggle
    $('#btn-start').addEventListener('click', () => {
      this.sound.playClick();
      this.timer.toggle();
    });

    // Stop
    $('#btn-stop').addEventListener('click', () => {
      this.sound.playClick();
      this.timer.stop();
    });

    // PiP
    $('#btn-pip').addEventListener('click', () => {
      this._openPiP();
    });

    // Timer type tabs
    $$('.timer-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        if (this.timer.state !== 'idle') return;
        $$('.timer-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.timer.setType(tab.dataset.type);
        this._updateTimerLabel();
        this._updateTimerCircle(0);
      });
    });

    // Timer callbacks
    this.timer.onTick = (remaining, total) => {
      this._onTimerTick(remaining, total);
    };

    this.timer.onComplete = (type, count) => {
      this._onTimerComplete(type, count);
    };

    this.timer.onStateChange = (state) => {
      this._onTimerStateChange(state);
    };

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Only handle if app page is active and timer view is visible
      if (!$('#app-page').classList.contains('active')) return;
      if (!$('#timer-view').classList.contains('active')) return;
      // Don't capture if typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        this.sound.playClick();
        this.timer.toggle();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this.sound.playClick();
        this.timer.stop();
      }
    });
  }

  _onTimerTick(remaining, total) {
    // Update time display
    $('#timer-time').textContent = formatTime(remaining);

    // Update SVG circle progress
    const progress = 1 - (remaining / total);
    this._updateTimerCircle(progress);

    // Update page title
    document.title = `${formatTime(remaining)} — AtomiPomo`;

    // Update PiP if open
    this._updatePiP(remaining);
  }

  _updateTimerCircle(progress) {
    // progress: 0 = just started (full circle), 1 = done (empty circle)
    const offset = CONFIG.CIRCLE_CIRCUMFERENCE * progress;
    $('#timer-progress').style.strokeDashoffset = offset;
  }

  _updateTimerLabel() {
    const labels = {
      'focus': 'FOKUS',
      'short-break': 'ISTIRAHAT',
      'long-break': 'ISTIRAHAT PANJANG',
    };
    $('#timer-label').textContent = labels[this.timer.type] || 'FOKUS';
    $('#timer-time').textContent = formatTime(this.timer.remainingSeconds);

    // Update circle gradient
    const progress = $('#timer-progress');
    if (this.timer.type === 'focus') {
      progress.classList.remove('break-mode');
    } else {
      progress.classList.add('break-mode');
    }
  }

  _onTimerStateChange(state) {
    const startBtn = $('#btn-start');
    const stopBtn = $('#btn-stop');
    const startIcon = $('#start-icon');

    switch (state) {
      case 'idle':
        // Show play icon
        startIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
        startBtn.classList.remove('paused');
        stopBtn.disabled = true;
        document.title = 'AtomiPomo — Smart Study Timer';
        // Reset circle
        this._updateTimerCircle(0);
        break;

      case 'running':
        // Show pause icon
        startIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
        startBtn.classList.remove('paused');
        stopBtn.disabled = false;
        break;

      case 'paused':
        // Show play icon with pulse
        startIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
        startBtn.classList.add('paused');
        stopBtn.disabled = false;
        break;
    }
  }

  _onTimerComplete(type, completedCount) {
    // Play chime
    if (type === 'focus') {
      this.sound.playFocusChime();
    } else {
      this.sound.playBreakChime();
    }

    // Record session
    const durationMin = type === 'focus'
      ? CONFIG.FOCUS_DURATION / 60
      : type === 'short-break'
        ? CONFIG.SHORT_BREAK / 60
        : CONFIG.LONG_BREAK / 60;
    this.stats.addSession(type, durationMin);

    // Browser notification
    if (type === 'focus') {
      this.notifications.send(
        'Sesi Fokus Selesai! 🎉',
        `Kamu sudah menyelesaikan ${completedCount} sesi hari ini. Waktunya istirahat!`
      );
    } else {
      this.notifications.send(
        'Istirahat Selesai! 💪',
        'Waktunya kembali fokus belajar!'
      );
    }

    // Update session dots
    this._updateSessionDots(completedCount);

    // Show completion modal
    showCompletionModal(type, (action) => {
      if (action === 'continue') {
        this._autoNextSession(type, completedCount);
      } else {
        this._switchView('dashboard');
      }
    });
  }

  _autoNextSession(completedType, count) {
    if (completedType === 'focus') {
      // After focus: go to break
      if (count % CONFIG.SESSIONS_BEFORE_LONG === 0) {
        this._selectTimerType('long-break');
      } else {
        this._selectTimerType('short-break');
      }
    } else {
      // After break: go to focus
      this._selectTimerType('focus');
    }
    this.timer.start();
  }

  _selectTimerType(type) {
    $$('.timer-tab').forEach(t => t.classList.remove('active'));
    const tab = $(`.timer-tab[data-type="${type}"]`);
    if (tab) tab.classList.add('active');
    this.timer.setType(type);
    this._updateTimerLabel();
    this._updateTimerCircle(0);
  }

  _updateSessionDots(completedCount) {
    const dots = $$('#session-counter .session-dot');
    const currentInCycle = completedCount % CONFIG.SESSIONS_BEFORE_LONG;

    dots.forEach((dot, i) => {
      dot.classList.remove('active', 'completed');
      if (i < currentInCycle) {
        dot.classList.add('completed');
      } else if (i === currentInCycle) {
        dot.classList.add('active');
      }
    });

    // If all 4 completed, mark all as completed
    if (currentInCycle === 0 && completedCount > 0) {
      dots.forEach(dot => {
        dot.classList.remove('active');
        dot.classList.add('completed');
      });
    }
  }

  // ---------- PICTURE-IN-PICTURE ----------
  async _openPiP() {
    // Use Document Picture-in-Picture API (Chrome 116+)
    if ('documentPictureInPicture' in window) {
      try {
        this.pipWindow = await documentPictureInPicture.requestWindow({
          width: 320,
          height: 200,
        });

        // Copy styles
        const style = this.pipWindow.document.createElement('style');
        style.textContent = `
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: 'Inter', sans-serif;
            background: linear-gradient(135deg, #0a0f1e, #111827);
            color: white;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            height: 100vh;
            gap: 6px;
            overflow: hidden;
          }
          .pip-time {
            font-size: 3rem;
            font-weight: 800;
            letter-spacing: -1px;
            font-variant-numeric: tabular-nums;
            line-height: 1;
          }
          .pip-label {
            font-size: 0.7rem;
            text-transform: uppercase;
            letter-spacing: 0.15em;
            color: #60a5fa;
            font-weight: 600;
          }
          .pip-controls {
            display: flex;
            gap: 8px;
            margin-top: 4px;
          }
          .pip-btn {
            width: 36px; height: 36px;
            border-radius: 50%;
            border: none;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1rem;
          }
          .pip-btn-primary {
            background: #2563eb;
            color: white;
          }
          .pip-btn-secondary {
            background: rgba(255,255,255,0.1);
            color: white;
          }
          .pip-btn:hover { opacity: 0.8; }
        `;
        this.pipWindow.document.head.appendChild(style);

        // Add font
        const fontLink = this.pipWindow.document.createElement('link');
        fontLink.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@800&display=swap';
        fontLink.rel = 'stylesheet';
        this.pipWindow.document.head.appendChild(fontLink);

        // Build content
        const body = this.pipWindow.document.body;
        body.innerHTML = `
          <span class="pip-time" id="pip-time">${formatTime(this.timer.remainingSeconds)}</span>
          <span class="pip-label" id="pip-label">${this.timer.type === 'focus' ? 'FOKUS' : 'ISTIRAHAT'}</span>
          <div class="pip-controls">
            <button class="pip-btn pip-btn-secondary" id="pip-stop" title="Stop">⏹</button>
            <button class="pip-btn pip-btn-primary" id="pip-toggle" title="Play/Pause">${this.timer.state === 'running' ? '⏸' : '▶'}</button>
          </div>
        `;

        // Bind PiP controls
        this.pipWindow.document.getElementById('pip-toggle').addEventListener('click', () => {
          this.timer.toggle();
          const btn = this.pipWindow?.document?.getElementById('pip-toggle');
          if (btn) btn.textContent = this.timer.state === 'running' ? '⏸' : '▶';
        });

        this.pipWindow.document.getElementById('pip-stop').addEventListener('click', () => {
          this.timer.stop();
        });

        // Clean up on close
        this.pipWindow.addEventListener('pagehide', () => {
          this.pipWindow = null;
        });

        showToast('Mini timer dibuka!', 'info');
      } catch (err) {
        showToast('Gagal membuka mini timer: ' + err.message, 'error');
      }
    } else {
      showToast('Mini timer hanya tersedia di Chrome 116+. Timer tetap berjalan di tab ini.', 'info');
    }
  }

  _updatePiP(remaining) {
    if (!this.pipWindow) return;
    try {
      const timeEl = this.pipWindow.document.getElementById('pip-time');
      if (timeEl) timeEl.textContent = formatTime(remaining);

      const toggleBtn = this.pipWindow.document.getElementById('pip-toggle');
      if (toggleBtn) toggleBtn.textContent = this.timer.state === 'running' ? '⏸' : '▶';
    } catch {
      this.pipWindow = null;
    }
  }
}

// =========================================================
// BOOT
// =========================================================
document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});
