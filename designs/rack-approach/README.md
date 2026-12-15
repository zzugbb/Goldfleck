# 到柜

[打开作品](https://zzugbb.github.io/Goldfleck/designs/rack-approach/) · 机柜告警现场定位

## 体验

从待查告警中选机柜，在前门和后门之间切换，再对照平面与轴测视图中的目标通道、步行路径及距离。

## 复用

从 [`model.ts`](model.ts) 开始。模拟机房的机柜、入口和通道定义在此。`aisleFor` 与 `routeFor` 计算到达位置和路径。变更布局后结合 `room.ts` 核对遮挡与门侧。

另见[《寻址》](../asset-locator/README.md)，从单柜接近路线扩展到跨楼告警定位。
