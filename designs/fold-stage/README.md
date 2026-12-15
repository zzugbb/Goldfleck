# 错山

[打开作品](https://zzugbb.github.io/Goldfleck/designs/fold-stage/) · 空间解谜

## 体验

分别调节两块纸雕景片，让断开的桥面接齐，观察行灯过桥。点「再演一场」可重新开始。

## 复用

从 [`main.ts`](main.ts) 开始。`adjust` 处理景片位置，`crossBridge` 驱动过桥过程。更换山谷图片时，连同景片初始位置和行灯路线一起校准。

另见[《候场》](../dialogue-stage/README.md)，对照以纸艺分层组织舞台和操作区的方式。
