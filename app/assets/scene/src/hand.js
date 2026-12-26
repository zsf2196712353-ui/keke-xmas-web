// 摄像头手势：MediaPipe HandLandmarker（模型 / WASM 全部随离线页内嵌，不依赖外网）。
// 输出统一手势：OPEN（张开五指 → 星尘散开）、PINCH（拇指与食指捏合 → 星尘散开）、HOVER（移动 / 握拳 → 悬停星光）。
import { HandLandmarker } from '@mediapipe/tasks-vision';

const DEV_BASE = './mediapipe';
let shared = null; // 同一页面只初始化一次 WASM / 模型

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToBlobUrl(bytes, type) {
  return URL.createObjectURL(new Blob([bytes], { type }));
}

async function resolveAssets() {
  const inline = window.__XMAS_HAND__;
  if (inline && inline.model && inline.loader && inline.wasm) {
    const loaderText = new TextDecoder('utf-8').decode(b64ToBytes(inline.loader));
    const loaderUrl = bytesToBlobUrl(new TextEncoder().encode(loaderText), 'text/javascript');
    const wasmUrl = bytesToBlobUrl(b64ToBytes(inline.wasm), 'application/wasm');
    return {
      wasmFileset: { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl },
      modelBytes: b64ToBytes(inline.model),
      revoke: [loaderUrl, wasmUrl],
    };
  }
  // 开发预览（tools/serve.mjs）走同目录文件，行为与内嵌版本一致。
  const [loaderRes, wasmRes, modelRes] = await Promise.all([
    fetch(`${DEV_BASE}/vision_wasm_internal.js`),
    fetch(`${DEV_BASE}/vision_wasm_internal.wasm`),
    fetch(`${DEV_BASE}/hand_landmarker.task`),
  ]);
  if (!loaderRes.ok || !wasmRes.ok || !modelRes.ok) throw new Error('手势模型文件缺失');
  const loaderText = await loaderRes.text();
  const wasmUrl = bytesToBlobUrl(new Uint8Array(await wasmRes.arrayBuffer()), 'application/wasm');
  const loaderUrl = bytesToBlobUrl(new TextEncoder().encode(loaderText), 'text/javascript');
  return {
    wasmFileset: { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl },
    modelBytes: new Uint8Array(await modelRes.arrayBuffer()),
    revoke: [loaderUrl, wasmUrl],
  };
}

async function getLandmarker() {
  if (shared) return shared;
  const assets = await resolveAssets();
  const options = delegate => ({
    baseOptions: { modelAssetBuffer: assets.modelBytes, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5,
  });
  let landmarker;
  try {
    landmarker = await HandLandmarker.createFromOptions(assets.wasmFileset, options('GPU'));
  } catch (gpuErr) {
    try {
      landmarker = await HandLandmarker.createFromOptions(assets.wasmFileset, options('CPU'));
    } catch (cpuErr) {
      assets.revoke.forEach(url => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } });
      throw cpuErr;
    }
  }
  shared = { landmarker };
  return shared;
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

/** 根据 21 个手部关键点判断手势；像素坐标让不同宽高比的捏合阈值保持一致。 */
export function classifyHand(landmarks, videoW, videoH) {
  const w = Math.max(1, videoW), h = Math.max(1, videoH);
  const p = landmarks.map(m => ({ x: m.x * w, y: m.y * h }));
  const palm = dist(p[0], p[9]);
  if (palm < 8) return { gesture: 'HOVER', fingers: 0 };
  const ex = i => dist(p[i], p[0]) > dist(p[({ 8: 6, 12: 10, 16: 14, 20: 18 })[i]], p[0]) * 1.16;
  const extended = [8, 12, 16, 20].filter(ex).length;
  const thumbOut = dist(p[4], p[17]) > dist(p[2], p[17]) * 1.12;
  const pinchGap = dist(p[4], p[8]);
  if (pinchGap < palm * 0.36 && dist(p[4], p[8]) < dist(p[8], p[6]) * 0.92) {
    return { gesture: 'PINCH', fingers: extended, pinchGap, fist: false };
  }
  // 五指张开：至少 3 根长指伸直，且拇指也离开掌心。
  if (extended >= 3 && thumbOut) return { gesture: 'OPEN', fingers: extended + 1, fist: false };
  // 握拳：四根长指都收拢，拇指不一定规则；用于「握拳 1 秒 → 下雪」。
  return { gesture: 'HOVER', fingers: extended, fist: extended === 0 };
}

/**
 * 创建手势控制器。调用方负责 start()/stop()，并监听 onUpdate({present,gesture,x,y,strength})。
 * x / y 为 0..1 的屏幕坐标（已做自拍镜像，和人的左右直觉一致）。
 */
