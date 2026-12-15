# 织阵

[打开作品](https://zzugbb.github.io/Goldfleck/designs/fabric-matrix/) · 超节点双向带宽核对

## 体验

行代表发送端，列代表接收端。选 N02 到 N05，再交换方向，核对两格镜像位置和两侧读数。方向键可以移动选择。

## 复用

从 [`main.ts`](main.ts) 开始。`samples` 是八节点模拟数据。替换数据时保留发送与接收两个下标的顺序，调整 `ceiling` 以同步颜色范围和占比。对角线代表节点自身。

另见[《上联》](../uplink/README.md)，从双向带宽读数切换到具体上联链路。
