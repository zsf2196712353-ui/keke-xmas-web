// 从离线场景截一张无 UI 的树图，再裁成 App icon 原图（由 build-ios-icon 脚本缩放为 1024）。
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = path.join(root, 'app/assets/scene/offline.html');
const out = path.join(root, 'brand/icon-source.png');
const exe = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!fs.existsSync(html)) throw new Error('missing offline.html; run npm run build');
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(html).href);
await page.waitForFunction(() => document.querySelector('#gate .gate-inner')?.classList.contains('ready'), { timeout: 30000 });
await page.locator('#enterBtn').click();
await page.waitForFunction(() => document.querySelector('#app')?.dataset.mode === 'intro', { timeout: 10000 });
await page.waitForTimeout(350);
await page.locator('#skipBtn').click();
await page.waitForFunction(() => document.querySelector('#app')?.dataset.mode === 'stage', { timeout: 10000 });
await page.waitForTimeout(3500);
await page.evaluate(() => {
  const ui = document.querySelector('#ui'); if (ui) ui.style.display = 'none';
  document.querySelectorAll('#ui ~ *').forEach((el) => { if (el.id !== 'scene' && el.tagName !== 'SCRIPT') el.style.display = 'none'; });
});
await page.screenshot({ path: out, clip: { x: 180, y: 0, width: 810, height: 810 } });
await browser.close();
console.log('icon source written', out, fs.statSync(out).size);
