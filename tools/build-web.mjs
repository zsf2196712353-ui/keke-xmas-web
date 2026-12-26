// 生成独立网页版（web/）：
//   - 以已经验收过的 app/assets/scene/offline.html 为唯一来源，不修改离线包
//   - 把内联的浏览器应用脚本拆成 web/main.jsbundle
//   - 把 BGM 从 data URI 改成外链 ./audio/bgm.mp3（与源文件逐字节一致）
//   - 补上常驻可见的 BGM 按钮、相对路径的 manifest / 主屏幕图标与 iOS 视口兜底
//   - 首页不再内联约 22MB 的摄像头手势模型（网页版隐藏手势按钮），避免 iPhone 首屏过大
//   - main.jsbundle 用同源 fetch + Blob script 加载，避免 GitHub Pages 对 .jsbundle 返回 octet-stream
//   - 应用本体写入 web/app.html；web/index.html 是外层“横版舞台”壳：
//     物理竖持时把同源 iframe 顺时针旋转 90°，iframe 内始终是完整横版逻辑视口
// 用法：node tools/build-web.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scene = path.join(root, 'app/assets/scene');
const offlinePath = path.join(scene, 'offline.html');
const outDir = path.join(root, 'web');
const audioDir = path.join(outDir, 'audio');

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const sourceHtml = fs.readFileSync(offlinePath, 'utf8');
const bgmSource = fs.readFileSync(path.join(scene, 'audio/bgm.mp3'));

// ── 1. 从 offline.html 拆出内联资源与浏览器应用脚本 ──────────────────────────
const ASSET_TAG = '<script>window.__XMAS_ASSETS__=';
const preludeStart = sourceHtml.indexOf(ASSET_TAG);
if (preludeStart < 0) throw new Error('offline.html 中找不到 __XMAS_ASSETS__ 预置脚本');
const preludeEnd = sourceHtml.indexOf('</script>', preludeStart);
if (preludeEnd < 0) throw new Error('offline.html 的预置脚本没有结束标签');
const prelude = sourceHtml.slice(preludeStart + '<script>'.length, preludeEnd);

// 预置脚本同时含 __XMAS_ASSETS__.bgm 与 __XMAS_HAND__；网页版只保留外链 BGM。
const bgmPattern = /^window\.__XMAS_ASSETS__=\{"bgm":"data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)"\};/;
const bgmMatch = prelude.match(bgmPattern);
if (!bgmMatch) throw new Error('预置脚本的 __XMAS_ASSETS__ 结构不符合预期');
const embeddedBgm = Buffer.from(bgmMatch[1], 'base64');
if (!embeddedBgm.equals(bgmSource)) {
  throw new Error('offline.html 内嵌 BGM 与 app/assets/scene/audio/bgm.mp3 不一致');
}
const webPrelude = 'window.__XMAS_ASSETS__={"bgm":"./audio/bgm.mp3"};';

const APP_OPEN = '<script>\n(()=>{';
const appStart = sourceHtml.indexOf(APP_OPEN, preludeEnd);
if (appStart < 0) throw new Error('offline.html 中找不到内联应用脚本');
const appEnd = sourceHtml.indexOf('\n</script>\n</body>', appStart);
if (appEnd < 0) throw new Error('offline.html 中找不到内联应用脚本的结束位置');
const appJs = sourceHtml.slice(appStart + '<script>\n'.length, appEnd) + '\n';
if (!appJs.startsWith('(()=>{')) throw new Error('拆出的应用脚本不是预期的浏览器 IIFE');

