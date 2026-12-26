// 离线 Three.js 场景：全部几何/光效程序化生成，无外部纹理、模型或网络请求。
// 约定：本文件不读写 DOM 状态，只负责把 main.js 传来的 view 渲染成画面。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { QUALITY, ALBUM_SEED, DEFAULT_CONFIG, BEAUTIFY } from './constants.js';

const TAU = Math.PI * 2;
const BASE_Y = -3.2;
const TOP_Y = 4.8;
const H = TOP_Y - BASE_Y;
const BASE_R = 3.35;
const LAYERS = 8;
const TIER = H / LAYERS;
const MAX_MAIN = QUALITY.high.main;
const MAX_RIBBON = QUALITY.high.ribbon;
const MAX_HEART = QUALITY.high.heart;
const MAX_BELLS = 600;
const MAX_BOXES = 600;
const MAX_SNOW = QUALITY.high.snow;
const MAX_FIRE = 2200;
const MAX_SLEIGH = 1800;
const MAX_FRINGE = Math.ceil(MAX_MAIN * BEAUTIFY.fringeRatio);
const MAX_PEARLS = Math.ceil(Math.max(...Object.values(BEAUTIFY.pearls)));

const HERO = { dist: 18.8, targetY: 0.72, offX: 1.65, offY: 0.55, fov: 38 };
const TOPPER_Y = TOP_Y + 0.92;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hexVec(hex) {
  const c = new THREE.Color();
  try { c.set(hex); } catch { c.set('#ffffff'); }
  // shader 直接写帧缓冲，不经过内置色彩空间转换：这里取显示值（sRGB）更可控。
  const s = hex.replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map(x => x + x).join('') : s, 16);
  if (Number.isNaN(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function coneRadius(y) {
  const v = clamp(1 - (y - BASE_Y) / H, 0, 1);
  return BASE_R * Math.pow(v, 0.96);
}

/** 树体采样：u 从枝层顶部(0)向下垂到裙缘(1)，r 向外扩、y 略下垂。 */
function sampleTree(rng, opt = {}) {
  let l = Math.floor(LAYERS * Math.pow(rng(), 1.45));
  l = Math.min(LAYERS - 1, l);
  const y0 = BASE_Y + l * TIER;
  const u = rng();
  const yTop = y0 + TIER * (1 - u);
  let y = yTop - 0.47 * u * u * u + (rng() - 0.5) * 0.065;
  const outer = coneRadius(yTop) + 0.27 * u + 0.045 * Math.sin(u * 23 + l * 1.7);
  const inner = coneRadius(y0 + TIER) * 0.5;
  const radial = opt.surface
    ? 0.99 + (rng() - 0.5) * 0.055
    : 0.66 + 0.38 * Math.pow(rng(), 0.42);
  let r = (inner + (outer - inner) * Math.pow(u, 0.82)) * radial;
  if (l === LAYERS - 1) r *= 0.4 + 0.6 * (1 - u * 0.35);
  if (rng() < 0.028) {
    // 少量树干/内部体积粒子，让旋转时树不是空壳。
    r = 0.12 + 0.3 * rng();
    y = BASE_Y + 0.15 + rng() * H * 0.9;
  }
  const th = rng() * TAU;
  return [Math.cos(th) * r, y, Math.sin(th) * r * 0.9];
}
function sampleCloud(rng, spread = 1) {
  const th = rng() * TAU;
  const yy = (rng() * 2 - 1);
  const ring = Math.sqrt(Math.max(0, 1 - yy * yy * 0.86));
  const rr = Math.pow(rng(), 0.48) * 5.3 * ring * spread;
  return [Math.cos(th) * rr * 1.12, yy * 3.05 * spread + 0.35, Math.sin(th) * rr * 0.74 - 0.2];
}
function sampleDisk(rng, i) {
  let r = 0.35 + Math.pow(rng(), 0.62) * 6.9;
  if (i % 5 === 0) {
    const rings = [2.15, 3.75, 5.35, 6.5];
    r = rings[i % 4] + (rng() - 0.5) * 0.16;
  }
  const arm = r * 0.82;
  const th = rng() * TAU + arm + (rng() < 0.5 ? 0 : Math.PI) * 0.85;
  const thick = 0.035 + 0.26 * rng() * Math.exp(-r * 0.24);
  return [Math.cos(th) * r, (rng() - 0.5) * thick * 2 + 0.3 + Math.sin(th * 2) * 0.05, Math.sin(th) * r * 0.92];
}
function sampleFunnel(rng) {
  const v = Math.pow(rng(), 0.82);
  const y = BASE_Y + 0.08 + v * (H - 0.25);
  const cone = coneRadius(y);
  const flare = 1.85 * Math.exp(-v * 11.5);
  const r = (cone * 0.96 + flare + 0.18) * (0.72 + 0.32 * Math.pow(rng(), 0.4));
  const th = rng() * TAU + v * 5.5;
  return [Math.cos(th) * r, y, Math.sin(th) * r * 0.92];
}
function sampleSeed(rng) {
  const th = rng() * TAU, ph = Math.acos(rng() * 2 - 1), rr = 0.045 + 0.07 * rng();
  return [Math.sin(ph) * Math.cos(th) * rr, Math.sin(ph) * Math.sin(th) * rr + 0.35, Math.cos(ph) * rr];
}

/**
 * 外缘针叶：只在枝层的下半圈（u 0.52→1）取样，向下垂出一小截，
 * 让圣诞树从「一个圆锥点云」变成有层次、有绒毛感的冷杉轮廓。
 */
function sampleFringe(rng) {
  let l = Math.floor(LAYERS * Math.pow(rng(), 1.38));
  l = Math.min(LAYERS - 1, l);
  const y0 = BASE_Y + l * TIER;
  const u = 0.5 + 0.5 * Math.pow(rng(), 0.62);
  const yTop = y0 + TIER * (1 - u);
  const y = yTop - 0.47 * u * u * u + (rng() - 0.5) * 0.085;
  const outer = coneRadius(yTop) + 0.27 * u + 0.045 * Math.sin(u * 23 + l * 1.7);
  const rad = outer * (0.9 + 0.14 * rng()) + 0.025 + 0.12 * Math.pow(rng(), 1.65);
  const yy = Math.max(BASE_Y - 0.38, y - 0.06 - 0.22 * Math.pow(rng(), 1.8) * (0.42 + u * 0.58));
  const th = rng() * TAU;
  return [Math.cos(th) * rad, yy, Math.sin(th) * rad * 0.9];
}

function makeBackgroundTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  g.fillStyle = '#020a09'; g.fillRect(0, 0, 1024, 576);
  let rad = g.createRadialGradient(520, 320, 20, 520, 320, 520);
  rad.addColorStop(0, 'rgba(22,104,86,.72)');
  rad.addColorStop(0.34, 'rgba(10,57,48,.58)');
  rad.addColorStop(0.7, 'rgba(3,19,17,.42)');
  rad.addColorStop(1, 'rgba(1,7,7,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 1024, 576);
  rad = g.createRadialGradient(185, 500, 8, 185, 500, 360);
  rad.addColorStop(0, 'rgba(15,86,73,.4)'); rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 1024, 576);
  rad = g.createRadialGradient(860, 140, 10, 860, 140, 340);
  rad.addColorStop(0, 'rgba(42,61,93,.24)'); rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 1024, 576);
  // 顶部与四角轻微压暗，中心自然成光池。
  rad = g.createLinearGradient(0, 0, 0, 576);
  rad.addColorStop(0, 'rgba(0,7,6,.44)'); rad.addColorStop(.3, 'rgba(0,0,0,0)');
  rad.addColorStop(.76, 'rgba(0,0,0,0)'); rad.addColorStop(1, 'rgba(0,5,4,.42)');
  g.fillStyle = rad; g.fillRect(0, 0, 1024, 576);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeSparkTexture(size = 96) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.16, 'rgba(255,255,255,.92)');
  rad.addColorStop(0.4, 'rgba(255,255,255,.3)');
  rad.addColorStop(0.75, 'rgba(255,255,255,.06)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rad; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(size * .5, size * .04); g.lineTo(size * .5, size * .96);
  g.moveTo(size * .04, size * .5); g.lineTo(size * .96, size * .5); g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeStarTexture(size = 192) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  const rad = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(.12, 'rgba(255,255,255,.75)');
  rad.addColorStop(.35, 'rgba(255,255,255,.15)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rad; g.beginPath(); g.arc(0, 0, size / 2, 0, TAU); g.fill();
  const drawSpike = (rot, len, width, alpha) => {
    g.save(); g.rotate(rot);
    const grd = g.createLinearGradient(-len, 0, len, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(.5, `rgba(255,255,255,${alpha})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -width, len, 0); g.quadraticCurveTo(0, width, -len, 0); g.fill();
    g.restore();
  };
  drawSpike(0, size * .49, size * .032, .95);
  drawSpike(Math.PI / 2, size * .49, size * .032, .9);
  drawSpike(Math.PI / 4, size * .3, size * .02, .45);
  drawSpike(-Math.PI / 4, size * .3, size * .02, .45);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeGroundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  rad.addColorStop(0, 'rgba(255,235,190,.9)');
  rad.addColorStop(.12, 'rgba(160,255,220,.5)');
  rad.addColorStop(.32, 'rgba(75,220,180,.2)');
  rad.addColorStop(.62, 'rgba(30,120,100,.06)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}
/** 树后的柔光背景：低对比薄荷光晕，叠加在白昼般的星尘后面，用来拉开纵深。 */
function makeHaloTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(128, 132, 0, 128, 128, 128);
  rad.addColorStop(0, 'rgba(220,255,241,.78)');
  rad.addColorStop(.18, 'rgba(150,255,223,.46)');
  rad.addColorStop(.4, 'rgba(72,226,186,.2)');
  rad.addColorStop(.68, 'rgba(28,132,108,.065)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeCircleTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(64, 64, 20, 64, 64, 64);
  rad.addColorStop(0, inner); rad.addColorStop(.75, outer); rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const MAIN_VERT = /* glsl */`
  uniform float uTime, uModeFloat, uSeedW, uDiskW, uFunnelW, uTreeW, uBurst, uDpr, uPointScale, uBrightness, uNebulae;
  uniform vec3 uColorPrimary, uColorAccent;
  attribute vec3 aFloat, aDisk, aFunnel, aSeed, aBurstDir;
  attribute float aType, aTone, aSize, aPhase, aSpeed, aGlint;
  varying vec3 vColor; varying float vGlint; varying float vAlpha;
  void main() {
    float ca = cos(uTime * 0.055), sa = sin(uTime * 0.055);
    vec3 fl = vec3(aFloat.x * ca - aFloat.z * sa, aFloat.y + sin(uTime * 0.55 + aPhase) * 0.16, aFloat.x * sa + aFloat.z * ca);
    vec3 treeP = mix(position, fl, uModeFloat);
    float ws = uSeedW + uDiskW + uFunnelW + uTreeW + 1e-4;
    vec3 p = (aSeed * uSeedW + aDisk * uDiskW + aFunnel * uFunnelW + treeP * uTreeW) / ws;
    float swelling = 1.0 + 0.035 * sin(uTime * 1.1 + p.y * 0.8);
    p.xz *= swelling;
    // 手势·星云模式：星尘从树心向外舒展成一团可旋转的薄荷星云（不破坏原树位置）。
    float neb = uNebulae * (0.55 + aSize * 0.75);
    p.xz *= 1.0 + neb * 0.34;
    p.y += neb * 0.22 * sin(aPhase + uTime * 0.35);
    p += normalize(vec3(aFloat.x, aFloat.y * 0.7, aFloat.z) + vec3(1e-4)) * neb * 0.24;
    p += aBurstDir * uBurst * (0.75 + aSize * 0.35);
    p.y += sin(uTime * 0.8 + aPhase) * 0.022;
    float tw = 0.6 + 0.4 * sin(uTime * aSpeed + aPhase);
    vec3 col;
    if (aType < 0.5) col = uColorPrimary;
    else if (aType < 1.5) col = uColorAccent;
    else if (aType < 2.5) col = vec3(0.92, 1.0, 0.96);
    else if (aType < 3.5) col = vec3(1.0, 0.83, 0.52);
    else if (aType < 4.5) col = vec3(1.0, 0.56, 0.74);
    else col = vec3(0.78, 0.68, 1.0);
    col *= aTone;
    // 一道自下而上的缓慢光波：静止时也有呼吸感，不是一张死的贴图。
    col *= 0.92 + 0.18 * sin(uTime * 0.85 - p.y * 1.25);
    vColor = col * (0.58 + 0.42 * tw) * uBrightness;
    vGlint = aGlint; vAlpha = 1.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = aSize * uPointScale * uDpr * (28.0 / max(4.0, -mv.z));
    gl_PointSize = clamp(size, 1.0, 72.0);
  }
`;
const MAIN_FRAG = /* glsl */`
  uniform float uOpacity;
  varying vec3 vColor; varying float vGlint; varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    float core = exp(-d * d * 13.0);
    float halo = exp(-d * d * 3.2) * 0.34;
    float a = core + halo;
    if (vGlint > 0.5) {
      vec2 q = abs(uv);
      float sx = pow(max(0.0, 1.0 - q.x * 2.3), 10.0) * pow(max(0.0, 1.0 - q.y * 1.9), 1.3);
      float sy = pow(max(0.0, 1.0 - q.y * 2.3), 10.0) * pow(max(0.0, 1.0 - q.x * 1.9), 1.3);
      a += (sx + sy) * 0.9;
    }
    if (a < 0.012) discard;
    gl_FragColor = vec4(vColor * (0.7 + 0.55 * core), clamp(a, 0.0, 1.0) * uOpacity);
  }
`;
const PEARL_VERT = /* glsl */`
  uniform float uTime, uDpr, uBurst, uPointScale;
  attribute vec3 aDir, aColor;
  attribute float aSize, aPhase, aTone;
  varying vec3 vColor;
  varying float vTone;
  void main() {
    vec3 p = position;
    // 灯串上行的能量波：越高处的灯泡越晚点亮，再配合正弦实现明暗追逐。
    float wave = 0.5 + 0.5 * sin(p.y * 1.25 - uTime * 1.15 + aPhase * 0.35);
    p.y += sin(uTime * 0.9 + aPhase) * 0.028;
    p += aDir * uBurst * (0.55 + aSize * 0.14);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = aSize * uPointScale * uDpr * (30.0 / max(4.0, -mv.z));
    gl_PointSize = clamp(size, 1.5, 64.0);
    vColor = aColor * (0.74 + 0.52 * wave) * aTone;
    vTone = wave;
  }
`;
const PEARL_FRAG = /* glsl */`
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vTone;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    float core = exp(-d * d * 14.0);
    float glow = exp(-d * d * 3.4) * 0.42;
    float a = core + glow;
    if (a < 0.012) discard;
    vec3 c = vColor * (0.84 + 0.34 * core) + vec3(1.0, 0.9, 0.72) * (0.08 * core * vTone);
    gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOpacity);
  }
`;
function makePointMaterial(extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uModeFloat: { value: 0 }, uSeedW: { value: 0 }, uDiskW: { value: 0 }, uFunnelW: { value: 0 }, uTreeW: { value: 1 }, uNebulae: { value: 0 },
      uBurst: { value: 0 }, uDpr: { value: 1 }, uPointScale: { value: 1 }, uBrightness: { value: 1 }, uOpacity: { value: 1 },
      uColorPrimary: { value: new THREE.Vector3(0.39, 0.96, 0.78) }, uColorAccent: { value: new THREE.Vector3(0.1, 0.79, 0.6) },
      ...(extra.uniforms || {}),
    },
    vertexShader: MAIN_VERT, fragmentShader: MAIN_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    ...(extra.material || {}),
  });
}

function makeFloatAttr(count, rng, arr) {
  const out = new Float32Array(count * 3);
  const to = arr || new Float32Array(count * 3);
  const target = arr ? to : out;
  for (let i = 0; i < count; i++) {
    const c = rng(); const p = sampleCloud(rng);
    target[i * 3] = p[0]; target[i * 3 + 1] = p[1]; target[i * 3 + 2] = p[2];
  }
  return arr ? out : target;
}
function randDir(rng) {
  const z = rng() * 2 - 1, th = rng() * TAU, r = Math.sqrt(Math.max(0, 1 - z * z));
  return [Math.cos(th) * r, Math.sin(th) * r * 0.85 + 0.08, z];
}
function randomTone(rng) { return 0.82 + rng() * 0.3; }

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true,
  });
  renderer.setClearColor(0x020a09, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = makeBackgroundTexture();
  const camera = new THREE.PerspectiveCamera(HERO.fov, 16 / 9, 0.08, 240);
  scene.add(camera);

  const sparkTex = makeSparkTexture();
  const starTex = makeStarTexture();
  const groundTex = makeGroundTexture();
  const haloTexture = makeHaloTexture();
  const quality = { name: 'balanced', ...QUALITY.balanced };
  const size = { w: 1, h: 1, dpr: 1 };
  const debug = { fps: 0 };

  // ---------- 光照（给礼盒/彩球等实体一个金属与丝带的质感） ----------
  scene.add(new THREE.AmbientLight(0xa8ffe6, 1.0));
  scene.add(new THREE.HemisphereLight(0xd8fff6, 0x07211c, 1.5));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.0); keyLight.position.set(2, 6, 10); scene.add(keyLight);
  const warmLight = new THREE.PointLight(0xffd4a4, 34, 22, 2); warmLight.position.set(0.4, BASE_Y + 0.4, 2.4); scene.add(warmLight);
  const mintLight = new THREE.PointLight(0x7dffd8, 24, 26, 2); mintLight.position.set(2.8, 2.0, 6); scene.add(mintLight);
  const pinkLight = new THREE.PointLight(0xff9ac8, 18, 22, 2); pinkLight.position.set(-3.2, 2.6, 4); scene.add(pinkLight);

  // ---------- 树体粒子 ----------
  const mainRng = mulberry32(20261225);
  const mainGeo = new THREE.BufferGeometry();
  const gAttr = (name, arr, n) => mainGeo.setAttribute(name, new THREE.BufferAttribute(arr, n));
  const mPos = new Float32Array(MAX_MAIN * 3), mFloat = new Float32Array(MAX_MAIN * 3);
  const mDisk = new Float32Array(MAX_MAIN * 3), mFunnel = new Float32Array(MAX_MAIN * 3), mSeed = new Float32Array(MAX_MAIN * 3);
  const mBurst = new Float32Array(MAX_MAIN * 3);
  const mType = new Float32Array(MAX_MAIN), mTone = new Float32Array(MAX_MAIN), mSize = new Float32Array(MAX_MAIN);
  const mPhase = new Float32Array(MAX_MAIN), mSpeed = new Float32Array(MAX_MAIN), mGlint = new Float32Array(MAX_MAIN);
  for (let i = 0; i < MAX_MAIN; i++) {
    const t = sampleTree(mainRng), f = sampleCloud(mainRng), d = sampleDisk(mainRng, i), fu = sampleFunnel(mainRng), s = sampleSeed(mainRng), b = randDir(mainRng);
    mPos.set(t, i * 3); mFloat.set(f, i * 3); mDisk.set(d, i * 3); mFunnel.set(fu, i * 3); mSeed.set(s, i * 3); mBurst.set(b, i * 3);
    const r = mainRng();
    mType[i] = r < 0.5 ? 0 : r < 0.67 ? 1 : r < 0.8 ? 2 : r < 0.885 ? 3 : r < 0.945 ? 4 : 5;
    mTone[i] = randomTone(mainRng);
    let sz = 1.15 + Math.pow(mainRng(), 2.1) * 1.6;
    if (mainRng() < 0.024) { sz = 2.55 + mainRng() * 1.6; mGlint[i] = 1; } else mGlint[i] = 0;
    mSize[i] = sz;
    mPhase[i] = mainRng() * TAU; mSpeed[i] = 0.55 + mainRng() * 2.4;
  }
  gAttr('position', mPos, 3); gAttr('aFloat', mFloat, 3); gAttr('aDisk', mDisk, 3); gAttr('aFunnel', mFunnel, 3); gAttr('aSeed', mSeed, 3); gAttr('aBurstDir', mBurst, 3);
  gAttr('aType', mType, 1); gAttr('aTone', mTone, 1); gAttr('aSize', mSize, 1); gAttr('aPhase', mPhase, 1); gAttr('aSpeed', mSpeed, 1); gAttr('aGlint', mGlint, 1);
  const mainMat = makePointMaterial();
  const mainPoints = new THREE.Points(mainGeo, mainMat);
  mainPoints.frustumCulled = false; mainPoints.renderOrder = 5;
  mainGeo.setDrawRange(0, quality.main);

  // ---------- 外缘针叶层：按主粒子总量的 BEAUTIFY.fringeRatio 取样外缘枝尖 ----------
  const fringeRng = mulberry32(771224);
  const fringeGeo = new THREE.BufferGeometry();
  const fAttr = (name, arr, n) => fringeGeo.setAttribute(name, new THREE.BufferAttribute(arr, n));
  const fPos = new Float32Array(MAX_FRINGE * 3), fFloat = new Float32Array(MAX_FRINGE * 3);
  const fDisk = new Float32Array(MAX_FRINGE * 3), fFunnel = new Float32Array(MAX_FRINGE * 3), fSeed = new Float32Array(MAX_FRINGE * 3);
  const fBurst = new Float32Array(MAX_FRINGE * 3);
  const fType = new Float32Array(MAX_FRINGE), fTone = new Float32Array(MAX_FRINGE), fSize = new Float32Array(MAX_FRINGE);
  const fPhase = new Float32Array(MAX_FRINGE), fSpeed = new Float32Array(MAX_FRINGE), fGlint = new Float32Array(MAX_FRINGE);
  for (let i = 0; i < MAX_FRINGE; i++) {
    const t = sampleFringe(fringeRng);
    fPos.set(t, i * 3); fFloat.set(sampleCloud(fringeRng), i * 3);
    fDisk.set(sampleDisk(fringeRng, i), i * 3); fFunnel.set(sampleFunnel(fringeRng), i * 3);
    fSeed.set(sampleSeed(fringeRng), i * 3); fBurst.set(randDir(fringeRng), i * 3);
    const q = fringeRng();
    fType[i] = q < 0.46 ? 0 : q < 0.64 ? 1 : q < 0.88 ? 2 : q < 0.95 ? 3 : 4;
    fTone[i] = 0.86 + fringeRng() * 0.34;
    fSize[i] = 0.8 + Math.pow(fringeRng(), 1.9) * 1.0;
    fGlint[i] = fringeRng() < 0.035 ? 1 : 0;
    fPhase[i] = fringeRng() * TAU; fSpeed[i] = 0.6 + fringeRng() * 2.3;
  }
  fAttr('position', fPos, 3); fAttr('aFloat', fFloat, 3); fAttr('aDisk', fDisk, 3); fAttr('aFunnel', fFunnel, 3); fAttr('aSeed', fSeed, 3); fAttr('aBurstDir', fBurst, 3);
  fAttr('aType', fType, 1); fAttr('aTone', fTone, 1); fAttr('aSize', fSize, 1); fAttr('aPhase', fPhase, 1); fAttr('aSpeed', fSpeed, 1); fAttr('aGlint', fGlint, 1);
  const fringeMat = makePointMaterial();
  const fringePoints = new THREE.Points(fringeGeo, fringeMat);
  fringePoints.frustumCulled = false; fringePoints.renderOrder = 5;
  fringeGeo.setDrawRange(0, Math.round(quality.main * BEAUTIFY.fringeRatio));

  // ---------- 螺旋光带（5.2 圈，自底向上；与参考①、④的螺旋环对应） ----------
  const ribRng = mulberry32(771225);
  const ribGeo = new THREE.BufferGeometry();
  const rAttr = (name, arr, n) => ribGeo.setAttribute(name, new THREE.BufferAttribute(arr, n));
  const rPos = new Float32Array(MAX_RIBBON * 3), rFloat = new Float32Array(MAX_RIBBON * 3), rZero = new Float32Array(MAX_RIBBON * 3);
  const rBurst = new Float32Array(MAX_RIBBON * 3);
  const rType = new Float32Array(MAX_RIBBON), rTone = new Float32Array(MAX_RIBBON), rSize = new Float32Array(MAX_RIBBON);
  const rPhase = new Float32Array(MAX_RIBBON), rSpeed = new Float32Array(MAX_RIBBON), rGlint = new Float32Array(MAX_RIBBON);
  for (let i = 0; i < MAX_RIBBON; i++) {
    const t = (i + ribRng()) / MAX_RIBBON;
    const y = BASE_Y + 0.34 + t * (H - 0.55) + (ribRng() - 0.5) * 0.05;
    const th = t * TAU * 5.2 + 0.65 + (ribRng() - 0.5) * 0.035;
    const rad = coneRadius(y) * 1.055 + 0.035;
    rPos[i * 3] = Math.cos(th) * rad; rPos[i * 3 + 1] = y; rPos[i * 3 + 2] = Math.sin(th) * rad * 0.92;
    rFloat.set(sampleCloud(ribRng), i * 3); rBurst.set(randDir(ribRng), i * 3);
    const q = ribRng();
    rType[i] = q < 0.28 ? 0 : q < 0.62 ? 2 : q < 0.82 ? 3 : q < 0.92 ? 4 : 5;
    rTone[i] = 1.0 + ribRng() * 0.22;
    rSize[i] = 2.1 + ribRng() * 2.3;
    rGlint[i] = ribRng() < 0.34 ? 1 : 0;
    rPhase[i] = ribRng() * TAU; rSpeed[i] = 0.4 + ribRng() * 1.4;
  }
  rAttr('position', rPos, 3); rAttr('aFloat', rFloat, 3); rAttr('aDisk', rZero, 3); rAttr('aFunnel', rZero, 3); rAttr('aSeed', rZero, 3); rAttr('aBurstDir', rBurst, 3);
  rAttr('aType', rType, 1); rAttr('aTone', rTone, 1); rAttr('aSize', rSize, 1); rAttr('aPhase', rPhase, 1); rAttr('aSpeed', rSpeed, 1); rAttr('aGlint', rGlint, 1);
  const ribbonMat = makePointMaterial();
  const ribbonPoints = new THREE.Points(ribGeo, ribbonMat);
  ribbonPoints.frustumCulled = false; ribbonPoints.renderOrder = 6;
  ribGeo.setDrawRange(0, quality.ribbon);

  // ---------- 珍珠灯串：沿螺旋丝带与枝层外缘垂挂，圆润加色发光 ----------
  const pearlRng = mulberry32(121925);
  const pearlGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(MAX_PEARLS * 3), pDir = new Float32Array(MAX_PEARLS * 3), pColor = new Float32Array(MAX_PEARLS * 3);
  const pSize = new Float32Array(MAX_PEARLS), pPhase = new Float32Array(MAX_PEARLS), pTone = new Float32Array(MAX_PEARLS);
  const ribbonPearls = Math.floor(MAX_PEARLS * 0.68);
  for (let i = 0; i < MAX_PEARLS; i++) {
    let x, y, z;
    if (i < ribbonPearls) {
      const t = i / Math.max(1, ribbonPearls - 1);
      y = BASE_Y + 0.42 + t * (H - 0.82) + (pearlRng() - 0.5) * 0.035;
      const th = t * TAU * 5.2 + 0.65 + (pearlRng() - 0.5) * 0.04;
      const rad = coneRadius(y) * 1.075 + 0.055;
      x = Math.cos(th) * rad; z = Math.sin(th) * rad * 0.92;
    } else {
      const k = i - ribbonPearls, l = k % LAYERS;
      const th = Math.floor(k / LAYERS) * 1.18 + l * 0.73 + (pearlRng() - 0.5) * 0.12;
      y = BASE_Y + (l + 1) * TIER - 0.13 + (pearlRng() - 0.5) * 0.05;
      const rad = coneRadius(y + 0.12) + 0.285 + 0.028 * Math.sin(th * 3 + l);
      x = Math.cos(th) * rad; z = Math.sin(th) * rad * 0.92;
    }
    pPos.set([x, y, z], i * 3);
    pDir.set(randDir(pearlRng), i * 3);
    pSize[i] = 2.35 + pearlRng() * 1.55;
    pPhase[i] = pearlRng() * TAU;
    pTone[i] = 0.84 + pearlRng() * 0.2;
  }
  pearlGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pearlGeo.setAttribute('aDir', new THREE.BufferAttribute(pDir, 3));
  pearlGeo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
  pearlGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pearlGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  pearlGeo.setAttribute('aTone', new THREE.BufferAttribute(pTone, 1));
  const pearlMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uPointScale: { value: 1.0 }, uBurst: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: PEARL_VERT, fragmentShader: PEARL_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
  });
  const pearlPoints = new THREE.Points(pearlGeo, pearlMat);
  pearlPoints.frustumCulled = false; pearlPoints.renderOrder = 7;
  pearlGeo.setDrawRange(0, BEAUTIFY.pearls[quality.name] || 0);
  function applyPearlColors(cfg) {
    const palette = [
      [1.0, 0.94, 0.84], hexVec(cfg.primary || DEFAULT_CONFIG.primary), [0.78, 1.0, 0.93],
      hexVec(cfg.bellColor || DEFAULT_CONFIG.bellColor), hexVec(cfg.boxColor1 || DEFAULT_CONFIG.boxColor1), [1.0, 0.83, 0.66],
    ];
    const order = [0, 1, 2, 3, 1, 4, 5, 0, 2, 3, 1, 5];
    for (let i = 0; i < MAX_PEARLS; i++) {
      const c = palette[order[i % order.length]];
      const tone = 0.78 + ((i * 17) % 11) / 11 * 0.17;
      pColor[i * 3] = c[0] * tone; pColor[i * 3 + 1] = c[1] * tone; pColor[i * 3 + 2] = c[2] * tone;
    }
    pearlGeo.attributes.aColor.needsUpdate = true;
  }
  applyPearlColors(DEFAULT_CONFIG);

  const treeGroup = new THREE.Group();
  treeGroup.add(mainPoints, ribbonPoints, fringePoints, pearlPoints);
  scene.add(treeGroup);

  // ---------- 树后的薄荷柔光（平面背光，不引入额外后期通道） ----------
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture, color: 0xffffff, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  }));
  halo.position.set(0.02, 1.05, -3.05);
  halo.scale.set(10.8, 12.0, 1);
  halo.renderOrder = -4;
  scene.add(halo);

  // ---------- 树顶：粒子爱心 × 水晶球 × 星芒 ----------
  const topperGroup = new THREE.Group(); topperGroup.position.set(0, TOPPER_Y, 0); treeGroup.add(topperGroup);
  const heartRng = mulberry32(525);
  const heartGeo = new THREE.BufferGeometry();
  const hPos = new Float32Array(MAX_HEART * 3), hCol = new Float32Array(MAX_HEART * 3), hSize = new Float32Array(MAX_HEART), hPhase = new Float32Array(MAX_HEART), hSpeed = new Float32Array(MAX_HEART);
  const pink = hexVec('#ff86bd'), rose = hexVec('#ffd2e6'), white = hexVec('#f2fffa'), gold = hexVec('#ffe0a0');
  for (let i = 0; i < MAX_HEART; i++) {
    const t = heartRng() * TAU;
    const hx = 16 * Math.pow(Math.sin(t), 3) / 16;
    const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.17;
    const edge = i % 5 < 2;
    const rr = edge ? 0.97 + heartRng() * 0.05 : Math.pow(heartRng(), 0.46);
    const thick = (1 - rr * 0.8) * 0.42;
    hPos[i * 3] = hx * rr * 0.56; hPos[i * 3 + 1] = (hy - 0.05) * rr * 0.56 + 0.06; hPos[i * 3 + 2] = (heartRng() - 0.5) * thick;
    const cc = heartRng();
    const col = cc < 0.55 ? pink : cc < 0.79 ? rose : cc < 0.92 ? white : gold;
    const tone = 0.8 + heartRng() * 0.45;
    hCol.set([col[0] * tone, col[1] * tone, col[2] * tone], i * 3);
    hSize[i] = 1.2 + Math.pow(heartRng(), 1.8) * 2.0;
    hPhase[i] = heartRng() * TAU; hSpeed[i] = 1.1 + heartRng() * 2.8;
  }
  heartGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
  heartGeo.setAttribute('aColor', new THREE.BufferAttribute(hCol, 3));
  heartGeo.setAttribute('aSize', new THREE.BufferAttribute(hSize, 1));
  heartGeo.setAttribute('aPhase', new THREE.BufferAttribute(hPhase, 1));
  heartGeo.setAttribute('aSpeed', new THREE.BufferAttribute(hSpeed, 1));
  heartGeo.setDrawRange(0, quality.heart);
  const heartMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uScale: { value: 1 }, uBright: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime, uDpr, uScale, uBright; attribute vec3 aColor; attribute float aSize, aPhase, aSpeed;
      varying vec3 vColor; void main() {
        vec3 p = position * uScale;
        p.z += sin(uTime * 1.3 + aPhase) * 0.035 * 0.4;
        p.y += uTime * 0.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.62 + 0.38 * sin(uTime * aSpeed + aPhase);
        vColor = aColor * (0.68 + 0.42 * tw) * uBright;
        gl_PointSize = clamp(aSize * 1.08 * uScale * uDpr * (28.0 / max(4.0, -mv.z)), 1.0, 64.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor; void main() {
        vec2 uv = gl_PointCoord - 0.5; float d = length(uv) * 2.0;
        float a = exp(-d * d * 11.0) + exp(-d * d * 3.0) * 0.36;
        if (a < 0.012) discard; gl_FragColor = vec4(vColor * (0.75 + a * 0.5), clamp(a, 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const heartPoints = new THREE.Points(heartGeo, heartMat); heartPoints.frustumCulled = false; heartPoints.renderOrder = 12; heartPoints.position.y = 0.09; topperGroup.add(heartPoints);

  const globeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vN, vV, vP; void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec3 vN, vV, vP;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float swirl = 0.5 + 0.5 * sin(vP.y * 13.0 + vP.x * 7.0 + uTime * 0.8);
        vec3 col = mix(vec3(0.48, 0.98, 0.84), vec3(1.0, 0.7, 0.86), swirl * 0.58);
        float a = fres * 0.85 + 0.045;
        gl_FragColor = vec4(col * (0.45 + fres * 1.7), a);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.88, 40, 28), globeMat); globe.renderOrder = 11; topperGroup.add(globe);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9affdf, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.011, 6, 96), ringMat); ringA.rotation.x = 1.12; topperGroup.add(ringA);
  const ringB = ringA.clone(); ringB.scale.setScalar(1.13); ringB.rotation.set(0.55, 0.9, 0.3); ringB.material = ringMat.clone(); ringB.material.opacity = 0.3; topperGroup.add(ringB);
  const flareMat = new THREE.SpriteMaterial({ map: starTex, color: 0xfff3df, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const flare = new THREE.Sprite(flareMat); flare.scale.set(3.8, 3.8, 1); flare.position.y = 0.1; flare.renderOrder = 13; topperGroup.add(flare);

  // ---------- 实例化装饰：礼盒 220 + 彩球 220（与参考仓库相同默认值/范围） ----------
  const surfaceRng = mulberry32(220220);
  const decorTree = new Float32Array(MAX_BELLS * 3), decorCloud = new Float32Array(MAX_BELLS * 3), decorBurst = new Float32Array(MAX_BELLS * 3);
  const decorBaseScale = new Float32Array(MAX_BELLS), decorPhase = new Float32Array(MAX_BELLS), decorTypeA = new Float32Array(MAX_BELLS), decorRot = new Float32Array(MAX_BELLS * 3);
  for (let i = 0; i < MAX_BELLS; i++) {
    const p = sampleTree(surfaceRng, { surface: true }); p[0] *= 1.035; p[2] *= 1.045;
    decorTree.set(p, i * 3); decorCloud.set(sampleCloud(surfaceRng), i * 3); decorBurst.set(randDir(surfaceRng), i * 3);
    // 装饰只做点缀：粒子树本体必须保持主角，彩球/礼盒不能盖住松枝与光带。
    decorBaseScale[i] = 0.075 + surfaceRng() * 0.06;
    decorPhase[i] = surfaceRng() * TAU; decorTypeA[i] = surfaceRng();
    decorRot.set([surfaceRng() * TAU, surfaceRng() * TAU, surfaceRng() * TAU], i * 3);
  }
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.32, emissive: 0x1a0a12, emissiveIntensity: 0.35 });
  const bellMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.2, emissive: 0xffc36e, emissiveIntensity: 0.35 });
  const boxMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), boxMat, MAX_BOXES); boxMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); boxMesh.frustumCulled = false;
  const bellMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), bellMat, MAX_BELLS); bellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bellMesh.frustumCulled = false;
  treeGroup.add(boxMesh, bellMesh);
  let colorCacheKey = '';
  function applyDecorColors(cfg) {
    const key = [cfg.boxColor1, cfg.boxColor2, cfg.bellColor].join('|');
    if (key === colorCacheKey) return;
    colorCacheKey = key;
    const c1 = new THREE.Color(cfg.boxColor1), c2 = new THREE.Color(cfg.boxColor2), cb = new THREE.Color(cfg.bellColor);
    const tmp = new THREE.Color();
    for (let i = 0; i < MAX_BOXES; i++) {
      tmp.copy(decorTypeA[i] < 0.52 ? c1 : c2);
      tmp.multiplyScalar(0.72 + decorTypeA[i] * 0.45);
      if (i % 17 === 0) tmp.lerp(new THREE.Color('#ffe4a8'), 0.5);
      boxMesh.setColorAt(i, tmp);
    }
    for (let i = 0; i < MAX_BELLS; i++) {
      tmp.copy(cb);
      if (i % 11 === 0) tmp.lerp(new THREE.Color('#ff8fbc'), 0.55);
      if (i % 13 === 0) tmp.lerp(new THREE.Color('#b9fff0'), 0.55);
      tmp.multiplyScalar(0.8 + decorTypeA[i] * 0.35);
      bellMesh.setColorAt(i, tmp);
    }
    boxMesh.instanceColor.needsUpdate = true; bellMesh.instanceColor.needsUpdate = true;
    bellMat.emissive.set(cfg.bellColor || '#ffd36e');
  }

  // ---------- 地面：光池、礼盒、脉冲环、环形星尘 ----------
  const groundGroup = new THREE.Group(); scene.add(groundGroup);
  const groundMat = new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const groundPool = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), groundMat);
  groundPool.rotation.x = -Math.PI / 2; groundPool.position.set(0, BASE_Y - 0.36, 0.2); groundGroup.add(groundPool);
  const groundAuraMat = new THREE.MeshBasicMaterial({ map: haloTexture, color: 0xffdfc2, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
  const groundAura = new THREE.Mesh(new THREE.PlaneGeometry(19, 19), groundAuraMat);
  groundAura.rotation.x = -Math.PI / 2; groundAura.position.set(0, BASE_Y - 0.365, 0.25); groundGroup.add(groundAura);
  const ringGeo = new THREE.RingGeometry(0.985, 1.0, 100);
  const pulseRings = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffd9a8 : 0x7fffd8, transparent: true, opacity: 0.25, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, BASE_Y - 0.33 + i * 0.006, 0.2); m.userData.phase = i / 3; groundGroup.add(m); pulseRings.push(m);
  }
  const gDustRng = mulberry32(88);
  const gDustN = 700, gDustPos = new Float32Array(gDustN * 3), gDustCol = new Float32Array(gDustN * 3);
  for (let i = 0; i < gDustN; i++) {
    const r = 2.2 + Math.pow(gDustRng(), 0.72) * 5.6, th = gDustRng() * TAU;
    gDustPos.set([Math.cos(th) * r, BASE_Y - 0.28 + gDustRng() * 0.5 + r * 0.025, Math.sin(th) * r * 0.85 + 0.2], i * 3);
    const c = gDustRng() < 0.6 ? hexVec('#b9ffe9') : gDustRng() < 0.6 ? hexVec('#ffe1b3') : hexVec('#ffadcb');
    gDustCol.set(c, i * 3);
  }
  const gDustGeo = new THREE.BufferGeometry();
  gDustGeo.setAttribute('position', new THREE.BufferAttribute(gDustPos, 3)); gDustGeo.setAttribute('color', new THREE.BufferAttribute(gDustCol, 3));
  const groundDust = new THREE.Points(gDustGeo, new THREE.PointsMaterial({ size: 0.17, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  groundGroup.add(groundDust);

  const giftGroup = new THREE.Group();
  const giftMatA = new THREE.MeshStandardMaterial({ color: '#ff6f91', roughness: 0.45, metalness: 0.2, emissive: '#ff6f91', emissiveIntensity: 0.22 });
  const giftMatB = new THREE.MeshStandardMaterial({ color: '#22c7a0', roughness: 0.4, metalness: 0.25, emissive: '#22c7a0', emissiveIntensity: 0.12 });
  const ribbonGold = new THREE.MeshStandardMaterial({ color: '#ffe2a6', roughness: 0.26, metalness: 0.55, emissive: '#ffd58e', emissiveIntensity: 0.3 });
  const giftBody = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.45, 0.52), giftMatA); giftBody.position.y = -0.22; giftGroup.add(giftBody);
  const giftLid = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.13, 0.6), giftMatB); giftLid.position.y = 0.065; giftGroup.add(giftLid);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.54), ribbonGold); rib1.position.y = -0.18; giftGroup.add(rib1);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.6, 0.09), ribbonGold); rib2.position.y = -0.18; giftGroup.add(rib2);
  const bowGeo = new THREE.TorusGeometry(0.1, 0.028, 8, 20);
  const bowL = new THREE.Mesh(bowGeo, ribbonGold); bowL.position.set(-0.085, 0.16, 0.1); bowL.rotation.y = 0.7; giftGroup.add(bowL);
  const bowR = new THREE.Mesh(bowGeo, ribbonGold); bowR.position.set(0.085, 0.16, 0.1); bowR.rotation.y = -0.7; giftGroup.add(bowR);
  giftGroup.position.set(0.58, BASE_Y - 0.02, 1.42); giftGroup.rotation.y = -0.28; giftGroup.scale.setScalar(0.92); groundGroup.add(giftGroup);

  // ---------- 雪（shader 循环）+ 环境星尘 + 远景星空 ----------
  const snowRng = mulberry32(1400);
  const snowBase = new Float32Array(MAX_SNOW * 3), snowPhase = new Float32Array(MAX_SNOW), snowSize = new Float32Array(MAX_SNOW), snowSpeed = new Float32Array(MAX_SNOW);
  for (let i = 0; i < MAX_SNOW; i++) {
    snowBase.set([(snowRng() * 2 - 1) * 12.5, snowRng() * 11.5, snowRng() * 9.5 - 4.0], i * 3);
    snowPhase[i] = snowRng() * TAU; snowSize[i] = 1.5 + Math.pow(snowRng(), 1.6) * 2.5; snowSpeed[i] = 0.45 + snowRng() * 1.1;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowBase, 3));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhase, 1)); snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1)); snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(snowSpeed, 1));
  const snowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uWeather: { value: 1 }, uOpacity: { value: 0.6 } },
    vertexShader: /* glsl */`
      uniform float uTime, uDpr, uWeather; attribute float aPhase, aSize, aSpeed;
      varying float vA;
      void main() {
        vec3 p = position;
        float range = 11.5;
        p.y = mod(position.y - uTime * aSpeed * (0.75 + uWeather * 1.45), range) - 4.6;
        p.x += sin(uTime * (0.42 + aSpeed * 0.28) + aPhase) * (0.5 + uWeather * 0.9) + sin(uTime * 0.17 + p.y * 0.4) * 0.5;
        p.z += cos(uTime * 0.31 + aPhase) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uDpr * (32.0 / max(3.0, -mv.z)), 1.0, 36.0);
        vA = 0.55 + 0.4 * sin(uTime * 1.4 + aPhase);
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity; varying float vA;
      void main() {
        vec2 uv = gl_PointCoord - 0.5; float d = length(uv) * 2.0;
        float a = exp(-d * d * 5.5); if (a < 0.025) discard;
        gl_FragColor = vec4(0.82, 0.98, 0.95, a * vA * uOpacity);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat); snowPoints.frustumCulled = false; snowGeo.setDrawRange(0, quality.snow); scene.add(snowPoints);

  // 星尘：一部分沿一条斜向银河带聚集；PointsMaterial 足够轻，静态点不占 CPU。
  const ambRng = mulberry32(4000);
  const maxAmb = QUALITY.high.ambient, ambPos = new Float32Array(maxAmb * 3), ambCol = new Float32Array(maxAmb * 3);
  for (let i = 0; i < maxAmb; i++) {
    if (i % 5 < 2) {
      const x = (ambRng() * 2 - 1) * 24;
      ambPos.set([x, 2.2 + x * 0.33 + (ambRng() - 0.5) * 6.5, -16 - ambRng() * 22], i * 3);
    } else ambPos.set([(ambRng() * 2 - 1) * 20, -3 + ambRng() * 13, -8 - ambRng() * 30], i * 3);
    const c = ambRng();
    ambCol.set(c < 0.58 ? [0.74, 1.0, 0.92] : c < 0.76 ? [1.0, 0.86, 0.66] : c < 0.9 ? [0.98, 0.74, 0.86] : [0.76, 0.83, 1.0], i * 3);
  }
  const ambGeo = new THREE.BufferGeometry();
  ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3)); ambGeo.setAttribute('color', new THREE.BufferAttribute(ambCol, 3));
  const ambientMat = new THREE.PointsMaterial({ size: 0.36, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const ambientPoints = new THREE.Points(ambGeo, ambientMat); ambientPoints.frustumCulled = false; scene.add(ambientPoints);

  const starRng = mulberry32(3100), maxStars = QUALITY.high.starfield, starPos = new Float32Array(maxStars * 3), starCol = new Float32Array(maxStars * 3);
  for (let i = 0; i < maxStars; i++) {
    const x = (starRng() * 2 - 1) * 55, y = -20 + starRng() * 52, z = -48 - starRng() * 18;
    if (i % 3 === 0) { const xx = (starRng() * 2 - 1) * 30; starPos.set([xx, 3 + xx * 0.34 + (starRng() - 0.5) * 9, -38 - starRng() * 16], i * 3); } else starPos.set([x, y, z], i * 3);
    const c = starRng();
    starCol.set(c < 0.56 ? [0.85, 1.0, 0.95] : c < 0.75 ? [1.0, 0.9, 0.74] : c < 0.9 ? [0.82, 0.86, 1.0] : [1.0, 0.76, 0.87], i * 3);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3)); starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({ size: 0.82, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const starPoints = new THREE.Points(starGeo, starMat); starPoints.frustumCulled = false; starGeo.setDrawRange(0, quality.starfield); scene.add(starPoints);

  // ---------- 烟花：CPU 粒子池 + 叠加精灵闪光；3 连发，支持点夜空定位 ----------
  const firePos = new Float32Array(MAX_FIRE * 3), fireCol = new Float32Array(MAX_FIRE * 3);
  for (let i = 0; i < MAX_FIRE; i++) firePos[i * 3 + 1] = -999;
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3).setUsage(THREE.DynamicDrawUsage));
  fireGeo.setAttribute('color', new THREE.BufferAttribute(fireCol, 3).setUsage(THREE.DynamicDrawUsage));
  const fireMat = new THREE.PointsMaterial({ size: 0.15, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.98, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const firePoints = new THREE.Points(fireGeo, fireMat); firePoints.frustumCulled = false; firePoints.renderOrder = 20; scene.add(firePoints);
  const FIRE_PALETTE = ['#8ffbe0', '#ffd98a', '#ff8fbc', '#c8b4ff', '#e9fbff', '#6ff7ca', '#ffb37d'];
  const bursts = [];
  let fireworksFired = 0, introSparksDone = 0;
  const flashGroup = new THREE.Group(); scene.add(flashGroup);
  function addBurst(origin, start, opts = {}) {
    const rng = mulberry32(Math.floor(1000 + start * 997 + origin.x * 131 + origin.y * 53) >>> 0);
    const n = opts.count || 240 + Math.floor(rng() * 70);
    const life = opts.life || 1.65 + rng() * 0.6;
    const colors = opts.colors || [FIRE_PALETTE[Math.floor(rng() * FIRE_PALETTE.length)], FIRE_PALETTE[Math.floor(rng() * FIRE_PALETTE.length)], ...(rng() < 0.6 ? ['#fff6e6'] : [])];
    const parts = []; const ringStyle = rng() < 0.45;
    for (let i = 0; i < n; i++) {
      let dx, dy, dz;
      if (ringStyle && i % 3 === 0) {
        const a = (i / n) * TAU; dx = Math.cos(a); dy = Math.sin(a) * 0.76; dz = (rng() - 0.5) * 0.26;
      } else {
        const d = randDir(rng); dx = d[0]; dy = d[1]; dz = d[2];
      }
      const c = hexVec(colors[Math.floor(rng() * colors.length)]);
      parts.push({ dx, dy, dz, speed: (opts.speed || 2.6) * (0.38 + Math.pow(rng(), 0.62) * 1.2), c, delay: rng() * 0.06, tw: rng() * TAU });
    }
    const fm = new THREE.SpriteMaterial({ map: starTex, color: colors[0], transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const flash = new THREE.Sprite(fm); flash.position.copy(origin); flash.scale.setScalar(1); flashGroup.add(flash);
    bursts.push({ origin: origin.clone(), start, life, parts, flash, intensity: opts.flash || 6.5, gravity: opts.gravity ?? 1.45 });
  }
  /** 在屏幕坐标（归一化 -1..1，未指定则随机夜空）连发数朵；返回实际排队的爆点数。 */
  function spawnFireworks(count = 4, originVec = null) {
    const t = lastTime;
    const rng = mulberry32((Math.floor(t * 100) ^ (fireworksFired * 7919) ^ 0x51ed) >>> 0);
    const n = clamp(Math.floor(count), 1, 6);
    for (let k = 0; k < n; k++) {
      let ox, oy, oz;
      if (k === 0 && originVec) { ox = clamp(originVec.x, -7.8, 4.5); oy = clamp(originVec.y, 0.4, 6.0); oz = originVec.z ?? -0.8; }
      else if (k === 0) { ox = 1.2 + (rng() * 2 - 1) * 1.8; oy = 4.5 + rng() * 1.2; oz = -1.2; }
      else { ox = -6.8 + rng() * 10.6; oy = 1.5 + rng() * 4.2; oz = -2.4 + rng() * 2.8; }
      addBurst(new THREE.Vector3(ox, oy, oz), t + k * (0.26 + rng() * 0.14), { count: 200 + Math.floor(rng() * 80), speed: 2.7 + rng() * 1.2, life: 1.55 + rng() * 0.55 });
      fireworksFired++;
    }
    return n;
  }
  function updateFireworks(time) {
    let cursor = 0;
    for (let bi = bursts.length - 1; bi >= 0; bi--) {
      const b = bursts[bi]; const age = time - b.start;
      if (age > b.life + 0.1) { flashGroup.remove(b.flash); b.flash.material.dispose(); bursts.splice(bi, 1); continue; }
      const t = Math.max(0, age);
      const fa = clamp(age / 0.14, 0, 1) * Math.pow(clamp(1 - t / b.life, 0, 1), 1.2);
      b.flash.position.copy(b.origin);
      b.flash.scale.setScalar(0.7 + Math.min(1, t * 5) * b.intensity);
      b.flash.material.opacity = fa * 0.9;
      for (const p of b.parts) {
        if (cursor >= MAX_FIRE) break;
        const tt = Math.max(0, t - p.delay);
        // 阻力下速度对时间的积分：s = v * (1 - exp(-k t)) / k；k=1.25
        const travel = p.speed * (1 - Math.exp(-1.25 * tt)) / 1.25;
        const fall = 0.5 * b.gravity * tt * tt;
        firePos[cursor * 3] = b.origin.x + p.dx * travel;
        firePos[cursor * 3 + 1] = b.origin.y + p.dy * travel - fall;
        firePos[cursor * 3 + 2] = b.origin.z + p.dz * travel * 0.6;
        const fade = Math.pow(clamp(1 - tt / b.life, 0, 1), 1.55) * (0.68 + 0.32 * Math.sin(tt * 22 + p.tw));
        fireCol[cursor * 3] = p.c[0] * fade; fireCol[cursor * 3 + 1] = p.c[1] * fade; fireCol[cursor * 3 + 2] = p.c[2] * fade;
        cursor++;
      }
    }
    for (let i = cursor; i < MAX_FIRE; i++) { firePos[i * 3 + 1] = -999; fireCol[i * 3] = fireCol[i * 3 + 1] = fireCol[i * 3 + 2] = 0; }
    fireGeo.attributes.position.needsUpdate = true; fireGeo.attributes.color.needsUpdate = true;
    fireGeo.setDrawRange(0, MAX_FIRE);
    firePoints.visible = cursor > 0;
    return cursor;
  }

  // ---------- 雪橇：先采样手绘线稿为点阵目标，粒子由星尘聚拢 → 沿贝塞尔飞越树顶 → 散开 ----------
  function drawSleighModel(g, ox, oy, sc) {
    const L = (x, y, x2, y2) => { g.beginPath(); g.moveTo(ox + x * sc, oy + y * sc); g.lineTo(ox + x2 * sc, oy + y2 * sc); g.stroke(); };
    const Q = (x, y, cx, cy, x2, y2) => { g.beginPath(); g.moveTo(ox + x * sc, oy + y * sc); g.quadraticCurveTo(ox + cx * sc, oy + cy * sc, ox + x2 * sc, oy + y2 * sc); g.stroke(); };
    const C = (x, y, c1x, c1y, c2x, c2y, x2, y2) => { g.beginPath(); g.moveTo(ox + x * sc, oy + y * sc); g.bezierCurveTo(ox + c1x * sc, oy + c1y * sc, ox + c2x * sc, oy + c2y * sc, ox + x2 * sc, oy + y2 * sc); g.stroke(); };
    const E = (x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(ox + x * sc, oy + y * sc, rx * sc, ry * sc, rot, 0, TAU); g.stroke(); };
    const A = (x, y, r) => { g.beginPath(); g.arc(ox + x * sc, oy + y * sc, r * sc, 0, TAU); g.stroke(); };
    // 雪橇滑轨 / 支架 / 车身
    C(46, 240, 110, 266, 225, 268, 292, 246);
    C(64, 253, 118, 276, 224, 274, 282, 256);
    Q(46, 240, 26, 225, 44, 205);
    L(84, 240, 90, 214); L(158, 242, 158, 214); L(230, 242, 224, 214);
    Q(52, 208, 70, 166, 122, 164); L(122, 164, 224, 168); Q(224, 168, 258, 170, 250, 204);
    L(250, 204, 238, 220); L(238, 220, 78, 218); L(78, 218, 52, 208);
    Q(52, 208, 36, 188, 62, 162); Q(250, 204, 264, 186, 246, 174);
    L(92, 204, 232, 206); L(104, 234, 238, 236);
    // 礼物袋
    E(102, 160, 31, 36, -0.25); Q(74, 140, 100, 116, 130, 138); L(92, 128, 114, 144);
    // 圣诞老人
    E(166, 160, 28, 36, 0.12);
    A(170, 110, 20);
    Q(148, 114, 146, 150, 172, 160); Q(172, 160, 194, 148, 190, 114);
    Q(146, 101, 152, 68, 188, 74); L(188, 74, 196, 92); Q(196, 92, 168, 84, 146, 101);
    Q(145, 99, 168, 94, 193, 90); Q(193, 92, 178, 102, 145, 99);
    A(193, 82, 6);
    Q(186, 146, 206, 150, 220, 136); A(225, 132, 6);
    Q(146, 172, 132, 190, 126, 204); L(158, 190, 150, 210);
    Q(190, 158, 210, 168, 238, 154);
    L(116, 142, 116, 186); L(132, 138, 132, 190);
    // 驯鹿（两只）
    const deer = (x, y, s = 1, flip = 1) => {
      E(x, y, 46 * s, 25 * s, -0.1 * flip);
      Q(x + 26 * flip, y - 16, x + 35 * flip, y - 48, x + 56 * flip, y - 60 * s);
      Q(x + 46 * flip, y + 2, x + 52 * flip, y - 38, x + 76 * flip, y - 50 * s);
      E(x + 64 * flip, y - 52 * s, 22 * s, 12 * s, -0.28 * flip);
      L(x + 76 * flip, y - 44 * s, x + 84 * flip, y - 36 * s);
      Q(x + 56 * flip, y - 60 * s, x + 48 * flip, y - 70 * s, x + 42 * flip, y - 76 * s);
      // 鹿角
      L(x + 60 * flip, y - 64 * s, x + 48 * flip, y - 92 * s); L(x + 55 * flip, y - 78 * s, x + 38 * flip, y - 88 * s); L(x + 54 * flip, y - 82 * s, x + 64 * flip, y - 100 * s);
      L(x + 66 * flip, y - 65 * s, x + 66 * flip, y - 98 * s); L(x + 66 * flip, y - 82 * s, x + 78 * flip, y - 102 * s); L(x + 64 * flip, y - 86 * s, x + 50 * flip, y - 100 * s);
      A(x + 68 * flip, y - 55 * s, 1.8 * s);
      // 四腿（前/后 × 近/远）
      Q(x + 26 * flip, y + 10, x + 38 * flip, y + 42, x + 30 * flip, y + 80); L(x + 30 * flip, y + 80, x + 38 * flip, y + 84);
      Q(x + 16 * flip, y + 12, x + 20 * flip, y + 46, x + 12 * flip, y + 76); L(x + 12 * flip, y + 76, x + 20 * flip, y + 80);
      Q(x - 24 * flip, y + 10, x - 36 * flip, y + 44, x - 30 * flip, y + 78); L(x - 30 * flip, y + 78, x - 22 * flip, y + 82);
      Q(x - 34 * flip, y + 4, x - 46 * flip, y + 38, x - 46 * flip, y + 70); L(x - 46 * flip, y + 70, x - 38 * flip, y + 74);
      Q(x - 44 * flip, y - 6, x - 54 * flip, y - 20, x - 50 * flip, y - 32);
      Q(x - 8 * flip, y + 4, x + 2 * flip, y + 16, x + 24 * flip, y + 16);
      L(x + 4 * flip, y - 20 * s, x + 10 * flip, y + 10);
      A(x + 10 * flip, y + 10, 4 * s);
    };
    deer(392, 156, 1, 1); deer(535, 160, 0.95, 1);
    // 缰绳
    Q(214, 136, 300, 108, 448, 106); Q(214, 142, 330, 142, 588, 114); Q(240, 156, 418, 150, 472, 152); Q(240, 160, 470, 160, 565, 168);
  }
  function buildSleighGeometry() {
    const c = document.createElement('canvas'); c.width = 720; c.height = 330;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4.2; g.lineCap = 'round'; g.lineJoin = 'round';
    drawSleighModel(g, 0, 0, 1);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    const pts = [];
    for (let y = 0; y < c.height; y += 2.4) for (let x = 0; x < c.width; x += 2.4) {
      if (data[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 80) pts.push([x, y]);
    }
    const out = []; const stride = Math.max(1, Math.ceil(pts.length / (MAX_SLEIGH - 20)));
    for (let i = 0; i < pts.length && out.length < MAX_SLEIGH; i += stride) out.push(pts[i]);
    return out;
  }
  const sleighGeo = new THREE.BufferGeometry();
  {
    const rng = mulberry32(12525), model = buildSleighGeometry(), n = MAX_SLEIGH;
    const pos = new Float32Array(n * 3), start = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
    const ice = hexVec('#e9fbff'), mint = hexVec('#9ffbe0'), gold = hexVec('#ffe2a8'), pink = hexVec('#ffb1d0'), lilac = hexVec('#cbb8ff');
    for (let i = 0; i < n; i++) {
      if (i < model.length) {
        const [px, py] = model[i];
        pos[i * 3] = (px - 360) / 360 * 3.05 + (rng() - 0.5) * 0.012;
        pos[i * 3 + 1] = -(py - 165) / 165 * 1.36 + (rng() - 0.5) * 0.012;
        pos[i * 3 + 2] = (rng() - 0.5) * 0.16;
        const q = rng(); const cc = q < 0.52 ? ice : q < 0.72 ? mint : q < 0.84 ? gold : q < 0.94 ? pink : lilac;
        col.set(cc.map(v => v * (0.85 + rng() * 0.3)), i * 3);
        sz[i] = i % 6 === 0 ? 2.7 + rng() * 1.2 : 1.45 + rng() * 1.05;
      } else {
        pos[i * 3] = (rng() - 0.5) * 0.01; pos[i * 3 + 1] = (rng() - 0.5) * 0.01; pos[i * 3 + 2] = 0; col.set([0, 0, 0], i * 3); sz[i] = 0.01;
      }
      const cloud = sampleCloud(rng, 0.42); start.set([cloud[0] * 0.5 + (rng() - 0.5) * 3, cloud[1] * 0.45, cloud[2]], i * 3);
      ph[i] = rng();
    }
    sleighGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sleighGeo.setAttribute('aStart', new THREE.BufferAttribute(start, 3));
    sleighGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    sleighGeo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    sleighGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  }
  const sleighMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGather: { value: 0 }, uDisperse: { value: 0 }, uDpr: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime, uGather, uDisperse, uDpr, uOpacity;
      attribute vec3 aStart, aColor; attribute float aSize, aPhase;
      varying vec3 vColor;
      void main() {
        float delay = fract(aPhase * 7.31) * 0.3;
        float gg = smoothstep(delay, delay + 0.66, uGather);
        vec3 p = mix(aStart, position, gg);
        p += vec3(sin(uTime * 1.9 + aPhase * 31.0), cos(uTime * 1.7 + aPhase * 23.0), 0.0) * 0.02 * (0.4 + (1.0 - gg));
        float dd = smoothstep(0.0, 1.0, uDisperse);
        vec3 dir = normalize(aStart + vec3(0.0001, 0.6, 0.2));
        p += dir * dd * 4.6; p.y += dd * 1.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.7 + 0.3 * sin(uTime * 3.2 + aPhase * 20.0);
        vColor = aColor * (0.66 + 0.46 * tw) * uOpacity * (1.0 - dd * 0.9);
        gl_PointSize = clamp(aSize * uDpr * (28.0 / max(3.0, -mv.z)) * mix(0.7, 1.0, gg), 1.0, 30.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor; void main() {
        vec2 uv = gl_PointCoord - 0.5; float d = length(uv) * 2.0;
        float a = exp(-d * d * 10.0) + exp(-d * d * 3.0) * 0.26;
        if (a < 0.025) discard; gl_FragColor = vec4(vColor * (0.78 + 0.4 * a), clamp(a, 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
  });
  const sleighGroup = new THREE.Group(); sleighGroup.visible = false; scene.add(sleighGroup);
  const sleighPoints = new THREE.Points(sleighGeo, sleighMat); sleighPoints.frustumCulled = false; sleighPoints.renderOrder = 8; sleighGroup.add(sleighPoints);
  const trailN = 260, trailPos = new Float32Array(trailN * 3), trailCol = new Float32Array(trailN * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3).setUsage(THREE.DynamicDrawUsage));
  const trailPoints = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: 0.22, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  trailPoints.frustumCulled = false; sleighGroup.add(trailPoints);
  const SL = { P0: [7.3, 0.25, 1.8], P1: [6.1, 5.3, 2.0], P2: [-2.2, 6.7, 1.6], P3: [-11.8, 2.65, 0.9] };
  const _sp = new THREE.Vector3();
  function bezierAt(u, target) {
    const t = clamp(u, 0, 1), a = 1 - t;
    const x = a * a * a * SL.P0[0] + 3 * a * a * t * SL.P1[0] + 3 * a * t * t * SL.P2[0] + t * t * t * SL.P3[0];
    const y = a * a * a * SL.P0[1] + 3 * a * a * t * SL.P1[1] + 3 * a * t * t * SL.P2[1] + t * t * t * SL.P3[1];
    const z = a * a * a * SL.P0[2] + 3 * a * a * t * SL.P1[2] + 3 * a * t * t * SL.P2[2] + t * t * t * SL.P3[2];
    return target.set(x, y, z);
  }
  let sleighStart = null;
  function startSleigh(time) { sleighStart = time; }
  function updateSleigh(time) {
    if (sleighStart === null) { sleighGroup.visible = false; return -1; }
    const e = time - sleighStart;
    if (e >= 8.0) { sleighGroup.visible = false; return -1; }
    sleighGroup.visible = true;
    const u = smooth(1.45, 6.45, e);
    bezierAt(u, sleighGroup.position);
    sleighGroup.scale.setScalar(1.12);
    sleighGroup.rotation.z = -0.1 * Math.sin(Math.PI * u) + 0.04;
    sleighGroup.rotation.y = -0.12 + 0.16 * Math.sin(Math.PI * u);
    sleighMat.uniforms.uTime.value = time; sleighMat.uniforms.uGather.value = smooth(0, 1.35, e);
    sleighMat.uniforms.uDisperse.value = smooth(6.4, 7.8, e); sleighMat.uniforms.uDpr.value = size.dpr;
    sleighMat.uniforms.uOpacity.value = smooth(0, 0.35, e);
    for (let k = 0; k < trailN; k++) {
      const f = k / trailN;
      bezierAt(Math.max(0, u - f * 0.16), _sp);
      trailPos[k * 3] = _sp.x + (Math.sin(k * 12.7 + time * 0.9) * 0.12 + (Math.random() - 0.5) * 0.06) * (0.3 + f * 2.4);
      trailPos[k * 3 + 1] = _sp.y - f * 0.15 + (Math.cos(k * 7.1 + time * 1.1) * 0.12 + (Math.random() - 0.5) * 0.06) * (0.3 + f * 2.4);
      trailPos[k * 3 + 2] = _sp.z - f * 0.3;
      const fade = Math.pow(1 - f, 1.7) * smooth(0.05, 0.3, u) * (1 - smooth(6.35, 7.2, e));
      const ci = k % 4 === 0 ? [1.0, 0.86, 0.58] : k % 4 === 1 ? [0.64, 1.0, 0.9] : k % 4 === 2 ? [1.0, 0.66, 0.82] : [0.94, 0.98, 1.0];
      trailCol[k * 3] = ci[0] * fade; trailCol[k * 3 + 1] = ci[1] * fade; trailCol[k * 3 + 2] = ci[2] * fade;
    }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
    return e;
  }

  // ---------- 3D 相册卡片：常态在树后星轨上缓慢公转，打开相册/选中时聚拢到前景 ----------
  const photoGroup = new THREE.Group(); scene.add(photoGroup);
  const cards = []; let photoSig = '';
  const cardW = 640, cardH = 832, CARD_ASPECT = 1.9 / 2.46;
  function rrPath(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function fitCover(g, img, x, y, w, h) {
    const iw = img.width || img.videoWidth || 1, ih = img.height || img.videoHeight || 1;
    const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  function drawCardArt(g, item, index, art) {
    const rng = mulberry32(900 + index * 97 + (item.title || '').length * 13);
    const bg = item.bg || '#0d4c40', fg = item.fg || '#9ffbe0';
    const grd = g.createLinearGradient(0, 0, 0, cardH);
    grd.addColorStop(0, '#031310'); grd.addColorStop(0.42, bg); grd.addColorStop(1, '#020b0a');
    g.fillStyle = grd; g.fillRect(0, 0, cardW, cardH);
    // 玻璃高光与星尘
    const halo = g.createRadialGradient(cardW * (0.35 + rng() * 0.3), 300, 20, cardW / 2, 380, 460);
    halo.addColorStop(0, fg + '66'); halo.addColorStop(0.5, fg + '18'); halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.fillRect(0, 0, cardW, cardH);
    for (let k = 0; k < 86; k++) {
      const x = rng() * cardW, y = rng() * 650, r = 0.6 + rng() * 2.1;
      g.globalAlpha = 0.25 + rng() * 0.6; g.fillStyle = k % 4 === 0 ? '#ffe7b5' : k % 5 === 0 ? '#ffc4dc' : '#ffffff';
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    // 图片窗或程序化小圣诞树
    rrPath(g, 38, 64, cardW - 76, 556, 28);
    g.save(); g.clip();
    g.fillStyle = 'rgba(2,14,12,0.62)'; g.fillRect(38, 64, cardW - 76, 556);
    if (art) {
      fitCover(g, art, 38, 64, cardW - 76, 556);
      const shade = g.createLinearGradient(0, 400, 0, 620); shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.52)'); g.fillStyle = shade; g.fillRect(38, 400, cardW - 76, 220);
    } else {
      // 用点阵画一棵小树（与主场景呼应，不依赖任何外部图片）
      const cx = cardW / 2, baseY = 566, topY = 150;
      const cols = ['#ffffff', '#ffe4ad', '#ffb4d2', '#9ffbe0', fg];
      for (let k = 0; k < 720; k++) {
        const lv = Math.floor(Math.pow(rng(), 0.8) * 7); const yy = topY + (lv / 7) * (baseY - topY) + rng() * 52;
        const half = 12 + ((yy - topY) / (baseY - topY)) * 178;
        const edge = Math.pow(rng(), 0.28) * half;
        const x = cx + (rng() < 0.5 ? -1 : 1) * edge * (0.38 + rng() * 0.62);
        g.globalAlpha = 0.35 + rng() * 0.55; g.fillStyle = cols[Math.floor(rng() * cols.length)];
        const r = 1 + rng() * 2.7; g.beginPath(); g.arc(x, yY(yy, 64, 620) ? yy : yy, r, 0, TAU); g.fill();
      }
      g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
      for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx, 520, 100 + k * 24, 19 + k * 2.5, 0, 0, TAU); g.stroke(); }
      g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(cx, 132, 11, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.72)'; g.font = '30px "ZCOOL KuaiLe", "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.fillText('for 可可老师 · 徐可', cx, 598);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; rrPath(g, 38, 64, cardW - 76, 556, 28); g.stroke();
    // 底部文字
    g.textAlign = 'left'; g.fillStyle = 'rgba(190,255,236,0.72)'; g.font = '22px "Segoe UI", sans-serif';
    g.fillText('A  L I T T L E  M E M O R Y', 48, 674);
    g.fillStyle = '#fff8ef'; g.font = '600 58px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif';
    g.fillText(item.title || '圣诞快乐', 46, 746);
    g.fillStyle = fg; g.textAlign = 'right'; g.font = '26px "Segoe UI", "Microsoft YaHei", sans-serif';
    g.fillText(item.date || '12 · 25', cardW - 48, 742);
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(48, 772); g.lineTo(cardW - 48, 772); g.stroke();
    g.textAlign = 'left'; g.fillStyle = 'rgba(230,255,247,0.55)'; g.font = '22px "Microsoft YaHei", sans-serif'; g.fillText('可可老师的圣诞树  ·  MERRY CHRISTMAS', 48, 804);
    g.fillStyle = '#ffd98a'; g.textAlign = 'right'; g.fillText('✶', cardW - 48, 804);
    // 四角装饰
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.5;
    [[26, 26, 1, 1], [cardW - 26, 26, -1, 1], [26, cardH - 26, 1, -1], [cardW - 26, cardH - 26, -1, -1]].forEach(([x, y, sx, sy]) => { g.beginPath(); g.moveTo(x + sx * 28, y); g.lineTo(x, y); g.lineTo(x, y + sy * 28); g.stroke(); });
  }
  function yY(y, a, b) { return y >= a && y <= b; }
  function makePhotoCard(item, index) {
    const c = document.createElement('canvas'); c.width = cardW; c.height = cardH;
    const g = c.getContext('2d'); drawCardArt(g, item, index, null);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const frontMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.46), frontMat);
    const backMat = new THREE.MeshBasicMaterial({ color: 0x0c332c, transparent: true, opacity: 0.7, depthWrite: false });
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.46, 0.035), backMat); back.position.z = -0.022;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: 0xc8fff0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(2.9, 3.5, 1); s.position.z = -0.06;
    const group = new THREE.Group(); group.add(s, back, front); group.userData.index = index; photoGroup.add(group);
    const card = { group, front, back, halo: s, canvas: c, ctx: g, tex, item, index, art: null, userTex: null, pos: new THREE.Vector3(), scale: 0.01, opacity: 0, target: { x: 0, y: 0, z: 0, s: 0.5, o: 0 }, angle: (index / Math.max(1, itemCountRef.n)) * TAU, spin: 0 };
    const loadArt = (src) => {
      const img = new Image(); img.decoding = 'async';
      img.onload = () => { card.art = img; drawCardArt(g, item, index, img); tex.needsUpdate = true; };
      img.onerror = () => { card.art = null; drawCardArt(g, item, index, null); tex.needsUpdate = true; };
      img.src = src;
    };
    if (item.uri && !/^asset:/i.test(item.uri)) loadArt(item.uri);
    else if (item.uri) loadArt(item.uri);
    return card;
  }
  const itemCountRef = { n: ALBUM_SEED.length };
  /** 由主线程同步相册内容；未提供 uri 的条目使用程序化占位卡面。 */
  function setPhotos(list) {
    const arr = Array.isArray(list) ? list.slice(0, 12) : [];
    const sig = arr.map(p => `${p.key || p.title || ''}|${p.uri ? String(p.uri).length + ':' + String(p.uri).slice(0, 46) + ':' + String(p.uri).slice(-24) : ''}`).join('~');
    if (sig === photoSig) return cards.length;
    photoSig = sig;
    for (const card of cards) { photoGroup.remove(card.group); card.tex.dispose(); card.front.material.dispose(); card.back.material.dispose(); card.halo.material.dispose(); card.front.geometry.dispose(); card.back.geometry.dispose(); }
    cards.length = 0; itemCountRef.n = Math.max(1, arr.length);
    arr.forEach((item, index) => {
      const card = makePhotoCard(item, index);
      // 起始位置撒在树前，避免下一帧跳变
      card.pos.set((index % 2 ? 1 : -1) * (3 + Math.random() * 3), 1 + Math.random() * 3, 3 + Math.random() * 2);
      card.target.s = 0.3; cards.push(card);
    });
    return cards.length;
  }
  /** 相册打开时的双主体构图：左侧留给树与聚焦卡片，右侧留给面板；数值与 styles.css 的面板宽度保持一致。 */
  function galleryLayout() {
    const aspect = size.w / Math.max(1, size.h);
    const fovBase = HERO.fov * clamp(1.46 / aspect, 1, 1.75);
    const V = Math.tan(fovBase * Math.PI / 360) * aspect;
    const short = size.h <= 500;
    const panelW = Math.min(short ? 340 : 410, short ? size.w * 0.44 : size.w - 24);
    const panelFrac = (panelW + 14) / Math.max(1, size.w);
    const freeFrac = clamp(1 - panelFrac, 0.42, 0.82);
    const dist = HERO.dist * (freeFrac < 0.5 ? 1.05 : 1.0);
    const treeCenter = freeFrac * 0.36;
    const Dtree = dist * V;
    const targetX = (0.5 - treeCenter) * 2 * Dtree;
    const cardCenter = freeFrac * 0.72, cardZ = 3.2;
    const Dcard = Math.max(1, dist - cardZ) * V;
    const cardX = targetX + (cardCenter - 0.5) * 2 * Dcard;
    return { aspect, fovBase, freeFrac, dist, targetX, cardCenter, cardX, cardZ };
  }
  function updateCards(time, dt, view) {
    const n = cards.length; if (!n) return;
    const gallery = !!view.galleryOpen, focus = Number.isInteger(view.focusCard) ? view.focusCard : -1;
    const gl = gallery ? galleryLayout() : null;
    // 主界面只留树与祝福；回忆卡片在打开「相册」时才从星尘里浮现，避免遮挡树和右侧文案。
    const radius = gallery ? 4.95 : 5.65, baseScale = gallery ? 0.82 : 0.30, baseOp = gallery ? 0.92 : 0.0;
    const look = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const card = cards[i];
      const angle = (i / n) * TAU + 1.15 + time * (gallery ? 0.10 : 0.055);
      let tx = Math.cos(angle) * radius, tz = Math.sin(angle) * radius * 0.62 + 0.4;
      let ty = 0.75 + ((i * 3 + n) % n) / Math.max(1, n) * 3.2 + Math.sin(time * 0.7 + i * 1.7) * 0.12;
      let ts = baseScale, to = baseOp, tilt = 0.06 * Math.sin(time * 0.8 + i);
      if (gallery && focus === i) { tx = gl.cardX; ty = 1.0; tz = gl.cardZ; ts = 1.0; to = 1; tilt = 0.035 * Math.sin(time * 1.1); }
      else if (focus >= 0 && gallery) { to = 0.34; ts = 0.66; }
      const k = 1 - Math.exp(-dt * 3.6);
      card.pos.x += (tx - card.pos.x) * k; card.pos.y += (ty - card.pos.y) * k; card.pos.z += (tz - card.pos.z) * k;
      card.scale += (ts - card.scale) * k; card.opacity += (to - card.opacity) * k;
      card.group.position.copy(card.pos); card.group.scale.setScalar(Math.max(0.001, card.scale));
      look.copy(camera.position); card.group.lookAt(look); card.group.rotateZ(tilt);
      card.front.material.opacity = card.opacity; card.back.material.opacity = card.opacity * 0.85; card.halo.material.opacity = card.opacity * 0.3;
      card.front.material.depthTest = true; card.front.renderOrder = 4;
    }
  }
  const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
  /** 屏幕坐标（0..1，从左上起）点击拾取相册卡片，返回下标或 -1。 */
  function pickCard(nx, ny) {
    _ndc.set(nx * 2 - 1, -(ny * 2 - 1)); _ray.setFromCamera(_ndc, camera);
    const hits = _ray.intersectObjects(cards.map(c => c.front), false);
    if (hits.length) { const idx = hits[0].object.userData.index; return idx === undefined ? cards.findIndex(c => c.front === hits[0].object) : idx; }
    return -1;
  }

  // ---------- 许愿星：把许愿文字采样成粒子，从树脚缓缓升到树前 ----------
  const WISH_MAX = 1500;
  const wishGeo = new THREE.BufferGeometry();
  const wishMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime, uDpr, uOpacity; attribute vec3 aColor; attribute float aSize, aPhase;
      varying vec3 vColor; varying float vFade;
      void main() {
        float t = uTime; vec3 p = position;
        p.x *= 1.0 + 0.06 * sin(t * 1.2 + aPhase);
        p.x += sin(t * 1.6 + aPhase * 6.283) * 0.045 * min(1.0, t * 0.6);
        p.y += sin(t * 1.9 + aPhase * 4.0) * 0.028 + t * 0.045;
        p.z += sin(t * 1.4 + aPhase * 5.0) * 0.08;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vFade = (1.0 - smoothstep(4.9, 6.1, t)) * smoothstep(0.0, 0.45, t) * uOpacity;
        vColor = aColor * (0.74 + 0.32 * sin(t * 4.0 + aPhase * 15.0));
        gl_PointSize = clamp(aSize * uDpr * (27.0 / max(4.0, -mv.z)) * (1.0 - 0.25 * smoothstep(4.0, 6.1, t)), 1.0, 36.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor; varying float vFade;
      void main() {
        vec2 uv = gl_PointCoord - 0.5; float d = length(uv) * 2.0;
        float a = exp(-d * d * 9.0) + exp(-d * d * 2.8) * 0.22; if (a < 0.02) discard;
        gl_FragColor = vec4(vColor * (0.82 + 0.34 * a), clamp(a, 0.0, 1.0) * vFade);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const wishPoints = new THREE.Points(wishGeo, wishMat); wishPoints.frustumCulled = false; wishPoints.visible = false; wishPoints.position.set(0, -1.45, 3.0); wishPoints.renderOrder = 16; scene.add(wishPoints);
  let wishStart = -Infinity, wishCurrent = '';
  function triggerWish(text, time = lastTime) {
    const msg = String(text || '平安喜乐').trim().slice(0, 24) || '平安喜乐';
    wishCurrent = msg;
    const c = document.createElement('canvas'); c.width = 1400; c.height = 320;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 170; g.font = `600 ${fs}px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif`;
    const measured = g.measureText(msg).width, maxW = 1280; if (measured > maxW) { fs = Math.max(72, Math.floor(fs * maxW / measured)); g.font = `600 ${fs}px "ZCOOL KuaiLe", "Microsoft YaHei", "PingFang SC", sans-serif`; }
    g.fillText(msg, 700, 170);
    const data = g.getImageData(0, 0, c.width, c.height).data, pts = [];
    for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) if (data[(y * c.width + x) * 4 + 3] > 110) pts.push([x, y]);
    const rng = mulberry32(700 + msg.length * 13);
    const out = [], step = Math.max(1, Math.ceil(pts.length / WISH_MAX));
    for (let k = 0; k < pts.length && out.length < WISH_MAX; k += step) out.push(pts[k]);
    const n = out.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
    const pal = [hexVec('#ff9bc8'), hexVec('#ffd8ea'), hexVec('#ffe2a4'), hexVec('#b6ffe8'), hexVec('#fff6ef')];
    for (let i = 0; i < n; i++) {
      pos.set([(out[i][0] - 700) / 700 * 5.1, -(out[i][1] - 170) / 170 * 1.15, (rng() - 0.5) * 0.24], i * 3);
      const cc = pal[Math.floor(rng() * pal.length)]; col.set([cc[0], cc[1], cc[2]], i * 3);
      sz[i] = 1.35 + rng() * 1.7; ph[i] = rng();
    }
    wishGeo.dispose();
    wishGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); wishGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    wishGeo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1)); wishGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    wishStart = time; wishPoints.visible = true;
    return { text: msg, particles: n };
  }
  function updateWish(time) {
    if (!wishPoints.visible) return null;
    const t = time - wishStart;
    if (t > 6.2) { wishPoints.visible = false; return null; }
    wishMat.uniforms.uTime.value = Math.max(0, t); wishMat.uniforms.uDpr.value = size.dpr;
    wishMat.uniforms.uOpacity.value = smooth(-0.05, 0.5, t);
    wishPoints.position.y = -1.55 + smooth(0, 4.6, t) * 1.15;
    return { age: t, text: wishCurrent };
  }

  // ---------- 合成、相机、配置与主循环 ----------
  let composer = null, bloomPass = null;
  let lastTime = 0, lastView = null, firstFrame = true, lastMode = '';
  let floatW = 0, weatherCur = 0, energyCur = 0, burstEase = 0, spinAngle = 0;
  let handBurstCur = 0, nebulaCur = 0;
  let lastIntroT = 0, appliedPc = -1, appliedBox = -1, appliedBell = -1;
  const introFired = new Set();
  const orbit = { yaw: 0.04, pitch: 0.03, zoom: 1 };
  const cfgApplied = { ...DEFAULT_CONFIG };
  const INTRO_END = 14.2;
  function resetOrbit() { orbit.yaw = 0.04; orbit.pitch = 0.03; orbit.zoom = 1; }
  function orbitBy(dx, dy) {
    orbit.yaw = clamp(orbit.yaw + dx * 0.0046, -1.05, 1.05);
    orbit.pitch = clamp(orbit.pitch + dy * 0.0036, -0.24, 0.5);
  }
  function zoomBy(factor) { orbit.zoom = clamp(orbit.zoom * factor, 0.62, 1.5); }
  function clearFireworks() {
    for (const b of bursts) { flashGroup.remove(b.flash); b.flash.material.dispose(); }
    bursts.length = 0;
  }
  function disposeComposer() {
    if (!composer) return;
    try { composer.dispose(); } catch { /* 忽略旧版 three 的释放差异 */ }
    composer = null; bloomPass = null;
  }
  function ensureComposer() {
    disposeComposer();
    if (!quality.bloom) return;
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(size.dpr); composer.setSize(size.w, size.h);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(size.w, size.h), 0.36, 0.62, 0.38);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }
  function applyConfig(cfg) {
    if (!cfg) return;
    const paletteChanged = cfg.primary !== cfgApplied.primary || cfg.accent !== cfgApplied.accent || cfg.bellColor !== cfgApplied.bellColor || cfg.boxColor1 !== cfgApplied.boxColor1;
    if (cfg.primary !== cfgApplied.primary || cfg.accent !== cfgApplied.accent) {
      const p = hexVec(cfg.primary || DEFAULT_CONFIG.primary), a = hexVec(cfg.accent || DEFAULT_CONFIG.accent);
      mainMat.uniforms.uColorPrimary.value.set(p[0], p[1], p[2]);
      mainMat.uniforms.uColorAccent.value.set(a[0], a[1], a[2]);
      ribbonMat.uniforms.uColorPrimary.value.set(p[0], p[1], p[2]);
      ribbonMat.uniforms.uColorAccent.value.set(a[0], a[1], a[2]);
      fringeMat.uniforms.uColorPrimary.value.set(p[0], p[1], p[2]);
      fringeMat.uniforms.uColorAccent.value.set(a[0], a[1], a[2]);
    }
    Object.assign(cfgApplied, cfg);
    const pc = clamp(Math.round((Number(cfg.particleCount) || DEFAULT_CONFIG.particleCount) / 500) * 500, 1000, 10000);
    const boxN = clamp(Math.round((Number(cfg.boxCount) || 0) / 10) * 10, 0, MAX_BOXES);
    const bellN = clamp(Math.round((Number(cfg.bellCount) || 0) / 10) * 10, 0, MAX_BELLS);
    if (pc !== appliedPc || quality.name !== quality.drawnFor) {
      const ratio = pc / 10000;
      const mainDrawn = clamp(Math.round(quality.main * ratio), 1, MAX_MAIN);
      mainGeo.setDrawRange(0, mainDrawn);
      ribGeo.setDrawRange(0, clamp(Math.round(quality.ribbon * Math.max(0.35, ratio)), 1, MAX_RIBBON));
      fringeGeo.setDrawRange(0, clamp(Math.round(mainDrawn * BEAUTIFY.fringeRatio), 1, MAX_FRINGE));
      appliedPc = pc; quality.drawnFor = quality.name;
    }
    boxMesh.count = boxN; bellMesh.count = bellN; appliedBox = boxN; appliedBell = bellN;
    applyDecorColors(cfgApplied);
    if (paletteChanged) applyPearlColors(cfgApplied);
  }
  /** 画质档位：smooth / balanced / high。切换后下一帧自动重设 drawRange、DPR 与泛光。 */
  function setQuality(name) {
    const q = QUALITY[name]; if (!q) return false;
    Object.assign(quality, q, { name, drawnFor: '' });
    const rawDpr = size.rawDpr || 1;
    size.dpr = name === 'smooth' ? 1 : name === 'balanced' ? clamp(rawDpr, 1.15, 1.5) : clamp(rawDpr * 1.1, 1.5, 2);
    mainMat.uniforms.uDpr.value = size.dpr; ribbonMat.uniforms.uDpr.value = size.dpr;
    fringeMat.uniforms.uDpr.value = size.dpr; pearlMat.uniforms.uDpr.value = size.dpr;
    heartMat.uniforms.uDpr.value = size.dpr; snowMat.uniforms.uDpr.value = size.dpr;
    sleighMat.uniforms.uDpr.value = size.dpr; wishMat.uniforms.uDpr.value = size.dpr;
    snowGeo.setDrawRange(0, Math.min(MAX_SNOW, quality.snow));
    heartGeo.setDrawRange(0, Math.min(MAX_HEART, quality.heart));
    ambGeo.setDrawRange(0, Math.min(maxAmb, quality.ambient));
    starGeo.setDrawRange(0, Math.min(maxStars, quality.starfield));
    pearlGeo.setDrawRange(0, Math.min(MAX_PEARLS, BEAUTIFY.pearls[name] || 0));
    applyConfig(cfgApplied);
    renderer.setPixelRatio(size.dpr); renderer.setSize(size.w, size.h, false);
    ensureComposer();
    return true;
  }
  /** 画布尺寸由布局（而非仅 window）决定；rawDpr 传 window.devicePixelRatio。 */
  function resize(w, h, rawDpr = 1) {
    w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h));
    const changed = size.w !== w || size.h !== h || size.rawDpr !== rawDpr;
    size.w = w; size.h = h; size.rawDpr = rawDpr;
    // 初次 / 尺寸变化时按当前档位重新计算内部像素比（smooth 恒为 1，balanced 1.15–1.5，high 1.5–2）。
    const pr = quality.name === 'smooth' ? 1 : quality.name === 'balanced' ? clamp(rawDpr, 1.15, 1.5) : clamp(rawDpr * 1.1, 1.5, 2);
    const prChanged = size.dpr !== pr;
    size.dpr = pr;
    if (!changed && !prChanged) return;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setPixelRatio(size.dpr); renderer.setSize(w, h, false);
    mainMat.uniforms.uDpr.value = size.dpr; ribbonMat.uniforms.uDpr.value = size.dpr;
    fringeMat.uniforms.uDpr.value = size.dpr; pearlMat.uniforms.uDpr.value = size.dpr;
    heartMat.uniforms.uDpr.value = size.dpr; snowMat.uniforms.uDpr.value = size.dpr;
    sleighMat.uniforms.uDpr.value = size.dpr; wishMat.uniforms.uDpr.value = size.dpr;
    if (composer) { composer.setPixelRatio(size.dpr); composer.setSize(w, h); if (bloomPass) bloomPass.setSize(w, h); }
  }

  const INTRO_KEYS = [
    [0.0, { dist: 22.0, tx: 0.0, ty: 0.55, tz: 0.0, yaw: 0.18, pitch: 0.02, roll: 0.0 }],
    [1.0, { dist: 20.4, tx: 0.0, ty: 0.62, tz: 0.0, yaw: 0.30, pitch: 0.04, roll: 0.0 }],
    [2.6, { dist: 16.5, tx: 0.0, ty: 0.72, tz: 0.0, yaw: 0.58, pitch: 0.075, roll: 0.025 }],
    [4.3, { dist: 13.5, tx: 0.0, ty: 0.45, tz: 0.0, yaw: 0.20, pitch: 0.06, roll: 0.0 }],
    [6.2, { dist: 12.6, tx: 0.0, ty: 0.42, tz: 0.0, yaw: -0.17, pitch: 0.025, roll: -0.03 }],
    [7.6, { dist: 14.6, tx: HERO.offX * 0.45, ty: 0.62, tz: 0.0, yaw: -0.22, pitch: 0.03, roll: 0.0 }],
    [9.0, { dist: 9.8, tx: HERO.offX * 0.28, ty: 2.42, tz: 0.0, yaw: 0.10, pitch: 0.085, roll: 0.04 }],
    [10.25, { dist: 6.7, tx: 0.0, ty: TOPPER_Y - 0.10, tz: 0.0, yaw: 0.26, pitch: 0.115, roll: 0.065 }],
    [11.4, { dist: 8.6, tx: HERO.offX * 0.24, ty: 3.62, tz: 0.0, yaw: -0.12, pitch: 0.085, roll: -0.03 }],
    [12.8, { dist: HERO.dist, tx: HERO.offX, ty: HERO.targetY, tz: 0.0, yaw: 0.06, pitch: 0.035, roll: 0.0 }],
    [14.2, { dist: HERO.dist * 0.985, tx: HERO.offX, ty: HERO.targetY, tz: 0.0, yaw: 0.02, pitch: 0.035, roll: 0.0 }],
  ];
  function sampleKeys(t) {
    const K = INTRO_KEYS;
    if (t <= K[0][0]) return { ...K[0][1] };
    if (t >= K[K.length - 1][0]) return { ...K[K.length - 1][1] };
    for (let i = 0; i < K.length - 1; i++) {
      if (t >= K[i][0] && t <= K[i + 1][0]) {
        const a = K[i][1], b = K[i + 1][1], f = smooth(K[i][0], K[i + 1][0], t), out = {};
        for (const key of Object.keys(a)) out[key] = lerp(a[key], b[key], f);
        return out;
      }
    }
    return { ...K[K.length - 1][1] };
  }
  function updateCamera(time, view, offX) {
    const aspect = size.w / Math.max(1, size.h);
    const fovBase = HERO.fov * clamp(1.46 / aspect, 1, 1.75);
    camera.up.set(0, 1, 0);
    if (view.mode === 'intro') {
      const t = clamp(view.introTime || 0, 0, INTRO_END + 2), k = sampleKeys(t);
      const tx = k.tx * (offX / HERO.offX), ty = k.ty, tz = k.tz, cp = Math.cos(k.pitch);
      camera.position.set(tx + Math.sin(k.yaw) * cp * k.dist, ty + Math.sin(k.pitch) * k.dist, tz + Math.cos(k.yaw) * cp * k.dist);
      camera.lookAt(tx, ty, tz); camera.rotateZ(k.roll);
      camera.fov = fovBase * (1 + 0.03 * (1 - smooth(11.5, 13.5, t)));
    } else if (view.mode === 'star') {
      const yaw = orbit.yaw + time * 0.22, pitch = clamp(0.085 + orbit.pitch + 0.04 * Math.sin(time * 0.6), -0.24, 0.55);
      const dist = HERO.dist * orbit.zoom * 0.95, cp = Math.cos(pitch), tx = offX * 0.86, ty = 1.08;
      camera.position.set(tx + Math.sin(yaw) * cp * dist, ty + Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
      camera.lookAt(tx, ty, 0); camera.rotateZ(Math.sin(time * 0.23) * 0.022);
      camera.fov = fovBase;
    } else {
      const gallery = !!view.galleryOpen;
      const yaw = orbit.yaw + Math.sin(time * 0.19) * 0.04 + (gallery ? -0.025 : 0);
      const pitch = clamp(0.035 + orbit.pitch + 0.008 * Math.sin(time * 0.31), -0.24, 0.55);
      // 相册打开时把树与当前选中的照片一起放进左侧自由区，避免照片被右侧面板盖住。
      const gl = gallery ? galleryLayout() : null;
      const dist = (gl ? gl.dist : HERO.dist) * orbit.zoom, cp = Math.cos(pitch), tx = gl ? gl.targetX : offX, ty = HERO.targetY + (gallery ? 0.03 : 0);
      camera.position.set(tx + Math.sin(yaw) * cp * dist, ty + Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
      camera.lookAt(tx, ty, 0);
      camera.fov = gl ? gl.fovBase : fovBase;
    }
    camera.updateProjectionMatrix();
  }
  const dummy = new THREE.Object3D();
  function updateDecor(time, view, floatWeight, burst, grown) {
    const boxN = Math.max(0, Math.min(MAX_BOXES, boxMesh.count));
    const bellN = Math.max(0, Math.min(MAX_BELLS, bellMesh.count));
    const orbitScale = 1.0;
    for (let i = 0; i < boxN; i++) {
      const k = i * 3;
      let px = lerp(decorCloud[k], decorTree[k], grown), py = lerp(decorCloud[k + 1], decorTree[k + 1], grown) + Math.sin(time * 0.95 + decorPhase[i]) * 0.022, pz = lerp(decorCloud[k + 2], decorTree[k + 2], grown);
      px = lerp(px, decorCloud[k] * orbitScale, floatWeight); py = lerp(py, decorCloud[k + 1], floatWeight); pz = lerp(pz, decorCloud[k + 2], floatWeight);
      px += decorBurst[k] * burst * 1.15; py += decorBurst[k + 1] * burst * 0.75; pz += decorBurst[k + 2] * burst * 0.6;
      const sc = decorBaseScale[i] * (1 + energyCur * 0.34 + 0.11 * Math.sin(time * 2.1 + decorPhase[i])) * lerp(0.25, 1, grown) * lerp(1, 0.28, floatWeight);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(decorRot[k] + time * 0.3, decorRot[k + 1] + time * 0.24, decorRot[k + 2]);
      dummy.scale.setScalar(Math.max(0.001, sc)); dummy.updateMatrix(); boxMesh.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < bellN; i++) {
      const k = i * 3;
      let px = lerp(decorCloud[k], decorTree[k], grown), py = lerp(decorCloud[k + 1], decorTree[k + 1], grown) + Math.sin(time * 0.95 + decorPhase[i] + 1.3) * 0.028, pz = lerp(decorCloud[k + 2], decorTree[k + 2], grown);
      px = lerp(px, decorCloud[k] * orbitScale, floatWeight); py = lerp(py, decorCloud[k + 1], floatWeight); pz = lerp(pz, decorCloud[k + 2], floatWeight);
      px += decorBurst[k] * burst * 1.15; py += decorBurst[k + 1] * burst * 0.75; pz += decorBurst[k + 2] * burst * 0.6;
      const sc = decorBaseScale[i] * 0.72 * (1 + energyCur * 0.42 + 0.16 * Math.sin(time * 3.0 + decorPhase[i] * 1.7)) * lerp(0.25, 1, grown) * lerp(1, 0.28, floatWeight);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(decorRot[k] + time * 0.55, decorRot[k + 1] + time * 0.36, decorRot[k + 2]);
      dummy.scale.setScalar(Math.max(0.001, sc)); dummy.updateMatrix(); bellMesh.setMatrixAt(i, dummy.matrix);
    }
    boxMesh.instanceMatrix.needsUpdate = true; bellMesh.instanceMatrix.needsUpdate = true;
  }
  /** 提前排队一组开场自动烟花（保持确定性，不依赖 Math.random）。 */
  function introFireworks(mark, time, origins) {
    for (const [ox, oy, oz] of origins) addBurst(new THREE.Vector3(ox, oy, oz), time, { count: 220, speed: 2.9, life: 1.8 });
  }
  /** 主渲染：view 由 UI 每帧传入；返回调试信息。 */
  function render(time, view) {
    time = Number.isFinite(time) ? time : lastTime;
    const dt = firstFrame ? 0.016 : clamp(time - lastTime, 0, 0.08);
    if (!view) view = lastView || { mode: 'tree', introTime: 0, config: DEFAULT_CONFIG };
    lastView = view; lastTime = time;
    const cfg = view.config || DEFAULT_CONFIG;
    applyConfig(cfg);
    const mode = view.mode || 'tree';
    const introT = mode === 'intro' ? Math.max(0, Number(view.introTime) || 0) : 0;

    if (mode === 'intro' && (lastMode !== 'intro' || introT < lastIntroT - 0.3)) {
      clearFireworks(); introFired.clear(); lastIntroT = 0; resetOrbit();
    }
    if (mode === 'intro') lastIntroT = introT;
    else lastIntroT = 0;
    const enteringFloat = mode === 'star' ? 1 : 0;
    floatW += (enteringFloat - floatW) * (1 - Math.exp(-dt * 3.1));
    weatherCur += ((view.weather ? 1 : 0) - weatherCur) * (1 - Math.exp(-dt * 1.15));
    energyCur += (clamp(Number(view.energy) || 0, 0, 1) - energyCur) * (1 - Math.exp(-dt * 8.0));
    const handBurstTarget = clamp(Number(view.handBurst) || 0, 0, 1.6);
    const nebulaTarget = clamp(Number(view.nebula) || 0, 0, 1);
    handBurstCur += (handBurstTarget - handBurstCur) * (1 - Math.exp(-dt * 6.5));
    nebulaCur += (nebulaTarget - nebulaCur) * (1 - Math.exp(-dt * 3.4));
    if (firstFrame) { energyCur = 0; handBurstCur = handBurstTarget; nebulaCur = nebulaTarget; }

    // 场景形态权重：种子(星点) → 吸积盘 → 光环漏斗 → 圣诞树；常态只取树权重。
    let seedW = 0, diskW = 0, funnelW = 0, treeW = 1, burst = clamp(Number(view.burst) || 0, 0, 1);
    if (mode === 'intro') {
      seedW = 1 - smooth(0.35, 2.0, introT);
      diskW = smooth(0.55, 2.2, introT) * (1 - smooth(3.0, 5.4, introT));
      funnelW = smooth(1.8, 3.6, introT) * (1 - smooth(4.7, 7.3, introT));
      treeW = smooth(3.4, 7.2, introT);
      burst = Math.max(burst, (1 - smooth(0.65, 2.7, introT)) * 0.98);
    }
    burstEase += (burst - burstEase) * (1 - Math.exp(-dt * 15));
    if (firstFrame) burstEase = burst;

    // 树体与光带 uniforms
    for (const mat of [mainMat, ribbonMat, fringeMat]) {
      const u = mat.uniforms;
      u.uTime.value = time; u.uSeedW.value = seedW; u.uDiskW.value = diskW; u.uFunnelW.value = funnelW; u.uTreeW.value = treeW;
      // 手势散开叠加在开场/烟花爆闪之上；光带只跟一部分，避免整棵树被吹散。
      u.uBurst.value = mat === mainMat ? Math.min(1.45, burstEase + handBurstCur * 0.72)
        : mat === ribbonMat ? burstEase * 0.35 + handBurstCur * 0.2
          : Math.min(1.25, burstEase * 0.9 + handBurstCur * 0.46);
      u.uNebulae.value = nebulaCur;
      u.uDpr.value = size.dpr;
      u.uModeFloat.value = floatW;
      u.uBrightness.value = (mat === mainMat ? 1.0 : mat === ribbonMat ? 1.18 : 1.04) + energyCur * (mat === mainMat ? 0.30 : mat === ribbonMat ? 0.38 : 0.24) + (mode === 'star' ? 0.06 : 0) + handBurstCur * 0.16;
      u.uOpacity.value = 1.0;
      u.uPointScale.value = (mat === mainMat ? 1.0 + 0.02 * Math.sin(time * 0.9) : mat === ribbonMat ? 1.15 : 0.94 + 0.015 * Math.sin(time * 1.1)) * (1.0 + handBurstCur * 0.12 + nebulaCur * 0.08);
    }
    if (mode === 'intro') { spinAngle = 0; treeGroup.rotation.y = Math.sin(time * 0.23) * 0.2; }
    else {
      spinAngle += dt * (mode === 'star' ? 0.2 : view.galleryOpen ? 0.1 : 0.03);
      treeGroup.rotation.y = Math.sin(time * 0.2) * 0.1 + spinAngle;
    }
    treeGroup.position.y = mode === 'intro' ? (1 - smooth(0.3, 2.0, introT)) * 0.07 : 0;

    // 美化层：珍珠灯串、树后柔光。全部只跟随现有状态，不新增相机/后处理通道。
    const pearlGrow = mode === 'intro' ? smooth(4.4, 7.9, introT) : 1;
    const pearlOpacity = pearlGrow * (1 - floatW * 0.78) * (0.92 + energyCur * 0.08);
    pearlMat.uniforms.uTime.value = time;
    pearlMat.uniforms.uDpr.value = size.dpr;
    pearlMat.uniforms.uBurst.value = Math.min(1.45, burstEase * 0.9 + handBurstCur * 0.5);
    pearlMat.uniforms.uPointScale.value = 1.0 + 0.035 * Math.sin(time * 0.8) + energyCur * 0.10;
    pearlMat.uniforms.uOpacity.value = pearlOpacity;
    pearlPoints.visible = pearlOpacity > 0.015;
    const haloGrow = mode === 'intro' ? smooth(2.6, 7.4, introT) : 1;
    halo.visible = !!BEAUTIFY.halo && haloGrow > 0.012;
    halo.material.opacity = (0.30 + 0.045 * Math.sin(time * 0.62) + energyCur * 0.09) * haloGrow * (1 - floatW * 0.6);
    const haloBreath = 1 + 0.025 * Math.sin(time * 0.48);
    halo.scale.set(10.8 * haloBreath, 12.0 * haloBreath, 1);

    // 树顶生长与特写
    const topperGrow = mode === 'intro' ? smooth(5.7, 8.4, introT) : 1;
    const glowPulse = mode === 'intro' ? smooth(8.7, 10.1, introT) * (1 - smooth(10.55, 11.8, introT)) : 0;
    topperGroup.visible = topperGrow > 0.015;
    const tScale = lerp(0.18, 1, topperGrow) * (1 + 0.04 * Math.sin(time * 2.1) + energyCur * 0.13 + (mode === 'star' ? 0.11 : 0));
    topperGroup.scale.setScalar(tScale);
    topperGroup.rotation.y = Math.sin(time * 0.5) * 0.14 + floatW * time * 0.3;
    heartMat.uniforms.uTime.value = time; heartMat.uniforms.uDpr.value = size.dpr; heartMat.uniforms.uScale.value = 1.0;
    heartMat.uniforms.uBright.value = 1.12 + energyCur * 0.55 + 0.1 * Math.sin(time * 2.3);
    globeMat.uniforms.uTime.value = time;
    ringA.rotation.z = time * 0.52; ringB.rotation.z = -time * 0.35;
    ringA.material.opacity = 0.36 + 0.2 * Math.sin(time * 1.35) + energyCur * 0.18;
    ringB.material.opacity = 0.22 + 0.14 * Math.sin(time * 1.05 + 1.0) + energyCur * 0.12;
    flareMat.opacity = clamp(0.48 + 0.12 * Math.sin(time * 1.75) + energyCur * 0.33 + glowPulse * 0.28, 0, 1);
    const fs = 3.25 + 0.24 * Math.sin(time * 1.6) + energyCur * 0.9 + glowPulse * 2.1;
    flare.scale.set(fs, fs, 1);

    // 实例化装饰
    const grown = mode === 'intro' ? smooth(4.35, 8.2, introT) : 1;
    updateDecor(time, view, floatW, burstEase, grown);

    // 地面光池、脉冲环、礼盒
    const groundGrow = mode === 'intro' ? smooth(2.5, 6.4, introT) : 1;
    groundGroup.visible = groundGrow > 0.008;
    groundMat.opacity = (0.72 + weatherCur * 0.13) * (1 - floatW * 0.28) * groundGrow;
    groundAuraMat.opacity = (0.17 + 0.035 * Math.sin(time * 0.55) + energyCur * 0.06) * groundGrow * (1 - floatW * 0.35);
    for (let i = 0; i < pulseRings.length; i++) {
      const ring = pulseRings[i], ph = (time * 0.115 + ring.userData.phase) % 1, rs = 0.72 + ph * 5.4;
      ring.scale.set(rs, rs, 1);
      ring.material.opacity = Math.pow(1 - ph, 1.4) * 0.42 * groundGrow * (1 - floatW * 0.5) * (0.85 + energyCur * 0.45);
    }
    groundDust.rotation.y = time * 0.03;
    groundDust.material.opacity = (0.5 + 0.15 * Math.sin(time * 0.9) + energyCur * 0.18) * groundGrow * (1 - floatW * 0.4);
    giftGroup.position.y = BASE_Y - 0.02 + Math.sin(time * 1.25) * 0.035;
    giftGroup.rotation.y = -0.28 + Math.sin(time * 0.5) * 0.22;
    giftGroup.scale.setScalar(0.92 * lerp(0.4, 1, groundGrow) * (1 + energyCur * 0.05));
    keyLight.intensity = 2.0 + energyCur * 0.4;
    mintLight.intensity = 24 + energyCur * 16; pinkLight.intensity = 18 + energyCur * 10; warmLight.intensity = 34 + energyCur * 12;

    // 雪 / 星尘 / 远景星空
    const snowGrow = mode === 'intro' ? smooth(5.0, 9.0, introT) : 1;
    snowMat.uniforms.uTime.value = time; snowMat.uniforms.uDpr.value = size.dpr; snowMat.uniforms.uWeather.value = weatherCur;
    snowMat.uniforms.uOpacity.value = (0.42 + 0.47 * weatherCur + 0.07 * Math.sin(time * 0.8)) * snowGrow * (cfg.snowQuality === false ? 0.62 : 1);
    snowPoints.visible = snowMat.uniforms.uOpacity.value > 0.012;
    ambientMat.opacity = (0.6 + 0.12 * Math.sin(time * 0.7) + energyCur * 0.1) * (mode === 'intro' ? smooth(0.4, 2.4, introT) : 1);
    ambientPoints.rotation.y = time * 0.012;
    ambientPoints.rotation.z = Math.sin(time * 0.05) * 0.025;
    starMat.opacity = 0.8 + 0.12 * Math.sin(time * 0.55);
    starPoints.rotation.z = Math.sin(time * 0.025) * 0.02;

    // 开场自动烟花与手动机位
    if (mode === 'intro') {
      const marks = [
        ['m70', 6.85, [[-7.2, 4.7, -2.4], [3.8, 5.7, -3.0], [6.3, 3.5, -1.6]]],
        ['m94', 9.45, [[-4.8, 5.45, -3.2], [5.4, 4.8, -2.8]]],
        ['m123', 12.35, [[4.7, 4.4, -2.2], [-5.2, 4.9, -2.4], [5.9, 2.2, -3.0]]],
        ['m135', 13.5, [[-7.6, 3.2, -3.2], [2.4, 5.8, -3.6]]],
      ];
      for (const [id, at, origins] of marks) if (introT >= at && !introFired.has(id)) { introFireworks(id, time, origins); introFired.add(id); }
    }
    const fireCount = updateFireworks(time);

    // 雪橇、愿望与卡片
    const sleighE = updateSleigh(time);
    const wishInfo = updateWish(time);
    const photoVisible = mode !== 'intro' || introT > 11.8;
    photoGroup.visible = photoVisible && cards.length > 0;
    if (photoGroup.visible) updateCards(time, dt, view);

    // 相机
    const aspect = size.w / Math.max(1, size.h);
    const offX = 0.85 + 0.8 * clamp((aspect - 1.33) / 0.44, 0, 1);
    updateCamera(time, view, offX);

    if (bloomPass) bloomPass.strength = 0.32 + energyCur * 0.12 + (mode === 'star' ? 0.08 : 0);
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    firstFrame = false; lastMode = mode;
    return {
      fps: debug.fps, dpr: size.dpr, quality: quality.name, width: size.w, height: size.h,
      fireCount, sleighE, wish: wishInfo, cards: cards.length, bursts: bursts.length,
      mode, floatW, weather: weatherCur, energy: energyCur, calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles, points: mainGeo.drawRange.count + ribGeo.drawRange.count + fringeGeo.drawRange.count + pearlGeo.drawRange.count,
      beautify: {
        pearls: Math.min(MAX_PEARLS, BEAUTIFY.pearls[quality.name] || 0),
        fringe: fringeGeo.drawRange.count,
        halo: !!BEAUTIFY.halo && halo.visible,
      },
    };
  }
  /** 找到当前帧的立拍 JPEG（preserveDrawingBuffer 已开）。 */
  function snapshot() {
    try { return renderer.domElement.toDataURL('image/jpeg', 0.92); } catch { return null; }
  }
  /** 把屏幕坐标 (nx,ny: 0..1，左上原点) 转成世界 z≈0 平面上的点，供点击烟花定位。 */
  const _ray2 = new THREE.Raycaster(), _ndc2 = new THREE.Vector2(), _plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), _hit = new THREE.Vector3();
  function unprojectSky(nx, ny) {
    _ndc2.set(clamp(nx, 0, 1) * 2 - 1, -(clamp(ny, 0, 1) * 2 - 1));
    _ray2.setFromCamera(_ndc2, camera);
    if (_ray2.ray.intersectPlane(_plane, _hit)) {
      // 限制在树周围的夜空范围
      return new THREE.Vector3(clamp(_hit.x, -8.5, 8.5), clamp(_hit.y, -0.8, 7.4), -0.8);
    }
    return new THREE.Vector3(0, 4.2, -1.0);
  }
  function playSleigh(time = lastTime) { startSleigh(time); return 8.0; }

  // 初始化一次相机与尺寸，避免首帧未设置时的极端比例。
  resize(1280, 720, 1);

  return {
    setQuality, resize, setPhotos, pickCard, applyConfig, render, snapshot,
    spawnFireworks, unprojectSky, playSleigh, triggerWish,
    orbitBy, zoomBy, resetOrbit, clearFireworks,
    get config() { return { ...cfgApplied }; },
    get quality() { return quality.name; },
    get time() { return lastTime; },
    get beautify() {
      return {
        pearls: Math.min(MAX_PEARLS, BEAUTIFY.pearls[quality.name] || 0),
        fringe: fringeGeo.drawRange.count,
        halo: !!BEAUTIFY.halo && halo.visible,
        fringeRatio: BEAUTIFY.fringeRatio,
        haloEnabled: !!BEAUTIFY.halo,
      };
    },
  };
}
