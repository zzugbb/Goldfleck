# 柜尺

[打开作品](https://zzugbb.github.io/Goldfleck/designs/rack-gauge/) · 机柜上架规划

## 体验

选择 1U、2U 或 4U 设备，改变起始位置。对照待放区间、冲突提示和剩余空间，试放后撤回。

## 复用

从 [`planner.ts`](planner.ts) 开始。`capacity` 和 `installed` 提供模拟机柜状态，`interval` 与 `conflicts` 负责区间和冲突判定。换用实际机位时先确认 U 位编号方向，再核对顶部边界。

另见[《余量》](../rack-headroom/README.md)。核对完机位，再看供电和液冷容量是否可用。
