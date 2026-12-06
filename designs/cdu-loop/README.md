# 供回 · 冷板液冷回路

点击设备、管路或右侧回路按钮，可同时追踪供液和回液。设施水侧（FWS）在设施管网与 CDU 之间循环。设备冷却侧（TCS）经供回主管和 A、B 两条支路与 GB300 机柜相连。两侧通过 CDU 的换热器传热。

两回路的外部主管、管径过渡和分支为示例布置。CDU 使用 Vertiv 的 XDU2300 顶出管版，机柜使用《液架》的 NVIDIA GB300 资产。场景从原始模型的接口节点取实际连接坐标，机柜供回端从顶进版连接点向上接管。

## 模型来源

- **XDU2300 Top** 由 Vertiv 发布，资产版本 `2026.10.14_02`，许可为 CC BY 4.0。[固定版本 USD](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top)
- **DGX GB300 NVL72** 由 NVIDIA Corporation 发布，许可为 CC BY 4.0。[《液架》模型与坐标说明](../liquid-rack/README.md)
- 四个供回接口定义来自独立的 OpenUSD 连接点图层。[NVIDIA SimReady 的 CDU 接口说明](https://docs.omniverse.nvidia.com/dsx/latest/simready-assets.html#stage-5-connection-points)

`cdu.glb` 采用米制，Y 轴向上，正面朝 +Z，原点为柜底中心。四个顶部连接点的空节点分别为 `fws_supply`、`fws_return`、`tcs_supply` 和 `tcs_return`，供回口法兰朝 +Y。空节点保留原始名称、方向及系统元数据。模型保留了原厂外壳和内部图层的几何。页面以两个独立回路和流向说明呈现换热关系。

## 重新转换

下载固定版本的 `XDU2300_Top/simready_usd`，保留 `layers/`、`payloads/`、`materials/` 和 `textures/` 的相对目录。从仓库根目录使用支持 USD 与 Meshopt 的 Blender 运行。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python designs/cdu-loop/convert_model.py -- /path/to/XDU2300_Top_main.usd designs/cdu-loop/cdu.glb
```
