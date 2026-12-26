// 网页版本地验收：
//   - 用 Node 静态服务器按真实 HTTP 提供 web/（不是 file://）
//   - 校验静态资源、相对路径、无 404 / 无 pageerror
//   - 在 iPhone 横屏/竖屏视口检查无横向溢出、关键控件不被裁切
//   - 验证初次加载不自动播放；点击常驻按钮或“拆礼物”后 BGM 真正开始播放
// 用法：node tools/web-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDir = path.join(root, 'web');
const shots = path.join(root, 'shots');
const evidenceDir = path.join(root, 'docs/evidence');
fs.mkdirSync(shots, { recursive: true });
fs.mkdirSync(evidenceDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.bundle': 'text/javascript; charset=utf-8',
  '.jsbundle': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(u.pathname);
    if (rel === '/') rel = '/index.html';
    const target = path.resolve(webDir, '.' + rel);
    if (!target.startsWith(webDir + path.sep)) {
      res.writeHead(403); res.end('forbidden'); return;
    }
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found'); return;
    }
    const stat = fs.statSync(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': 'no-store',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(target).pipe(res);
  } catch (e) {
    res.writeHead(500); res.end(String(e));
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const executablePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('找不到 Chrome/Edge，请设置 CHROME_PATH');

const report = {
  startedAt: new Date().toISOString(),
  baseUrl,
  static: {},
  browsers: {},
  errors: [],
};

// ── 1. HTTP 资源检查 ────────────────────────────────────────────────────────
const expectedFiles = [
  ['index.html', 'text/html'],
  ['app.html', 'text/html'],
  ['main.jsbundle', 'text/javascript'],
  ['audio/bgm.mp3', 'audio/mpeg'],
  ['manifest.webmanifest', 'application/manifest+json'],
  ['apple-touch-icon.png', 'image/png'],
  ['icon-512.png', 'image/png'],
];
for (const [rel, mimePrefix] of expectedFiles) {
  const url = baseUrl + rel;
  const r = await fetch(url);
  const body = Buffer.from(await r.arrayBuffer());
  const disk = fs.readFileSync(path.join(webDir, rel));
  assert.equal(r.status, 200, `${rel} HTTP ${r.status}`);
  assert.ok((r.headers.get('content-type') || '').startsWith(mimePrefix), `${rel} content-type`);
  assert.equal(sha256(body), sha256(disk), `${rel} 线上内容与磁盘不一致`);
  report.static[rel] = {
    status: r.status,
    contentType: r.headers.get('content-type'),
    bytes: body.length,
    sha256: sha256(body),
  };
}

// ── 2. 静态路径与 HTML 结构检查 ─────────────────────────────────────────────
const html = fs.readFileSync(path.join(webDir, 'app.html'), 'utf8');
const shellHtml = fs.readFileSync(path.join(webDir, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(webDir, 'main.jsbundle'), 'utf8');
const manifestText = fs.readFileSync(path.join(webDir, 'manifest.webmanifest'), 'utf8');
const manifest = JSON.parse(manifestText);

assert.ok(Buffer.byteLength(html) < 3 * 1024 * 1024, `网页首页过大: ${Buffer.byteLength(html)} bytes`);
assert.equal(html.includes("fetch('./main.jsbundle'"), true, '网页应通过同源 fetch 加载 ./main.jsbundle');
assert.equal(html.includes('window.__XMAS_ASSETS__={"bgm":"./audio/bgm.mp3"};'), true);
assert.equal(html.includes('data:audio/mpeg;base64'), false, '网页版不应再内嵌 BGM');
assert.equal(html.includes('window.__XMAS_HAND__='), false, '网页版首屏不应内联约 22MB 手势模型');
assert.equal(html.includes('#handBtn { display: none !important; }'), true, '网页版应隐藏手势按钮');
assert.equal(html.includes('<link rel="icon" type="image/png" href="./apple-touch-icon.png">'), true, '应显式声明 favicon，避免浏览器请求 /favicon.ico 得到 404');
assert.equal(/file:\/\//i.test(html), false, 'HTML 不应包含 file://');
assert.equal(/\bC:\\\\|localhost|127\.0\.0\.1/i.test(html), false, 'HTML 不应包含本机绝对路径');
assert.equal(js.startsWith('(()=>{'), true);
assert.equal(/<script[^>]+src="(?!(\.\/|data:))/i.test(html), false, '不应有非相对脚本');
assert.equal(/<link[^>]+href="(?!(\.\/|data:))/i.test(html), false, '不应有非相对样式/清单/图标');
// 外层壳：固定舞台 + 同源 iframe，竖持时由 JS 旋转 90°；不加载外部脚本/样式。
assert.equal(Buffer.byteLength(shellHtml) < 20 * 1024, true, '外层横版舞台壳应保持轻量');
assert.equal(shellHtml.includes('<iframe id="xmasFrame"'), true, '外层页面必须包含横版舞台 iframe');
assert.equal(shellHtml.includes("frame.src = './app.html?'"), true, 'iframe 应在首次布局完成后指向 ./app.html');
assert.equal(shellHtml.includes('rotate(90deg)'), true, '外层页面必须包含竖持 90° 旋转样式');
assert.equal(shellHtml.includes("type: 'xmas-safe'"), true, '外层应传递安全区变量');
assert.equal(/file:\/\//i.test(shellHtml), false, '外层壳不应包含 file://');
assert.equal(/\bC:\\\\|localhost|127\.0\.0\.1/i.test(shellHtml), false, '外层壳不应包含本机绝对路径');
assert.equal(/<script[^>]+src=/i.test(shellHtml), false, '外层壳不应加载外部脚本');
assert.equal(/<link[^>]+href="(?!(\.\/|data:))/i.test(shellHtml), false, '外层壳不应加载外部样式/资源');
assert.equal(html.includes("event.data.type === 'xmas-safe'"), true, 'app.html 应接收外层安全区消息');
assert.equal(html.includes('event.source !== window.parent'), true, 'app.html 只应接受父窗口的安全区消息');
for (const icon of manifest.icons) {
  assert.ok(icon.src.startsWith('./'), `manifest icon 非相对路径: ${icon.src}`);
  assert.ok(fs.existsSync(path.join(webDir, icon.src)), `manifest icon 缺失: ${icon.src}`);
}
assert.equal(manifest.start_url, './');
assert.equal(manifest.display, 'standalone');
report.staticChecks = {
  shell: 'index.html -> iframe ./app.html',
  app: 'app.html (same-origin iframe content)',
  relativeScript: './main.jsbundle',
  relativeBgm: './audio/bgm.mp3',
  inlineBgmRemoved: true,
  handAssetsRemovedForFastFirstPaint: true,
  manifestStartUrl: manifest.start_url,
  icons: manifest.icons.map((i) => i.src),
};

// ── 3. 浏览器与视口检查 ─────────────────────────────────────────────────────
const viewports = [
  { name: 'iphone-se-landscape-667x375', width: 667, height: 375, primary: false },
  { name: 'iphone-12-landscape-844x390', width: 844, height: 390, primary: true },
  { name: 'iphone-15-promax-landscape-932x430', width: 932, height: 430, primary: false },
  { name: 'iphone-12-portrait-390x844', width: 390, height: 844, primary: false, rotated: true },
];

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

async function measureLayout(frame, phase) {
  const data = await frame.evaluate((phaseName) => {
    const selectors = phaseName === 'gate'
      ? ['#enterBtn', '#webMusicBtn']
      : phaseName === 'intro'
        ? ['#webMusicBtn', '#skipBtn']
        : ['#dock', '#webMusicBtn', '.brand', '#qualityBtn', '#musicBtn', '#settingsQuick', '#blessing'];
    const out = {
      phase: phaseName,
      innerWidth, innerHeight,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      items: {},
    };
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) { out.items[sel] = { missing: true }; continue; }
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out.items[sel] = {
        x: r.x, y: r.y, left: r.left, right: r.right, top: r.top, bottom: r.bottom,
        width: r.width, height: r.height,
        visible: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.01 && r.width > 0 && r.height > 0,
      };
    }
    return out;
  }, phase);

  assert.ok(data.docScrollWidth <= data.innerWidth + 0.5,
    `${phase}: 横向溢出 docScrollWidth=${data.docScrollWidth} innerWidth=${data.innerWidth}`);
  assert.ok(data.bodyScrollWidth <= data.innerWidth + 0.5,
    `${phase}: 横向溢出 bodyScrollWidth=${data.bodyScrollWidth} innerWidth=${data.innerWidth}`);
  for (const [sel, r] of Object.entries(data.items)) {
    if (r.missing) throw new Error(`${phase}: 缺少 ${sel}`);
    if (!r.visible) {
      // 只有明确不要求可见的装饰/可选区才允许隐藏；关键控件必须可见。
      if (!['#blessing', '#qualityBtn'].includes(sel)) throw new Error(`${phase}: 关键控件不可见 ${sel}`);
      continue;
    }
    assert.ok(r.left >= -1 && r.right <= data.innerWidth + 1,
      `${phase}: ${sel} 横向被裁切 left=${r.left.toFixed(1)} right=${r.right.toFixed(1)} vw=${data.innerWidth}`);
    assert.ok(r.top >= -1 && r.bottom <= data.innerHeight + 1,
      `${phase}: ${sel} 纵向被裁切 top=${r.top.toFixed(1)} bottom=${r.bottom.toFixed(1)} vh=${data.innerHeight}`);
  }
  if (phase === 'stage') {
    const dock = data.items['#dock'];
    const cue = data.items['#webMusicBtn'];
    if (dock.visible && cue.visible) {
      assert.ok(cue.bottom <= dock.top + 0.5,
        `stage: 播放按钮压到 Dock cue.bottom=${cue.bottom.toFixed(1)} dock.top=${dock.top.toFixed(1)}`);
    }
  }
  return data;
}

async function measureOuter(page, vp, appLayout) {
  const outer = await page.evaluate(() => {
    const stage = document.getElementById('xmasStage');
    const frame = document.getElementById('xmasFrame');
    const r = frame.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    const cs = getComputedStyle(stage);
    const m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
    return {
      layout: document.body.dataset.layout,
      htmlLayout: document.documentElement.dataset.layout,
      stage: { left: sr.left, top: sr.top, right: sr.right, bottom: sr.bottom, width: sr.width, height: sr.height },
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
  assert.equal(outer.rotationDeg, vp.rotated ? 90 : 0, `${vp.name}: 外层舞台旋转角度 ${outer.rotationDeg}`);
  assert.equal(outer.rotationData, vp.rotated ? '90' : '0');
  assert.equal(outer.stageData, `${logicalW}x${logicalH}`);
  assert.ok(/app\.html\?embed=1&/.test(outer.frameSrc || ''), `${vp.name}: iframe 未指向 app.html`);
  assert.equal(outer.frameCount, 1, `${vp.name}: 应只有一个横版舞台 iframe`);
  assert.ok(outer.touchAction.includes('manipulation'), `${vp.name}: 外层未放宽快速点击识别`);
  // 舞台与 iframe 的投影矩形必须恰好填满物理视口，超出 1px 即视为被裁切。
  for (const [key, label] of [['stage', '舞台'], ['frame', 'iframe']]) {
    const box = outer[key];
    assert.ok(box.left >= -1 && box.top >= -1 && box.right <= vp.width + 1 && box.bottom <= vp.height + 1,
      `${vp.name}: ${label}越界 ${JSON.stringify(box)}`);
    assert.ok(Math.abs(box.width - vp.width) <= 1.5 && Math.abs(box.height - vp.height) <= 1.5,
      `${vp.name}: ${label}未铺满视口 ${box.width}x${box.height} != ${vp.width}x${vp.height}`);
  }
  assert.ok(outer.outerScrollW <= outer.innerW + 0.5 && outer.outerScrollH <= outer.innerH + 0.5,
    `${vp.name}: 外层页面出现滚动 ${outer.outerScrollW}x${outer.outerScrollH}`);

  // iframe 内部永远是横版逻辑视口，所以原场景的媒体查询、canvas 宽度与指针坐标无需改写。
  assert.equal(appLayout.innerWidth, logicalW, `${vp.name}: iframe 逻辑宽应为 ${logicalW}`);
  assert.equal(appLayout.innerHeight, logicalH, `${vp.name}: iframe 逻辑高应为 ${logicalH}`);
  assert.ok(appLayout.docScrollWidth <= appLayout.innerWidth + 0.5, `${vp.name}: iframe 内横向溢出`);

  const safeVars = await page.frameLocator('#xmasFrame').locator('html').evaluate((el) => {
    const cs = getComputedStyle(el);
    return ['top', 'right', 'bottom', 'left'].map((k) => cs.getPropertyValue('--safe-' + k).trim());
  });
  assert.deepEqual(safeVars, ['0.00px', '0.00px', '0.00px', '0.00px'], `${vp.name}: 安全区未通过外层桥接写入`);

  return {
    layout: outer.layout,
    rotationDeg: outer.rotationDeg,
    frameBox: outer.frame,
    stageBox: outer.stage,
    logicalViewport: { width: logicalW, height: logicalH },
    safeVars,
  };
}

async function closePanelAndWait(frame) {
  await frame.locator('#panelClose').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.classList.contains('hidden') && !document.querySelector('#panel')?.dataset.panel,
    { timeout: 10000 },
  );
}

async function runDockSmoke(frame, vp, shots, page) {
  const out = {};

  // 1. 星光：散开 / 聚拢
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '1', { timeout: 10000 });
  out.starOn = await frame.locator('#dock [data-action="star"]').getAttribute('aria-pressed');
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '0', { timeout: 10000 });
  out.starOff = await frame.locator('#dock [data-action="star"]').getAttribute('aria-pressed');

  // 2. 烟花：至少出现一波粒子与提示
  await frame.locator('#dock [data-action="firework"]').click();
  await frame.waitForTimeout(250);
  out.fireworkToast = await frame.locator('#toast').textContent();

  // 3. 雪橇：启动后进入冷却倒计时
  await frame.locator('#dock [data-action="sleigh"]').click();
  await frame.waitForTimeout(350);
  out.sleigh = await frame.locator('#dock [data-action="sleigh"] .dock-label').textContent();
  out.sleighPressed = await frame.locator('#dock [data-action="sleigh"]').getAttribute('aria-pressed');

  // 4. 下雪：切换暴风雪
  await frame.locator('#dock [data-action="snow"]').click();
  await frame.waitForFunction(
    () => document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') === 'true',
    { timeout: 5000 },
  );
  out.snowPressed = await frame.locator('#dock [data-action="snow"]').getAttribute('aria-pressed');
  out.snowToast = await frame.locator('#toast').textContent();
  if (vp.primary) {
    await frame.waitForTimeout(900);
    await page.screenshot({ path: path.join(shots, `web-snow-${vp.name}.png`) });
    await frame.locator('#dock [data-action="snow"]').click();
    await frame.waitForFunction(
      () => document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') === 'false',
      { timeout: 5000 },
    );
  }

  // 5. 许愿池：快速文案 → 输入 → 挂上树梢
  await frame.locator('#dock [data-action="wish"]').click();
  await frame.waitForFunction(() => document.querySelector('#panel')?.dataset.panel === 'wish', { timeout: 8000 });
  const quick = frame.locator('#panel [data-quick]').first();
  const wishText = (await quick.textContent()).trim();
  await quick.click();
  out.wishInput = await frame.locator('#wishInput').inputValue();
  assert.equal(out.wishInput, wishText, `${vp.name}: 许愿快捷文案未填入输入框`);
  await frame.locator('#wishSubmit').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.classList.contains('hidden') && document.querySelector('#wishFloat')?.classList.contains('in'),
    { timeout: 8000 },
  );
  out.wishFloat = (await frame.locator('#wishFloat').textContent()).trim();
  assert.equal(out.wishFloat, wishText, `${vp.name}: 愿望没有挂上树梢`);

  // 6. 回忆相册：选一张照片挂到树旁
  await frame.locator('#dock [data-action="gallery"]').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.dataset.panel === 'gallery' && document.querySelectorAll('#photoGrid .photo-tile').length >= 8,
    { timeout: 8000 },
  );
  out.galleryCount = await frame.locator('#photoGrid .photo-tile').count();
  await frame.locator('#photoGrid .photo-tile').nth(1).click();
  await frame.waitForFunction(() => document.querySelector('#photoGrid .photo-tile.selected'), { timeout: 5000 });
  out.gallerySelected = await frame.locator('#photoGrid .photo-tile.selected').getAttribute('aria-label');
  out.galleryDeleteEnabled = await frame.locator('#panel [data-act="deletePhoto"]').isEnabled();
  assert.ok(out.galleryDeleteEnabled, `${vp.name}: 相册选中后“移出当前”仍不可用`);
  await closePanelAndWait(frame);

  // 7. 贺卡：把当前粒子树画成竖版贺卡，画完好才允许保存
  await frame.locator('#dock [data-action="card"]').click();
  await frame.waitForFunction(() => document.querySelector('#panel')?.dataset.panel === 'card', { timeout: 8000 });
  await frame.waitForFunction(
    () => { const b = document.querySelector('#cardSave'); return b && !b.disabled; },
    { timeout: 45000 },
  );
  out.cardSaveEnabled = await frame.locator('#cardSave').isEnabled();
  out.cardPreview = await frame.locator('#cardStage canvas, #cardStage img').count();
  assert.ok(out.cardSaveEnabled && out.cardPreview > 0, `${vp.name}: 贺卡没有预览或保存按钮不可用`);
  await closePanelAndWait(frame);

  // 8. 设置：打开完整面板，确认粒子/礼物/配色/音量/本地 BGM 都在
  await frame.locator('#dock [data-action="settings"]').click();
  await frame.waitForFunction(() => document.querySelector('#panel')?.dataset.panel === 'settings', { timeout: 8000 });
  out.settings = await frame.evaluate(() => ({
    title: document.querySelector('#panel h2')?.textContent,
    particle: !!document.querySelector('#panel [data-cfg="particleCount"]'),
    gifts: !!document.querySelector('#panel [data-cfg="boxCount"]') && !!document.querySelector('#panel [data-cfg="bellCount"]'),
    colors: document.querySelectorAll('#panel input[type="color"][data-cfg]').length,
    volume: !!document.querySelector('#panel [data-cfg="volume"]'),
    quality: [...document.querySelectorAll('#panel [data-quality]')].map((b) => b.dataset.quality),
    uploadBgm: !!document.querySelector('#panel [data-act="pickBgm"]'),
    hiddenHand: getComputedStyle(document.getElementById('handBtn')).display === 'none',
  }));
  assert.ok(out.settings.particle && out.settings.gifts && out.settings.volume, `${vp.name}: 设置项不完整`);
  assert.ok(out.settings.colors >= 5, `${vp.name}: 配色项不足`);
  assert.deepEqual(out.settings.quality, ['smooth', 'balanced', 'high']);
  assert.ok(out.settings.uploadBgm, `${vp.name}: 缺少本地 BGM 入口`);
  assert.ok(out.settings.hiddenHand, `${vp.name}: 网页版手势按钮应保持隐藏`);
  await closePanelAndWait(frame);

  return out;
}

// 运行中横竖切换：外层从 0° 切到 90° 再切回，iframe 不能重新加载，BGM 与已做的交互状态要原样保留。
async function runRotateInPlace(page, frame, vp, shots, requests) {
  // 先制造明确的交互状态：星光切到「漂浮」；再打开相册选中第 2 张（面板保持打开），
  // 用于验证「面板打开 + 选中卡」这类瞬时 UI 状态在旋转后也原样保留。
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '1', { timeout: 10000 });
  await frame.locator('#dock [data-action="gallery"]').click();
  await frame.waitForFunction(
    () => document.querySelector('#panel')?.dataset.panel === 'gallery' && document.querySelectorAll('#photoGrid .photo-tile').length >= 8,
    { timeout: 8000 },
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
      snow: document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') ?? null,
      focusCard: Number.isInteger(st.focusCard) ? st.focusCard : null,
      cards: Array.isArray(st.cards) ? st.cards.length : null,
      mode: st.mode ?? null,
      weather: typeof st.weather === 'boolean' ? st.weather : null,
      panel: document.querySelector('#panel')?.dataset.panel ?? null,
      selectedPhoto: document.querySelector('#photoGrid .photo-tile.selected')?.getAttribute('aria-label') ?? null,
      dockButtons: document.querySelectorAll('#dock button').length,
    };
  });
  async function expectLayout(layout, rotation, logicalW, logicalH, vpName) {
    try {
      await page.waitForFunction(([lay, rot, size]) => {
        const f = document.getElementById('xmasFrame');
        return document.body.dataset.layout === lay && f?.dataset.rotation === String(rot) && f?.dataset.stage === size;
      }, [layout, rotation, `${logicalW}x${logicalH}`], { timeout: 10000 });
    } catch (e) {
      const snap = await page.evaluate(() => {
        const f = document.getElementById('xmasFrame');
        const vv = window.visualViewport;
        return {
          layout: document.body.dataset.layout, rot: f?.dataset.rotation, stage: f?.dataset.stage,
          iw: innerWidth, ih: innerHeight, vv: vv ? [vv.width, vv.height, vv.scale] : null,
          src: f?.getAttribute('src'),
        };
      });
      throw new Error(`${vpName}: expectLayout(${layout}, ${rotation}, ${logicalW}x${logicalH}) 超时，当前=${JSON.stringify(snap)}`);
    }
    await page.waitForTimeout(900);
    const outer = await readOuter();
    assert.equal(outer.layout, layout, `${vpName}: 旋转后外层 data-layout=${outer.layout}`);
    assert.equal(outer.rotationDeg, rotation, `${vpName}: 旋转后舞台角度=${outer.rotationDeg}`);
    assert.equal(outer.rotationData, String(rotation), `${vpName}: 旋转后 iframe data-rotation=${outer.rotationData}`);
    assert.equal(outer.stageData, `${logicalW}x${logicalH}`, `${vpName}: 旋转后逻辑舞台=${outer.stageData}`);
    assert.equal(outer.frameCount, 1, `${vpName}: 旋转后 iframe 数量=${outer.frameCount}`);
    for (const [key, box] of [['stage', outer.stageBox], ['frame', outer.frameBox]]) {
      assert.ok(box.left >= -1 && box.top >= -1 && box.width >= outer.innerW - 1.5 && box.height >= outer.innerH - 1.5,
        `${vpName}: 旋转后 ${key} 未铺满视口 ${JSON.stringify(box)}`);
    }
    const inner = await readInner();
    assert.equal(inner.innerWidth, logicalW, `${vpName}: 旋转后 iframe 逻辑宽=${inner.innerWidth}`);
    assert.equal(inner.innerHeight, logicalH, `${vpName}: 旋转后 iframe 逻辑高=${inner.innerHeight}`);
    return { outer, inner };
  }

  const before = await frame.evaluate(() => {
    window.__rotateMark = 'kept-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const a = window.__webLastAudio;
    const st = window.KK?.state || {};
    return {
      mark: window.__rotateMark,
      plays: (window.__webPlayLog || []).length,
      audioTime: a ? a.currentTime : null,
      audioPaused: a ? a.paused : null,
      star: document.querySelector('#app')?.dataset.star ?? null,
      wish: document.querySelector('#wishFloat')?.textContent.trim() ?? null,
      snow: document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') ?? null,
      focusCard: Number.isInteger(st.focusCard) ? st.focusCard : null,
      cards: Array.isArray(st.cards) ? st.cards.length : null,
      mode: st.mode ?? null,
      weather: typeof st.weather === 'boolean' ? st.weather : null,
      panel: document.querySelector('#panel')?.dataset.panel ?? null,
      selectedPhoto: document.querySelector('#photoGrid .photo-tile.selected')?.getAttribute('aria-label') ?? null,
    };
  });
  const beforeOuter = await readOuter();
  const requestsBefore = requests.length;
  assert.equal(before.star, '1');
  assert.equal(before.audioPaused, false, `${vp.name}: 旋转前 BGM 应在播放`);
  assert.ok(before.wish && before.wish.length > 0, `${vp.name}: 旋转前应有已挂树梢的愿望`);
  assert.ok(before.focusCard >= 0 && before.cards === 8, `${vp.name}: 旋转前应有选中的相册卡（focusCard=${before.focusCard}, cards=${before.cards}）`);
  assert.equal(before.panel, 'gallery', `${vp.name}: 旋转前相册面板应处于打开状态`);
  assert.ok(before.selectedPhoto, `${vp.name}: 旋转前相册面板应有选中的相册卡`);

  // 1) 844×390 横持 → 390×844 竖持（外层顺时针 90°，内部仍是 844×390）
  await page.setViewportSize({ width: vp.height, height: vp.width });
  const portrait = await expectLayout('rotated', 90, vp.width, vp.height, `${vp.name}→竖持`);
  assert.equal(portrait.outer.src, beforeOuter.src, `${vp.name}: 旋转后 iframe 的 src 被改写（疑似重载）`);
  assert.equal(portrait.inner.mark, before.mark, `${vp.name}: 竖持后 iframe 的 window 标记丢失（iframe 被重新加载）`);
  assert.equal(portrait.inner.plays, before.plays, `${vp.name}: 旋转触发了额外的 audio.play()（播放器被重建）`);
  assert.equal(portrait.inner.audioPaused, false, `${vp.name}: 竖持后 BGM 被暂停`);
  assert.ok(portrait.inner.audioTime !== null && portrait.inner.audioTime + 0.05 >= before.audioTime,
    `${vp.name}: 竖持后 BGM 进度倒退 ${before.audioTime} → ${portrait.inner.audioTime}`);
  assert.ok(portrait.inner.audioSrc && /\/audio\/bgm\.mp3$/.test(portrait.inner.audioSrc), `${vp.name}: 竖持后音频地址异常`);
  assert.equal(portrait.inner.star, before.star, `${vp.name}: 竖持后星光状态丢失`);
  assert.equal(portrait.inner.wish, before.wish, `${vp.name}: 竖持后愿望浮字丢失`);
  assert.equal(portrait.inner.snow, before.snow, `${vp.name}: 竖持后下雪状态丢失`);
  assert.equal(portrait.inner.weather, before.weather, `${vp.name}: 竖持后降雪天气状态丢失`);
  assert.equal(portrait.inner.focusCard, before.focusCard, `${vp.name}: 竖持后相册选中索引丢失 ${before.focusCard} → ${portrait.inner.focusCard}`);
  assert.equal(portrait.inner.cards, before.cards, `${vp.name}: 竖持后相册卡片数变化`);
  assert.equal(portrait.inner.panel, 'gallery', `${vp.name}: 竖持后相册面板被关闭（瞬时 UI 状态丢失）`);
  assert.equal(portrait.inner.selectedPhoto, before.selectedPhoto, `${vp.name}: 竖持后相册选中卡丢失`);
  assert.equal(portrait.inner.mode, before.mode, `${vp.name}: 竖持后星光模式状态丢失`);
  assert.ok(portrait.inner.dockButtons >= 8, `${vp.name}: 竖持后 Dock 按钮数不足`);
  assert.equal(requests.length, requestsBefore, `${vp.name}: 旋转过程中产生了新的网络请求 ${JSON.stringify(requests.slice(requestsBefore))}`);

  // 竖持后继续操作：先关掉相册面板，再验证下雪可切换、烟花有提示、倒计时继续按秒走
  await frame.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'web-rotate-portrait-panel-390x844.png') });
  await closePanelAndWait(frame);
  const snowNow = portrait.inner.snow === 'true' ? 'false' : 'true';
  await frame.locator('#dock [data-action="snow"]').click();
  await frame.waitForFunction(
    (want) => document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') === want,
    snowNow, { timeout: 5000 });
  await frame.locator('#dock [data-action="snow"]').click();
  await frame.waitForFunction(
    (want) => document.querySelector('#dock [data-action="snow"]')?.getAttribute('aria-pressed') === want,
    portrait.inner.snow, { timeout: 5000 });
  await frame.locator('#dock [data-action="firework"]').click();
  await frame.waitForTimeout(250);
  const fireworkToast = await frame.locator('#toast').textContent();
  assert.ok(fireworkToast.includes('烟花'), `${vp.name}: 竖持后点烟花没有提示`);
  const portraitCountdown = await assertCountdown(frame, `${vp.name}→竖持`);
  await page.screenshot({ path: path.join(shots, 'web-rotate-portrait-390x844.png') });

  // 2) 再转回 844×390 横持：仍是同一个 iframe 与同一份状态
  await page.setViewportSize({ width: vp.width, height: vp.height });
  const back = await expectLayout('landscape', 0, vp.width, vp.height, `${vp.name}→转回横持`);
  assert.equal(back.outer.src, beforeOuter.src, `${vp.name}: 转回横持后 iframe src 被改写`);
  assert.equal(back.inner.mark, before.mark, `${vp.name}: 转回横持后 iframe 被重新加载`);
  assert.equal(back.inner.plays, before.plays, `${vp.name}: 转回横持后播放器被重建`);
  assert.equal(back.inner.audioPaused, false, `${vp.name}: 转回横持后 BGM 被暂停`);
  assert.equal(back.inner.star, before.star, `${vp.name}: 转回横持后星光状态丢失`);
  assert.equal(back.inner.wish, before.wish, `${vp.name}: 转回横持后愿望浮字丢失`);
  assert.equal(back.inner.panel, null, `${vp.name}: 转回横持后相册面板应保持已关闭`);
  assert.equal(back.inner.weather, before.weather, `${vp.name}: 转回横持后降雪天气状态丢失`);
  assert.equal(back.inner.cards, before.cards, `${vp.name}: 转回横持后相册卡片数变化`);
  assert.equal(back.inner.mode, before.mode, `${vp.name}: 转回横持后星光模式状态丢失`);
  assert.equal(requests.length, requestsBefore, `${vp.name}: 旋转往返过程中产生了新的网络请求`);
  await page.screenshot({ path: path.join(shots, 'web-rotate-landscape-844x390.png') });

  // 收尾：把星光关回「聚拢」，不影响后续断言
  await frame.locator('#dock [data-action="star"]').click();
  await frame.waitForFunction(() => document.querySelector('#app')?.dataset.star === '0', { timeout: 10000 });

  return {
    mark: before.mark,
    iframeSrcUnchanged: true,
    noAdditionalPlayCalls: true,
    noNetworkDuringRotate: true,
    bgm: {
      before: { paused: before.audioPaused, time: before.audioTime, plays: before.plays },
      portrait: { paused: portrait.inner.audioPaused, time: portrait.inner.audioTime },
      landscape: { paused: back.inner.audioPaused, time: back.inner.audioTime },
    },
    preserved: {
      star: before.star, mode: before.mode, wish: before.wish, snow: before.snow, weather: before.weather,
      focusCardWhilePanelOpen: before.focusCard, selectedPhotoWhilePanelOpen: before.selectedPhoto,
      panelKeptOpenDuringRotate: 'gallery', cards: before.cards,
    },
    logicalViewport: { portrait: { width: portrait.inner.innerWidth, height: portrait.inner.innerHeight }, landscape: { width: back.inner.innerWidth, height: back.inner.innerHeight } },
    portraitCountdown,
    fireworkToast,
    screenshots: ['shots/web-rotate-portrait-panel-390x844.png', 'shots/web-rotate-portrait-390x844.png', 'shots/web-rotate-landscape-844x390.png'],
  };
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
        window.__webPlayLog.push({
          t: performance.now(),
          src: this.currentSrc || this.src,
          muted: this.muted,
          volume: this.volume,
          loop: this.loop,
        });
        window.__webLastAudio = this;
        return origPlay.apply(this, args);
      };
    });
    const page = await context.newPage();
    const pageErrors = [];
    const failedResponses = [];
    const badResponses = [];
    const requests = [];
    page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
    page.on('requestfailed', (r) => failedResponses.push({ url: r.url(), err: r.failure()?.errorText }));
    page.on('response', (r) => {
      requests.push(r.url());
      if (r.status() >= 400) badResponses.push({ url: r.url(), status: r.status() });
    });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    const url = new URL(`index.html?viewport=${vp.name}`, baseUrl).href;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(
      () => document.querySelector('#xmasFrame')?.contentDocument?.querySelector('#gate .gate-inner')?.classList.contains('ready'),
      { timeout: 90000 },
    );
    let frame = page.frames().find((f) => /\/app\.html(\?|$)/.test(f.url()));
    assert.ok(frame, `${vp.name}: 找不到同源 app.html iframe`);

    // 门页按钮有约 1 秒的入场淡入；快网络下脚本更早启动，必须等它真正可见再量布局。
    await frame.waitForFunction(() => {
      const el = document.querySelector('#enterBtn');
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '0') > 0.95;
    }, { timeout: 15000 });
    await frame.waitForTimeout(150);

    // 初次加载：没有自动播放
    const initialPlayLog = await frame.evaluate(() => window.__webPlayLog || []);
    assert.equal(initialPlayLog.length, 0, `${vp.name}: 初始加载不应自动调用 play()`);
    const gateLayout = await measureLayout(frame, 'gate');
    const summary = {
      viewport: `${vp.width}x${vp.height}`,
      rotated: !!vp.rotated,
      initialPlayLog: initialPlayLog.length,
      layouts: { gate: gateLayout },
    };
    summary.outer = { gate: await measureOuter(page, vp, gateLayout) };
    await page.screenshot({ path: path.join(shots, `web-gate-${vp.name}.png`) });

    if (vp.primary) {
      // 常驻按钮：首次点击 → 播放；再点击 → 暂停
      await frame.locator('#webMusicBtn').click();
      await frame.waitForFunction(() => {
        const a = window.__webLastAudio;
        return a && !a.paused && (window.__webPlayLog?.length || 0) >= 1
          && document.getElementById('webMusicBtn')?.getAttribute('aria-pressed') === 'true';
      }, { timeout: 15000 });
      const playingAfterCue = await frame.evaluate(() => {
        const a = window.__webLastAudio;
        const cue = document.getElementById('webMusicBtn');
        return {
          paused: a.paused, muted: a.muted, volume: a.volume, loop: a.loop,
          src: a.currentSrc || a.src,
          cuePressed: cue.getAttribute('aria-pressed'),
          cueText: cue.textContent.trim(),
          cueClass: cue.className,
          playLog: window.__webPlayLog,
        };
      });
      assert.equal(playingAfterCue.paused, false);
      assert.equal(playingAfterCue.muted, false);
      assert.ok(playingAfterCue.volume > 0.5 && playingAfterCue.volume <= 1);
      assert.equal(playingAfterCue.loop, true);
      assert.ok(/\/audio\/bgm\.mp3$/.test(playingAfterCue.src), `音频地址异常: ${playingAfterCue.src}`);
      assert.equal(playingAfterCue.cuePressed, 'true');
      assert.ok(playingAfterCue.cueText.includes('播放中'));
      summary.audioByCue = playingAfterCue;

      await frame.locator('#webMusicBtn').click();
      await frame.waitForFunction(() => {
        return window.__webLastAudio?.paused === true
          && document.getElementById('webMusicBtn')?.getAttribute('aria-pressed') === 'false';
      }, { timeout: 5000 });
      summary.audioPausedBySecondCue = await frame.evaluate(() => ({
        paused: window.__webLastAudio.paused,
        cuePressed: document.getElementById('webMusicBtn').getAttribute('aria-pressed'),
      }));
      assert.equal(summary.audioPausedBySecondCue.cuePressed, 'false');
    }

    // 点门页进入开场：首次“拆礼物”直接触发 BGM
    await frame.locator('#enterBtn').click();
    await frame.waitForFunction(() => document.querySelector('#app')?.dataset.mode === 'intro', { timeout: 20000 });
    await frame.waitForTimeout(900);
    await frame.waitForFunction(() => {
      const a = window.__webLastAudio;
      return a && !a.paused;
    }, { timeout: 15000 });
    const introAudio = await frame.evaluate(() => ({
      playCalls: window.__webPlayLog.length,
      paused: window.__webLastAudio.paused,
      muted: window.__webLastAudio.muted,
      cuePressed: document.getElementById('webMusicBtn').getAttribute('aria-pressed'),
    }));
    assert.equal(introAudio.paused, false, `${vp.name}: 点“拆礼物”后 BGM 未播放`);
    assert.equal(introAudio.muted, false);
    assert.equal(introAudio.cuePressed, 'true');
    summary.audioAfterEnter = introAudio;
    const introLayout = await measureLayout(frame, 'intro');
    summary.layouts.intro = introLayout;
    summary.outer.intro = await measureOuter(page, vp, introLayout);
    if (vp.primary || vp.rotated) {
      await page.screenshot({ path: path.join(shots, `web-intro-${vp.name}.png`) });
    }

    // 跳过开场进入树舞台
    await frame.locator('#skipBtn').click();
    await frame.waitForFunction(() => document.querySelector('#app')?.dataset.mode === 'stage', { timeout: 20000 });
    await frame.waitForTimeout(900);
    const stageLayout = await measureLayout(frame, 'stage');
    summary.layouts.stage = stageLayout;
    summary.outer.stage = await measureOuter(page, vp, stageLayout);
    summary.stageText = await frame.evaluate(() => ({
      title: document.querySelector('.brand-text strong')?.textContent,
      blessing: document.querySelector('#blessing')?.innerText.replace(/\s+/g, ' ').slice(0, 400),
      dockButtons: [...document.querySelectorAll('#dock button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()),
      canvas: { width: document.querySelector('#scene')?.width, height: document.querySelector('#scene')?.height },
      cueText: document.getElementById('webMusicBtn')?.textContent.trim(),
      beautify: window.KK?.beautify,
    }));
    assert.ok(summary.stageText.blessing.includes('可可老师'));
    assert.ok(summary.stageText.blessing.includes('徐可'));
    assert.ok(summary.stageText.dockButtons.length >= 8);
    assert.ok(summary.stageText.canvas.width > 0 && summary.stageText.canvas.height > 0);
    assert.ok(summary.stageText.beautify?.haloEnabled, '背光应启用');
    assert.ok(summary.stageText.beautify?.fringeRatio > 0, '外缘针叶应启用');
    assert.ok(summary.stageText.beautify?.pearls > 0, '珍珠灯串应启用');
    await page.screenshot({ path: path.join(shots, `web-stage-${vp.name}.png`) });

    // 倒计时：真实读数按秒推进，横屏与竖持都必须通过。
    summary.countdown = await assertCountdown(frame, vp.name);

    // 全部 8 个 Dock 功能 + 星光/暴风雪状态 + 音频/设置，横屏与竖持都完整点击。
    summary.interactions = await runDockSmoke(frame, vp, shots, page);
    assert.equal(summary.interactions.snowPressed, 'true');
    assert.ok(summary.interactions.fireworkToast.includes('烟花'));
    assert.ok(/雪橇/.test(summary.interactions.sleigh));
    assert.equal(summary.interactions.starOn, 'true');
    assert.equal(summary.interactions.starOff, 'false');

    // 运行中横竖切换（844×390 ↔ 390×844）：iframe 不重载、BGM 不断、已做的交互状态保留。
    if (vp.primary) {
      summary.rotateInPlace = await runRotateInPlace(page, frame, vp, shots, requests);
    }

    summary.responses = {
      total: requests.length,
      bad: badResponses,
      failed: failedResponses,
      external: [...new Set(requests.filter((u) => !u.startsWith(baseUrl) && !u.startsWith('data:') && !u.startsWith('blob:')))],
    };
    summary.consoleErrors = errors;
    assert.equal(badResponses.length, 0, `${vp.name}: 有 4xx/5xx 请求 ${JSON.stringify(badResponses)}`);
    assert.equal(failedResponses.length, 0, `${vp.name}: 有失败请求 ${JSON.stringify(failedResponses)}`);
    assert.equal(pageErrors.length, 0, `${vp.name}: pageerror ${pageErrors.join(' | ')}`);
    assert.equal(summary.responses.external.length, 0,
      `${vp.name}: 出现了外部网络请求 ${JSON.stringify(summary.responses.external)}`);

    // 检查音频资源确实从相对路径加载且为 200
    const audioResponses = requests.filter((u) => u.endsWith('/audio/bgm.mp3'));
    assert.ok(audioResponses.length >= 1, `${vp.name}: 没有请求 audio/bgm.mp3`);
    summary.audioRequests = audioResponses.length;

    report.browsers[vp.name] = summary;
    await context.close();
    console.log(`[web-test] PASS ${vp.name}: ${JSON.stringify({
      layout: summary.outer.gate.layout,
      rotation: summary.outer.gate.rotationDeg,
      logicalViewport: summary.outer.gate.logicalViewport,
      gateOverflow: summary.layouts.gate.docScrollWidth - summary.layouts.gate.innerWidth,
      stageOverflow: summary.layouts.stage.docScrollWidth - summary.layouts.stage.innerWidth,
      stageCueText: summary.stageText.cueText,
      audioRequests: summary.audioRequests,
      countdown: {
        before: summary.countdown.before.title,
        after: summary.countdown.after.title,
        secondsElapsed: summary.countdown.secondsElapsed,
      },
      interactions: {
        star: !!summary.interactions.starOn,
        fireworks: summary.interactions.fireworkToast,
        sleigh: summary.interactions.sleigh,
        snow: summary.interactions.snowPressed,
        wish: summary.interactions.wishFloat,
        gallery: summary.interactions.galleryCount,
        card: summary.interactions.cardSaveEnabled,
        settings: summary.interactions.settings.title,
      },
      totalRequests: summary.responses.total,
      rotateInPlace: summary.rotateInPlace
        ? {
          iframeReloaded: false,
          bgmKept: !summary.rotateInPlace.bgm.portrait.paused && !summary.rotateInPlace.bgm.landscape.paused,
          logicalViewport: summary.rotateInPlace.logicalViewport,
          portraitCountdown: `${summary.rotateInPlace.portraitCountdown.secondsElapsed}s`,
        }
        : undefined,
    })}`);
  }
} finally {
  await browser.close();
  server.close();
}

report.finishedAt = new Date().toISOString();
report.result = 'pass';
fs.writeFileSync(path.join(evidenceDir, 'web-verify.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`[web-test] ALL PASS — report: docs/evidence/web-verify.json`);
