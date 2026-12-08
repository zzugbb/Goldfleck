# 干冷 · Dry Cooler

巡检单上写着「风机 2」，现场却有两台外观相同的风机。《干冷》用一台 Liebert DSO225A 演示怎样从部件编号找到实物。机身上有两个铜管口的一端是固定参照，转到机器背面，编号关系也一样。

## 核对部件

| 巡检项 | 看哪里 | 如何辨认 |
| --- | --- | --- |
| FAN-01 · 风机 1 | 机顶，靠接管端 | 站在接管端，最近的风机 |
| FAN-02 · 风机 2 | 机顶，远离接管端 | 从接管端沿机身数，第二台风机 |
| IN · 回水入口 | 接管端，上总管 | CDU 的设施回水在这里进入干冷器盘管 |
| OUT · 供水出口 | 接管端，下总管 | 盘管中的水在这里流出，送回 CDU |

点清单中的一行查看部件近景，也可以从模型点回相应巡检项。「整机」回到全貌，手机上的「返回清单」将焦点送回当前行。风机编号是本作的巡检约定，两个水口的「供」「回」均以 CDU 为参照。设施回路沿用 Mirage 的 `src/hybrid-cooling.ts`，页面展示的是设备位置和水路关系。

## 模型依据

- 美国国家气象局伯灵顿办公室的现场设备照片提供了型号核对依据。第 1 页铭牌可读到 DSO225A 与两台风机，第 2 页可见同台设备的铝板外壳和凸起的钢丝护网。[美国政府采购公告原附件《Photos of Equipment》，第 1–2 页](https://sam.gov/api/prod/opps/v3/opportunities/resources/files/918600436b84447f8ad6e376e551302a/download#page=1)
- Vertiv 的 DPN000274 尺寸图将标准 -225 列在双风机组。机身长 2324 mm、宽 1107 mm，含标准支脚至护网顶高 1095 mm。参考图中画的是四风机示例，作品按双风机栏和四支脚配置重建。[Vertiv 机身尺寸与支脚图，PDF 第 52 页](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=52)
- DPN000275 标出上总管为入口、下总管为出口。标准 -225 的这对铜接管外径均为 2⅛ 英寸，约 54 mm。将本机接到一台机房 CDU 是作品使用的示例布置。[Vertiv 接管图，PDF 第 65 页](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=65)
- 上铜管旁的带帽检修口参考了原厂产品照片。盘管规格也列出了出厂加注阀。[Vertiv 产品照片](https://www.vertiv.com/en-us/products-catalog/thermal-management/heat-rejection/liebert-outdoor-drycooler-7-525kw/) · [Vertiv 盘管规格，第 2 页](https://www.vertiv.com/globalassets/shared/liebert-outdoor-drycooler-guide-specifications-50--60-h_0.pdf#page=2)
- 模型用 Three.js 几何独立重建。机顶分区面板、风机护网与叶片、机底进风侧翅片、接管端两根外露铜管、隔离开关旋钮和四个支脚可旋转查看。叶片曲面、网丝间距和钣金细节按外观近似。此处展示单台设备的可见外形，盘管内部回程及现场外接泵组在本作范围之外。[Vertiv 对盘管、风机、外壳和支脚的说明，PDF 第 7 页](https://www.vertiv.com/48ea08/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-technical-design-manual_00.pdf#page=7)

## 复用

在 Three.js 场景中调用 `model.ts` 的 `createModel()`，把返回的 `root` 加入场景即可放置整机。模型单位为米，Y 轴向上，X 轴沿机身长边，接管端在 X 轴负向。四个巡检项共享 `data.ts` 的 `PartId`。用 `components[id].part` 定位对应网格组，用 `center`、`size` 取近景范围，用 `anchors` 放置部件标签。接入其他工单系统时，可更换显示编号并保留这组部件标识。
