# 风过机列

[打开作品](https://zzugbb.github.io/Goldfleck/designs/thermal-atlas/) · 机房温度巡检

## 体验

点选机柜并升降 1U 至 42U 的切片，对照当前进风温度、柜列色块和色标。页面使用合成温度数据。

## 复用

从 [`model.ts`](model.ts) 开始。`profiles` 与 `temperature` 提供高度采样，`heatColor` 管理颜色映射。替换数据时保持读数、色标与 `drawing.ts` 的绘制使用同一温度范围。

另见[《冷廊》](../cold-aisle/README.md)，从热点切片追查冷通道可能存在的封闭缺口。
