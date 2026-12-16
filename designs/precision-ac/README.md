# 机房精密空调 · Precision Air Handler

[打开作品](https://zzugbb.github.io/Goldfleck/designs/precision-ac/)

在[风液机房](../hybrid-room/README.md)中为冷通道布置上送风设备时，可以在这里单独看回风门、过滤器、冷冻水盘管与离心风机的装配关系，检查抽芯时对通道的占用。冷凝水出口之后的排水路径见[水封](../water-seal/README.md)。

## 交互

- 打开页面时回风门已开，滤芯停在检修位。点百叶门、拖动滑块或选择「合门」「开门」「抽出」。先绕左侧三组共轴铰链开到 90°，再沿 +Z 抽出 230 mm。反向时先退回滤芯。开启减少动态效果时直接切换。
- 「侧剖」移去右侧、前上部盖板和控制单元。「风路」回到合门状态，再移去部分隔板和水路组件，显示下回风、过滤、盘管换热、后腔上行、离心送风和机顶风道的相对位置。橙色和蓝色箭头仅表示方向。
- 「净空」俯看机前。可把通道调至 500–1500 mm。以 Z = 425 mm 为起点，计算锁头、门边及滤芯提手的最远投影，向上取整到毫米。通道不够时仍可演示，橙线显示超出量。门全开占 794 mm，全程最大值为 795 mm（远端外角在约 89.43° 时最靠前）。默认通道 1000 mm，门全开剩 206 mm。只计模型几何，不含人员、工具、抽离后的搬运或安全余量。
- 点清单或可见部件看特写。可翻面。「俯看滤材」移去滤芯顶盖，显示四道 V 形折叠滤材。「查看铜管」暂时隐藏翅片，保留两排铜管和 18 处回弯，可翻面核对。离心风机另有手动启动的叶轮慢转与暂停。返回时保留原视图模式。拖动旋转，右键拖动平移，滚轮缩放。触控支持单指旋转和双指缩放、平移。聚焦画布后可用方向键、加减键及 Home。归位恢复默认检修位。

## 米制 GLB

原创整机、独立构件模型及内嵌动画采用 [Apache-2.0](../../LICENSE)。

整机以底座中心为原点，+Y 向上，+Z 朝检修面，+X 朝正视者右侧。底脚落地 Y = 0。下表使用毫米，尺寸按宽 × 深 × 高排列。把拆件根节点平移至表中装配点即可复位，无需旋转。盘管、水路和接水盘保留机身基准，便于成组拼装。

| 文件 | 尺寸 | 装配点 XYZ | 主要节点与用途 |
| --- | --- | --- | --- |
| [precision-ac.glb](precision-ac.glb) | 1080 × 850 × 2000 | 0, 0, 0 | PrecisionAC，初始闭合。Door、Hinges、Control、Shell、RightCover、Chassis、Partitions、Fascia 可单独定位 |
| [filter.glb](filter.glb) | 740 × 300 × 600 | −95, 450, 64 | Filter，FilterLid 为可隐藏顶盖，四道 V 形折叠滤材、框架、密封条、拉手、底部滑条 |
| [coil.glb](coil.glb) | 790.2 × 157.7 × 606 | 0, 0, 0 | Coil，双排铜管及端部回弯，FinPack 包含 98 片穿孔翅片 |
| [ec-fan.glb](ec-fan.glb) | 604 × 604 × 383.5 | −75, 1290, −62 | Fan，基准在底板中心。Impeller 为九叶叶轮，Spider 为固定支架与驱动 |
| [drain-pan.glb](drain-pan.glb) | 860 × 339 × 66 | 0, 0, 0 | Tray，承托、折边、向右降低 12 mm 的盘底和出水短管，低端与出水孔下沿齐平 |
| [water-set.glb](water-set.glb) | 212 × 267 × 714 | 0, 0, 0 | Water，Supply、Return、阀柄、活接、管夹和独立排水接管 |
| [duct-cuff.glb](duct-cuff.glb) | 648 × 488 × 160 | 0, 1840, 0 | Cuff，上下法兰、织物和压条 |

- 机身高 1840 mm。中心净风口 580 × 420 mm。上接既有风管时可隐藏 Cuff 与 RoofFixings，在机顶对接。保留软接时改接 Y = 2000 mm。场地的 55 mm 底台由机房提供。
- 右侧冷凝水口中心为 (522, 405, 110)，净孔 28 mm。右侧 QF-25 进线预留孔中心为 (538, 1420, 299)，以塞盖封闭。冷冻水供回口分别为 (522, 490, −36) 和 (522, 1012, −36)，管外径 40 mm，面向 +X。下供上回是本作的独立布置，与《风液机房》的示意外管位置不同，复用时需重新对接。
- 整机含 FilterAccess 五秒检修动画和 ImpellerStudy 四秒慢转动画。独立风机也含后者。两段分别用于观察装配与叶轮，不表示设备操作程序。温湿度、风量条、转速和编号为静态样例或观察速度。仅示意外部水路、接管与控制线束，未还原阀芯、电控箱内部或管内流动，未做流体、热工、承载和安全校核。

## 参考与来源

- [Vertiv Liebert PEX+ 冷冻水型技术手册](https://www.vertiv.com/49218a/globalassets/products/thermal-management/room-cooling/liebert-pex/liebert-pexcw-technical-manual.pdf#page=42)的气流布置图、EC 风机与水管示意，以及[原厂产品照片](https://www.vertiv.com/en-asia/products-catalog/thermal-management/room-cooling/liebert.pex/)用于理解机身分区、百叶回风面与上送风关系。
- [Vertiv Liebert CW 系统设计手册](https://www.vertiv.com/globalassets/products/thermal-management/room-cooling/liebert-cw-system-design-manual_00.pdf#page=8)用于对照过滤、盘管和风机的相对顺序。机内风机架、静压箱、翅片间距、检修行程和接口均为独立设计，未按特定厂商型号复刻。
- 场地布置参考园区样板的 `room-02-air` 机位、顶部送风、冷凝水出口和 QF-25 回路。模型、程序纹理、仪表字形与图标均在仓库内生成，复用本仓库金属件导出、紧固件与铭牌绘制方法。未使用外部模型、贴图、商标或原厂图片。

## 生成与验证

```sh
node designs/precision-ac/model.mjs
node --experimental-transform-types --test designs/precision-ac/ac.test.mjs
```

文件内嵌贴图。导入器需支持 `EXT_mesh_gpu_instancing` 和 `EXT_meshopt_compression`，详见[导入兼容性](../../docs/model-reuse.md#导入兼容性)。页面只加载整机，特写沿用同一组节点。灯光、地面、风向箭头和净空线由页面生成。
