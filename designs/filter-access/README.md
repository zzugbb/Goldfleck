# 抽芯 · Filter Withdrawal

[打开作品](https://zzugbb.github.io/Goldfleck/designs/filter-access/)

在机房数字孪生里核对 CDU 柜前检修空间时，可以从右侧切换障碍、选择动作阶段，从左侧看滤网、滤筒和可切换的行程包络。通道空闲时能走完全程。上方横管限制离筒后的抬升，柜前推车的工具箱限制最后的移出。预览、进度条和阶段按钮共用同一条行程。点受阻或不可达的阶段会重定位画面，标出横管或工具箱，右侧保留已完成的段内位移。手机上点阶段可回到模型，从模型下方可返回核对表。

## 实物依据

- Vertiv CoolChip XDU2300 的原厂图 7.3 给出两只横卧二次侧滤筒、筒口卡箍、圆盖和滤网、下方托盘与泵的位置，也给出了滤网沿筒轴退出的方向。页面按该方位重建，滤网孔板有实际孔壁。两只滤筒的顶部排气阀、隔离阀及后侧泵组与《排气》共用同一组部件和坐标。[原厂滤网维护图](https://www.vertiv.com/49c664/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=62)
- 打开「卡箍近景」会暂停正在播放的行程，分别查看卡箍扣在筒口及拆下后的状态。铰链、摆动螺栓与夹持槽按同类不锈钢卡箍重建，卡箍的槽形、螺纹和托盘上的摆放位置均为示意。[Dixon 同类卡箍结构图](https://dixonvalve.com/sites/default/files/documents/DixonSanitary.pdf#page=96)
- 原厂柜体标称宽 1200 mm、深 1244 mm、高 2301 mm。页面的 1100 mm 检修带、475 mm 轴向行程、110 mm 抬升、障碍尺寸和停止位置用于核对这组样板几何。862 mm 为滤网包络在样板行程中超出柜面的最大距离。核对从卡箍解除后开始，滤网、阀体和现场障碍均按公开图及示例布置重建。[原厂机柜尺寸图](https://www.vertiv.com/49c664/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=70)

## 模型与坐标

[柜架资产](frame.glb) 派生自 Vertiv 发布的 XDU2300 Top（`2026.10.14_02`）。本作品提取框架及下部面板，移除滤网前的检修遮挡并减面、调整材质。包括衍生模型在内的柜架使用 CC BY 4.0。 [原始模型](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top) · [许可](https://creativecommons.org/licenses/by/4.0/)

柜架、`model.ts` 的设备细节和 `data.ts` 的动作路径均为米制，Y 轴向上、+Z 朝柜前，柜面为 Z = 0.624 m。可复用的移动件是 `createModel()` 返回的 `moving`，`pointsAt()` 给出它在各阶段的位置，`firstConflict()` 沿同一路径检查移动包络与所选障碍的相交位置。在仓库根目录运行 `node designs/filter-access/build-frame.mjs` 可从《供回》已入库的 XDU2300 模型重新生成柜架。
