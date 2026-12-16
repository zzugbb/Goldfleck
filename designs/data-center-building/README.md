# 机房楼 · 数据中心园区楼栋

[打开作品](https://zzugbb.github.io/Goldfleck/designs/data-center-building/)

在园区总览布置 B 栋或 C 栋时，用这栋模型核对楼栋朝向、人行步道和设备前坪的接入位置。展示页的道路和接坡是落位示例。模型里保留首层门厅、设备接收带和连到二层的楼梯，设备摆放空间可交给使用方配置。

- 转动「整栋」可看四面立面。「二层」隐藏屋面，可沿梯井看向首层或查看北墙的检修梯。「首层」再隐藏二层，露出门厅、设备接收区与楼梯的转向平台。
- 点「人行入口」「设备入口」或场景里对应的门体，镜头到实际门洞。右侧给出门洞宽与高。「屋面」从北侧查看卷材搭接和汇水口。
- 放大后可按住 Shift 拖动或用 Shift 加方向键平移，触屏用双指平移或缩放。再点当前视角会重新居中。手机上从清单定位后可点「返回当前条目」，直接点门体则可点「查看入口条目」读对应说明。

## 模型复用

原创建筑模型及构件采用 [Apache-2.0](../../LICENSE)。混凝土贴图与牌面字体来源见[构造与素材](#构造与素材)。

[building.glb](building.glb) 以米为单位，Y 轴朝上。原点在建筑主体占地中心的场地标高，南侧人行立面朝 +Z，东侧设备立面朝 +X。外墙主体 31.20 × 19.20 m，女儿墙压顶距场地 10.60 m。含屋面风罩、雨棚和落水管的整体包围盒约为 33.33 × 21.12 × 10.80 m，依次为宽、进深、高。场地、路面和两处入口的示例铺装由页面单独绘制。

| 节点 | 内容或示例落位 |
| --- | --- |
| `BUILDING` | 用于移动、旋转及整栋拾取。 |
| `LEVEL_01` | 首层完成面 +0.18 m，含门厅、收货带与首层立面。 |
| `LEVEL_02` | 二层完成面 +5.20 m，含上部围护、梯井护栏和通向屋面检修口的固定梯。 |
| `ROOF` | 独立屋面、女儿墙、排风罩和检修盖。北侧两个汇水口分别接外墙落水管。 |
| `HATCH_COVER` | 检修盖的活动部分，包含盖板、活动轴套和内外锁柄。展示页中为闭合状态。复用时可绕本地 +X 轴从 0 转到 π/2，固定铰座留在父节点 `HATCH_HINGE_AXIS` 上。 |
| `ENTRY_PEDESTRIAN` | 门槛外侧中心 `(-8.45, 0.18, 9.60)`，门洞 1.80 × 2.45 m，出门朝 +Z。 |
| `ENTRY_EQUIPMENT` | 门槛外侧中心 `(15.60, 0.18, 4.65)`，门洞 3.60 × 3.85 m，出门朝 +X。卷帘静止时下沿距门槛 2.75 m。 |

把步道或前坪接到对应入口节点的 Y 高程。展示页的人行门前留出 2.44 m 宽的平台，左右沿步道接坡，设备门前的坡脚与车行面齐平。按门的位置布置园区通行时，可用这两处核对方向和高差。

楼号独立在 `Building ID replaceable graphic`，替换贴图时保留方形版面。也可以通过下面的脚本改楼号后重新导出。模型尺寸为原创园区样板。位置、门洞尺寸与页面读数共用同一份[布局数据](layout.json)。

## 构造与素材

- 保温金属墙板参考 Kingspan 的竖装接缝和 Shadowline 板面。四面外墙的浅折纹由脚本按 80 mm 周期绘制成一张共用法线贴图。板间接缝、转角和门窗收边使用实体几何。板块尺寸及折纹参数均为本样板选值。[Kingspan KS Series 竖装节点](https://kipna.kingspan.com/hubfs/Website/US%20and%20CA/Documents/kingspan-ks-series-installation-guide-en.pdf#page=29) · [Kingspan 数据中心板型图，第 16 页](https://kipna.kingspan.com/hubfs/Website/US%20and%20CA/Documents/kingspan-data-center-solutions-guide-us.pdf#page=16)
- 设备门的帘片、两侧导轨、卷筒罩、底梁和密封条参照 Cookson 的公开部件图。 [Cookson 卷帘门部件图](https://www.cooksondoor.com/architect-tools-and-resources/rolling-door-101)
- 屋面女儿墙、卷材搭接与汇水口参照 Carlisle 的屋面细部图。 [Carlisle TPO/PVC Field Guide](https://www.carlislesyntec.com/en/Document-Viewer/thermoplastics-tpopvc-field-guide/n26FOLgbAE69fBtC_lb0RA)
- 屋面检修盖的内外锁柄与开启方向参考 BILCO 的单扇检修盖说明，铰座、盖框、锁柄均自行建模。[BILCO 屋面检修盖操作说明](https://www.bilco.com/Content/BILCO/Documents/RH-Instructions.pdf)
- 混凝土沿用《入线》保存的 Rough Concrete。室外墙脚与示例铺装使用颜色和法线贴图，室内封闭地坪和屋面卷材只取法线细节，分别调整颜色、平铺比例、粗糙度和法线强度。作者 Dimitrios Savva，Poly Haven，CC0 1.0。 [Rough Concrete](https://polyhaven.com/a/rough_concrete) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 三块牌面的文字使用 Noto Sans SC，模型嵌入牌面栅格图。字库由 Google 与 Adobe 的 Noto CJK 项目提供，按 SIL Open Font License 1.1 发布。 [Noto Sans SC 来源](https://github.com/google/fonts/blob/main/ofl/notosanssc/upstream_info.md) · [OFL 1.1](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)

```sh
python3 designs/data-center-building/artwork.py --font NotoSansSC-VF.ttf --label B --out /tmp/building-artwork
blender --background --factory-startup --python-exit-code 1 --python designs/data-center-building/build_model.py -- --artwork /tmp/building-artwork
node scripts/pack-glb.mjs designs/data-center-building/building.glb
node scripts/meshopt-glb.mjs compress designs/data-center-building/building.glb
```

模型使用 [Meshopt 压缩](../../docs/model-reuse.md#解压-meshopt)。