// ── 2. 网页版专用 UI：常驻可见 BGM 按钮 + iOS 安全区/视口兜底 ─────────────────
const HEAD_INJECT = `  <meta name="apple-mobile-web-app-title" content="可可老师的圣诞树">
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="apple-touch-icon" href="./apple-touch-icon.png">
  <link rel="icon" type="image/png" href="./apple-touch-icon.png">
  <style id="web-ios-fix">
    html { height: 100%; -webkit-text-size-adjust: 100%; }
    body { overscroll-behavior: none; }
    #app { height: 100vh; height: 100svh; height: 100dvh; }
    /* 网页版首屏不加载约 22MB 的手势模型；隐藏入口避免点击后进入模型缺失分支。 */
    #handBtn { display: none !important; }
    #webMusicBtn {
      position: fixed;
      left: max(22px, var(--safe-left));
      bottom: max(22px, var(--safe-bottom));
      z-index: 70;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 42px;
      padding: 0 15px 0 9px;
      border-radius: 999px;
      border: 1px solid rgba(124, 255, 217, 0.5);
      background: rgba(5, 28, 23, 0.88);
      color: #e8fff7;
      font: 600 12px/1 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      letter-spacing: 0.04em;
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.35), 0 0 22px rgba(64, 228, 186, 0.16);
      -webkit-backdrop-filter: blur(12px);
      backdrop-filter: blur(12px);
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
      transform: none !important;
      transition: border-color 0.25s ease, background 0.25s ease, transform 0.15s ease;
    }
    #webMusicBtn:active { transform: scale(0.96) !important; }
    #webMusicBtn .cue-ico {
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      flex: 0 0 auto;
      background: rgba(124, 255, 217, 0.16);
      color: #a8ffe6;
      font-size: 11px;
      line-height: 1;
    }
    #webMusicBtn.playing { border-color: rgba(255, 160, 200, 0.58); }
    #webMusicBtn.playing .cue-ico {
      color: #ffd0e2;
      background: rgba(255, 160, 200, 0.16);
      animation: webBgmPulse 1.6s ease-in-out infinite;
    }
    @keyframes webBgmPulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(255, 160, 200, 0.28); }
      50% { box-shadow: 0 0 0 5px rgba(255, 160, 200, 0); }
    }
    @media (max-width: 1100px), (max-height: 520px) {
      #webMusicBtn {
        left: max(10px, var(--safe-left));
        bottom: calc(var(--safe-bottom) + 84px);
        min-height: 40px;
        padding: 0 12px 0 8px;
        font-size: 11px;
      }
    }
    @media (max-width: 1100px) and (max-height: 420px) {
      #webMusicBtn { bottom: calc(var(--safe-bottom) + 78px); }
    }
    @media (prefers-reduced-motion: reduce) {
      #webMusicBtn.playing .cue-ico { animation: none; }
    }
  </style>
`;

const CUE_BUTTON = `  <button id="webMusicBtn" type="button" aria-label="播放圣诞背景音乐" aria-pressed="false" title="播放圣诞背景音乐">
    <span class="cue-ico" aria-hidden="true">▶</span><span class="cue-txt">点击播放 BGM</span>
  </button>
`;

// 这一小段只做 UI 桥接：在真实点击/触摸手势内调用现有 #musicBtn 的监听器；
// 不自动播放、不设置 muted，也不改动原应用脚本的音频逻辑。
const HELPER_SCRIPT = `  <script>
    (function () {
      var cue = document.getElementById('webMusicBtn');
      var nativeBtn = document.getElementById('musicBtn');
      if (!cue || !nativeBtn) return;
      var iconEl = cue.querySelector('.cue-ico');
      var textEl = cue.querySelector('.cue-txt');
      function sync() {
        var playing = !nativeBtn.classList.contains('paused');
        cue.classList.toggle('playing', playing);
        cue.setAttribute('aria-pressed', playing ? 'true' : 'false');
        cue.setAttribute('aria-label', playing ? '暂停圣诞背景音乐' : '播放圣诞背景音乐');
        cue.title = playing ? '暂停圣诞背景音乐' : '播放圣诞背景音乐';
        iconEl.textContent = playing ? '♪' : '▶';
        textEl.textContent = playing ? 'BGM 播放中' : '点击播放 BGM';
      }
      cue.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        nativeBtn.click();
        window.setTimeout(sync, 180);
      });
      new MutationObserver(sync).observe(nativeBtn, {
        attributes: true,
        attributeFilter: ['class', 'aria-pressed']
      });
      window.addEventListener('load', sync);
      sync();
    })();
  </script>
`;

// app.html 是外层舞台里的同源 iframe。外层把真实 env(safe-area-inset-*) 像素值
// 通过首次 URL 参数与后续 postMessage 传进来，写回原来的 --safe-* CSS 变量；
// 只影响留白，不触碰场景、音频、手势或业务状态。
const SAFE_AREA_BRIDGE = `  <script>
    (function () {
      function setSafe(safe) {
        if (!safe) return;
        var root = document.documentElement;
        ['top', 'right', 'bottom', 'left'].forEach(function (key) {
          var value = Number(safe[key]);
          if (isFinite(value) && value >= 0 && value <= 120) {
            root.style.setProperty('--safe-' + key, value.toFixed(2) + 'px');
          }
        });
      }
      var query = new URLSearchParams(location.search);
      setSafe({
        top: query.get('sa_top'), right: query.get('sa_right'),
        bottom: query.get('sa_bottom'), left: query.get('sa_left')
      });
      window.addEventListener('message', function (event) {
        if (event.source !== window.parent) return;
        if (event.data && event.data.type === 'xmas-safe') setSafe(event.data.safe);
      });
    })();
  </script>
`;

