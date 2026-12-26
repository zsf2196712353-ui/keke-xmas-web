// 入口：负责入场闸门、开场节奏/字幕、祝福语排版、全部交互面板、音乐状态与原生桥。
// 3D 渲染在 scene.js，贺卡排版在 card.js；本文件只做 UI / 状态 / 输入。
import { createStage } from './scene.js';
import { createHandController } from './hand.js';
import {
  COPY, CODE_LINES, INTRO, QUALITY, DEFAULT_CONFIG, CONFIG_RANGES, TRACK_TITLE, QUICK_WISHES,
} from './constants.js';
import {
  loadConfig, saveConfig, loadWishes, saveWishes, loadQuality, saveQuality,
  loadAlbum, saveAlbum, seedAlbum, newKey,
} from './storage.js';
import { renderGreetingCard } from './card.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad2 = n => String(n).padStart(2, '0');
const isNative = () => !!(window.ReactNativeWebView && window.ReactNativeWebView.postMessage);
const params = new URLSearchParams(location.search);
const reducedMotion = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function icon(name) {
  const P = {
    star: '<path d="M12 2.6l2.8 5.9 6.4.9-4.7 4.5 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.4l6.4-.9z"/>',
    firework: '<path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2L19 19M19 5l-2.8 2.8M7.8 16.2L5 19"/><circle cx="12" cy="12" r="2.2"/>',
    sleigh: '<path d="M3 15h15a3 3 0 003-3V8M3 15c0 2 1.5 3.5 3.5 3.5H19M5 19c1 1.5 3 1.5 4 0M8 15V9c2 0 3.5-.3 5-1 1.5-.7 3-1 4-1M10 15l2-5 3 1"/>',
    snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 3l3 2 3-2M9 21l3-2 3 2M3 12l3-1.7M3 12l3 1.7M21 12l-3-1.7M21 12l-3 1.7M8 5l1 3.5M16 5l-1 3.5M8 19l1-3.5M16 19l-1-3.5"/>',
    wish: '<path d="M12 20s-7-4.6-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.4-7 10-7 10z"/>',
    gallery: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4 17l5-4 3.5 3 3-2.5L20 17"/>',
    card: '<rect x="6" y="3" width="13" height="18" rx="2"/><path d="M3 6v15a2 2 0 002 2h11M9 8h7M9 12h7M9 16h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2l1.3 3.1 3.3-.6.4 3.4 3.1 1.3-2 2.8 2 2.8-3.1 1.3-.4 3.4-3.3-.6L12 22l-1.3-3.1-3.3.6-.4-3.4L3.9 14.8l2-2.8-2-2.8 3.1-1.3.4-3.4 3.3.6z"/>',
    heart: '<path d="M12 20s-7-4.6-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.4-7 10-7 10z"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="1.6"/><path d="M3 9h18v4H3zM12 9v11M12 9c-2 0-4-.8-4-2.7C8 4.5 10 4 12 9zM12 9c2 0 4-.8 4-2.7C16 4.5 14 4 12 9z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    tree: '<path d="M12 3l4.2 5.2h-2.3l4.3 5.4h-2.6L20 19H4l4.4-5.4H5.8l4.3-5.4H7.8z"/><path d="M12 19v2.5"/>',
  };
  return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.star}</svg>`;
}

const DOCK = [
  ['star', '星光', '星光漂浮 / 聚拢成树'], ['firework', '烟花', '点亮一片薄荷色烟花'], ['sleigh', '雪橇', '鲁道夫拉着雪橇划过树顶'],
  ['snow', '下雪', '切换薄荷色暴风雪'], ['wish', '许愿', '写一句愿望，挂成树梢的星'], ['gallery', '相册', '翻一张回忆，贴在树旁'],
  ['card', '贺卡', '做一张可以保存的电子贺卡'], ['settings', '设置', '画质、粒子、配色与音乐'],
];
const BEAT_DESC = {
  '入场': '一点星种，在冬夜里睁开了眼',
  '星种': '一点星种，在冬夜里睁开了眼',
  '爆闪与星雨': '光从心底炸开，落成一场薄荷色的雪',
  '星系吸积盘': '万千星尘彼此牵引，转成一圈银河',
  '光环漏斗': '银河垂下肩头，开始长出树的轮廓',
  '仰拍长树': '星河拔地而起，一层一层向你生长',
  '推近树顶': '把镜头交给树梢，那里藏着一颗心',
  '心与水晶球特写': '心形星尘托起愿望的棱镜，把光分给每一双眼睛',
  '拉回全景': '退后一步，整棵圣诞树和祝福一起为你亮起',
};
const CARD_PALETTE = [
  ['#0f5a4a', '#8ff5d2'], ['#1d7f7a', '#ffe1b0'], ['#7d3157', '#ffb3d1'], ['#263f76', '#d6dcff'],
  ['#0e4d40', '#ffd0e3'], ['#50306f', '#e6c8ff'], ['#164f65', '#c4f6ff'], ['#4e3a1e', '#ffe3a6'],
];
const audio = { el: null, ctx: null, analyser: null, freq: null, playing: false, error: false, measured: 0, volume: DEFAULT_CONFIG.volume, trackName: TRACK_TITLE, custom: false };
const HAND_LABEL = { NONE: '未检测到手', HOVER: '握拳 / 悬停', OPEN: '张开五指 · 星尘散开', PINCH: '捏合 · 星尘散开' };
const hand = {
  on: false, present: false, gesture: 'NONE', fist: false, x: 0.5, y: 0.5, controller: null,
  burstUntil: 0, nebulaUntil: 0, lastOrbitX: 0.5, fistSince: 0, lastSnowAt: 0, hoverIndex: -1, hoverSince: 0,
  selecting: false, status: 'idle', hint: '', burstToastAt: 0,
};
let handPermissionResolve = null;
let state, config, stage, album, wishes;
let lastFrame = 0, lastResize = { w: 0, h: 0, dpr: 0 };
let gateOpen = true, introWallStart = 0, introClock = 0;
let weatherNow = 0, burstTarget = 0, burstValue = 0, energyNow = 0.08, audioPlayedOnce = false;
let typedLast = -1, introStepLast = -1, introT = 0, codeEnded = false, blessAllIn = false;
let panelName = null, cardSeed = 1, cardDataUrl = '', cardBusy = false;
let qualityNow = '', fps = 60, frames = 0, fpsWall = 0, lowStreak = 0, nextAutoAt = 0, lastAutoAt = 0;
let sleighCooldown = 0, sleighLeft = 0, sleighUiState = -1, sleighDoneToast = false;
let toastTimer = 0, hintTimer = 0, wishFadeTimer = 0;
let chargeRingPercent = -1, chargeRingVisible = false;
const dragState = { pointers: new Map(), primary: null, drag: null, pinch: null, charging: false, chargeStart: 0, chargeXY: [0, 0] };
let cleanups = [];

function q(...sel) { return sel.map(s => $(s)); }

function nativePost(msg) {
  try { window.ReactNativeWebView?.postMessage(JSON.stringify(msg)); } catch { /* ignore */ }
}

function showToast(msg, ms = 2400) {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function isEditable(el) {
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

function buildStaticUI() {
  // Dock 图标 + 标签
  const dock = $('#dock');
  dock.innerHTML = DOCK.map(([key, label, title]) =>
    `<button type="button" data-action="${key}" title="${title}" aria-label="${label}：${title}"${key === 'star' || key === 'snow' ? ' aria-pressed="false"' : ''}><span class="dock-ico">${icon(key)}</span><span class="dock-label">${label}</span><i class="dock-dot"></i></button>`
  ).join('');
  // 祝福语：按素材①的层级：英文花体 → TO → 问候 → 正文 → 结语
  $('#blessTo').textContent = COPY.to;
  $('#blessGreet').innerHTML = `<span class="greet-star">✦</span>${COPY.greet}<span class="greet-star">✦</span>`;
  $('#blessVerse').innerHTML = COPY.verse.map((line, i) => `<p class="verse-line" style="--i:${i}"><span>${line}</span></p>`).join('');
  $('#blessClosing').textContent = COPY.closing;
  const foot = $('#blessing .bless-foot');
  if (foot) foot.innerHTML = '<span>2026 · 十二月</span><i></i><span>Ikson · Christmas</span><i></i><span>为可可老师 · 徐可点亮</span>';
  // 代码诗：每行一个 span，供打字机逐字更新
  $('#codeLines').innerHTML = CODE_LINES.map((line, i) =>
    `<div class="code-line ${line.c}" data-line="${i}"><span class="ln">${pad2(i + 1)}</span><span class="code-text"></span></div>`
  ).join('');
}

function buildGate() {
  $('#gate .gate-inner')?.classList.add('ready');
}

function updateTopbar() {
  $('#qualityBtn').textContent = `画质 · ${QUALITY[config.quality]?.label || '均衡'}`;
  const music = $('#musicBtn');
  music.classList.toggle('paused', !audio.playing);
  $('#musicLabel').textContent = audio.playing ? audio.trackName : '点击开启 BGM';
  document.documentElement.style.setProperty('--volume', String(config.volume));
}

function setAudioPlaying(playing) {
  const next = !!playing;
  if (next === audio.playing) return;
  audio.playing = next;
  const music = $('#musicBtn');
  music?.classList.toggle('paused', !next);
  $('#musicLabel').textContent = next ? audio.trackName : (audio.error ? 'BGM 暂不可用' : '点击开启 BGM');
  setStatus();
}

function setStatus() {
  if (!state) return;
  let label = '';
  if (state.mode === 'intro') label = `开场 · ${INTRO.beats[Math.max(0, introStepLast)]?.name || '星种'}`;
  else if (state.mode === 'star') label = '星光漂浮模式';
  else if (panelName === 'gallery') label = `回忆相册 · ${state.cards.length} 张`;
  else if (panelName === 'card') label = '电子贺卡工坊';
  else if (panelName === 'wish') label = '许愿池 · 挂一颗星';
  else if (panelName === 'settings') label = '圣诞工坊 · 设置';
  else label = '圣诞树已点亮';
  const el = $('#statusText'); if (el && el.textContent !== label) el.textContent = label;
  const chip = $('#statusChip'); chip?.classList.toggle('star', state.mode === 'star');
}

const BGM_DB = 'keke-xmas-bgm';
const BGM_STORE = 'tracks';
const BGM_MAX_BYTES = 20 * 1024 * 1024;

function bgmDefaultSrc() {
  return (typeof window !== 'undefined' && window.__XMAS_ASSETS__?.bgm) || './audio/bgm.mp3';
}

function openBgmDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const req = indexedDB.open(BGM_DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(BGM_STORE)) req.result.createObjectStore(BGM_STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
  });
}

async function idbBgm(mode, value) {
  const db = await openBgmDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BGM_STORE, mode);
    const store = tx.objectStore(BGM_STORE);
    const req = mode === 'readonly' ? store.get('custom') : (value ? store.put(value, 'custom') : store.delete('custom'));
    req.onsuccess = () => { resolve(req.result); try { db.close(); } catch { /* ignore */ } };
    req.onerror = () => { reject(req.error || new Error('indexedDB transaction failed')); try { db.close(); } catch { /* ignore */ } };
  });
}

function setTrackName(name) {
  audio.trackName = String(name || TRACK_TITLE).slice(0, 60);
  updateTopbar();
  const label = $('#trackTitle'); if (label) label.textContent = audio.trackName;
}

function markBgmCustom(custom) {
  audio.custom = !!custom;
  const btn = $('#panel [data-act="resetBgm"]'); if (btn) btn.disabled = !audio.custom && !isNative();
}

async function applyStoredWebBgm() {
  if (isNative() || audio.custom) return;
  try {
    const saved = await idbBgm('readonly');
    if (!saved || !saved.dataUrl || audio.custom) return;
    audio.el.src = saved.dataUrl; audio.el.load();
    setTrackName(saved.name || '我的圣诞歌');
    markBgmCustom(true);
    if (panelName === 'settings') renderPanel();
    if (audio.playing && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  } catch { /* 无痕模式或存储被禁用：仅本次会话可用 */ }
}

async function handleBgmFile(file) {
  if (!file) return;
  const looksAudio = (file.type && file.type.startsWith('audio/')) || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(file.name || '');
  if (!looksAudio) { showToast('请选择音频文件（mp3 / m4a / wav）'); return; }
  if (file.size > BGM_MAX_BYTES) { showToast('这首歌超过 20 MB，换一首小一点的吧'); return; }
  if (isNative()) { nativePost({ type: 'audio:replace', dataUrl: '', name: file.name || '我的圣诞歌' }); return; }
  try {
    showToast('正在把这首歌装进八音盒…', 1500);
    const dataUrl = await fileToDataUrl(file);
    audio.el.src = dataUrl; audio.el.load();
    setTrackName(file.name || '我的圣诞歌');
    markBgmCustom(true);
    try { await idbBgm('readwrite', { dataUrl, name: audio.trackName }); } catch { showToast('歌曲已生效，但当前浏览器不允许长期保存，下次需重新选择'); }
    startBgm(true);
    if (panelName === 'settings') renderPanel();
    showToast(`已换成「${audio.trackName}」♫`);
  } catch { showToast('这首歌读取失败，换一首 mp3 / m4a 试试'); }
}

async function resetWebBgm() {
  if (!audio.el) return;
  try { await idbBgm('readwrite', null); } catch { /* ignore */ }
  audio.custom = false;
  audio.el.src = bgmDefaultSrc(); audio.el.load();
  audio.error = false;
  setTrackName(TRACK_TITLE);
  markBgmCustom(false);
  startBgm(true);
  if (panelName === 'settings') renderPanel();
  showToast('已恢复默认 BGM · Ikson - Christmas');
}

function initAudio() {
  audio.volume = config.volume;
  if (isNative()) {
    window.addEventListener('zz-native', ev => {
      const msg = ev.detail || {};
      if (msg.type === 'audio:state') {
        if (msg.trackName) setTrackName(msg.trackName);
        audio.error = !!msg.error;
        setAudioPlaying(!!msg.playing);
        updateTopbar();
        if (msg.error) showToast(msg.message || 'BGM 加载失败：请确认原生壳已打包 audio/bgm.mp3');
      } else if (msg.type === 'audio:meta' || msg.type === 'audio:picked') {
        if (msg.trackName) setTrackName(msg.trackName);
        markBgmCustom(!!msg.custom);
        audio.error = false;
        updateTopbar();
        if (panelName === 'settings') renderPanel();
        if (msg.type === 'audio:picked') showToast(`已换成「${audio.trackName}」♫`);
        if (msg.type === 'audio:meta' && msg.custom) showToast(`正在播放你选的歌：${audio.trackName}`, 1800);
      } else if (msg.type === 'toast' && msg.message) showToast(String(msg.message));
      else if (msg.type === 'hand:permission') {
        const done = handPermissionResolve; handPermissionResolve = null;
        if (done) done(!!msg.granted);
        if (!msg.granted) showToast(msg.message || '需要允许相机权限，才能开启手势互动', 3200);
      } else if (msg.type === 'hand:suspend') { stopHand(true); }
      else if (msg.type === 'share:result') {
        cardBusy = false;
        const btn = $('#cardSave');
        if (btn) { btn.disabled = false; btn.textContent = '保存 / 分享贺卡'; }
        showToast(msg.ok ? '贺卡已准备好，去分享面板里保存或发送给她吧' : (msg.message || '保存未完成'), 3400);
      }
    });
    nativePost({ type: 'audio:meta' });
    return;
  }
  try {
    const el = new Audio(bgmDefaultSrc());
    el.loop = true; el.preload = 'auto'; el.volume = config.volume;
    el.addEventListener('playing', () => { setAudioPlaying(true); audio.error = false; });
    el.addEventListener('pause', () => setAudioPlaying(false));
    el.addEventListener('error', () => { audio.error = true; setAudioPlaying(false); showToast('背景音乐加载失败：请检查 audio/bgm.mp3 是否完整'); });
    audio.el = el;
  } catch (e) { audio.error = true; }
  applyStoredWebBgm();
}

function connectAnalyser() {
  if (isNative() || audio.analyser || !audio.el) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = audio.ctx || new Ctx();
    const src = audio.ctx.createMediaElementSource(audio.el);
    const an = audio.ctx.createAnalyser();
    an.fftSize = 64; an.smoothingTimeConstant = 0.82;
    src.connect(an); an.connect(audio.ctx.destination);
    audio.analyser = an; audio.freq = new Uint8Array(an.frequencyBinCount);
  } catch (e) { audio.analyser = null; }
}

function startBgm(restart = true) {
  if (isNative()) {
    nativePost({ type: 'audio:play', volume: config.volume, restart });
    return;
  }
  if (!audio.el) return;
  try {
    connectAnalyser();
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    if (restart) audio.el.currentTime = 0;
    audio.el.volume = config.volume;
    const p = audio.el.play();
    if (p && p.catch) p.catch(() => {
      if (!audio.error) { setAudioPlaying(false); showToast('点一下右上角 ♪ 即可开启背景音乐'); }
    });
  } catch (e) { /* 静音降级，不阻塞入场 */ }
}

function toggleMusic() {
  if (audio.playing) {
    if (isNative()) nativePost({ type: 'audio:pause' });
    else audio.el?.pause();
  } else {
    if (isNative()) nativePost({ type: 'audio:play', volume: config.volume, restart: false });
    else startBgm(false);
  }
}

function applyConfig(key, value, { silent = false, persist = true } = {}) {
  if (key in CONFIG_RANGES) {
    const r = CONFIG_RANGES[key];
    value = clamp(Number(value), r.min, r.max);
    if (!Number.isFinite(value)) return;
    value = Math.round(value / r.step) * r.step;
  }
  config[key] = value;
  if (persist) saveConfig(config);
  if (key === 'volume') {
    audio.volume = value;
    if (audio.el) audio.el.volume = value;
    if (isNative()) nativePost({ type: 'audio:volume', volume: value });
    document.documentElement.style.setProperty('--volume', String(value));
  }
  if (key === 'quality') {
    stage?.setQuality(value); saveQuality(value);
  }
  if (!silent) updateTopbar();
}

function changeQuality(name, manual = false) {
  if (!QUALITY[name]) return;
  const same = config.quality === name && stage.quality === name;
  if (manual) { config.autoQuality = false; }
  if (!same) {
    config.quality = name;
    stage.setQuality(name);
    saveQuality(name);
  }
  saveConfig(config);
  lowStreak = 0; nextAutoAt = (performance.now() / 1000) + 4;
  updateTopbar(); updateQualityControls();
  if (manual) showToast(`画质 · ${QUALITY[name].label}（已关闭自动调节）`);
}

function updateQualityControls() {
  $$('#panel [data-quality]').forEach(b => b.classList.toggle('on', b.dataset.quality === config.quality));
  const auto = $('#panel [data-cfg="autoQuality"]'); if (auto) auto.checked = !!config.autoQuality;
}

function cycleQuality() {
  const order = ['smooth', 'balanced', 'high'];
  const idx = order.indexOf(config.quality);
  changeQuality(order[(idx + 1) % order.length], true);
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }

function dockSync() {
  $$('#dock button').forEach(b => {
    b.classList.remove('panel-on');
    const a = b.dataset.action;
    if (a === 'snow') b.setAttribute('aria-pressed', String(!!state.weather));
    if (a === 'star') b.setAttribute('aria-pressed', String(state.mode === 'star'));
    b.classList.toggle('active', (a === 'snow' && state.weather) || (a === 'star' && state.mode === 'star'));
  });
  if (panelName) {
    const btn = $(`#dock button[data-action="${panelName}"]`);
    if (btn) btn.classList.add('panel-on');
  }
}

