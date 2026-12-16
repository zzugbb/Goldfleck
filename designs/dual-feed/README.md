# 双路

[打开作品](https://zzugbb.github.io/Goldfleck/designs/dual-feed/)

机房配电支路失电后，先看整排机柜的影响范围，再追一台的余留输入。首屏为 A-01 支路失电演练。可恢复该支路，也可选中另一路切换演练。模型点位和右侧列表双向定位。俯视适合核对高位馈线与插接箱的归属，斜视适合检查落线和柜顶进线。选中机柜可切到「柜后」，直接核对两侧 PDU、设备电源插口和插接关系。

## 样板关系

| 机柜 | 供电输入 | A-01 失电 | A-02 失电 | B-01 失电 |
| --- | --- | --- | --- | --- |
| R01 计算柜 | A-01、B-01 | 仅 B 路 | 双路可用 | 仅 A 路 |
| R02 网络柜 | A-01 | 失电 | 单 A 路，状态不变 | 单 A 路，状态不变 |
| R03 计算柜 | A-02、B-01 | 双路可用 | 仅 B 路 | 仅 A 路 |

- 配电 A 的 A-01 和配电 B 的 B-01 分别通过高位插接母线和各自的插接箱送到机柜 PDU。A-02 从配电 A 单独走馈线接入 R03。路径一层层对应实体接点。两侧 PDU 采用后侧 0U 安装，柜内样板设备的电源线接到各自的 PDU，失电时对应 PDU 的显示变暗。
- 整排视图用断续标记表示失电路径，A、B 两路带电线路用不同颜色。选中机柜后，着色只追到给该柜供电的母线分支和 PDU。
- 演练范围从样板配电柜出线到机柜输入。状态按已建模的连接关系推导，上游独立性、容量及负荷由实际项目提供。

## 资料与模型

A/B 支路和后置 PDU 关系参考原厂单线图，铝壳母线、接缝和下挂插接箱参考公开产品图。配电柜、设备和房间均为参数建模的样板。 [Vertiv SmartRow 2 供电单线图](https://www.vertiv.com/49a44d/globalassets/shared/sr2n05020faa1-vertiv-smartrow-2-submittal-drawing-package.pdf#page=18) · [Eaton PowerWave 2 插接母线](https://www.eaton.com/ca/en-gb/catalog/low-voltage-power-distribution-controls-systems/eaton-pdi-busway.html) · [Starline 母线与插接箱](https://starlinepower.com/resources/track-busway)

后侧 0U 安装位置和理线方式参考公开机柜资料。 [Vertiv VR Rack 安装指南](https://www.vertiv.com/4a85f3/globalassets/shared/vertiv-vr-rack-user-guide-sl-11425.pdf#page=22) · [Dell 机柜理线实拍](https://dl.dell.com/manuals/common/poweredge-4220_white%20papers21_en-us.pdf#page=16)

配电场景的原创模型采用 [Apache-2.0](../../LICENSE)。

GLB 使用米制坐标。围护、配电柜、三台机柜、机柜 PDU、柜内电源线和三路配电各有命名节点，页面中的演练高亮单独渲染。运行 `node designs/dual-feed/build-model.mjs` 可从源码重建。