// GitHub Pages 对未知扩展名 .jsbundle 返回 application/octet-stream；用同源 fetch 取回后
// 以 Blob URL（text/javascript）执行，既保留 main.jsbundle 文件名，也避开脚本 MIME 限制。
const LOADER_SCRIPT = `  <script>
    (function () {
      function fail(err) {
        var loading = document.getElementById('loading');
        if (loading) {
          loading.textContent = '启动失败：主脚本加载失败，请刷新重试';
          loading.classList.add('fatal');
        }
        console.error('[web] load ./main.jsbundle failed', err);
      }
      fetch('./main.jsbundle', { credentials: 'same-origin' })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        })
        .then(function (code) {
          var url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
          var script = document.createElement('script');
          script.src = url;
          script.onload = function () { URL.revokeObjectURL(url); };
          script.onerror = function () { URL.revokeObjectURL(url); fail(new Error('script error')); };
          document.body.appendChild(script);
        })
        .catch(fail);
    })();
  </script>
`;

// ── 3. 组装 app.html（只替换预置脚本与内联应用脚本，其余 DOM/CSS 原样保留）──
let prefix = sourceHtml.slice(0, preludeStart);
if (!prefix.includes('</head>')) throw new Error('offline.html 缺少 </head>');
prefix = prefix.replace('</head>', () => HEAD_INJECT + '</head>');

const appHtml = [
  prefix,
  CUE_BUTTON,
  SAFE_AREA_BRIDGE,
  '  <script>' + webPrelude + '</script>\n',
  LOADER_SCRIPT,
  HELPER_SCRIPT,
  '</body>\n</html>\n',
].join('');

// 外层壳：只负责把完整的横版舞台放进视口；竖持时整个同源 iframe 顺时针转 90°。
// iframe 内部视口 = 交换后的物理宽高（390×844 竖持 -> 844×390 横版逻辑视口），
// 因此内部媒体查询、canvas 尺寸、祝福与 Dock 排版和物理横持完全一致。
const shellHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
  <meta name="theme-color" content="#020b09">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="可可老师的圣诞树">
  <title>可可老师的圣诞树 · Merry Christmas</title>
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="apple-touch-icon" href="./apple-touch-icon.png">
  <link rel="icon" type="image/png" href="./apple-touch-icon.png">
  <style>
    html, body {
      margin: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #020b09;
      overscroll-behavior: none;
      -webkit-text-size-adjust: 100%;
    }
    body {
      position: fixed;
      inset: 0;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
    }
    #xmasStage {
      position: fixed;
      left: 50%;
      top: 50%;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: #020b09;
      transform-origin: 50% 50%;
      transform: translate(-50%, -50%);
      will-change: transform;
    }
    body[data-layout="rotated"] #xmasStage {
      transform: translate(-50%, -50%) rotate(90deg);
    }
    #xmasFrame {
      display: block;
      width: 100%;
      height: 100%;
      border: 0;
      background: #020b09;
    }
  </style>
