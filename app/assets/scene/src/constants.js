// 共享常量：浏览器场景、Node 单测和文档验收都从这里取值，避免多处漂移。

export const COPY = {
  enTitle: 'Merry Christmas',
  to: 'TO：亲爱的可可老师 · 徐可',
  greet: '圣诞快乐呀！',
  verse: [
    '愿今夜的星光，都落在可可老师的肩旁；',
    '愿这个冬天，温柔与好运都为你而来。',
    '徐可，愿你眼里有光，心中有暖；',
    '在每一个值得期待的日子里，平安喜乐。',
  ],
  closing: '祝眉目舒展，顺问冬安。',
  tagline: '把一整条薄荷色的星河，折成一棵只送给可可老师的圣诞树。',
};

export const TREE_TOPPER_ALT = '可可老师 · 徐可';
export const TRACK_TITLE = 'Ikson - Christmas';
export const TRACK_SUBTITLE = '默认 BGM · 点一下即可播放';
export const APP_NAME = '可可老师的圣诞树';
export const APP_SLUG = 'keke-christmas';

// 与素材①同构的“代码诗”：注释 → 建树 → 光带 → 星尘收拢 → 心形树顶 → 写下祝福。
export const CODE_LINES = [
  { t: '// Christmas Eve · for 可可老师', c: 'cm' },
  { t: 'const tree = new Pine();', c: '' },
  { t: 'const light = gift.open();', c: '' },
  { t: 'await light.spiral();', c: '' },
  { t: 'const dust = light.scatter();', c: '' },
  { t: 'await dust.gather();', c: '' },
  { t: 'tree.formFrom(dust);', c: '' },
  { t: 'await dust.trace("薄荷星河");', c: '' },
  { t: 'tree.tip = heart(dust);', c: '' },
  { t: 'write("Merry Christmas");', c: '' },
];

export const CONFIG_RANGES = {
  particleCount: { min: 1000, max: 10000, step: 500 },
  boxCount: { min: 0, max: 600, step: 10 },
  bellCount: { min: 0, max: 600, step: 10 },
  volume: { min: 0, max: 1, step: 0.01 },
};

export const QUALITY = {
  smooth: {
    label: '流畅', main: 14000, ribbon: 1300, snow: 500, ambient: 900,
    starfield: 800, heart: 520, dpr: 1, bloom: false,
  },
  balanced: {
    label: '均衡', main: 30000, ribbon: 2300, snow: 1000, ambient: 1600,
    starfield: 1600, heart: 860, dpr: 1.5, bloom: false,
  },
  high: {
    label: '高清', main: 48000, ribbon: 3600, snow: 1400, ambient: 2400,
    starfield: 2400, heart: 1200, dpr: 2, bloom: true,
  },
};

// 可可老师版专属美化层：数量按画质分档，针叶外缘按主粒子比例生成。
// 这些装饰不计入用户可调的礼物盒/铃铛数量，保持原有设置语义不变。
export const BEAUTIFY = {
  pearls: { smooth: 72, balanced: 128, high: 192 },
  fringeRatio: 0.12,
  halo: true,
};

export const DEFAULT_CONFIG = {
  primary: '#63f5c8',
  accent: '#19c99a',
  boxColor1: '#ff6f91',
  boxColor2: '#22c7a0',
  bellColor: '#ffd36e',
  particleCount: 6000,
  boxCount: 220,
  bellCount: 220,
  quality: 'balanced',
  autoQuality: true,
  volume: 0.65,
  snowQuality: true,
};

export const INTRO = {
  duration: 14.0,
  // [时间, 说明]，用于 README、验收与单测；实际镜头关键帧在 scene.js。
  beats: [
    { at: 0.0, name: '星种' },
    { at: 1.2, name: '爆闪与星雨' },
    { at: 2.8, name: '星系吸积盘' },
    { at: 5.0, name: '光环漏斗' },
    { at: 6.8, name: '仰拍长树' },
    { at: 8.6, name: '推近树顶' },
    { at: 10.2, name: '心与水晶球特写' },
    { at: 11.6, name: '拉回全景' },
  ],
  // 文字开始/完成时间
  codeStart: 4.0,
  codeDone: 10.6,
  blessStart: 11.2,
  blessDone: 13.55,
  uiIn: 13.25,
};

export const STORAGE = {
  config: 'keke-xmas:v1:config',
  wishes: 'keke-xmas:v1:wishes',
  quality: 'keke-xmas:v1:quality',
  db: 'keke-xmas-gallery',
  store: 'photos',
};

export const ALBUM_SEED = [
  ['初雪', '12 · 24', '#0f5a4a', '#8ff5d2'],
  ['薄荷星河', '12 · 24', '#1d7f7a', '#ffe1b0'],
  ['圣诞快乐', '12 · 25', '#7d3157', '#ffb3d1'],
  ['一起看雪', '12 · 25', '#263f76', '#d6dcff'],
  ['可可老师', 'always', '#0e4d40', '#ffd0e3'],
  ['徐可', 'always', '#50306f', '#e6c8ff'],
  ['平安夜', '12 · 24', '#164f65', '#c4f6ff'],
  ['冬日来信', 'winter', '#4e3a1e', '#ffe3a6'],
];

export const QUICK_WISHES = [
  '平安喜乐，得偿所愿',
  '冬天很冷，但有你在就很暖',
  '愿可可老师每天都睡个好觉',
  '徐可，圣诞快乐呀',
];
