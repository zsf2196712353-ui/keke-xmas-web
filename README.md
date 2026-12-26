# 可可老师的圣诞树 · 独立小站

送给计算机老师 **可可老师（徐可）** 的薄荷色粒子圣诞树。Web-only 独立站点，保留了旧网站的全套交互，并新增了一层更浓的圣诞装饰。

- **线上地址**：<https://zsf2196712353-ui.github.io/keke-xmas-web/>
- **线上仓库**：<https://github.com/zsf2196712353-ui/keke-xmas-web>
- **本地项目**：`C:\Users\86187\Desktop\圣诞树-可可老师`
- **旧版小站**：在另一个独立仓库与原地址继续运行（旧仓库、旧页面、旧 APK/IPA 均未改动）

> 手机竖着拿也能看：外层舞台会自动顺时针旋转 90°，内部永远按横屏逻辑布局。首次点开需要点一次「点击播放 BGM」，这是 iOS / Android 浏览器的自动播放限制。

## 这版有什么

| 模块 | 内容 |
|---|---|
| 入场 | 「可可老师的圣诞树 / TO：亲爱的可可老师 · 徐可」、星种 → 爆闪 → 星系吸积盘 → 光环漏斗 → 仰拍长树 → 水晶体特写 → 全景亮起 |
| 祝福 | `Merry Christmas` + `TO：亲爱的可可老师 · 徐可` + `圣诞快乐呀！` + 四行正文 + `祝眉目舒展，顺问冬安。`；天然带「可可老师」和「徐可」 |
| 8 项 Dock | 星光（树 / 星尘漂浮切换）、烟花、雪橇、下雪（薄荷色暴风雪）、许愿、相册、贺卡、设置 |
| 设置 | 流畅 / 均衡 / 高清三档 + 自动流畅；树体粒子 1000–10000；礼盒 0–600；彩球 0–600；五色配色；BGM 音量 |
| 额外 | 桌面端独立「播放 BGM」按钮（手机竖持转屏后也够得着）、雪橇/愿望倒计时、8 张占位相册卡、可保存/分享的贺卡、6 条最近愿望本机保存 |
| 美化层（新增） | ① 8 层枝片外圈下垂针叶（每层下缘外扩并下垂到树底）② 5.2 圈螺旋珍珠灯串（上升光波逐颗闪烁）③ 树后薄荷色背光光晕 ④ 树底暖色地面溢光 ⑤ 粒子上行流光波 |
| 与原版一致 | `BGM = Ikson - Christmas`，与参考仓库音频逐字节相同；粒子/礼盒/彩球/配色/音量配置项保持同组同默认值 |

### 视觉与交互参考来源

- 素材 ① B 站视频：祝福语层级与「代码手搓粒子树」的代码字幕感。
- 素材 ② 抖音开场：星种爆闪 → 银河 → 树 → 水晶球/树顶特写 → 全景的节奏。
- 素材 ③ 参考仓库：粒子/礼盒/彩球/配色/音量等可调项与 _星尘漂浮_ 模式。
- 素材 ④ 抖音：雪橇、烟花、下雪与 3D 粒子观感。
- 素材 ⑤ 源仓库：<https://github.com/kevinlvmercuria-bot/Christmas-tree/>（星夜圣诞树工作台，MIT，2026-12-25 提交 `79a3c0c`，39 个文件已全部下载通读）——祝福分层与「顺问冬安」收束、心形树顶/水晶球/礼盒/丝带、照片挂树、许愿、贺卡，以及「首屏静音、点击才播放 BGM」的交互约定；逐文件对照与取舍见 [docs/04-source-repo-reading.md](docs/04-source-repo-reading.md)。

本项目的祝福分层、开场节奏、BGM、互动清单逐项对应参考要素；**并非对某一条视频做逐帧复刻**，也不是把旧站逐像素照搬。

## 快速开始

要求：Node.js ≥ 22（CI 使用 Node 24）、npm；本机浏览器验收需要 Chrome 或 Edge；重新生成 PNG 图标需要 Python + Pillow。

```bash
cd C:\Users\86187\Desktop\圣诞树-可可老师
npm install

# 1) 打包场景（离线单文件 offline.html + 预览 index.html）
npm run build

# 2) 生成独立站点静态目录 web/
npm run build:web

# 3) 本地预览（默认 http://127.0.0.1:4173/ ，实际端口以工具输出为准）
npm run serve
```

### 测试与验收

```bash
# 单元测试：文案、配置、BGM 哈希、美化层、offline 自包含、旧品牌隔离、手势算法
npm run build
npm test

# 本地浏览器全量验收：3 个横屏 + 1 个竖持（内部转 90°），每个视口逐项点击 8 个 Dock 并断言倒计时真实读秒递减
CHROME_PATH="C:/Users/86187/AppData/Local/Google/Chrome/Application/chrome.exe" npm run test:web

# 线上验收：需先部署到 GitHub Pages；逐字节核对线上/本地，再跑横竖两视口
CHROME_PATH="C:/Users/86187/AppData/Local/Google/Chrome/Application/chrome.exe" npm run test:web:live
```

`npm run test:web` 输出：

