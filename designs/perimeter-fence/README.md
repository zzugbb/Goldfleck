# 围界 · 设备区围栏与检修门

[打开作品](https://zzugbb.github.io/Goldfleck/designs/perimeter-fence/)

设备区布置时，先用可拼装的网片确定边界，再用俯视检查检修门。把示例工具箱与通道放近或让开，拖动目标开角，对照门扇停驻位置、目标扫掠和直行净宽。

## 实物依据

- **网片与立柱**　Nylofor 3D 网片为 2,500 × 1,730 mm，钢丝直径约 5 mm，矩形网孔约 200 × 50 mm。14 道横丝按原厂剖面排布，三道 V 形折弯分别占 100 mm 高。Bekafix 直段柱距 2,520 mm，直角处采用一根沿平分线布置的立柱，每侧三个钢扣。底脚、扣件和折弯进深按公开图像比例复原。 [网片规格](https://www.betafence.com/en/nylofor-3d) · [原厂网片剖面](https://www.betafence.be/sites/default/files/media_root/tds-04-129_nylofor_3d_21-11-2022_0.pdf#page=7) · [Bekafix 安装手册](https://www.betafence.com/sites/default/files/media_root/en-2019-10-bekafix-installation-manual.pdf#page=6)
- **检修门**　Robusta Nylofor 3D 单扇，标称 1,000 × 1,730 mm。柱中心距 1,065 mm，柱间净宽 985 mm，门扇 905 × 1,722 mm，门底留空 50 mm。可调铰链、锁体、把手和收口扣板按原厂照片复原，模型采用左铰、向 +Z 开启的装配。 [门扇及柱距尺寸](https://www.betafence.be/sites/default/files/en-tds-robusta-nylofor-3d-swing-gate-11-2017.pdf#page=5) · [原厂安装图](https://www.betafence.com/sites/default/files/media_root/2012-robusta-nylofor-sq25-installation.pdf#page=5)

## 导入与拼装

自建围栏直段、转角和检修门模型采用 [Apache-2.0](../../LICENSE)。

三份文件均为米制、Y 轴向上，原点落在完成地面，纹理内嵌。工具箱、地面和标注属于网页示例。

- [直段 GLB](nylofor-straight.glb)　原点在起始柱。下一段沿 +X 平移 2.520 m，拼接点保留一根立柱即可。两块网片分别保留各自的卡扣。
- [转角 GLB](nylofor-corner.glb)　原点在转角柱，两臂沿 −X 与 +Z 伸出。两端立柱分别可通过节点管理，便于接上直段。
- [检修门 GLB](robusta-gate.glb)　原点在铰链柱的地面投影。开门时旋转 `GATE_HINGE_PIVOT`，固定立柱、固定铰座和扣板不随门扇移动。以 Three.js 为例，向 +Z 开门使用负 Y 轴旋转。

## 校核口径

扫掠使用从 GLB 门扇及随门转动五金提取的平面凸包。按 0.25° 采样检测工具箱和通道，边界外扩约 2.1 mm 覆盖姿态之间的移动。工具箱发生干涉时，模型停在该采样点之前。直行净宽取停驻姿态下门扇、固定铰座和扣板的投影。该结果用于本页示例的布置比对，现场接法和净空以订货图与实际测量为准。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/perimeter-fence/build_model.py
node --test designs/perimeter-fence/model.test.mjs
```
