<h1 align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/tailfin-still.webp">
    <source type="image/avif" srcset="docs/media/tailfin.avif">
    <img src="docs/media/tailfin.webp" width="100%" alt="Tailfin 尾翼 · 云海上的日冕、翼装飞行、飞越阿尔卑斯山的 A350 和地球轨道上的望舒">
  </picture>
</h1>

<p align="center">
  <strong><a href="https://tailfin.felixpy.com/#download">下载</a></strong>
  · <a href="https://tailfin.felixpy.com/#sky-parks">空中乐园</a>
  · <a href="#首次飞行">安装指南</a>
  · <a href="README.md">English</a>
</p>

**在 Tailfin，你能驾驶一整座空中乐园。** 把直径 3.2 公里的环形飞船「日冕」开到阿尔卑斯山上空，再穿上翼装，从甲板跃入云海。

Tailfin（尾翼）是一款在本机浏览器中运行的开源飞行模拟器，基于 Three.js 和 WebGPU 构建。你可以驾驶 A350 飞越曼哈顿，骑飞龙穿过云海，或乘坐太空电梯，45 秒后抵达地球上空 380 公里的「望舒」。

<p align="center">
  <a href="https://tailfin.felixpy.com/#wingsuit"><img src="website/photos/wingsuit-small.webp" width="32%" alt="从日冕跃下，穿着翼装在云端转弯"></a>
  <a href="https://tailfin.felixpy.com/#pool"><img src="website/photos/pool-small.webp" width="32%" alt="在天阙的云端泳池边，透过玻璃地板俯瞰云海"></a>
  <a href="https://tailfin.felixpy.com/#moonwake"><img src="website/photos/moonwake-small.webp" width="32%" alt="从望舒所在的轨道俯瞰地球弧线"></a>
</p>

<p align="center">
  <a href="https://github.com/felixpy/tailfin/actions/workflows/ci.yml"><img alt="CI" height="20" src="https://img.shields.io/github/actions/workflow/status/felixpy/tailfin/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white"></a>
  <a href="docs/architecture.md"><img alt="WebGPU · Three.js" src="https://img.shields.io/badge/WebGPU-Three.js-267494?logo=threedotjs" height="20"></a>
  <a href="tsconfig.json"><img alt="TypeScript · strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" height="20"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/github/license/felixpy/tailfin?label=License&color=536a7c" height="20"></a>
  <a href="https://github.com/felixpy/tailfin/stargazers"><img alt="GitHub Star 数" src="https://img.shields.io/github/stars/felixpy/tailfin?style=flat&label=Stars&logo=github&color=c08532" height="20"></a>
</p>

## 首次飞行

### 桌面版

