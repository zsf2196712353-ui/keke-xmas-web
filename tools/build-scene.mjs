// 构建两个入口：
//   app/assets/scene/index.html   —— 外链/相对音频的预览入口（需要同目录 audio/bgm.mp3）
//   app/assets/scene/offline.html —— 单文件离线入口（字体、JS、BGM 全部内联；Web-only 不打包手势模型）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// 以脚本自身位置定位仓库根目录：无论从仓库根还是 app/ 里调用都一致。
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scene = path.join(root, 'app/assets/scene');

// 使用 esbuild 的 JS API 而不是 `node node_modules/esbuild/bin/esbuild`：
// 0.28.x 在部分平台/安装方式下该路径是原生二进制，不能再用 node 执行（GitHub Linux runner 会报 SyntaxError）。
fs.mkdirSync(path.join(scene, 'js'), { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: [path.join(scene, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  charset: 'utf8',
  legalComments: 'none',
  outfile: path.join(scene, 'js/app.js'),
  logLevel: 'info',
});

const js = fs.readFileSync(path.join(scene, 'js/app.js'), 'utf8');
const cssRaw = fs.readFileSync(path.join(scene, 'styles.css'), 'utf8');
const template = fs.readFileSync(path.join(scene, 'index.template.html'), 'utf8');

const dataUri = (file, mime) =>
  `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;

const fonts = new Map();
for (const f of fs.readdirSync(path.join(scene, 'fonts'))) {
  fonts.set(f, dataUri(path.join(scene, 'fonts', f), 'font/woff2'));
}
const cssInlined = cssRaw.replace(/url\((['"]?)\.\/fonts\/([^'")]+)\1\)/g, (m, q, name) => {
  if (!fonts.has(name)) throw new Error(`CSS 引用了不存在的字体：${name}`);
  return `url("${fonts.get(name)}")`;
});

const escapedJs = js.replace(/<\/script/gi, '<\\/script');
const audioData = dataUri(path.join(scene, 'audio/bgm.mp3'), 'audio/mpeg');
// Web-only 站点不打包摄像头模型（网页版不显示手势入口）。

function render({ audio, hand }) {
  if (!template.includes('<!--INLINE_STYLE-->') || !template.includes('<!--INLINE_SCRIPT-->')) {
    throw new Error('模板缺少 INLINE_STYLE / INLINE_SCRIPT 占位符');
  }
  const assets = audio ? { bgm: audioData } : {};
  // JSON.stringify 的 base64 只包含 [A-Za-z0-9+/=]，不存在 </script> 注入问题。
  const prelude = `<script>window.__XMAS_ASSETS__=${JSON.stringify(assets)};${hand ? `window.__XMAS_HAND__=${JSON.stringify(handInline)};` : ''}</script>`;
  return template
    .replace('<!--INLINE_STYLE-->', () => `<style>\n${cssInlined}\n</style>`)
    .replace('<!--INLINE_SCRIPT-->', () => [
      prelude,
      `<script>\n${escapedJs}\n</script>`,
    ].join('\n'));
}

const indexPath = path.join(scene, 'index.html');
const offlinePath = path.join(scene, 'offline.html');
fs.writeFileSync(indexPath, render({ audio: false }));
fs.writeFileSync(offlinePath, render({ audio: true, hand: false }));

const info = {
  builtAt: new Date().toISOString(),
  jsBytes: js.length,
  cssBytes: cssRaw.length,
  indexBytes: fs.statSync(indexPath).size,
  offlineBytes: fs.statSync(offlinePath).size,
  jsSha256: crypto.createHash('sha256').update(js).digest('hex'),
  offlineSha256: crypto.createHash('sha256').update(fs.readFileSync(offlinePath)).digest('hex'),
};
fs.writeFileSync(path.join(scene, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
console.log(JSON.stringify(info, null, 2));