function updateSleighUi(now, force = false) {
  const btn = $('#dock button[data-action="sleigh"]'); if (!btn) return;
  if (sleighCooldown > 0) {
    sleighLeft = Math.max(0, sleighCooldown - now);
    if (sleighLeft <= 0) {
      sleighCooldown = 0; sleighLeft = 0; btn.disabled = false; btn.classList.remove('cooling');
      btn.querySelector('.dock-label').textContent = '雪橇'; sleighUiState = -1; sleighDoneToast = true;
      return;
    }
    btn.disabled = true; btn.classList.add('cooling');
    const tenth = Math.ceil(sleighLeft * 10);
    if (force || tenth !== sleighUiState) {
      sleighUiState = tenth;
      btn.querySelector('.dock-label').textContent = `雪橇 ${sleighLeft.toFixed(1)}s`;
      btn.style.setProperty('--cool', `${clamp(1 - sleighLeft / 8, 0, 1) * 100}%`);
    }
  } else if (btn.disabled) {
    btn.disabled = false; btn.classList.remove('cooling'); btn.style.setProperty('--cool', '0%');
    btn.querySelector('.dock-label').textContent = '雪橇'; sleighUiState = -1;
  }
}

// ───────────────────────── 开场 / 祝福 / 代码诗 ─────────────────────────
function setGate(open) {
  gateOpen = open;
  $('#app').dataset.mode = open ? 'gate' : (state.mode === 'intro' ? 'intro' : 'stage');
  $('#gate').setAttribute('aria-hidden', String(!open));
}

