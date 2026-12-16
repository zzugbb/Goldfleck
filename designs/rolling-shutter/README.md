# 设备卷帘门 · Rolling Shutter

[打开作品](https://zzugbb.github.io/Goldfleck/designs/rolling-shutter/)

用于机房楼收货区、设备进场路线和园区数字孪生。把包装机柜停在设备入口前，核对卷帘升到什么位置才能留出净高。门洞与包装外廓取自园区 A 栋样板，门体、驱动和场景独立制作。

## 看门和搬运

- 初始净高 1.58 m。可按厘米拖动滑杆，直接定位全关、初始、全开，或用上升、暂停、下降连续操作。门楣铭牌标注全开净高，当前净高看画布标尺或滑杆读数。开启系统的减少动态效果选项时直接到位。
- 移开罩壳可看整门装配。点模型或构件清单，查看卷筒与帘片、驱动总成、导轨上口、底梁与密封条、控制盒、接线与管夹。点管线可同时看到控制盒接头、固定管夹及驱动接线盒。卷筒默认从轴端观察，可在特写中升降。左右导轨各自定位。
- 单指或左键旋转，双指或滚轮缩放，右键平移。画布获得焦点后可用方向键、加减键和 Home 键。标尺按门槛与密封条下缘投影，侧向、越界及可能遮住机柜时隐藏。
- 打开机柜通行对照，包装连底座宽 0.85 m、深 1.30 m、高 2.32 m。门洞净宽与最大净高均为 2.80 m。默认还差 0.74 m，全开余 0.48 m。齐平时不演示通过。门停稳且净高有余量时可沿门洞中心线往返，途中可暂停和继续，搬运未结束时锁定升降。侧视自动移开墙体。进入构件特写会退出搬运对照。

## 模型与复装

原创卷帘门、独立构件模型及内嵌动画采用 [Apache-2.0](../../LICENSE)。

单位为米，+Y 朝上，+Z 朝操作侧，+X 指向正视图右边。原点为门洞中线、完成地面和墙体安装面的交点。导轨内缘 X = ±1.40，帘片直行段中心 Z = 0.068。拆件坐标方向相同，按下表平移，无需旋转或缩放。

| 下载 | 基准和内容 |
| --- | --- |
| [door.glb](door.glb) | 整门，根节点 `RollingDoor`。含 `Guides`、`Brackets`、`Hood`、`Drum`、`Drive`、`Control`、`Conduit` 和 `Curtain`。默认净高 1.58，附带开启动画。 |
| [drive.glb](drive.glb) | 轴装减速机、电机、反力支座、接线盒和出线接头。轴线沿 X，安装在 (1.560, 3.235, 0.253)。 |
| [guides.glb](guides.glb) | 两侧导轨、喇叭口、衬条、连接底板和地脚。与整门同原点。 |
| [control.glb](control.glb) | 控制盒含背板、两只空心线缆接头、显示窗和三键。以背部安装面中心定位到 (1.731, 1.310, 0)。显示窗为固定示意。 |

`Open` 从全关运行至全开，共 7 秒。按净高除以 0.4 取得秒数，倒放即可关闭。[motion.ts](motion.ts) 按 75 mm 铰点间距、51 片刚性帘片、每圈 23 mm 的径向增量求卷绕轨迹，再按底梁位置反求轴角。首铰点跟随卷筒，离卷后沿切线进入导轨。整门把各帘片的位置、旋转及底梁、卷筒运动写入 104 条轨道。直行阶段只保留恒定旋转区间的首尾关键帧，网页直接采样同一动画。门洞墙体、地坪、防撞柱、包装机柜和标尺仅在页面生成。

底梁两端的滑块厚 19 mm，衬条内侧间距 24 mm，居中时每侧留 2.5 mm。中空橡胶条与底梁宽面止于导轨内缘之前。端锁隔片布置。罩壳前板含 21 道带折片的通槽。电机尾部可见护网和静态散热叶片。驱动与控制盒拆件保留空心接头，止于箱体表面，整门另含两路管线。铭牌沿用站内[描线字形](../roof-ac/plates.mjs)，编号用于区分场景构件。

这是可视化模型。驱动内部、卷边啮合、弹性压缩与墙内管线做了简化。速度、卷层间距、壳体与安装细节为独立设计值。净高差只比较样板几何，不计托举、坡度、偏摆及操作余量，不用于施工或通行审批。

## 资料和生成

门体部件及安装关系参考 [Cookson 构件图](https://www.cooksondoor.com/architect-tools-and-resources/rolling-door-101) 和 [Overhead Door 安装手册](https://overheaddoor-production-assets.azureedge.net/assets/docs/default-source/commercial-products/rolling-service-doors/rolling-service-door-installation-model-610-620-625-627---300922.pdf)。帘片截面与节距参考 [Hart Doors 工业卷帘图册](https://www.hartdoors.com/wp-content/uploads/2023/09/203-Industrial-Roller-Shutter-V10.7.pdf#page=2)。驱动与控制布局参考 GfA 的[轴装驱动](https://gfa-elektromaten.com/en-DE/products_SI.html)、[安装尺寸图](https://gfa-elektromaten.com/en-DE/products_SI.html?cid=4656&file=files/GfA/bilder/Products/03_Einbauzeichnungen_Drawings_pdf/50001216_D1.pdf)和[控制器](https://gfa-elektromaten.com/en-GB/product-detail/ts-971-2.html)。未使用厂商模型、图片或贴图。封面来自实际页面。

重复帘片共用几何，金属纹理已嵌入模型。导入器需支持 `EXT_mesh_gpu_instancing` 和 `EXT_meshopt_compression`，详见[导入兼容性](../../docs/model-reuse.md#导入兼容性)。最后一条命令仅在更换封面后执行。

```sh
node designs/rolling-shutter/model.mjs
node --experimental-transform-types --test designs/rolling-shutter/shutter.test.mjs
python3 scripts/make-cover-previews.py --work rolling-shutter
```
