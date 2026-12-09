# 寻址 · Locate Asset

园区值班人员收到一条只有柜号容易看错的告警时，可从清单直接定位到正确机柜。这个样板给设备台账、告警中心和三维园区复用两处交互。

- 搜索 R03 后会见到两条告警。AL-241 对应 A 栋 2F A-201，AL-238 对应 B 栋 1F B-101。可从机柜沿路径回看机房、楼层和楼栋，机房视图继续标出所选告警的机柜。
- 返回园区会恢复进入前的搜索、筛选、镜头、滚动位置和焦点，清单会标记刚查看的告警。也可直接点模型楼栋，从空间层级向下查找。

两栋楼、四个房间和三十二台机柜均为样板资产。楼栋和楼层使用剖视，楼层上的机房标记指向门槛。两排机柜进风面相对，中央留出 1.23 米标称净宽。 [Schneider Electric 机房平面规划](https://download.se.com/files?p_Doc_Ref=SPD_VAVR-6KYMZ7_EN)

单柜可直接切换正面和背面，观察柜号、锁扣、分体后门、排风孔和顶部进线槽。导出的 GLB 保留场地、楼栋、楼层、房间及机柜节点，单位为米。机柜及建筑采用通用工业构造，尺寸和告警读数均为样板设定。 [Schneider Electric NetShelter SX](https://www.se.com/us/en/product-range/61821-apc-netshelter-sx-enclosures/) · [Kingspan 数据中心百叶](https://lightairandwater.kingspan.com/data-centres/data-centres-louvres-facade-ventilation/)

```sh
node --experimental-transform-types --no-warnings designs/asset-locator/build-model.mjs
node --experimental-transform-types --no-warnings --test designs/asset-locator/asset-locator.test.mjs
npm run build
```
