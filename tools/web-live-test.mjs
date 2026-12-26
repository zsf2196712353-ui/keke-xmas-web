// 公网网页版验收（真实 GitHub Pages，不是本地模拟）：
//   - 校验线上 index / app / main.jsbundle / manifest / icons / BGM 与本地 web/ 的 SHA-256 一致
//   - 无头 Chromium 的 iPhone 12 物理横屏 844×390 与竖持 390×844 各跑一遍
//   - 竖持时外层舞台应顺时针旋转 90° 并铺满物理视口；iframe 内始终是 844×390 横版逻辑视口
//   - 两页都完整点击 8 个 Dock 功能、BGM 播放/暂停、开场/树舞台
// 用法：node tools/web-live-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDir = path.join(root, 'web');
const evidenceDir = path.join(root, 'docs/evidence');
const shots = path.join(root, 'shots');
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(shots, { recursive: true });
const liveBase = (() => {
  const v = process.env.WEB_LIVE_URL || 'https://zsf2196712353-ui.github.io/keke-xmas-web/';
  return v.endsWith('/') ? v : v + '/';
})();
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const stamp = Date.now();

const executablePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));
assert.ok(executablePath, '找不到 Chrome/Edge，请设置 CHROME_PATH');

const report = {
  startedAt: new Date().toISOString(),
  liveBase,
  static: {},
  browser: {},
  portrait: {},
  errors: [],
};

// ── 1. 线上静态资源与本地 web/ 逐字节一致 ───────────────────────────────────
const staticFiles = [
  'index.html',
  'app.html',
  'main.jsbundle',
  'audio/bgm.mp3',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-512.png',
];
for (const rel of staticFiles) {
  // GitHub Pages 的 6.9 MB BGM 首次回源可能较慢，给足 10 分钟；缓存命中后通常数秒完成。
  const res = await fetch(`${liveBase}${rel}?live=${stamp}`, { signal: AbortSignal.timeout(600000) });
  assert.equal(res.status, 200, `${rel} 线上 HTTP ${res.status}`);
  const body = Buffer.from(await res.arrayBuffer());
  const disk = fs.readFileSync(path.join(webDir, rel));
  assert.equal(sha256(body), sha256(disk), `${rel} 线上内容与本地 web/ 不一致`);
  report.static[rel] = {
    status: res.status,
    contentType: res.headers.get('content-type'),
    cacheControl: res.headers.get('cache-control'),
    bytes: body.length,
    sha256: sha256(body),
  };
  console.log(`[live-static] ${rel} ${body.length}B sha256=${sha256(body).slice(0, 16)}… type=${res.headers.get('content-type')}`);
}

const viewports = [
  { name: 'iphone-12-landscape-844x390', width: 844, height: 390, rotated: false, suffix: '', primary: true },
  { name: 'iphone-12-portrait-390x844', width: 390, height: 844, rotated: true, suffix: '-portrait', primary: false },
];

async function measureApp(frame) {
  return frame.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const visible = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.01;
    };
    return {
      innerWidth, innerHeight,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      title: document.querySelector('.brand-text strong')?.textContent,
      blessing: document.querySelector('#blessing')?.innerText.replace(/\s+/g, ' ').slice(0, 500),
      dockButtons: [...document.querySelectorAll('#dock button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()),
      canvas: { width: document.querySelector('#scene')?.width, height: document.querySelector('#scene')?.height },
      cueText: document.getElementById('webMusicBtn')?.textContent.trim() || '',
      dock: rect('#dock'),
      cue: rect('#webMusicBtn'),
      enter: rect('#enterBtn'),
      enterVisible: visible('#enterBtn'),
      handHidden: !visible('#handBtn'),
      status: document.getElementById('statusText')?.textContent.trim() || document.getElementById('status')?.textContent.trim() || '',
      audioPaused: window.__webLastAudio?.paused,
      quality: document.getElementById('qualityBtn')?.textContent.trim(),
      safeVars: ['top', 'right', 'bottom', 'left'].map((k) => getComputedStyle(document.documentElement).getPropertyValue('--safe-' + k).trim()),
    };
  });
}

