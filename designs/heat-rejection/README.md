# 排热 · Heat Rejection

[打开作品](https://zzugbb.github.io/Goldfleck/designs/heat-rejection/)

园区巡检单写着「核对 02 号机房排热管路」。到房外看到两台顶出风设备时，可以点机身、穿墙编号或管线，查这台设备服务哪间机房。画面使用 Mirage 的机房归属作为情境，设备按制造商资料独立建模。

## 操作

- 点设备或穿墙编号，清单同步显示对应机房、室内设备和两根管的方向。
- 点三维管线或清单中的管线，单独突出该管的流向。再点一次清单里的当前管线可显示这一回路的完整去回方向。
- 「接管近景」把视角拉到当前设备的接头。两根引线分别落在可见的管端附近，点接头标注可切换到对应清单行。点「总览」可回到两台设备与穿墙点。手机可从模型下方返回当前清单行，画布获得键盘焦点时可以用方向键旋转。
- 「配线近景」核对所选设备电气箱底部的电源和控制接口。两路经独立密封接头、保护管及室外接线盒穿墙。护管、接线盒位置和走向为现场样例。

## 设备依据

| 设备 | 本作采用的配置 | 接口与服务对象 |
| --- | --- | --- |
| Liebert MC MCM080 | 双风机、单制冷剂回路、18 英寸支脚。原厂图 A × K × H 为 2674 × 1168 × 1006 mm | 热气入口 1⅛ 英寸，液管出口 ⅞ 英寸。两根制冷剂管接 01 号机房的精密空调 |
| Liebert DSO225A | 双风机干式冷却器 | 长侧板上进下出，接 02 号机房的 CDU 设施侧 |

- 冷凝器按手册 MCM080 的 DPN003756 总图、DPN002166 单回路接管图和图 2.1 的双风机照片重建。可辨部位包括凸起护网、双盖板、短端接管区和电气箱。支脚立面和底板各有一处 13 × 25 mm 长圆槽。叶片曲面、网丝间距、折边和接头之间的间距依据公开图近似。[双风机照片](https://www.vertiv.com/49a406/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=13) · [MCM080 外形尺寸](https://www.vertiv.com/49a406/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=101) · [单回路接管图](https://www.vertiv.com/49a406/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=134)
- 干冷器复用《干冷》模型。长侧板铜口露出现场接头，保温层从接头后开始，并沿同一条铜管中心线包覆弯头。色带贴在管面上。管道由带隔振衬垫的双片卡箍支承，套管口用柔性密封。两台机组的地脚螺栓沿用单机底板开槽位置。可绕到墙后核对露出的管端。[《干冷》模型与依据](../dry-cooler/README.md) · [Vertiv 干冷器管路安装手册](https://www.vertiv.com/49eb5c/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-user-manual.pdf#page=33) · [Sikla 保温管卡](https://www.sikla.com/p/chilled_water_clamp_lks_19)
- 电源与控制入口参考厂家电气箱的底板布置。冷凝器采用 Premium 控制箱示意，干冷器采用覆盖双风机型号的 DSO/DDO 接线图所示分设入口。[Liebert MC 电气接线图 DPN002169](https://www.vertiv.com/48ee2b/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=138) · [Liebert Drycooler 电气接线图 DPN000276](https://www.vertiv.com/49eb5c/globalassets/shared/liebert-air-cooled-direct-drive-drycoolers-user-manual.pdf#page=91)

## 在 Three.js 场景中复用

`condenser.ts` 的 `createCondenser()` 返回 `root` 和 `ports`，模型以米为单位，Y 向上，X 沿机身长边，接管端在 X+。`hot-gas-in` 与 `liquid-out` 各自提供模型局部坐标 `position`、向外的轴向 `direction` 和接管外径 `diameter`，安装时把端口坐标随模型的 `matrixWorld` 一起变换。可直接把 `root` 加入园区场景。

`site.ts` 展示如何把设备、管线和穿墙节点组织到同一场景。`data.ts` 保存设备与服务对象、介质和方向的关系，可替换为园区台账中的点位和管线数据。
