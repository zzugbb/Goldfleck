# 供回 · 冷板液冷回路

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cdu-loop/)

点击设备、管路或右侧回路按钮，可同时追踪供液和回液。设施水侧（FWS）在设施管网与 CDU 之间循环。设备冷却侧（TCS）经供回主管和 A、B 两条支路与 GB300 机柜相连。两侧通过 CDU 的换热器传热。

两回路的外部主管、管径过渡和分支为示例布置。设施水与柜侧供回主管各有一对可见的隔离阀。阀体按同类沟槽蝶阀重建，点击阀体可追踪所属回路。[Vertiv 管路图](https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=72) · [Victaulic 蝶阀外观](https://assets.victaulic.com/assets/uploads/literature/08.20.pdf#page=1)CDU 使用 Vertiv 的 XDU2300 顶出管版，机柜使用《液架》的 NVIDIA GB300 资产。场景从原始模型的接口节点取实际连接坐标，机柜供回端从顶进版连接点向上接管。

在「顶部接口」切换回路时，镜头保留当前角度和倍率。FWS 选择突出设施水侧的两个法兰，A/B 柜选择突出两柜共用的 TCS 法兰，较高倍率跟随当前这对接口。总览按最前面的可见管路、管件或机柜响应点击。手机在模型下方显示当前回路的供回方向或接线两端。

## 机柜接管

选 A 柜或 B 柜后打开「机柜接管」，从机柜后上方查看供液入口和回液出口。可旋转、缩放，短引线指向两处接合位置。全景用方向标记追踪回路，管材在点选前后保留本色。

柜顶使用 NVIDIA 模型中 `spt_liq_supply` 和 `spt_liq_return` 两个锚点，保留柜侧原接头。外接软管和转接件按公开的顶进安装资料、厂商产品照片及机房实拍建模，属于示例外接方案。Lenovo 的顶进方案与 NVIDIA 原厂机柜的柜侧接头分别以各自资料为准。[Lenovo 顶进机柜资料](https://lenovopress.lenovo.com/lp2357-lenovo-nvidia-gb300-nvl72-rack-scale-ai#water-connections) · [Danfoss 软管及金属接头照片](https://assets.danfoss.com/documents/latest/599630/AD426643320679en-001001.pdf#page=5) · [Stäubli 机房连接实拍](https://www.staubli.com/global/de/fluid-connectors/success-story/coolit-electronics-cooling.html)

## CDU 接线

「CDU 接线」从后上方核对主电源 A、ETH A 和 SK11 的进线。主电源从后顶板入柜，接前顶盖下的电源箱。ETH A（屏蔽 Cat5e / RJ45）与 SK11（Modbus RTU / RS-485）位于后顶盖下。右栏列出柜内端点和示例柜外对端，并链接到所选线路的原厂接线图。[Vertiv 主电源路线，图 5.4](https://www.vertiv.com/49eab6/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=32) · [Vertiv 通信口位置，图 5.13](https://www.vertiv.com/49eab6/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=44)

三条外线使用原始后顶板上已有的通孔，穿线孔分配和柜外走向为本场景示例。原厂公开几何提供屋面与盲盖，盖下端子以手册标明。原始 `electrical_input` 节点位于前面板，是电气仿真挂点。公开机房现场照片用于比对外部走线观感。[机房布线场景照片](https://szfzsb.jiujiang.gov.cn/tzjj_233/zsxm/202602/t20260227_7172569.html)

## 模型来源

- **XDU2300 Top** 由 Vertiv 发布，资产版本 `2026.10.14_02`，许可为 CC BY 4.0。[固定版本 USD](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top)
- **DGX GB300 NVL72** 由 NVIDIA Corporation 发布，许可为 CC BY 4.0。[《液架》模型与坐标说明](../liquid-rack/README.md)
- 四个供回接口定义来自独立的 OpenUSD 连接点图层。[NVIDIA SimReady 的 CDU 接口说明](https://docs.omniverse.nvidia.com/dsx/latest/simready-assets.html#stage-5-connection-points)

`cdu.glb` 采用米制，Y 轴向上，正面朝 +Z，原点为柜底中心。四个顶部连接点的空节点分别为 `fws_supply`、`fws_return`、`tcs_supply` 和 `tcs_return`，供回口法兰朝 +Y。空节点保留原始名称、方向及系统元数据。模型保留了原厂外壳和内部图层的几何。页面以两个独立回路和流向说明呈现换热关系。

初次打开可先用二维图追踪回路。CDU 的单机、顶口和接线视图只需加载 CDU。整柜总览使用 `rack-overview.glb`，它由同一份 NVIDIA 模型减面生成，保留外形、材质及原厂供回液锚点。进入「机柜接管」时，按需加载 `rack-inspection.glb`，其中柜顶面、接头和近景可见的后部支撑件使用原厂几何，柜体其余部分使用概览精度。加载期间可继续观察轻量图形。

## 重新转换

下载固定版本的 `XDU2300_Top/simready_usd`，保留 `layers/`、`payloads/`、`materials/` 和 `textures/` 的相对目录。从仓库根目录使用支持 USD 与 Meshopt 的 Blender 运行。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python designs/cdu-loop/convert_model.py -- /path/to/XDU2300_Top_main.usd designs/cdu-loop/cdu.glb
node scripts/pack-glb.mjs designs/cdu-loop/cdu.glb
```

从完整机柜资产更新概览和接管近景时，安装仓库依赖后在根目录运行。

```sh
node designs/cdu-loop/build-rack-overview.mjs
node designs/cdu-loop/build-rack-overview.mjs --inspection
node scripts/pack-glb.mjs designs/cdu-loop/rack-inspection.glb
```