async function measureOuter(page, vp, appLayout) {
  const outer = await page.evaluate(() => {
    const stage = document.getElementById('xmasStage');
    const frame = document.getElementById('xmasFrame');
    const r = frame.getBoundingClientRect();
    const cs = getComputedStyle(stage);
    const m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
    return {
      layout: document.body.dataset.layout,
      htmlLayout: document.documentElement.dataset.layout,
      frame: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
      rotationDeg: Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI),
      rotationData: frame.dataset.rotation,
      stageData: frame.dataset.stage,
      frameSrc: frame.getAttribute('src'),
      frameCount: document.querySelectorAll('iframe').length,
      outerScrollW: document.documentElement.scrollWidth,
      outerScrollH: document.documentElement.scrollHeight,
      innerW: innerWidth,
      innerH: innerHeight,
      touchAction: getComputedStyle(document.body).touchAction,
    };
  });
  const logicalW = vp.rotated ? vp.height : vp.width;
  const logicalH = vp.rotated ? vp.width : vp.height;
  assert.equal(outer.layout, vp.rotated ? 'rotated' : 'landscape', `${vp.name}: 外层 data-layout 错误`);
  assert.equal(outer.htmlLayout, outer.layout, `${vp.name}: html dataset.layout 未同步`);
  assert.equal(outer.rotationDeg, vp.rotated ? 90 : 0, `${vp.name}: 舞台旋转角度应为 ${vp.rotated ? 90 : 0}`);
  assert.equal(outer.rotationData, vp.rotated ? '90' : '0');
  assert.equal(outer.stageData, `${logicalW}x${logicalH}`);
  assert.ok(/app\.html\?embed=1&/.test(outer.frameSrc || ''), `${vp.name}: iframe 未指向 app.html`);
  assert.equal(outer.frameCount, 1, `${vp.name}: 应只有一个舞台 iframe`);
  assert.ok(outer.touchAction.includes('manipulation'));
  for (const [key, label] of [['frame', 'iframe']]) {
    const b = outer[key];
    assert.ok(b.left >= -1 && b.top >= -1 && b.right <= vp.width + 1 && b.bottom <= vp.height + 1,
      `${vp.name}: ${label} 越界 ${JSON.stringify(b)}`);
    assert.ok(Math.abs(b.width - vp.width) <= 1.5 && Math.abs(b.height - vp.height) <= 1.5,
      `${vp.name}: ${label} 未铺满视口 ${b.width}x${b.height}`);
  }
  assert.ok(outer.outerScrollW <= outer.innerW + 0.5 && outer.outerScrollH <= outer.innerH + 0.5,
    `${vp.name}: 外层页面出现滚动`);
  assert.equal(appLayout.innerWidth, logicalW, `${vp.name}: iframe 逻辑宽应为 ${logicalW}`);
  assert.equal(appLayout.innerHeight, logicalH, `${vp.name}: iframe 逻辑高应为 ${logicalH}`);
  assert.ok(appLayout.docScrollWidth <= appLayout.innerWidth + 0.5, `${vp.name}: iframe 内横向溢出`);
  assert.deepEqual(appLayout.safeVars, ['0.00px', '0.00px', '0.00px', '0.00px'], `${vp.name}: 安全区未通过外层桥接写入`);
  return {
    layout: outer.layout,
    rotationDeg: outer.rotationDeg,
    frameBox: outer.frame,
    logicalViewport: { width: logicalW, height: logicalH },
    outerScroll: { width: outer.outerScrollW, height: outer.outerScrollH },
  };
}

async function closePanelAndWait(frame) {
  await frame.locator('#panelClose').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.classList.contains('hidden') && !document.querySelector('#panel')?.dataset.panel,
    { timeout: 10000 },
  );
}

// 倒计时验收：顶部胶囊必须显示圣诞倒计时，且真实读数持续走动（不是静态占位）。
async function assertCountdown(frame, vpName) {
  const read = () => frame.evaluate(() => {
    const chip = document.querySelector('#countdownChip');
    const long = document.querySelector('#countdownLong');
    const short = document.querySelector('#countdownShort');
    if (!chip || !long || !short) return null;
    const chipStyle = getComputedStyle(chip);
    return {
      longText: long.textContent.trim(),
      shortText: short.textContent.trim(),
      title: chip.title || '',
      longDisplay: getComputedStyle(long).display,
      shortDisplay: getComputedStyle(short).display,
      chipVisible: chipStyle.display !== 'none' && chipStyle.visibility !== 'hidden',
    };
  });
  const before = await read();
  assert.ok(before, `${vpName}: 找不到圣诞倒计时 DOM`);
  assert.ok(before.chipVisible, `${vpName}: 圣诞倒计时胶囊不可见`);
  assert.ok(before.longDisplay !== 'none' || before.shortDisplay !== 'none', `${vpName}: 倒计时两种文本都被隐藏`);

  const first = before.title.match(/距离下一个圣诞还有\s*(\d+)\s*天\s*(\d{2}):(\d{2}):(\d{2})/);
  if (first) {
    const [, days, hours, minutes, seconds] = first;
    const expected = `距离圣诞 ${days} 天 ${hours}:${minutes}:${seconds}`;
    assert.equal(before.longText, expected, `${vpName}: 倒计时长文本与 title 不一致`);
    assert.equal(before.shortText, `圣诞 ${days} 天`, `${vpName}: 倒计时短文本与剩余天数不一致`);

    await frame.waitForTimeout(2100);
    const after = await read();
    assert.ok(after, `${vpName}: 倒计时 DOM 在观察期间消失`);
    const second = after.title.match(/距离下一个圣诞还有\s*(\d+)\s*天\s*(\d{2}):(\d{2}):(\d{2})/);
    assert.ok(second, `${vpName}: 倒计时 title 格式异常: ${after.title}`);
    const beforeSec = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
    const afterSec = Number(second[2]) * 3600 + Number(second[3]) * 60 + Number(second[4]);
    // 剩余时间会随真实时间递减；跨分钟/跨天用一天取模还原实际流逝的秒数。
    const elapsed = (beforeSec - afterSec + 86400) % 86400;
    assert.ok(elapsed >= 1 && elapsed <= 4,
      `${vpName}: 倒计时读数没有按秒推进（${before.title} → ${after.title}）`);
    return { before, after, secondsElapsed: elapsed };
  }

  // 圣诞节当天倒计时归零，title 会切换成节日祝福，不再存在秒级读数。
  assert.ok(before.title.includes('圣诞节'), `${vpName}: 倒计时 title 异常: ${before.title}`);
  assert.equal(before.longText, '距离圣诞 0 天 00:00:00', `${vpName}: 圣诞当天长文本应为 0 天 00:00:00`);
  assert.equal(before.shortText, '圣诞 0 天', `${vpName}: 圣诞当天短文本应为 0 天`);
  return { before, after: before, secondsElapsed: 0, christmasDay: true };
}