- 浏览器截图：`shots/web-*.png`（含运行中旋转往返的 `web-rotate-*.png`）
- 结构化报告：`docs/evidence/web-verify.json`
- 在 844×390 主视口额外执行一次运行中横竖切换（844×390 → 390×844 → 844×390）：断言外层舞台旋转 90°、iframe 逻辑视口始终 844×390、`iframe` 不重载（window 标记与 `src` 不变、无额外 `play()`、无新网络请求），BGM 持续播放，相册面板/选中卡、星光、愿望、下雪状态原样保留，竖持后烟花与倒计时仍可用。

`npm run test:web:live` 输出 `docs/evidence/web-live-verify.json` 及线上小站截图；先验证线上 `index / app / main.jsbundle / manifest / icons / bgm` 的 SHA-256 与本地 `web/` 一致，再在横竖两个视口跑完 8 个 Dock 与倒计时真实递减断言，并在线上主视口执行同一组「运行中横竖切换、iframe 不重载」断言。

完整结论、环境、逐项结果、证据索引见 **[docs/03-acceptance-report.md](docs/03-acceptance-report.md)**。

### 换图标

图标由**新站**实时截图生成，不沿用旧站图片：

```bash
# 从 app/assets/scene/offline.html 截一张无 UI 的树图 → brand/icon-source.png
CHROME_PATH="C:/Users/86187/AppData/Local/Google/Chrome/Application/chrome.exe" node tools/make-icon.mjs

# 缩成 180×180 / 512×512 写入 web/
python tools/make-web-icons.py
```

## 项目结构

```text
圣诞树-可可老师/
├─ app/assets/scene/            # 场景源码与静态资源（Web-only）
│  ├─ src/                      # main / scene / card / storage / constants / hand
│  ├─ fonts/                    # 站酷快乐体、Great Vibes（woff2）
│  ├─ audio/bgm.mp3             # Ikson - Christmas（与参考仓库同 SHA-256）
│  ├─ styles.css
│  ├─ index.template.html
│  └─ js/ offline.html ...      # npm run build 产物（git 忽略）
├─ web/                         # 可直接托管的静态站点（index + iframe app + audio + icons）
├─ tools/
│  ├─ build-scene.mjs           # esbuild 打包 + 内联字体/音频，不内嵌手势模型（Web-only）
│  ├─ build-web.mjs             # 拆分 offline.html 为轻量壳 + app.html + 外链 BGM
│  ├─ serve.mjs                 # 本地静态服务器
│  ├─ web-test.mjs / web-live-test.mjs
│  ├─ make-icon.mjs / make-web-icons.py
├─ tests/                       # node:test 单测
├─ docs/                        # 验收报告、验收清单、HTTPS 部署说明、源仓库阅读记录、证据 JSON/截图
├─ brand/icon-source.png        # 新站生成的主屏图标源图
├─ .github/workflows/deploy-pages.yml
└─ package.json
```

## 部署（GitHub Pages）

推送到 `main` 分支后，`.github/workflows/deploy-pages.yml` 会自动：

1. `npm ci`
2. `npm run build`
3. `npm run build:web`
4. 使用 GitHub Pages 官方 Actions 上传 `./web` 并部署到 `https://zsf2196712353-ui.github.io/keke-xmas-web/`

详细说明、HTTPS 行为与修改指南见 [docs/10-web-https.md](docs/10-web-https.md)；逐项验收表见 [docs/02-acceptance-checklist.md](docs/02-acceptance-checklist.md)；最终验收报告见 [docs/03-acceptance-report.md](docs/03-acceptance-report.md)；源仓库阅读记录见 [docs/04-source-repo-reading.md](docs/04-source-repo-reading.md)。

## Web-only 说明

- 不包含 Android / iOS 原生壳，也没有 APK / IPA；这些属于旧项目，原样保留在新目录之外。
- Web 版不加载摄像头手势模型（旧 Web 版同样隐藏手势入口，原生 App 才有）；`hand.js` 与手势算法单测仍保留。
- 本地设置、愿望、相册照片、贺卡都只在浏览器本机存储/生成；没有后端，也不会上传照片。清理浏览器站点数据会清空本机愿望和自定义相册。
- 贺卡 / 分享使用浏览器能力（Web Share 或下载 PNG）；不同手机浏览器对文件下载的位置由系统决定。
- BGM 加载需要网络；离线包 `app/assets/scene/offline.html` 可用于单文件离线演示，线上公开站点走 `web/audio/bgm.mp3`。
- 线上页的场景 JS 约 0.76 MB（gzip 后约 0.21 MB），BGM 约 6.9 MB；手机首次加载依赖当前网络。本项目实测从当前网络首次打开 GitHub Pages 时，门页约 18 秒就绪、BGM 整首完成下载约需数分钟，第二次命中 CDN 缓存后明显更快；动画帧率随设备性能自动在流程 / 均衡 / 高清间降档。
- 本仓库为 Web-only；线上验收看 [docs/evidence/web-live-verify.json](docs/evidence/web-live-verify.json)，旧站回归看 [docs/evidence/old-site-regression.json](docs/evidence/old-site-regression.json)。

## 许可与来源

- 场景代码：本项目前述来源与旧项目原创代码，MIT。
- 字体：站酷快乐体（SIL OFL 1.1），Great Vibes（SIL OFL 1.1）。
- 音乐：Ikson - Christmas，来源为参考仓库随附文件；公开传播/商用前请自行核对 Ikson 的许可条款。
- Three.js：MIT。
- 旧版小站的线上地址、仓库和交付文件均未改动；本仓库是独立的第二次交付。
