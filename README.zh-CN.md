<h1 align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/tailfin-still.webp">
    <source type="image/avif" srcset="docs/media/tailfin.avif">
    <img src="docs/media/tailfin.webp" width="100%" alt="Tailfin 尾翼 · 环球飞行模拟器">
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/felixpy/tailfin/actions/workflows/ci.yml"><img alt="CI" height="20" src="https://img.shields.io/github/actions/workflow/status/felixpy/tailfin/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white"></a>
  <a href="docs/architecture.md"><img alt="WebGPU · Three.js" src="https://img.shields.io/badge/WebGPU-Three.js-267494?logo=threedotjs" height="20"></a>
  <a href="tsconfig.json"><img alt="TypeScript · strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" height="20"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/github/license/felixpy/tailfin?label=License&color=536a7c" height="20"></a>
  <a href="https://github.com/felixpy/tailfin/stargazers"><img alt="GitHub Star 数" src="https://img.shields.io/github/stars/felixpy/tailfin?style=flat&label=Stars&logo=github&color=c08532" height="20"></a>
</p>

<p align="center">
  <a href="README.md">🇺🇸&nbsp; English</a>
  &nbsp; · &nbsp;
  <strong>🇨🇳&nbsp; 简体中文</strong>
</p>

**Tailfin（尾翼）是一款在浏览器中运行的 WebGPU 飞行模拟器。** 从瑞士雪山上空出发，沿挪威海岸飞行，或在黄昏看曼哈顿的街灯逐一亮起。你可以探索 322 个目的地，改变天气，从七个机位拍下沿途风景。

## 首次飞行

请使用支持 WebGPU 并开启硬件加速的桌面版 Chrome，准备好 Node.js 22.22+ 或 24 和 pnpm 12.21.0。仓库已包含飞机和音效，地图会在飞行中联网加载。

```sh
git clone https://github.com/felixpy/tailfin.git
cd tailfin
pnpm install --frozen-lockfile
pnpm dev
```

