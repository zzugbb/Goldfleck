# UPS 电池柜

[打开作品](https://zzugbb.github.io/Goldfleck/designs/ups-battery/)

供配电辅助区的柜前巡检与备件定位样板。页面默认从右前方观察第 06 层，便于对照模块的前后位置、托架和打开的柜门。可和[《旁路》](../ups-bypass/README.md)的后备电源关系配合查看。

## 查看与操作

- 拖动旋转、滚轮缩放、右键平移。触控支持单指旋转和双指缩放、平移。键盘聚焦画布后可用方向键、加减键与 Home。归位恢复整柜视角并保留行程。
- 十层自下向上编号，初始展示第 06 层抽出 240 mm。点柜门开合，半开时点冲孔区也会操作柜门。通过层位菜单、柜内模块或右立柱层号选层。点已完全抽出的模块可看特写。
- 整柜换层时先收回当前模块，再抽出最后选定的一层。拖动滑块可中断换层并停在中间位置。合柜时先收模块再关门。系统开启减少动态效果时直接显示目标状态。
- 侧剖临时隐藏两侧封板。六个特写可分别看上部监控与线束、当前模块、双侧托架、模块后端与插座、门铰链和调平支脚。「后部盲插」自动展开到最大行程，用「看插座」「看插头」切换两端。铰链特写默认定位中部，也可在整柜上点选上、中、下三处铰链。
- 柜前净空使用固定俯视，绿色区域表示柜前预留进深，横线标出最远伸出位置和预留边界。测量沿 +Z，取合柜前沿、门扇实际顶点及模块拉手三者最前端。门板转至 90° 时比模块完全抽出后更靠前，因此继续抽拉时读数保持 936 mm。该读数只表示几何投影，不计人员、搬运设备或转身空间。

## 样板尺寸和坐标

Mirage A 栋二层供配电辅助区为电池柜列登记了 4.80 × 1.10 × 2.05 m 的布置范围，柜前预留 1.48 m。本作将宽度等分为八柜，单柜深度取 850 mm，未占满原场地深度。八柜列用来对照排布，未计相邻柜间施工间隙。没有移植或修改 Mirage 模型。

GLB 采用米制，+Y 向上，+Z 朝维护面。单柜和柜列以占地中心为原点，四脚落在 Y = 0。表中尺寸单位为毫米，顺序为宽、深、高。

| 文件 | 构件与装配基准 |
| --- | --- |
| [battery-cabinet.glb](battery-cabinet.glb) | 600 × 850 × 2050。默认合柜。Door 绕左侧竖轴 X = −288、Z = 398 旋转。Inspect06 动画前 1 秒开门，后 1 秒抽出第六层。 |
| [battery-bank.glb](battery-bank.glb) | 4800 × 850 × 2050，静态闭合。相邻柜中心距 600，共用实例，适合整列布置。需要独立开门时可排列八个整柜。 |
| [battery-module.glb](battery-module.glb) | 含侧螺钉、拉手及后端接口约 445 × 673 × 138.5。底面为 Y = 0，收回时端子孔口 Z = −328，拉手最前端 Z = 345。 |
| [carrier.glb](carrier.glb) | 左右折边托架、背板、导向销、动力与信号插座。含后耳宽 550 mm。Y = 0 为承托面，原点与模块重合，托架向下延伸 22 mm。 |
| [management.glb](management.glb) | 独立监控总成，以底面为基准，装回整柜时 Y = 1678。含显示窗、插头、线束、上部压盖与罩板。 |

模块与托架以柜体中心线定位。第 n 层在 Y = 155 + (n − 1) × 150 mm，分别对应 Module01…10 和 Carrier01…10。抽出沿 +Z 平移，托架固定。Frame、SidePanels、RearPanel、Door 与 Management 可分别隐藏。辅助量线、灯光和投影地面仅在页面中生成。

样板中，模块收回的最后 11 mm 由两根导向销先入孔，余下 9 mm 时两根动力针和十根信号针进入对应的铜衬孔。孔内留有展示间隙，未模拟触片弹性变形。

## 参考与范围

- [Delta UBH Gen3 产品图与尺寸表](https://www.deltapowersolutions.com/media/download/Leaflet_UPS-Battery_UBH3_light_en_0524.pdf)用于对照前维护布局和柜体尺度。[Vertiv HPL P1 资料](https://www.vertiv.com/498594/globalassets/products/critical-power/uninterruptible-power-supplies-ups/vertiv-hpl-p1/20240717_vertiv-hpl-p1-lithium-ion-battery-energy-storage-system-ds-en-emea-mka4l0ukhplp1lib-rev.1-07-2024-web.pdf)用于对照柜门、上部控制区与多层模块的外观关系。
- [Schneider Electric Galaxy 锂电柜收货与拆包说明](https://www.productinfo.schneider-electric.com/galaxyliion/990-6460-galaxy-lithium-ion-battery-cabinet-receiving-and-unpacking/English/990-6460C_EN.pdf)列有十模块等配置。[Galaxy VS 安装手册](https://www.productinfo.schneider-electric.com/galaxyvs_ul/990-91260_master-galaxy-vs-ups-with-internal-batteries-up-to-2-battery-strings/English/990-91260E_EN.pdf#page=56)用于对照层架支撑。后端对接关系参考[电池柜盲插结构公开资料](https://patents.google.com/patent/US20240405478A1)。
- [TE Connectivity Metrimate 连接器目录](https://www.te.com/content/dam/te-com/documents/appliances/global/metrimate-catalog.pdf#page=19)用于对照抽屉式盲插的导向销和面板安装方式。样板的针孔尺寸和行程独立设定。
- 柜体尺寸、门轴、层距、抽拉行程、接口分布和灯态均为独立样板设定。后部配电路径以封闭护罩表达，未展开内部电路、电芯、锁止及联锁。所有读数均为几何尺寸或静态图形，无实时电量、容量或续航推算。动画展示装配关系，不作为接线、带电操作、搬运或施工依据。
- 几何、程序纹理和铭牌均在仓库内生成，复用《屋面空调》的笔画字形和共用金属材质工具。未打包厂商图片、商标、模型或外部贴图。

## 生成与验证

在仓库根目录用 Node.js 24 运行以下命令。

```sh
node designs/ups-battery/model.mjs
node --experimental-transform-types --test designs/ups-battery/battery.test.mjs
```

导出复用紧固件实例，使用精确顶点索引、相同缓冲去重和 Meshopt 无损压缩，解码后与去重文件逐字节比较。五份文件均需加载器支持 `EXT_meshopt_compression` 和 `EXT_mesh_gpu_instancing`。页面只请求整柜。拆件从完成米制转换的节点提取，所有贴图内嵌。
