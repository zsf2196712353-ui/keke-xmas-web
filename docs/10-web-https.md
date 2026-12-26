# 独立小站上线、HTTPS 与维护说明

## 1. 当前交付

| 项 | 值 |
|---|---|
| 公开地址 | <https://zsf2196712353-ui.github.io/keke-xmas-web/> |
| GitHub 仓库 | <https://github.com/zsf2196712353-ui/keke-xmas-web>（public） |
| 仓库名 / 网址路径 | `keke-xmas-web` |
| Pages 方式 | GitHub Actions → `actions/deploy-pages@v4`（Pages Source 选 **GitHub Actions**） |
| 证书 | GitHub Pages 自动签发/续期的 Let's Encrypt 证书，`https://` 强制跳转 |
| 旧站 | 另一个独立仓库的 GitHub Pages 站点，不在本仓库，不触发本仓库部署 |

## 2. 为什么是「HTTPS」

GitHub Pages 对 `*.github.io` 自动提供 HTTPS；本次上线后等待证书签发与 Pages 部署完成，再用 `tools/web-live-test.mjs` 实际访问公网 HTTPS 地址验收（不是仅访问本地）。

本地预览地址是 `http://127.0.0.1:<port>/`；它只用于开发验收。正式发给可可老师的是上面的 `https://` 地址。

## 3. 自动部署流程

`.github/workflows/deploy-pages.yml` 在以下时机触发：

- `push` 到 `main`
- 在 Actions 页面手动 `workflow_dispatch`

步骤：

1. `actions/checkout@v4`
2. `actions/setup-node@v4`（Node 24，npm 缓存）
3. `npm ci`
4. `npm run build`（esbuild 打包场景 → `app/assets/scene/offline.html`）
5. `npm run build:web`（拆分离线文件 → `web/`）
6. `actions/configure-pages@v5`
7. `actions/upload-pages-artifact@v3`（`path: ./web`）
8. `actions/deploy-pages@v4`

权限：

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
```

> GitHub Pages 的 `build_type` 必须在仓库/账号侧设为 `workflow`。若 Pages 还停留在旧的 branch 部署方式，Actions 会发布成功但线上仍是旧内容；本仓库上线时已通过 API 切换并等待部署完成。

## 4. 站点文件与 HTTPS 资源

`web/` 是可直接托管的纯静态目录：

```text
web/
├─ index.html               # 轻量外壳：舞台、竖持旋转、常驻 BGM 按钮、iframe 加载
├─ app.html                 # 真实交互应用（场景 / UI / 贺卡 / 本机存储）
├─ main.jsbundle            # 页面应用脚本（由 offline.html 抽取，esbuild IIFE）
├─ audio/bgm.mp3            # Ikson - Christmas，外链单文件
├─ manifest.webmanifest     # PWA 清单（应用名：可可老师的圣诞树）
├─ apple-touch-icon.png     # 180×180
├─ icon-512.png             # 512×512
└─ （构建摘要含文件名 / 哈希 / 字节数，打印在 `npm run build:web` 输出中）
```

- **无外部 CDN**：字体、场景 JS 内联在 `app.html`；音频、图标、清单全部同源相对路径。线上验收会列出所有请求并断言 external 为空。
- **无摄像头模型**：Web-only 构建不内嵌约 22MB 的 MediaPipe HandLandmarker / WASM。
- **BGM**：`app.html` 中预置为 `./audio/bgm.mp3`，`web/audio/bgm.mp3` 与 `app/assets/scene/audio/bgm.mp3` 逐字节一致；哈希 `9e9a5829…c86cca`。
- **缓存**：GitHub Pages 自带 CDN 缓存；每次发布 `tools/web-live-test.mjs` 会带 `?live=<时间戳>` 校验线上文件 SHA-256 与本地 `web/` 一致；若 CDN 尚未刷新完成，重跑测试即可。
- **响应头**：纯静态托管不提供自定义响应头；页面不依赖 Service Worker 缓存，移动端浏览器可能自行缓存主屏图标或资源。

## 5. 本地构建与验收命令

```powershell
cd C:\Users\86187\Desktop\圣诞树-可可老师
npm ci
npm run build
npm run build:web
npm test

