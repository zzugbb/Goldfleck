# 园区绿化带 · Campus Greenbelt

[打开作品](https://zzugbb.github.io/Goldfleck/designs/greenbelt/)

![作品页实际渲染](cover.jpg)

园区主路、停车区或楼前步道边的一段复层种植。俯视时核对步道开口和树冠边界，平视时检查绿篱遮挡和林下层次。已有道路的项目可以只取植物组，按相同坐标放回绿地。

## 操作

- 在斜视、俯视、平视间切换。拖动旋转，右键拖动平移，滚轮缩放。触屏支持双指平移和缩放。画布获得焦点后可用方向键、加减键和 Home。
- 点模型或清单名称单看一组，用「近看」定位局部，再点名称回到组合。眼睛控制各层显隐，全部关闭可检查道路、步道和草坪。归位恢复全部图层与斜视。
- 切换精细版和轻量版会保留机位与当前选择。手机可用「返回选项」回到原操作位置。下载始终提供下表中的固定文件。

## 导入与复用

单位为米，Y 轴向上，X 轴沿道路，+Z 朝向车行面。原点在地块平面中心的草坪标高。洼地、地下根系及管线不在本样段内。分组与整段共用坐标，单独树池以自身圆心定位。

| 文件 | 字节 | 内容 |
| --- | ---: | --- |
| [greenbelt.glb](greenbelt.glb) | 1,373,012 | 精细样段，五个种植分组和场地 `SITE` |
| [greenbelt-lite.glb](greenbelt-lite.glb) | 626,032 | 园区远景，保留主要种植位置、路缘和铺装 |
| [grove.glb](grove.glb) | 347,828 | `GROVE` 下三株独立乔木，每株含树干、分枝和两组叶簇 |
| [hedge.glb](hedge.glb) | 316,424 | `HEDGE` 下 22 株绿篱，步道开口两侧分段，东端转角 |
| [shrubs.glb](shrubs.glb) | 231,928 | `SHRUBS` 下 23 株混色灌木 |
| [grass.glb](grass.glb) | 184,104 | `GRASSES` 下 12 丛观赏草，叶丛和穗秆分别成组 |
| [pit.glb](pit.glb) | 77,116 | 单个外径 1.39 m 的树池，含钢边、覆土和树皮碎片 |

- 地块 14 × 6 m，X 范围 −7 至 7，Z 范围 −3 至 3。草坪 Y = 0，路缘宽 0.18 m。道路仅取 Z = 1.80 至 3.00 的边带，路面 Y = −0.040。
- 步道两边为 X = 2.03 和 3.63，开口宽 1.60 m。前 4.20 m 平段顶面 Y = 0.007，余下 0.60 m 降至车行面。沿步道检查 2.40 m 高的示例空间，上部树冠允许部分伸出草坪。
- 精细版 `TREE_25`、`TREE_58`、`TREE_88` 的根颈定位点 (X, Z) 分别为 (−4.41, −0.65)、(−0.73, −0.42)、(4.80, −1.05)，树梢距草坪约 6.27、5.09、4.57 m。将单个树池平移到相应点即可配套。根部略埋入地面，覆材在根颈附近留空。整段的 `GROUNDCOVER` 还含 162 丛低草、碎石和 6 块景石。树池钢边从草坪下 45 mm 延伸至草坪上 20 mm。景石底部埋入草坪，单看地被层时可看到地下部分。切换精细度时景石位置、大小与朝向保持一致。
- GLB 内嵌纹理，使用 `EXT_meshopt_compression` 和 `EXT_mesh_gpu_instancing`。Three.js 可用配置了 `MeshoptDecoder` 的 `GLTFLoader`。导入器需支持实例属性 `_COLOR_0` 才能保留各株色差。网页灯光、辅助接触阴影和镜头不随模型导出。
- 两档分别生成，再分别去重和无损压缩。轻量版减少叶簇内的叶片与折面、草叶、覆材和碎石细节。按实例展开，精细版为 1,065,010 个三角面，轻量版为 226,424 个。目录不请求 GLB，作品页首次加载精细版，切换时再加载轻量版。

## 设计依据与范围

树冠分叉参考北卡州立大学推广站的[榉树形态](https://plants.ces.ncsu.edu/plants/zelkova-serrata/)，弧垂草叶和浅色穗序参考[狼尾草图例](https://plants.ces.ncsu.edu/plants/cenchrus-alopecuroides/common-name/chinese-pennisetum/)。绿篱上部略收，参考 [RHS 绿篱修剪说明](https://www.rhs.org.uk/plants/types/hedges/how-to-trim-a-hedge)。树池覆盖物与树干之间的留白参考[明尼苏达大学推广站的树木养护说明](https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/watering-newly-planted-trees-and-shrubs)。

植物形态、株数、铺装尺寸和检查空间为本站沙盘设计，仅用于场景布置与可视化。未按特定品种或树龄标定，未模拟生长和季相，不能用于种植施工或通行合规判定。几何与纹理由本目录脚本及仓库公共工具生成，未引入第三方图片、模型或 Mirage 代码。

## 复现

在仓库根目录执行，生成器会重建本目录的七份 GLB。

```sh
node designs/greenbelt/model.mjs
node --test designs/greenbelt/model.test.mjs
npm run build -- --base=/Goldfleck/
```

[几何工具](geometry.mjs)生成枝段和实例，[种植脚本](nursery.mjs)控制树形、草叶与摆位，[场地与导出脚本](model.mjs)生成路面、树池、纹理和下载件。封面使用实际作品页截图，更新后执行 `python3 scripts/make-cover-previews.py --work greenbelt`。