</head>
<body data-layout="landscape">
  <div id="xmasStage" aria-label="可可老师的圣诞树 · 默认横版舞台">
    <iframe id="xmasFrame" title="可可老师的圣诞树 · 横版互动场景" allow="autoplay; fullscreen" allowfullscreen scrolling="no"></iframe>
  </div>
  <script>
    (function () {
      var stage = document.getElementById('xmasStage');
      var frame = document.getElementById('xmasFrame');
      var body = document.body;
      var started = false;
      var ticking = false;

      // 探针读取真实安全区像素；inner app 的 env() 在同源 iframe 里不可靠，所以由外层转发。
      var probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = [
        'position:fixed', 'left:-9999px', 'top:-9999px', 'width:0', 'height:0',
        'visibility:hidden', 'pointer-events:none',
        'padding-top:env(safe-area-inset-top,0px)',
        'padding-right:env(safe-area-inset-right,0px)',
        'padding-bottom:env(safe-area-inset-bottom,0px)',
        'padding-left:env(safe-area-inset-left,0px)'
      ].join(';');
      document.body.appendChild(probe);

      function readSafe() {
        var cs = getComputedStyle(probe);
        return {
          top: parseFloat(cs.paddingTop) || 0,
          right: parseFloat(cs.paddingRight) || 0,
          bottom: parseFloat(cs.paddingBottom) || 0,
          left: parseFloat(cs.paddingLeft) || 0
        };
      }

      function applyLayout() {
        ticking = false;
        var vv = window.visualViewport;
        var vw = Math.max(1, Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth));
        var vh = Math.max(1, Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight));
        var rotated = vh > vw;
        var stageW = rotated ? vh : vw;
        var stageH = rotated ? vw : vh;
        var outerSafe = readSafe();
        // 顺时针 90° 时：逻辑左=物理上，逻辑上=物理右，逻辑右=物理下，逻辑下=物理左。
        var safe = rotated
          ? { top: outerSafe.right, right: outerSafe.bottom, bottom: outerSafe.left, left: outerSafe.top }
          : outerSafe;
        stage.style.width = stageW + 'px';
        stage.style.height = stageH + 'px';
        body.dataset.layout = rotated ? 'rotated' : 'landscape';
        document.documentElement.dataset.layout = body.dataset.layout;

        if (!started) {
          var q = new URLSearchParams({
            embed: '1',
            sa_top: safe.top.toFixed(2),
            sa_right: safe.right.toFixed(2),
            sa_bottom: safe.bottom.toFixed(2),
            sa_left: safe.left.toFixed(2)
          });
          frame.src = './app.html?' + q.toString();
          started = true;
        } else if (frame.contentWindow) {
          var target = location.origin && location.origin !== 'null' ? location.origin : '*';
          frame.contentWindow.postMessage({ type: 'xmas-safe', safe: safe }, target);
        }
        frame.dataset.stage = stageW + 'x' + stageH;
        frame.dataset.rotation = rotated ? '90' : '0';
      }

      function schedule() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(applyLayout);
      }

      window.addEventListener('resize', schedule);
      window.addEventListener('orientationchange', function () {
        schedule();
        window.setTimeout(schedule, 180);
        window.setTimeout(schedule, 450);
      });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', schedule);
        window.visualViewport.addEventListener('scroll', schedule);
      }
      frame.addEventListener('load', function () {
        if (frame.contentWindow) {
          var outerSafe = readSafe();
          var rotated = body.dataset.layout === 'rotated';
          var safe = rotated
            ? { top: outerSafe.right, right: outerSafe.bottom, bottom: outerSafe.left, left: outerSafe.top }
            : outerSafe;
          var target = location.origin && location.origin !== 'null' ? location.origin : '*';
          frame.contentWindow.postMessage({ type: 'xmas-safe', safe: safe }, target);
        }
      });
      applyLayout();
    })();
  </script>
</body>
</html>
`;

// ── 4. 写出独立站点 ──────────────────────────────────────────────────────────
fs.mkdirSync(audioDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'app.html'), appHtml);
fs.writeFileSync(path.join(outDir, 'index.html'), shellHtml);
fs.writeFileSync(path.join(outDir, 'main.jsbundle'), appJs);
fs.writeFileSync(path.join(audioDir, 'bgm.mp3'), bgmSource);

const manifest = {
  name: '可可老师的圣诞树',
  short_name: '可可老师的圣诞树',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'landscape',
  background_color: '#020b09',
  theme_color: '#020b09',
  icons: [
    { src: './apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    { src: './icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
};
fs.writeFileSync(
  path.join(outDir, 'manifest.webmanifest'),
  JSON.stringify(manifest, null, 2) + '\n',
);

for (const icon of ['apple-touch-icon.png', 'icon-512.png']) {
  const p = path.join(outDir, icon);
  if (!fs.existsSync(p)) {
    console.warn(`[web] 缺少 ${icon}：请先运行 python tools/make-web-icons.py`);
  }
}

const info = {
  source: 'app/assets/scene/offline.html',
  sourceSha256: sha256(fs.readFileSync(offlinePath)),
  appBytes: Buffer.byteLength(appHtml),
  appSha256: sha256(appHtml),
  indexBytes: Buffer.byteLength(shellHtml),
  indexSha256: sha256(shellHtml),
  jsBytes: Buffer.byteLength(appJs),
  jsSha256: sha256(appJs),
  bgmBytes: bgmSource.length,
  bgmSha256: sha256(bgmSource),
  builtAt: new Date().toISOString(),
};
console.log(JSON.stringify(info, null, 2));