// 距下一个 12 月 25 日 00:00 的倒计时：与参考仓库同一语义，跨年后自动指向下一年。
function updateCountdown() {
  const now = new Date();
  let target = new Date(now.getFullYear(), 11, 25, 0, 0, 0);
  if (now.getTime() >= new Date(now.getFullYear(), 11, 26, 0, 0, 0).getTime()) {
    target = new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0);
  }
  const diff = Math.max(0, target.getTime() - now.getTime());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const longEl = $('#countdownLong'), shortEl = $('#countdownShort');
  if (longEl) longEl.textContent = `距离圣诞 ${d} 天 ${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  if (shortEl) shortEl.textContent = `圣诞 ${d} 天`;
  const chip = $('#countdownChip');
  if (chip) chip.title = d === 0 ? '圣诞快乐！今天是圣诞节' : `距离下一个圣诞还有 ${d} 天 ${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

function enterExperience() {
  if (!gateOpen) return;
  setGate(false);
  startIntro(performance.now() / 1000);
}

function startIntro(now) {
  state.mode = 'intro';
  state.introTime = 0;
  introClock = 0; typedLast = -1; introStepLast = -1; introT = 0;
  codeEnded = false; blessAllIn = false;
  introWallStart = now;
  $('#app').dataset.mode = 'intro';
  resetBlessingIn();
  $('#codePanel').classList.remove('show');
  $('#introCaption').classList.remove('in');
  $('#skipBtn').classList.remove('in');
  setTimeout(() => { if (state.mode === 'intro') { $('#introCaption').classList.add('in'); $('#skipBtn').classList.add('in'); } }, 350);
  // 开场第一次需要用户手势：这里由点击「拆礼物」触发；重播时同样允许直接播放。
  startBgm(true);
  setStatus();
  stage?.clearFireworks(true);
}

function resetBlessingIn() {
  $$('#blessing [data-reveal]').forEach(el => el.classList.remove('in'));
}

function prepareBlessingDom() {
  // 统一给各层挂上 data-reveal，便于按节拍逐层出现
  $('#blessing').querySelectorAll('.bless-en,.bless-to,.bless-greet,.bless-verse,.bless-closing,.bless-foot').forEach((el, i) => {
    if (el.id === 'blessVerse') el.querySelectorAll('.verse-line').forEach((p, j) => { p.dataset.reveal = 'verse'; p.dataset.delay = String(0.82 + j * 0.22); });
    else { el.dataset.reveal = i < 3 ? 'head' : 'tail'; el.dataset.delay = String([0.05, 0.28, 0.5, 0, 1.55, 2.0][i] ?? 0); }
  });
}

function updateIntro(t) {
  introT = t;
  // 节拍：caption / 进度条
  let step = 0;
  for (let i = 0; i < INTRO.beats.length; i++) if (t >= INTRO.beats[i].at) step = i;
  if (step !== introStepLast) {
    introStepLast = step;
    $('#introStepNo').textContent = pad2(step + 1);
    $('#introStepName').textContent = INTRO.beats[step].name;
    $('#introStepDesc').textContent = BEAT_DESC[INTRO.beats[step].name] || '';
    setStatus();
    if (step > 0 && !reducedMotion) $('#introCaption').classList.remove('pulse'); void $('#introStepName').offsetWidth; $('#introCaption').classList.add('pulse');
  }
  const p = clamp(t / INTRO.duration, 0, 1);
  $('#introProgressFill').style.width = `${(p * 100).toFixed(1)}%`;
  // 代码诗逐字出现
  const total = CODE_LINES.reduce((a, l) => a + l.t.length, 0);
  const ck = clamp((t - INTRO.codeStart) / (INTRO.codeDone - INTRO.codeStart), 0, 1);
  const typed = Math.floor(ck * ck * (3 - 2 * ck) * total);
  if (typed !== typedLast) {
    typedLast = typed;
    let left = typed, lineIdx = 0;
    $$('#codeLines .code-line').forEach((row, i) => {
      const text = CODE_LINES[i].t, take = Math.max(0, Math.min(text.length, left));
      left -= take; row.querySelector('.code-text').textContent = text.slice(0, take);
      row.classList.toggle('typing', take > 0 && take < text.length);
      if (take > 0) lineIdx = i;
    });
    const panel = $('#codePanel'); panel.classList.toggle('show', typed > 0);
    const curRow = panel.querySelector(`.code-line[data-line="${lineIdx}"]`);
    const cur = panel.querySelector('.code-cursor');
    if (cur && curRow) { cur.style.top = `${curRow.offsetTop + curRow.offsetHeight - 7}px`; cur.style.opacity = ck < 1 ? '1' : '0'; }
  }
  if (!codeEnded && t >= INTRO.codeDone) { codeEnded = true; $('#codePanel').classList.add('done'); }
  // 祝福语按层级逐条亮起
  if (t >= INTRO.blessStart) {
    const b = t - INTRO.blessStart;
    $$('#blessing [data-reveal]').forEach(el => {
      const delay = Number(el.dataset.delay || 0);
      if (b >= delay) el.classList.add('in');
    });
    if (!blessAllIn && t >= INTRO.blessDone) {
      blessAllIn = true;
      $$('#blessing [data-reveal]').forEach(el => el.classList.add('in'));
      $('#codePanel').classList.remove('show');
    }
  }
}

function finishIntro(now, skipped = false) {
  if (state.mode !== 'intro') return;
  state.mode = 'tree';
  state.introTime = 0;
  $('#app').dataset.mode = 'stage';
  $$('#blessing [data-reveal]').forEach(el => el.classList.add('in'));
  $('#codePanel').classList.remove('show');
  $('#introCaption').classList.remove('in');
  $('#skipBtn').classList.remove('in');
  setStatus();
  if (skipped) { stage.spawnFireworks(2); }
  showHints();
  setAudioPlaying(audio.playing);
  if (!skipped) showToast('圣诞树已点亮 · 点点夜空，放一朵烟花');
}

function showHints() {
  const el = $('#hints'); if (!el) return;
  el.classList.add('in'); clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('in'), 12000);
}

