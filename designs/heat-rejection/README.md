# 排热 · Heat Rejection

园区巡检单写着「核对 02 号机房排热管路」。到房外看到两台顶出风设备时，可以点机身、穿墙编号或管线，查这台设备服务哪间机房。画面使用 Mirage 的机房归属作为情境，设备按制造商资料独立建模。

## 操作

- 点设备或穿墙编号，清单同步显示对应机房、室内设备和两根管的方向。
- 点三维管线或清单中的管线，单独突出该管的流向。再点一次清单里的当前管线可显示这一回路的完整去回方向。
- 「接管近景」把视角拉到当前设备的接头。点「总览」可回到两台设备与穿墙点。手机可从模型下方返回当前清单行，画布获得键盘焦点时可以用方向键旋转。

## 设备依据

| 设备 | 本作采用的配置 | 接口与服务对象 |
| --- | --- | --- |
| Liebert MC MCM080 | 双风机、单制冷剂回路、18 英寸支脚。原厂图 A × K × H 为 2674 × 1168 × 1006 mm | 热气入口 1⅛ 英寸，液管出口 ⅞ 英寸。两根制冷剂管接 01 号机房的精密空调 |
| Liebert DSO225A | 双风机干式冷却器 | 长侧板上进下出，接 02 号机房的 CDU 设施侧 |

- 冷凝器按手册 MCM080 的 DPN003756 总图、DPN002166 单回路接管图和图 2.1 的双风机照片重建。可辨部位包括凸起护网、双盖板、短端接管区、带槽支脚和电气箱。叶片曲面、网丝间距、折边和接头之间的间距依据公开图近似。[双风机照片](https://www.vertiv.com/49a406/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=13) · [MCM080 外形尺寸](https://www.vertiv.com/49a406/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=101) · [单回路接管图](https://www.vertiv.com/49a406/globalassets/shared/liebert-mc-60hz-user-manual_0.pdf#page=134)
- 干冷器复用《干冷》模型。这里显示现场接管状态，管线在长侧板与铜口相接。场地与穿墙管路用于表达查找流程，管路配色和标号属于巡检界面。[《干冷》模型与依据](../dry-cooler/README.md)

## 在 Three.js 场景中复用

`condenser.ts` 的 `createCondenser()` 返回 `root` 和 `ports`，模型以米为单位，Y 向上，X 沿机身长边，接管端在 X+。`hot-gas-in` 与 `liquid-out` 各自提供模型局部坐标 `position`、向外的轴向 `direction` 和接管外径 `diameter`，安装时把端口坐标随模型的 `matrixWorld` 一起变换。可直接把 `root` 加入园区场景。

`site.ts` 展示如何把设备、管线和穿墙节点组织到同一场景。`data.ts` 保存设备与服务对象、介质和方向的关系，可替换为园区台账中的点位和管线数据。
