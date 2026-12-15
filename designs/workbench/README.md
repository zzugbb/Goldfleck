# 检修工作台 · Service Workbench

[打开作品](https://zzugbb.github.io/Goldfleck/designs/workbench/)

给数据中心运维支持区、备件间或设备维修区布置工位。可从工位总览检查装配，也可在同一个模型上试两件事：上盖能否绕开料盒，推车停下后抽屉还能拉出多远。

![工作台实景](./cover.jpg)

## 试用

- **工位总览**　拖动旋转，滚轮缩放，右键或 Shift 加拖动平移。触屏单指旋转、双指缩放和平移。画布聚焦后可用方向键、加减键和 Home。点实物、编号或清单进入特写，归位先回到进入特写前的角度，再按一次回到初始视角。手机从清单进入后可返回原选项。
- **抽屉和灯**　三层独立抽屉，换层时先收回上一层。外轨固定，抽屉和内轨同行，中轨走一半。点 04 调灯具俯仰和开关。05 转到背面，可看进线口、线槽和灯线的固定位置。
- **机箱检修**　机箱置于 3 mm 垫面。拆盖时扣手随盖板前 12 mm 的后移翻起，后移满 22 mm 再抬升，合盖时反向收回。原位时盖板后缘与料盒水平投影重叠 32 mm，上抬 149 mm 触底。移动机箱会合盖。前移 32 mm 时按相切停住，33 mm 时有 1 mm 水平净距。前移 60 mm 后净距 28 mm，机身距台前沿 50 mm，可演示抬升 260 mm。上盖停在空中是拆解展示状态。
- **推车停靠**　按需加载本仓库的[检修推车](../service-cart/README.md)，横向偏置 −65 mm，可沿台沿法向移动。距台前沿指台边与上盘近侧外缘的水平距离，高差按上盘中央承物面计算。拉手在收回时距台沿 4 mm。用实际网格筛出与拉手对齐的近侧立柱，按整毫米向下取允许行程。距离 180 mm 时最多拉出 186 mm，余约 0.6 mm。距离达到 502 mm 时可拉满 508 mm。退开推车会恢复先前请求的行程。

这些数值限于页面中的方位和样板。未计算操作人员、载荷、倾覆、附加线束、制造公差或动态冲击。台垫接地、插座、柜锁、轴套及机箱内部用于展示外观和空间关系，不提供电气、ESD、照明或承载认证，也不作为施工和维修依据。

## 复用与坐标

Mirage 的一层运维支持区登记了一处长 4.5 m、深 1.1 m、台高 0.92 m 的检修台。本作独立设计为 1.5 m 单段，可让三段沿长边并排。局部 X 对齐长边，三段中心可取 −1.5、0、1.5 m。台面 1500 × 1000 × 40 mm，台面高 920 mm，带后槽的收拢深度 1064 mm。以台前沿对齐预留区前沿，后方余 36 mm，现场仍需另核插头和弯线空间。仅参考该项目的登记尺寸，未使用其模型或代码。

七份 GLB 都是米制，Y 向上，+Z 面向操作者，正面看 +X 向右。完整工位以台面中心在地面的投影为原点。基础台、柜、灯、挂板保留同一装配坐标，四件放在相同世界变换即可复原整台。独立料盒和机箱使用各自的放置基准。导出状态为抽屉收回、灯具水平、上盖关闭。运动由页面驱动，下载件保留节点和内嵌材质，不带页面标注、地面阴影或动画轨道。

| 文件 | 字节 | 主要节点和放置方法 |
| --- | ---: | --- |
| [workbench.glb](./workbench.glb) | 2,285,316 | WORKBENCH，包括以下四个总成，不含机箱和推车 |
| [base.glb](./base.glb) | 894,472 | BASE，包括 FRAME、WORKTOP、POWER，含层板、调平脚、台垫、接地线和供电横梁 |
| [drawers.glb](./drawers.glb) | 530,068 | CABINET，中心 X = 0.394 m。DRAWER_0 至 2 从上到下沿 +Z 移动 0–0.508 m，RUNNER 同编号走半程 |
| [light.glb](./light.glb) | 280,464 | LIGHT，含双悬臂、三只 CABLE_SADDLE 线夹、LAMP_LEAD 灯线和端座。BEAM 绕局部 X 轴转动 ±35°，轴心 Y = 1.690、Z = −0.040 m |
| [pegboard.glb](./pegboard.glb) | 677,120 | PEGBOARD，包括 363 个实孔、挂钩、挂轨、六只带标签槽的料盒、三把螺丝刀及四把扳手。盒内件跟随对应 BIN |
| [bin.glb](./bin.glb) | 73,276 | 单只橙色空盒，原点在底面前沿中点。下排 X = −0.494、−0.342、−0.190 m，Y = 1.160 m，上排加 0.152 m，两排 Z = −0.240 m |
| [chassis.glb](./chassis.glb) | 615,816 | CASE，原点为底面中心，壳体 440 × 640 × 88 mm，另有侧面紧固件与顶部扣手。初始位置 (−0.282, 0.923, 0.070) m，COVER 先沿 −Z 再沿 +Y，子节点 LATCH 绕局部 X 轴转至 −62°。REAR_IO 为后面板总成 |

## 资料与制作

- [Treston Workshop 工位](https://www.treston.com/workbenches/industrial-heavy-workbenches/workshop-complete/workshop-workstation-1-heavy-duty-bench)及 [Deltacab 工位案例](https://www.treston.com/about-us/customer-stories/deltacab-turns-treston-transforming-workspaces-optimal-performance)用于核对悬柜、挂板、工具与照明布局。台深、台高、桦木层板和台垫按本场景设计。
- [Treston 冲孔板](https://www.treston.com/storage-systems/perforated-panels)参考 9 × 9 mm 方孔、38 mm 孔距。[NaturLite LED 1200](https://www.treston.com/lighting/treston-naturlite-led/treston-naturlite-led-1200)参考 1180 × 120 × 50 mm 灯体尺度。悬臂、转角、夹线和挂扣独立设计。
- [Accuride 目录 3832E](https://www.accuride.com/media/pdf/ac_ie_catalog_updated_rev-5_0625.pdf#page=19)参考 500 mm 轨长和 508 mm 行程。中轨按等比例伸缩表达，省略滚珠保持架等内部机构。
- [Dell PowerEdge R760 拆装演示](https://www.dell.com/support/resources/en-us/3dviewer/ic14000r760001208a/how-to-replace-the-system-board-on-a-poweredge-r760)参考上盖后移再上提的动作顺序。2U 样板尺寸、行程、扣手角度、内部件和背板接口布局为本作自定。

全部新增几何、表面纹理与标签用代码生成，封面取自发布构建截图。未引入第三方模型、照片或贴图。使用 Node.js 24 从仓库根目录运行 `node designs/workbench/model.mjs` 重建七件。按固定子装配与材质合并，重复件共用网格，使用仓库的 pack-glb 与 Meshopt 无损压缩并逐字节回验解压结果。加载器需支持 EXT_meshopt_compression。运行 `npm test` 复测尺寸、孔位、节点和运动边界。