打开 [localhost:5173](http://localhost:5173/)，飞机已在少女峰上空自动巡航。按 <kbd>2</kbd> 进入驾驶舱，拖动鼠标看看四周，再按 <kbd>K</kbd> 拍下第一张照片。

按 <kbd>Esc</kbd> 打开飞行菜单。点击地球图标可切换 13 种界面语言。在**画质**里可以保留自动模式，也可以指定固定档位。

## 目的地

启动本地服务后，点击照片即可飞往**罗弗敦群岛**、**黄石公园**或**曼哈顿**。

<p align="center">
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands"><img src="public/assets/atlas/europe/lofoten-islands.webp" width="32%" alt="飞往挪威罗弗敦群岛"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=yellowstone-spring"><img src="public/assets/atlas/north-america/yellowstone-spring.webp" width="32%" alt="飞越黄石公园大棱镜温泉"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=new-york-manhattan"><img src="public/assets/atlas/north-america/new-york-manhattan.webp" width="32%" alt="俯瞰纽约曼哈顿下城"></a>
</p>

想让朋友从你的机位接着飞，按 <kbd>Esc</kbd>，选择**飞越分享 → 分享**。对方可以在**飞越分享 → 导入**里粘贴含 `#Tailfin` 的整段消息，预览后选择**飞往这里**。[了解分享内容](docs/sharing.md)

## 飞行操作

在**机库 → 涂装工坊**里可以旋转飞机、挑选配色，自定义航空公司和社交账号。每架飞机分别保存自己的涂装。

轻点按键微调姿态，长按持续转弯或改变俯仰角。松开后飞机自动回平。要保持当前姿态，可在**飞行**中关闭**自动回平**。

| 操作             | 键盘与鼠标                                            | 标准手柄                                                |
| ---------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| 抬头 / 低头      | <kbd>W</kbd> <kbd>S</kbd> / <kbd>↑</kbd> <kbd>↓</kbd> | <kbd>LS</kbd> <kbd>↓</kbd> <kbd>↑</kbd>                 |
| 向左 / 向右滚转  | <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | <kbd>LS</kbd> <kbd>←</kbd> <kbd>→</kbd>                 |
| 向左 / 向右偏航  | <kbd>Q</kbd> <kbd>E</kbd>                             | <kbd>LB</kbd> <kbd>RB</kbd> / <kbd>←</kbd> <kbd>→</kbd> |
| 加油门 / 收油门  | <kbd>=</kbd> <kbd>-</kbd>                             | <kbd>RT</kbd> <kbd>LT</kbd>                             |
| 姿态回平         | <kbd>L</kbd>                                          | —                                                       |
| 自动驾驶         | <kbd>P</kbd>                                          | <kbd>A</kbd>                                            |
| A350-1000 起落架 | <kbd>G</kbd>                                          | <kbd>X</kbd>                                            |
| 襟翼             | <kbd>X</kbd>                                          | <kbd>B</kbd>                                            |
| 切换机位         | <kbd>1–7</kbd>                                        | <kbd>Y</kbd>                                            |
| 环顾四周         | <kbd>拖动</kbd>                                       | <kbd>RS</kbd>                                           |
| 重置             | <kbd>R</kbd>                                          | —                                                       |

后拉左摇杆（LS）抬头，前推低头。右摇杆（RS）控制视角。驾驶固定起落架机型时，起落架快捷键也可以调整襟翼。

- **机位**　<kbd>1</kbd>–<kbd>5</kbd> 切换机内外视角，<kbd>6</kbd> 地标特写，<kbd>7</kbd> 地标跟拍。拖动鼠标环顾四周，用滚轮缩放。
- **环境**　<kbd>M</kbd> 切换天气，<kbd>T</kbd> 切换时段。在**天气与时间**里还可以减弱闪电亮度。
- **声音**　点击或按键后即可听到引擎声。按 <kbd>B</kbd> 切换电台，收听音乐或在线节目。
- **显示**　<kbd>H</kbd> 切换飞行信息，<kbd>F</kbd> 切换全屏，<kbd>Space</kbd> 暂停。

## 飞行摄影

按 <kbd>K</kbd> 拍照，照片会自动隐藏操作界面。遇到雷暴时，按 <kbd>Shift</kbd> + <kbd>K</kbd> 等待下一道闪电，再按一次即可取消。在**相册**里可以重访机位、下载原片或制作四宫格。按 <kbd>Esc</kbd> 打开**本地存储**，可以查看预计占用、单独清理地图缓存。清除浏览器数据前请先导出照片。

想复现某个镜头，可以从[录制指南](docs/recording.md#camera-plans)中的三个示例开始。示例给出了机型、光线和运镜参数，录制工具会逐帧检查地图是否加载完整。

## 参与贡献

带上截图和飞行码，[分享一个飞行视角](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml)。也欢迎[反馈问题](https://github.com/felixpy/tailfin/issues/new?template=bug.yml)或[提出新想法](https://github.com/felixpy/tailfin/issues/new?template=idea.yml)。

从[贡献指南](CONTRIBUTING.md)开始，了解[如何接入飞行器和玩法](docs/architecture.md)，或查看[模型制作流程](docs/assets.md)。

请遵守[社区行为准则](CODE_OF_CONDUCT.md)，涉及安全的问题请[私下报告](SECURITY.md)。

## 贡献者

感谢参与 Tailfin 开发、测试和翻译的每一位朋友。[完整名单](https://github.com/felixpy/tailfin/blob/codex/contributors/README.md) · [查看 GitHub 贡献统计](https://github.com/felixpy/tailfin/graphs/contributors)。

<!-- contributors:start -->

<a href="https://github.com/felixpy"><img src="https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/avatars/2902215.svg" width="64" height="64" alt="@felixpy" title="@felixpy"></a>
<a href="https://github.com/justinsijbolts"><img src="https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/avatars/39923540.svg" width="64" height="64" alt="@justinsijbolts" title="@justinsijbolts"></a>

<!-- contributors:end -->

## Star 历史

<a href="https://star-history.dera.page/felixpy/tailfin">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://star-history.dera.page/svg?repos=felixpy/tailfin&type=date&theme=dark&legend=top-left">
    <img src="https://star-history.dera.page/svg?repos=felixpy/tailfin&type=date&legend=top-left" alt="Tailfin 的 GitHub Star 增长趋势" width="100%">
  </picture>
</a>

## 致谢与许可

创作者 [Felix Yang](https://github.com/felixpy) · [𝕏 @gofelixpy](https://x.com/gofelixpy) · [MIT 许可](LICENSE) · [更新记录](CHANGELOG.md)

地图数据来自 OpenFreeMap、© OpenMapTiles 和 [©&nbsp;OpenStreetMap&nbsp;贡献者](https://www.openstreetmap.org/copyright)。卫星影像 © Esri 及其数据提供方、EOX。地形来自 Terrain Tiles on AWS，夜间灯光来自 NASA GIBS。详见[数据、音频来源及第三方条款](docs/third-party.md)。

仅供娱乐。地形、天气和仪表读数均为模拟结果，请勿用于真实导航。
