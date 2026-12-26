# 可可老师的圣诞树 · 验收报告

- 报告结论：**通过（PASS）**
- 验收时间：2026-12-26 18:01–18:56（北京时间，GMT+8）
- 验收对象：本地 `C:\Users\86187\Desktop\圣诞树-可可老师`；线上 <https://zsf2196712353-ui.github.io/keke-xmas-web/>
- 公开仓库：<https://github.com/zsf2196712353-ui/keke-xmas-web>（public，`main` 分支）
- 证据目录：`docs/evidence/`、`shots/`

> 本报告是对最终交付物的**独立复验**：重新构建、重跑单元测试、重跑本地 4 视口与线上 2 视口浏览器验收（含运行中横竖切换）、重新抓取旧站 7 个文件核对哈希。所有结论都对应磁盘上的证据文件，不引用未记录的中间状态。

## 1. 验收环境

| 项 | 值 |
|---|---|
| 系统 | Windows（Git Bash），工作目录 `C:\Users\86187\Desktop\圣诞树-可可老师` |
| Node / npm | v22.23.4 / 10.9.9 |
| 浏览器 | Microsoft Edge（Chromium，`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`），由 `playwright-core` 驱动无头运行；本机未安装 Chrome，测试脚本按 `CHROME_PATH` → Chrome → Edge 自动回退 |
| 视口 | 本地 4 个：667×375、844×390、932×430（横持）与 390×844（竖持，外层旋转 90°）；线上 2 个：844×390 横持与 390×844 竖持。本地与线上主视口另做运行中横竖切换 844×390 → 390×844 → 844×390 |
| 构建命令 | `npm run build` → `npm run build:web`（产物与提交内容一致，构建后 `git status` 为空） |
| 浏览器模式说明 | 无头 Chromium 模拟 iPhone 12 视口与触控；**不是**实体 iPhone / iOS Safari 实测（见第 11 节） |

## 2. 结果总表

| # | 验收项 | 命令 / 依据 | 结果 | 证据 |
|---|---|---|---|---|
| 1 | 场景打包 | `npm run build` | **PASS**：`offline.html` 10,142,286 B，SHA-256 `d0c7d299709ca2d6b8ea32dbabacbac7a8341935cb7604530f4069c1bacfbed8`；`app.js` 755,011 B | 构建输出；`app/assets/scene/build-info.json`（本地生成，git 忽略） |
| 2 | 静态站点构建 | `npm run build:web` | **PASS**：`web/` 7 个文件与提交逐字节一致 | 构建输出；`docs/evidence/web-verify.json` 的 `static` |
| 3 | 单元测试 | `npm test` | **14 / 14 PASS**（0 fail）：文案双名、默认配置、三档画质、BGM 哈希、相册/愿望、美化层、offline 自包含、旧人物/旧品牌隔离、手势 6 项 | `tests/logic.test.mjs`、`tests/hand.test.mjs` |
| 4 | 本地多视口验收 | `npm run test:web` | **4 / 4 PASS**（667×375、844×390、932×430、390×844）+ 主视口运行中横竖切换 PASS | `docs/evidence/web-verify.json`（2026-12-26T10:47:24Z → 10:49:15Z）；截图 `shots/web-*.png`、`docs/evidence/web-rotate-*.png` |
| 5 | 线上验收 | `npm run test:web:live` | **2 / 2 PASS**（844×390 横持、390×844 竖持旋转 90°）+ 主视口运行中横竖切换 PASS | `docs/evidence/web-live-verify.json`（2026-12-26T10:50:54Z → 10:55:53Z）；截图 `docs/evidence/web-live-*.png` |
| 6 | 线上静态哈希 | 线上 7 个文件 vs 本地 `web/` | **7 / 7 一致**（见第 3 节） | `docs/evidence/web-live-verify.json` 的 `static` |
| 7 | 旧站未改动 | 旧仓库 HEAD/工作树 + 旧站 7 文件哈希 | **未改动**：旧仓库 `d192f1b`、工作树干净；旧站 7/7 与 2026-12-15 基线 `SAME` | `docs/evidence/old-site-regression.json`（2026-12-26 18:03 复验） |
| 8 | 源仓库阅读 | `kevinlvmercuria-bot/Christmas-tree` 提交 `79a3c0c`，39 文件 | **已下载并通读** | `docs/04-source-repo-reading.md` |
| 9 | 人物内容替换 | 文案、页面、相册卡、愿望、manifest、图标、源码 | **PASS**：页面标题「可可老师的圣诞树」、副标题「FOR 可可老师 · 徐可」、祝福「TO：亲爱的可可老师 · 徐可」；当前工作树与全部历史提交的文本快照扫描旧人物名/旧 slug 均 0 命中（BGM 为第三方 MP3 二进制，不做文本匹配） | `tests/logic.test.mjs`；本报告第 5 节 |

