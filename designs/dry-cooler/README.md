# 干冷 · Dry Cooler

[打开作品](https://zzugbb.github.io/Goldfleck/designs/dry-cooler/)

巡检单上写着「风机 2」，现场却有两台外观相同的风机。《干冷》用一台 Liebert DSO225A 演示怎样从部件编号找到实物。两根铜接管集中在长侧板的一端，转到机器背面仍可沿这个参照数出两台风机。

DSO225A 是一台低矮、顶出风的室外干式冷却器。泵送的水或乙二醇溶液在盘管内流动，空气从机底穿过翅片后向上排出。作品呈现外接管未安装的单机，CDU 水路是应用示例。同属干式冷却器的设备也有把盘管斜置成 V 形的布局，侧面外形随盘管布置而变。[Vertiv 结构和用途说明](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=7) · [Güntner V 型干冷器](https://guntner.com/products/dry-coolers/v-shape-vario-dc)

## 核对部件

| 巡检项 | 看哪里 | 如何辨认 |
| --- | --- | --- |
| FAN-01 · 风机 1 | 机顶，靠接管端 | 站在接管端，最近的风机 |
| FAN-02 · 风机 2 | 机顶，远离接管端 | 从接管端沿机身数，第二台风机 |
| IN · 回水入口 | 接管端相邻长侧板，上总管 | 接入设施回路后，CDU 的设施回水由此进入干冷器盘管 |
| OUT · 供水出口 | 接管端相邻长侧板，下总管 | 接入设施回路后，盘管中的水由此流出，送回 CDU |

点清单中的一行查看部件近景，也可以从模型点回相应巡检项。「机底」切换到两个进风窗口和支脚，「整机」回到全貌。手机上的「返回清单」将焦点送回当前行。风机编号是本作的巡检约定，两个接管的「供」「回」均以 CDU 为参照。设施回路沿用 Mirage 的 `src/hybrid-cooling.ts`，页面展示的是设备位置和水路关系。

## 模型依据

- 美国国家气象局伯灵顿办公室的现场设备照片提供了型号核对依据。第 1 页铭牌可读到 DSO225A 与两台风机，第 2 页可见同台设备的铝板外壳和凸起的钢丝护网。[美国政府采购公告原附件《Photos of Equipment》，第 1–2 页](https://sam.gov/api/prod/opps/v3/opportunities/resources/files/918600436b84447f8ad6e376e551302a/download#page=1)
- Vertiv 的 DPN000274 尺寸图将标准 -225 列在双风机组。机身长 2324 mm、宽 1107 mm，含标准支脚至护网顶高 1095 mm。模型采用四个等翼折角支脚，底面及吊装细节参考安装指南图 4.3。[机身尺寸与支脚图](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=52) · [安装指南图 4.3，PDF 第 25 页](https://www.vertiv.com/494987/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-user-manual.pdf#page=25)
- DPN000275 标出沿机身宽向伸出的两根铜接管，上总管为入口、下总管为出口，标准 -225 的外径均为 2⅛ 英寸，约 54 mm。模型呈现单体交付时旋压封闭的管端和照片可见的上管加注阀，回路说明对应安装后的流向。[接管图](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=65) · [原厂产品照片](https://www.vertiv.com/en-us/products-catalog/thermal-management/heat-rejection/liebert-outdoor-drycooler-7-525kw/) · [盘管规格](https://www.vertiv.com/globalassets/shared/liebert-outdoor-drycooler-guide-specifications-50--60-h_0.pdf#page=2)
- 模型用 Three.js 几何独立重建。机底的横梁、两个翅片窗口和折角支脚可从低处查看。短端电气箱底板显示两处带封片的电源和控制进线位置。叶片曲面、网丝与翅片间距按原厂外观近似。[原厂结构说明，PDF 第 7 页](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=7) · [DPN000276 电气接线图](https://www.vertiv.com/49eb5c/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-user-manual.pdf#page=91)

## 复用

在 Three.js 场景中调用 `model.ts` 的 `createModel()`，把返回的 `root` 加入场景即可放置整机。模型单位为米，Y 轴向上，X 轴沿机身长边。铜接管位于靠 X− 端的 Z− 长侧板，沿 Z− 伸出。短端的隔离开关靠 Z+ 一角。四个巡检项共享 `data.ts` 的 `PartId`。用 `components[id].part` 定位网格组，用 `center`、`size` 取近景范围，用 `inspectionBounds` 计算外露部件的最大放大倍率，用 `anchors` 放置标签。接入其他工单系统时，可更换显示编号并保留这组部件标识。

《排热》用 `createModel({ installed: true })` 移除封片，并以 `electrical.power` 和 `electrical.control` 两点接上现场保护管。两点均采用设备本地米制坐标。
