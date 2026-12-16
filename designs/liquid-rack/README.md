# 液架 · GB300 NVL72 液冷机柜

[打开作品](https://zzugbb.github.io/Goldfleck/designs/liquid-rack/)

[下载整柜 GLB](rack.glb)。模型取自 NVIDIA Corporation 发布的 **GB300** SimReady 资产，型号字段为 Grace Blackwell 300 NVL72。碎金将原始 USD 几何转换为 GLB，供浏览器预览，以及在其他三维场景中复用。[NVIDIA 原始资产](https://huggingface.co/datasets/nvidia/simready-dsx/tree/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300)

GLB 采用米制，Y 轴向上，机柜正面朝 +Z，原点在完整模型包围盒的底面中心。文件保留原资产默认可见的外部设备几何与材质，以及两个供回液空节点。整机内部的高细节 CAD 可以在官方 OpenUSD 中加载对应层。

## 署名与许可

原始模型作者为 **NVIDIA Corporation**。`gb300.usda` 将该资产的许可证标为 **CC BY 4.0**。再发布网页用模型时，请注明模型名称、作者、来源、许可和所做的改动。例如可写「GB300，由 NVIDIA Corporation 发布；碎金转换为 GLB」。[原始模型与作者字段](https://huggingface.co/datasets/nvidia/simready-dsx/blob/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/gb300.usda) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## 在三维场景中复用

按机柜本体做排布时，上游设备属性给出的宽、深、高分别为 **600 × 1200 × 2300 mm**。计算模型外侧附件所占的空间时，上游给出的完整几何包围盒为 **656.9 × 1622.3 × 2446.2 mm**。维护净距（900 mm）和安装净距（1200 mm）在源文件中单独列出。[NVIDIA 设备属性](https://huggingface.co/datasets/nvidia/simready-dsx/blob/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/layers/GB300_Properties.usda)

查找原资产中的供回液位置时，可使用 `/GB300/ConnectionPoints/` 下的语义节点。原 USD 每单位为 1 米，Z 轴朝上，以下是原场景坐标。两处接口均标为液冷系统的快接点。[NVIDIA 连接点图层](https://huggingface.co/datasets/nvidia/simready-dsx/blob/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/layers/GB300_ConnectionPoints.usd)

这份 SimReady 资产在柜顶附近标注供回液连接点。NVIDIA 硬件指南的后部组件图也展示了柜底 FD83 接头，GB300 平台有顶部和底部馈液的配置。场景需按部署现场的对应版本定位管线。[NVIDIA 硬件图册](https://docs.nvidia.com/dgx/dgxgb200-user-guide/hardware.html#rack-configuration) · [Lenovo 产品指南的两种馈液配置](https://lenovopress.lenovo.com/lp2357-lenovo-nvidia-gb300-nvl72-rack-scale-ai#water-connections)

| 原 USD 节点 | 用途 | X（m） | Y（m） | Z（m） |
| --- | --- | ---: | ---: | ---: |
| `spt_liq_supply` | 供液 | −0.59591 | −0.11137 | 2.27872 |
| `spt_liq_return` | 回液 | −0.59591 | +0.11126 | 2.27872 |

## 正面机位对照

此表采用 NVIDIA Mission Control 的 48U GB200/GB300 机位编号，从柜顶向下读。两个计算托盘组共 18 层，中间为 9 层 NVLink 交换托盘。第 44–45 U 为柜顶带外管理设备。[NVIDIA 48U 机位参考表](https://docs.nvidia.com/mission-control/docs/rack-bring-up-install/latest/config-for-provisioning/manual-addition-gb200-rack-entries.html#rack-position-reference-for-a-gb200-gb300-rack) · [DGX GB 机柜硬件指南](https://docs.nvidia.com/dgx/dgxgb200-user-guide/hardware.html)

预览中的 A–F 锚定于 SimReady 的设备装配体。点击部件行定位对应区段，再打开近景查看面板。GTC 实拍的左柜是 DGX GB300，右柜是 DGX GB200。两柜的金属面板在不同入射角下呈现冷暖反光。SimReady 的 D 段右侧为连续面板，计算托盘则包含密集孔阵。网页通过侧向补光表现现有几何的凹凸与金属反光。[NVIDIA 正面配置图](https://docs.nvidia.com/dgx/dgxgb200-user-guide/_images/hardware-rack-configuration-gb300.png) · [GTC 展示机照片](https://www.glennklockwood.com/garden/processors/b300)

背面显示后罩总成时可核对后护罩和电源线理线架。液冷近景默认移开后罩，供液与回液接头都能直接查看，后罩可单独恢复。隐藏总成后可辨认中段线缆盒、两侧液冷歧管和中央供电母排。[NVIDIA 背面分解图](https://docs.nvidia.com/dgx/dgxgb200-user-guide/_images/hardware-rack-rear-gb300.png)

| 标记 | 机位 | 设备 |
| --- | --- | --- |
| | U46–48 | 基础设施预留 |
| A | U44–45 | 柜顶带外管理交换机 × 2 |
| | U43 | 基础设施 |
| B | U39–42 | 上部电源层架 × 4 |
| | U38 | 空位 |
| C | U28–37 | 上部计算托盘 × 10 |
| D | U19–27 | NVLink 交换托盘 × 9 |
| E | U11–18 | 下部计算托盘 × 8 |
| | U10 | 空位 |
| F | U06–09 | 下部电源层架 × 4 |
| | U01–05 | 基础设施预留 |

## 原始 USD

下载下列文件并保留相对目录，随后在 OpenUSD 或 Blender 中打开 `gb300.usda`。入口默认启用 `/GB300/external`；需要查看内部几何时，可在 USD 场景中启用 `/GB300/internal`。

| 文件 | 用途 |
| --- | --- |
| [gb300.usda](https://huggingface.co/datasets/nvidia/simready-dsx/resolve/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/gb300.usda) | 场景入口、单位和作者信息 |
| [layers/GB300_Properties.usda](https://huggingface.co/datasets/nvidia/simready-dsx/resolve/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/layers/GB300_Properties.usda) | 型号、设备尺寸、设施属性 |
| [layers/GB300_ConnectionPoints.usd](https://huggingface.co/datasets/nvidia/simready-dsx/resolve/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/layers/GB300_ConnectionPoints.usd) | 供回液、进排风和电气连接点 |
| [payloads/external.usd](https://huggingface.co/datasets/nvidia/simready-dsx/resolve/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/payloads/external.usd) | 外部几何 |
| [payloads/internal.usd](https://huggingface.co/datasets/nvidia/simready-dsx/resolve/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300/simready_usd/payloads/internal.usd) | 内部几何 |

## 重新转换

将上面的入口文件、`layers/` 和 `payloads/external.usd` 保存到同一个原始模型目录。从仓库根目录使用 Blender 5.2 运行。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python designs/liquid-rack/convert_model.py -- /path/to/gb300.usda /tmp/gb300-export.glb --meshopt
node scripts/pack-glb.mjs /tmp/gb300-export.glb designs/liquid-rack/rack.glb
```

发布模型使用 [Meshopt 压缩](../../docs/model-reuse.md#解压-meshopt)。模型仍保留全部三角面、顶点、法线、层级、材质和连接点。单独运行 Blender 转换并省略 `--meshopt` 可得到不带 Meshopt 扩展的 GLB。完整下载内部图层后，添加 `--include-internal` 可将该层一并导出。

机械分解图和 48U 槽位表用于识别组件。本文件的外观几何来自固定版本的 NVIDIA CAD 衍生资产。[NVIDIA SimReady 资产制作说明](https://docs.omniverse.nvidia.com/dsx/latest/simready-assets.html) · [OCP MGX 机架与托盘规格](https://www.opencompute.org/documents/mgx-accelerated-computing-rack-and-trays-specification-1-1-pdf-1/)