function replayIntro() {
  closePanel();
  state.mode = 'intro'; state.introTime = 0; state.weather = false; weatherNow = 0;
  state.charging = false; dragState.charging = false; burstTarget = 0;
  $('#app').dataset.star = '0';
  if (sleighCooldown > 0) { sleighCooldown = 0; sleighLeft = 0; }
  $('#app').dataset.mode = 'intro';
  startIntro(performance.now() / 1000);
  startBgm(true);
  dockSync();
  showToast('开场已重新开始（背景音乐从头播放）');
}

// ───────────────────────── 面板（设置 / 相册 / 许愿 / 贺卡） ─────────────────────────
function panelHeader(title, sub = '') {
  return `<div class="panel-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button type="button" id="panelClose" class="panel-close" aria-label="关闭面板">${icon('close') || '×'}</button></div>`;
}
function rangeRow(cfgKey, label) {
  const r = CONFIG_RANGES[cfgKey];
  const pct = ((config[cfgKey] - r.min) / (r.max - r.min)) * 100;
  return `<label class="range-row"><span class="range-top"><span>${label}</span><output data-for="${cfgKey}">${cfgKey === 'volume' ? Math.round(config[cfgKey] * 100) + '%' : config[cfgKey]}</output></span><input type="range" data-cfg="${cfgKey}" min="${r.min}" max="${r.max}" step="${r.step}" value="${config[cfgKey]}" style="--val:${pct.toFixed(1)}%" aria-label="${label}"></label>`;
}
function colorRow(cfgKey, label) {
  return `<label class="color-row"><input type="color" data-cfg="${cfgKey}" value="${escapeHtml(config[cfgKey])}" aria-label="${label}"><span>${label}</span><code>${escapeHtml(config[cfgKey])}</code></label>`;
}

function renderPanel() {
  const panel = $('#panel');
  if (!panelName) { panel.classList.add('hidden'); panel.innerHTML = ''; return; }
  panel.classList.remove('hidden'); panel.dataset.panel = panelName;
  if (panelName === 'settings') {
    panel.innerHTML = panelHeader('圣诞工坊', '把属于你们的这一棵，调成最喜欢的样子') + `<div class="panel-body">
      <section><h3><i>01</i> 画质与流畅度</h3>
        <div class="seg" role="group" aria-label="画质档位">${['smooth', 'balanced', 'high'].map(k => `<button type="button" data-quality="${k}" class="${config.quality === k ? 'on' : ''}"><b>${QUALITY[k].label}</b><small>${k === 'smooth' ? '省电 · 老机型' : k === 'balanced' ? '推荐 · 大多数设备' : '高清 · 旗舰机型'}</small></button>`).join('')}</div>
        <label class="switch-row"><span><b>自动流畅</b><small>帧率不足时自动降一档，优先保证不卡顿</small></span><input type="checkbox" data-cfg="autoQuality" ${config.autoQuality ? 'checked' : ''}></label>
      </section>
      <section><h3><i>02</i> 粒子与礼物</h3>${rangeRow('particleCount', '树体粒子密度')}${rangeRow('boxCount', '礼物盒数量')}${rangeRow('bellCount', '彩球 / 铃铛数量')}</section>
      <section><h3><i>03</i> 配色</h3><div class="color-grid">${colorRow('primary', '主色 · 薄荷绿')}${colorRow('accent', '辅色 · 深林绿')}${colorRow('boxColor1', '礼盒主色')}${colorRow('boxColor2', '礼盒辅色')}${colorRow('bellColor', '彩球 / 铃铛')}</div></section>
      <section><h3><i>04</i> 声音</h3>${rangeRow('volume', 'BGM 音量')}<div class="info-row"><span class="now-dot"></span><span><b id="trackTitle">${escapeHtml(audio.trackName)}</b><small>${audio.custom ? '你选择的本地音乐 · 仅保存在这台设备' : '内置 Ikson · Christmas · 可循环播放，也可换成你们喜欢的歌'}</small></span></div><div class="bgm-row"><input type="file" id="bgmInput" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac" hidden><button type="button" class="btn ghost small" data-act="pickBgm">♫ 更换本地 BGM</button><button type="button" class="btn ghost small" data-act="resetBgm" ${audio.custom || isNative() ? '' : 'disabled'}>恢复默认</button></div><p class="panel-note">支持 mp3 / m4a / wav，不超过 20 MB；只在你的手机上播放，不会上传到任何服务器。</p></section>
      <div class="panel-actions"><button type="button" class="btn ghost" data-act="replay">重播开场</button><button type="button" class="btn ghost" data-act="resetColors">重置配色</button><button type="button" class="btn danger" data-act="resetAll">恢复默认</button></div>
      <p class="panel-note">小提示：不同手机的 WebView 性能不同，建议横屏使用；卡顿时先切「流畅」档。</p>
    </div>`;
  } else if (panelName === 'gallery') {
    panel.innerHTML = panelHeader('回忆相册', `把你们的照片挂到圣诞树旁 · 已放 ${state.cards.length} / 12 张`) + `<div class="panel-body"><div class="gallery-tools"><label class="upload-btn">＋ 上传照片<input type="file" id="photoInput" accept="image/*" multiple hidden></label><button type="button" class="btn ghost small" data-act="deletePhoto" ${state.focusCard < 0 ? 'disabled' : ''}>移出当前</button></div><p class="panel-note">照片只保存在这台设备上，不会上传。内置的八张是占位卡，换成你们的合照会更好看。</p><div class="photo-grid" id="photoGrid"></div><div class="panel-actions"><button type="button" class="btn primary" data-act="closePanel">回到圣诞树</button></div></div>`;
    const grid = $('#photoGrid'); if (!grid) return;
    state.cards.forEach((item, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'photo-tile' + (state.focusCard === i ? ' selected' : '');
      b.dataset.index = String(i); b.setAttribute('aria-label', `${item.title} ${item.date}`);
      b.style.setProperty('--bg', item.bg); b.style.setProperty('--fg', item.fg);
      const art = document.createElement('span'); art.className = 'photo-art';
      if (item.uri) { const img = document.createElement('img'); img.src = item.uri; img.alt = item.title; img.loading = 'lazy'; art.appendChild(img); }
      else { art.innerHTML = `<span class="ph-star">✦</span><span class="ph-tree">${icon('tree') || icon('star')}</span><span class="ph-title">${escapeHtml(item.title)}</span>`; }
      const meta = document.createElement('span'); meta.className = 'photo-meta'; meta.innerHTML = `<b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.date)}</small>`;
      b.append(art, meta); grid.appendChild(b);
    });
    if (!state.cards.length) grid.innerHTML = '<p class="empty-note">相册空空的，上传第一张照片吧。</p>';
  } else if (panelName === 'card') {
    panel.innerHTML = panelHeader('电子贺卡', '一张竖版贺卡 · 可以长按保存或分享给她') + `<div class="panel-body card-panel"><div class="card-stage" id="cardStage"><span class="card-loading">正在把星河装进卡片…</span></div><div class="panel-actions"><button type="button" class="btn primary" id="cardSave" disabled>保存 / 分享贺卡</button><button type="button" class="btn ghost" data-act="regenCard">再调一下</button></div><p class="panel-note" id="cardHint">贺卡包含「可可老师 · 徐可」的专属祝福、薄荷粒子树与手写 Merry Christmas；画质与主界面设置无关。</p></div>`;
    drawCardPanel();
  } else if (panelName === 'wish') {
    const recent = wishes.slice(0, 6);
    panel.innerHTML = panelHeader('许愿池', '把愿望写下来，它会变成挂在树梢的星') + `<div class="panel-body"><div class="wish-field"><textarea id="wishInput" maxlength="24" rows="2" placeholder="比如：愿今年所有的遗憾，都是明年惊喜的铺垫" aria-label="写下你的圣诞愿望"></textarea><span id="wishCount">0 / 24</span></div><div class="quick-wishes">${QUICK_WISHES.map(w => `<button type="button" class="chip" data-quick="${escapeHtml(w)}">${escapeHtml(w)}</button>`).join('')}</div><div class="panel-actions"><button type="button" class="btn primary" id="wishSubmit" data-act="submitWish">挂上圣诞树 ✦</button></div><p class="panel-note">愿望只保存在本机，最多展示最近 6 条；最长 24 个字。</p>${recent.length ? `<div class="recent-wishes"><h3>最近挂上的愿望</h3>${recent.map(w => `<p><span>✦</span>${escapeHtml(w)}</p>`).join('')}</div>` : ''}</div>`;
    bindWishInput();
  }
}

async function drawCardPanel() {
  if (cardBusy) return; cardBusy = true;
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const { dataUrl } = renderGreetingCard(cardSeed++);
    cardDataUrl = dataUrl;
    if (panelName !== 'card') return;
    const holder = $('#cardStage');
    if (holder) { holder.innerHTML = ''; const img = document.createElement('img'); img.src = dataUrl; img.alt = '可可老师的圣诞贺卡'; img.draggable = false; holder.appendChild(img); }
    const save = $('#cardSave'); if (save) { save.disabled = false; save.dataset.ready = '1'; }
  } catch (e) {
    if (panelName === 'card') { const holder = $('#cardStage'); if (holder) holder.innerHTML = '<span class="card-loading">贺卡生成失败，请重试</span>'; showToast('贺卡生成失败，请重试'); }
  } finally { cardBusy = false; }
}