// 线上运行中横竖切换：主视口 844×390 横持 → 390×844 竖持 → 转回横持；
// 外层舞台旋转 90°，iframe 不重载、BGM 不断、面板/选中卡/星光/愿望等状态全部保留。
async function runRotateInPlaceLive(page, frame, requests, liveBase) {
  // 制造明确的交互状态：星光切到「漂浮」；打开相册选中第 2 张并保持面板打开。
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '1', { timeout: 10000 });
  await frame.locator('#dock [data-action="gallery"]').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.dataset.panel === 'gallery' && document.querySelectorAll('#photoGrid .photo-tile').length >= 8,
    { timeout: 10000 },
  );
  await frame.locator('#photoGrid .photo-tile').nth(1).click();
  await frame.waitForFunction(() => document.querySelector('#photoGrid .photo-tile.selected'), { timeout: 5000 });

  const readOuter = () => page.evaluate(() => {
    const stage = document.getElementById('xmasStage');
    const f = document.getElementById('xmasFrame');
    const sr = stage.getBoundingClientRect();
    const fr = f.getBoundingClientRect();
    const m = new DOMMatrixReadOnly(getComputedStyle(stage).transform === 'none' ? undefined : getComputedStyle(stage).transform);
    return {
      layout: document.body.dataset.layout,
      rotationDeg: Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI),
      stageData: f.dataset.stage,
      rotationData: f.dataset.rotation,
      src: f.getAttribute('src'),
      stageBox: { left: sr.left, top: sr.top, width: sr.width, height: sr.height },
      frameBox: { left: fr.left, top: fr.top, width: fr.width, height: fr.height },
      frameCount: document.querySelectorAll('iframe').length,
      innerW: innerWidth, innerH: innerHeight,
    };
  });
  const readInner = () => frame.evaluate(() => {
    const a = window.__webLastAudio;
    const st = window.KK?.state || {};
    return {
      mark: window.__rotateMark,
      innerWidth, innerHeight,
      plays: (window.__webPlayLog || []).length,
      audioTime: a ? a.currentTime : null,
      audioPaused: a ? a.paused : null,
      audioSrc: a ? (a.currentSrc || a.src) : null,
      star: document.querySelector('#app')?.dataset.star ?? null,
      wish: document.querySelector('#wishFloat')?.textContent.trim() ?? null,
      software: document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') ?? null,
      panel: document.querySelector('#panel')?.dataset.panel ?? null,
      selectedPhoto: document.querySelector('#photoGrid .photo-tile.selected')?.getAttribute('aria-label') ?? null,
      dockButtons: document.querySelectorAll('#dock button').length,
    };
  });
  async function expectLayout(layout, rotation, logicalW, logicalH, tag) {
    try {
      await page.waitForFunction(([lay, rot, size]) => {
        const f = document.getElementById('xmasFrame');
        return document.body.dataset.layout === lay && f?.dataset.rotation === String(rot) && f?.dataset.stage === size;
      }, [layout, rotation, `${logicalW}x${logicalH}`], { timeout: 12000 });
    } catch (e) {
      const snap = await page.evaluate(() => {
        const f = document.getElementById('xmasFrame');
        return { layout: document.body.dataset.layout, rot: f?.dataset.rotation, stage: f?.dataset.stage, iw: innerWidth, ih: innerHeight };
      });
      throw new Error(`${tag}: 旋转后布局未生效，当前=${JSON.stringify(snap)}`);
    }
    await page.waitForTimeout(900);
    const outer = await readOuter();
    assert.equal(outer.layout, layout, `${tag}: 外层 data-layout=${outer.layout}`);
    assert.equal(outer.rotationDeg, rotation, `${tag}: 舞台旋转角度=${outer.rotationDeg}`);
    assert.equal(outer.rotationData, String(rotation), `${tag}: iframe data-rotation=${outer.rotationData}`);
    assert.equal(outer.stageData, `${logicalW}x${logicalH}`, `${tag}: iframe 逻辑舞台=${outer.stageData}`);
    assert.equal(outer.frameCount, 1, `${tag}: iframe 数量=${outer.frameCount}`);
    for (const [key, box] of [['stage', outer.stageBox], ['frame', outer.frameBox]]) {
      assert.ok(box.left >= -1 && box.top >= -1 && box.width >= outer.innerW - 1.5 && box.height >= outer.innerH - 1.5,
        `${tag}: ${key} 未铺满物理视口 ${JSON.stringify(box)}`);
    }
    const inner = await readInner();
    assert.equal(inner.innerWidth, logicalW, `${tag}: iframe 逻辑宽=${inner.innerWidth}`);
    assert.equal(inner.innerHeight, logicalH, `${tag}: iframe 逻辑高=${inner.innerHeight}`);
    assert.ok(inner.dockButtons >= 8, `${tag}: Dock 按钮数=${inner.dockButtons}`);
    return { outer, inner };
  }

  const before = await frame.evaluate(() => {
    window.__rotateMark = 'live-kept-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const a = window.__webLastAudio;
    return {
      mark: window.__rotateMark,
      plays: (window.__webPlayLog || []).length,
      audioTime: a ? a.currentTime : null,
      audioPaused: a ? a.paused : null,
      star: document.querySelector('#app')?.dataset.star ?? null,
      wish: document.querySelector('#wishFloat')?.textContent.trim() ?? null,
      panel: document.querySelector('#panel')?.dataset.panel ?? null,
      selectedPhoto: document.querySelector('#photoGrid .photo-tile.selected')?.getAttribute('aria-label') ?? null,
    };
  });
  const srcBefore = (await readOuter()).src;
  const reqBefore = requests.length;
  assert.equal(before.audioPaused, false, '线上旋转前 BGM 应在播放');
  assert.equal(before.panel, 'gallery');
  assert.ok(before.selectedPhoto, '线上旋转前应有选中的相册卡');

  // 1) 844×390 → 390×844：外层旋转 90°，逻辑视口仍 844×390，iframe 不重载
  await page.setViewportSize({ width: 390, height: 844 });
  const portrait = await expectLayout('rotated', 90, 844, 390, '线上→竖持 390×844');
  assert.equal(portrait.outer.src, srcBefore, '线上旋转后 iframe src 被改写（疑似重载）');
  assert.equal(portrait.inner.mark, before.mark, '线上竖持后 iframe window 标记丢失（iframe 被重新加载）');
  assert.equal(portrait.inner.plays, before.plays, '线上旋转触发了额外 audio.play()（播放器被重建）');
  assert.equal(portrait.inner.audioPaused, false, '线上竖持后 BGM 被暂停');
  assert.ok(portrait.inner.audioTime !== null && portrait.inner.audioTime + 0.05 >= before.audioTime,
    `线上竖持后 BGM 进度倒退 ${before.audioTime} → ${portrait.inner.audioTime}`);
  assert.ok(/\/audio\/bgm\.mp3(\?|$)/.test(portrait.inner.audioSrc || ''), `线上竖持后音频地址异常: ${portrait.inner.audioSrc}`);
  assert.equal(portrait.inner.star, before.star, '线上竖持后星光状态丢失');
  assert.equal(portrait.inner.wish, before.wish, '线上竖持后愿望挂树状态丢失');
  assert.equal(portrait.inner.panel, 'gallery', '线上竖持后相册面板被关闭');
  assert.equal(portrait.inner.selectedPhoto, before.selectedPhoto, '线上竖持后相册选中卡丢失');
  assert.equal(requests.length, reqBefore, `线上旋转过程中产生了新请求 ${JSON.stringify(requests.slice(reqBefore))}`);
  await page.screenshot({ path: path.join(evidenceDir, 'web-live-rotate-portrait.png') });

  // 竖持后继续操作：关闭面板 → 烟花 → 倒计时按秒推进
  await frame.waitForTimeout(400);
  await closePanelAndWait(frame);
  await frame.locator('#dock [data-action="firework"]').click();
  await frame.waitForTimeout(250);
  const fireworkToast = (await frame.locator('#toast').textContent()).trim();
  assert.ok(fireworkToast.includes('烟花'), `线上竖持后点烟花没有提示: ${fireworkToast}`);
  const portraitCountdown = await assertCountdown(frame, '线上→竖持');
  await page.screenshot({ path: path.join(evidenceDir, 'web-live-rotate-portrait-stage.png') });

  // 2) 转回 844×390 横持：仍是同一个 iframe、同一份状态
  await page.setViewportSize({ width: 844, height: 390 });
  const back = await expectLayout('landscape', 0, 844, 390, '线上→转回横持 844×390');
  assert.equal(back.outer.src, srcBefore, '线上转回横持后 iframe src 被改写');
  assert.equal(back.inner.mark, before.mark, '线上转回横持后 iframe 被重新加载');
  assert.equal(back.inner.plays, before.plays, '线上转回横持后播放器被重建');
  assert.equal(back.inner.audioPaused, false, '线上转回横持后 BGM 被暂停');
  assert.equal(back.inner.star, before.star, '线上转回横持后星光状态丢失');
  assert.equal(back.inner.wish, before.wish, '线上转回横持后愿望挂树状态丢失');
  assert.equal(back.inner.panel, null, '线上转回横持后相册面板应保持关闭');
  assert.equal(requests.length, reqBefore, '线上旋转往返过程中产生了新请求');
  await page.screenshot({ path: path.join(evidenceDir, 'web-live-rotate-landscape.png') });

  // 收尾：把星光关回「聚拢」
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '0', { timeout: 10000 });

  const external = [...new Set(requests.filter((u) => !u.startsWith(liveBase) && !u.startsWith('https://zsf2196712353-ui.github.io/keke-xmas-web') && !u.startsWith('blob:') && !u.startsWith('data:')))];
  assert.equal(external.length, 0, `线上旋转后出现外部请求 ${JSON.stringify(external)}`);
  return {
    mark: before.mark,
    iframeSrcUnchanged: true,
    iframeReloaded: false,
    noAdditionalPlayCalls: true,
    noNetworkDuringRotate: true,
    bgm: {
      before: { paused: before.audioPaused, time: before.audioTime, plays: before.plays },
      portrait: { paused: portrait.inner.audioPaused, time: portrait.inner.audioTime },
      landscape: { paused: back.inner.audioPaused, time: back.inner.audioTime },
    },
    preserved: {
      star: before.star, wish: before.wish, panelKeptOpen: 'gallery', selectedPhoto: before.selectedPhoto,
    },
    logicalViewport: {
      portrait: { width: portrait.inner.innerWidth, height: portrait.inner.innerHeight },
      landscape: { width: back.inner.innerWidth, height: back.inner.innerHeight },
    },
    portraitCountdown,
    fireworkToast,
    screenshots: ['docs/evidence/web-live-rotate-portrait.png', 'docs/evidence/web-live-rotate-portrait-stage.png', 'docs/evidence/web-live-rotate-landscape.png'],
  };
}

