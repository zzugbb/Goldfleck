# 风液机房

这件作品用于核对风液混合机房里的设备布置和管线连接。整房视角固定空间参照，切换液冷、送回风或桥架可逐路查看。点选设备编号或设备列表会同步定位，并保留当前视角和图层。俯视适合对照柜列、通道和出房位置。

## 样板布局

- 房间 12.6 × 9.6 × 4.0 m。四台液冷计算柜、两台风冷网络柜前对前，中央冷通道净宽 2.48 m，两侧为开放回风区。门设在后墙，右侧通道连接冷通道、两侧回风区和设备检修面。选中单台设备时，管线着色追踪到该设备实际接入的分支。
- CDU 靠后墙布置，设施侧供回水就近穿墙，柜侧成对管路沿两列柜后并联分配。选中液冷柜时，仍可看见到 CDU 的共用段和该柜支管。
- 水冷盘管型精密空调从顶部接矩形风道，由六个风口朝中央冷通道送风。两排各柜从柜前进风，柜后汇入开放回风区，再回到空调正面下部进风面。空调盘管从机身右下方接独立冷冻水供回管，贴右侧低位铺设，至后墙套管为止。气流箭头用于追踪方向。
- 配电与网络分别走两座高位梯式桥架，交叉处错标高，各有穿墙位置。示例画到墙外接口，可在实际项目中接续相应子系统。

## 参考资料

- 前对前的冷热通道布置，以及高位送风口对准冷通道的关系。 [ENERGY STAR 冷热通道说明](https://www.energystar.gov/products/data_center_equipment/16-more-ways-cut-energy-waste-data-center/move-hot-aislecold-aisle-layout) · [美国能源部数据中心设计指南](https://www.energy.gov/sites/default/files/2024-07/best-practice-guide-data-center-design.pdf#page=21)
- 液对液 CDU 分为设施水侧和设备冷却液侧，两侧经换热器传热。 [Vertiv CDU 架构说明](https://www.vertiv.com/en-emea/about/news-and-insights/articles/educational-articles/evaluating-coolant-distribution-unit-cdu-architectures-advantages-considerations-and-best-use-cases/) · [CoolChip CDU 2300 产品资料](https://www.vertiv.com/en-us/products-catalog/thermal-management/high-density-solutions/vertiv-coolchip-cdu-2300/)
- 上送风冷冻水机型的顶部风道和侧板接管。 [Vertiv Liebert PEX+ CW 技术手册](https://www.vertiv.com/globalassets/products/thermal-management/room-cooling/liebert-pex/liebert-pexcw-technical-manual.pdf#page=40) · [STULZ CyberAir 3PRO CW](https://www.stulz.com/en-uk/products/detail/cyberair-3pro-cw/)

## 模型复用

围护、机柜、CDU、空调及各管线为碎金原创样板模型。页面与下载使用同一个米制 GLB，机柜和设备的原点在底面中心，轴向为 Y 朝上、Z 为样板进深。各设备使用 `Device_*` 节点，水路、送风管和桥架各有独立组。运行 `node designs/hybrid-room/build-model.mjs` 可从参数和几何源码重建模型，需 Node.js 22.18 或更新版本。设备容量、管径和气流为样板数据，适用于布置与界面验证。
