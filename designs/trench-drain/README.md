# 截水 · Trench Drain

[打开作品](https://zzugbb.github.io/Goldfleck/designs/trench-drain/)

园区设备入口的截水沟样板。先从安装总览定位沟盖和铺面的关系，切到沟体剖视或端排口看构造。过沟视角锁定一只承载轮，切换横槽、纵槽和行进方向即可比较槽中心支承。用滑块还能查小轮从铺面到护边与沟盖的高度变化。

## 资产

自建横槽与纵槽模型采用 [Apache-2.0](../../LICENSE)。

[横槽 GLB](drain-transverse.glb)及[纵槽 GLB](drain-longitudinal.glb)均可独立使用。各含一段 1,000 mm 中性槽、两块 500 × 238 mm 铸铁沟盖、护边、端板与 4 英寸端排短接。槽体外宽 260 mm，净开口 200 mm，总深 225 mm。单位为米，Y 向上，沟盖顶面 Y=0，原点在沟盖拼缝中心，+X 指向出水端。 `CHANNEL_BODY`、`EDGE_RAILS`、`GRATE_01`、`GRATE_02`、`END_STOP`、`END_OUTLET` 为独立节点。页面里的铺面、滚轮和轨迹由查看器生成。

模型按 ACO PowerDrain S200K 原厂尺寸、02449 横槽和 72263 纵槽原厂图制作。横槽中央长孔按图示最大开口 99 × 18 mm，纵槽按 35 × 12 mm。PowerLok 锁扣从沟盖边缘的凹口操作，另一侧缺口与护边凸耳相配。端部使用灰色 ABS 盖板，PVC 短管插入出水端盖的承口。沟体锚固键、锁扣内部和端盖细部按公开图与照片估建。 [原厂 S200K 总成](https://www.acousa.com/products/stormwater-management/commercial-trench-drains/heavy-duty-drains/powerdrain-s200k/) · [横槽原厂图](https://www.acousa.com/wp-content/uploads/2025/08/spec_sheet_17-jJW6dDv-UfZi-KdskU4UUDPMOc8Kg_.pdf) · [纵槽原厂图](https://www.acousa.com/wp-content/uploads/2025/08/2180-PowerDrain-S200K-Ductile-Iron-Longitudinal-Grate-Spec-Sheet.pdf) · [原厂端盖资料](https://www.acodrain.co.nz/powerdrain/accessories.htm)

## 轮迹核对

滚轮沿用《托运》Ø82 × 64 mm 承载轮的外形尺寸，以平踏面的刚性圆柱计算。轮心对准所选槽口中心时，两侧承托按踏面下金属的累计宽度计算，扣掉被踏面覆盖的相邻开口。若轮宽落在槽口内，轮心在槽两端的切点间降低。以半径 41 mm 的滚轮沿沟越过横槽 18 mm 的短边为例，理论下沉 1.0 mm。铺面相对沟盖的 0 / 6 mm 工况是样板，当前轮心下移按进入路面的参考标高计算。实际通行需另核对轮缘、现场高差、荷载和安装。

用本地 Blender 后台运行 `build_model.py` 可重建两个 GLB。运行 `node --test designs/trench-drain/model.test.mjs` 可复核单位、贯通孔和滚轮读数。