async function runDockSmoke(frame) {
  const out = {};
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '1', { timeout: 10000 });
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '0', { timeout: 10000 });
  out.star = true;

  await frame.locator('#dock [data-action="firework"]').click();
  await frame.waitForTimeout(250);
  out.fireworkToast = (await frame.locator('#toast').textContent()).trim();

  await frame.locator('#dock [data-action="sleigh"]').click();
  await frame.waitForTimeout(350);
  out.sleigh = (await frame.locator('#dock [data-action="sleigh"] .dock-label').textContent()).trim();

  await frame.locator('#dock [data-action="snow"]').click();
  await frame.waitForFunction(
    () => document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') === 'true',
    { timeout: 5000 },
  );
  out.snowPressed = await frame.locator('#dock [data-action="snow"]').getAttribute('aria-pressed');

  await frame.locator('#dock [data-action="wish"]').click();
  await frame.waitForFunction(() => document.querySelector('#panel')?.dataset.panel === 'wish', { timeout: 8000 });
  const quick = frame.locator('#panel [data-quick]').first();
  await quick.click();
  const wish = (await frame.locator('#wishInput').inputValue()).trim();
  assert.ok(wish.length > 0, '许愿输入为空');
  await frame.locator('#wishSubmit').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.classList.contains('hidden') && document.querySelector('#wishFloat')?.classList.contains('in'),
    { timeout: 8000 },
  );
  out.wish = (await frame.locator('#wishFloat').textContent()).trim();
  assert.equal(out.wish, wish);

  await frame.locator('#dock [data-action="gallery"]').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.dataset.panel === 'gallery' && document.querySelectorAll('#photoGrid .photo-tile').length >= 8,
    { timeout: 8000 },
  );
  await frame.locator('#photoGrid .photo-tile').nth(1).click();
  await frame.waitForFunction(() => document.querySelector('#photoGrid .photo-tile.selected'), { timeout: 5000 });
  out.gallery = await frame.locator('#photoGrid .photo-tile').count();
  out.gallerySelected = await frame.locator('#photoGrid .photo-tile.selected').getAttribute('aria-label');
  await closePanelAndWait(frame);

  await frame.locator('#dock [data-action="card"]').click();
  await frame.waitForFunction(() => document.querySelector('#panel')?.dataset.panel === 'card', { timeout: 8000 });
  await frame.waitForFunction(
    () => { const b = document.querySelector('#cardSave'); return b && !b.disabled; },
    { timeout: 45000 },
  );
  out.card = await frame.locator('#cardSave').isEnabled();
  out.cardPreview = await frame.locator('#cardStage canvas, #cardStage img').count();
  assert.ok(out.card && out.cardPreview > 0, '贺卡预览或保存按钮异常');
  await closePanelAndWait(frame);

  await frame.locator('#dock [data-action="settings"]').click();
  await frame.waitForFunction(() => document.querySelector('#panel')?.dataset.panel === 'settings', { timeout: 8000 });
  out.settings = await frame.evaluate(() => ({
    title: document.querySelector('#panel h2')?.textContent,
    particle: !!document.querySelector('#panel [data-cfg="particleCount"]'),
    gifts: !!document.querySelector('#panel [data-cfg="boxCount"]') && !!document.querySelector('#panel [data-cfg="bellCount"]'),
    colors: document.querySelectorAll('#panel input[type="color"][data-cfg]').length,
    volume: !!document.querySelector('#panel [data-cfg="volume"]'),
    uploadBgm: !!document.querySelector('#panel [data-act="pickBgm"]'),
    hiddenHand: getComputedStyle(document.getElementById('handBtn')).display === 'none',
  }));
  assert.ok(out.settings.particle && out.settings.gifts && out.settings.volume && out.settings.uploadBgm);
  assert.ok(out.settings.colors >= 5);
  assert.ok(out.settings.hiddenHand);
  await closePanelAndWait(frame);
  return out;
}

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-features=msEdgeSidebarV2',
    '--hide-scrollbars',
  ],
});