function openPanel(name) {
  if (!['settings', 'gallery', 'wish', 'card'].includes(name)) return;
  panelName = name;
  state.panelOpen = true; state.galleryOpen = name === 'gallery';
  if (name === 'gallery') { if (state.focusCard < 0 || state.focusCard >= state.cards.length) state.focusCard = state.cards.length ? 0 : -1; stage?.resetOrbit(); }
  else state.focusCard = -1;
  $('#app').classList.add('panel-open'); $('#app').classList.toggle('gallery-open', state.galleryOpen);
  if (name === 'card') cardSeed = 1;
  renderPanel(); dockSync(); setStatus();
  $('#panel').classList.add('opening'); setTimeout(() => $('#panel')?.classList.remove('opening'), 30);
}

function closePanel() {
  if (!panelName) return;
  panelName = null; state.panelOpen = false; state.galleryOpen = false; state.focusCard = -1;
  $('#app').classList.remove('panel-open', 'gallery-open');
  const panel = $('#panel'); panel.classList.add('hidden'); panel.innerHTML = ''; panel.removeAttribute('data-panel');
  cardDataUrl = '';
  dockSync(); setStatus();
}

function selectPhoto(index, fromCard = false) {
  if (!state.cards.length) return;
  state.focusCard = clamp(index, 0, state.cards.length - 1);
  if (panelName === 'gallery') {
    if (stage) stage.resetOrbit();
    $$('#photoGrid .photo-tile').forEach((el, i) => el.classList.toggle('selected', i === state.focusCard));
    const del = $('#panel [data-act="deletePhoto"]'); if (del) del.disabled = false;
  }
  setStatus();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result)); fr.onerror = () => reject(new Error('read failed'));
    fr.readAsDataURL(file);
  });
}
async function compressPhoto(file) {
  const dataUrl = await fileToDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1280, scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale)); c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
      const g = c.getContext('2d'); g.fillStyle = '#06322b'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      try { resolve(c.toDataURL('image/jpeg', 0.82)); } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('decode failed'));
    img.src = dataUrl;
  });
}
async function handlePhotoFiles(files) {
  const list = Array.from(files || []).slice(0, 12);
  if (!list.length) return;
  const room = 12 - state.cards.length;
  if (room <= 0) { showToast('相册最多放 12 张，先移出一张吧'); return; }
  const accepted = list.slice(0, room);
  showToast(`正在整理 ${accepted.length} 张照片…`, 1500);
  let firstNew = state.cards.length, added = 0;
  for (const file of accepted) {
    if (!file.type.startsWith('image/')) continue;
    try {
      const uri = await compressPhoto(file);
      const [bg, fg] = CARD_PALETTE[Math.floor(Math.random() * CARD_PALETTE.length)];
      const name = (file.name || '回忆').replace(/\.[^.]+$/, '').slice(0, 8) || '回忆';
      const d = new Date();
      state.cards.push({ key: newKey('p'), title: name, date: `${pad2(d.getMonth() + 1)} · ${pad2(d.getDate())}`, bg, fg, uri });
      added++;
    } catch (e) { showToast(`「${file.name || '这张照片'}」格式暂不支持，换 JPG/PNG 试试`); }
  }
  if (!added) return;
  album = state.cards;
  stage.setPhotos(state.cards);
  await saveAlbum(state.cards);
  state.focusCard = Math.min(firstNew, state.cards.length - 1);
  if (panelName === 'gallery') renderPanel();
  setStatus();
  showToast(`已放进相册 · 共 ${state.cards.length} 张，点一下照片贴在树旁`);
}
async function deleteSelectedPhoto() {
  if (state.focusCard < 0 || state.focusCard >= state.cards.length) return;
  const [removed] = state.cards.splice(state.focusCard, 1);
  state.focusCard = state.cards.length ? Math.min(state.focusCard, state.cards.length - 1) : -1;
  album = state.cards;
  stage.setPhotos(state.cards);
  await saveAlbum(state.cards);
  renderPanel(); setStatus();
  showToast(`「${removed?.title || '照片'}」已移出相册`);
}

function bindWishInput() {
  const input = $('#wishInput'), count = $('#wishCount');
  const sync = () => { if (count) count.textContent = `${input.value.length} / 24`; };
  input?.addEventListener('input', sync);
  $$('#panel [data-quick]').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.quick; sync(); input.focus(); }));
}

function submitWish() {
  const input = $('#wishInput'); if (!input) return;
  const text = input.value.trim().slice(0, 24);
  if (!text) { showToast('先写下一句愿望吧，哪怕只有四个字'); input.focus(); return; }
  wishes = [text, ...wishes.filter(w => w !== text)].slice(0, 20);
  saveWishes(wishes);
  const now = performance.now() / 1000;
  closePanel();
  stage.triggerWish(text, now);
  const layer = $('#wishFloat'); layer.textContent = text; layer.classList.remove('in'); void layer.offsetWidth; layer.classList.add('in');
  clearTimeout(wishFadeTimer); wishFadeTimer = setTimeout(() => layer.classList.remove('in'), 4600);
  showToast('愿望已挂上树梢 ✦');
}

function saveCard() {
  if (!cardDataUrl) { showToast('贺卡还没画好，稍等一下'); return; }
  if (isNative()) {
    cardBusy = true;
    const btn = $('#cardSave');
    if (btn) { btn.disabled = true; btn.textContent = '正在准备贺卡…'; }
    nativePost({ type: 'saveCard', dataUrl: cardDataUrl, filename: '可可老师的圣诞贺卡.png' });
    return;
  }
  try {
    const a = document.createElement('a'); a.href = cardDataUrl; a.download = '可可老师的圣诞贺卡.png';
    document.body.appendChild(a); a.click(); a.remove();
    showToast('贺卡已保存到下载目录，也可以分享给她');
  } catch (e) { showToast('保存失败：请长按贺卡图片另存为'); }
}

function handlePanelClick(ev) {
  const t = ev.target instanceof Element ? ev.target : null; if (!t) return;
  const closeBtn = t.closest('#panelClose'); if (closeBtn) { closePanel(); return; }
  const saveBtn = t.closest('#cardSave'); if (saveBtn) { if (!saveBtn.disabled) saveCard(); return; }
  const qBtn = t.closest('[data-quality]'); if (qBtn) { changeQuality(qBtn.dataset.quality, true); return; }
  const tile = t.closest('.photo-tile'); if (tile) { selectPhoto(Number(tile.dataset.index)); return; }
  const act = t.closest('[data-act]')?.dataset.act; if (!act) return;
  if (act === 'closePanel') closePanel();
  else if (act === 'replay') replayIntro();
  else if (act === 'resetColors') {
    for (const k of ['primary', 'accent', 'boxColor1', 'boxColor2', 'bellColor']) applyConfig(k, DEFAULT_CONFIG[k], { silent: true });
    updateTopbar(); renderPanel(); showToast('配色已恢复为薄荷星河');
  } else if (act === 'resetAll') {
    const q = DEFAULT_CONFIG.quality; config = { ...DEFAULT_CONFIG };
    audio.volume = config.volume;
    stage.setQuality(q); saveQuality(q); saveConfig(config); updateTopbar(); renderPanel(); showToast('已恢复全部默认设置');
  } else if (act === 'regenCard') { cardSeed++; drawCardPanel(); }
  else if (act === 'submitWish') submitWish();
  else if (act === 'deletePhoto') deleteSelectedPhoto();
  else if (act === 'pickBgm') {
    if (isNative()) nativePost({ type: 'audio:pick' });
    else { showToast('从手机里选一首你们喜欢的歌吧 ♫', 1600); $('#bgmInput')?.click(); }
  } else if (act === 'resetBgm') {
    if (isNative()) nativePost({ type: 'audio:reset' });
    else resetWebBgm();
  }
}

function handlePanelInput(ev) {
  const t = ev.target; if (!(t instanceof Element)) return;
  const cfgKey = t.dataset?.cfg; if (!cfgKey) return;
  if (t.type === 'checkbox') { applyConfig(cfgKey, t.checked); return; }
  if (t.type === 'range') {
    const v = Number(t.value);
    applyConfig(cfgKey, v);
    const out = $(`#panel output[data-for="${cfgKey}"]`);
    if (out) out.textContent = cfgKey === 'volume' ? `${Math.round(v * 100)}%` : String(config[cfgKey]);
    const row = t.closest('.range-row'); if (row) { t.style.setProperty('--val', `${((v - Number(t.min)) / (Number(t.max) - Number(t.min))) * 100}%`); }
    return;
  }
  applyConfig(cfgKey, t.value);
  const code = t.closest('.color-row')?.querySelector('code'); if (code) code.textContent = t.value;
}

function handlePanelChange(ev) {
  const t = ev.target;
  if (t && t.id === 'photoInput') { handlePhotoFiles(t.files); t.value = ''; }
  else if (t && t.id === 'bgmInput') { const file = t.files && t.files[0]; t.value = ''; handleBgmFile(file); }
}