## 3. 线上静态文件与本地逐字节一致

`docs/evidence/web-live-verify.json` → `static`（2026-12-26T10:50:54Z 验收）：

| 文件 | 字节 | SHA-256 | 本地 = 线上 |
|---|---|---|---|
| `index.html` | 5,891 | `762adefa2aec30611a7e65b751dfea413323b4f9f8ebf1e9d33287e7d4d14847` | 一致 |
| `app.html` | 222,797 | `3fcdc53df40d24afad1766a8a1ba1d73b283be7e0696d879ba5f0bb86678e5e0` | 一致 |
| `main.jsbundle` | 759,753 | `1857007e9a7750df54c2eff1d206666e695cd647e41f1606bc3b4d90ee244be7` | 一致 |
| `audio/bgm.mp3` | 6,874,511 | `9e9a58297578a448d181f0a9e052bf8f456b09a70392bc16b546730cb4c86cca` | 一致 |
| `manifest.webmanifest` | 458 | `efa75b3bc09cdf44e0adaca117d726757fef39c26aff0163df0af92205cc17f8` | 一致 |
| `apple-touch-icon.png` | 53,296 | `3b56ed8a53e88e8f990727d787d1337e4ea02141fdc5de1c954146271b37e2e4` | 一致 |
| `icon-512.png` | 355,943 | `db22ecb1199ac8e2790584d7c886136946baa1e81023e8a98f24c81fab804f45` | 一致 |

## 4. 逐视口功能验收（8 项 Dock + 倒计时 + BGM + 运行中旋转）

### 4.1 本地 4 视口（`docs/evidence/web-verify.json`，2026-12-26T10:47:24Z → 10:49:15Z）

每个视口均完整执行：开场页 → 点击进入 → 开场动画 → 跳过 → 树舞台；随后逐项点击 8 个 Dock，并在树舞台对倒计时读数做前后快照（间隔约 2 秒）。四个视口结果一致：

| 项目 | 667×375 横 | 844×390 横 | 932×430 横 | 390×844 竖（旋转 90°） |
|---|---|---|---|---|
| 舞台布局 | landscape 0°，逻辑 667×375 | landscape 0°，逻辑 844×390 | landscape 0°，逻辑 932×430 | **rotated 90°，逻辑 844×390** |
| 溢出检查 | gate 0 / stage 0 | gate 0 / stage 0 | gate 0 / stage 0 | gate 0 / stage 0 |
| 星光 | `aria-pressed` true → false（漂浮 / 聚拢切换） | 同左 | 同左 | 同左 |
| 烟花 | toast「✦ 点亮一片薄荷色烟花」 | 同左 | 同左 | 同左 |
| 雪橇 | 倒计时「雪橇 7.6s」 | 「雪橇 7.4s」 | 「雪橇 7.5s」 | 「雪橇 7.5s」 |
| 下雪 | 按下状态 true，toast「❄ 雪下大了，今夜是薄荷色暴风雪」 | 同左 | 同左 | 同左 |
| 许愿 | 快捷愿望「平安喜乐，得偿所愿」提交并挂树 | 同左 | 同左 | 同左 |
| 相册 | 8 张卡；选中「薄荷星河 12 · 24」；删除按钮启用 | 同左 | 同左 | 同左 |
| 贺卡 | 生成预览成功（`cardPreview = 1`），保存按钮可用 | 同左 | 同左 | 同左 |
| 设置 | 面板「圣诞工坊」：粒子、礼盒、5 色、音量、三档画质、上传 BGM 均可用；手势按钮隐藏 | 同左 | 同左 | 同左 |
| BGM | 点击后播放（`paused=false, muted=false, loop=true`），音频请求 1 次 | 额外断言：首次点击播放、再次点击暂停（`paused=true`） | 点击后播放 | 点击后播放 |
| 倒计时递减 | 363 天 05:12:22 → 05:12:20（2s） | 05:11:58 → 05:11:56（2s） | 05:11:24 → 05:11:22（2s） | 05:10:59 → 05:10:56（3s） |
| 状态文案 | 标题「可可老师的圣诞树」；祝福含「可可老师」「徐可」；Dock 8 个按钮齐全 | 同左 | 同左 | 同左 |
| 请求 | 总 7，bad 0，failed 0，**external 0** | 同左 | 同左 | 同左 |
| 控制台 | consoleErrors 0 | 0 | 0 | 0 |

