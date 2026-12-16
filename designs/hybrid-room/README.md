# 风液机房

[打开作品](https://zzugbb.github.io/Goldfleck/designs/hybrid-room/)

这件作品用于核对风液混合机房里的设备布置和管线连接。整房视角固定空间参照，切换液冷、送回风或桥架可逐路查看。点选设备编号或设备列表会同步定位，并保留当前视角和图层。俯视适合对照柜列、通道和出房位置。

## 样板布局

- 房间 12.6 × 9.6 × 4.0 m。四台 NVIDIA DGX GB300 NVL72 与两台风冷网络柜前对前，中央冷通道最窄约 2.04 m，两侧为开放回风区。右侧通道连接冷通道、两侧回风区和设备检修面。选中单台设备时可追踪该设备的分支，在斜视中可围绕设备继续放大。
- Vertiv CoolChip XDU2300 顶出管版靠后墙布置。设施侧供回水就近穿墙，柜侧双管沿两列柜后并联分配。CDU 顶部的四个法兰与机柜顶进式供回接口沿用原厂坐标，外接法兰和软管端头沿用《供回》的几何和从原厂模型量取的法兰贴合位置。设施水和柜侧立管各有一对外接隔离阀。A 列从共用干管三通分支，去 B 列的干管经弯头连续转入列后，列尾焊接封头。选中液冷柜可以追踪至 CDU 的共用段和该柜支管。放大时图层颜色减淡，可辨认金属、垫圈和软管。
- 水冷盘管型精密空调从顶部接矩形风道，由六个风口朝中央冷通道送风。两排各柜从柜前进风，柜后汇入开放回风区，再回到空调正面下部进风面。空调在右下侧接独立冷冻水管，样板采用上供下回、近高远低的布置。两侧都有螺纹活接和隔离阀，供水支路有 Y 型过滤器。外接管套保温，用各自的落地管夹支承，沿右侧走到后墙套管。
- 配电与网络分别走两座高位梯式桥架。切换「桥架走线」并选中 GB300，可从柜前追踪 U37 和 U45 的示例光纤如何沿理线架接入网络桥架，从柜后看 U39–42、U6–9 两组共八根交流尾线接入配电桥架。机柜侧接口沿用《接线簿》的原厂坐标。端口样例、外部路径和柜顶理线架为样板布置。 [NVIDIA 托盘接口示意](https://docs.nvidia.com/pdf/dgx-spod-gb300-ra.pdf#page=9) · [NVIDIA 层架供电说明](https://docs.nvidia.com/dgx/dgxgb200-user-guide/hardware.html#power-shelves)
- CDU 的主电源线沿带吊架的支桥架走到柜顶，再接入《供回》同一处后顶板开口。进线密封件和外部路径为样板做法。
- A3、B3 以拆门状态展示标准 19 英寸安装面和折边冲孔立柱。各有两台按 SN4700 前后面板建模的 1U 交换机。柜前每台示例接两根光纤，经竖向理线槽汇入柜顶进线。柜后可看见六只风扇和两只电源模块，其中一只接入样板 PDU。选中网络柜后可在模型上切换「柜前」「柜后」近景。

## 参考资料

- 前对前的冷热通道布置，以及高位送风口对准冷通道的关系。 [ENERGY STAR 冷热通道说明](https://www.energystar.gov/products/data_center_equipment/16-more-ways-cut-energy-waste-data-center/move-hot-aislecold-aisle-layout) · [美国能源部数据中心设计指南](https://www.energy.gov/sites/default/files/2024-07/best-practice-guide-data-center-design.pdf#page=21)
- 液对液 CDU 分为设施水侧和设备冷却液侧，两侧经换热器传热。 [Vertiv CDU 架构说明](https://www.vertiv.com/en-emea/about/news-and-insights/articles/educational-articles/evaluating-coolant-distribution-unit-cdu-architectures-advantages-considerations-and-best-use-cases/) · [XDU2300 原厂管路图](https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=72) · [CoolChip CDU 2300 产品资料](https://www.vertiv.com/en-us/products-catalog/thermal-management/high-density-solutions/vertiv-coolchip-cdu-2300/)
- 上送风冷冻水机型的顶部风道、侧板接管和冷冻水阀件。裸管外径取手册表 4-7 中的 42 mm，柜壳尺寸、接管标高与走管仍为机房样板。 [Vertiv 接管图 4-16](https://www.vertiv.com/globalassets/products/thermal-management/room-cooling/liebert-pex/liebert-pexcw-technical-manual.pdf#page=40) · [Vertiv 阀件系统图 4-2](https://www.vertiv.com/49218a/globalassets/products/thermal-management/room-cooling/liebert-pex/liebert-pexcw-technical-manual.pdf#page=28) · [STULZ CyberAir 3PRO CW](https://www.stulz.com/en-uk/products/detail/cyberair-3pro-cw/)
- 网络柜安装宽度、四柱布置，以及交换机正面两排 32 个 QSFP-DD、背面风扇和双电源的排列。 [Rittal VX IT 柜体尺寸](https://www.rittal.com/imf/none/3_9129/5333816_Tekniset_yksityiskohdat_EN/#page=1) · [NVIDIA SN4700 正反面资料](https://networking-docs.nvidia.com/sn4000hw/introduction) · [NVIDIA SN4700 机身规格](https://networking-docs.nvidia.com/sn4000hw/specifications)

## 模型复用

整房模型中的原创围护结构、风冷网络柜、空调及管线采用 [Apache-2.0](../../LICENSE)。NVIDIA 机柜与 Vertiv CDU 沿用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，再发布整房时请同时保留下方两项署名和改动说明。

下载的米制 GLB 包含围护、风冷网络柜、空调及各管线的样板几何，以及《液架》与《供回》沿用的 NVIDIA 机柜和 Vertiv CDU。四台 GB300 共享概览几何，各自带有一组柜前网络和柜后交流尾线。网页近景按需加载保留原厂几何的柜前端口，或《供回》的柜顶、接头和后部。进入柜后时移除遮住线束的护罩。供电、网络、外接管径与气流为样板数据，适用于布置与界面验证。

轴向为 Y 朝上、Z 为进深。各设备底面中心使用 `Device_*` 节点，下面的 `CAD_*` 节点保留原厂设备。水路、送风管和桥架各有独立组。运行 `node designs/hybrid-room/build-model.mjs` 可重建整房 GLB，运行 `node designs/cdu-loop/build-rack-overview.mjs --front-wiring` 可重建柜前近景。

整房 GLB 使用 [Meshopt 压缩](../../docs/model-reuse.md#解压-meshopt)。重建后可合并重复的几何缓冲区，保留设备分组、端口位置和原有网格。

```sh
node scripts/pack-glb.mjs designs/hybrid-room/room.glb
node scripts/pack-glb.mjs designs/hybrid-room/rack-wiring-inspection.glb
```

- DGX GB300 NVL72 © NVIDIA Corporation，CC BY 4.0。[《液架》固定版本与模型说明](../liquid-rack/README.md)
- XDU2300 Top © Vertiv，版本 `2026.10.14_02`，CC BY 4.0。[《供回》模型与接口说明](../cdu-loop/README.md) · [原厂固定版本 USD](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top)
