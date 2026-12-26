# 源仓库阅读记录：kevinlvmercuria-bot/Christmas-tree

- 仓库：<https://github.com/kevinlvmercuria-bot/Christmas-tree/>（public，MIT）
- 下载方式：`git clone --depth 1`，核对提交 `79a3c0c`（2026-12-25 17:05 +0800，`feat: publish standalone offline Christmas tree studio and quick start`）
- 阅读范围：`git ls-files` 共 **39 个文件**；全部页面、源码、脚本与文档逐文件通读（合计约 6,400 行），`vendor/` 第三方库与 `noel-studio.html` 单文件成品按依赖、体积与用途核对
- 阅读时间：2026-12-26 晚（复验阶段）

## 1. 仓库是什么

一个「星夜圣诞树」生日/节日贺卡工作台：在桌面浏览器里写称呼、正文、落款，挂照片、配音乐、选树模板与配色，然后把作品导出成一个可离线打开的 `noel-christmas.html`。仓库的 5 个提交记录了它从「原圣诞树项目」到「手势控制的粒子圣诞卡工作台」的演进：

| 提交 | 说明 |
|---|---|
| `2966357` | Initial commit |
| `9d7b7dc` | Import original Christmas tree project |
| `009ab30` | replace legacy tree with gesture-controlled particle Christmas card studio |
| `6ce2003` | animate shooting-star wishes and fireworks, improve photo clarity and placement |
| `79a3c0c` | publish standalone offline Christmas tree studio and quick start |

## 2. 文件清单与职责（39/39）

| 文件 | 行数/体积 | 读到的职责 | 本站对应/取舍 |
|---|---|---|---|
| `README.md` | 94 行 | 工作台第一次使用流程；3 套动画模板；照片最多 6 张；音乐默认静音；手势动作表；从源码运行与构建 | 交互与文案结构的总纲；本站改为直接访问的独立站点，不暴露工作台 |
| `index.html` | 316 行 / 15.7 KB | 工作台外壳：5 个编辑标签页（贺卡 / 圣诞树 / 回忆 / 音乐 / 设置），`iframe` 预览 `scene.html`，默认称呼、正文、落款、诗句、信封颜色、模板与配色选项 | 默认诗句的收束句「顺问冬安」与本站祝福语一脉相承；人物内容全部重写 |
| `scene.html` | 340 行 / 13.3 KB | 场景入口：`#sky` 星空、`#letter` 信封与 `#winter-letter` 信纸、`#handwritten-greeting` 手写画布、`#poem-track` 轮播诗、`#scene` 3D 画布、`#soundtrack` 与 `#sound-toggle` | 开场与祝福分层参考；本站用 14 秒粒子开场（星种→爆闪→吸积盘→漏斗→仰拍长树→推近→心与水晶球特写→全景）替代信封拆信 |
| `src/tree.js` | 1,711 行 / 79.3 KB | 主场景：Three.js 渲染器、体积粒子采样与枝层（引用 Hairu Fan 的 Interactive Xmas Tree 许可证）、心形树顶 `heartSurface`、水晶球、礼物盒 `giftBox`、丝带/彗星拖尾、地面镜面、相机运镜与开场时间轴 | 本站 `scene.js` 同样采用 8 层锥体 + 体积填充 + 心形树顶 + 水晶球 + 礼盒 + 丝带；并新增外缘针叶、螺旋珍珠灯串、背光、地面溢光、上行流光波 5 项美化 |
| `src/silver.js` | 284 行 / 12.8 KB | 「银星与极光」模板：螺旋灯珠 `sampleHelix`、星形、光晕、铃铛、灯泡、雪花 | 对应本站「星光 / 雪 / 灯饰」的造型语言；本站不切换模板，统一为薄荷色单一主视觉 |
| `src/fireworks.js` | 486 行 / 22.9 KB | 「金色烟花」模板：多簇烟花升空与爆裂、镜头视角 | 对应本站 Dock「烟花」；本站为薄荷色多簇烟花 + toast，由 `scene.js` 的粒子系统实现 |
| `src/greeting.js` | 417 行 / 17.8 KB | 手写体：英文花体逐笔、中文手写、`Merry Christmas` 签名、逐行揭示 `revealPoem()`、`prefers-reduced-motion` 降级 | 对应本站 `Merry Christmas` 花体 + 占位诗句逐行显现；本站字体换成站酷快乐体 + Great Vibes 并内联 |
| `src/letter.js` | 197 行 / 9.1 KB | 信封拆信动画（折页、抽出信纸、`noel:letter-open` 消息）与翻页音效 | 未直接采用；本站以粒子开场替代拆信，跳过按钮直达树舞台 |
| `src/pen.js` | 220 行 / 8.7 KB | 在固定行内格里逐笔手写，避免逐字重排 | 未直接采用；只借鉴「固定版式不重排」的排版原则 |
| `src/moments.js` | 477 行 / 21.1 KB | 礼物盒/照片/许愿的弹层：`openPhoto` 大图、`wish` 流星许愿、`giftSurface` 礼物表面动画 | 对应本站「相册」大图/贴树与「许愿」挂树梢；本站愿望存 `localStorage` 最近 6 条 |
| `src/photos.js` | 165 行 / 7.2 KB | 照片沿树身椭圆轨道环绕、朝向相机、展开回忆 | 对应本站在树旁贴相册卡片、相册面板 8 张占位卡 + 本机上传 ≤12 张 |
| `src/interaction.js` | 295 行 / 12.9 KB | `noelInput` 输入统一：指针拖拽、滚轮缩放、触屏捏合、双击复位、极光画笔、雪绘制、键盘无障碍 | 对应本站 OrbitControls 拖拽/缩放/双击复位与自定义指针状态机 |
| `src/hand-control.js` | 756 行 / 35.0 KB | MediaPipe 手势桥接：摄像头启动/停止、Open/Open-Pinch/Hover 判定、比心彩蛋、OK 手势烟花、许愿文字 | 本站 Web-only 不带摄像头模型（首屏体积考虑）；手势分类算法与单测保留在 `hand.js` / `tests/hand.test.mjs` |
| `src/music.js` | 40 行 / 1.2 KB | 音频默认 `muted = true`；点击按钮才 `play()` 或静音暂停；`pagehide` 暂停；`aria-label` 同步 | 对应本站首屏不自动播放、点击门页或「点击播放 BGM」后播放、可静音/暂停/恢复/切歌 |
| `src/editor.js` | 525 行 / 22.5 KB | 工作台：标签切换、照片压缩与校色、音频试听、草稿本机保存与恢复、导出独立 HTML | 未直接采用（收礼人不需要编辑器）；其「设置项可调」的思想对应当站「设置」面板（画质/粒子/礼盒/彩球/五色/音量） |
| `build-export-assets.py` | 3.3 KB | 仅用标准库把 vendor、音频、字体等打包成工作台离线资源 | 本站用 `tools/build-scene.mjs` + `tools/build-web.mjs`（esbuild）完成等价打包 |
| `preview.py` | 1.6 KB | 仅监听 `127.0.0.1` 的本地预览服务器 | 对应 `tools/serve.mjs`（仅本机回环） |
| `assets/winter.webp` | 图片 | 冬夜背景素材 | 未采用；本站背景为程序化星空与薄荷色雾 |
| `vendor/three.min.js`、`vendor/LICENSE-three.txt` | 库 | Three.js 渲染依赖（MIT） | 本站用 npm `three@0.160.0` 打包，不引 CDN |
| `vendor/mediapipe/*`（`vision_bundle.mjs`、wasm、`hand_landmarker.task`） | 约 22 MB | 手势识别运行时与手部模型（Apache-2.0） | 未采用：Web 版首屏不内嵌约 22 MB 模型 |
| `vendor/hanzi-medians.js`、`vendor/hershey-latin.js`、`vendor/ARPHICPL.TXT`、`vendor/HERSHEY-NOTICE.txt` | 字形数据/许可 | 手写中文字形中轴线、拉丁 Hershey 字形 | 未采用：本站用站酷快乐体与 Great Vibes（OFL） |
| `LICENSE-gestures.txt`、`LICENSE-interactive-xmas-tree.txt`、`NOTICE.md` | 许可 | 手势代码 MIT、粒子树许可、融合说明 | 本站 README「许可与来源」已列明 Three.js MIT 与字体 OFL |
| `noel-studio.html`（17.7 MB）、`启动圣诞树工作台.cmd`、`.gitignore` | 单文件成品/启动脚本 | 离线工作台与 Windows 启动入口 | 未采用：本站交付的是可直接托管的静态目录 `web/` |