#### 4.1.1 本地运行中横竖切换（844×390 主视口，同一页面内完成）

在同一页面里先打开星光漂浮、打开相册并选中第 2 张（面板保持打开），再把视口从 844×390 改为 390×844，随后转回 844×390：

| 断言 | 结果 |
|---|---|
| 外层布局 | 竖持：`rotated`、旋转 90°、`iframe` 逻辑视口 844×390、舞台/iframe 铺满物理视口；转回：`landscape`、0°、逻辑 844×390 |
| iframe 不重载 | `iframe` 的 `src` 属性未改写；旋转前写入 `iframe.contentWindow.__rotateMark`，竖持与转回后仍为同一值；`iframe` 数量恒为 1 |
| BGM 不断 | 额外 `play()` 调用 0 次（`plays` 保持 2）；旋转前 `t=18.93s` 播放中 → 竖持 `t=20.03s` 播放中 → 转回 `t=27.16s` 播放中；`currentTime` 未倒退 |
| 网络 | 旋转往返期间新增请求 0 条 |
| 状态保留 | 星光 `star=1 / mode=star`、愿望浮字「平安喜乐，得偿所愿」、相册面板 `gallery` 仍打开、选中卡「薄荷星河 12 · 24」（`focusCard=1`）、卡片数 8、`weather=false` 均与旋转前一致 |
| 竖持后仍可交互 | 关闭相册面板成功；下雪往返切换成功；烟花 toast「✦ 点亮一片薄荷色烟花」；倒计时 363 天 05:11:39 → 05:11:37 读秒真实递减 2 秒（`rotateInPlace.portraitCountdown`） |
| 截图 | `docs/evidence/web-rotate-portrait-panel.png`（竖持 + 面板与选中卡保留）、`web-rotate-portrait.png`、`web-rotate-landscape.png` |

### 4.2 线上 2 视口（`docs/evidence/web-live-verify.json`，2026-12-26T10:50:54Z → 10:55:53Z）

| 项目 | iPhone 12 横持 844×390 | iPhone 12 竖持 390×844 |
|---|---|---|
| 门页就绪 | 4,577 ms | 10,415 ms |
| 外层布局 | landscape，旋转 0°，iframe 逻辑视口 844×390 | **rotated，旋转 90°**，iframe 逻辑视口 844×390 |
| 开场与跳过 | 通过；`playCalls = 2`（门页 + 注入校验） | 通过；`playCalls = 2` |
| BGM | 点击后 `paused=false, muted=false, loop=true`，src 为 `.../audio/bgm.mp3`；再次点击暂停断言通过 | 同左 |
| 8 项 Dock | 全部通过：星光（`star=true`）、烟花 toast、雪橇 7.7s、下雪 `aria-pressed=true`、许愿挂树、相册 8 张并选中「薄荷星河 12 · 24」、贺卡预览 1 次且可保存、设置面板「圣诞工坊」含粒子/礼盒/5 色/音量/上传 BGM | 全部通过（雪橇 7.7s，其余同左） |
| 树舞台 | 8 个 Dock 按钮；canvas 970×448；祝福含双名 | 8 个 Dock 按钮；canvas 844×390；祝福含双名 |
| 倒计时递减 | 363 天 05:04:46 → 05:04:44（2s），`title` 与长短文本一致 | 363 天 05:04:17 → 05:04:15（2s） |
| 请求（共 7 条） | `index.html?live=…`、`app.html?embed=1&sa_*`、`main.jsbundle`、`apple-touch-icon.png`（×2）、`audio/bgm.mp3`、`blob:https://zsf2196712353-ui.github.io/…`（同源 Blob 脚本） | 同左（另一 Blob 地址） |
| bad / failed / **external** | 0 / 0 / **0** | 0 / 0 / **0** |
| pageErrors / consoleErrors | 0 / 0 | 0 / 0 |

