/* ==========================================================================
   KeyFlow 键流 — 应用交互与训练引擎
   依赖 core.js 暴露的 window.KeyFlowCore
   ========================================================================== */
(function () {
  'use strict';

  const C = window.KeyFlowCore;
  if (!C) {
    console.error('KeyFlowCore 未加载');
    return;
  }

  const {
    MODES, MODE_ORDER, DAILY, modeMeta, KEY_ROWS, KEY_INFO, FINGERS, SHIFTED,
    baseKey, fingerOf, handOf, isShiftChar, shiftKeyFor, keyDisplay, classifyError,
    createGenerator, mulberry32, dailySeed, summarizeRun, levelInfo, dateKey,
    calcStreak, weakKeysFromStats, keyMastery, adaptivePool, ACHIEVEMENTS, DAILY_GOAL,
    GAME_MODES, DIFFICULTIES, DIFFICULTY_ORDER, WORLDS, WORLD_ORDER, QUEST_LEVELS,
    PLAYER_MAX_HP, SELF_DAMAGE, WORDS_EASY, WORDS_MEDIUM, PINYIN_SINGLE, PINYIN_DOUBLE
  } = C;

  const STORAGE_KEY = 'keyflow:v1';
  const DURATIONS = [15, 30, 60];
  const FINGER_IDS = ['lp', 'lr', 'lm', 'li', 'ri', 'rm', 'rr', 'rp'];
  const PAGE_TITLES = {
    home: 'KeyFlow 键流 · 打字速度与双手协调训练',
    stats: '数据面板 · KeyFlow 键流',
    achievements: '成就墙 · KeyFlow 键流',
    guide: '指法指南 · KeyFlow 键流'
  };
  const NAV_ITEMS = [
    { key: 'home', href: '#/', icon: 'home', label: '首页', short: '首页' },
    { key: 'stats', href: '#/stats', icon: 'chart', label: '数据统计', short: '数据' },
    { key: 'achievements', href: '#/achievements', icon: 'trophy', label: '成就墙', short: '成就' },
    { key: 'guide', href: '#/guide', icon: 'keyboard', label: '指法指南', short: '指法' }
  ];

  const READY_TIPS = {
    flow: [
      '按词输入，打完一个词再按空格',
      '左右手交替越顺，交替连击越高',
      '准确率会放大经验收益，别急着抢快'
    ],
    territory: [
      '看上方汉字，按所选输入方案敲出编码',
      '左手只碰左区，右手只碰右区',
      '越界会立即警报并计入越界次数'
    ],
    numbers: [
      '1–5 归左手，6–0 归右手',
      '手指从基准键位出发去够数字行',
      '一组数字打完再按空格'
    ],
    cipher: [
      '字母、数字、符号混合出现',
      '需要 Shift 的符号用对侧小指按住 Shift',
      '先看清大小写与符号，再落键'
    ],
    blind: [
      '键盘提示会收起，只凭手指记忆输入',
      '触屏设备仍会保留屏幕键盘供点击',
      '保持准确，感受手指回到基准位'
    ],
    adaptive: [
      '根据你的错键与反应延迟生成内容',
      '重复交替组合，专打最容易抢键的字母',
      '建议每天练 1–2 局，观察弱点键变化'
    ],
    daily: [
      '每天同一套固定题目，适合对比进步',
      '完成本局获得 1.5 倍经验',
      '今日目标：累计 300 次正确击键'
    ],
    endless: [
      '没有倒计时，按自己的节奏慢慢打',
      '先选一个顺手的输入方案：全拼、双拼、五笔或九键',
      '打累了按 Esc 或点「结束」，随时结算成绩'
    ]
  };

  // -------------------------------------------------------------------------
  // 图标
  // -------------------------------------------------------------------------
  const ICONS = {
    zap: '<path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    eyeoff: '<path d="M10.7 5.1A10.9 10.9 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.7 2.7M6.6 6.6A13.5 13.5 0 0 0 2 12s3 7 10 7c1.8 0 3.4-.5 4.8-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    spark: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    crown: '<path d="m2 7 5 5 5-7 5 7 5-5-2 11H4L2 7Z"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a4 4 0 0 0 6 0L5 7ZM19 7l-3 7a4 4 0 0 0 6 0l-3-7Z"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4a2 2 0 0 0 2 4h1M17 6h3a2 2 0 0 1-2 4h-1"/>',
    keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M10 13h4M8 16h8"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    'arrow-left': '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    'arrow-right': '<path d="M5 12h14M12 5l7 7-7 7"/>',
    'arrow-up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    play: '<path d="m7 4 13 8-13 8V4Z"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    flame: '<path d="M12 22c4.4 0 7-2.8 7-7 0-3-1.5-5.2-4-7 .2 1.6-.5 3-2 4 .3-3.5-1-7-4-9 .3 3-1.6 5.3-3.3 7.6C4.3 12.6 4 14 4 15c0 4.2 3.6 7 8 7Z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    mute: '<path d="M11 5 6 9H2v6h4l5 4V5ZM22 9l-6 6M16 9l6 6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    repeat: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
    infinity: '<path d="M12 12c-2.2-2.9-4.2-4.4-6.4-4.4a4.4 4.4 0 0 0 0 8.8c2.2 0 4.2-1.5 6.4-4.4Zm0 0c2.2 2.9 4.2 4.4 6.4 4.4a4.4 4.4 0 0 0 0-8.8c-2.2 0-4.2 1.5-6.4 4.4Z"/>',
    sword: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .7-8.95A6 6 0 0 0 6.4 9.6 4.5 4.5 0 0 0 7 19h10.5Z"/>',
    droplet: '<path d="M12 2.7 6.8 8a7.4 7.4 0 1 0 10.4 0L12 2.7Z"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6C9.5 14.5 12 13 13 12"/>',
    wave: '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5s2.5 2 5 2 2.5-2 5-2c1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2c1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2c1.3 0 1.9.5 2.5 1"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8Z"/>',
    medal: '<circle cx="12" cy="15" r="6"/><path d="M8.2 10.2 6 2h4l2 6 2-6h4l-2.2 8.2"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/>',
    square: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
  };

  function icon(name, size = 18) {
    const body = ICONS[name] || ICONS.info;
    return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fingerColor(id) {
    return `var(--f-${id})`;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function setRunActive(on) {
    document.body.classList.toggle('run-active', !!on);
  }

  function showFinishBtn(on) {
    const b = document.getElementById('btn-finish');
    if (b) b.hidden = !on;
  }

  // -------------------------------------------------------------------------
  // 状态与持久化
  // -------------------------------------------------------------------------
  function defaultState() {
    return {
      v: 1,
      xp: 0,
      total: { runs: 0, correct: 0, errors: 0, crossovers: 0, timeMs: 0, maxCombo: 0 },
      perKey: {},
      modes: {},
      daily: {},
      history: [],
      achievements: {},
      settings: { duration: 30, sound: true, scheme: 'quanpin' },
      adventure: { progress: {}, stars: {}, difficulty: 'normal' },
      arcade: {
        rain: { best: 0, runs: 0 },
        bubble: { best: 0, runs: 0 },
        quest: { cleared: 0, stars: {} }
      }
    };
  }

  function loadState() {
    const def = defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return def;
      const merged = {
        ...def,
        ...data,
        total: { ...def.total, ...(data.total && typeof data.total === 'object' ? data.total : {}) },
        settings: { ...def.settings, ...(data.settings && typeof data.settings === 'object' ? data.settings : {}) },
        perKey: data.perKey && typeof data.perKey === 'object' ? data.perKey : {},
        modes: data.modes && typeof data.modes === 'object' ? data.modes : {},
        daily: data.daily && typeof data.daily === 'object' ? data.daily : {},
        achievements: data.achievements && typeof data.achievements === 'object' ? data.achievements : {},
        history: Array.isArray(data.history) ? data.history : [],
        adventure: { ...def.adventure, ...(data.adventure && typeof data.adventure === 'object' ? data.adventure : {}) },
        arcade: {
          rain: { ...def.arcade.rain, ...(data.arcade && data.arcade.rain ? data.arcade.rain : {}) },
          bubble: { ...def.arcade.bubble, ...(data.arcade && data.arcade.bubble ? data.arcade.bubble : {}) },
          quest: { ...def.arcade.quest, ...(data.arcade && data.arcade.quest ? data.arcade.quest : {}) }
        }
      };
      if (!DURATIONS.includes(Number(merged.settings.duration))) merged.settings.duration = 30;
      merged.settings.duration = Number(merged.settings.duration);
      merged.settings.sound = merged.settings.sound !== false;
      const KS = window.KeyFlowSchemes;
      if (!KS || !KS.SCHEMES[merged.settings.scheme]) merged.settings.scheme = 'quanpin';
      merged.adventure.progress = merged.adventure.progress && typeof merged.adventure.progress === 'object' ? merged.adventure.progress : {};
      merged.adventure.stars = merged.adventure.stars && typeof merged.adventure.stars === 'object' ? merged.adventure.stars : {};
      if (!DIFFICULTIES[merged.adventure.difficulty]) merged.adventure.difficulty = 'normal';
      merged.arcade.quest.stars = merged.arcade.quest.stars && typeof merged.arcade.quest.stars === 'object' ? merged.arcade.quest.stars : {};
      merged.xp = Math.max(0, Number(merged.xp) || 0);
      return merged;
    } catch (err) {
      return def;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // 本地存储不可用时静默忽略，训练仍可进行
    }
  }

  let state = loadState();
  let currentView = null;
  let currentMode = null;
  let currentRouteKey = 'home';
  let activeRun = null;
  let modalState = null;
  let lastFocused = null;
  let onScreenShift = false;
  let kbShiftHeld = false;
  let audioCtx = null;
  let advWorld = null;
  let advPending = null;
  let questPending = 0;
  let lastGameRun = null;

  const ENEMY_EMOJI = {
    slime: '🦠', mushroom: '🍄', vine: '🌿', boar: '🐗', bear: '🐻',
    crab: '🦀', jellyfish: '🎐', octopus: '🐙', shark: '🦈', whale: '🐳',
    cloud: '☁️', bird: '🐦', thunder: '⚡', dragon: '🐉'
  };

  function getDuration() {
    const d = Number(state.settings.duration);
    return DURATIONS.includes(d) ? d : 30;
  }

  function getScheme() {
    const S = window.KeyFlowSchemes;
    const id = state.settings.scheme;
    return S && S.SCHEMES[id] ? id : 'quanpin';
  }

  function isHanziMode(modeId) {
    return modeId === 'territory' || modeId === 'endless';
  }

  function schemePickerHtml() {
    const S = window.KeyFlowSchemes;
    if (!S) return '';
    const cur = getScheme();
    const meta = S.schemeMeta(cur);
    return `<div class="scheme-picker">
      <div class="sp-head"><span class="rd-label">${icon('keyboard', 15)}输入方案</span><span class="sp-current">${esc(meta.desc)}</span></div>
      <div class="scheme-chips" role="group" aria-label="输入方案">
        ${S.SCHEME_ORDER.map((id) => {
          const m = S.schemeMeta(id);
          return `<button type="button" class="scheme-chip${id === cur ? ' on' : ''}" data-action="set-scheme" data-scheme="${id}" aria-pressed="${id === cur}">${esc(m.name)}</button>`;
        }).join('')}
      </div>
    </div>`;
  }

  function isTouchDevice() {
    try {
      const mm = window.matchMedia;
      if (mm && mm('(pointer: coarse)').matches) return true;
      if (mm && mm('(any-pointer: fine)').matches) return false;
      return (navigator.maxTouchPoints || 0) > 0;
    } catch (err) {
      return false;
    }
  }

  function lastNDates(n) {
    const out = [];
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i, 12);
      out.push({ date: d, key: dateKey(d) });
    }
    return out;
  }

  function bestOverall() {
    let best = { wpm: 0, mode: null };
    for (const [id, m] of Object.entries(state.modes)) {
      if (m && m.runs > 0 && (m.bestWpm || 0) > best.wpm) best = { wpm: m.bestWpm, mode: id };
    }
    if (!best.mode) {
      for (const r of state.history) {
        if (r && r.wpm > best.wpm) best = { wpm: r.wpm, mode: r.mode };
      }
    }
    return best;
  }

  // -------------------------------------------------------------------------
  // 顶部栏与底部导航
  // -------------------------------------------------------------------------
  function renderTopbar() {
    const topbar = document.getElementById('topbar');
    if (!topbar) return;
    const info = levelInfo(state.xp);
    const links = NAV_ITEMS.map((it) => {
      const on = currentRouteKey === it.key;
      return `<a class="nav-link${on ? ' active' : ''}" href="${it.href}"${on ? ' aria-current="page"' : ''}>${icon(it.icon, 17)}<span>${it.label}</span></a>`;
    }).join('');
    topbar.innerHTML = `<div class="topbar-in">
      <a class="logo" href="#/" aria-label="KeyFlow 键流 首页">
        <svg class="logo-mark" viewBox="0 0 34 34" aria-hidden="true">
          <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3aa765"/><stop offset="1" stop-color="#8fd36a"/></linearGradient></defs>
          <rect width="34" height="34" rx="10" fill="url(#lg)"/>
          <path d="M12.5 8.5v17M12.5 17l8-8.5M12.5 17l8 8.5" stroke="#fffdf6" stroke-width="2.8" stroke-linecap="round" fill="none"/>
        </svg>
        <span class="logo-name">KeyFlow</span><span class="logo-sub">键流</span>
      </a>
      <nav class="nav" aria-label="主导航">${links}</nav>
      <div class="top-actions">
        <a class="level-chip" href="#/stats" title="等级与数据"><span class="lc-lv">Lv.${info.level}</span><span class="lc-title">${info.title}</span></a>
        <button type="button" class="icon-btn" data-action="open-settings" aria-label="设置" title="设置">${icon('settings', 18)}</button>
      </div>
    </div>`;
  }

  function renderBottomNav() {
    const bn = document.getElementById('bottom-nav');
    if (!bn) return;
    bn.innerHTML = NAV_ITEMS.map((it) => {
      const on = currentRouteKey === it.key;
      return `<a class="bn-link${on ? ' active' : ''}" href="${it.href}"${on ? ' aria-current="page"' : ''}>${icon(it.icon, 20)}<span>${it.short}</span></a>`;
    }).join('');
  }

  function updateTopbar() {
    renderTopbar();
    renderBottomNav();
  }

  // -------------------------------------------------------------------------
  // 首页
  // -------------------------------------------------------------------------
  function renderHome() {
    currentView = 'home';
    const view = document.getElementById('view');
    const info = levelInfo(state.xp);
    const today = dateKey();
    const todayCount = state.daily[today] || 0;
    const streak = calcStreak(state.daily, today, DAILY_GOAL);
    const best = bestOverall();
    const weak = weakKeysFromStats(state.perKey, 5);
    const goalPct = Math.min(100, Math.round((todayCount / DAILY_GOAL) * 100));
    const weekDots = lastNDates(7).map(({ date, key }) => {
      const v = state.daily[key] || 0;
      const cls = v >= DAILY_GOAL ? 'done' : v > 0 ? 'part' : '';
      const todayCls = key === today ? ' today' : '';
      const wd = '日一二三四五六'[date.getDay()];
      return `<span class="pd ${cls}${todayCls}" title="${key} · ${v} 键">${wd}</span>`;
    }).join('');

    const advProg = state.adventure.progress || {};
    const advCleared = WORLD_ORDER.reduce((sum, id) => sum + Math.min(5, advProg[id] || 0), 0);
    const advStars = Object.values(state.adventure.stars || {}).reduce((a, b) => a + (b || 0), 0);
    const worldChips = WORLD_ORDER.map((id) => {
      const w = WORLDS[id];
      const done = Math.min(5, advProg[id] || 0);
      const wi = w.accent === 'green' ? 'leaf' : w.accent === 'ocean' ? 'wave' : 'cloud';
      return `<span class="ac-world" data-accent="${w.accent}"><i>${icon(wi, 13)}</i><span>${w.name}</span><b>${done}/5</b></span>`;
    }).join('');

    const baseCards = ['flow', 'territory', 'numbers', 'cipher', 'blind', 'adaptive'].map((id) => {
      const m = MODES[id];
      const rec = state.modes[id];
      const bestTxt = rec && rec.runs > 0 ? `最佳 ${Math.round(rec.bestWpm)} WPM` : '未挑战';
      return `<a class="mode-card" href="#/train/${m.id}" data-accent="${m.accent}">
        <span class="mc-top">
          <span class="mc-icon">${icon(m.icon, 20)}</span>
          <span class="mc-en">${m.en}</span>
          <span class="mc-best">${bestTxt}</span>
        </span>
        <h3>${m.name}</h3>
        <span class="mc-tag">${m.tag}</span>
        <p>${m.desc}</p>
        <span class="mc-foot"><span>${icon('clock', 14)}${m.duration} 秒</span><span class="mc-go">开始 ${icon('arrow-right', 15)}</span></span>
      </a>`;
    }).join('');

    const rainBest = state.arcade.rain.best || 0;
    const bubbleBest = state.arcade.bubble.best || 0;
    const questStars = Object.values(state.arcade.quest.stars || {}).reduce((a, b) => a + (b || 0), 0);

    const weakStrip = weak.length ? `<div class="weak-strip">
      <span class="ws-icon">${icon('target', 20)}</span>
      <div class="ws-main">
        <b>发现你的弱点键</b>
        <span>${weak.map((w) => `<kbd>${w.key.toUpperCase()}</kbd>`).join('')} 的错误率或反应速度偏弱，来一局弱点特训专打短板。</span>
      </div>
      <a class="btn primary sm" href="#/train/adaptive">弱点特训 ${icon('arrow-right', 15)}</a>
    </div>` : '';

    view.innerHTML = `
      <section class="hero">
        <div class="hero-copy">
          <span class="kicker"><i></i>TYPE · ADVENTURE · RHYTHM</span>
          <h1>让指尖，<br><span class="grad">去大自然里冒险。</span></h1>
          <p>KeyFlow 键流是一间明亮的指尖乐园：不限时慢慢练、打怪闯关、接住落下的单词，也能专练左右手分工。支持全拼、双拼、五笔与九键，越界会被立刻抓出来。</p>
          <div class="hero-cta">
            <a class="btn primary lg" href="#/train/adventure">${icon('sword', 18)}开始大冒险</a>
            <a class="btn ghost lg" href="#/train/endless">${icon('infinity', 18)}无尽训练 · 不限时</a>
          </div>
          <div class="hero-meta">
            <span>${icon('shield', 14)}本地运行 · 数据不上传</span>
            <span>${icon('keyboard', 14)}全拼 / 双拼 / 五笔 / 九键</span>
            <span>${icon('map', 14)}3 大世界 + 3 个小游戏</span>
          </div>
        </div>
        <aside class="profile-card" aria-label="个人训练概览">
          <div class="pc-top">
            <div class="pc-lv"><span class="pc-lv-num">Lv.${info.level}</span><span class="pc-lv-title">${info.title}</span></div>
            <span class="pc-xp-text">${info.into} / ${info.need} XP</span>
          </div>
          <div class="pc-xp"><i style="width:${(info.progress * 100).toFixed(1)}%"></i></div>
          <div class="pc-stats">
            <div class="pc-stat"><span class="pcs-ic flame">${icon('flame', 16)}</span><div><b>${streak}<small> 天</small></b><span>连续打卡</span></div></div>
            <div class="pc-stat"><span class="pcs-ic cyan">${icon('zap', 16)}</span><div><b>${todayCount}<small> / ${DAILY_GOAL}</small></b><span>今日击键</span></div></div>
            <div class="pc-stat"><span class="pcs-ic violet">${icon('gauge', 16)}</span><div><b>${best.wpm ? Math.round(best.wpm) : 0}<small> WPM</small></b><span>历史最佳</span></div></div>
          </div>
          <div class="pc-goal">
            <div class="pc-goal-head"><span>${icon('target', 14)}今日目标</span><b>${todayCount} / ${DAILY_GOAL} 键</b></div>
            <div class="pc-goal-bar"><i style="width:${goalPct}%"></i></div>
            <div class="pc-week">${weekDots}</div>
          </div>
        </aside>
      </section>

      <section aria-label="每日挑战">
        <a class="daily-banner" href="#/train/daily" data-accent="lime">
          <span class="db-icon">${icon('calendar', 26)}</span>
          <span class="db-main">
            <span class="db-en">DAILY · 每日更新</span>
            <strong>今日挑战</strong>
            <span class="db-desc">每天一套固定题目的交替冲刺，完成后获得 1.5 倍经验。</span>
          </span>
          <span class="db-right">
            <span class="db-goal">
              <span>今日目标 ${todayCount} / ${DAILY_GOAL} 键</span>
              <span class="db-bar"><i style="width:${goalPct}%"></i></span>
            </span>
            <span class="btn primary sm db-btn">开始挑战 ${icon('arrow-right', 15)}</span>
          </span>
        </a>
      </section>

      <section aria-label="冒险与小游戏" style="margin-top:32px">
        <div class="section-head">
          <div>
            <h2>冒险与小游戏</h2>
            <p>把每一次落键变成攻击、接词和闯关，玩着玩着就快了。</p>
          </div>
        </div>
        <div class="play-grid">
          <a class="adventure-card" href="#/train/adventure" data-accent="green">
            <span class="adc-art">${icon('sword', 34)}</span>
            <span class="adc-main">
              <span class="adc-en">ADVENTURE · 打怪闯关</span>
              <strong>打字大冒险</strong>
              <span class="adc-desc">输入词语编码发动攻击，挑战 3 大世界 15 只怪物，四档难度从初学者到极限。</span>
              <span class="adc-worlds">${worldChips}</span>
            </span>
            <span class="adc-side">
              <span class="adc-prog"><b>${advCleared}<small> / 15 关</small></b><span>已通关 · ★ ${advStars}</span></span>
              <span class="btn primary sm">${advCleared ? '继续冒险' : '开始冒险'} ${icon('arrow-right', 15)}</span>
            </span>
          </a>
          <a class="mini-card" href="#/train/rain" data-accent="sky">
            <span class="mini-top"><span class="mini-icon">${icon('cloud', 22)}</span><span class="mini-en">WORD RAIN</span></span>
            <h3>词语雨</h3>
            <span class="mc-tag">反应 · 英文单词</span>
            <p>单词从天空落下，在落地前把它们全部打掉，守住三颗爱心。</p>
            <span class="mini-foot"><span>${icon('star', 14)}${rainBest ? '最高 ' + rainBest + ' 分' : '还没玩过'}</span><span class="mc-go">去接词 ${icon('arrow-right', 15)}</span></span>
          </a>
          <a class="mini-card" href="#/train/bubble" data-accent="ocean">
            <span class="mini-top"><span class="mini-icon">${icon('droplet', 22)}</span><span class="mini-en">BUBBLE POP</span></span>
            <h3>泡泡爆破</h3>
            <span class="mc-tag">编码 · 连击</span>
            <p>海底泡泡不断上浮，按你的输入方案敲出编码，在 45 秒内戳破更多泡泡。</p>
            <span class="mini-foot"><span>${icon('star', 14)}${bubbleBest ? '最高 ' + bubbleBest + ' 分' : '还没玩过'}</span><span class="mc-go">去戳泡泡 ${icon('arrow-right', 15)}</span></span>
          </a>
          <a class="mini-card" href="#/train/quest" data-accent="amber">
            <span class="mini-top"><span class="mini-icon">${icon('flag', 22)}</span><span class="mini-en">TYPING QUEST</span></span>
            <h3>打字闯关</h3>
            <span class="mc-tag">关卡 · 精准</span>
            <p>8 个关卡逐级解锁，把整句英文准确敲完，按速度与准确率赢取三星。</p>
            <span class="mini-foot"><span>${icon('star', 14)}${questStars ? '已获 ' + questStars + ' / 24 星' : '8 个关卡等你挑战'}</span><span class="mc-go">去闯关 ${icon('arrow-right', 15)}</span></span>
          </a>
        </div>
      </section>

      <section aria-label="基础训练" style="margin-top:32px">
        <div class="section-head">
          <div>
            <h2>基础训练</h2>
            <p>从新手到高手：不限时慢练、限时冲刺、盲打与弱点特训。</p>
          </div>
        </div>
        <a class="endless-banner" href="#/train/endless" data-accent="green">
          <span class="eb-icon">${icon('infinity', 26)}</span>
          <span class="eb-main">
            <span class="eb-en">ENDLESS · 新手推荐</span>
            <strong>无尽训练</strong>
            <span class="eb-desc">没有倒计时，按自己的节奏慢慢打。支持全拼、双拼、五笔与九键，随时按 Esc 结束并查看成绩。</span>
          </span>
          <span class="eb-right"><span class="btn primary sm">${icon('play', 15)}慢慢练</span></span>
        </a>
        <div class="mode-grid">${baseCards}</div>
        ${weakStrip}
      </section>

      <footer class="foot">
        <span>KeyFlow 键流 · 纯前端离线运行，数据仅保存在本机浏览器</span>
        <span>先准确，再提速。</span>
      </footer>
    `;
  }

  // -------------------------------------------------------------------------
  // 训练页：准备界面
  // -------------------------------------------------------------------------
  function renderTrain(modeId) {
    const meta = modeMeta(modeId);
    currentView = 'train';
    currentMode = modeId;
    activeRun = null;
    onScreenShift = false;
    kbShiftHeld = false;
    setRunActive(false);
    const view = document.getElementById('view');
    view.innerHTML = `<div class="train" data-accent="${meta.accent}">
      <div class="train-head">
        <a class="icon-btn" href="#/" aria-label="返回首页" title="返回首页">${icon('arrow-left', 18)}</a>
        <div class="th-title">
          <div class="th-name">${icon(meta.icon, 20)}${meta.name}</div>
          <div class="th-sub">${meta.en} · ${meta.tag}</div>
        </div>
        <div class="th-actions">
          <button type="button" class="icon-btn" data-action="sound-toggle" aria-label="音效开关" title="音效开关">${icon(state.settings.sound ? 'volume' : 'mute', 18)}</button>
          <button type="button" class="btn ghost sm" data-action="finish-run" id="btn-finish" hidden>${icon('check', 15)}结束</button>
          <button type="button" class="btn ghost sm" data-action="restart" title="重新开始">${icon('rotate', 15)}重来</button>
        </div>
      </div>
      <div id="train-body"></div>
    </div>`;
    renderReady();
  }

  function renderReady() {
    const body = document.getElementById('train-body');
    if (!body || !currentMode) return;
    const modeId = currentMode;
    activeRun = null;
    onScreenShift = false;
    kbShiftHeld = false;
    setRunActive(false);
    const fin = document.getElementById('btn-finish');
    if (fin) fin.hidden = true;
    advPending = null;
    questPending = 0;
    if (GAME_MODES[modeId]) {
      renderGameReady(body, modeId);
      return;
    }
    const meta = modeMeta(modeId);
    const dur = modeId === 'daily' ? (meta.duration || 30) : getDuration();
    const tips = READY_TIPS[modeId] || READY_TIPS.flow;
    const touch = isTouchDevice();
    let durHtml = '';
    if (modeId === 'endless') {
      durHtml = `<div class="ready-dur"><span class="rd-label">${icon('infinity', 15)}不限时训练 · 随时按 Esc 或点「结束」结算</span></div>`;
    } else if (modeId === 'daily') {
      durHtml = `<div class="ready-dur"><span class="rd-label">${icon('clock', 15)}固定时长 ${dur} 秒 · 今日题目相同</span></div>`;
    } else {
      durHtml = `<div class="ready-dur">
          <span class="rd-label">${icon('clock', 15)}训练时长</span>
          <div class="seg" role="group" aria-label="训练时长">
            ${DURATIONS.map((d) => `<button type="button" class="seg-btn${d === dur ? ' on' : ''}" data-action="set-duration" data-duration="${d}" aria-pressed="${d === dur}">${d} 秒</button>`).join('')}
          </div>
        </div>`;
    }
    let keysHtml = '';
    if (modeId === 'adaptive') {
      const weak = weakKeysFromStats(state.perKey, 5);
      const keys = adaptivePool(weak);
      const note = !weak.length
        ? '暂无足够数据，先用主行热身键'
        : weak.length < keys.length
          ? '弱点键 + 主行热身键补足'
          : '来自最近的错误率与反应延迟';
      keysHtml = `<div class="ready-keys"><span>特训键</span>${keys.map((k) => `<kbd>${k.toUpperCase()}</kbd>`).join('')}<span class="rk-note">${note}</span></div>`;
    }
    const schemeHtml = isHanziMode(modeId) ? schemePickerHtml() : '';
    const blindTip = modeId === 'blind'
      ? `<div class="ready-note">${touch ? '触屏设备会保留屏幕键盘，但不会显示下一个键的提示。' : '当前设备将收起屏幕键盘，请只凭手指记忆输入。'}</div>`
      : '';
    body.innerHTML = `<section class="ready">
      <div class="ready-icon">${icon(meta.icon, 30)}</div>
      <div class="ready-en">${meta.en} · ${meta.tag}</div>
      <h2>${meta.name}</h2>
      <p>${meta.desc}</p>
      <ul class="ready-tips">${tips.map((t) => `<li>${icon('check', 15)}<span>${t}</span></li>`).join('')}</ul>
      ${schemeHtml}
      ${durHtml}
      ${keysHtml}
      <button type="button" class="btn primary lg" data-action="start-run">${icon('play', 18)}${modeId === 'endless' ? '开始无尽训练' : '开始训练'}<kbd>Enter</kbd></button>
      <div class="ready-note">准备好后按 Enter 或点击按钮开始 · 按 Esc 提前结束</div>
      ${blindTip}
    </section>`;
  }

  function renderGameReady(body, modeId) {
    if (modeId === 'adventure') renderAdventureReady(body);
    else if (modeId === 'rain') renderRainReady(body);
    else if (modeId === 'bubble') renderBubbleReady(body);
    else if (modeId === 'quest') renderQuestReady(body);
  }

  function advWorldUnlocked(worldId) {
    const i = WORLD_ORDER.indexOf(worldId);
    if (i <= 0) return true;
    const prev = WORLD_ORDER[i - 1];
    return (state.adventure.progress[prev] || 0) >= 5;
  }

  function worldIcon(worldId) {
    const w = WORLDS[worldId];
    return w.accent === 'green' ? 'leaf' : w.accent === 'ocean' ? 'wave' : 'cloud';
  }

  function renderAdventureReady(body) {
    const meta = modeMeta('adventure');
    const diffId = state.adventure.difficulty;
    const diff = DIFFICULTIES[diffId] || DIFFICULTIES.normal;
    const best = bestOverall().wpm;
    if (!advWorld || !WORLDS[advWorld] || !advWorldUnlocked(advWorld)) {
      advWorld = WORLD_ORDER.find((id) => advWorldUnlocked(id) && (state.adventure.progress[id] || 0) < 5) || 'forest';
    }
    const world = WORLDS[advWorld];
    const prog = Math.min(world.stages.length, state.adventure.progress[advWorld] || 0);
    const diffHtml = DIFFICULTY_ORDER.map((id) => {
      const d = DIFFICULTIES[id];
      const w = C.difficultyWpm(id, best);
      const on = id === diffId;
      return `<button type="button" class="diff-chip${on ? ' on' : ''}" data-action="set-difficulty" data-difficulty="${id}" aria-pressed="${on}"><b>${d.name}</b><span>${w} WPM</span></button>`;
    }).join('');
    const tabs = WORLD_ORDER.map((id) => {
      const w = WORLDS[id];
      const unlocked = advWorldUnlocked(id);
      const done = Math.min(w.stages.length, state.adventure.progress[id] || 0);
      return `<button type="button" class="world-tab${id === advWorld ? ' on' : ''}${unlocked ? '' : ' locked'}" data-action="adv-world" data-world="${id}" data-accent="${w.accent}" aria-pressed="${id === advWorld}">${icon(unlocked ? worldIcon(id) : 'lock', 16)}<span>${w.name}</span><b>${done}/5</b></button>`;
    }).join('');
    const nodes = world.stages.map((st) => {
      const unlocked = st.id <= prog + 1;
      const cleared = st.id <= prog;
      const stars = state.adventure.stars[advWorld + '-' + st.id] || 0;
      const es = C.battleEnemyStats(advWorld, st.id, diffId, best);
      const starsHtml = cleared ? `<span class="sn-stars">${[1, 2, 3].map((n) => `<i class="${n <= stars ? 'on' : ''}">★</i>`).join('')}</span>` : '';
      return `<button type="button" class="stage-node${unlocked ? '' : ' locked'}${cleared ? ' cleared' : ''}${st.id === prog + 1 ? ' cur' : ''}" data-action="adv-start" data-world="${advWorld}" data-stage="${st.id}" ${unlocked ? '' : 'disabled'} aria-label="${st.name}${unlocked ? '' : ' 未解锁'}">
        <span class="sn-art">${unlocked ? (ENEMY_EMOJI[st.kind] || '👾') : icon('lock', 20)}</span>
        <span class="sn-main"><b>${st.id}. ${st.name}${st.boss ? ' <em>BOSS</em>' : ''}</b><span>HP ${es.hp} · 攻击 ${es.dmg} · 每 ${(es.intervalMs / 1000).toFixed(1)} 秒出手</span></span>
        ${starsHtml}
        <span class="sn-go">${unlocked ? (cleared ? '再战' : '挑战') : '未解锁'}</span>
      </button>`;
    }).join('');
    const nextUnlocked = world.stages[Math.min(world.stages.length, prog + 1) - 1] || world.stages[0];
    body.innerHTML = `<section class="ready adv-ready" data-accent="green">
      <div class="ready-icon">${icon(meta.icon, 30)}</div>
      <div class="ready-en">${meta.en} · ${meta.tag}</div>
      <h2>打字大冒险</h2>
      <p>${world.desc}</p>
      <div class="adv-setup">
        <div class="adv-row">
          <span class="rd-label">${icon('flame', 15)}难度</span>
          <div class="diff-row" role="group" aria-label="难度">${diffHtml}</div>
        </div>
        <div class="adv-diff-desc">${icon('info', 14)}<span>${esc(diff.desc)}${diffId === 'extreme' ? ` 当前按你的历史最佳校准为约 ${C.difficultyWpm(diffId, best)} WPM。` : ''}</span></div>
        <div class="world-tabs" role="group" aria-label="世界">${tabs}</div>
        <div class="stage-list">${nodes}</div>
      </div>
      ${schemePickerHtml()}
      <button type="button" class="btn primary lg" data-action="adv-start" data-world="${advWorld}" data-stage="${nextUnlocked.id}">${icon('sword', 18)}挑战 ${nextUnlocked.name}<kbd>Enter</kbd></button>
      <div class="ready-note">点击关卡直接开战 · 打字攻击怪物，别让它把你打倒 · 按 Esc 撤退</div>
    </section>`;
  }

  function renderRainReady(body) {
    const meta = modeMeta('rain');
    const best = state.arcade.rain.best || 0;
    body.innerHTML = `<section class="ready" data-accent="sky">
      <div class="ready-icon">${icon('cloud', 30)}</div>
      <div class="ready-en">${meta.en} · ${meta.tag}</div>
      <h2>词语雨</h2>
      <p>${meta.desc}</p>
      <ul class="ready-tips">
        <li>${icon('check', 15)}<span>直接敲出正在下落的英文单词，不用按空格</span></li>
        <li>${icon('check', 15)}<span>敲对一个词就把它打散，连击越高分数越多</span></li>
        <li>${icon('check', 15)}<span>单词落地会失去一颗爱心，三颗爱心用完就结束</span></li>
      </ul>
      <div class="ready-dur"><span class="rd-label">${icon('star', 15)}历史最高 ${best ? best + ' 分' : '暂无记录'}</span></div>
      <button type="button" class="btn primary lg" data-action="start-run">${icon('play', 18)}开始接词<kbd>Enter</kbd></button>
      <div class="ready-note">按 Esc 可提前结束本局 · 触屏可用下方屏幕键盘</div>
    </section>`;
  }

  function renderBubbleReady(body) {
    const meta = modeMeta('bubble');
    const best = state.arcade.bubble.best || 0;
    body.innerHTML = `<section class="ready" data-accent="ocean">
      <div class="ready-icon">${icon('droplet', 30)}</div>
      <div class="ready-en">${meta.en} · ${meta.tag}</div>
      <h2>泡泡爆破</h2>
      <p>${meta.desc}</p>
      <ul class="ready-tips">
        <li>${icon('check', 15)}<span>泡泡上写着汉字和编码，直接敲出编码把它戳破</span></li>
        <li>${icon('check', 15)}<span>多个泡泡同时上浮时，先打最接近水面的那个</span></li>
        <li>${icon('check', 15)}<span>45 秒内连击越高、编码越长，得分越多</span></li>
      </ul>
      ${schemePickerHtml()}
      <div class="ready-dur"><span class="rd-label">${icon('star', 15)}历史最高 ${best ? best + ' 分' : '暂无记录'}</span></div>
      <button type="button" class="btn primary lg" data-action="start-run">${icon('play', 18)}开始戳泡泡<kbd>Enter</kbd></button>
      <div class="ready-note">按 Esc 可提前结束本局 · 触屏可用下方屏幕键盘</div>
    </section>`;
  }

  function renderQuestReady(body) {
    const meta = modeMeta('quest');
    const cleared = state.arcade.quest.cleared || 0;
    const starsMap = state.arcade.quest.stars || {};
    const totalStars = Object.values(starsMap).reduce((a, b) => a + (b || 0), 0);
    const cards = QUEST_LEVELS.map((lv) => {
      const unlocked = lv.id <= cleared + 1;
      const stars = starsMap[lv.id] || 0;
      return `<button type="button" class="quest-card${unlocked ? '' : ' locked'}${lv.id <= cleared ? ' cleared' : ''}" data-action="quest-start" data-level="${lv.id}" data-scene="${lv.scene}" ${unlocked ? '' : 'disabled'}>
        <span class="qc-head"><b>第 ${lv.id} 关</b>${unlocked ? `<span class="qc-stars">${[1, 2, 3].map((n) => `<i class="${n <= stars ? 'on' : ''}">★</i>`).join('')}</span>` : `<span class="qc-lock">${icon('lock', 14)}未解锁</span>`}</span>
        <strong class="qc-name">${lv.name}</strong>
        <span class="qc-text">${esc(lv.text)}</span>
        <span class="qc-meta">${icon('clock', 13)}${lv.time} 秒 · ${lv.text.length} 字符</span>
      </button>`;
    }).join('');
    body.innerHTML = `<section class="ready quest-ready" data-accent="amber">
      <div class="ready-icon">${icon(meta.icon, 30)}</div>
      <div class="ready-en">${meta.en} · ${meta.tag}</div>
      <h2>打字闯关</h2>
      <p>${meta.desc}</p>
      <div class="ready-dur"><span class="rd-label">${icon('star', 15)}已通关 ${cleared} / 8 关 · 累计 ${totalStars} / 24 星</span></div>
      <div class="quest-grid">${cards}</div>
      <div class="ready-note">逐关解锁 · 把整句英文准确敲完，按速度与准确率评星 · 按 Esc 可中止本关</div>
    </section>`;
  }

  // -------------------------------------------------------------------------
  // 虚拟键盘
  // -------------------------------------------------------------------------
  function kbKeyButton(k) {
    const info = KEY_INFO[k];
    const f = info.finger;
    const shifted = SHIFTED[k];
    const label = keyDisplay(k);
    const aria = k === ' ' ? '空格' : label + (shifted ? ' / ' + shifted : '');
    return `<button type="button" class="key" data-key="${esc(k)}" data-hand="${f.hand}" style="--fc:${fingerColor(f.id)}" aria-label="${esc(aria)}" tabindex="-1"><span class="kc">${esc(label)}</span>${shifted ? `<span class="ks">${esc(shifted)}</span>` : ''}</button>`;
  }

  function kbRowsHtml() {
    const r0 = KEY_ROWS[0].map(kbKeyButton).join('');
    const r1 = KEY_ROWS[1].map(kbKeyButton).join('');
    const r2 = KEY_ROWS[2].map(kbKeyButton).join('');
    const r3 = KEY_ROWS[3].map(kbKeyButton).join('');
    return `
      <div class="kb-row" data-row="num"><span class="key ghost">\`</span>${r0}<span class="key ghost">⌫</span></div>
      <div class="kb-row" data-row="1"><span class="key ghost">Tab</span>${r1}</div>
      <div class="kb-row" data-row="2"><span class="key ghost">Caps</span>${r2}<span class="key ghost">Enter</span></div>
      <div class="kb-row" data-row="3">
        <button type="button" class="key mod key-shift left" data-shift="left" style="--fc:var(--f-rp)" aria-label="左 Shift" tabindex="-1">Shift</button>
        ${r3}
        <button type="button" class="key mod key-shift right" data-shift="right" style="--fc:var(--f-lp)" aria-label="右 Shift" tabindex="-1">Shift</button>
      </div>
      <div class="kb-row" data-row="4">
        <span class="key ghost">Ctrl</span><span class="key ghost">Alt</span>
        <button type="button" class="key key-space" data-key=" " data-hand="T" style="--fc:var(--f-th);flex:6 1 0" aria-label="空格" tabindex="-1"><span class="kc">空格</span></button>
        <span class="key ghost">Alt</span><span class="key ghost">Fn</span>
      </div>`;
  }

  const NINE_KEYS = [
    ['2', 'ABC'], ['3', 'DEF'],
    ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
    ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ']
  ];

  function kbNineRowsHtml() {
    const key = ([d, letters]) => {
      const info = KEY_INFO[d];
      const f = info.finger;
      return `<button type="button" class="key key-nine" data-key="${d}" data-hand="${f.hand}" style="--fc:${fingerColor(f.id)}" aria-label="${d} ${letters}" tabindex="-1"><span class="kc">${d}</span><span class="ks">${letters}</span></button>`;
    };
    return `
      <div class="kb-row kb-row-nine" data-row="9a">${key(NINE_KEYS[0])}${key(NINE_KEYS[1])}</div>
      <div class="kb-row kb-row-nine" data-row="9b">${key(NINE_KEYS[2])}${key(NINE_KEYS[3])}${key(NINE_KEYS[4])}</div>
      <div class="kb-row kb-row-nine" data-row="9c">${key(NINE_KEYS[5])}${key(NINE_KEYS[6])}${key(NINE_KEYS[7])}</div>`;
  }

  function kbPanelHtml(modeId, layout) {
    if (layout === '9') {
      return `<section class="kb-panel" id="kb-panel">
        <div class="kb-zones"><span class="kz kz-l"><i></i>左手区 · 2–5</span><span class="kz kz-r"><i></i>右手区 · 6–9</span></div>
        <div class="kb interactive layout-9" id="kb">${kbNineRowsHtml()}</div>
      </section>`;
    }
    const zones = modeId === 'numbers'
      ? ['左手区 · 1–5', '右手区 · 6–0']
      : modeId === 'cipher'
        ? ['左手区 · 左半键', '右手区 · 右半键']
        : ['左手区 · Q–T / A–G', '右手区 · Y–P / H–;'];
    return `<section class="kb-panel" id="kb-panel">
      <div class="kb-zones"><span class="kz kz-l"><i></i>${zones[0]}</span><span class="kz kz-r"><i></i>${zones[1]}</span></div>
      <div class="kb interactive layout-${layout}" id="kb">${kbRowsHtml()}</div>
    </section>`;
  }

  function fullCoachHtml() {
    const fingers = (ids) => ids.map((id) => {
      const f = FINGERS[id];
      return `<span class="finger" data-finger="${id}" style="--fc:${fingerColor(id)}"><i></i><span>${f.short}</span></span>`;
    }).join('');
    return `<section class="coach" id="coach">
      <div class="hand-panel">
        <div class="hp-head"><span>左手</span><b id="left-count">0 次</b></div>
        <div class="fingers">${fingers(['lp', 'lr', 'lm', 'li'])}</div>
      </div>
      <div class="next-hint">
        <span class="nh-label">下一个键</span>
        <div class="nh-row">
          <span class="nh-key" id="nh-key">A</span>
          <span class="nh-finger" id="nh-finger"></span>
        </div>
        <span class="nh-shift" id="nh-shift"></span>
      </div>
      <div class="hand-panel">
        <div class="hp-head"><b id="right-count">0 次</b><span>右手</span></div>
        <div class="fingers">${fingers(['ri', 'rm', 'rr', 'rp'])}</div>
      </div>
      <div class="coach-balance">
        <span class="cb-label" id="bal-left">左 0%</span>
        <span class="bal-track"><i class="bal-l" id="bal-l" style="width:50%"></i><i class="bal-r" id="bal-r" style="width:50%"></i></span>
        <span class="cb-label" id="bal-right">0% 右</span>
      </div>
    </section>`;
  }

  function blindCoachHtml(touch) {
    return `<section class="coach blind-coach">
      <div class="blind-note">
        ${icon('eyeoff', 22)}
        <div>
          <b>盲打模式</b>
          <span>${touch ? '键盘提示已收起，屏幕键盘保留用于点击输入。' : '键盘提示已收起，请只凭手指记忆输入。'}</span>
        </div>
      </div>
    </section>`;
  }

  // -------------------------------------------------------------------------
  // 训练引擎
  // -------------------------------------------------------------------------
  function recordStat(map, base, ok, delta) {
    if (!base) return;
    const rec = map[base] || (map[base] = { attempts: 0, errors: 0, ms: 0 });
    rec.attempts += 1;
    if (ok) rec.ms += delta;
    else rec.errors += 1;
  }

  function mergeKeyStats(target, src) {
    for (const [k, s] of Object.entries(src)) {
      const t = target[k] || (target[k] = { attempts: 0, errors: 0, ms: 0 });
      t.attempts += s.attempts;
      t.errors += s.errors;
      t.ms += s.ms;
    }
  }

  function appendToken(run) {
    const res = run.gen.tokens.next();
    if (!res || res.done || !res.value) return false;
    const raw = res.value;
    const token = {
      index: run.tokens.length,
      text: raw.text,
      label: raw.label || null,
      popup: raw.popup || null,
      pinyin: raw.pinyin || null,
      part: raw.part || 0,
      partCount: raw.partCount || 1,
      last: !!raw.last,
      startStep: run.steps.length,
      el: document.createElement('span'),
      sepEl: null,
      done: false,
      charEls: []
    };
    token.el.className = 'tok';
    for (let i = 0; i < raw.text.length; i++) {
      const chEl = document.createElement('span');
      chEl.className = 'ch';
      chEl.textContent = raw.text[i];
      token.el.appendChild(chEl);
      token.charEls.push(chEl);
      run.steps.push({ ch: raw.text[i], el: chEl, tokenIndex: token.index, kind: 'char' });
    }
    run.tokens.push(token);
    run.streamEl.appendChild(token.el);
    const needSpace = !raw.last && !(isHanziMode(run.mode) && token.part < token.partCount - 1);
    if (needSpace) {
      const sp = document.createElement('span');
      sp.className = 'sp';
      run.streamEl.appendChild(sp);
      token.sepEl = sp;
      run.steps.push({ ch: ' ', el: sp, tokenIndex: token.index, kind: 'space' });
    }
    return true;
  }

  function fillStream(run) {
    let guard = 0;
    while (run.steps.length - run.stepIndex < 28 && guard < 40) {
      if (!appendToken(run)) break;
      guard += 1;
    }
  }

  function pruneStream(run) {
    const cur = run.steps[run.stepIndex] ? run.steps[run.stepIndex].tokenIndex : run.tokenIndex;
    while (run.prunedUpTo < cur - 8) {
      const t = run.tokens[run.prunedUpTo];
      if (!t) break;
      if (t.el && t.el.parentNode) t.el.remove();
      if (t.sepEl && t.sepEl.parentNode) t.sepEl.remove();
      run.prunedUpTo += 1;
    }
  }

  function keepActiveVisible(run) {
    const step = run.steps[run.stepIndex];
    if (!step || !step.el || !run.streamEl) return;
    const stream = run.streamEl;
    const sr = stream.getBoundingClientRect();
    const er = step.el.getBoundingClientRect();
    const top = er.top - sr.top + stream.scrollTop;
    const lh = parseFloat(getComputedStyle(stream).lineHeight) || 48;
    const target = Math.max(0, Math.round((top - lh) / lh) * lh);
    if (Math.abs(stream.scrollTop - target) > 1) stream.scrollTop = target;
  }

  function updateTerritoryHeader(run) {
    if (!isHanziMode(run.mode) || !run.terrPinyinEl) return;
    const step = run.steps[run.stepIndex];
    if (!step) return;
    const curTok = run.tokens[step.tokenIndex];
    if (!curTok || !curTok.pinyin) return;
    const start = curTok.index - curTok.part;
    const doneInCur = step.kind === 'char'
      ? Math.min(curTok.text.length, Math.max(0, run.stepIndex - curTok.startStep))
      : curTok.text.length;
    const key = start + ':' + step.tokenIndex + ':' + doneInCur + ':' + run.scheme;
    if (key === run.terrKey) return;
    run.terrKey = key;
    run.terrHanziEl.textContent = curTok.label || '';
    const S = window.KeyFlowSchemes;
    const sm = S ? S.schemeMeta(run.scheme) : null;
    let html = '';
    for (let i = 0; i < curTok.partCount; i++) {
      const tok = run.tokens[start + i];
      if (!tok) continue;
      const code = tok.text;
      let done;
      if (tok.index < step.tokenIndex) done = code.length;
      else if (tok.index === step.tokenIndex) done = doneInCur;
      else done = 0;
      const isCur = tok.index === step.tokenIndex;
      const cls = 'terr-part' + (isCur ? ' cur' : '') + (code.length && done >= code.length ? ' done' : '');
      let chars = '';
      for (let c = 0; c < code.length; c++) {
        const isAct = isCur && c === done;
        chars += `<span class="ch${c < done ? ' ok' : ''}${isAct ? ' active' : ''}">${esc(code[c])}</span>`;
      }
      html += `<span class="${cls}">${chars}</span>`;
    }
    run.terrPinyinEl.innerHTML = html;
    if (run.terrTagEl && sm) run.terrTagEl.textContent = `看汉字 · 打${sm.short}编码`;
    if (run.terrHintEl) run.terrHintEl.textContent = (sm && sm.id !== 'quanpin') ? `拼音 ${curTok.pinyin}` : '';
  }

  function setActiveStep(run) {
    const step = run.steps[run.stepIndex];
    if (!step) return;
    const token = run.tokens[step.tokenIndex];
    if (step.kind === 'char') {
      step.el.classList.add('active');
      if (token) token.el.classList.add('cur');
    } else {
      step.el.classList.add('active');
    }
    keepActiveVisible(run);
    if (isHanziMode(run.mode)) updateTerritoryHeader(run);
  }

  function advanceStep(run) {
    const step = run.steps[run.stepIndex];
    if (!step) return;
    const token = run.tokens[step.tokenIndex];
    if (step.kind === 'char') {
      step.el.classList.remove('active');
      step.el.classList.add('ok');
      const isLast = token && step.el === token.charEls[token.charEls.length - 1];
      if (isLast) {
        token.done = true;
        token.el.classList.add('done');
        token.el.classList.remove('cur');
        if (token.popup && isHanziMode(run.mode)) pop(run, token.popup);
      }
    } else {
      step.el.classList.remove('active');
      step.el.classList.add('ok');
    }
    run.stepIndex += 1;
    fillStream(run);
    const next = run.steps[run.stepIndex];
    if (next) {
      run.tokenIndex = next.tokenIndex;
      pruneStream(run);
      setActiveStep(run);
    } else if (run.mode === 'quest') {
      finishQuest(run);
    }
  }

  function pop(run, text, cls) {
    if (!run.popsEl) return;
    while (run.popsEl.children.length >= 5) run.popsEl.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'pop' + (cls ? ' ' + cls : '');
    el.textContent = text;
    run.popsEl.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, 1000);
  }

  function showAlert(run, msg, kind) {
    if (!run.alertEl) return;
    run.alertEl.className = 'alert ' + kind + ' show';
    run.alertEl.innerHTML = `${icon(kind === 'bad' ? 'alert' : 'info', 15)}<span>${esc(msg)}</span>`;
    clearTimeout(run.alertTimer);
    run.alertTimer = setTimeout(() => {
      if (run.alertEl) run.alertEl.classList.remove('show');
    }, 1900);
  }

  function retrigger(el, cls, dur) {
    if (!el) return;
    el.classList.remove('shake', 'shake-soft');
    void el.offsetWidth;
    el.classList.add(cls);
    clearTimeout(el._shakeTimer);
    el._shakeTimer = setTimeout(() => el.classList.remove(cls), dur);
  }

  function bumpTile(run, id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 430);
  }

  function flashFinger(run, f, miss) {
    if (!f || !run.coachEl || run.blindHints) return;
    const el = run.coachEl.querySelector(`.finger[data-finger="${f.id}"]`);
    if (!el) return;
    if (miss) {
      el.classList.remove('on', 'miss');
      void el.offsetWidth;
      el.classList.add('miss');
      setTimeout(() => el.classList.remove('miss'), 540);
    } else {
      el.classList.add('on');
      clearTimeout(el._onTimer);
      el._onTimer = setTimeout(() => el.classList.remove('on'), 130);
    }
  }

  function flashKey(run, base) {
    if (!run || !run.kb || !base) return;
    const el = run.keyEls[base];
    if (!el) return;
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
    clearTimeout(el._hitTimer);
    el._hitTimer = setTimeout(() => el.classList.remove('hit'), 190);
  }

  function clearKbHints(run) {
    if (!run.nextEls) return;
    for (const el of run.nextEls) el.classList.remove('next', 'next-shift');
    run.nextEls = [];
  }

  function updateKbShift(run) {
    if (!run || !run.kb) return;
    run.kb.classList.toggle('shift-on', onScreenShift || kbShiftHeld);
  }

  function updateNextHint(run) {
    if (!run || run.phase !== 'running') return;
    const step = run.steps[run.stepIndex];
    if (!step) return;
    if (run.blindHints) return;
    const ch = step.ch;
    if (run.nhKey) {
      run.nhKey.textContent = keyDisplay(ch);
      run.nhKey.classList.toggle('wide', ch === ' ');
    }
    if (run.nhFinger) {
      const f = fingerOf(ch);
      if (f) {
        const col = fingerColor(f.id);
        run.nhFinger.innerHTML = `<i style="background:${col};color:${col}"></i><span>${f.name}</span>`;
      } else {
        run.nhFinger.innerHTML = '';
      }
    }
    if (run.nhShift) {
      if (isShiftChar(ch)) {
        const sk = shiftKeyFor(ch);
        run.nhShift.innerHTML = sk ? `${icon('arrow-up', 12)}按住 ${sk.label}` : '';
      } else {
        run.nhShift.innerHTML = '';
      }
    }
    clearKbHints(run);
    if (run.kb) {
      const base = baseKey(ch);
      if (base) {
        const keyEl = run.keyEls[base];
        if (keyEl) {
          keyEl.classList.add('next');
          run.nextEls.push(keyEl);
        }
        if (isShiftChar(ch)) {
          const sk = shiftKeyFor(ch);
          if (sk) {
            const sh = run.shiftEls[sk.base === 'ShiftRight' ? 'right' : 'left'];
            if (sh) {
              sh.classList.add('next-shift');
              run.nextEls.push(sh);
            }
          }
        }
      }
    }
  }

  function updateHUD(run, now) {
    if (!run || !run.hud) return;
    const t = typeof now === 'number' ? now : performance.now();
    const endless = run.mode === 'endless';
    const elapsedMs = Math.max(1, endless ? t - run.startedAt : Math.min(run.durationMs, t - run.startedAt));
    const leftMs = run.phase === 'running' && !endless ? Math.max(0, run.durationMs - (t - run.startedAt)) : 0;
    const attempts = run.correct + run.errors;
    const acc = attempts > 0 ? (run.correct / attempts) * 100 : 100;
    const liveWpm = run.correct > 0 ? (run.correct / 5) / (elapsedMs / 60000) : 0;
    if (endless) run.hud.time.innerHTML = `${(elapsedMs / 1000).toFixed(1)}<small>s</small>`;
    else run.hud.time.innerHTML = `${(leftMs / 1000).toFixed(1)}<small>s</small>`;
    run.hud.wpm.innerHTML = `${Math.round(liveWpm)}<small>WPM</small>`;
    run.hud.acc.innerHTML = `${acc.toFixed(0)}<small>%</small>`;
    run.hud.combo.textContent = String(run.combo);
    run.hud.alt.textContent = String(run.alt);
    run.hud.cross.textContent = String(run.crossovers);
    if (run.hud.tileTime) run.hud.tileTime.classList.toggle('low', run.phase === 'running' && !endless && leftMs <= 5000);
    if (run.hud.tileAcc) run.hud.tileAcc.classList.toggle('bad', attempts >= 10 && acc < 85);
    if (run.barEl) run.barEl.style.width = endless ? '100%' : `${Math.max(0, Math.min(100, (leftMs / run.durationMs) * 100))}%`;
    if (run.balEls) {
      const total = run.hands.L + run.hands.R;
      const pctL = total > 0 ? Math.round((run.hands.L / total) * 100) : 0;
      const pctR = total > 0 ? 100 - pctL : 0;
      if (run.balEls.left) run.balEls.left.textContent = `${run.hands.L} 次`;
      if (run.balEls.right) run.balEls.right.textContent = `${run.hands.R} 次`;
      if (run.balEls.bl) run.balEls.bl.textContent = `左 ${pctL}%`;
      if (run.balEls.br) run.balEls.br.textContent = `${pctR}% 右`;
      if (run.balEls.balL) run.balEls.balL.style.width = `${total > 0 ? pctL : 50}%`;
      if (run.balEls.balR) run.balEls.balR.style.width = `${total > 0 ? pctR : 50}%`;
    }
  }

  function tick(now) {
    const run = activeRun;
    if (!run || run.phase !== 'running') return;
    if (run.game) {
      if (run.mode === 'adventure') tickAdventure(run, now);
      else if (run.mode === 'rain') tickRain(run, now);
      else if (run.mode === 'bubble') tickBubble(run, now);
      return;
    }
    if (Number.isFinite(run.durationMs) && now - run.startedAt >= run.durationMs) {
      run.elapsedMs = run.durationMs;
      updateHUD(run, run.startedAt + run.durationMs);
      if (run.questLevel) run.result = 'lose';
      finishRun('time');
      return;
    }
    updateHUD(run, now);
    run.raf = requestAnimationFrame(tick);
  }

  function startRun() {
    if (currentView !== 'train' || !currentMode) return;
    const modeId = currentMode;
    const meta = modeMeta(modeId);
    const body = document.getElementById('train-body');
    if (!body) return;
    if (modeId === 'adventure') { startAdventureRun(body); return; }
    if (modeId === 'rain') { startRainRun(body); return; }
    if (modeId === 'bubble') { startBubbleRun(body); return; }

    let questLevel = null;
    if (modeId === 'quest') {
      const cleared = state.arcade.quest.cleared || 0;
      const wantId = questPending || Math.min(QUEST_LEVELS.length, cleared + 1);
      questLevel = QUEST_LEVELS.find((l) => l.id === wantId) || QUEST_LEVELS[0];
      if (questLevel.id > cleared + 1) {
        questPending = 0;
        toast('先通关前面的关卡再挑战这里', 'warn', 'lock');
        renderReady();
        return;
      }
      questPending = 0;
      lastGameRun = { mode: 'quest', level: questLevel.id };
    } else {
      lastGameRun = null;
    }
    const endless = modeId === 'endless';
    const scheme = isHanziMode(modeId) ? getScheme() : 'quanpin';
    const duration = questLevel ? questLevel.time : (modeId === 'daily' ? (meta.duration || 30) : getDuration());
    const durationMs = endless ? Infinity : duration * 1000;
    const weak = modeId === 'adaptive' ? weakKeysFromStats(state.perKey, 5) : [];
    const rng = modeId === 'daily' ? mulberry32(dailySeed()) : Math.random;
    const gen = createGenerator(modeId, { rng, weakKeys: weak, scheme, text: questLevel ? questLevel.text : '' });
    const blind = modeId === 'blind';
    const touch = isTouchDevice();
    const showKb = !blind || touch;
    const layout = (modeId === 'numbers' || modeId === 'cipher') ? 'full' : (isHanziMode(modeId) ? schemeLayoutOf(scheme) : 'letters');
    const timeLabel = endless ? '已用时间' : (questLevel ? '剩余时间' : '时间');

    const coachHtml = blind ? blindCoachHtml(touch) : fullCoachHtml();
    const kbHtml = showKb ? kbPanelHtml(modeId, layout) : '';
    const questHead = questLevel
      ? `<div class="quest-head"><span class="qh-badge">第 ${questLevel.id} 关</span><b>${esc(questLevel.name)}</b><span class="qh-tip">限时 ${questLevel.time} 秒 · 准确敲完整句即可通关</span></div>`
      : '';

    body.innerHTML = `
      <div class="hud">
        <div class="hud-tile time" id="tile-time"><span class="ht-label">${icon('clock', 13)}${timeLabel}</span><span class="ht-val" id="hud-time">0.0<small>s</small></span></div>
        <div class="hud-tile" id="tile-wpm"><span class="ht-label">${icon('gauge', 13)}速度</span><span class="ht-val" id="hud-wpm">0<small>WPM</small></span></div>
        <div class="hud-tile" id="tile-acc"><span class="ht-label">${icon('target', 13)}准确率</span><span class="ht-val" id="hud-acc">100<small>%</small></span></div>
        <div class="hud-tile" id="tile-combo"><span class="ht-label">${icon('zap', 13)}连击</span><span class="ht-val" id="hud-combo">0</span></div>
        <div class="hud-tile" id="tile-alt"><span class="ht-label">${icon('repeat', 13)}交替</span><span class="ht-val" id="hud-alt">0</span></div>
        <div class="hud-tile" id="tile-cross"><span class="ht-label">${icon('shield', 13)}越界</span><span class="ht-val" id="hud-cross">0</span></div>
      </div>
      <div class="alert" id="stage-alert" role="status" aria-live="polite"></div>
      <section class="stage" id="stage" aria-label="训练区域">
        <div class="stage-progress"><i id="stage-bar"></i></div>
        <div class="pops" id="pops" aria-hidden="true"></div>
        ${questHead}
        ${isHanziMode(modeId) ? `<div class="terr-head" id="terr-head"><div class="terr-hanzi" id="terr-hanzi"></div><div class="terr-info"><span class="terr-tag" id="terr-tag">看汉字 · 打编码</span><div class="terr-pinyin" id="terr-pinyin"></div></div></div>` : ''}
        <div class="stream-wrap"><div class="stream" id="stream"></div></div>
      </section>
      ${coachHtml}
      ${kbHtml}
    `;

    const q = (id) => document.getElementById(id);
    const run = {
      mode: modeId,
      meta,
      scheme,
      questLevel,
      durationSec: duration,
      durationMs,
      gen,
      streamEl: q('stream'),
      stageEl: q('stage'),
      alertEl: q('stage-alert'),
      popsEl: q('pops'),
      barEl: q('stage-bar'),
      terrPinyinEl: q('terr-pinyin'),
      terrHanziEl: q('terr-hanzi'),
      terrTagEl: q('terr-tag'),
      hud: {
        time: q('hud-time'), wpm: q('hud-wpm'), acc: q('hud-acc'),
        combo: q('hud-combo'), alt: q('hud-alt'), cross: q('hud-cross'),
        tileTime: q('tile-time'), tileAcc: q('tile-acc')
      },
      coachEl: q('coach'),
      kb: q('kb'),
      blind,
      blindHints: blind,
      nhKey: q('nh-key'),
      nhFinger: q('nh-finger'),
      nhShift: q('nh-shift'),
      balEls: {
        left: q('left-count'), right: q('right-count'),
        bl: q('bal-left'), br: q('bal-right'),
        balL: q('bal-l'), balR: q('bal-r')
      },
      keyEls: {},
      shiftEls: {},
      nextEls: [],
      tokens: [],
      steps: [],
      stepIndex: 0,
      tokenIndex: 0,
      prunedUpTo: 0,
      correct: 0,
      errors: 0,
      crossovers: 0,
      combo: 0,
      maxCombo: 0,
      alt: 0,
      altMax: 0,
      lastHand: null,
      hands: { L: 0, R: 0 },
      keyStats: {},
      startedAt: performance.now(),
      lastAttemptAt: performance.now(),
      elapsedMs: 0,
      phase: 'running',
      raf: 0,
      terrKey: '',
      alertTimer: 0
    };
    run.lastAttemptAt = run.startedAt;
    if (run.kb) {
      run.kb.querySelectorAll('.key[data-key]').forEach((el) => { run.keyEls[el.dataset.key] = el; });
      run.kb.querySelectorAll('[data-shift]').forEach((el) => { run.shiftEls[el.dataset.shift] = el; });
    }

    activeRun = run;
    onScreenShift = false;
    kbShiftHeld = false;
    setRunActive(true);
    showFinishBtn(endless || !!questLevel);
    fillStream(run);
    setActiveStep(run);
    updateHUD(run, run.startedAt);
    updateNextHint(run);
    updateKbShift(run);
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    window.scrollTo(0, 0);
    run.raf = requestAnimationFrame(tick);
  }

  function handleChar(actual) {
    const run = activeRun;
    if (!run || run.phase !== 'running') return;
    if (run.game) {
      if (run.mode === 'adventure') advHandleChar(run, actual);
      else if (run.mode === 'rain') rainHandleChar(run, actual);
      else if (run.mode === 'bubble') bubbleHandleChar(run, actual);
      return;
    }
    const step = run.steps[run.stepIndex];
    if (!step) return;
    const expected = step.ch;
    const now = performance.now();
    let delta = now - run.lastAttemptAt;
    run.lastAttemptAt = now;
    delta = Math.max(0, Math.min(2500, delta));
    const base = baseKey(expected);
    const targetF = fingerOf(expected);

    if (actual === expected) {
      run.correct += 1;
      run.combo += 1;
      if (run.combo > run.maxCombo) run.maxCombo = run.combo;
      const hand = handOf(expected);
      if (hand === 'L' || hand === 'R') {
        run.hands[hand] += 1;
        if (run.lastHand && run.lastHand !== hand) run.alt += 1;
        else run.alt = 1;
        if (run.alt > run.altMax) run.altMax = run.alt;
        run.lastHand = hand;
      }
      recordStat(run.keyStats, base, true, delta);
      flashFinger(run, targetF, false);
      flashKey(run, base);
      advanceStep(run);
      if (run.combo > 0 && run.combo % 25 === 0) {
        pop(run, `${run.combo} 连击`, 'combo');
        bumpTile(run, 'tile-combo');
        sfx('combo');
      }
      updateHUD(run, now);
      updateNextHint(run);
    } else {
      run.errors += 1;
      run.combo = 0;
      run.alt = 0;
      run.lastHand = null;
      const cls = classifyError(expected, actual);
      if (cls.type === 'crossover') {
        run.crossovers += 1;
        if (run.kb) {
          run.kb.dataset.steal = cls.stealHand || '';
          clearTimeout(run.kb._stealTimer);
          run.kb._stealTimer = setTimeout(() => { if (run.kb) delete run.kb.dataset.steal; }, 480);
        }
      }
      recordStat(run.keyStats, base, false, 0);
      flashKey(run, baseKey(actual));
      step.el.classList.add('err');
      const errEl = step.el;
      setTimeout(() => { if (errEl) errEl.classList.remove('err'); }, 260);
      retrigger(run.stageEl, cls.type === 'crossover' ? 'shake' : 'shake-soft', 380);
      flashFinger(run, targetF, true);
      const expName = keyDisplay(expected);
      let msg;
      if (cls.type === 'crossover') {
        msg = `越界！${cls.actualFinger ? cls.actualFinger.name : '另一只手'}抢了${cls.expectedFinger ? cls.expectedFinger.name : ''}的 ${expName}`;
      } else if (cls.type === 'shift') {
        const sk = shiftKeyFor(expected);
        msg = cls.needShift
          ? `需要 Shift：按住 ${sk ? sk.label : 'Shift'} 打出 ${expName}`
          : `多按了 Shift：目标是 ${expName}`;
      } else if (cls.type === 'finger') {
        msg = `指法偏差：${expName} 应该用${cls.expectedFinger ? cls.expectedFinger.name : '正确手指'}`;
      } else {
        msg = `按错了：目标是 ${expName}`;
      }
      showAlert(run, msg, cls.type === 'crossover' ? 'bad' : 'soft');
      if (cls.type === 'crossover') bumpTile(run, 'tile-cross');
      sfx('err');
      updateHUD(run, now);
    }
  }

  // -------------------------------------------------------------------------
  // 冒险模式与小游戏引擎
  // -------------------------------------------------------------------------
  function schemeLayoutOf(schemeId) {
    const S = window.KeyFlowSchemes;
    const m = S ? S.schemeMeta(schemeId) : null;
    return m && m.layout === '9' ? '9' : 'letters';
  }

  function typingErrorText(expected, actual, cls) {
    const expName = keyDisplay(expected);
    if (cls.type === 'crossover') {
      return `越界！${cls.actualFinger ? cls.actualFinger.name : '另一只手'}抢了${cls.expectedFinger ? cls.expectedFinger.name : ''}的 ${expName}`;
    }
    if (cls.type === 'shift') {
      const sk = shiftKeyFor(expected);
      return cls.needShift
        ? `需要 Shift：按住 ${sk ? sk.label : 'Shift'} 打出 ${expName}`
        : `多按了 Shift：目标是 ${expName}`;
    }
    if (cls.type === 'finger') {
      return `指法偏差：${expName} 应该用${cls.expectedFinger ? cls.expectedFinger.name : '正确手指'}`;
    }
    return `按错了：目标是 ${expName}`;
  }

  function newGameRun(modeId, meta) {
    const now = performance.now();
    return {
      mode: modeId, meta, game: true,
      correct: 0, errors: 0, crossovers: 0, combo: 0, maxCombo: 0,
      alt: 0, altMax: 0, lastHand: null, hands: { L: 0, R: 0 }, keyStats: {},
      startedAt: now, lastAttemptAt: now, lastTickAt: now, elapsedMs: 0,
      durationMs: Infinity, durationSec: 0, finishReason: null,
      phase: 'running', raf: 0, alertTimer: 0, nextEls: [],
      keyEls: {}, shiftEls: {}, kb: null, alertEl: null, popsEl: null, stageEl: null, hintEl: null, barEl: null,
      hud: {}, result: null, score: 0, stars: 0
    };
  }

  function bindGameRun(run, ids) {
    const q = (id) => document.getElementById(id);
    run.stageEl = q('stage');
    run.alertEl = q('stage-alert');
    run.popsEl = q('pops');
    run.hintEl = q('game-hint');
    run.barEl = q('stage-bar');
    run.kb = q('kb');
    if (run.kb) {
      run.kb.querySelectorAll('.key[data-key]').forEach((el) => { run.keyEls[el.dataset.key] = el; });
      run.kb.querySelectorAll('[data-shift]').forEach((el) => { run.shiftEls[el.dataset.shift] = el; });
    }
    for (const [key, id] of Object.entries(ids || {})) {
      const el = q(id);
      if (el) run.hud[key] = el;
    }
    activeRun = run;
    onScreenShift = false;
    kbShiftHeld = false;
    setRunActive(true);
    showFinishBtn(true);
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    window.scrollTo(0, 0);
    run.lastTickAt = performance.now();
    run.raf = requestAnimationFrame(tick);
  }

  function gameTypeCorrect(run, expected, now) {
    run.correct += 1;
    run.combo += 1;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;
    const hand = handOf(expected);
    if (hand === 'L' || hand === 'R') {
      run.hands[hand] += 1;
      if (run.lastHand && run.lastHand !== hand) run.alt += 1;
      else run.alt = 1;
      if (run.alt > run.altMax) run.altMax = run.alt;
      run.lastHand = hand;
    }
    let delta = now - run.lastAttemptAt;
    run.lastAttemptAt = now;
    delta = Math.max(0, Math.min(2500, delta));
    recordStat(run.keyStats, baseKey(expected), true, delta);
    flashKey(run, baseKey(expected));
  }

  function gameTypeWrong(run, expected, actual, now) {
    run.errors += 1;
    run.combo = 0;
    run.alt = 0;
    run.lastHand = null;
    run.lastAttemptAt = now;
    const cls = classifyError(expected, actual);
    if (cls.type === 'crossover') run.crossovers += 1;
    recordStat(run.keyStats, baseKey(expected), false, 0);
    flashKey(run, baseKey(actual));
    return cls;
  }

  function gameBaseStats(run, now) {
    const elapsedMs = Math.max(1, now - run.startedAt);
    const attempts = run.correct + run.errors;
    const acc = attempts > 0 ? (run.correct / attempts) * 100 : 100;
    const wpm = run.correct > 0 ? (run.correct / 5) / (elapsedMs / 60000) : 0;
    return { acc, wpm, elapsedMs };
  }

  function setGameHint(run, ch) {
    clearKbHints(run);
    if (!run.hintEl) return;
    if (!ch) {
      run.hintEl.innerHTML = '';
      return;
    }
    if (run.kb) {
      const base = baseKey(ch);
      const keyEl = run.keyEls[base];
      if (keyEl) { keyEl.classList.add('next'); run.nextEls.push(keyEl); }
      if (isShiftChar(ch)) {
        const sk = shiftKeyFor(ch);
        if (sk) {
          const sh = run.shiftEls[sk.base === 'ShiftRight' ? 'right' : 'left'];
          if (sh) { sh.classList.add('next-shift'); run.nextEls.push(sh); }
        }
      }
    }
    const f = fingerOf(ch);
    run.hintEl.innerHTML = `<span class="gh-label">下一个键</span><span class="gh-key${ch === ' ' ? ' wide' : ''}">${esc(keyDisplay(ch))}</span>${f ? `<span class="gh-finger"><i style="background:${fingerColor(f.id)};color:${fingerColor(f.id)}"></i>${f.name}</span>` : ''}`;
  }

  // ---------- 打字大冒险 ----------
  function advWordPool(worldId, schemeId) {
    const S = window.KeyFlowSchemes;
    const raw = (S && S.ADVENTURE_WORDS && S.ADVENTURE_WORDS[worldId]) || [];
    const pool = [];
    for (const row of raw) {
      const item = { hanzi: row[0], pinyin: row[1] || '' };
      const enc = S ? S.encodeWord(item, schemeId) : null;
      const code = enc ? String(enc.code || '').toLowerCase() : '';
      if (code) pool.push({ hanzi: item.hanzi, pinyin: item.pinyin, code });
    }
    if (!pool.length) {
      for (const item of [...PINYIN_SINGLE, ...PINYIN_DOUBLE]) {
        const enc = S ? S.encodeWord(item, schemeId) : null;
        const code = enc ? String(enc.code || '').toLowerCase() : '';
        if (code) pool.push({ hanzi: item.hanzi, pinyin: item.pinyin, code });
      }
    }
    return pool;
  }

  function startAdventureRun(body) {
    const meta = modeMeta('adventure');
    const diffId = state.adventure.difficulty;
    const best = bestOverall().wpm;
    let worldId = advPending && advPending.world;
    let stageId = advPending && advPending.stage;
    if (!worldId || !WORLDS[worldId]) worldId = advWorld && WORLDS[advWorld] ? advWorld : 'forest';
    if (!advWorldUnlocked(worldId)) worldId = 'forest';
    const world = WORLDS[worldId];
    const prog = Math.min(world.stages.length, state.adventure.progress[worldId] || 0);
    if (!stageId || stageId < 1 || stageId > world.stages.length) stageId = Math.min(world.stages.length, prog + 1);
    if (stageId > prog + 1) stageId = Math.min(world.stages.length, prog + 1);
    advPending = null;
    advWorld = worldId;
    lastGameRun = { mode: 'adventure', world: worldId, stage: stageId };
    const es = C.battleEnemyStats(worldId, stageId, diffId, best);
    const st = es.stage;
    const diff = es.diff;
    const scheme = getScheme();
    const S = window.KeyFlowSchemes;
    const sm = S ? S.schemeMeta(scheme) : null;
    const family = sm ? sm.family : 'pinyin';
    const pool = advWordPool(worldId, scheme);
    const layout = schemeLayoutOf(scheme);
    const kbHtml = kbPanelHtml('adventure', layout);
    const showPinyin = family !== 'pinyin';
    body.innerHTML = `
      <div class="hud game-hud">
        <div class="hud-tile time" id="tile-php"><span class="ht-label">${icon('heart', 13)}我方生命</span><span class="ht-val" id="hud-php">${PLAYER_MAX_HP}</span></div>
        <div class="hud-tile" id="tile-ehp"><span class="ht-label">${icon('sword', 13)}敌人生命</span><span class="ht-val" id="hud-ehp">${es.hp}</span></div>
        <div class="hud-tile" id="tile-combo"><span class="ht-label">${icon('zap', 13)}连击</span><span class="ht-val" id="hud-combo">0</span></div>
        <div class="hud-tile" id="tile-acc"><span class="ht-label">${icon('target', 13)}准确率</span><span class="ht-val" id="hud-acc">100<small>%</small></span></div>
        <div class="hud-tile" id="tile-wpm"><span class="ht-label">${icon('gauge', 13)}速度</span><span class="ht-val" id="hud-wpm">0<small>WPM</small></span></div>
        <div class="hud-tile" id="tile-cross"><span class="ht-label">${icon('shield', 13)}越界</span><span class="ht-val" id="hud-cross">0</span></div>
      </div>
      <div class="alert" id="stage-alert" role="status" aria-live="polite"></div>
      <section class="stage battle" id="stage" aria-label="战斗区域">
        <div class="stage-progress"><i id="stage-bar" style="width:100%"></i></div>
        <div class="pops" id="pops" aria-hidden="true"></div>
        <div class="battle-top">
          <div class="fighter enemy" id="enemy-card">
            <div class="ft-art" aria-hidden="true">${ENEMY_EMOJI[st.kind] || '👾'}</div>
            <div class="ft-info">
              <div class="ft-name"><b>${esc(st.name)}</b>${st.boss ? '<em class="ft-boss">BOSS</em>' : ''}<span class="ft-sub">${esc(world.name)} · ${esc(diff.name)}</span></div>
              <div class="ft-bar enemy-bar"><i id="enemy-bar" style="width:100%"></i></div>
              <div class="ft-meta"><span id="enemy-hp-text">HP ${es.hp} / ${es.hp}</span><span id="enemy-atk">${Math.ceil(es.intervalMs / 1000)} 秒后出手</span></div>
            </div>
          </div>
          <div class="fighter player">
            <div class="ft-info">
              <div class="ft-name"><b>你 · 指尖剑士</b><span class="ft-sub">打错自伤 ${SELF_DAMAGE}</span></div>
              <div class="ft-bar player-bar"><i id="player-bar" style="width:100%"></i></div>
              <div class="ft-meta"><span id="player-hp-text">HP ${PLAYER_MAX_HP} / ${PLAYER_MAX_HP}</span></div>
            </div>
            <div class="ft-art player-art" aria-hidden="true">⌨️</div>
          </div>
        </div>
        <div class="battle-word" id="battle-word"></div>
        <div class="game-hint" id="game-hint"></div>
      </section>
      ${kbHtml}
    `;
    const run = newGameRun('adventure', meta);
    run.worldId = worldId;
    run.stageId = stageId;
    run.difficulty = diffId;
    run.scheme = scheme;
    run.showPinyin = showPinyin;
    run.pool = pool;
    run.enemy = { hp: es.hp, maxHp: es.hp, dmg: es.dmg, intervalMs: es.intervalMs, name: st.name };
    run.playerHp = PLAYER_MAX_HP;
    run.nextEnemyAttack = run.startedAt + es.intervalMs;
    run.word = null;
    run.wordIndex = 0;
    run.damageDealt = 0;
    run.lastWordHanzi = '';
    run.enemyCardEl = document.getElementById('enemy-card');
    run.wordEl = document.getElementById('battle-word');
    bindGameRun(run, {
      php: 'hud-php', ehp: 'hud-ehp', combo: 'hud-combo', acc: 'hud-acc', wpm: 'hud-wpm', cross: 'hud-cross',
      tileAcc: 'tile-acc',
      playerBar: 'player-bar', enemyBar: 'enemy-bar', playerHpText: 'player-hp-text', enemyHpText: 'enemy-hp-text', enemyAtk: 'enemy-atk'
    });
    advNextWord(run);
    updateAdventureHUD(run, run.startedAt);
  }

  function advNextWord(run) {
    const pool = run.pool;
    let item = null;
    for (let i = 0; i < 6; i++) {
      const cand = pool[Math.floor(Math.random() * pool.length)];
      if (!cand) break;
      if (cand.hanzi !== run.lastWordHanzi || pool.length <= 1) { item = cand; break; }
    }
    if (!item) item = pool[0] || { hanzi: '草', pinyin: 'cao', code: 'cao' };
    run.word = item;
    run.lastWordHanzi = item.hanzi;
    run.wordIndex = 0;
    renderBattleWord(run);
    setGameHint(run, item.code[0]);
  }

  function renderBattleWord(run, errAt) {
    if (!run.wordEl || !run.word) return;
    const w = run.word;
    let chars = '';
    for (let i = 0; i < w.code.length; i++) {
      const cls = i < run.wordIndex ? ' ok' : i === run.wordIndex ? ' active' + (errAt === i ? ' err' : '') : '';
      chars += `<span class="bw-ch${cls}">${esc(w.code[i])}</span>`;
    }
    run.wordEl.innerHTML = `<div class="bw-hanzi">${esc(w.hanzi)}</div><div class="bw-code">${chars}</div>${run.showPinyin ? `<div class="bw-hint">拼音 ${esc(w.pinyin)}</div>` : ''}`;
  }

  function updateAdventureHUD(run, now) {
    const t = typeof now === 'number' ? now : performance.now();
    const { acc, wpm } = gameBaseStats(run, t);
    const enemy = run.enemy;
    if (run.hud.php) run.hud.php.textContent = String(run.playerHp);
    if (run.hud.ehp) run.hud.ehp.textContent = String(enemy.hp);
    if (run.hud.combo) run.hud.combo.textContent = String(run.combo);
    if (run.hud.acc) run.hud.acc.innerHTML = `${acc.toFixed(0)}<small>%</small>`;
    if (run.hud.wpm) run.hud.wpm.innerHTML = `${Math.round(wpm)}<small>WPM</small>`;
    if (run.hud.cross) run.hud.cross.textContent = String(run.crossovers);
    if (run.hud.playerBar) run.hud.playerBar.style.width = `${Math.max(0, (run.playerHp / PLAYER_MAX_HP) * 100)}%`;
    if (run.hud.enemyBar) run.hud.enemyBar.style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;
    if (run.barEl) run.barEl.style.width = `${Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100))}%`;
    if (run.hud.playerHpText) run.hud.playerHpText.textContent = `HP ${run.playerHp} / ${PLAYER_MAX_HP}`;
    if (run.hud.enemyHpText) run.hud.enemyHpText.textContent = `HP ${enemy.hp} / ${enemy.maxHp}`;
    if (run.hud.enemyAtk && run.phase === 'running') {
      const left = Math.max(0, run.nextEnemyAttack - t);
      run.hud.enemyAtk.textContent = `${(left / 1000).toFixed(1)} 秒后出手`;
    }
    if (run.hud.tileAcc) run.hud.tileAcc.classList.toggle('bad', run.correct + run.errors >= 10 && acc < 85);
  }

  function tickAdventure(run, now) {
    if (run.phase !== 'running') return;
    if (now - run.nextEnemyAttack > run.enemy.intervalMs * 3) {
      run.nextEnemyAttack = now + run.enemy.intervalMs;
    }
    while (run.phase === 'running' && now >= run.nextEnemyAttack) {
      run.nextEnemyAttack += run.enemy.intervalMs;
      run.playerHp = Math.max(0, run.playerHp - run.enemy.dmg);
      pop(run, `-${run.enemy.dmg}`, 'hurt');
      retrigger(run.stageEl, 'shake-soft', 320);
      sfx('hurt');
      if (run.playerHp <= 0) {
        updateAdventureHUD(run, now);
        run.result = 'lose';
        finishRun('lose');
        return;
      }
    }
    updateAdventureHUD(run, now);
    run.raf = requestAnimationFrame(tick);
  }

  function advHandleChar(run, actual) {
    if (run.phase !== 'running' || !run.word) return;
    const now = performance.now();
    const expected = run.word.code[run.wordIndex];
    if (actual === expected) {
      gameTypeCorrect(run, expected, now);
      run.wordIndex += 1;
      if (run.wordIndex >= run.word.code.length) {
        const dmg = C.playerAttackDamage(run.word.code.length, run.combo);
        run.enemy.hp = Math.max(0, run.enemy.hp - dmg);
        run.damageDealt += dmg;
        run.score = run.damageDealt;
        pop(run, `-${dmg}`, 'dmg');
        if (run.enemyCardEl) {
          run.enemyCardEl.classList.remove('hit');
          void run.enemyCardEl.offsetWidth;
          run.enemyCardEl.classList.add('hit');
        }
        sfx('hit');
        if (run.combo > 0 && run.combo % 25 === 0) sfx('combo');
        if (run.enemy.hp <= 0) {
          run.result = 'win';
          run.stars = run.playerHp >= PLAYER_MAX_HP * 0.65 ? 3 : run.playerHp >= PLAYER_MAX_HP * 0.3 ? 2 : 1;
          updateAdventureHUD(run, now);
          finishRun('win');
          return;
        }
        advNextWord(run);
        updateAdventureHUD(run, now);
        return;
      }
      renderBattleWord(run);
      setGameHint(run, run.word.code[run.wordIndex]);
      updateAdventureHUD(run, now);
    } else {
      const cls = gameTypeWrong(run, expected, actual, now);
      run.playerHp = Math.max(0, run.playerHp - SELF_DAMAGE);
      renderBattleWord(run, run.wordIndex);
      retrigger(run.stageEl, cls.type === 'crossover' ? 'shake' : 'shake-soft', 380);
      showAlert(run, typingErrorText(expected, actual, cls), cls.type === 'crossover' ? 'bad' : 'soft');
      sfx('err');
      updateAdventureHUD(run, now);
      if (run.playerHp <= 0) {
        run.result = 'lose';
        finishRun('lose');
      }
    }
  }

  // ---------- 词语雨 ----------
  function rainWordPool() {
    const easy = WORDS_EASY.filter((w) => w.length >= 3 && w.length <= 5);
    const mid = WORDS_MEDIUM.filter((w) => w.length >= 5 && w.length <= 6);
    const pool = [...easy, ...mid];
    return pool.length ? pool : WORDS_EASY;
  }

  function startRainRun(body) {
    const meta = modeMeta('rain');
    lastGameRun = { mode: 'rain' };
    const kbHtml = kbPanelHtml('rain', 'letters');
    body.innerHTML = `
      <div class="hud game-hud">
        <div class="hud-tile time" id="tile-hearts"><span class="ht-label">${icon('heart', 13)}爱心</span><span class="ht-val hearts" id="hud-hearts">♥♥♥</span></div>
        <div class="hud-tile" id="tile-score"><span class="ht-label">${icon('star', 13)}得分</span><span class="ht-val" id="hud-score">0</span></div>
        <div class="hud-tile" id="tile-combo"><span class="ht-label">${icon('zap', 13)}连击</span><span class="ht-val" id="hud-combo">0</span></div>
        <div class="hud-tile" id="tile-acc"><span class="ht-label">${icon('target', 13)}准确率</span><span class="ht-val" id="hud-acc">100<small>%</small></span></div>
        <div class="hud-tile" id="tile-wpm"><span class="ht-label">${icon('gauge', 13)}速度</span><span class="ht-val" id="hud-wpm">0<small>WPM</small></span></div>
        <div class="hud-tile" id="tile-cross"><span class="ht-label">${icon('shield', 13)}越界</span><span class="ht-val" id="hud-cross">0</span></div>
      </div>
      <div class="alert" id="stage-alert" role="status" aria-live="polite"></div>
      <section class="stage rain-stage" id="stage" aria-label="词语雨区域">
        <div class="stage-progress"><i id="stage-bar" style="width:100%"></i></div>
        <div class="pops" id="pops" aria-hidden="true"></div>
        <div class="rain-field" id="rain-field"></div>
        <div class="rain-ground" aria-hidden="true"></div>
        <div class="game-hint" id="game-hint"></div>
      </section>
      ${kbHtml}
    `;
    const run = newGameRun('rain', meta);
    run.hearts = 3;
    run.maxHearts = 3;
    run.words = [];
    run.locked = null;
    run.lockIndex = 0;
    run.destroyed = 0;
    run.spawnEvery = 1600;
    run.nextSpawnAt = run.startedAt + 350;
    run.fieldEl = document.getElementById('rain-field');
    bindGameRun(run, {
      hearts: 'hud-hearts', score: 'hud-score', combo: 'hud-combo', acc: 'hud-acc', wpm: 'hud-wpm', cross: 'hud-cross', tileAcc: 'tile-acc'
    });
    updateRainHUD(run, run.startedAt);
  }

  function renderRainWord(run, w) {
    if (!w || !w.el) return;
    const locked = run.locked === w;
    let html = '';
    for (let i = 0; i < w.text.length; i++) {
      const cls = i < w.typed ? ' ok' : (locked && i === w.typed ? ' active' : '');
      html += `<span class="rw-ch${cls}">${esc(w.text[i])}</span>`;
    }
    w.el.innerHTML = html;
    w.el.classList.toggle('locked', locked);
  }

  function removeRainWord(run, w) {
    if (!w || w.dead) return;
    w.dead = true;
    const i = run.words.indexOf(w);
    if (i >= 0) run.words.splice(i, 1);
    if (w.el && w.el.parentNode) {
      w.el.classList.add('burst');
      setTimeout(() => { if (w.el && w.el.parentNode) w.el.remove(); }, 260);
    }
  }

  function spawnRainWord(run, now) {
    const elapsedSec = Math.max(0, (now - run.startedAt) / 1000);
    const pool = rainWordPool();
    let text = pool[Math.floor(Math.random() * pool.length)];
    for (let i = 0; i < 4; i++) {
      if (!run.words.some((w) => w.text === text)) break;
      text = pool[Math.floor(Math.random() * pool.length)];
    }
    const speed = 9.2 + Math.min(5.2, elapsedSec * 0.09);
    // 按舞台实际像素宽度定位，保证任何屏幕宽度下单词都不会被右边缘裁掉
    const fw = (run.fieldEl && run.fieldEl.clientWidth) || 800;
    const fs = fw < 500 ? 18 : 22;
    const wordPx = Math.min(fw - 16, Math.max(60, text.length * fs * 0.68 + 26));
    const maxLeft = Math.max(0, fw - wordPx - 10);
    let px = 10 + Math.random() * maxLeft;
    for (let i = 0; i < 8; i++) {
      const clash = run.words.some((w) => w.y < 26 && Math.abs(w.x - px) < wordPx + 14);
      if (!clash) break;
      px = 10 + Math.random() * maxLeft;
    }
    const el = document.createElement('span');
    el.className = 'rain-word';
    el.style.left = px.toFixed(1) + 'px';
    el.style.top = '-12%';
    const word = { text, x: px, y: -12, speed, el, dead: false, typed: 0 };
    el.innerHTML = text.split('').map((c) => `<span class="rw-ch">${esc(c)}</span>`).join('');
    run.fieldEl.appendChild(el);
    run.words.push(word);
    run.spawnEvery = Math.max(820, 1600 - elapsedSec * 14);
  }

  function updateRainHUD(run, now) {
    const t = typeof now === 'number' ? now : performance.now();
    const { acc, wpm } = gameBaseStats(run, t);
    if (run.hud.hearts) {
      run.hud.hearts.textContent = '♥'.repeat(Math.max(0, run.hearts)) + '♡'.repeat(Math.max(0, run.maxHearts - run.hearts));
    }
    if (run.hud.score) run.hud.score.textContent = String(run.score);
    if (run.hud.combo) run.hud.combo.textContent = String(run.combo);
    if (run.hud.acc) run.hud.acc.innerHTML = `${acc.toFixed(0)}<small>%</small>`;
    if (run.hud.wpm) run.hud.wpm.innerHTML = `${Math.round(wpm)}<small>WPM</small>`;
    if (run.hud.cross) run.hud.cross.textContent = String(run.crossovers);
    if (run.hud.tileAcc) run.hud.tileAcc.classList.toggle('bad', run.correct + run.errors >= 10 && acc < 85);
  }

  function tickRain(run, now) {
    if (run.phase !== 'running') return;
    const dt = Math.min(0.05, Math.max(0, (now - run.lastTickAt) / 1000));
    run.lastTickAt = now;
    if (now >= run.nextSpawnAt) {
      spawnRainWord(run, now);
      run.nextSpawnAt = now + run.spawnEvery;
    }
    for (const w of run.words) {
      w.y += w.speed * dt;
      if (w.el) w.el.style.top = w.y.toFixed(2) + '%';
    }
    for (let i = run.words.length - 1; i >= 0; i--) {
      const w = run.words[i];
      if (!w || w.dead) continue;
      if (w.y >= 96) {
        removeRainWord(run, w);
        if (run.locked === w) {
          run.locked = null;
          run.lockIndex = 0;
          setGameHint(run, null);
        }
        run.hearts -= 1;
        run.combo = 0;
        pop(run, '落地！', 'hurt');
        retrigger(run.stageEl, 'shake', 380);
        sfx('hurt');
        updateRainHUD(run, now);
        if (run.hearts <= 0) {
          run.result = 'lose';
          finishRun('lose');
          return;
        }
      }
    }
    updateRainHUD(run, now);
    run.raf = requestAnimationFrame(tick);
  }

  function rainMiss(run, actual, now, msg) {
    run.errors += 1;
    run.combo = 0;
    run.alt = 0;
    run.lastHand = null;
    run.lastAttemptAt = now;
    recordStat(run.keyStats, baseKey(actual), false, 0);
    flashKey(run, baseKey(actual));
    retrigger(run.stageEl, 'shake-soft', 300);
    showAlert(run, msg, 'soft');
    sfx('err');
    updateRainHUD(run, now);
  }

  function rainHandleChar(run, actual) {
    if (run.phase !== 'running') return;
    const now = performance.now();
    if (!run.locked) {
      if (!/^[a-z]$/.test(actual)) {
        rainMiss(run, actual, now, `直接敲小写字母，不用按 ${keyDisplay(actual)}`);
        return;
      }
      const cands = run.words.filter((w) => !w.dead && w.text[0] === actual);
      if (!cands.length) {
        rainMiss(run, actual, now, `没有以 ${actual.toUpperCase()} 开头的单词`);
        return;
      }
      cands.sort((a, b) => b.y - a.y);
      run.locked = cands[0];
      run.locked.typed = 0;
      run.lockIndex = 0;
    }
    const w = run.locked;
    const expected = w.text[w.typed];
    if (actual === expected) {
      gameTypeCorrect(run, expected, now);
      w.typed += 1;
      run.lockIndex = w.typed;
      if (w.typed >= w.text.length) {
        const pts = 10 + w.text.length * 2 + Math.min(30, run.combo);
        run.score += pts;
        run.destroyed += 1;
        pop(run, `+${pts}`, 'score-pop');
        removeRainWord(run, w);
        run.locked = null;
        run.lockIndex = 0;
        setGameHint(run, null);
        sfx('hit');
        if (run.combo > 0 && run.combo % 25 === 0) sfx('combo');
      } else {
        renderRainWord(run, w);
        setGameHint(run, w.text[w.typed]);
      }
      updateRainHUD(run, now);
    } else {
      const cls = gameTypeWrong(run, expected, actual, now);
      w.typed = 0;
      run.locked = null;
      run.lockIndex = 0;
      renderRainWord(run, w);
      setGameHint(run, null);
      retrigger(run.stageEl, cls.type === 'crossover' ? 'shake' : 'shake-soft', 360);
      showAlert(run, typingErrorText(expected, actual, cls), cls.type === 'crossover' ? 'bad' : 'soft');
      sfx('err');
      updateRainHUD(run, now);
    }
  }

  // ---------- 泡泡爆破 ----------
  // 泡泡泳道：按舞台实际宽度动态分 4 条或 3 条，保证任何屏幕上泡泡都不会横向或纵向重叠
  function bubbleLaneSpec(run) {
    const fw = (run.fieldEl && run.fieldEl.clientWidth) || 800;
    const compact = fw < 520;
    const wmax = compact ? 118 : 146;
    const gap = compact ? 8 : 18;
    const n = Math.floor(fw / (wmax + gap));
    const lanes = Math.min(4, Math.max(2, n));
    const step = fw / lanes;
    const xs = [];
    for (let i = 0; i < lanes; i++) xs.push(((i + 0.5) * step / fw) * 100);
    const fh = (run.fieldEl && run.fieldEl.clientHeight) || 340;
    const size = compact ? 88 : 104;
    return { xs, compact, clearanceY: ((size + gap) / fh) * 100 };
  }

  function bubbleWordPool(schemeId) {
    const S = window.KeyFlowSchemes;
    const pool = [];
    for (const item of [...PINYIN_DOUBLE, ...PINYIN_SINGLE]) {
      const enc = S ? S.encodeWord(item, schemeId) : null;
      const code = enc ? String(enc.code || '').toLowerCase() : '';
      if (!code) continue;
      pool.push({ hanzi: item.hanzi, pinyin: item.pinyin, code });
    }
    return pool;
  }

  function startBubbleRun(body) {
    const meta = modeMeta('bubble');
    lastGameRun = { mode: 'bubble' };
    const scheme = getScheme();
    const layout = schemeLayoutOf(scheme);
    const kbHtml = kbPanelHtml('bubble', layout);
    const duration = meta.duration || 45;
    body.innerHTML = `
      <div class="hud game-hud">
        <div class="hud-tile time" id="tile-time"><span class="ht-label">${icon('clock', 13)}剩余时间</span><span class="ht-val" id="hud-time">${duration.toFixed(1)}<small>s</small></span></div>
        <div class="hud-tile" id="tile-score"><span class="ht-label">${icon('star', 13)}得分</span><span class="ht-val" id="hud-score">0</span></div>
        <div class="hud-tile" id="tile-combo"><span class="ht-label">${icon('zap', 13)}连击</span><span class="ht-val" id="hud-combo">0</span></div>
        <div class="hud-tile" id="tile-acc"><span class="ht-label">${icon('target', 13)}准确率</span><span class="ht-val" id="hud-acc">100<small>%</small></span></div>
        <div class="hud-tile" id="tile-wpm"><span class="ht-label">${icon('gauge', 13)}速度</span><span class="ht-val" id="hud-wpm">0<small>WPM</small></span></div>
        <div class="hud-tile" id="tile-cross"><span class="ht-label">${icon('shield', 13)}越界</span><span class="ht-val" id="hud-cross">0</span></div>
      </div>
      <div class="alert" id="stage-alert" role="status" aria-live="polite"></div>
      <section class="stage bubble-stage" id="stage" aria-label="泡泡区域">
        <div class="stage-progress"><i id="stage-bar"></i></div>
        <div class="pops" id="pops" aria-hidden="true"></div>
        <div class="bubble-field" id="bubble-field"></div>
        <div class="game-hint" id="game-hint"></div>
      </section>
      ${kbHtml}
    `;
    const run = newGameRun('bubble', meta);
    run.durationSec = duration;
    run.durationMs = duration * 1000;
    run.scheme = scheme;
    run.bubbles = [];
    run.locked = null;
    run.lockIndex = 0;
    run.popped = 0;
    run.spawnEvery = 1250;
    run.nextSpawnAt = run.startedAt + 300;
    run.pool = bubbleWordPool(scheme);
    run.fieldEl = document.getElementById('bubble-field');
    bindGameRun(run, {
      time: 'hud-time', tileTime: 'tile-time', score: 'hud-score', combo: 'hud-combo', acc: 'hud-acc', wpm: 'hud-wpm', cross: 'hud-cross', tileAcc: 'tile-acc'
    });
    updateBubbleHUD(run, run.startedAt);
  }

  function renderBubble(run, b) {
    if (!b || !b.el) return;
    const locked = run.locked === b;
    const code = b.item.code;
    let chars = '';
    for (let i = 0; i < code.length; i++) {
      const cls = i < b.typed ? ' ok' : (locked && i === b.typed ? ' active' : '');
      chars += `<span class="bb-ch${cls}">${esc(code[i])}</span>`;
    }
    b.el.innerHTML = `<span class="bb-hanzi">${esc(b.item.hanzi)}</span><span class="bb-code">${chars}</span>`;
    b.el.classList.toggle('locked', locked);
    b.el.classList.toggle('long', code.length >= 7);
  }

  function removeBubble(run, b) {
    if (!b || b.dead) return;
    b.dead = true;
    const i = run.bubbles.indexOf(b);
    if (i >= 0) run.bubbles.splice(i, 1);
    if (b.el && b.el.parentNode) {
      b.el.classList.add('burst');
      setTimeout(() => { if (b.el && b.el.parentNode) b.el.remove(); }, 260);
    }
  }

  function spawnBubble(run, now) {
    const elapsedSec = Math.max(0, (now - run.startedAt) / 1000);
    const pool = run.pool;
    if (!pool.length) return;
    let item = pool[Math.floor(Math.random() * pool.length)];
    for (let i = 0; i < 4; i++) {
      if (!run.bubbles.some((b) => b.item.hanzi === item.hanzi)) break;
      item = pool[Math.floor(Math.random() * pool.length)];
    }
    // 泳道按“泡泡直径 + 间隙”的像素高度判断占用：全部泳道都还占着就稍后再生成，绝不叠在一起
    const spec = bubbleLaneSpec(run);
    const free = [];
    for (let i = 0; i < spec.xs.length; i++) {
      if (!run.bubbles.some((b) => b.lane === i && b.y < spec.clearanceY)) free.push(i);
    }
    if (!free.length) {
      run.nextSpawnAt = now + 240;
      return;
    }
    const lane = free[Math.floor(Math.random() * free.length)];
    const laneX = spec.xs[lane];
    const speed = 8.6 + Math.min(5.4, elapsedSec * 0.11);
    const el = document.createElement('div');
    el.className = 'bubble' + (spec.compact ? ' compact' : '');
    el.style.left = laneX.toFixed(2) + '%';
    el.style.bottom = '-16%';
    const bubble = { item, lane, x: laneX, y: -16, speed, el, dead: false, typed: 0 };
    run.fieldEl.appendChild(el);
    renderBubble(run, bubble);
    run.bubbles.push(bubble);
    run.spawnEvery = Math.max(760, 1250 - elapsedSec * 10);
    run.nextSpawnAt = now + run.spawnEvery;
  }

  function updateBubbleHUD(run, now) {
    const t = typeof now === 'number' ? now : performance.now();
    const { acc, wpm } = gameBaseStats(run, t);
    const leftMs = run.phase === 'running' ? Math.max(0, run.durationMs - (t - run.startedAt)) : 0;
    if (run.hud.time) run.hud.time.innerHTML = `${(leftMs / 1000).toFixed(1)}<small>s</small>`;
    if (run.hud.tileTime) run.hud.tileTime.classList.toggle('low', run.phase === 'running' && leftMs <= 5000);
    if (run.barEl) run.barEl.style.width = `${Math.max(0, Math.min(100, (leftMs / run.durationMs) * 100))}%`;
    if (run.hud.score) run.hud.score.textContent = String(run.score);
    if (run.hud.combo) run.hud.combo.textContent = String(run.combo);
    if (run.hud.acc) run.hud.acc.innerHTML = `${acc.toFixed(0)}<small>%</small>`;
    if (run.hud.wpm) run.hud.wpm.innerHTML = `${Math.round(wpm)}<small>WPM</small>`;
    if (run.hud.cross) run.hud.cross.textContent = String(run.crossovers);
    if (run.hud.tileAcc) run.hud.tileAcc.classList.toggle('bad', run.correct + run.errors >= 10 && acc < 85);
  }

  function tickBubble(run, now) {
    if (run.phase !== 'running') return;
    const elapsed = now - run.startedAt;
    if (elapsed >= run.durationMs) {
      run.elapsedMs = run.durationMs;
      updateBubbleHUD(run, run.startedAt + run.durationMs);
      run.result = 'over';
      finishRun('time');
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - run.lastTickAt) / 1000));
    run.lastTickAt = now;
    if (now >= run.nextSpawnAt) spawnBubble(run, now);
    for (const b of run.bubbles) {
      b.y += b.speed * dt;
      if (b.el) b.el.style.bottom = b.y.toFixed(2) + '%';
    }
    for (let i = run.bubbles.length - 1; i >= 0; i--) {
      const b = run.bubbles[i];
      if (!b || b.dead) continue;
      if (b.y >= 104) {
        removeBubble(run, b);
        if (run.locked === b) {
          run.locked = null;
          run.lockIndex = 0;
          setGameHint(run, null);
        }
        run.combo = 0;
      }
    }
    updateBubbleHUD(run, now);
    run.raf = requestAnimationFrame(tick);
  }

  function bubbleHandleChar(run, actual) {
    if (run.phase !== 'running') return;
    const now = performance.now();
    if (!run.locked) {
      if (!/^[a-z0-9]$/.test(actual)) {
        rainMiss(run, actual, now, `直接敲编码里的字母或数字，不用按 ${keyDisplay(actual)}`);
        return;
      }
      const cands = run.bubbles.filter((b) => !b.dead && b.item.code[0] === actual);
      if (!cands.length) {
        rainMiss(run, actual, now, `没有以 ${keyDisplay(actual)} 开头的编码`);
        return;
      }
      cands.sort((a, b) => b.y - a.y);
      run.locked = cands[0];
      run.locked.typed = 0;
      run.lockIndex = 0;
    }
    const b = run.locked;
    const code = b.item.code;
    const expected = code[b.typed];
    if (actual === expected) {
      gameTypeCorrect(run, expected, now);
      b.typed += 1;
      run.lockIndex = b.typed;
      if (b.typed >= code.length) {
        const pts = Math.round(12 + code.length * 1.6 + Math.min(24, run.combo));
        run.score += pts;
        run.popped += 1;
        pop(run, `+${pts}`, 'score-pop');
        removeBubble(run, b);
        run.locked = null;
        run.lockIndex = 0;
        setGameHint(run, null);
        sfx('hit');
        if (run.combo > 0 && run.combo % 25 === 0) sfx('combo');
      } else {
        renderBubble(run, b);
        setGameHint(run, code[b.typed]);
      }
      updateBubbleHUD(run, now);
    } else {
      const cls = gameTypeWrong(run, expected, actual, now);
      b.typed = 0;
      run.locked = null;
      run.lockIndex = 0;
      renderBubble(run, b);
      setGameHint(run, null);
      retrigger(run.stageEl, cls.type === 'crossover' ? 'shake' : 'shake-soft', 360);
      showAlert(run, typingErrorText(expected, actual, cls), cls.type === 'crossover' ? 'bad' : 'soft');
      sfx('err');
      updateBubbleHUD(run, now);
    }
  }

  // ---------- 打字闯关 ----------
  function finishQuest(run) {
    if (!run || run.phase !== 'running' || !run.questLevel) return;
    const now = performance.now();
    const timeUsed = Math.min(run.durationMs, Math.max(1, now - run.startedAt));
    const attempts = run.correct + run.errors;
    const acc = attempts > 0 ? (run.correct / attempts) * 100 : 100;
    const timeRatio = timeUsed / run.durationMs;
    let stars = 1;
    if (acc >= 97 && timeRatio <= 0.7) stars = 3;
    else if (acc >= 90 && timeRatio <= 0.92) stars = 2;
    run.result = 'win';
    run.stars = stars;
    finishRun('complete');
  }

  function finishRun(reason) {
    const run = activeRun;
    if (!run || run.phase !== 'running') return;
    run.phase = 'finished';
    cancelAnimationFrame(run.raf);
    showFinishBtn(false);
    clearKbHints(run);
    const now = performance.now();
    const isGame = !!run.game || !!run.questLevel;
    const rawElapsed = Math.max(1000, now - run.startedAt);
    const capMs = Number.isFinite(run.durationMs) ? run.durationMs : rawElapsed;
    const elapsedMs = Math.max(1000, Math.min(capMs, rawElapsed));
    run.elapsedMs = elapsedMs;
    if (isGame && !run.result) run.result = (run.mode === 'rain' || run.mode === 'bubble') ? 'over' : 'lose';
    if (run.correct === 0 && (!isGame || reason === 'manual')) {
      activeRun = null;
      toast('这一局还没有击键，再来一次吧', 'warn', 'info');
      renderReady();
      return;
    }
    const meta = run.meta;
    const xpBoost = meta.xpBoost || 0;
    const summary = summarizeRun({
      elapsedMs,
      correct: run.correct,
      errors: run.errors,
      maxCombo: run.maxCombo,
      altMax: run.altMax,
      crossovers: run.crossovers,
      xpBoost
    });
    run.wpm = summary.wpm;
    run.accuracy = summary.accuracy;
    run.xp = summary.xp;

    const prevLevel = levelInfo(state.xp).level;
    const prevRec = state.modes[run.mode];
    const prevBest = prevRec && prevRec.runs > 0 ? prevRec.bestWpm : 0;
    const isPB = run.wpm > prevBest;

    state.xp += run.xp;
    const info = levelInfo(state.xp);
    const leveledUp = info.level > prevLevel;

    state.total.runs += 1;
    state.total.correct += run.correct;
    state.total.errors += run.errors;
    state.total.crossovers += run.crossovers;
    state.total.timeMs += elapsedMs;
    state.total.maxCombo = Math.max(state.total.maxCombo || 0, run.maxCombo);

    mergeKeyStats(state.perKey, run.keyStats);

    const today = dateKey();
    state.daily[today] = (state.daily[today] || 0) + run.correct;

    const rec = state.modes[run.mode] || (state.modes[run.mode] = { runs: 0, bestWpm: 0, bestAcc: 0, bestCombo: 0, correct: 0, timeMs: 0 });
    rec.runs += 1;
    rec.bestWpm = Math.max(rec.bestWpm, run.wpm);
    rec.bestAcc = Math.max(rec.bestAcc, run.accuracy);
    rec.bestCombo = Math.max(rec.bestCombo, run.maxCombo);
    rec.correct += run.correct;
    rec.timeMs += elapsedMs;

    if (run.mode === 'adventure' && run.worldId) {
      const adv = state.adventure;
      if (run.result === 'win') {
        const cur = adv.progress[run.worldId] || 0;
        if (run.stageId === cur + 1) adv.progress[run.worldId] = run.stageId;
        const key = run.worldId + '-' + run.stageId;
        adv.stars[key] = Math.max(adv.stars[key] || 0, run.stars || 0);
      }
    } else if (run.mode === 'rain') {
      state.arcade.rain.runs = (state.arcade.rain.runs || 0) + 1;
      state.arcade.rain.best = Math.max(state.arcade.rain.best || 0, run.score || 0);
    } else if (run.mode === 'bubble') {
      state.arcade.bubble.runs = (state.arcade.bubble.runs || 0) + 1;
      state.arcade.bubble.best = Math.max(state.arcade.bubble.best || 0, run.score || 0);
    } else if (run.mode === 'quest' && run.questLevel) {
      const q = state.arcade.quest;
      if (run.result === 'win') {
        q.cleared = Math.max(q.cleared || 0, run.questLevel.id);
        q.stars[run.questLevel.id] = Math.max(q.stars[run.questLevel.id] || 0, run.stars || 0);
      }
    }

    state.history.unshift({
      ts: Date.now(),
      mode: run.mode,
      wpm: run.wpm,
      accuracy: run.accuracy,
      xp: run.xp,
      correct: run.correct,
      errors: run.errors,
      crossovers: run.crossovers,
      maxCombo: run.maxCombo,
      altMax: run.altMax,
      elapsedMs: Math.round(elapsedMs),
      hands: { L: run.hands.L, R: run.hands.R },
      score: run.score || 0,
      result: run.result || null,
      stars: run.stars || 0
    });
    if (state.history.length > 80) state.history.length = 80;

    const streak = calcStreak(state.daily, today, DAILY_GOAL);
    const newAch = [];
    for (const a of ACHIEVEMENTS) {
      if (!state.achievements[a.id] && a.check({ total: state.total, run, streak, adventure: state.adventure, arcade: state.arcade })) {
        state.achievements[a.id] = Date.now();
        newAch.push(a);
      }
    }

    saveState();
    activeRun = null;
    updateTopbar();
    sfx(leveledUp || newAch.length ? 'ach' : 'done');
    openResultModal(run, { info, leveledUp, newAch, isPB, prevBest, streak, todayCount: state.daily[today] });
  }

  // -------------------------------------------------------------------------
  // 结果弹窗
  // -------------------------------------------------------------------------
  function openResultModal(run, data) {
    const meta = run.meta;
    const { info, leveledUp, newAch, isPB, prevBest, streak, todayCount } = data;
    const totalHands = run.hands.L + run.hands.R;
    const pctL = totalHands > 0 ? Math.round((run.hands.L / totalHands) * 100) : 50;
    const pctR = 100 - pctL;
    const weak = weakKeysFromStats(run.keyStats, 3);

    const isGame = !!run.game || !!run.questLevel;
    let headline;
    if (run.mode === 'adventure') headline = run.result === 'win' ? '战斗胜利！' : '挑战失败，再战一次';
    else if (run.mode === 'rain') headline = run.result === 'lose' ? '爱心用完了' : '接词结束！';
    else if (run.mode === 'bubble') headline = '泡泡时间到！';
    else if (run.mode === 'quest') headline = run.result === 'win' ? '闯关成功！' : '时间到，再试一次';
    else if (run.mode === 'daily' && run.accuracy >= 95) headline = '今日挑战完成！';
    else if (run.accuracy >= 98 && run.wpm >= 50) headline = '指尖生风！';
    else if (run.accuracy >= 95) headline = '稳得像开了挂';
    else if (run.accuracy >= 88) headline = '节奏不错，继续保持';
    else headline = '别急，先稳住准确率';

    let rxNote;
    if (todayCount >= DAILY_GOAL) rxNote = `今日目标已达成 · 连续打卡 ${streak} 天`;
    else rxNote = `今日已累计 ${todayCount} / ${DAILY_GOAL} 键，还差 ${DAILY_GOAL - todayCount} 键达成目标`;

    const metric = (label, val) => `<div class="rm"><span>${label}</span><b>${val}</b></div>`;
    const weakChips = weak.map((w) => `<span class="key-chip">${w.key.toUpperCase()}<i>${w.errors > 0 ? '错 ' + w.errors : Math.round(w.avgMs) + 'ms'}</i></span>`).join('');

    let scoreBig;
    let metricsHtml;
    if (isGame) {
      const stars = run.stars || 0;
      const bigVal = run.mode === 'quest' ? `${stars}<small>/3</small>` : String(run.score || 0);
      const unit = run.mode === 'quest' ? '星级评价' : run.mode === 'adventure' ? '造成伤害' : '得分';
      scoreBig = `<div class="res-wpm res-score">
          <span class="big">${bigVal}</span>
          <span class="unit">${unit}</span>
          ${run.mode === 'adventure' || run.mode === 'quest' ? `<span class="pb-badge stars">${[1, 2, 3].map((n) => `<i class="${n <= stars ? 'on' : ''}">★</i>`).join('')}</span>` : ''}
        </div>`;
      if (run.mode === 'adventure') {
        metricsHtml = metric('准确率', run.accuracy.toFixed(1) + '%')
          + metric('速度', Math.round(run.wpm) + ' WPM')
          + metric('最高连击', run.maxCombo)
          + metric('剩余生命', run.playerHp + ' / ' + PLAYER_MAX_HP)
          + metric('用时', (run.elapsedMs / 1000).toFixed(1) + ' 秒')
          + metric('越界', run.crossovers + ' 次');
      } else if (run.mode === 'rain') {
        metricsHtml = metric('准确率', run.accuracy.toFixed(1) + '%')
          + metric('速度', Math.round(run.wpm) + ' WPM')
          + metric('最高连击', run.maxCombo)
          + metric('击破单词', (run.destroyed || 0) + ' 个')
          + metric('用时', (run.elapsedMs / 1000).toFixed(1) + ' 秒')
          + metric('越界', run.crossovers + ' 次');
      } else if (run.mode === 'bubble') {
        metricsHtml = metric('准确率', run.accuracy.toFixed(1) + '%')
          + metric('速度', Math.round(run.wpm) + ' WPM')
          + metric('最高连击', run.maxCombo)
          + metric('戳破泡泡', (run.popped || 0) + ' 个')
          + metric('用时', (run.elapsedMs / 1000).toFixed(1) + ' 秒')
          + metric('越界', run.crossovers + ' 次');
      } else {
        metricsHtml = metric('准确率', run.accuracy.toFixed(1) + '%')
          + metric('速度', Math.round(run.wpm) + ' WPM')
          + metric('最高连击', run.maxCombo)
          + metric('击键', run.correct + ' 键')
          + metric('用时', (run.elapsedMs / 1000).toFixed(1) + ' 秒')
          + metric('越界', run.crossovers + ' 次');
      }
    } else {
      scoreBig = `<div class="res-wpm">
          <span class="big">${run.wpm.toFixed(1)}</span>
          <span class="unit">WPM · 每分钟词数</span>
          ${isPB ? `<span class="pb-badge">${icon('crown', 12)}${prevBest > 0 ? '新纪录' : '首个成绩'}</span>` : ''}
        </div>`;
      metricsHtml = metric('准确率', run.accuracy.toFixed(1) + '%')
        + metric('最高连击', run.maxCombo)
        + metric('最高交替', run.altMax)
        + metric('越界', run.crossovers + ' 次')
        + metric('击键', run.correct + ' 键')
        + metric('用时', (run.elapsedMs / 1000).toFixed(1) + ' 秒');
    }

    let actionsHtml;
    if (run.mode === 'adventure') {
      const world = WORLDS[run.worldId];
      let nextBtn = '';
      if (run.result === 'win' && world) {
        if (run.stageId < world.stages.length) {
          nextBtn = `<button type="button" class="btn primary" data-action="adv-next" data-world="${run.worldId}" data-stage="${run.stageId + 1}">${icon('sword', 16)}下一关：${esc(world.stages[run.stageId].name)}</button>`;
        } else {
          const wi = WORLD_ORDER.indexOf(run.worldId);
          const nextWorld = WORLD_ORDER[wi + 1];
          if (nextWorld) nextBtn = `<button type="button" class="btn primary" data-action="adv-world-next" data-world="${nextWorld}">${icon('map', 16)}前往 ${WORLDS[nextWorld].name}</button>`;
        }
      }
      actionsHtml = `${nextBtn}
        <button type="button" class="btn ${nextBtn ? 'ghost' : 'primary'}" data-action="again">${icon('rotate', 16)}再来一局</button>
        <button type="button" class="btn ghost" data-action="game-back">${icon('map', 16)}返回关卡</button>`;
    } else if (run.mode === 'quest') {
      const nextLv = QUEST_LEVELS.find((l) => l.id === run.questLevel.id + 1);
      const nextBtn = run.result === 'win' && nextLv
        ? `<button type="button" class="btn primary" data-action="quest-next" data-level="${nextLv.id}">${icon('flag', 16)}下一关：${esc(nextLv.name)}</button>`
        : '';
      actionsHtml = `${nextBtn}
        <button type="button" class="btn ${nextBtn ? 'ghost' : 'primary'}" data-action="again">${icon('rotate', 16)}再试一次</button>
        <button type="button" class="btn ghost" data-action="game-back">${icon('flag', 16)}返回关卡</button>`;
    } else {
      actionsHtml = `<button type="button" class="btn primary" data-action="again">${icon('rotate', 16)}再来一局</button>
        <a class="btn ghost" href="#/">${icon('home', 16)}换个模式</a>
        <a class="btn ghost" href="#/stats">${icon('chart', 16)}查看数据</a>`;
    }

    const html = `<div class="modal result" data-accent="${meta.accent}" role="dialog" aria-modal="true" aria-labelledby="res-title" tabindex="-1">
      <button type="button" class="icon-btn modal-x" data-action="modal-close" aria-label="关闭" title="关闭">${icon('x', 18)}</button>
      <div class="res-head">
        <span class="res-badge">${icon(meta.icon, 14)}${meta.en} · ${meta.name}</span>
        <h2 id="res-title">${headline}</h2>
        ${leveledUp ? `<div class="lvup">${icon('spark', 18)}<span>升级！Lv.${info.level} · ${info.title}</span><em>LEVEL UP</em></div>` : ''}
      </div>
      <div class="res-hero">
        ${scoreBig}
        <div class="res-metrics">${metricsHtml}</div>
      </div>
      <div class="res-balance">
        <div class="rb-head"><span>左手 ${run.hands.L} 次 · ${pctL}%</span><span>${pctR}% · 右手 ${run.hands.R} 次</span></div>
        <div class="rb-track"><i class="rb-l" style="width:${pctL}%"></i><i class="rb-r" style="width:${pctR}%"></i></div>
      </div>
      <div class="res-xp">
        <div class="rx-head"><span>经验 +${run.xp} XP${meta.xpBoost ? `<small>（今日挑战 ×${meta.xpBoost}）</small>` : ''}</span><span>Lv.${info.level} · ${info.into} / ${info.need}</span></div>
        <div class="rx-bar"><i style="width:${(info.progress * 100).toFixed(1)}%"></i></div>
        <div class="rx-note">${rxNote}</div>
      </div>
      ${weak.length ? `<div class="res-weak"><span class="rw-label">本局需要留意：</span>${weakChips}</div>` : ''}
      ${newAch.length ? `<div class="res-ach">${newAch.map((a) => `<div class="ra-item">${icon(a.icon, 20)}<div><b>成就解锁 · ${a.name}</b><span>${a.desc}</span></div></div>`).join('')}</div>` : ''}
      <div class="res-actions">${actionsHtml}</div>
    </div>`;

    openModal(html, {
      closable: true,
      onClose: () => {
        if (currentView === 'train' && currentMode) renderTrain(currentMode);
      }
    });
  }

  // -------------------------------------------------------------------------
  // 数据面板
  // -------------------------------------------------------------------------
  function formatTotalTime(ms) {
    const sec = Math.round((ms || 0) / 1000);
    if (sec < 60) return `${sec}<small>秒</small>`;
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    if (mins < 60) return `${mins}<small>分</small> ${rem}<small>秒</small>`;
    return `${Math.floor(mins / 60)}<small>时</small> ${mins % 60}<small>分</small>`;
  }

  function smoothPath(pts) {
    if (pts.length === 2) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} L${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`;
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }

  function renderTrendChart(runs) {
    if (runs.length < 2) {
      return `<div class="empty small">${icon('chart', 26)}<span>再完成一局训练，就能看到速度趋势曲线。</span></div>`;
    }
    const W = 640;
    const H = 230;
    const padL = 42;
    const padR = 18;
    const padT = 20;
    const padB = 30;
    const vals = runs.map((r) => r.wpm);
    const maxV = Math.max(40, Math.ceil((Math.max(...vals) * 1.15) / 10) * 10);
    const x = (i) => padL + (i / (runs.length - 1)) * (W - padL - padR);
    const y = (v) => padT + (1 - v / maxV) * (H - padT - padB);
    const ticks = 4;
    let grid = '';
    for (let i = 0; i <= ticks; i++) {
      const v = (maxV * i) / ticks;
      const yy = y(v);
      grid += `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${W - padR}" y2="${yy.toFixed(1)}" stroke="rgba(34,61,46,0.10)" stroke-width="1"${i === 0 ? '' : ' stroke-dasharray="3 4"'}/>`;
      grid += `<text class="ct" x="${padL - 8}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end">${Math.round(v)}</text>`;
    }
    let labels = '';
    runs.forEach((r, i) => {
      if (runs.length <= 6 || i === 0 || i === runs.length - 1 || i % 2 === 0) {
        const d = new Date(r.ts);
        labels += `<text class="ct" x="${x(i).toFixed(1)}" y="${H - 9}" text-anchor="middle">${d.getMonth() + 1}/${d.getDate()}</text>`;
      }
    });
    const pts = runs.map((r, i) => [x(i), y(r.wpm)]);
    const line = smoothPath(pts);
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - padB} L${pts[0][0].toFixed(1)},${H - padB} Z`;
    const last = pts[pts.length - 1];
    const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 4.2 : 3}" fill="#fffdf7" stroke="var(--accent)" stroke-width="2"/>`).join('');
    const lastLabel = `<text class="cb" x="${last[0].toFixed(1)}" y="${Math.max(12, last[1] - 11).toFixed(1)}" text-anchor="middle">${runs[runs.length - 1].wpm.toFixed(0)}</text>`;
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="最近 ${runs.length} 局速度趋势，最新 ${runs[runs.length - 1].wpm} WPM" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="kfArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--accent);stop-opacity:0.30"/>
          <stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/>
        </linearGradient>
      </defs>
      ${grid}${labels}
      <path d="${area}" fill="url(#kfArea)"/>
      <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}${lastLabel}
    </svg></div>`;
  }

  function renderHeatmapKb() {
    const rows = [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm']
    ];
    const leftPad = [0, 0.5, 1.25];
    const rightPad = [0, 0.5, 1.75];
    const rowsHtml = rows.map((row, ri) => {
      const keys = row.map((k) => {
        const stat = state.perKey[k];
        const m = keyMastery(stat);
        if (m === null) {
          return `<span class="key heat-key" style="--fc:#7a8d82;background:rgba(34,61,46,0.04);border-color:rgba(34,61,46,0.1)" title="${k.toUpperCase()} · 暂无数据"><span class="kc">${k.toUpperCase()}</span><span class="hp">—</span></span>`;
        }
        const hue = 4 + (m / 100) * 136;
        const alpha = (0.18 + (m / 100) * 0.34).toFixed(2);
        const acc = Math.round((1 - stat.errors / stat.attempts) * 100);
        const avg = stat.ms > 0 ? Math.round(stat.ms / Math.max(1, stat.attempts - stat.errors)) : 0;
        return `<span class="key heat-key" style="--fc:hsl(${hue.toFixed(0)} 58% 30%);background:hsla(${hue.toFixed(0)}, 72%, 56%, ${alpha});border-color:hsla(${hue.toFixed(0)}, 58%, 40%, 0.45)" title="${k.toUpperCase()} · 掌握度 ${Math.round(m)}% · 准确率 ${acc}% · 平均 ${avg}ms · ${stat.attempts} 次"><span class="kc">${k.toUpperCase()}</span><span class="hp">${Math.round(m)}</span></span>`;
      }).join('');
      const lg = leftPad[ri] ? `<span class="key ghost" style="flex:${leftPad[ri]} 1 0"></span>` : '';
      const rg = rightPad[ri] ? `<span class="key ghost" style="flex:${rightPad[ri]} 1 0"></span>` : '';
      return `<div class="kb-row">${lg}${keys}${rg}</div>`;
    }).join('');
    return `<div class="kb kb-heat" aria-label="键位掌握度热力图">${rowsHtml}</div>`;
  }

  function fingerPerformance() {
    const acc = {};
    FINGER_IDS.forEach((id) => { acc[id] = { attempts: 0, errors: 0, ms: 0 }; });
    for (const [k, s] of Object.entries(state.perKey)) {
      const info = KEY_INFO[k];
      if (!info) continue;
      const id = info.finger.id;
      if (!acc[id]) continue;
      acc[id].attempts += s.attempts || 0;
      acc[id].errors += s.errors || 0;
      acc[id].ms += s.ms || 0;
    }
    return FINGER_IDS.map((id) => {
      const s = acc[id];
      const mastery = s.attempts >= 2 ? keyMastery(s) : null;
      return { id, finger: FINGERS[id], attempts: s.attempts, errors: s.errors, mastery };
    });
  }

  function renderFingerPerf() {
    const rows = fingerPerformance();
    if (!rows.some((r) => r.attempts > 0)) {
      return `<div class="empty small">${icon('gauge', 24)}<span>完成几局训练后，这里会显示每根手指的准确率与速度。</span></div>`;
    }
    return `<div class="fp-list">${rows.map((r) => {
      const acc = r.attempts > 0 ? Math.round((1 - r.errors / r.attempts) * 100) : 0;
      const col = fingerColor(r.id);
      return `<div class="fp-row"><i class="fp-dot" style="background:${col};color:${col}"></i><span class="fp-name">${r.finger.name}</span><span class="fp-meta">${r.attempts > 0 ? `${r.attempts} 键 · ${acc}%` : '暂无数据'}</span><span class="fp-bar"><i style="width:${r.mastery === null ? 0 : r.mastery.toFixed(0)}%;background:${col}"></i></span><span class="fp-val">${r.mastery === null ? '—' : Math.round(r.mastery) + '%'}</span></div>`;
    }).join('')}</div>`;
  }

  function renderDailyBars() {
    const days = lastNDates(14);
    const today = dateKey();
    const maxVal = Math.max(DAILY_GOAL, ...days.map((d) => state.daily[d.key] || 0));
    return `<div class="days">${days.map(({ date, key }) => {
      const v = state.daily[key] || 0;
      const pct = v > 0 ? Math.max(6, Math.min(100, Math.round((v / maxVal) * 100))) : 0;
      const cls = v >= DAILY_GOAL ? 'done' : v > 0 ? 'part' : '';
      return `<div class="day-col${key === today ? ' today' : ''}" title="${key} · ${v} 键"><div class="day-track"><i class="${cls}" style="height:${pct}%"></i></div><span class="day-num">${date.getDate()}</span></div>`;
    }).join('')}</div>`;
  }

  function renderRecent(list) {
    if (!list.length) {
      return `<div class="empty small">${icon('clock', 24)}<span>暂无训练记录，去完成第一局吧。</span></div>`;
    }
    return `<div class="rec-list">${list.map((r) => {
      const meta = modeMeta(r.mode);
      const d = new Date(r.ts);
      const when = `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      return `<div class="rec-row">
        <span class="rec-ic" data-accent="${meta.accent}">${icon(meta.icon, 16)}</span>
        <div class="rec-main"><b>${meta.name}</b><span>${when} · ${r.score ? '得分 ' + r.score + ' · ' : ''}准确率 ${r.accuracy.toFixed(0)}% · 连击 ${r.maxCombo}</span></div>
        <div class="rec-num"><b>${r.wpm.toFixed(1)}</b><span>WPM</span></div>
        <span class="rec-xp">+${r.xp} XP</span>
      </div>`;
    }).join('')}</div>`;
  }

  function renderStats() {
    currentView = 'stats';
    const view = document.getElementById('view');
    const total = state.total;
    const info = levelInfo(state.xp);
    const today = dateKey();
    const todayCount = state.daily[today] || 0;
    const streak = calcStreak(state.daily, today, DAILY_GOAL);
    const best = bestOverall();
    const attempts = total.correct + total.errors;
    const avgAcc = attempts > 0 ? (total.correct / attempts) * 100 : 0;
    const weak = weakKeysFromStats(state.perKey, 5);
    const hist = state.history;
    const maxAlt = hist.reduce((m, r) => Math.max(m, r.altMax || 0), 0);
    const hasRuns = total.runs > 0;
    const trendRuns = hist.slice(0, 12).reverse();

    const emptyBanner = hasRuns ? '' : `<div class="empty-banner">
      ${icon('chart', 22)}
      <div><b>还没有训练记录</b><span>完成第一局训练后，这里会生成你的速度趋势、键位热力图与弱点分析。</span></div>
      <a class="btn primary sm" href="#/train/flow">开始第一局 ${icon('arrow-right', 15)}</a>
    </div>`;

    const overview = `<div class="ov-grid">
      <div class="ov-card"><span class="ov-label">最佳速度</span><span class="ov-val">${best.wpm ? best.wpm.toFixed(1) : '0'}<small>WPM</small></span><span class="ov-sub">${best.mode ? '来自 ' + modeMeta(best.mode).name : '尚无记录'}</span></div>
      <div class="ov-card"><span class="ov-label">平均准确率</span><span class="ov-val">${avgAcc.toFixed(1)}<small>%</small></span><span class="ov-sub">共 ${total.runs} 局训练</span></div>
      <div class="ov-card"><span class="ov-label">累计正确击键</span><span class="ov-val">${total.correct}<small>键</small></span><span class="ov-sub">错误 ${total.errors} 次 · 越界 ${total.crossovers} 次</span></div>
      <div class="ov-card"><span class="ov-label">最高连击</span><span class="ov-val">${total.maxCombo || 0}<small>连击</small></span><span class="ov-sub">最高交替 ${maxAlt} 次</span></div>
      <div class="ov-card"><span class="ov-label">累计训练时长</span><span class="ov-val">${formatTotalTime(total.timeMs)}</span><span class="ov-sub">今日已打 ${todayCount} 键</span></div>
      <div class="ov-card"><span class="ov-label">等级</span><span class="ov-val">Lv.${info.level}<small>${info.title}</small></span><div class="ov-bar"><i style="width:${(info.progress * 100).toFixed(1)}%"></i></div><span class="ov-sub">${info.into} / ${info.need} XP</span></div>
    </div>`;

    const weakHtml = weak.length
      ? `<div class="weak-list">${weak.map((w) => {
          const errPct = w.attempts > 0 ? (w.errors / w.attempts) * 100 : 0;
          const barPct = Math.max(6, Math.min(100, errPct));
          return `<div class="weak-row">
            <span class="wk-key">${w.key.toUpperCase()}</span>
            <div class="wk-main">
              <div class="wk-top"><b>错误率 ${errPct.toFixed(0)}% · 按键 ${w.attempts} 次</b><span>平均反应 ${Math.round(w.avgMs)} ms</span></div>
              <div class="wk-bar"><i style="width:${barPct}%"></i></div>
            </div>
          </div>`;
        }).join('')}</div>`
      : `<div class="empty small">${icon('target', 24)}<span>还没有足够的按键数据，多打几局后会自动分析弱点。</span></div>`;

    view.innerHTML = `<div class="stats-page" data-accent="cyan">
      <div class="page-head">
        <div><h1>数据面板</h1><p>每一次落键都被记录，看见你的节奏与短板。</p></div>
        ${hasRuns ? `<button type="button" class="btn danger sm" data-action="open-reset">${icon('trash', 15)}清空数据</button>` : ''}
      </div>
      ${emptyBanner}
      ${overview}
      <div class="two-col">
        <section class="panel">
          <div class="panel-head"><div><h2>${icon('chart', 18)}速度趋势</h2><div class="sub">最近 ${trendRuns.length} 局 WPM 变化</div></div><span class="panel-tag">WPM</span></div>
          ${renderTrendChart(trendRuns)}
        </section>
        <section class="panel">
          <div class="panel-head"><div><h2>${icon('keyboard', 18)}键位热力图</h2><div class="sub">颜色越绿越稳，越红越需要加练</div></div></div>
          <div class="heat-wrap">${renderHeatmapKb()}</div>
          <div class="heat-legend"><span>需要加练</span><span class="hl-bar"></span><span>稳定掌握</span></div>
        </section>
      </div>
      <div class="two-col">
        <section class="panel">
          <div class="panel-head"><div><h2>${icon('target', 18)}弱点键排行</h2><div class="sub">按错误率与反应延迟综合排序</div></div>${weak.length ? `<a class="btn ghost sm" href="#/train/adaptive">弱点特训 ${icon('arrow-right', 14)}</a>` : ''}</div>
          ${weakHtml}
        </section>
        <section class="panel">
          <div class="panel-head"><div><h2>${icon('gauge', 18)}手指表现</h2><div class="sub">每根手指的掌握度（准确率 + 反应速度）</div></div></div>
          ${renderFingerPerf()}
        </section>
      </div>
      <section class="panel">
        <div class="panel-head"><div><h2>${icon('calendar', 18)}每日活跃</h2><div class="sub">最近 14 天正确击键量 · 每日目标 ${DAILY_GOAL} 键</div></div><span class="panel-tag">连续 ${streak} 天</span></div>
        ${renderDailyBars()}
      </section>
      <section class="panel">
        <div class="panel-head"><div><h2>${icon('clock', 18)}最近训练</h2><div class="sub">最近 ${Math.min(hist.length, 8)} 局记录</div></div></div>
        ${renderRecent(hist.slice(0, 8))}
      </section>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // 成就墙
  // -------------------------------------------------------------------------
  function renderAchievements() {
    currentView = 'achievements';
    const view = document.getElementById('view');
    const unlocked = ACHIEVEMENTS.filter((a) => state.achievements[a.id]).length;
    const totalA = ACHIEVEMENTS.length;
    view.innerHTML = `<div class="ach-page">
      <div class="page-head">
        <div><h1>成就墙</h1><p>把每一次进步，钉在墙上。</p></div>
        <div class="ach-count"><b>${unlocked}</b> / ${totalA} 已解锁</div>
      </div>
      <div class="ach-progress"><i style="width:${(unlocked / totalA * 100).toFixed(1)}%"></i></div>
      <div class="ach-grid">${ACHIEVEMENTS.map((a) => {
        const ts = state.achievements[a.id];
        const on = !!ts;
        return `<div class="ach-card ${on ? 'on' : 'locked'}">
          <span class="ach-icon">${icon(a.icon, 22)}</span>
          <div class="ach-info">
            <h3>${a.name}</h3>
            <p>${a.desc}</p>
            <span class="ach-meta">${on ? '已解锁 · ' + dateKey(new Date(ts)) : '未解锁'}</span>
          </div>
        </div>`;
      }).join('')}</div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // 指法指南
  // -------------------------------------------------------------------------
  function staticKbRowsHtml() {
    const keyEl = (k) => {
      const info = KEY_INFO[k];
      const f = info.finger;
      const shifted = SHIFTED[k];
      const label = keyDisplay(k);
      return `<span class="key" style="--fc:${fingerColor(f.id)}"><span class="kc">${esc(label)}</span>${shifted ? `<span class="ks">${esc(shifted)}</span>` : ''}</span>`;
    };
    const r0 = KEY_ROWS[0].map(keyEl).join('');
    const r1 = KEY_ROWS[1].map(keyEl).join('');
    const r2 = KEY_ROWS[2].map(keyEl).join('');
    const r3 = KEY_ROWS[3].map(keyEl).join('');
    return `
      <div class="kb-row" data-row="num"><span class="key ghost">\`</span>${r0}<span class="key ghost">⌫</span></div>
      <div class="kb-row" data-row="1"><span class="key ghost">Tab</span>${r1}</div>
      <div class="kb-row" data-row="2"><span class="key ghost">Caps</span>${r2}<span class="key ghost">Enter</span></div>
      <div class="kb-row" data-row="3">
        <span class="key mod key-shift left" style="--fc:var(--f-rp)">Shift</span>
        ${r3}
        <span class="key mod key-shift right" style="--fc:var(--f-lp)">Shift</span>
      </div>
      <div class="kb-row" data-row="4">
        <span class="key ghost">Ctrl</span><span class="key ghost">Alt</span>
        <span class="key key-space" style="--fc:var(--f-th);flex:6 1 0"><span class="kc">空格</span></span>
        <span class="key ghost">Alt</span><span class="key ghost">Fn</span>
      </div>`;
  }

  function legendHtml() {
    const ids = ['lp', 'lr', 'lm', 'li', 'ri', 'rm', 'rr', 'rp', 'th'];
    const allKeys = KEY_ROWS.reduce((acc, row) => acc.concat(row), []);
    return ids.map((id) => {
      const f = FINGERS[id];
      const col = fingerColor(id);
      const keys = id === 'th'
        ? '空格'
        : allKeys.filter((k) => KEY_INFO[k] && KEY_INFO[k].finger.id === id).map((k) => keyDisplay(k)).join(' ');
      return `<span class="lg-item"><i style="background:${col};color:${col}"></i><b>${f.name}</b><code>${esc(keys)}</code></span>`;
    }).join('');
  }

  function renderGuide() {
    currentView = 'guide';
    const view = document.getElementById('view');
    view.innerHTML = `<div class="guide-page" data-accent="cyan">
      <div class="page-head">
        <div><h1>指法指南</h1><p>标准指法分区：每根手指只守自己的领地，速度来自稳定的分工。</p></div>
      </div>
      <section class="panel guide-kb-panel">
        <div class="panel-head"><div><h2>${icon('keyboard', 18)}标准指法分区</h2><div class="sub">颜色代表负责的手指；键帽下方小字是需要 Shift 的符号。</div></div><span class="panel-tag">QWERTY</span></div>
        <div class="kb layout-full">${staticKbRowsHtml()}</div>
        <div class="legend">${legendHtml()}</div>
      </section>
      <div class="rules-grid">
        <section class="panel rule">
          <span class="rule-ic">${icon('shield', 20)}</span>
          <h3>左右分工，各守领地</h3>
          <p>左手负责键盘左半区，右手负责右半区。越过中线去抢键看似快，实则会打乱节奏，也是错字与卡顿的主要来源。在「领地守卫」模式里，越界会被立即警报。</p>
        </section>
        <section class="panel rule">
          <span class="rule-ic">${icon('target', 20)}</span>
          <h3>基准键位，手指归位</h3>
          <p>左手放在 <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd>，右手放在 <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>;</kbd>。F 与 J 上的小凸起是盲打的锚点；每打完一个键，手指回到基准位，下一键才不用重新找。</p>
        </section>
        <section class="panel rule">
          <span class="rule-ic">${icon('zap', 20)}</span>
          <h3>Shift 交给对侧手</h3>
          <p>输入大写字母或上档符号时，用与目标键相反那只手的小指按住 Shift：左手键配右 Shift，右手键配左 Shift。同侧手同时按两个键会让手腕扭曲、拖慢节奏。</p>
        </section>
        <section class="panel rule">
          <span class="rule-ic">${icon('eyeoff', 20)}</span>
          <h3>先准确，再提速</h3>
          <p>盲打不是背键位，而是让手指记住位置。先做到不看键盘、准确率稳定在 95% 以上，速度会随节奏自然上涨。可以先用键盘高亮辅助，再进入「盲打试炼」逐步收起提示。</p>
        </section>
      </div>
      <div class="guide-cta">
        <div><b>准备好检验一下了吗？</b><span>从「双手狂飙」或「领地守卫」开始，用 30 秒感受左右手的分工。</span></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <a class="btn primary" href="#/train/flow">开始双手狂飙 ${icon('arrow-right', 16)}</a>
          <a class="btn ghost" href="#/train/territory">试试拼音协调</a>
        </div>
      </div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // 弹窗、Toast 与音效
  // -------------------------------------------------------------------------
  function openModal(html, { closable = true, onClose = null } = {}) {
    const overlay = document.getElementById('overlay');
    if (!overlay) return;
    if (!modalState) lastFocused = document.activeElement;
    modalState = { closable, onClose: onClose || null };
    overlay.innerHTML = html;
    overlay.hidden = false;
    document.body.classList.add('modal-open');
    const app = document.getElementById('app');
    if (app) app.inert = true;
    const modal = overlay.querySelector('.modal');
    if (modal) {
      modal.setAttribute('tabindex', '-1');
      requestAnimationFrame(() => {
        try { modal.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      });
    }
  }

  function closeModal(silent = false) {
    const overlay = document.getElementById('overlay');
    if (!modalState) {
      if (overlay) {
        overlay.hidden = true;
        overlay.innerHTML = '';
      }
      document.body.classList.remove('modal-open');
      const app = document.getElementById('app');
      if (app) app.inert = false;
      return;
    }
    const cb = silent ? null : modalState.onClose;
    modalState = null;
    if (overlay) {
      overlay.hidden = true;
      overlay.innerHTML = '';
    }
    document.body.classList.remove('modal-open');
    const app = document.getElementById('app');
    if (app) app.inert = false;
    if (cb) {
      cb();
    } else if (!silent && lastFocused && document.contains(lastFocused) && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }
    lastFocused = null;
  }

  function toast(message, type = '', iconName = 'info') {
    const wrap = document.getElementById('toasts');
    if (!wrap) return;
    while (wrap.children.length >= 3) wrap.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.innerHTML = `${icon(iconName, 16)}<span></span>`;
    el.querySelector('span').textContent = message;
    wrap.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => { if (el.parentNode) el.remove(); }, 300);
    }, 2600);
  }

  function sfx(kind) {
    if (!state.settings.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime;
      const beep = (freq, start, dur, type = 'sine', gainVal = 0.045) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t + start);
        g.gain.setValueAtTime(0.0001, t + start);
        g.gain.exponentialRampToValueAtTime(gainVal, t + start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start(t + start);
        o.stop(t + start + dur + 0.02);
      };
      if (kind === 'err') {
        beep(170, 0, 0.09, 'sawtooth', 0.03);
        beep(120, 0.07, 0.11, 'sawtooth', 0.028);
      } else if (kind === 'combo') {
        beep(660, 0, 0.08, 'sine', 0.032);
        beep(880, 0.07, 0.1, 'sine', 0.032);
      } else if (kind === 'ach') {
        beep(523.25, 0, 0.12, 'sine', 0.042);
        beep(659.25, 0.1, 0.12, 'sine', 0.042);
        beep(783.99, 0.2, 0.2, 'sine', 0.046);
      } else if (kind === 'done') {
        beep(587.33, 0, 0.1, 'sine', 0.038);
        beep(783.99, 0.09, 0.16, 'sine', 0.038);
      } else if (kind === 'hit') {
        beep(560, 0, 0.055, 'triangle', 0.032);
        beep(820, 0.03, 0.06, 'triangle', 0.026);
      } else if (kind === 'hurt') {
        beep(220, 0, 0.1, 'sawtooth', 0.03);
        beep(160, 0.08, 0.13, 'sawtooth', 0.026);
      }
    } catch (err) {
      // 音频不可用时忽略
    }
  }

  // -------------------------------------------------------------------------
  // 设置与清空数据
  // -------------------------------------------------------------------------
  function openSettingsModal() {
    const html = `<div class="modal settings" role="dialog" aria-modal="true" aria-labelledby="set-title" tabindex="-1">
      <button type="button" class="icon-btn modal-x" data-action="modal-close" aria-label="关闭" title="关闭">${icon('x', 18)}</button>
      <div class="res-head">
        <span class="res-badge">${icon('settings', 14)}PREFERENCES</span>
        <h2 id="set-title">设置</h2>
      </div>
      <div class="set-group">
        <div class="set-row">
          <div class="set-info"><b>默认训练时长</b><span>用于限时训练模式（今日挑战固定 30 秒；无尽训练与冒险小游戏不受此项影响）。</span></div>
          <div class="seg" role="group" aria-label="默认训练时长">
            ${DURATIONS.map((d) => `<button type="button" class="seg-btn${d === getDuration() ? ' on' : ''}" data-action="set-setting-duration" data-duration="${d}" aria-pressed="${d === getDuration()}">${d} 秒</button>`).join('')}
          </div>
        </div>
        <div class="set-row">
          <div class="set-info"><b>音效反馈</b><span>错误提示音，以及连击、成就与结算提示音。</span></div>
          <button type="button" class="switch${state.settings.sound ? ' on' : ''}" data-action="toggle-setting-sound" role="switch" aria-checked="${state.settings.sound}" aria-label="音效反馈"><i></i></button>
        </div>
        <div class="set-row">
          <div class="set-info"><b>本地数据</b><span>所有成绩、等级与设置只保存在当前浏览器，不会上传。清空后无法恢复。</span></div>
          <button type="button" class="btn danger sm" data-action="open-settings-reset">${icon('trash', 15)}清空数据</button>
        </div>
      </div>
      <div class="set-note">${icon('info', 14)}<span>更换浏览器或清除站点数据后，训练记录不会跟随同步。</span></div>
      <div class="set-actions"><button type="button" class="btn primary" data-action="modal-close">完成</button></div>
    </div>`;
    openModal(html, { closable: true, onClose: null });
  }

  function openResetConfirm(fromSettings) {
    const html = `<div class="modal confirm" role="dialog" aria-modal="true" aria-labelledby="cf-title" tabindex="-1">
      <div class="cf-icon">${icon('trash', 24)}</div>
      <h2 id="cf-title">清空所有数据？</h2>
      <p>这将删除本机的训练记录、等级、成就与设置，且无法恢复。</p>
      <div class="cf-actions">
        <button type="button" class="btn ghost" data-action="modal-close">取消</button>
        <button type="button" class="btn danger" data-action="confirm-reset">确认清空</button>
      </div>
    </div>`;
    openModal(html, {
      closable: true,
      onClose: fromSettings ? () => openSettingsModal() : null
    });
  }

  function resetAllData() {
    state = defaultState();
    saveState();
    activeRun = null;
    advWorld = null;
    advPending = null;
    questPending = 0;
    lastGameRun = null;
    onScreenShift = false;
    kbShiftHeld = false;
    showFinishBtn(false);
    setRunActive(false);
    closeModal(true);
    route();
    toast('已清空所有本地数据', 'good', 'trash');
  }

  function cancelActiveRun() {
    if (activeRun) {
      cancelAnimationFrame(activeRun.raf);
      activeRun.phase = 'aborted';
      activeRun = null;
    }
    onScreenShift = false;
    kbShiftHeld = false;
    showFinishBtn(false);
    setRunActive(false);
  }

  // -------------------------------------------------------------------------
  // 事件处理
  // -------------------------------------------------------------------------
  function onClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    const actionEl = t.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    switch (action) {
      case 'modal-close':
        closeModal();
        break;
      case 'open-settings':
        if (activeRun) {
          cancelActiveRun();
          if (currentView === 'train' && currentMode) renderTrain(currentMode);
        }
        openSettingsModal();
        break;
      case 'sound-toggle': {
        state.settings.sound = !state.settings.sound;
        saveState();
        actionEl.innerHTML = icon(state.settings.sound ? 'volume' : 'mute', 18);
        actionEl.title = state.settings.sound ? '音效开' : '音效关';
        actionEl.setAttribute('aria-label', state.settings.sound ? '音效开' : '音效关');
        break;
      }
      case 'restart':
        if (activeRun) cancelActiveRun();
        if (currentView === 'train' && currentMode) renderTrain(currentMode);
        break;
      case 'set-duration': {
        const d = Number(actionEl.dataset.duration);
        if (DURATIONS.includes(d)) {
          state.settings.duration = d;
          saveState();
        }
        const seg = actionEl.closest('.seg');
        if (seg) {
          seg.querySelectorAll('[data-action="set-duration"]').forEach((b) => {
            const on = Number(b.dataset.duration) === getDuration();
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
          });
        }
        if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
        break;
      }
      case 'start-run':
        startRun();
        break;
      case 'again': {
        closeModal(true);
        if (currentView !== 'train' || !currentMode) break;
        if (currentMode === 'adventure' && lastGameRun && lastGameRun.mode === 'adventure') {
          advPending = { world: lastGameRun.world, stage: lastGameRun.stage };
        } else if (currentMode === 'quest' && lastGameRun && lastGameRun.mode === 'quest') {
          questPending = lastGameRun.level;
        }
        startRun();
        break;
      }
      case 'adv-world-next': {
        const wid = actionEl.dataset.world;
        if (!WORLDS[wid]) break;
        advWorld = wid;
        advPending = { world: wid, stage: 1 };
        closeModal(true);
        startRun();
        break;
      }
      case 'quest-next': {
        const lv = Number(actionEl.dataset.level);
        if (!lv) break;
        closeModal(true);
        questPending = lv;
        startRun();
        break;
      }
      case 'set-setting-duration': {
        const d = Number(actionEl.dataset.duration);
        if (!DURATIONS.includes(d)) break;
        state.settings.duration = d;
        saveState();
        const seg = actionEl.closest('.seg');
        if (seg) {
          seg.querySelectorAll('[data-action="set-setting-duration"]').forEach((b) => {
            const on = Number(b.dataset.duration) === d;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
          });
        }
        if (currentView === 'train' && !activeRun) renderReady();
        break;
      }
      case 'toggle-setting-sound': {
        state.settings.sound = !state.settings.sound;
        saveState();
        actionEl.classList.toggle('on', state.settings.sound);
        actionEl.setAttribute('aria-checked', String(state.settings.sound));
        const sb = document.querySelector('.th-actions [data-action="sound-toggle"]');
        if (sb) {
          sb.innerHTML = icon(state.settings.sound ? 'volume' : 'mute', 18);
          sb.title = state.settings.sound ? '音效开' : '音效关';
        }
        break;
      }
      case 'open-reset':
        openResetConfirm(false);
        break;
      case 'open-settings-reset':
        openResetConfirm(true);
        break;
      case 'confirm-reset':
        resetAllData();
        break;
      case 'finish-run':
        if (activeRun && activeRun.phase === 'running') finishRun('manual');
        break;
      case 'set-scheme': {
        const sid = actionEl.dataset.scheme;
        const S = window.KeyFlowSchemes;
        if (!S || !S.SCHEMES[sid]) break;
        state.settings.scheme = sid;
        saveState();
        if (currentView === 'train' && !activeRun) renderReady();
        break;
      }
      case 'set-difficulty': {
        const did = actionEl.dataset.difficulty;
        if (!DIFFICULTIES[did]) break;
        state.adventure.difficulty = did;
        saveState();
        if (currentView === 'train' && !activeRun) renderReady();
        break;
      }
      case 'adv-world': {
        const wid = actionEl.dataset.world;
        if (!WORLDS[wid]) break;
        if (!advWorldUnlocked(wid)) { toast('先通关上一个世界的全部 5 关', 'warn', 'lock'); break; }
        advWorld = wid;
        if (currentView === 'train' && !activeRun) renderReady();
        break;
      }
      case 'adv-start': {
        const wid = actionEl.dataset.world;
        const st = Number(actionEl.dataset.stage);
        if (!WORLDS[wid]) break;
        advPending = { world: wid, stage: st };
        startRun();
        break;
      }
      case 'adv-next': {
        const wid = actionEl.dataset.world;
        const st = Number(actionEl.dataset.stage);
        if (!WORLDS[wid]) break;
        closeModal(true);
        advPending = { world: wid, stage: st };
        startRun();
        break;
      }
      case 'quest-start': {
        const lv = Number(actionEl.dataset.level);
        if (!lv) break;
        closeModal(true);
        questPending = lv;
        startRun();
        break;
      }
      case 'game-back':
        closeModal(true);
        if (currentView === 'train') renderReady();
        break;
      default:
        break;
    }
  }

  function onPointerDown(e) {
    if (modalState) return;
    const run = activeRun;
    if (!run || run.phase !== 'running') return;
    const t = e.target;
    if (!t || !t.closest) return;
    const shiftEl = t.closest('#kb [data-shift]');
    if (shiftEl) {
      e.preventDefault();
      onScreenShift = !onScreenShift;
      updateKbShift(run);
      return;
    }
    const keyEl = t.closest('#kb .key[data-key]');
    if (keyEl) {
      e.preventDefault();
      const base = keyEl.dataset.key;
      let ch = base;
      if (onScreenShift) {
        ch = /^[a-z]$/.test(base) ? base.toUpperCase() : (SHIFTED[base] || base);
        onScreenShift = false;
        updateKbShift(run);
      }
      handleChar(ch);
    }
  }

  function trapFocus(e) {
    const modal = document.querySelector('#overlay .modal');
    if (!modal) return;
    const focusables = Array.from(modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
    if (!focusables.length) {
      e.preventDefault();
      modal.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === modal)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(e) {
    if (modalState) {
      if (e.key === 'Escape') {
        if (modalState.closable) {
          e.preventDefault();
          closeModal();
        }
        return;
      }
      if (e.key === 'Tab') trapFocus(e);
      return;
    }
    if (e.key === 'Shift') {
      if (activeRun && activeRun.phase === 'running') {
        kbShiftHeld = true;
        updateKbShift(activeRun);
      }
      return;
    }
    if (currentView !== 'train') return;
    if (activeRun && activeRun.phase === 'running') {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.isComposing || e.key === 'Process' || e.key === 'Unidentified') return;
      if (e.key === 'Tab') {
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        finishRun('manual');
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        if (e.repeat) return;
        handleChar(e.key);
      }
      return;
    }
    if (e.key === 'Enter') {
      const t = e.target;
      if (t && t.closest && t.closest('button, a, input, select, textarea')) return;
      e.preventDefault();
      startRun();
    } else if (e.key === 'Escape') {
      location.hash = '#/';
    }
  }

  function onKeyUp(e) {
    if (e.key === 'Shift') {
      kbShiftHeld = false;
      if (activeRun) updateKbShift(activeRun);
    }
  }

  function onWindowBlur() {
    kbShiftHeld = false;
    if (activeRun) updateKbShift(activeRun);
  }

  // -------------------------------------------------------------------------
  // 路由与初始化
  // -------------------------------------------------------------------------
  function parseRoute() {
    const raw = (location.hash || '').replace(/^#\/?/, '').trim();
    if (!raw) return { name: 'home' };
    const parts = raw.split('/').filter(Boolean);
    if (parts[0] === 'stats') return { name: 'stats' };
    if (parts[0] === 'achievements') return { name: 'achievements' };
    if (parts[0] === 'guide') return { name: 'guide' };
    if (parts[0] === 'train' && parts[1]) return { name: 'train', mode: parts[1] };
    return { name: 'home' };
  }

  function cleanupView() {
    if (activeRun) {
      cancelAnimationFrame(activeRun.raf);
      activeRun = null;
    }
    if (modalState) closeModal(true);
    onScreenShift = false;
    kbShiftHeld = false;
    currentMode = null;
    showFinishBtn(false);
    setRunActive(false);
  }

  function route() {
    cleanupView();
    const r = parseRoute();
    if (r.name === 'train' && r.mode !== 'daily' && !MODES[r.mode] && !GAME_MODES[r.mode]) {
      if (location.hash !== '#/') {
        location.hash = '#/';
        return;
      }
      r.name = 'home';
    }
    currentRouteKey = r.name;
    document.title = r.name === 'train'
      ? `${modeMeta(r.mode).name} · KeyFlow 键流`
      : (PAGE_TITLES[r.name] || PAGE_TITLES.home);
    updateTopbar();
    if (r.name === 'home') renderHome();
    else if (r.name === 'stats') renderStats();
    else if (r.name === 'achievements') renderAchievements();
    else if (r.name === 'guide') renderGuide();
    else if (r.name === 'train') renderTrain(r.mode);
    window.scrollTo(0, 0);
  }

  function init() {
    const app = document.getElementById('app');
    if (app && !document.getElementById('bottom-nav')) {
      const bn = document.createElement('nav');
      bn.id = 'bottom-nav';
      bn.className = 'bottom-nav';
      bn.setAttribute('aria-label', '底部导航');
      app.appendChild(bn);
    }
    const overlay = document.getElementById('overlay');
    if (overlay) {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay && modalState && modalState.closable) closeModal();
      });
    }
    window.addEventListener('hashchange', route);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('click', onClick);
    document.addEventListener('pointerdown', onPointerDown);
    route();
  }

  init();
})();