// ───────────────────────── 画布指针 / 手势 ─────────────────────────
function canvasPoint(ev) {
  const r = $('#scene').getBoundingClientRect();
  return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
}
function skyPoint(ev) {
  const r = $('#scene').getBoundingClientRect();
  const p = canvasPoint(ev);
  return { nx: p.x * 2 - 1, ny: -(p.y * 2 - 1), x: ev.clientX, y: ev.clientY };
}
function cancelCharge() {
  dragState.charging = false; state.charging = false; burstTarget = 0;
  $('#chargeRing')?.classList.remove('on');
}
function cancelOrbitDrag() {
  if (dragState.drag) { dragState.drag.orbiting = false; dragState.drag.moved = true; }
  cancelCharge();
}
function onPointerDown(ev) {
  if (state.mode === 'intro' && !gateOpen) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  const canvas = $('#scene'); try { canvas.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
  const p = skyPoint(ev);
  dragState.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (dragState.pointers.size === 1) {
    dragState.primary = ev.pointerId;
    dragState.drag = { id: ev.pointerId, startX: ev.clientX, startY: ev.clientY, lastX: ev.clientX, lastY: ev.clientY, t0: performance.now() / 1000, orbiting: false, moved: false };
  } else if (dragState.pointers.size === 2) {
    cancelOrbitDrag();
    if (dragState.drag) dragState.drag.moved = true;
    const pts = Array.from(dragState.pointers.values());
    dragState.pinch = { d0: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2 };
  }
}
function onPointerMove(ev) {
  const ptr = dragState.pointers.get(ev.pointerId);
  if (!ptr) return;
  const dx = ev.clientX - ptr.x, dy = ev.clientY - ptr.y;
  ptr.x = ev.clientX; ptr.y = ev.clientY;
  if (dragState.pointers.size >= 2 && dragState.pinch) {
    const pts = Array.from(dragState.pointers.values());
    if (pts.length >= 2) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      const ratio = clamp(d / dragState.pinch.d0, 0.5, 2);
      if (Math.abs(ratio - 1) > 0.01 || Math.hypot(mx - dragState.pinch.mx, my - dragState.pinch.my) > 1) stage?.zoomBy(ratio);
      stage?.orbitBy((mx - dragState.pinch.mx) * 0.8, (my - dragState.pinch.my) * 0.8);
      dragState.pinch.d0 = d; dragState.pinch.mx = mx; dragState.pinch.my = my;
    }
    return;
  }
  const drag = dragState.drag; if (!drag || drag.id !== ev.pointerId) return;
  if (dragState.charging) return;
  const moved = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
  const held = performance.now() / 1000 - drag.t0;
  if (!drag.orbiting && moved > 9 && held < 0.42) { drag.orbiting = true; drag.moved = true; $('#scene').classList.add('orbiting'); }
  if (drag.orbiting) { stage?.orbitBy(dx, dy); drag.lastX = ev.clientX; drag.lastY = ev.clientY; drag.moved = true; }
}
function endPointer(ev, cancelled = false) {
  dragState.pointers.delete(ev.pointerId);
  if (dragState.pointers.size < 2) dragState.pinch = null;
  const drag = dragState.drag;
  if (drag && drag.id === ev.pointerId) {
    const now = performance.now() / 1000;
    if (dragState.charging) {
      const power = clamp(0.2 + (now - dragState.chargeStart) * 0.85 + 0.2, 0, 1);
      const xy = dragState.chargeXY;
      cancelCharge();
      if (!cancelled) {
        const r = $('#scene').getBoundingClientRect();
        const origin = stage?.unprojectSky((xy[0] - r.left) / r.width, (xy[1] - r.top) / r.height);
        stage?.spawnFireworks(power > 0.68 ? 2 : 1, origin);
        showToast(power > 0.68 ? '✦ 满格星爆！' : '✦ 星爆！');
      }
    } else if (!drag.moved && !cancelled && (now - drag.t0) < 0.42) {
      const p = canvasPoint(ev);
      const hit = stage?.pickCard(p.x, p.y);
      if (hit !== undefined && hit >= 0 && state.cards.length) {
        if (panelName !== 'gallery') openPanel('gallery');
        selectPhoto(hit, true);
      } else {
        stage?.spawnFireworks(1, stage.unprojectSky(p.x, p.y));
      }
    }
    $('#scene')?.classList.remove('orbiting');
    dragState.drag = null; dragState.primary = null;
  }
  if (!dragState.drag && dragState.pointers.size === 1) {
    const [id, p] = Array.from(dragState.pointers.entries())[0];
    dragState.primary = id;
    dragState.drag = { id, startX: p.x, startY: p.y, lastX: p.x, lastY: p.y, t0: performance.now() / 1000, orbiting: false, moved: true };
  }
}
function updateCharge(now) {
  const drag = dragState.drag;
  if (drag && !dragState.charging && !drag.orbiting && dragState.pointers.size === 1 && state.mode !== 'intro' && !drag.moved) {
    if (now - drag.t0 >= 0.42) {
      dragState.charging = true; dragState.chargeStart = now; state.charging = true;
      dragState.chargeXY = [drag.startX, drag.startY];
      const ring = $('#chargeRing');
      ring.style.left = `${drag.startX}px`; ring.style.top = `${drag.startY}px`; ring.classList.add('on');
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch { /* ignore */ } }
    }
  }
  if (dragState.charging) {
    const p = clamp(0.2 + (now - dragState.chargeStart) / 0.9, 0.2, 1);
    burstTarget = p;
    if (Math.abs(p - chargeRingPercent) > 0.03) { chargeRingPercent = p; $('#chargeRing')?.style.setProperty('--deg', `${Math.round(p * 360)}deg`); }
    if (chargeRingVisible !== true) chargeRingVisible = true;
  } else {
    burstTarget = 0;
  }
}

function onDockClick(ev) {
  const btn = ev.target instanceof Element ? ev.target.closest('#dock button') : null; if (!btn) return;
  const action = btn.dataset.action, now = performance.now() / 1000;
  if (action === 'firework') { stage.spawnFireworks(4); showToast('✦ 点亮一片薄荷色烟花'); }
  else if (action === 'sleigh') {
    if (sleighCooldown > 0) return;
    sleighCooldown = now + stage.playSleigh(now); sleighDoneToast = false; updateSleighUi(now, true);
    showToast('🛷 雪橇出发！驯鹿正拉着星光划过树顶', 2600);
  } else if (action === 'snow') {
    state.weather = !state.weather; dockSync();
    showToast(state.weather ? '❄ 雪下大了，今夜是薄荷色暴风雪' : '雪小了一些，星光重新露出来');
  } else if (action === 'star') {
    state.mode = state.mode === 'star' ? 'tree' : 'star';
    $('#app').dataset.star = state.mode === 'star' ? '1' : '0';
    dockSync(); setStatus();
    showToast(state.mode === 'star' ? '星光漂浮模式 · 点「星光」可重新聚拢成树' : '星尘已重新聚拢成一棵圣诞树');
  } else if (action === 'wish') { panelName === 'wish' ? closePanel() : openPanel('wish'); }
  else if (action === 'gallery') { panelName === 'gallery' ? closePanel() : openPanel('gallery'); }
  else if (action === 'card') { panelName === 'card' ? closePanel() : openPanel('card'); }
  else if (action === 'settings') { panelName === 'settings' ? closePanel() : openPanel('settings'); }
}

// ───────────────────────── 摄像头手势（MediaPipe，本地推理） ─────────────────────────
function setHandHud(stateName, hint, gestureText) {
  const hud = $('#handHud'); if (!hud) return;
  hud.classList.remove('hidden'); hud.dataset.state = stateName;
  if (hint != null) { const el = $('#handHint'); if (el) el.textContent = hint; }
  if (gestureText != null) { const el = $('#handGesture'); if (el) el.textContent = gestureText; }
}

function requestHandPermission() {
  if (!isNative()) return Promise.resolve(true);
  return new Promise(resolve => {
    let settled = false;
    const done = ok => {
      if (settled) return; settled = true; clearTimeout(timer);
      if (handPermissionResolve === done) handPermissionResolve = null;
      resolve(!!ok);
    };
    const timer = setTimeout(() => done(false), 16000);
    handPermissionResolve = done;
    nativePost({ type: 'hand:permission', requestId: `hand-${Date.now()}` });
  });
}

function hideHandCursor() {
  const cursor = $('#handCursor'); if (!cursor) return;
  cursor.classList.remove('on', 'burst', 'pinch');
}

function clearHandHover() {
  $$('.photo-tile.hand-hover').forEach(el => el.classList.remove('hand-hover'));
  hand.hoverIndex = -1; hand.hoverSince = 0; hand.selecting = false;
}

function onHandStatus(status, message) {
  hand.status = status; hand.hint = message || '';
  if (status === 'idle') {
    if (hand.on) stopHand(true);
    return;
  }
  if (status === 'active') {
    setHandHud('active', message, '寻找手…');
    showToast('✋ 手势互动已开启 · 张开五指或轻轻一捏试试', 2400);
    return;
  }
  if (status === 'error') {
    hand.on = false;
    $('#app')?.classList.remove('hand-on');
    const btn = $('#handBtn'); btn?.classList.remove('on'); btn?.setAttribute('aria-pressed', 'false');
    setHandHud('error', message || '手势开启失败，请重试', '未开启');
    showToast(message || '手势开启失败，请重试', 4200);
    return;
  }
  setHandHud(status === 'loading' ? 'loading' : 'active', message, '准备中…');
}