#### 4.2.1 线上运行中横竖切换（主视口，真实公网 HTTPS）

| 断言 | 结果 |
|---|---|
| 布局 | 844×390 → 390×844 后 `data-layout=rotated`、舞台 90°、`iframe` 逻辑视口 844×390；转回后 `landscape` 0°、逻辑 844×390 |
| iframe 不重载 | `src` 未改写；`iframe.contentWindow.__rotateMark` 保留；`plays` 保持 2；`iframe` 数量 1 |
| BGM 不断 | 旋转前 `t=9.09s` 播放中 → 竖持 `t=10.06s` 播放中 → 转回 `t=15.66s` 播放中，`paused=false` |
| 网络 | 旋转往返期间新增请求 0 条，external 仍为 0 |
| 状态保留 | 星光 `star=1`、愿望「平安喜乐，得偿所愿」、相册面板仍打开且选中「薄荷星河 12 · 24」 |
| 竖持后仍可交互 | 关闭面板成功；烟花 toast 含「烟花」；竖持倒计时 363 天 05:04:36 → 05:04:34（2s） |
| 截图 | `docs/evidence/web-live-rotate-portrait.png`（竖持 + 面板与选中卡）、`web-live-rotate-portrait-stage.png`、`web-live-rotate-landscape.png` |

### 4.3 竖持旋转与状态保持（实现与验收口径）

- 外层壳 `web/index.html` 只在首次布局时设置一次 `frame.src = './app.html?...'`；之后视口变化只更新舞台尺寸、`data-layout`、`rotate(90deg)` 样式，并用 `postMessage({ type: 'xmas-safe' })` 转发安全区，**不改 `iframe.src`**，因此 iframe 不会重载。
- 外层舞台宽高按物理视口对调（逻辑 844×390），iframe 内 `innerWidth/innerHeight` 始终保持横版逻辑尺寸；旋转由 `resize` / `orientationchange` / `visualViewport` 变化驱动。
- 本地与线上两套自动化均以「运行中旋转往返」断言覆盖：`iframe` 不重载、BGM 不停、无新请求、面板/相册选中/星光/愿望/天气状态保留、竖持后交互与倒计时正常。

## 5. 页面人物内容与文案核对

`app/assets/scene/src/constants.js`：

- 标题：`可可老师的圣诞树`；副标题：`FOR 可可老师 · 徐可`
- 祝福：`Merry Christmas` / `TO：亲爱的可可老师 · 徐可` / `圣诞快乐呀！` / 四行正文（含「可可老师」「徐可」各一次）/ `祝眉目舒展，顺问冬安。`
- 相册默认 8 张，其中「可可老师」「徐可」两张；快捷愿望含「愿可可老师每天都睡个好觉」「徐可，圣诞快乐呀」
- 字体：站酷快乐体（中文，可爱体）+ Great Vibes（英文花体），woff2 内联，无 CDN
- `manifest.webmanifest`、`<title>`、图标均由新站生成，应用名「可可老师的圣诞树」
- 仓库当前树与全部历史提交的文本扫描：旧人物名、旧称呼、旧仓库 slug **0 命中**；测试中的负向断言改用 ASCII `\u` 转义书写，不再出现字面旧名

## 6. 树体美化核对（对应「功能不变，美化树体」）

