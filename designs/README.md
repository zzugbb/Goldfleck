# 作品索引

[在线浏览](https://zzugbb.github.io/Goldfleck/) · [筛选可下载模型](https://zzugbb.github.io/Goldfleck/?asset=glb) · [模型复用指南](../docs/model-reuse.md) · [收录作品](#收录作品)

| 场景 | 作品说明 |
| --- | --- |
| 浏览与发现 | [帧谱](frame-ledger/README.md) · [页边有据](margin-notes/README.md) |
| 编辑与创作 | [取色标本](chroma-still/README.md) · [候场](dialogue-stage/README.md) · [微标](favicon-cut/README.md) · [留景](frame-room/README.md) · [轻片](image-weight/README.md) · [孔乐](punch-tune/README.md) · [影铸](shadow-cast/README.md) |
| 分析与核对 | [印证](digest-press/README.md) · [对时](epoch-desk/README.md) · [落点](motion-press/README.md) · [拾则](regex-loupe/README.md) |
| 管理与协作 | [时格](cron-calendar/README.md) · [交班条](shift-slip/README.md) |
| 机柜与布线 | [织阵](fabric-matrix/README.md) · [液架](liquid-rack/README.md) · [纤路](patch-field/README.md) · [到柜](rack-approach/README.md) · [柜尺](rack-gauge/README.md) · [余量](rack-headroom/README.md) · [接线簿](rack-wiring/README.md) · [上联](uplink/README.md) |
| 机房与液冷 | [排气](cdu-air-vent/README.md) · [供回](cdu-loop/README.md) · [补液](cdu-makeup/README.md) · [冷廊](cold-aisle/README.md) · [抽芯](filter-access/README.md) · [换热](heat-exchange/README.md) · [风液机房](hybrid-room/README.md) · [寻漏](leak-trace/README.md) · [低流量](low-flow/README.md) · [机房精密空调](precision-ac/README.md) · [快接](quick-connect/README.md) · [风过机列](thermal-atlas/README.md) · [阀位](valve-boundary/README.md) · [水封](water-seal/README.md) |
| 暖通与散热 | [冷机](air-cooled-chiller/README.md) · [冷塔](cooling-tower/README.md) · [散热场坪](cooling-yard/README.md) · [干冷](dry-cooler/README.md) · [排热](heat-rejection/README.md) · [管道风机](inline-fan/README.md) · [屋面空调](roof-ac/README.md) · [壁挂空调](wall-ac/README.md) · [外墙风口](wall-vent/README.md) |
| 供配电 | [箱变](compact-substation/README.md) · [双路](dual-feed/README.md) · [低压配电柜](lv-switchgear/README.md) · [模块化 UPS 主机柜](modular-ups/README.md) · [同源](shared-source/README.md) · [备电](standby-power/README.md) · [UPS 电池柜](ups-battery/README.md) · [旁路](ups-bypass/README.md) |
| 园区与室外设备 | [寻址](asset-locator/README.md) · [入线](cable-entry/README.md) · [园区主入口](campus-entrance/README.md) · [层见](campus-section/README.md) · [机房楼](data-center-building/README.md) · [充电桩](ev-charger/README.md) · [园区景观喷泉](fountain/README.md) · [园区绿化带](greenbelt/README.md) · [围界](perimeter-fence/README.md) · [路侧](roadside/README.md) · [光伏车棚](solar-carport/README.md) · [井下](utility-cut/README.md) · [导向](wayfinding/README.md) · [车挡](wheel-stop/README.md) |
| 检修与周转 | [设备运输箱](flight-case/README.md) · [围板箱](pallet-collar/README.md) · [检修围挡](service-barrier/README.md) · [检修推车](service-cart/README.md) · [工具柜](tool-cabinet/README.md) · [检修工作台](workbench/README.md) |
| 进场与搬运 | [货梯](freight-lift/README.md) · [托运](pallet-jack/README.md) · [设备卷帘门](rolling-shutter/README.md) · [进场](site-access/README.md) · [尾板](tail-lift/README.md) · [截水](trench-drain/README.md) |
| 沉浸式体验 | [错山](fold-stage/README.md) · [檐下频率](rain-index/README.md) |

## 收录作品

开发和重建模型使用 Node.js 24。以下命令及各作品说明中的命令默认从仓库根目录执行，依赖安装见[贡献指南](../CONTRIBUTING.md#验证与提交)。

每件作品放在 `designs/<id>/`，目录名使用简短的英文或拼音。提供独立页面 `index.html`、收录资料 `design.ts` 和一份 `README.md`。说明开头链接到 `https://zzugbb.github.io/Goldfleck/designs/<id>/`，正文介绍体验方法、复用要点和必要的来源。新增、改名或调整分类后，运行 `npm run index` 更新上表。

```ts
import type { DesignMeta } from '../types'

export default {
  title: '唱片播放器',
  category: 'experience',
  scene: '音乐播放',
  caption: '沿唱片刻度拖动，试听选中的乐段',
  kind: 'component',
  styleFamilies: ['object'],
  styles: ['唱机转盘', '金属刻度'],
  keywords: ['进度条', '唱片', 'player'],
} satisfies DesignMeta
```

- 按用户的主要任务选一个 [`category`](types.ts)。`scene` 写具体任务，如「游戏提示音编排」。拓扑与数字孪生作品再选一个 `topologyScene`，如机房制冷选 `room-cooling`、室外冷却机组选 `hvac`。
- `caption` 简述值得体验的操作，`keywords` 补充型号和同义词。作品有英文名时登记 `englishTitle`。
- `kind` 选 `page` 或 `component`。用 `styles` 写具体视觉特征，`styleFamilies` 和 `interactionPatterns` 使用[公共词表](types.ts)。
- 用 `related` 指向一两件相关作品，写清对照理由，也检查是否有其他作品可以链接回来。

### 收录和更新时间

构建时从 Git 历史提取作品目录下 `design.ts` 首次添加的时间，以作品页面、交互代码、模型和素材的最后一次提交作为内容更新时间。按北京时间显示日期。修改收录资料、说明、测试、封面和公共样式不会刷新作品时间。一次提交只批量更改多个作品的 HTML 或 CSS 时，按统一页面维护处理。新作品提交后重新构建即可参与时间排序，无需填写日期。浅克隆或源码压缩包缺少完整历史，目录会隐藏时间排序。

### 登记可下载的模型

在作品 README 中写明下载内容、单位、朝向、原点、必需扩展和许可。加载与解压步骤可链接到[复用指南](../docs/model-reuse.md)。预览与下载包含的素材不同时，写清差异。混合场景请分别列出原创构件与第三方资源的来源和许可，参见[《风液机房》](hybrid-room/README.md#模型复用)。

在 `modelAsset` 中用 `anchor` 指向下载区，`contents` 概括下载内容并参与搜索，`form` 登记模型形态。所有文件形态一致时，直接填 `unit`（独立设备）、`part`（零部件）或 `scene`（组合场景）。混合提供整机和部件时，按源文件名逐项登记，参见[机房精密空调](precision-ac/design.ts)。

用 `<a href="./fan.glb" download="ec-fan.glb">` 提供下载。链接文字写清部件名称，必要时用 `data-terms="离心风机 EC风机"` 补充检索词。构建时会索引两个文件名和中文名，读取文件大小、动画与默认场景的三角面数，目录无需请求模型。不同作品可以使用相同文件名。

网格规模优先识别同目录下的版本对，如 `tree-lite.glb` 和 `tree.glb` 分别归为轻量和精细。其余文件按默认场景实例化后的三角面数划分，5 万及以下为轻量，超过 25 万为精细，中间为常规。此项只表示网格规模，不能据此判断尺寸精度或渲染帧率。

## 作品页的返回入口

顶栏链接使用共享的 `gallery-return` 类。从目录进入时，返回链接会恢复筛选和原卡片位置。作品样式可调整链接的位置、字体和颜色，共享样式负责点击高度和交互反馈。

```html
<a class="gallery-return" href="../../" aria-label="返回目录"><span aria-hidden="true">←</span> 返回目录</a>
```

## 封面和模型

字体、配色、布局和交互样式保留在作品目录内。封面使用作品实景，优先截取最能体现交互效果的画面。

本地预览时，缺少缩略图的作品会在目录中显示原图 `cover.jpg`。正式收录时，须同时提交原图和缩略图 `cover-small.webp`，CI 会检查缩略图的格式和尺寸。

新增或更换封面后，在已安装 Pillow 的 Python 环境中运行 `python3 scripts/make-cover-previews.py --work <id>` 生成缩略图。省略 `--work` 可重新生成全部缩略图。

GLB 导出后可在仓库根目录运行 `node scripts/pack-glb.mjs designs/<id>/<model>.glb`。脚本合并字节与读取参数一致的数据，保留网格、贴图、动画和节点配置，生成更小的文件时才替换原路径。也可以在输入路径后指定输出路径以便对照。

引用资料请附来源。使用第三方素材时写明作者、来源、许可、署名和改动，参见[素材与授权](../ASSETS.md)和[《液架》署名示例](liquid-rack/README.md#署名与许可)。测试与提交见[贡献指南](../CONTRIBUTING.md)。
