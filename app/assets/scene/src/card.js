// 竖版电子贺卡：用 Canvas 2D 单独排版，供「保存贺卡」与分享使用（与横屏 3D 场景同一份文案）。
import { COPY, TRACK_TITLE } from './constants.js';

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function star4(g, x, y, r, color, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.fillStyle = color; g.beginPath();
  g.moveTo(x, y - r); g.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y); g.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  g.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y); g.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r); g.fill(); g.restore();
}
function drawTree(g, rng) {
  const cx = 540, baseY = 908, topY = 300, H = baseY - topY;
  // 光池
  const pool = g.createRadialGradient(cx, baseY + 16, 10, cx, baseY + 16, 390);
  pool.addColorStop(0, 'rgba(144,255,222,0.48)'); pool.addColorStop(0.4, 'rgba(90,230,190,0.16)'); pool.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.translate(0, 0); g.scale(1, 0.28); g.fillStyle = pool; g.beginPath(); g.arc(cx, (baseY + 22) / 0.28, 390, 0, Math.PI * 2); g.fill(); g.restore();
  for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(170,255,232,${0.26 - k * 0.05})`; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, baseY + 26, 280 + k * 58, 24 + k * 8, 0, 0, Math.PI * 2); g.stroke(); }
  // 8 层裙边树：越靠下粒子越密、越亮
  const cols = ['#77f4c8', '#b5ffe8', '#ebfff9', '#ffe3ad', '#ffafd0', '#c9b7ff', '#42d6a6'];
  const layers = 8, spread = 400;
  for (let i = 0; i < 2500; i++) {
    const q = rng(); const l = Math.min(layers - 1, Math.floor(layers * Math.pow(q, 1.35)));
    const y0 = topY + (l / layers) * H, y1 = topY + ((l + 1.72) / layers) * H;
    const u = rng(); const y = y0 + (y1 - y0) * u - 24 * u * u * u * (0.6 + rng());
    const yNorm = Math.max(0, Math.min(1, (y - topY) / H));
    const radius = 14 + Math.pow(yNorm, 0.94) * spread;
    const r = radius * (0.18 + 0.82 * Math.pow(rng(), 0.54));
    const th = rng() * Math.PI * 2;
    const x = cx + Math.cos(th) * r * (0.98 + (rng() - 0.5) * 0.1);
    const yy = y + (Math.sin(th) * r) * 0.12;
    const bright = 0.38 + rng() * 0.58, size = rng() < 0.06 ? 4.8 + rng() * 4 : 1.15 + rng() * 2.4;
    g.globalAlpha = bright; g.fillStyle = cols[Math.floor(Math.pow(rng(), 1.25) * cols.length)];
    g.beginPath(); g.arc(x, yy, size, 0, Math.PI * 2); g.fill();
    if (size > 4.2) star4(g, x, yy, size * 3.2, '#fff9ec', 0.85);
  }
  g.globalAlpha = 1;
  // 螺旋光带
  for (let i = 0; i < 520; i++) {
    const t = i / 520, y = baseY - 18 - t * (H - 48), yN = (baseY - y) / H;
    const rad = (14 + yN * spread) * 1.035, th = t * Math.PI * 2 * 5.1 + 0.8;
    const x = cx + Math.cos(th) * rad, yy = y + Math.sin(th) * rad * 0.11;
    g.globalAlpha = 0.55 + rng() * 0.4; g.fillStyle = i % 5 === 0 ? '#ffe0ac' : i % 7 === 0 ? '#ffb6d4' : '#d5fff3';
    g.beginPath(); g.arc(x, yy, 1.8 + rng() * 2.8, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // 树顶粒子爱心 + 十字星芒
  const hx = cx, hy = topY - 62;
  const glow = g.createRadialGradient(hx, hy, 2, hx, hy, 120);
  glow.addColorStop(0, 'rgba(255,192,224,0.46)'); glow.addColorStop(0.45, 'rgba(255,150,205,0.14)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(hx, hy, 120, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 310; i++) {
    const t = rng() * Math.PI * 2, px = 16 * Math.pow(Math.sin(t), 3) / 16, py = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
    const rr = i % 4 < 2 ? 0.94 + rng() * 0.08 : Math.pow(rng(), 0.48);
    const x = hx + px * rr * 58, y = hy - (py - 0.1) * rr * 54;
    g.globalAlpha = 0.55 + rng() * 0.42; g.fillStyle = i % 4 === 0 ? '#ffe4ef' : i % 4 === 1 ? '#ff98c7' : i % 4 === 2 ? '#fff3e3' : '#ffd88b';
    g.beginPath(); g.arc(x, y, 1.2 + rng() * 2.4, 0, Math.PI * 2); g.fill();
  }
  star4(g, hx, hy, 44, '#fff7ea', 0.95); star4(g, hx, hy, 86, '#fff0d8', 0.3);
  g.globalAlpha = 1;
  // 底部礼盒
  const gx = cx + 108, gy = baseY + 12;
  g.fillStyle = '#ff6f91'; rr(g, gx - 28, gy - 38, 58, 44, 6); g.fill();
  g.fillStyle = '#29c7a1'; rr(g, gx - 34, gy - 44, 70, 14, 4); g.fill();
  g.fillStyle = '#ffe2a6'; g.fillRect(gx - 5, gy - 44, 10, 50); g.fillRect(gx - 34, gy - 26, 70, 8);
  g.beginPath(); g.ellipse(gx - 11, gy - 51, 10, 6, -0.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(gx + 11, gy - 51, 10, 6, 0.5, 0, Math.PI * 2); g.fill();
}
/** 返回 {canvas, dataUrl}。seed 改变时星空位置略变，文案不变。 */
export function renderGreetingCard(seed = 1) {
  const W = 1080, H = 1440, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rng = rng32(20261225 + seed * 131);
  // 底色
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#010b0a'); bg.addColorStop(0.34, '#073d34'); bg.addColorStop(0.68, '#031310'); bg.addColorStop(1, '#010807');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const aurora = g.createRadialGradient(540, 590, 40, 540, 600, 660);
  aurora.addColorStop(0, 'rgba(75,230,188,0.30)'); aurora.addColorStop(0.46, 'rgba(32,160,132,0.13)'); aurora.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = aurora; g.fillRect(0, 0, W, H);
  // 远景星尘
  for (let i = 0; i < 240; i++) {
    const x = rng() * W, y = rng() * H * 0.75, r = 0.6 + rng() * 2.2, k = rng();
    g.globalAlpha = 0.25 + rng() * 0.65; g.fillStyle = k < 0.55 ? '#d9fff5' : k < 0.72 ? '#ffe1ad' : k < 0.86 ? '#ffb6d5' : '#cdd8ff';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    if (rng() < 0.06) star4(g, x, y, 8 + rng() * 10, '#fff7e8', 0.7);
  }
  g.globalAlpha = 1;
  // 斜向银河
  for (let i = 0; i < 280; i++) {
    const x = rng() * W, y = 120 + x * 0.42 + (rng() - 0.5) * 230, r = 0.5 + rng() * 1.8;
    g.globalAlpha = 0.12 + rng() * 0.38; g.fillStyle = rng() < 0.7 ? '#c7fff1' : '#ffe1b3'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // 边框
  g.strokeStyle = 'rgba(206,255,240,0.2)'; g.lineWidth = 2; rr(g, 30, 30, W - 60, H - 60, 34); g.stroke();
  g.strokeStyle = 'rgba(206,255,240,0.34)'; g.lineWidth = 3;
  [[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]].forEach(([x, y, sx, sy]) => { g.beginPath(); g.moveTo(x + sx * 58, y); g.lineTo(x, y); g.lineTo(x, y + sy * 58); g.stroke(); });
  // 顶部小字
  g.textAlign = 'center'; g.fillStyle = 'rgba(194,255,236,0.76)'; g.font = '27px "ZCOOL KuaiLe", "Microsoft YaHei", sans-serif';
  g.fillText('A  L I T T L E  G I F T  F O R  可可老师  ·  2 0 2 6', 540, 92);
  drawTree(g, rng);
  // 文案：英文手写体 → TO → 问候 → 四行诗 → 祝语
  g.textAlign = 'center';
  g.shadowColor = 'rgba(255,157,199,0.6)'; g.shadowBlur = 22;
  g.fillStyle = '#ffc7dd'; g.font = '400 112px "Great Vibes", "Segoe Script", cursive'; g.fillText('Merry Christmas', 540, 1044);
  g.shadowBlur = 12;
  g.fillStyle = '#ffe2ee'; g.font = '34px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif'; g.fillText(COPY.to, 540, 1104);
  g.shadowBlur = 10; g.fillStyle = '#ff9dc6'; g.font = '38px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif'; g.fillText(COPY.greet, 540, 1158);
  g.shadowBlur = 0; g.fillStyle = '#f2e9e3'; g.font = '31px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif';
  COPY.verse.forEach((line, i) => g.fillText(line, 540, 1216 + i * 45));
  g.fillStyle = '#c4ffe9'; g.font = '29px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif'; g.fillText(COPY.closing, 540, 1392);
  g.fillStyle = 'rgba(211,240,232,0.55)'; g.font = '20px "Microsoft YaHei", "PingFang SC", sans-serif'; g.fillText(`${TRACK_TITLE}  ·  for 可可老师 · 徐可`, 540, 1424);
  // 落款小星
  star4(g, 84, 1392, 10, '#ffdca4', 0.85); star4(g, 996, 1392, 10, '#ffdca4', 0.85);
  return { canvas: c, dataUrl: c.toDataURL('image/png') };
}
