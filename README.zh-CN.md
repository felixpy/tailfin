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

**Tailfin（尾翼）是一款用 Three.js 和 WebGPU 构建的开源飞行模拟器，在本机浏览器中运行。** 从瑞士雪山上空出发，沿挪威海岸飞行，或在黄昏看曼哈顿的街灯逐一亮起。你可以探索 322 个目的地，改变天气，从七个机位拍下沿途风景。

Tailfin 专注于空中观光和飞行摄影，通过辅助操控让新手也能轻松上手。它不适用于真实飞行训练。

## 首次飞行

### 桌面版

[下载 Tailfin](https://tailfin.felixpy.com/#download)，选择 Windows x64 或 macOS（Apple 芯片或 Intel）。需要启用 WebGPU 和硬件加速，地图需要联网加载。无需安装 Git 或 Node.js。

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

飞机已在少女峰上空自动巡航。按 <kbd>2</kbd> 进入驾驶舱，拖动鼠标看看四周，再按 <kbd>K</kbd> 或手柄十字键上，拍下第一张照片。

按 <kbd>Esc</kbd> 打开飞行菜单。点击地球图标可切换 13 种界面语言。**设置**里分为飞行、天气与时间、声音和画质。画质可保留自动模式，也可以指定固定档位。

> **请勿直接使用默认配置对外提供服务。** 部分地图数据和地名搜索依赖免费的公共服务。多人同时访问会增加服务提供商的带宽消耗和服务器负载，还可能超出[使用限额](docs/third-party.md)，影响其他用户。

## 目的地

启动本地服务后，点击照片即可飞往**罗弗敦群岛**、**黄石公园**或**曼哈顿**。

<p align="center">
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=lofoten-islands"><img src="public/assets/atlas/europe/lofoten-islands.webp" width="32%" alt="飞往挪威罗弗敦群岛"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=yellowstone-spring"><img src="public/assets/atlas/north-america/yellowstone-spring.webp" width="32%" alt="飞越黄石公园大棱镜温泉"></a>
  <a href="http://localhost:5173/?flight=tf:version=1;landmark=new-york-manhattan"><img src="public/assets/atlas/north-america/new-york-manhattan.webp" width="32%" alt="俯瞰纽约曼哈顿下城"></a>
</p>

想让朋友从你的机位接着飞，按 <kbd>Esc</kbd>，选择**飞越分享 → 分享**。对方可以在**飞越分享 → 导入**里粘贴含 `#Tailfin` 的整段消息，预览后选择**飞往这里**。[了解分享内容](docs/sharing.md)

## 飞行操作

**空中乐园**　在 **Esc → 机库 → 空中乐园** 中选择**天阙、日冕或探渊**。按 **F** 或点**玩法**，选中预览图后进入项目。**F** 执行当前提示的动作，**B** 退出当前交互或暂停并回到项目列表。进入活动默认使用第三人称，按 **Z** 切换视角。天阙和日冕各有 7 个项目，探渊多一条环塔观光廊，共 8 个项目。

**动作判定**　用 **← / →** 或手柄肩键 **LB / RB**（**L1 / R1**）。触屏上按箭头方向点节奏条的左半边或右半边。实心键沿弧线向右移动，键下的尖角到达金色区域时按下得 Perfect，落在两侧蓝色区域得 Good。后续按键从左侧滑入，每个键上方都标明操作。连线两端分别是按住和松开。用 **WASD** 或左摇杆控制方向，**F** 或 **A / ×** 交互，**空格**暂停或继续。

**观察船体**　在三艘空中乐园的自由飞行中按 **1**，双击船体靠近，再双击窗户或甲板上的部件看细节。左键拖动环绕，右键拖动平移，滚轮调整远近。按 **1** 回到全景，也可在**设置 → 飞行 → 视角**中再点一次 **1 尾随**。照片和飞越分享链接会记住选中的位置。

**拍照模式**　活动中按 **K** 或十字键上定格。使用手柄时，先让摇杆回中并松开扳机。拖动鼠标或拨动右摇杆调整角度，用 **WASD** 或左摇杆微调构图，用滚轮或扳机变焦。松开快门键再按一次即可保存。按 **R** 或 **Y / △** 重置构图，按 **U** 或 **R3** 隐藏或显示操作提示，按 **Esc** 或 **B / ○** 继续活动。

**游泳**　用 **WASD** 走进泳池，按住 **C** 下潜，松开后可以在水下停留。按住 **R** 上浮，靠近池边继续按住即可上岸。按**空格**暂停或继续。按 **Shift** 加速，按键盘 **X** 或手柄 **Y / △** 切换泳姿。用手柄时，按 **LT / L2** 下潜，按 **RT / R2** 上浮。靠近泳池躺椅时，按 **F** 可躺下或起身。

**跳伞**　选择**翼装飞行**或**自由落体**。在跳台暂停，可切换出口或跳伞方式。用 **WASD** 走动，按 **F** 起跳，或按住 **Shift + W** 向前冲出平台。离开跳台后，按键盘 **T** 或手柄 **X / □** 开关拉烟，开伞后也能使用。按 **F** 可提前开伞。距地 1,000 米时自动开伞，距地 200 米时显示成绩单。按 **F** 返回飞行器。

**云海弹床与云峡巨荡**　弹床上按 **F** 起跳，不按方向键就会借回弹沿墙跑。跟着节拍做翻腾和转体，按 **C** 停在弹网上。秋千上按 **F** 抓杠出发，从悬垂到站杠，再回落抓杠。失手后转入自由落体，可按 **F** 开伞。弹跳或摆荡中按 **F** 可立即返回出发平台。

**轨道飞行**　在**机库 → 太空飞行器**中选择**望舒**。按 **3** 查看舰首的金色探测器和固定锁环。按 **F** 可在观景生活舱、十米跳台和太空电梯三个项目中选择。走到跳台边缘，按键盘 **X** 或手柄 **Y / △** 选动作，按 **F** 或 **A / ×** 起跳。用 **1–8** 切换跳台机位。出水后可以直接游走，也可以按 **F** 再跳一次。无论上行还是下行，抵达后都会直接进入你在目的地的小屋。详见[项目操作和实拍参考](docs/skypark.md)。

**角色和衣橱**　在 **Esc → 角色** 中查看 Ronan Vale 并编辑呼号，在**衣橱**中查看和调整空中运动及游泳装备的配色。**飞行记录**会在本地保存跳伞最佳成绩、各项目记录和[全部 12 项成就](docs/skypark.md#achievements)。

**空中偶遇**　打开**设置 → 飞行 → 空中偶遇**，可选关闭、偶尔、正常或频繁，默认正常。飞行时可能有其他飞机从前方掠过，或短暂伴飞后离队。空中交通由本地模拟生成。录制多组飞行器同框的镜头可参考[编队示例](docs/recording.md#formation-flights)。

**飞行模型**　进入游戏时，飞机已在空中。地形保护会让飞机与地面保持一定距离。起落架的收放动画不影响操控。目前不模拟起飞、着陆、坠毁或尾旋。

**辅助**　四架固定翼飞机默认使用辅助模式，俯仰角和坡度都有限制。放下襟翼后，最低和最高速度都会降低。松开按键后飞机自动回平。要保持当前姿态，可在**飞行**中关闭**自动回平**。

**[进阶](docs/flight.md#advanced-handling)**　在**飞行 → 操纵方式**中选择**进阶**，再按 <kbd>P</kbd> 关闭自动驾驶。你可以直接控制滚转速率、迎角和油门。按 <kbd>H</kbd> 查看油门位置（**THR**）。松开按键后机翼不会自动回平，拉杆过猛可能导致失速。

**飞行高度**　在**飞行**中设置目标高度。进阶模式下，预选高度只在开启自动驾驶时生效。每种载具都有自己的[巡航高度和升限](docs/flight.md)。四架飞机手动飞行时可比选高上限再高 15%。重置会回到当前载具的巡航高度。

在**机库 → 涂装工坊**里旋转飞机，预览不同涂装。每架飞机分别保存自己的选择。[A350-1000](docs/assets.md#a350-1000-visual-references) 的十款涂装都可以填写 GitHub 和 X 账号，并分别选择是否显示。其中四款还可以自定义航空公司名称，另外六款保留原有品牌名称和徽标。C-17 的降落伞沿用尾翼标识。自定义名称有多个词时，取首尾两词的首字母。单个词或连续中文取前两个字符。

**触屏飞行**　左侧摇杆下拉抬头、上推低头，左右拖动控制滚转。右侧滑杆向上推住加油门，向下拉住收油门，松手停止调整。拖动画面其他区域可环顾四周。

轻点按键微调姿态。按住 <kbd>L</kbd> 让机翼回平。进阶模式下仍需自己控制俯仰。

| 飞行操作        | 键盘与鼠标                                            | 手柄（Xbox / PlayStation）                                   |
| --------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| 抬头 / 低头     | <kbd>W</kbd> <kbd>S</kbd> / <kbd>↑</kbd> <kbd>↓</kbd> | <kbd>LS</kbd> <kbd>↓</kbd> <kbd>↑</kbd>                      |
| 快速拉升 / 俯冲 | <kbd>⇧</kbd> <kbd>W</kbd> / <kbd>⇧</kbd> <kbd>S</kbd> | —                                                            |
| 向左 / 向右滚转 | <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | <kbd>LS</kbd> <kbd>←</kbd> <kbd>→</kbd>                      |
| 向左 / 向右偏航 | <kbd>Q</kbd> <kbd>E</kbd>                             | <kbd>LB RB</kbd> / <kbd>L1 R1</kbd> 或 <kbd>十字键 ← →</kbd> |
| 加油门 / 收油门 | <kbd>=</kbd> <kbd>-</kbd>                             | <kbd>RT LT</kbd> / <kbd>R2 L2</kbd>                          |
| 姿态回平        | <kbd>L</kbd>                                          | —                                                            |
| 自动驾驶        | <kbd>P</kbd>                                          | <kbd>A</kbd> / <kbd>×</kbd>                                  |
| 起落架          | <kbd>G</kbd>                                          | <kbd>X</kbd> / <kbd>□</kbd>                                  |
| 襟翼            | <kbd>X</kbd>                                          | <kbd>B</kbd> / <kbd>○</kbd>                                  |
| 专属动作        | <kbd>F</kbd>                                          | <kbd>十字键</kbd> <kbd>↓</kbd>                               |
| 骑龙挥手        | <kbd>J</kbd>                                          | —                                                            |
| 切换机位        | <kbd>1–7</kbd>                                        | <kbd>Y</kbd> / <kbd>△</kbd>                                  |
| 拍照            | <kbd>K</kbd>                                          | <kbd>十字键</kbd> <kbd>↑</kbd>                               |
| 环顾四周        | <kbd>拖动</kbd>                                       | <kbd>RS</kbd>                                                |
| 重置            | <kbd>R</kbd>                                          | —                                                            |

按住 <kbd>Shift</kbd> + <kbd>W</kbd> 快速拉升，按住 <kbd>Shift</kbd> + <kbd>S</kbd> 俯冲，同时可以用 <kbd>A</kbd> 和 <kbd>D</kbd> 左右滚转。辅助模式下，每架飞机保留各自的俯仰限制。可试用[俯冲与拉升拍摄脚本](examples/vertical-flight.json)。

后拉左摇杆（LS）抬头，前推低头。右摇杆（RS）控制视角。驾驶固定起落架飞机时，按 <kbd>G</kbd> 或手柄 **X / □** 也能切换襟翼。使用十字键上、下时请直按，斜按只控制偏航。

打开 **Esc → 设置 → 飞行**，可执行当前机型的专属动作，或在**快捷键**中查看按键说明。按 <kbd>F</kbd> 或手柄十字键下触发动作。在空中乐园和望舒上，这个键会打开**玩法**。在项目列表和活动暂停菜单中，用十字键选择，按 **A / ×** 确认。进入项目后，按 <kbd>F</kbd>、十字键下或 **A / ×** 执行屏幕提示的动作。

四架飞机默认空座。可在**机库**的**驾驶员**中选择 Kite 机器人或战斗机飞行员，每架飞机独立记住选择，保留原有涂装。骑乘 Vesper 时按 <kbd>3</kbd> 切换视角，再按 <kbd>J</kbd> 可看到骑手回头挥手。

- **SR22T G7** 可演示整机降落伞展开和缓降过程。随时再按 <kbd>F</kbd> 可恢复原航程。
- **A350-1000** 的镜头从客舱舷窗移向翼尖。再按 <kbd>F</kbd> 可提前结束跟拍。
- **Vesper Wyvern** 默认全速前进，平飞约 488 节（904 公里/小时）。在**机库 → 坐骑**中，点**骑手**选择战斗机飞行员（默认）、Kite 机器人、宇航员或无骑手。点**涂装**可以独立选择烬红、霜蓝或铜绿。按 <kbd>2</kbd> 看鞍上视角，按 <kbd>3</kbd> 看骑手特写（空鞍时看龙头），按 <kbd>4</kbd> 看伴飞视角。按住 <kbd>−</kbd> 减速滑翔，按住 <kbd>=</kbd> 加速，按 <kbd>F</kbd> 喷火。Vesper 和宇航员是[两个独立的随附插件](docs/plugins.md)。
- **安-225「梦」**默认背负「暴风雪号」。按一次，暴风雪号在机背上点火，随后脱离支架，拉开距离后抬头爬升至 100 公里。你继续驾驶安-225，跟拍结束后随时可以再按一次重新搭载，保留当前航程。[背负运输](docs/assets.md#an-225-and-buran-visual-references)有真实原型，空中发射是游戏的虚构演绎。
- **C-17** 分两列投下 12 托救援物资。跟拍结束后，物资继续下降。空中距飞机超过 12 公里，或落地满 30 秒后，物资在离开视野时回收。驾驶舱自动驾驶面板两侧的小屏会显示舱门、跳板状态和剩余托数。

自动驾驶时，镜头会跟随暴风雪号或空投物资，结束后回到原机位。按 <kbd>Space</kbd> 暂停，拖动、缩放取景，再按一次继续。飞行中切换机位会结束跟拍，也可以在**设置 → 飞行**中关闭**自动跟拍**。

- **机位**　<kbd>1</kbd>–<kbd>5</kbd> 切换机内外视角，<kbd>6</kbd> 地标特写，<kbd>7</kbd> 地标跟拍。拖动鼠标环顾四周，用滚轮缩放。在 <kbd>1</kbd> 号机位，左键拖动可以绕载具一周、俯拍或仰拍，右键拖动平移画面。松手保留构图，再按 <kbd>1</kbd> 回到默认追尾视角。
- **环境**　飞行中按 <kbd>M</kbd> 切换天气，<kbd>T</kbd> 切换时段。在**设置 → 天气与时间**里还可以减弱闪电亮度。
- **声音**　点击或按键后即可听到引擎声。按 <kbd>I</kbd> 切换电台，收听音乐或在线节目。
- **显示**　<kbd>U</kbd> 隐藏或恢复界面和仪表，<kbd>H</kbd> 切换飞行数据，<kbd>O</kbd> 切换全屏，<kbd>Space</kbd> 暂停。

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

仅供娱乐。地形、天气和仪表读数均为模拟结果，请勿用于真实导航。