| 维度 | 本版实现 | 证据 |
|---|---|---|
| 树体造型 | 8 层枝片锥体 + 体积填充；每层下缘 12% 主粒子生成外扩下垂针叶（`fringe`，默认 2,160 颗随主粒子数联动） | `stageText.beautify = { pearls: 128, fringe: 2160, halo: true, fringeRatio: 0.12, haloEnabled: true }`；截图 `shots/web-stage-*.png` |
| 灯饰装饰 | 5.2 圈螺旋珍珠灯串（默认 128 颗，按画质 72 / 128 / 192 分档），沿高度上升的光波逐颗点亮 | `scene.js` 的 `MAX_PEARLS` / `PEARL_VERT`；`npm test` 断言；截图可见螺旋灯带 |
| 发光质感 | 树后薄荷色径向背光 `halo`（随音乐能量呼吸）+ 树底暖色地面溢光 `groundAura`；高清档开启 `UnrealBloomPass` | `window.KK.beautify` 实测值；截图 |
| 动画质感 | 主粒子着色器叠加沿高度上行的流光波；原有星尘漂浮/聚拢、烟花、雪橇、暴风雪、镜头开场均保留 | `tests/logic.test.mjs` 美化层断言；本地/线上交互断言 |
| 薄荷色主视觉与横版构图 | 默认主色 `#63f5c8`、辅色 `#19c99a`；树位于横版画面左中，祝福文案在右，Dock 在底部居中，所有视口无溢出、无遮挡 | 截图 `shots/web-stage-iphone-12-landscape-844x390.png`、竖持 `shots/web-stage-iphone-12-portrait-390x844.png` |
| 未破坏交互与后端逻辑 | 8 项 Dock、倒计时、BGM、设置项默认值与范围全部沿用原实现；无后端（纯静态），localStorage/IndexedDB 逻辑未改 | 第 4 节全部断言；`tests/logic.test.mjs` 配置断言 |

美化层不改变用户可调项的数量语义：礼盒 0–600、彩球 0–600、粒子 1000–10000、五色、音量均与原实现同组同默认值；新增灯串与针叶不计入礼盒/彩球计数。

## 7. 源仓库（kevinlvmercuria-bot/Christmas-tree）核对

- 已克隆到本地并核对提交 `79a3c0ccf733a77ac4d00bc5af61ba53b42e07c1`（2026-12-25）；`git ls-files` 39 个文件全部登记阅读。
- 该仓库是「星夜圣诞树」单文件贺卡工作台（写信 / 挂照片 / 许愿 / 手势 / 导出 HTML），不是横屏 8 Dock 小站；其祝福分层、心形树顶与水晶球、礼盒/丝带、照片挂树、许愿、贺卡、点击播放音乐等要素在本站均有对应，逐文件对照与未采用项见 [04-source-repo-reading.md](04-source-repo-reading.md)。
- 未复制其 `vendor/` 二进制、MediaPipe 模型或默认人物/文案；本站人物内容与配色均为本次原创。

## 8. 原旧版（原项目）未被改动的确认

| 检查 | 结果 |
|---|---|
| 旧项目目录（`C:\Users\86187\Desktop\圣诞树`）`git rev-parse HEAD` | `d192f1b158b35d8ca01ddc28b0bc84f8d6830bc2`，与 `git ls-remote origin HEAD` 一致 |
| 旧项目目录 `git status --porcelain` | 0 行（工作树干净；仅 `.git` 索引 stat 缓存被 `git status` 刷新，无文件内容或提交变化） |
| 旧仓库 GitHub 最新提交 | `d192f1b`（2026-12-15T17:50:38Z），未被推送或改写 |
| 旧站 7 个线上文件（2026-12-26 18:03 重新抓取） | **7 / 7 SAME**：`index.html`、`app.html`、`main.jsbundle`、`audio/bgm.mp3`、`manifest.webmanifest`、`apple-touch-icon.png`、`icon-512.png` 的字节数与 SHA-256 与 2026-12-15 基线完全一致，记录于 `docs/evidence/old-site-regression.json` |
| 另一份旧交付目录（桌面「送给…的圣诞树」）与旧单文件 HTML | 文件修改时间仍为 2026-12-06，未触碰 |
| 旧仓库 Pages 配置 | `build_type = legacy`，仍指向旧仓库自身，未被本仓库影响 |

## 9. 提交记录（本次交付仓库 `main`）

