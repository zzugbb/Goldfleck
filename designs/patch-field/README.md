# 纤路

[打开作品](https://zzugbb.github.io/Goldfleck/designs/patch-field/) · 端口寻线

## 体验

点选端口，顺着高亮跳线找到对端。点「反向追踪」，确认起点和终点互换后仍是同一条线。页面使用模拟接线。

## 复用

从 [`connections.ts`](connections.ts) 开始。`leads` 登记连接，`peer` 查找另一端。替换端口编号时同步核对 `panel.ts` 的插口位置和线缆路径，保持绘制与点选区域一致。

另见[《接线簿》](../rack-wiring/README.md)，从单条跳线延伸到整柜端口台账与供电。
