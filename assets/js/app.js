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
    calcStreak, weakKeysFromStats, keyMastery, adaptivePool, ACHIEVEMENTS, DAILY_GOAL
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
      '看上方汉字，直接输入对应的拼音字母',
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
    repeat: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>'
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
      settings: { duration: 30, sound: true }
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
        history: Array.isArray(data.history) ? data.history : []
      };
      if (!DURATIONS.includes(Number(merged.settings.duration))) merged.settings.duration = 30;
      merged.settings.duration = Number(merged.settings.duration);
      merged.settings.sound = merged.settings.sound !== false;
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

  function getDuration() {
    const d = Number(state.settings.duration);
    return DURATIONS.includes(d) ? d : 30;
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
          <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#818cf8"/></linearGradient></defs>
          <rect width="34" height="34" rx="10" fill="url(#lg)"/>
          <path d="M12.5 8.5v17M12.5 17l8-8.5M12.5 17l8 8.5" stroke="#070910" stroke-width="2.8" stroke-linecap="round" fill="none"/>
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

    const cards = MODE_ORDER.map((id) => {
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
          <span class="kicker"><i></i>TYPE · RHYTHM · CONTROL</span>
          <h1>让双手，<br><span class="grad">各守其位。</span></h1>
          <p>KeyFlow 键流是一间专注指尖的训练场：练速度、练盲打，更练左右手的分工与协调。看汉字打拼音，左手管左区、右手管右区——越界会被立刻抓出来。</p>
          <div class="hero-cta">
            <a class="btn primary lg" href="#/train/daily">${icon('calendar', 18)}开始今日挑战</a>
            <a class="btn ghost lg" href="#/guide">${icon('keyboard', 18)}查看指法指南</a>
          </div>
          <div class="hero-meta">
            <span>${icon('shield', 14)}本地运行 · 数据不上传</span>
            <span>${icon('keyboard', 14)}实体键盘 / 触屏键盘</span>
            <span>${icon('target', 14)}6 种模式 + 每日挑战</span>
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

      <section aria-label="训练模式" style="margin-top:32px">
        <div class="section-head">
          <div>
            <h2>选择训练模式</h2>
            <p>六种模式，针对速度、盲打与左右手协调的不同切面。</p>
          </div>
        </div>
        <div class="mode-grid">${cards}</div>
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
    const meta = modeMeta(modeId);
    const dur = modeId === 'daily' ? (meta.duration || 30) : getDuration();
    const tips = READY_TIPS[modeId] || READY_TIPS.flow;
    const touch = isTouchDevice();
    const durHtml = modeId === 'daily'
      ? `<div class="ready-dur"><span class="rd-label">${icon('clock', 15)}固定时长 ${dur} 秒 · 今日题目相同</span></div>`
      : `<div class="ready-dur">
          <span class="rd-label">${icon('clock', 15)}训练时长</span>
          <div class="seg" role="group" aria-label="训练时长">
            ${DURATIONS.map((d) => `<button type="button" class="seg-btn${d === dur ? ' on' : ''}" data-action="set-duration" data-duration="${d}" aria-pressed="${d === dur}">${d} 秒</button>`).join('')}
          </div>
        </div>`;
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
    const blindTip = modeId === 'blind'
      ? `<div class="ready-note">${touch ? '触屏设备会保留屏幕键盘，但不会显示下一个键的提示。' : '当前设备将收起屏幕键盘，请只凭手指记忆输入。'}</div>`
      : '';
    body.innerHTML = `<section class="ready">
      <div class="ready-icon">${icon(meta.icon, 30)}</div>
      <div class="ready-en">${meta.en} · ${meta.tag}</div>
      <h2>${meta.name}</h2>
      <p>${meta.desc}</p>
      <ul class="ready-tips">${tips.map((t) => `<li>${icon('check', 15)}<span>${t}</span></li>`).join('')}</ul>
      ${durHtml}
      ${keysHtml}
      <button type="button" class="btn primary lg" data-action="start-run">${icon('play', 18)}开始训练<kbd>Enter</kbd></button>
      <div class="ready-note">准备好后按 Enter 或点击按钮开始 · 按 Esc 提前结束</div>
      ${blindTip}
    </section>`;
    activeRun = null;
    onScreenShift = false;
    kbShiftHeld = false;
    setRunActive(false);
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

  function kbPanelHtml(modeId, layout) {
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
    const needSpace = !(run.mode === 'territory' && token.part < token.partCount - 1);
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
    if (run.mode !== 'territory' || !run.terrPinyinEl) return;
    const step = run.steps[run.stepIndex];
    if (!step) return;
    const curTok = run.tokens[step.tokenIndex];
    if (!curTok || !curTok.pinyin) return;
    const start = curTok.index - curTok.part;
    const doneInCur = step.kind === 'char'
      ? Math.min(curTok.text.length, Math.max(0, run.stepIndex - curTok.startStep))
      : curTok.text.length;
    const key = start + ':' + step.tokenIndex + ':' + doneInCur;
    if (key === run.terrKey) return;
    run.terrKey = key;
    const parts = curTok.pinyin.split(' ');
    run.terrHanziEl.textContent = curTok.label || '';
    let html = '';
    for (let i = 0; i < curTok.partCount; i++) {
      const tok = run.tokens[start + i];
      const syl = parts[i] || (tok ? tok.text : '');
      let done;
      if (!tok) done = 0;
      else if (tok.index < step.tokenIndex) done = tok.text.length;
      else if (tok.index === step.tokenIndex) done = doneInCur;
      else done = 0;
      const isCur = tok && tok.index === step.tokenIndex;
      const cls = 'terr-part' + (isCur ? ' cur' : '') + (syl.length && done >= syl.length ? ' done' : '');
      let chars = '';
      for (let c = 0; c < syl.length; c++) chars += `<span class="ch${c < done ? ' ok' : ''}">${syl[c]}</span>`;
      html += `<span class="${cls}">${chars}</span>`;
    }
    run.terrPinyinEl.innerHTML = html;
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
    if (run.mode === 'territory') updateTerritoryHeader(run);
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
        if (token.popup && run.mode === 'territory') pop(run, token.popup);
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
    const leftMs = run.phase === 'running' ? Math.max(0, run.durationMs - (t - run.startedAt)) : 0;
    const elapsedMs = Math.max(1, Math.min(run.durationMs, t - run.startedAt));
    const attempts = run.correct + run.errors;
    const acc = attempts > 0 ? (run.correct / attempts) * 100 : 100;
    const liveWpm = run.correct > 0 ? (run.correct / 5) / (elapsedMs / 60000) : 0;
    run.hud.time.innerHTML = `${(leftMs / 1000).toFixed(1)}<small>s</small>`;
    run.hud.wpm.innerHTML = `${Math.round(liveWpm)}<small>WPM</small>`;
    run.hud.acc.innerHTML = `${acc.toFixed(0)}<small>%</small>`;
    run.hud.combo.textContent = String(run.combo);
    run.hud.alt.textContent = String(run.alt);
    run.hud.cross.textContent = String(run.crossovers);
    if (run.hud.tileTime) run.hud.tileTime.classList.toggle('low', run.phase === 'running' && leftMs <= 5000);
    if (run.hud.tileAcc) run.hud.tileAcc.classList.toggle('bad', attempts >= 10 && acc < 85);
    if (run.barEl) run.barEl.style.width = `${Math.max(0, Math.min(100, (leftMs / run.durationMs) * 100))}%`;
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
    const elapsed = now - run.startedAt;
    if (elapsed >= run.durationMs) {
      run.elapsedMs = run.durationMs;
      updateHUD(run, run.startedAt + run.durationMs);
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
    const duration = modeId === 'daily' ? (meta.duration || 30) : getDuration();
    const weak = modeId === 'adaptive' ? weakKeysFromStats(state.perKey, 5) : [];
    const rng = modeId === 'daily' ? mulberry32(dailySeed()) : Math.random;
    const gen = createGenerator(modeId, { rng, weakKeys: weak });
    const blind = modeId === 'blind';
    const touch = isTouchDevice();
    const showKb = !blind || touch;
    const layout = (modeId === 'numbers' || modeId === 'cipher') ? 'full' : 'letters';

    const coachHtml = blind ? blindCoachHtml(touch) : fullCoachHtml();
    const kbHtml = showKb ? kbPanelHtml(modeId, layout) : '';

    body.innerHTML = `
      <div class="hud">
        <div class="hud-tile time" id="tile-time"><span class="ht-label">${icon('clock', 13)}时间</span><span class="ht-val" id="hud-time">0.0<small>s</small></span></div>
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
        ${modeId === 'territory' ? `<div class="terr-head" id="terr-head"><div class="terr-hanzi" id="terr-hanzi"></div><div class="terr-info"><span class="terr-tag">看汉字 · 打拼音</span><div class="terr-pinyin" id="terr-pinyin"></div></div></div>` : ''}
        <div class="stream-wrap"><div class="stream" id="stream"></div></div>
      </section>
      ${coachHtml}
      ${kbHtml}
    `;

    const q = (id) => document.getElementById(id);
    const run = {
      mode: modeId,
      meta,
      durationSec: duration,
      durationMs: duration * 1000,
      gen,
      streamEl: q('stream'),
      stageEl: q('stage'),
      alertEl: q('stage-alert'),
      popsEl: q('pops'),
      barEl: q('stage-bar'),
      terrPinyinEl: q('terr-pinyin'),
      terrHanziEl: q('terr-hanzi'),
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

  function finishRun(reason) {
    const run = activeRun;
    if (!run || run.phase !== 'running') return;
    run.phase = 'finished';
    cancelAnimationFrame(run.raf);
    const now = performance.now();
    const elapsedMs = Math.max(1000, Math.min(run.durationMs, now - run.startedAt));
    run.elapsedMs = elapsedMs;
    if (run.correct === 0) {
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
      hands: { L: run.hands.L, R: run.hands.R }
    });
    if (state.history.length > 80) state.history.length = 80;

    const streak = calcStreak(state.daily, today, DAILY_GOAL);
    const newAch = [];
    for (const a of ACHIEVEMENTS) {
      if (!state.achievements[a.id] && a.check({ total: state.total, run, streak })) {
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

    let headline;
    if (run.mode === 'daily' && run.accuracy >= 95) headline = '今日挑战完成！';
    else if (run.accuracy >= 98 && run.wpm >= 50) headline = '指尖生风！';
    else if (run.accuracy >= 95) headline = '稳得像开了挂';
    else if (run.accuracy >= 88) headline = '节奏不错，继续保持';
    else headline = '别急，先稳住准确率';

    let rxNote;
    if (todayCount >= DAILY_GOAL) rxNote = `今日目标已达成 · 连续打卡 ${streak} 天`;
    else rxNote = `今日已累计 ${todayCount} / ${DAILY_GOAL} 键，还差 ${DAILY_GOAL - todayCount} 键达成目标`;

    const metric = (label, val) => `<div class="rm"><span>${label}</span><b>${val}</b></div>`;
    const weakChips = weak.map((w) => `<span class="key-chip">${w.key.toUpperCase()}<i>${w.errors > 0 ? '错 ' + w.errors : Math.round(w.avgMs) + 'ms'}</i></span>`).join('');

    const html = `<div class="modal result" data-accent="${meta.accent}" role="dialog" aria-modal="true" aria-labelledby="res-title" tabindex="-1">
      <button type="button" class="icon-btn modal-x" data-action="modal-close" aria-label="关闭" title="关闭">${icon('x', 18)}</button>
      <div class="res-head">
        <span class="res-badge">${icon(meta.icon, 14)}${meta.en} · ${meta.name}</span>
        <h2 id="res-title">${headline}</h2>
        ${leveledUp ? `<div class="lvup">${icon('spark', 18)}<span>升级！Lv.${info.level} · ${info.title}</span><em>LEVEL UP</em></div>` : ''}
      </div>
      <div class="res-hero">
        <div class="res-wpm">
          <span class="big">${run.wpm.toFixed(1)}</span>
          <span class="unit">WPM · 每分钟词数</span>
          ${isPB ? `<span class="pb-badge">${icon('crown', 12)}${prevBest > 0 ? '新纪录' : '首个成绩'}</span>` : ''}
        </div>
        <div class="res-metrics">
          ${metric('准确率', run.accuracy.toFixed(1) + '%')}
          ${metric('最高连击', run.maxCombo)}
          ${metric('最高交替', run.altMax)}
          ${metric('越界', run.crossovers + ' 次')}
          ${metric('击键', run.correct + ' 键')}
          ${metric('用时', (run.elapsedMs / 1000).toFixed(1) + ' 秒')}
        </div>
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
      <div class="res-actions">
        <button type="button" class="btn primary" data-action="again">${icon('rotate', 16)}再来一局</button>
        <a class="btn ghost" href="#/">${icon('home', 16)}换个模式</a>
        <a class="btn ghost" href="#/stats">${icon('chart', 16)}查看数据</a>
      </div>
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
      grid += `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${W - padR}" y2="${yy.toFixed(1)}" stroke="rgba(255,255,255,0.07)" stroke-width="1"${i === 0 ? '' : ' stroke-dasharray="3 4"'}/>`;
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
    const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 4.2 : 3}" fill="#0d1120" stroke="var(--accent)" stroke-width="2"/>`).join('');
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
          return `<span class="key heat-key" style="--fc:#64748b;background:rgba(255,255,255,0.03);border-color:rgba(255,255,255,0.08)" title="${k.toUpperCase()} · 暂无数据"><span class="kc">${k.toUpperCase()}</span><span class="hp">—</span></span>`;
        }
        const hue = 4 + (m / 100) * 136;
        const alpha = (0.28 + (m / 100) * 0.42).toFixed(2);
        const acc = Math.round((1 - stat.errors / stat.attempts) * 100);
        const avg = stat.ms > 0 ? Math.round(stat.ms / Math.max(1, stat.attempts - stat.errors)) : 0;
        return `<span class="key heat-key" style="--fc:hsl(${hue.toFixed(0)} 72% 52%);background:hsla(${hue.toFixed(0)}, 70%, 44%, ${alpha});border-color:hsla(${hue.toFixed(0)}, 75%, 55%, 0.65)" title="${k.toUpperCase()} · 掌握度 ${Math.round(m)}% · 准确率 ${acc}% · 平均 ${avg}ms · ${stat.attempts} 次"><span class="kc">${k.toUpperCase()}</span><span class="hp">${Math.round(m)}</span></span>`;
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
        <div class="rec-main"><b>${meta.name}</b><span>${when} · 准确率 ${r.accuracy.toFixed(0)}% · 连击 ${r.maxCombo}</span></div>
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
          <div class="set-info"><b>默认训练时长</b><span>用于除今日挑战外的所有模式（今日挑战固定 30 秒）。</span></div>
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
    onScreenShift = false;
    kbShiftHeld = false;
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
      case 'again':
        closeModal(true);
        if (currentView === 'train' && currentMode) startRun();
        break;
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
    setRunActive(false);
  }

  function route() {
    cleanupView();
    const r = parseRoute();
    if (r.name === 'train' && r.mode !== 'daily' && !MODES[r.mode]) {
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