try {
  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    });
    await context.addInitScript(() => {
      window.__webPlayLog = [];
      const origPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...args) {
        window.__webPlayLog.push({ t: performance.now(), src: this.currentSrc || this.src, muted: this.muted, volume: this.volume, loop: this.loop });
        window.__webLastAudio = this;
        return origPlay.apply(this, args);
      };
    });
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    const badResponses = [];
    const requests = [];
    page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('requestfailed', (r) => failedRequests.push({ url: r.url(), error: r.failure()?.errorText }));
    page.on('response', (r) => {
      requests.push(r.url());
      if (r.status() >= 400) badResponses.push({ url: r.url(), status: r.status() });
    });

    const url = `${liveBase}index.html?live=${stamp}&viewport=${vp.name}`;
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(
      () => document.querySelector('#xmasFrame')?.contentDocument?.querySelector('#gate .gate-inner')?.classList.contains('ready'),
      { timeout: 90000 },
    );
    let frame = page.frames().find((f) => /\/app\.html(\?|$)/.test(f.url()));
    assert.ok(frame, `${vp.name}: 找不到同源 app.html iframe`);
    await frame.waitForFunction(() => {
      const el = document.querySelector('#enterBtn');
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && parseFloat(cs.opacity || '0') > 0.95;
    }, { timeout: 15000 });
    const readyMs = Date.now() - t0;
    const buttonVisibleMs = Date.now() - t0;
    await frame.waitForTimeout(200);

    const initialPlayLog = (await frame.evaluate(() => window.__webPlayLog || [])).length;
    assert.equal(initialPlayLog, 0, `${vp.name}: 初次打开不应自动播放 BGM`);
    const gateLayout = await measureApp(frame);
    // iframe 在竖持时被外层旋转 90° 铺满物理视口，但其内部坐标系仍是 844×390 横版；
    // 因此这里必须对 iframe 的 innerWidth/innerHeight 做裁切检查，再由 measureOuter 核对屏幕投影。
    assert.ok(gateLayout.enter.left >= 0 && gateLayout.enter.right <= gateLayout.innerWidth && gateLayout.enter.top >= 0 && gateLayout.enter.bottom <= gateLayout.innerHeight, `${vp.name}: 门页按钮被裁切`);
    assert.ok(gateLayout.enterVisible, `${vp.name}: 门页按钮未显示`);
    const summary = {
      viewport: `${vp.width}x${vp.height}`,
      rotated: vp.rotated,
      readyMs,
      buttonVisibleMs,
      initialPlayLog,
      gate: { layout: gateLayout, outer: await measureOuter(page, vp, gateLayout) },
    };
    await page.screenshot({ path: path.join(evidenceDir, `web-live-gate${vp.suffix}.png`) });
    console.log(`[web-live] ${vp.name}: gate ready in ${readyMs}ms, layout=${summary.gate.outer.layout}, rotation=${summary.gate.outer.rotationDeg}, logical=${JSON.stringify(summary.gate.outer.logicalViewport)}`);

    // 常驻 BGM 按钮：播放 → 暂停（两个视口都点；主视口保存详细音频状态）
    await frame.locator('#webMusicBtn').click();
    await frame.waitForFunction(() => {
      const a = window.__webLastAudio;
      return a && !a.paused && (window.__webPlayLog?.length || 0) >= 1
        && document.getElementById('webMusicBtn')?.getAttribute('aria-pressed') === 'true';
    }, { timeout: 30000 });
    const audioAfterCue = await frame.evaluate(() => {
      const a = window.__webLastAudio;
      return {
        paused: a.paused, muted: a.muted, volume: a.volume, loop: a.loop,
        src: a.currentSrc || a.src, readyState: a.readyState, currentTime: a.currentTime,
        cuePressed: document.getElementById('webMusicBtn').getAttribute('aria-pressed'),
        cueText: document.getElementById('webMusicBtn').textContent.trim(),
        playCalls: window.__webPlayLog.length,
      };
    });
    assert.equal(audioAfterCue.paused, false);
    assert.equal(audioAfterCue.muted, false);
    assert.equal(audioAfterCue.loop, true);
    assert.ok(/\/audio\/bgm\.mp3(\?|$)/.test(audioAfterCue.src), `BGM 地址异常: ${audioAfterCue.src}`);
    assert.equal(audioAfterCue.cuePressed, 'true');
    summary.audioAfterCue = audioAfterCue;
    await frame.locator('#webMusicBtn').click();
    await frame.waitForFunction(() => window.__webLastAudio?.paused === true && document.getElementById('webMusicBtn')?.getAttribute('aria-pressed') === 'false', { timeout: 8000 });
    summary.audioPausedByCue = await frame.evaluate(() => ({
      paused: window.__webLastAudio.paused,
      cuePressed: document.getElementById('webMusicBtn').getAttribute('aria-pressed'),
    }));

    // 门页「拆礼物」→ 开场，BGM 重新播放
    await frame.locator('#enterBtn').click();
    await frame.waitForFunction(() => document.querySelector('#app')?.dataset.mode === 'intro', { timeout: 20000 });
    await frame.waitForTimeout(900);
    await frame.waitForFunction(() => window.__webLastAudio && !window.__webLastAudio.paused, { timeout: 30000 });
    const intro = await frame.evaluate(() => ({
      mode: document.querySelector('#app')?.dataset.mode,
      audioPaused: window.__webLastAudio.paused,
      audioMuted: window.__webLastAudio.muted,
      cuePressed: document.getElementById('webMusicBtn').getAttribute('aria-pressed'),
      playCalls: window.__webPlayLog.length,
      beatText: document.querySelector('#beatCard')?.innerText.replace(/\s+/g, ' ').slice(0, 120) || '',
    }));
    assert.equal(intro.mode, 'intro');
    assert.equal(intro.audioPaused, false);
    assert.equal(intro.audioMuted, false);
    assert.equal(intro.cuePressed, 'true');
    summary.intro = intro;
    await page.screenshot({ path: path.join(evidenceDir, `web-live-intro${vp.suffix}.png`) });
    console.log(`[web-live] ${vp.name}: intro OK, playCalls=${intro.playCalls}`);

    // 跳过开场 → 树舞台
    await frame.locator('#skipBtn').click();
    await frame.waitForFunction(() => document.querySelector('#app')?.dataset.mode === 'stage', { timeout: 20000 });
    await frame.waitForTimeout(1100);
    const stage = await measureApp(frame);
    stage.mode = await frame.evaluate(() => document.querySelector('#app')?.dataset.mode);
    stage.outer = await measureOuter(page, vp, stage);
    assert.equal(stage.mode, 'stage');
    assert.ok(stage.docScrollWidth <= stage.innerWidth + 0.5, `${vp.name}: 树舞台横向溢出`);
    assert.ok(stage.blessing.includes('可可老师') && stage.blessing.includes('徐可'), `${vp.name}: 祝福语缺少名字`);
    assert.ok(stage.dockButtons.length >= 8, `${vp.name}: Dock 按钮数量不足`);
    assert.ok(stage.canvas.width > 0 && stage.canvas.height > 0, `${vp.name}: WebGL 画布尺寸异常`);
    assert.ok(stage.dock && stage.dock.top >= 0 && stage.dock.bottom <= stage.innerHeight + 0.5, `${vp.name}: Dock 超出逻辑视口`);
    assert.ok(stage.cue && stage.cue.bottom <= stage.dock.top + 0.5, `${vp.name}: BGM 按钮压住 Dock`);
    assert.equal(stage.audioPaused, false, `${vp.name}: 树舞台 BGM 应继续播放`);
    assert.ok(stage.cueText.includes('播放中'));
    summary.countdown = await assertCountdown(frame, vp.name);
    console.log(`[web-live] ${vp.name}: countdown OK (${summary.countdown.before.title} → ${summary.countdown.after.title}, ${summary.countdown.secondsElapsed}s elapsed)`);
    await page.screenshot({ path: path.join(evidenceDir, `web-live-stage${vp.suffix}.png`) });
    console.log(`[web-live] ${vp.name}: stage OK: ${stage.dockButtons.length} buttons, canvas ${stage.canvas.width}x${stage.canvas.height}, blessing contains both names`);

    // 全部 8 个 Dock 功能（含真实点击）与设置面板
    const interactions = await runDockSmoke(frame);
    assert.equal(interactions.snowPressed, 'true');
    assert.ok(interactions.fireworkToast.includes('烟花'));
    assert.ok(/雪橇/.test(interactions.sleigh));
    summary.interactions = interactions;
    await page.screenshot({ path: path.join(evidenceDir, `web-live-stage-snow${vp.suffix}.png`) });

    // 运行中横竖切换：844×390 横持 → 390×844 竖持（旋转 90°）→ 转回横持；iframe 不重载、状态不丢。
    if (vp.primary) {
      summary.rotateInPlace = await runRotateInPlaceLive(page, frame, requests, liveBase);
      const r = summary.rotateInPlace;
      console.log(`[web-live] ${vp.name}: rotate-in-place OK: portrait logical=${JSON.stringify(r.logicalViewport.portrait)}, iframeReloaded=${r.iframeReloaded}, bgmKept=${!r.bgm.portrait.paused && !r.bgm.landscape.paused}, countdown=${r.portraitCountdown.secondsElapsed}s, newRequests=0`);
    }

    const external = [...new Set(requests.filter((u) => {
      if (u.startsWith('blob:') || u.startsWith('data:')) return false;
      return !u.startsWith(liveBase) && !u.startsWith('https://zsf2196712353-ui.github.io/keke-xmas-web');
    }))];
    const resourceTimings = await frame.evaluate(() => performance.getEntriesByType('resource')
      .filter((e) => /main\.jsbundle|\/audio\/bgm\.mp3|app\.html|manifest\.webmanifest/.test(e.name))
      .map((e) => ({ name: e.name.replace(/\?.*$/, ''), durationMs: Math.round(e.duration), transferBytes: e.transferSize, decodedBytes: e.decodedBodySize })));
    summary.resources = resourceTimings;
    summary.requests = { list: requests, bad: badResponses, failed: failedRequests, external };
    summary.pageErrors = pageErrors;
    summary.consoleErrors = consoleErrors;
    if (badResponses.length) console.error('[web-live] 4xx/5xx:', JSON.stringify(badResponses, null, 2));
    if (failedRequests.length) console.error('[web-live] failed:', JSON.stringify(failedRequests, null, 2));
    assert.equal(badResponses.length, 0, `${vp.name}: 线上出现 4xx/5xx`);
    assert.equal(failedRequests.length, 0, `${vp.name}: 线上出现失败请求`);
    assert.equal(pageErrors.length, 0, `${vp.name}: 线上 pageerror: ${pageErrors.join(' | ')}`);
    assert.equal(consoleErrors.length, 0, `${vp.name}: 线上 console.error: ${consoleErrors.join(' | ')}`);
    assert.equal(external.length, 0, `${vp.name}: 线上出现外部请求`);

    if (vp.primary) report.browser = summary; else report.portrait = summary;
    await context.close();
  }
} finally {
  await browser.close();
}