[下载 Tailfin](https://tailfin.felixpy.com/#download)，选择 Windows x64 或 macOS（Apple 芯片或 Intel）。支持 13 种界面语言，无需安装 Git 或 Node.js。请启用 WebGPU 和硬件加速，地图需要联网加载。

[启动器](docs/releases.md#startup-and-shutdown)会依次尝试 Chrome、Edge、Safari（仅 Mac）和 Firefox。如果都无法打开，则尝试系统默认浏览器。

Windows 版本未签名，Mac 版本未经公证。文件校验、系统提示和版本说明见[安装与更新](docs/releases.md#installation)。

### 用 AI Agent 从源码运行

将下面这句话发给 Codex、Claude Code 或其他 AI 编程助手。

```text
请在本机安装并启动 https://github.com/felixpy/tailfin，自动补齐所需环境，然后用已启用 WebGPU 的桌面浏览器打开游戏。
```

### 手动从源码运行

准备好 [Git](https://git-scm.com/install/)、[Node.js](https://nodejs.org/en/download)（推荐 24，也支持 22.22+）和 [pnpm](https://pnpm.io/installation)。推荐使用 [fnm](https://github.com/Schniz/fnm) 管理 Node.js 版本。

在 Windows 的命令提示符或 macOS、Linux 的终端中运行以下命令。

```sh
git clone https://github.com/felixpy/tailfin.git
cd tailfin
pnpm install
pnpm dev
```

保持终端运行，用已启用 WebGPU 和硬件加速的 Chrome、Edge、Safari（仅 Mac）或 Firefox 打开终端显示的本地地址，通常是 [localhost:5173](http://localhost:5173/)。仓库已包含飞机和音效，地图会在飞行中联网加载。

> **请勿直接使用默认配置对外提供服务。** 部分地图数据和地名搜索依赖免费的公共服务。多人同时访问会增加服务提供商的带宽消耗和服务器负载，还可能超出[使用限额](docs/third-party.md)，影响其他用户。

## 目的地

从 **322 个目的地**中选一处，调整光线与天气，切换七个机位拍照。启动本地开发服务后，点击照片即可飞往**罗弗敦群岛**、**黄石公园**或**曼哈顿**。

<p align="center">
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands"><img src="public/assets/atlas/europe/lofoten-islands.webp" width="32%" alt="飞往挪威罗弗敦群岛"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=yellowstone-spring"><img src="public/assets/atlas/north-america/yellowstone-spring.webp" width="32%" alt="飞越黄石公园大棱镜温泉"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=new-york-manhattan"><img src="public/assets/atlas/north-america/new-york-manhattan.webp" width="32%" alt="俯瞰纽约曼哈顿下城"></a>
</p>

想让朋友从你的机位接着飞，按 <kbd>Esc</kbd>，选择**飞越分享 → 分享**。对方可以在**飞越分享 → 导入**里粘贴含 `#Tailfin` 的整段消息，预览后选择**飞往这里**。[了解分享内容](docs/sharing.md)

## 飞行操作

飞机起初在少女峰上空自动巡航。**W / S** 控制俯仰，**A / D** 控制滚转，**= / -** 调节油门，**P** 切换自动驾驶。

在 **Esc → 机库 → 空中乐园** 选「日冕」，按 **F** 体验翼装飞行或[其他活动](docs/skypark.md)。

在 **Esc → 设置 → 飞行 → 快捷键** 查看当前机型或活动的键鼠和手柄操作。[飞行参考](docs/flight.md#controls)

## 飞行摄影

常规飞行中按 <kbd>K</kbd> 或十字键上，照片会直接存入**相册**，自动隐藏操作界面。活动中首次按下会定格，松开再按一次拍照。遇到雷暴时，按 <kbd>Shift</kbd> + <kbd>K</kbd> 等待下一道闪电，再按一次即可取消。

在**相册**里可以重访机位、下载原片或制作四宫格。按 <kbd>Esc</kbd> 打开**本地存储**，可以查看预计占用、单独清理地图缓存。清除浏览器数据前请先导出照片。

想复现某个镜头，可以参考[录制指南](docs/recording.md#camera-plans)中的示例，了解如何设置机型、光线和运镜。录制工具会逐帧检查地图是否加载完整。

## 参与贡献

带上截图和飞行码，[分享一个飞行视角](https://github.com/felixpy/tailfin/issues/new?template=flyby.yml)。也欢迎[反馈问题](https://github.com/felixpy/tailfin/issues/new?template=bug.yml)或[提出新想法](https://github.com/felixpy/tailfin/issues/new?template=idea.yml)。

从[贡献指南](CONTRIBUTING.md)开始，了解[如何接入飞行器和玩法](docs/architecture.md)，或查看[模型制作流程](docs/assets.md)。

请遵守[社区行为准则](CODE_OF_CONDUCT.md)，涉及安全的问题请[私下报告](SECURITY.md)。

## 贡献者

感谢参与 Tailfin 开发、测试和翻译的每一位朋友。

[![在 GitHub 查看 Tailfin 贡献者](https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/contributors.svg)](https://github.com/felixpy/tailfin/graphs/contributors)

## Star 历史

<a href="https://www.star-history.com/?repos=felixpy%2Ftailfin">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=felixpy/tailfin&type=date&theme=dark&legend=top-left">
    <img src="https://api.star-history.com/chart?repos=felixpy/tailfin&type=date&legend=top-left" alt="Tailfin 的 GitHub Star 增长趋势" width="100%">
  </picture>
</a>

## 致谢与许可

创作者 [Felix Yang](https://github.com/felixpy) · [𝕏 @gofelixpy](https://x.com/gofelixpy) · [MIT 许可](LICENSE) · [更新记录](CHANGELOG.md)

地图数据来自 OpenFreeMap、© OpenMapTiles 和 [©&nbsp;OpenStreetMap&nbsp;贡献者](https://www.openstreetmap.org/copyright)。卫星影像 © Esri 及其数据提供方、EOX。地形来自 Terrain Tiles on AWS，夜间灯光来自 NASA GIBS。详见[数据、音频来源及第三方条款](docs/third-party.md)。

仅供娱乐。地形、天气和仪表读数均为模拟结果，请勿用于真实导航或飞行训练。
