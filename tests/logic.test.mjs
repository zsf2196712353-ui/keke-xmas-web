import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ALBUM_SEED,
  BEAUTIFY,
  CONFIG_RANGES,
  COPY,
  DEFAULT_CONFIG,
  QUALITY,
  QUICK_WISHES,
  TRACK_TITLE,
} from '../app/assets/scene/src/constants.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

test('祝福文案自然包含「可可老师」与「徐可」，并保持素材①的层级', () => {
  assert.equal(COPY.to, 'TO：亲爱的可可老师 · 徐可');
  assert.equal(COPY.greet, '圣诞快乐呀！');
  assert.match(COPY.closing, /顺问冬安/);
  const all = [COPY.to, COPY.greet, ...COPY.verse, COPY.closing].join('\n');
  assert.ok(all.includes('可可老师'), '缺少称呼');
  assert.ok(all.includes('徐可'), '缺少真名');
  assert.ok(COPY.verse.length >= 4, '祝福正文至少四行，对齐素材①');
  assert.ok(COPY.verse.some((line) => line.includes('可可老师')));
  assert.ok(COPY.verse.some((line) => line.includes('徐可')));
});

test('默认配置与旧版保持同一组可调项：粒子 / 礼盒 / 彩球 / 五色 / 音量', () => {
  assert.equal(DEFAULT_CONFIG.particleCount, 6000);
  assert.equal(DEFAULT_CONFIG.boxCount, 220);
  assert.equal(DEFAULT_CONFIG.bellCount, 220);
  assert.equal(CONFIG_RANGES.particleCount.min, 1000);
  assert.equal(CONFIG_RANGES.particleCount.max, 10000);
  assert.equal(CONFIG_RANGES.particleCount.step, 500);
  for (const key of ['boxCount', 'bellCount']) {
    assert.equal(CONFIG_RANGES[key].min, 0);
    assert.equal(CONFIG_RANGES[key].max, 600);
    assert.equal(CONFIG_RANGES[key].step, 10);
  }
  for (const key of ['primary', 'accent', 'boxColor1', 'boxColor2', 'bellColor']) {
    assert.match(DEFAULT_CONFIG[key], /^#[0-9a-f]{6}$/i, `${key} 应为十六进制颜色`);
  }
  assert.equal(DEFAULT_CONFIG.quality, 'balanced');
  assert.ok(DEFAULT_CONFIG.autoQuality);
  assert.equal(DEFAULT_CONFIG.volume, 0.65);
});

test('三档画质逐级提高粒子上限，且都有可读标签', () => {
  assert.ok(QUALITY.smooth.main < QUALITY.balanced.main);
  assert.ok(QUALITY.balanced.main < QUALITY.high.main);
  assert.ok(QUALITY.smooth.dpr < QUALITY.balanced.dpr);
  assert.equal(QUALITY.high.dpr, 2);
  assert.equal(QUALITY.smooth.bloom, false);
  assert.equal(QUALITY.high.bloom, true);
  for (const key of Object.keys(QUALITY)) assert.ok(QUALITY[key].label.length > 0);
});

test('BGM 与旧版及参考仓库的 Ikson - Christmas 为逐字节同一份', () => {
  const expected = '9e9a58297578a448d181f0a9e052bf8f456b09a70392bc16b546730cb4c86cca';
  const bgm = fs.readFileSync(path.join(root, 'app/assets/scene/audio/bgm.mp3'));
  assert.equal(bgm.length, 6874511);
  assert.equal(sha256(bgm), expected);
  assert.equal(TRACK_TITLE, 'Ikson - Christmas');
});

test('内置相册占位卡、快捷愿望与界面文案不含空项或占位符', () => {
  assert.equal(ALBUM_SEED.length, 8);
  assert.ok(ALBUM_SEED.every(([title, date, bg, fg]) => title && date && bg && fg));
  assert.ok(ALBUM_SEED.some(([title]) => title === '可可老师'));
  assert.ok(ALBUM_SEED.some(([title]) => title === '徐可'));
  assert.ok(QUICK_WISHES.length >= 4);
  assert.ok(QUICK_WISHES.every((wish) => wish.length > 0 && wish.length <= 24));
  assert.ok(!JSON.stringify({ COPY, ALBUM_SEED, QUICK_WISHES }).includes('<报告'));
});

test('美化层配置：珍珠灯串逐档增加，外缘针叶与背光开启', () => {
  assert.deepEqual(BEAUTIFY.pearls, { smooth: 72, balanced: 128, high: 192 });
  assert.ok(BEAUTIFY.pearls.smooth < BEAUTIFY.pearls.balanced && BEAUTIFY.pearls.balanced < BEAUTIFY.pearls.high);
  assert.equal(BEAUTIFY.fringeRatio, 0.12);
  assert.equal(BEAUTIFY.halo, true);
  const scene = read('app/assets/scene/src/scene.js');
  for (const token of ['sampleFringe', 'MAX_FRINGE', 'MAX_PEARLS', 'PEARL_VERT', 'makeHaloTexture', 'groundAura', 'get beautify']) {
    assert.ok(scene.includes(token), `scene.js 缺少美化层符号 ${token}`);
  }
  assert.ok(read('app/assets/scene/src/main.js').includes('get beautify() { return stage.beautify; }'));
});

test('单文件 offline.html 自包含、无外链脚本/样式，且包含全部交互入口', () => {
  const html = read('app/assets/scene/offline.html');
  assert.ok(html.startsWith('<!doctype html>'));
  assert.equal((html.match(/<(?:script|link)\b[^>]*(?:src|href)=["']https?:\/\//gi) || []).length, 0);
  for (const token of ['__xmasBack', 'countdownChip', '距离圣诞', 'resetOrbit', 'Merry Christmas', 'Ikson', '星光', '烟花', '雪橇', '下雪', '许愿', '相册', '贺卡', '设置', 'handBtn', 'handHud', 'HandLandmarker', 'get beautify(){return']) {
    assert.ok(html.includes(token), `offline.html 缺少 ${token}`);
  }
  assert.match(html, /data:audio\/mpeg;base64,/);
  assert.match(html, /data:font\/woff2;base64,/);
  // Web-only 站点不内嵌摄像头模型，避免首屏约 22MB 的无效体积。
  assert.equal(/window\.__XMAS_HAND__\s*=\s*\{/.test(html), false, 'offline.html 不应内嵌手势模型');
  assert.ok(Buffer.byteLength(html, 'utf8') < 15 * 1024 * 1024, 'offline.html 应保持 Web-only 体积');
  const info = JSON.parse(read('app/assets/scene/build-info.json'));
  assert.equal(info.offlineSha256, sha256(Buffer.from(html, 'utf8')));
});

test('新项目源码与产物不含旧人物名、旧称呼或旧品牌标识', () => {
  // 旧名为负向断言保留，写成 ASCII Unicode 转义，避免源码树中出现旧人物字样。
  const oldWords = ['\u67b3\u67b3', '\u674e\u6b23\u6021', ['zhiz', 'i'].join('')];
  const files = [
    ...fs.readdirSync(path.join(root, 'app/assets/scene/src')).filter((f) => f.endsWith('.js')).map((f) => `app/assets/scene/src/${f}`),
    'app/assets/scene/index.template.html', 'app/assets/scene/styles.css',
    'web/index.html', 'web/app.html', 'web/main.jsbundle', 'web/manifest.webmanifest',
    'tools/build-scene.mjs', 'tools/build-web.mjs', 'tools/serve.mjs',
  ];
  for (const rel of files) {
    const text = read(rel);
    for (const word of oldWords) assert.equal(text.includes(word), false, `${rel} 不应包含旧标识 ${word}`);
  }
});