report.finishedAt = new Date().toISOString();
report.result = 'pass';
report.notes = [
  'index.html 是轻量横版舞台壳，真实应用在 app.html（同源 iframe）；竖持物理屏时外层顺时针旋转 90°，iframe 内始终为横版逻辑视口。',
  '横屏 844×390 与竖持 390×844 两个无头 Chromium iPhone 12 视口均实际加载线上 HTTPS 资源、播放 BGM 并点击全部 Dock 功能；这不是实体 iPhone/iOS Safari 实测。',
  '主视口额外执行运行中横竖切换：844×390 → 390×844 → 844×390，断言 iframe 不重载（window 标记保留、src 未改写、无额外 play 调用、无新网络请求），BGM 持续播放，面板/相册选中卡/星光/愿望等状态原样保留，竖持下烟花与倒计时仍可用。',
  '网页版首屏不内联约 22MB 手势模型并隐藏手势按钮；其余交互与 App 共用同一份场景逻辑。',
  'BGM 为独立 audio/bgm.mp3（Ikson - Christmas），SHA-256 与 App 内置 BGM 一致。',
];
fs.writeFileSync(path.join(evidenceDir, 'web-live-verify.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`[web-live] ALL PASS → docs/evidence/web-live-verify.json (${report.startedAt} → ${report.finishedAt})`);