## 3. 从源仓库沿用到本独立站点的要素

1. **祝福分层**：`Merry Christmas` 手写体 → `TO：亲爱的…` → 一句问候 → 四行正文 → 收束句（`顺问冬安`）。源仓库默认诗句与 `greeting.js` 的逐行揭示是这一版式的直接依据。
2. **树体语言**：体积粒子锥体、螺旋丝带、心形树顶、水晶球、树底礼盒、星空与雪；本站按「薄荷色主视觉 + 横版 844×390」重画并新增 5 项美化层。
3. **互动清单**：散开/聚拢星光（源手势语义）、烟花、照片挂树/相册、许愿、贺卡生成、设置项、音乐点击播放与静音——与本站 8 项 Dock 一一对应，并补上雪橇与倒计时。
4. **音乐策略**：首屏不自动播放，用户点击后才播放，可静音/恢复——符合 iOS / Android 浏览器自动播放限制。
5. **离线自包含**：字体、脚本同源内联，不依赖 CDN；本站线上验收断言 `external = 0`。

## 4. 明确没有照搬的部分

- 不带 MediaPipe 摄像头模型与手势按钮（Web-only 首屏体积与隐私边界；手势算法与单测保留）。
- 不暴露编辑工作台，也不做「导出 HTML」；本站是固定对象（可可老师 / 徐可）的成品小站。
- 不用信封拆信与逐字手写动画，改为 14 秒粒子开场（可跳过、可重播）。
- 不保留源仓库的默认称呼、默认诗句、默认落款与粉雪主色；所有人物内容、祝福文案、主色与字体均按本次要求重写。

## 5. 许可提醒

源仓库为 MIT；其中 Three.js（MIT）、MediaPipe（Apache-2.0）、Arphic / Hershey 字形数据有各自许可。本站未复制其 vendor 二进制与字形数据，仅沿用交互与版式思路；BGM `Ikson - Christmas` 的公开传播许可需另行确认（见 README）。