function onHandUpdate(data) {
  if (!hand.on) return;
  const present = !!data.present, gesture = data.gesture || 'NONE';
  hand.present = present; hand.gesture = gesture; hand.fist = !!data.fist;
  hand.x = clamp(Number(data.x) || 0.5, 0, 1); hand.y = clamp(Number(data.y) || 0.5, 0, 1);
  const now = performance.now() / 1000;
  const gEl = $('#handGesture');
  if (gEl) gEl.textContent = present ? (hand.fist ? '握拳 · 悬停' : HAND_LABEL[gesture] || '悬停星光') : '未检测到手 · 把手放进来';
  const cursor = $('#handCursor');
  if (cursor) {
    cursor.classList.toggle('on', present);
    cursor.classList.toggle('burst', present && gesture === 'OPEN');
    cursor.classList.toggle('pinch', present && gesture === 'PINCH');
    const span = cursor.querySelector('span');
    if (span) span.textContent = gesture === 'OPEN' ? '星尘散开' : gesture === 'PINCH' ? '星尘散开' : hand.fist ? '握拳 · 悬停' : '悬停星光';
    cursor.style.left = `${(hand.x * window.innerWidth).toFixed(1)}px`;
    cursor.style.top = `${(hand.y * window.innerHeight).toFixed(1)}px`;
  }

  // 张开五指 / 捏合：星尘向外散开；张开时还附带星云舒展（松手后慢慢收回成树）。
  if (present && (gesture === 'OPEN' || gesture === 'PINCH') && state.mode !== 'intro') {
    hand.burstUntil = Math.max(hand.burstUntil, now + 0.32);
    if (gesture === 'OPEN') hand.nebulaUntil = Math.max(hand.nebulaUntil, now + 1.3);
    if (now > hand.burstToastAt) {
      hand.burstToastAt = now + 4.2;
      showToast(gesture === 'OPEN' ? '✦ 张开五指 · 星尘为你散开，再慢慢聚拢' : '✦ 轻轻一捏 · 星尘为你散开', 1900);
    }
  }

  // 悬停在相册缩略图上 0.9 秒：自动把这张回忆挂到树旁。
  if (panelName === 'gallery' && present) {
    const el = document.elementFromPoint(hand.x * window.innerWidth, hand.y * window.innerHeight);
    const tile = el && el.closest ? el.closest('.photo-tile') : null;
    const idx = tile ? Number(tile.dataset.index) : -1;
    if (idx !== hand.hoverIndex) {
      clearHandHover();
      hand.hoverIndex = idx; hand.hoverSince = now;
      if (tile) tile.classList.add('hand-hover');
    } else if (idx >= 0 && !hand.selecting && now - hand.hoverSince > 0.9) {
      hand.selecting = true;
      selectPhoto(idx);
      const item = state.cards[idx];
      showToast(`✦ 已把「${item?.title || '这张回忆'}」挂到树旁`, 1800);
    }
  } else clearHandHover();

  // 握拳保持 1 秒：切换下雪（每 2.4 秒最多一次，不会误触刷屏）。
  if (present && hand.fist && !panelName && state.mode !== 'intro') {
    if (!hand.fistSince) hand.fistSince = now;
    if (now - hand.fistSince >= 1 && now - hand.lastSnowAt > 2.4) {
      hand.lastSnowAt = now; hand.fistSince = now;
      $('#dock button[data-action="snow"]')?.click();
    }
  } else hand.fistSince = 0;
}

async function startHand() {
  if (hand.on) { stopHand(); return; }
  if (gateOpen) { showToast('先拆开礼物，再开启手势互动吧'); return; }
  if (!hand.controller) { showToast('手势模块还没有准备好，请刷新后再试'); return; }
  hand.manual = false;
  hand.on = true; hand.present = false; hand.gesture = 'NONE'; hand.fist = false;
  hand.burstUntil = 0; hand.nebulaUntil = 0; hand.fistSince = 0; hand.lastOrbitX = 0.5; hand.burstToastAt = 0;
  const btn = $('#handBtn'); btn?.classList.add('on'); btn?.setAttribute('aria-pressed', 'true');
  $('#app')?.classList.add('hand-on');
  setHandHud('loading', '正在请求相机权限…', '准备中…');
  const granted = await requestHandPermission();
  if (!hand.on) return;
  if (!granted) {
    hand.on = false; btn?.classList.remove('on'); btn?.setAttribute('aria-pressed', 'false');
    $('#app')?.classList.remove('hand-on');
    setHandHud('error', '没有获得相机权限。请在系统设置里允许相机权限后再点「手势」。', '未开启');
    return;
  }
  const ok = await hand.controller.start();
  if (!ok && hand.on) {
    hand.on = false; btn?.classList.remove('on'); btn?.setAttribute('aria-pressed', 'false');
    $('#app')?.classList.remove('hand-on');
  }
}

function stopHand(silent = false) {
  const wasOn = hand.on || !!hand.controller?.running;
  hand.manual = false;
  hand.on = false; hand.present = false; hand.gesture = 'NONE'; hand.fist = false;
  hand.burstUntil = 0; hand.nebulaUntil = 0; hand.fistSince = 0;
  try { hand.controller?.stop(true); } catch { /* ignore */ }
  const btn = $('#handBtn'); btn?.classList.remove('on'); btn?.setAttribute('aria-pressed', 'false');
  $('#app')?.classList.remove('hand-on');
  $('#handHud')?.classList.add('hidden');
  hideHandCursor(); clearHandHover();
  if (!silent && wasOn) showToast('✋ 摄像头手势已关闭', 1800);
}

function setupHand() {
  const video = $('#handVideo'), overlay = $('#handOverlay');
  if (!video || !overlay) return;
  hand.controller = createHandController({
    video, overlay,
    // 自动化测试调用 simulateHand 时暂停接收真实摄像头结果，避免虚拟摄像头的 NONE 覆盖模拟手势。
    onUpdate: (d) => { if (!hand.manual) onHandUpdate(d); },
    onStatus: onHandStatus,
  });
  $('#handBtn')?.addEventListener('click', startHand);
  $('#handClose')?.addEventListener('click', () => stopHand());
}

// ───────────────────────── 主循环 ─────────────────────────
function sampleEnergy(now) {
  if (!audio.playing) return 0.06;
  if (audio.analyser && audio.freq) {
    try {
      audio.analyser.getByteFrequencyData(audio.freq);
      let sum = 0; const n = Math.min(10, audio.freq.length);
      for (let i = 1; i < n; i++) sum += audio.freq[i];
      audio.measured = (sum / (n - 1)) / 255;
    } catch { audio.measured = 0; }
  }
  const beat = 0.5 + 0.5 * Math.sin(now * 3.1) * Math.sin(now * 1.37 + 0.6);
  const synthetic = 0.16 + 0.22 * Math.pow(beat, 3);
  return clamp(Math.max(audio.measured, synthetic), 0.04, 1);
}

function fitCanvas() {
  const canvas = $('#scene'); const r = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (r.width < 2 || r.height < 2) return;
  if (Math.abs(r.width - lastResize.w) > 0.5 || Math.abs(r.height - lastResize.h) > 0.5 || Math.abs(dpr - lastResize.dpr) > 0.01) {
    lastResize = { w: r.width, h: r.height, dpr };
    stage.resize(r.width, r.height, dpr);
  }
}

function frame(ms) {
  requestAnimationFrame(frame);
  const now = ms / 1000;
  const dt = lastFrame ? clamp(now - lastFrame, 0.001, 0.05) : 0.016;
  lastFrame = now;
  fitCanvas();
  // 开场时钟
  if (state.mode === 'intro') {
    state.introTime = Math.max(0, now - introWallStart);
    updateIntro(state.introTime);
    if (state.introTime >= INTRO.duration) finishIntro(now, false);
  }
  // 自动画质：连续 2 秒低帧才降档，降档后等 8 秒再观察
  frames++;
  if (!fpsWall) fpsWall = now;
  if (now - fpsWall >= 1) {
    fps = frames / (now - fpsWall); frames = 0; fpsWall = now;
    if (config.autoQuality && state.mode === 'tree' && !panelName && now >= nextAutoAt && now - lastAutoAt > 7) {
      if (fps < 38 && config.quality !== 'smooth') {
        lowStreak++;
        if (lowStreak >= 2) {
          const next = config.quality === 'high' ? 'balanced' : 'smooth';
          lowStreak = 0; lastAutoAt = now; nextAutoAt = now + 7;
          config.quality = next; stage.setQuality(next); saveQuality(next); saveConfig(config); updateTopbar(); updateQualityControls();
          showToast(`检测到帧率偏低，已自动切到「${QUALITY[next].label}」画质`);
        }
      } else lowStreak = 0;
    }
  }
  // 能量平滑：音乐驱动粒子呼吸/闪烁
  const targetEnergy = sampleEnergy(now);
  energyNow += (targetEnergy - energyNow) * (1 - Math.exp(-dt * (targetEnergy > energyNow ? 12 : 3.5)));
  weatherNow += ((state.weather ? 1 : 0) - weatherNow) * (1 - Math.exp(-dt * 2.6));
  updateCharge(now);
  burstValue += (burstTarget - burstValue) * (1 - Math.exp(-dt * (burstTarget > burstValue ? 10 : 4.5)));
  // 雪橇冷却
  if (sleighCooldown > 0) updateSleighUi(now);
  // 手势：星尘散开 / 星云舒展；握拳（HOVER）在侧面移动时让镜头跟着轻微环绕
  const handBurst = hand.on && state.mode !== 'intro' && now < hand.burstUntil
    ? 0.42 + 0.58 * Math.min(1, (hand.burstUntil - now) / 0.32) : 0;
  const handNebula = hand.on && state.mode !== 'intro' && (hand.gesture === 'OPEN' || now < hand.nebulaUntil) ? 1 : 0;
  if (hand.on && hand.present && hand.gesture === 'HOVER' && !panelName && state.mode !== 'intro' && !gateOpen && !dragState.drag) {
    const dx = hand.x - hand.lastOrbitX;
    if (Math.abs(dx) > 0.0015) stage.orbitBy(dx * 620, 0);
    hand.lastOrbitX += dx * 0.22;
  } else hand.lastOrbitX = hand.x;
  // 让每个面板打开时背景仍是活的；贺卡、相册、许愿都在 3D 场景里即时可见
  const view = {
    mode: state.mode, introTime: state.introTime, weather: weatherNow, energy: energyNow, burst: burstValue,
    galleryOpen: state.galleryOpen, focusCard: state.focusCard, charging: state.charging, config,
    handBurst, nebula: handNebula,
  };
  stage.render(now, view);
  if (state.mode !== 'intro' && !gateOpen) {
    // 每帧只做轻量同步：雪橇按钮倒计时；气泡定位由 CSS 负责
  }
  if (audio.el && audio.playing !== (!audio.el.paused && !audio.el.ended)) { /* 事件已处理，冗余保护 */ }
  if (chargeRingVisible) { chargeRingVisible = false; }
}