| 提交 | 说明 |
|---|---|
| `fd48ce4` | feat: 可可老师的独立圣诞树小站（全功能保留 + 外缘针叶/珍珠灯串/背光美化） |
| `d92f1b8` | fix: use esbuild JS API for cross-platform CI builds |
| `20591ff` | docs: record live HTTPS verification and old-site regression |
| `853a1dc` | docs: keep new project free of old brand references |
| `d085c88` | test: assert countdown ticks in local and live web acceptance |
| `68710ab` | test: refresh local and live acceptance evidence; escape legacy-name guard |
| `bc83d07` | test: assert in-place landscape/portrait rotation keeps iframe, BGM and UI state |
| 本次文档提交 | docs: final acceptance report, source reading notes and refreshed evidence（`git log -1` 查哈希） |

说明：交付前对**新仓库自身**做了一次历史清洗——把早期提交里的旧品牌引用替换为中性表述，把提交作者/提交者统一为 `zsf2196712353-ui`，并 force-push（`--force-with-lease`）重写 `main`；工作树内容与构建产物未受清洗影响（`web/` 7 个文件哈希与清洗前一致）。原始历史备份在本次会话工作目录（不进仓库）。旧仓库未参与任何重写。

部署：GitHub Actions `Deploy web to GitHub Pages` 在 `main` 推送后自动构建并发布到 <https://zsf2196712353-ui.github.io/keke-xmas-web/>。相关成功 run：

- `51935734210`：历史清洗后首个部署（`68710ab`）
- `51937034312`：运行中旋转断言提交（`bc83d07`），本次线上验收所对应的部署
- 文档提交后的最终部署：见 Actions 最新一条 `Deploy web to GitHub Pages`（`web/` 产物不变，7 个文件哈希与第 3 节一致）

## 10. 复现命令

```bash
cd C:\Users\86187\Desktop\圣诞树-可可老师
npm ci
npm run build
npm run build:web
npm test
npm run test:web          # 本机无 Chrome 时自动回退 Edge；也可设 CHROME_PATH 指定
npm run test:web:live     # 访问 GitHub Pages 公网 HTTPS 地址，约 5–7 分钟
```

- 本地报告：`docs/evidence/web-verify.json`，截图 `shots/web-*.png`（旋转三张另存 `docs/evidence/web-rotate-*.png`）
- 线上报告：`docs/evidence/web-live-verify.json`，截图 `docs/evidence/web-live-*.png`（含 `web-live-rotate-*.png`）
- 旧站回归：`docs/evidence/old-site-regression.json`
- 逐项清单：[02-acceptance-checklist.md](02-acceptance-checklist.md)
- 上线与维护说明：[10-web-https.md](10-web-https.md)
- 源仓库阅读记录：[04-source-repo-reading.md](04-source-repo-reading.md)

## 11. 已知边界（如实声明）

1. 浏览器验收使用本机 Edge（Chromium）无头模式模拟 iPhone 12 视口与触控，没有在实体 iPhone / iOS Safari 上实测；iOS 的下载/分享行为由系统决定。
2. 线上首次加载依赖 GitHub Pages 当前网络：本次首屏就绪 4.6–10.4 秒（首轮冷启动曾达 14.8 秒），6.9 MB 的 BGM 首次整首拉取可能需数分钟；这是静态托管冷启动/带宽所致，不是脚本报错。
3. Web-only：不内置摄像头手势（首屏不加载约 22 MB 的 MediaPipe 模型），手势分类算法与单测保留；没有 Android / iOS 原生壳。
4. 相册、愿望、设置只存本机（localStorage / IndexedDB），没有账号与后端；清站点数据会丢失自定义内容。
5. 贺卡保存/分享依赖浏览器（Web Share 或 `<a download>`），部分内置浏览器（如微信）可能拦截下载。
6. BGM 为 `Ikson - Christmas`（SHA-256 `9e9a5829…c86cca`），公开传播或商用前请自行确认音乐许可。
7. 源仓库 `kevinlvmercuria-bot/Christmas-tree` 为 MIT，但其 `vendor/` 含 Three.js、MediaPipe、Arphic/Hershey 等各自许可；本站未复制这些二进制资源。
