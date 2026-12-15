# 阀位 · Valve Check

[打开作品](https://zzugbb.github.io/Goldfleck/designs/valve-boundary/)

液冷机柜检修前，值班员需要从目标机柜找到两只支路隔离阀，核对手上的阀号、现场观察到的位置和预案边界。作品默认以 B 柜为例。A、B 两柜共用一台 CDU，供液与回液主管分列。

- 从现场记录、隔离预案或三维场景点阀号，镜头定位到阀体与两侧接管。近景旁的整排小图标出这只阀在支路上的位置。可以旋转或放大查看阀柄、止挡和卡箍，点「记录阀位」回到对应记录项。
- 「隔离预案」用虚线框标出计划范围，记录阀位不会改变预案边界。现场记录只在当前页面演示。两只阀均记为关位后，界面表示阀位与预案一致，支路压力另行核对。邻柜连通性按邻柜自己的演示记录显示。
- 预案边界随「检修目标」改变。定位邻柜时可以核对它的阀位，预案与核对结论仍关联当前检修柜。
- 待核对的手柄使用统一示意角度，状态与已记录的开、关位有明确文字区别。三维场景加载失败时，可通过同一阀号在隔离预案与现场记录之间跳转。
- 三维画面中断期间可以继续核对阀位。画面恢复后，会在当前视角显示最新的记录状态。

## 参照资料

- [NVIDIA GB200 机柜液冷隔离资料，第 72 页](https://docs.nvidia.com/pdf/nvidia-mission-control-software-with-nvidia-gb200-nvl72-systems-administration-guide.pdf#page=72)用于核对成对供回隔离的拓扑概念。[Lenovo GB300 水路资料](https://lenovopress.lenovo.com/lp2357-lenovo-nvidia-gb300-nvl72-rack-scale-ai#water-connections)用于核对柜端连接。
- CDU 和机柜复用《供回》的 GLB 资产，许可为 CC BY 4.0。设备侧主管使用 CDU 的 `tcs_supply` 和 `tcs_return`，柜端使用 `spt_liq_supply` 和 `spt_liq_return`。阀号、安装位置、异径段和外部管路为演示布置。[原始模型及转换说明](../cdu-loop/README.md)
- 阀体和手柄参考 Ranger 的两片式卡箍端球阀，局部尺寸按产品照片比例估算。卡箍参考 Alfa Laval 的单铰链结构单独建模。[Ranger 产品页](https://www.rangervalve.com/products/data-center-cooling-valves/two-piece-ball-valves) · [Ranger 实物照片](https://www.rangervalve.com/images/products/data-center-cooling-valves/two-piece-ball-valves.jpg) · [Alfa Laval 卡箍](https://shop.alfalaval.com/en-us/ultrapure-fittings-tri-clover-bpe--3004393/a13mhm-1-1-2-s-304--1281965-)
