# 落点

[打开作品](https://zzugbb.github.io/Goldfleck/designs/motion-press/) · 动效对照

## 体验

选择减速、加速或缓入缓出。拖动时间轴，对照同一时刻线性跑道与所选曲线的进度，重放后复制 CSS。

## 复用

从 [`motion.ts`](motion.ts) 开始。`presets` 管理节奏，`duration` 决定总时长。复用时让跑道、进度数值和曲线标记共享同一个时间输入，并检查起点与终点。

另见[《轻片》](../image-weight/README.md)，对照如何让用户拖动控件观察两组结果。
