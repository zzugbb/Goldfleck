# 寻址 · Locate Asset

[打开作品](https://zzugbb.github.io/Goldfleck/designs/asset-locator/)

园区值班人员收到一条只有柜号容易看错的告警时，可从清单直接定位到正确机柜。这个样板给设备台账、告警中心和三维园区复用两处交互。

- 搜索 R03 后会见到两条告警。AL-241 对应 A 栋 2F A-201，AL-238 对应 B 栋 1F B-101。可从机柜沿路径回看机房、楼层和楼栋，机房视图继续标出所选告警的机柜。
- 返回园区会恢复进入前的搜索、筛选、镜头、滚动位置和焦点，清单会标记刚查看的告警。也可直接点模型楼栋，从空间层级向下查找。

两栋楼、四个房间和三十二台机柜均为样板资产。楼栋和楼层使用剖视，楼层上的机房标记指向门槛。两排机柜进风面相对，中央留出 1.23 米标称净宽。 [Schneider Electric 机房平面规划](https://download.se.com/files?p_Doc_Ref=SPD_VAVR-6KYMZ7_EN)

单柜默认隐藏柜门便于查设备，可显示柜门并切换正背面。A 栋是通用 19 英寸计算柜，每柜八台 4U 服务器。B 栋是网络交换柜，在 U34 和 U38 安装两台 1U 交换机，沿用《风液机房》的 SN4700 设备几何。背面两台交换机各接入两侧的 A/B 路 PDU，AL-238 对应 B-101 的 R03，模型上该柜的 B 路指示灯熄灭。机柜设备数量、配电走线和告警读数为样板设定。 [NVIDIA SN4700 正反面构造](https://networking-docs.nvidia.com/sn4000hw/introduction)

AL-226 对应 B-201 的 R06，最近读数列出 U38 和 31 号端口。柜前单模跳线通过双工 LC 接到 QSFP-DD 光模块，沿柜内立柱走到柜顶毛刷孔。样板走线展示到柜顶交接处。 [Cisco QSFP-DD FR4 与双工 LC 规格](https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/400g-qsfp-dd-cable-and-transceiver-modules-ds.html)

导出的 GLB 保留场地、楼栋、楼层、房间、机柜及设备节点，单位为米。柜门可独立控制。 [Schneider Electric NetShelter SX](https://www.se.com/us/en/product-range/61821-apc-netshelter-sx-enclosures/) · [Kingspan 数据中心百叶](https://lightairandwater.kingspan.com/data-centres/data-centres-louvres-facade-ventilation/)

园区、楼栋及柜内设备的原创模型采用 [Apache-2.0](../../LICENSE)。

```sh
node --experimental-transform-types --no-warnings designs/asset-locator/build-model.mjs
node --experimental-transform-types --no-warnings --test designs/asset-locator/asset-locator.test.mjs
```
