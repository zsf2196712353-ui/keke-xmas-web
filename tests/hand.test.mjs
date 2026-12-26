import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyHand } from '../app/assets/scene/src/hand.js';

// 21 个 MediaPipe 手部关键点的归一化 x/y 合成样本。只验证分类阈值与几何逻辑，
// 不代表真人手识别准确率（后者需要真机 + 真实摄像头）。
function makeHand({ extended = [false, false, false, false], thumbOut = false, pinch = false } = {}) {
  const p = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.65 }));
  p[0] = { x: 0.5, y: 0.9 }; // wrist
  p[9] = { x: 0.5, y: 0.65 }; // palm
  p[1] = { x: 0.45, y: 0.86 };
  p[2] = { x: 0.38, y: 0.82 };
  p[3] = { x: 0.30, y: 0.78 };
  p[4] = thumbOut ? { x: 0.22, y: 0.74 } : { x: 0.47, y: 0.70 };

  const chains = [
    { mcp: 5, x: 0.42, y: 0.62 },
    { mcp: 9, x: 0.50, y: 0.65 },
    { mcp: 13, x: 0.58, y: 0.66 },
    { mcp: 17, x: 0.64, y: 0.70 },
  ];
  chains.forEach(({ mcp, x, y }, i) => {
    p[mcp] = { x, y };
    const pip = mcp + 1, dip = mcp + 2, tip = mcp + 3;
    if (extended[i]) {
      if (i === 0) {
        p[pip] = { x, y: y - 0.07 };
        p[dip] = { x, y: y - 0.14 };
        p[tip] = { x, y: y - 0.21 };
      } else if (i === 3) {
        p[pip] = { x: x + 0.01, y: y - 0.06 };
        p[dip] = { x: x + 0.02, y: y - 0.12 };
        p[tip] = { x: x + 0.02, y: y - 0.17 };
      } else {
        p[pip] = { x, y: y - 0.08 };
        p[dip] = { x, y: y - 0.16 };
        p[tip] = { x, y: y - 0.24 };
      }
    } else {
      // 蜷起：指尖靠近手腕，低于 PIP 的 1.16 倍阈值。
      p[pip] = { x, y: y - 0.06 };
      p[dip] = { x, y: y - 0.04 };
      p[tip] = { x, y: y + 0.01 };
    }
  });

  if (pinch) {
    p[4] = { x: 0.46, y: 0.70 };
    p[6] = { x: 0.42, y: 0.56 };
    p[7] = { x: 0.43, y: 0.63 };
    p[8] = { x: 0.465, y: 0.70 };
  }
  return p;
}

test('张开五指：四指伸直且拇指张开 → OPEN', () => {
  const r = classifyHand(makeHand({ extended: [true, true, true, true], thumbOut: true }), 1000, 1000);
  assert.equal(r.gesture, 'OPEN');
  assert.equal(r.fingers, 5);
  assert.equal(r.fist, false);
});

test('捏合：拇指与食指指尖贴近且明显近于食指 PIP → PINCH', () => {
  const r = classifyHand(makeHand({ extended: [false, true, true, true], thumbOut: false, pinch: true }), 1000, 1000);
  assert.equal(r.gesture, 'PINCH');
  assert.equal(r.fist, false);
  assert.ok(r.pinchGap < 90);
});

test('握拳：四根长指收拢 → HOVER + fist=true', () => {
  const r = classifyHand(makeHand(), 1000, 1000);
  assert.equal(r.gesture, 'HOVER');
  assert.equal(r.fingers, 0);
  assert.equal(r.fist, true);
});

test('手掌离镜头过远（掌长 < 8px）→ HOVER，不误判为手势', () => {
  const p = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + i * 0.00001, y: 0.5 + i * 0.00001 }));
  const r = classifyHand(p, 640, 360);
  assert.deepEqual(r, { gesture: 'HOVER', fingers: 0 });
});

test('长指伸直但拇指未张开 → HOVER（不能误触 OPEN 散开）', () => {
  const r = classifyHand(makeHand({ extended: [true, true, true, true], thumbOut: false }), 1000, 1000);
  assert.equal(r.gesture, 'HOVER');
  assert.equal(r.fingers, 4);
  assert.equal(r.fist, false);
});

test('同一套归一化关键点在 16:9 视频里按像素换算，OPEN 判定保持一致', () => {
  const sample = makeHand({ extended: [true, true, true, true], thumbOut: true });
  assert.equal(classifyHand(sample, 1000, 1000).gesture, 'OPEN');
  assert.equal(classifyHand(sample, 640, 360).gesture, 'OPEN');
  assert.equal(classifyHand(sample, 1920, 1080).gesture, 'OPEN');
});