export function createHandController({ video, overlay, onUpdate, onStatus }) {
  let running = false;
  let stream = null;
  let landmarker = null;
  let raf = 0;
  let lastVideoTime = -1;
  let lastDetect = 0;
  let lastSeen = 0;
  let failedFrames = 0;
  let smoothX = 0.5, smoothY = 0.5;
  let stable = 'NONE', candidate = 'NONE', candidateSince = 0;
  const ctx = overlay ? overlay.getContext('2d') : null;

  const emit = (present, gesture, strength = 0, fist = false) => {
    onUpdate?.({ present, gesture, x: smoothX, y: smoothY, strength, fist: !!fist });
  };
  const setGest = (raw, now) => {
    if (raw === stable) { candidate = raw; return stable; }
    if (raw !== candidate) { candidate = raw; candidateSince = now; return stable; }
    const hold = stable === 'OPEN' || stable === 'PINCH' ? 260 : 110;
    if (now - candidateSince >= hold) stable = raw;
    return stable;
  };

  function drawOverlay(landmarks, gesture) {
    if (!ctx || !overlay) return;
    const cw = overlay.width, ch = overlay.height;
    if (!cw || !ch) return;
    ctx.clearRect(0, 0, cw, ch);
    if (!landmarks) return;
    const col = gesture === 'OPEN' ? '#ffe58a' : gesture === 'PINCH' ? '#ff93ba' : '#8ff5d2';
    const links = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
    ctx.lineWidth = Math.max(1.5, cw / 110);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.9;
    for (const [a, b] of links) {
      ctx.beginPath(); ctx.moveTo(landmarks[a].x * cw, landmarks[a].y * ch); ctx.lineTo(landmarks[b].x * cw, landmarks[b].y * ch); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    for (const i of [4, 8, 12, 16, 20]) {
      ctx.beginPath(); ctx.arc(landmarks[i].x * cw, landmarks[i].y * ch, Math.max(2, cw / 60), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (!landmarker || !video || video.readyState < 2) return;
    if (now - lastDetect < 40) return; // 约 25 fps，给 3D 渲染留出 GPU
    lastDetect = now;
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    try {
      const res = landmarker.detectForVideo(video, now);
      failedFrames = 0;
      const lm = res?.landmarks?.[0];
      if (lm && lm.length >= 21) {
        lastSeen = now;
        const info = classifyHand(lm, video.videoWidth, video.videoHeight);
        const gesture = setGest(info.gesture, now);
        const targetX = 1 - lm[8].x, targetY = lm[8].y; // 食指指尖，已镜像
        smoothX += (targetX - smoothX) * (gesture === 'HOVER' ? 0.3 : 0.18);
        smoothY += (targetY - smoothY) * (gesture === 'HOVER' ? 0.3 : 0.18);
        const strength = gesture === 'OPEN' ? 1 : gesture === 'PINCH' ? 0.9 : 0;
        drawOverlay(lm, gesture);
        emit(true, gesture, strength, info.fist && gesture === 'HOVER');
      } else {
        if (now - lastSeen > 360 && stable !== 'NONE') { stable = 'NONE'; candidate = 'NONE'; }
        if (now - lastSeen > 360) { drawOverlay(null); emit(false, 'NONE', 0); }
      }
    } catch (err) {
      failedFrames++;
      if (failedFrames > 25) {
        onStatus?.('error', '手势识别运行不稳定，已自动关闭，请重试');
        stop();
      }
    }
  }

  async function start() {
    if (running) return false;
    running = true;
    lastVideoTime = -1; lastDetect = 0; lastSeen = performance.now(); failedFrames = 0;
    stable = 'NONE'; candidate = 'NONE'; smoothX = 0.5; smoothY = 0.5;
    try {
      onStatus?.('loading', '正在准备手势模型…');
      const holder = await getLandmarker();
      if (!running) return false;
      landmarker = holder.landmarker;
      onStatus?.('loading', '正在打开前置摄像头…');
      if (!navigator.mediaDevices?.getUserMedia) {
        const e = new Error('unsupported'); e.name = 'NotSupportedError'; throw e;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } },
      });
      if (!running) {
        stream.getTracks().forEach(t => t.stop()); stream = null; return false;
      }
      video.srcObject = stream;
      video.muted = true; video.playsInline = true;
      await video.play();
      if (overlay) { overlay.width = 320; overlay.height = 180; }
      onStatus?.('active', '把手放进镜头里：张开五指或轻轻一捏，星尘会为你散开');
      raf = requestAnimationFrame(loop);
      return true;
    } catch (err) {
      running = false;
      try { stream?.getTracks().forEach(t => t.stop()); } catch { /* ignore */ }
      stream = null;
      if (video) { try { video.srcObject = null; } catch { /* ignore */ } }
      let text = '手势开启失败，请重试';
      if (err?.name === 'NotAllowedError') text = '没有获得摄像头权限。请在系统设置里允许相机权限后再点「手势」';
      else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') text = '没有找到可用的前置摄像头';
      else if (err?.name === 'NotReadableError') text = '摄像头正被其他应用占用，关掉相机再试一次';
      else if (err?.name === 'NotSupportedError' || err?.name === 'SecurityError') text = '当前系统 WebView 暂不允许网页使用摄像头，请升级系统 WebView 或换用 Safari / Chrome 打开';
      else if (String(err?.message || '').includes('模型')) text = '手势识别资源加载失败，请重新打包后再试';
      onStatus?.('error', text);
      return false;
    }
  }

  function stop(silent = false) {
    if (!running && !stream) return;
    running = false;
    cancelAnimationFrame(raf);
    try { stream?.getTracks().forEach(t => t.stop()); } catch { /* ignore */ }
    stream = null;
    if (video) { try { video.pause(); } catch { /* ignore */ } try { video.srcObject = null; } catch { /* ignore */ } }
    if (ctx && overlay) ctx.clearRect(0, 0, overlay.width, overlay.height);
    stable = 'NONE'; candidate = 'NONE';
    emit(false, 'NONE', 0);
    if (!silent) onStatus?.('idle', '手势已关闭');
  }

  return {
    start, stop,
    get running() { return running; },
    get gesture() { return stable; },
  };
}