// ───────────────────────── 启动 ─────────────────────────
async function boot() {
  buildStaticUI(); prepareBlessingDom(); buildGate();
  config = loadConfig();
  const qParam = params.get('quality');
  const savedQ = loadQuality();
  if (qParam && QUALITY[qParam]) config.quality = qParam;
  else if (QUALITY[savedQ]) config.quality = savedQ;
  if (!QUALITY[config.quality]) config.quality = 'balanced';
  if (params.get('auto') === '0') config.autoQuality = false;
  if (params.get('lite') === '1') { config.quality = 'smooth'; config.autoQuality = false; }
  config.autoQuality = config.autoQuality !== false;
  config.particleCount = clamp(Number(config.particleCount) || DEFAULT_CONFIG.particleCount, CONFIG_RANGES.particleCount.min, CONFIG_RANGES.particleCount.max);
  config.boxCount = clamp(Number(config.boxCount) || 0, 0, 600) || 0;
  config.bellCount = clamp(Number(config.bellCount) || 0, 0, 600) || 0;
  config.volume = clamp(Number(config.volume), 0, 1);
  wishes = loadWishes();
  album = await loadAlbum();
  state = { mode: 'tree', introTime: 0, weather: false, cards: album.map(x => ({ ...x })), focusCard: -1, galleryOpen: false, panelOpen: false, charging: false };
  const canvas = $('#scene');
  try {
    stage = createStage(canvas);
    stage.setQuality(config.quality);
    stage.setPhotos(state.cards);
    qualityNow = config.quality;
  } catch (err) {
    $('#loading').innerHTML = '这台设备的 WebView 暂时无法启用 WebGL。<br>请更新系统 WebView / 浏览器，或换一台设备再打开这份礼物。';
    $('#loading').classList.add('fatal');
    throw err;
  }
  initAudio();
  updateTopbar();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  stage.applyConfig(config);
  // 面板与控件事件
  $('#panel').addEventListener('click', handlePanelClick);
  $('#panel').addEventListener('input', handlePanelInput);
  $('#panel').addEventListener('change', handlePanelChange);
  $('#enterBtn')?.addEventListener('click', ev => { ev.stopPropagation(); enterExperience(); });
  $('#gate')?.addEventListener('click', enterExperience);
  $('#skipBtn')?.addEventListener('click', ev => { ev.stopPropagation(); if (state.mode === 'intro') finishIntro(performance.now() / 1000, true); });
  $('#musicBtn')?.addEventListener('click', toggleMusic);
  $('#qualityBtn')?.addEventListener('click', cycleQuality);
  $('#settingsQuick')?.addEventListener('click', () => { panelName === 'settings' ? closePanel() : openPanel('settings'); });
  $('#dock')?.addEventListener('click', onDockClick);
  setupHand();
  // 画布指针（挂在 canvas 本身；UI 覆盖层 pointer-events:none，按钮各自 auto）
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', ev => endPointer(ev, false));
  canvas.addEventListener('pointercancel', ev => endPointer(ev, true));
  canvas.addEventListener('lostpointercapture', ev => { if (dragState.drag?.id === ev.pointerId) endPointer(ev, true); });
  canvas.addEventListener('contextmenu', ev => ev.preventDefault());
  canvas.addEventListener('dblclick', ev => {
    if (state.mode === 'intro') return;
    ev.preventDefault();
    stage.resetOrbit();
    showToast('视角已复位 · 回到圣诞树正面');
  });
  canvas.addEventListener('wheel', ev => { if (state.mode !== 'intro') { ev.preventDefault(); stage.zoomBy(ev.deltaY > 0 ? 0.94 : 1.06); } }, { passive: false });
  window.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && panelName) { closePanel(); return; }
    if (isEditable(ev.target)) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      if (gateOpen) enterExperience();
      else if (state.mode === 'intro') finishIntro(performance.now() / 1000, true);
      else { stage.spawnFireworks(1); }
    } else if (ev.key === 'm' || ev.key === 'M') toggleMusic();
    else if (ev.key === 's' || ev.key === 'S') $('#dock button[data-action="snow"]')?.click();
    else if (ev.key === 'h' || ev.key === 'H') startHand();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelCharge(); if (dragState.drag) dragState.drag.orbiting = false; stopHand(true); } });
  window.addEventListener('resize', fitCanvas);
  window.addEventListener('orientationchange', () => setTimeout(fitCanvas, 120));
  // 原生壳的硬件返回键：优先关面板，其次跳过开场，最后交由原生壳退出 App。
  window.__xmasBack = () => {
    if (panelName) { closePanel(); return true; }
    if (state.mode === 'intro') { finishIntro(performance.now() / 1000, true); return true; }
    if (isNative()) nativePost({ type: 'app:exit' });
    return false;
  };
  // 通知原生壳 WebView 已就绪
  nativePost({ type: 'ready', version: '1.0.0' });
  // 画布尺寸初始化
  fitCanvas();
  // 允许通过 ?autostart=1 直接进入成树（截图/测试用，不暴露在 UI）
  if (params.get('autostart') === '1') {
    gateOpen = false; state.mode = 'tree'; state.introTime = 0;
    $('#app').dataset.mode = 'stage'; $('#gate').setAttribute('aria-hidden', 'true');
    $$('#blessing [data-reveal]').forEach(el => el.classList.add('in'));
    setStatus();
  } else {
    $('#app').dataset.mode = 'gate'; setStatus();
  }
  if (params.get('autostart') === 'intro') { gateOpen = false; $('#gate').setAttribute('aria-hidden', 'true'); startIntro(performance.now() / 1000); }
  $('#loading').classList.add('done');
  setTimeout(() => $('#loading')?.remove(), 700);
  window.KK = {
    get stage() { return stage; }, get config() { return config; }, get state() { return state; },
    get beautify() { return stage.beautify; },
    enter: enterExperience, finishIntro: () => finishIntro(performance.now() / 1000, true), replayIntro, openPanel, closePanel,
    applyConfig, changeQuality, spawnFireworks: n => stage.spawnFireworks(n || 1), sleigh: () => $('#dock button[data-action="sleigh"]')?.click(),
    toggleSnow: () => $('#dock button[data-action="snow"]')?.click(), toggleStar: () => $('#dock button[data-action="star"]')?.click(),
    toggleMusic, get fps() { return fps; }, get panelName() { return panelName; }, get audio() { return audio; }, renderGreetingCard,
    toggleHand: startHand, get hand() { return hand; },
    // 自动化测试钩子：不打开摄像头，直接投递一个识别结果（手势分类本身由 hand.js 纯函数测试覆盖）。
    simulateHand(data = {}) {
      hand.manual = true;
      if (!hand.on) {
        hand.on = true; hand.startedAt = performance.now() / 1000;
        const btn = $('#handBtn'); btn?.classList.add('on'); btn?.setAttribute('aria-pressed', 'true');
        $('#app')?.classList.add('hand-on');
        setHandHud('active', '（自动化测试）模拟手势输入', '模拟手势');
      }
      onHandUpdate({ present: true, gesture: 'HOVER', x: 0.5, y: 0.5, fist: false, ...data });
    },
  };
  requestAnimationFrame(frame);
}

boot().catch(err => {
  console.error('[KK] boot failed', err);
  const l = $('#loading'); if (l) { l.textContent = '启动失败：' + (err?.message || err) + '（请刷新重试）'; l.classList.add('fatal'); }
});