$env:CHROME_PATH = "C:\Users\86187\AppData\Local\Google\Chrome\Application\chrome.exe"
npm run test:web
npm run test:web:live
```

`npm run test:web` 在本地 `127.0.0.1` 起临时静态服务，跑四个视口：iPhone SE 横屏、iPhone 12 横屏、iPhone 15 Pro Max 横屏、iPhone 12 竖持（内部旋转 90°）。每视口完整点击 8 项 Dock，并在树舞台读取倒计时 `title` 前后快照（间隔约 2.1 秒），断言剩余时间真实递减 1–4 秒、长/短文本与 `title` 一致。844×390 主视口还会执行一次**运行中横竖切换**（844×390 → 390×844 → 844×390）：断言外层旋转 90°、iframe 逻辑视口始终 844×390、`iframe` 不重载（`window` 标记与 `src` 不变、无额外 `play()`、无新网络请求）、BGM 持续播放，相册面板与选中卡、星光、愿望、下雪状态保留，竖持后烟花与倒计时仍可用。截图见 `shots/web-rotate-*.png`。

`npm run test:web:live` 访问上面的公网 HTTPS 地址：先校验 7 个线上文件与本地 `web/` 哈希完全一致，再在 iPhone 12 横屏 844×390 与竖持 390×844 跑完整交互 + BGM 播放 + 倒计时递减断言，并在线上主视口执行同一组运行中横竖切换断言（截图 `docs/evidence/web-live-rotate-*.png`）；报告写入 `docs/evidence/web-live-verify.json`。汇总报告见 [03-acceptance-report.md](03-acceptance-report.md)。

## 6. 发布更新

```powershell
cd C:\Users\86187\Desktop\圣诞树-可可老师
# 改源码 / 文案 / 图标后
npm run build
npm run build:web
npm test
npm run test:web
git add -A
git commit -m "feat: your change"
git push origin main

# 等 GitHub Actions 的 Deploy web to GitHub Pages 变绿
npm run test:web:live
```

不要改动或强推旧仓库；本仓库的远程地址应指向 `keke-xmas-web`。

## 7. 如何修改内容

| 想改什么 | 改哪里 | 之后 |
|---|---|---|
| 祝福语 / 标题 / 相册默认卡 / 快捷愿望 | `app/assets/scene/src/constants.js` | `npm run build && npm run build:web`，跑单测与浏览器验收 |
| 粒子 / 灯串 / 外缘针叶 / 背光强度 | `app/assets/scene/src/constants.js` 的 `BEAUTIFY` 与 `app/assets/scene/src/scene.js` 的 shader / 材质参数 | 重新构建、目检 `docs/evidence/` 或 `shots/` 截图 |
| 配色 / 音量默认值 | `constants.js` 的 `DEFAULT_CONFIG` | 单测会核对配置项范围 |
| BGM | 替换 `app/assets/scene/audio/bgm.mp3` 后同步更新 `README`、`tests/logic.test.mjs` 的哈希断言 | 重新构建；注意音乐许可 |
| 图标 | `node tools/make-icon.mjs` → `python tools/make-web-icons.py` | 重新 `npm run build:web` 或直接提交新 PNG |
| 站点标题 / 描述 / manifest | `app/assets/scene/index.template.html`、`tools/build-web.mjs` 中的 manifest | 重新构建 |

## 8. 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 线上打开仍显示旧人物名 | 先确认访问的是 `/keke-xmas-web/` 而非旧站点路径；再看 Actions 最新运行是否成功、Pages Source 是否为 GitHub Actions；然后重跑 `npm run test:web:live`（报告会核对哈希） |
| 点开后没有声音 | iOS/Android 要求用户手势；点门页或左下方「点击播放 BGM」按钮。若仍无声，检查媒体音量/静音开关/浏览器站点声音权限 |
| 竖着拿手机画面横过来 | 这是设计行为：外层转 90° 保持横版全功能；把手机横过来则恢复普通横屏 |
| 线上 404 | 检查 `web/` 是否被提交/被 Actions 正确上传，Pages 部署环境 `github-pages` 是否成功；根路径不要漏末尾 `/` |
| 贺卡按钮无反应 | Web Share 在部分内置浏览器不可用时会退回 PNG 下载；若微信内置浏览器拦截下载，请点右上角用系统浏览器打开 |
| 图标还是旧的 | 浏览器/PWA 会缓存主屏图标；重新添加到主屏或清站点缓存 |
| `test:web:live` 报线上哈希不一致 | Pages 缓存未刷新或 Actions 尚未部署完；等待 1–2 分钟再跑，或检查 `web/` 各文件哈希与 Actions 日志 |
| 旧站有没有被影响 | 旧站是另一个独立仓库的 Pages 项目；本次不改旧仓库，并在最终报告用旧哈希复核旧站入口 |

## 9. 一键回退

GitHub Pages 部署是原子发布：在 Actions 中找到上一次成功的 `Deploy web to GitHub Pages`，点击 **Re-run all jobs**，或用 `git revert <commit>` 后推送重跑工作流。不要把旧仓库合并进本仓库。
