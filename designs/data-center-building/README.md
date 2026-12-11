# 机房楼 · 数据中心园区楼栋

在园区总览布置 B 栋或 C 栋时，用这栋模型核对楼栋朝向、人行步道和设备前坪的接入位置。展示页的道路和接坡是落位示例。模型里保留首层门厅、设备接收带和连到二层的楼梯，设备摆放空间可交给使用方配置。

- 转动「整栋」可看四面立面。「二层」隐藏屋面，「首层」再隐藏二层。
- 点「人行入口」「设备入口」或场景里对应的门体，镜头到实际门洞。右侧给出门洞宽与高。「屋面」从北侧查看卷材搭接和汇水口。
- 手机上从清单看近景后，可用「返回当前条目」回到原按钮。

## 模型复用

[building.glb](building.glb) 以米为单位，Y 轴朝上。原点在建筑主体占地中心的场地标高，南侧人行立面朝 +Z，东侧设备立面朝 +X。外墙主体 31.20 × 19.20 m，女儿墙压顶距场地 10.60 m。含屋面风罩、雨棚和落水管的整体包围盒约为 33.33 × 21.01 × 10.78 m，依次为宽、进深、高。场地、路面和两个示意接坡由页面单独绘制。

| 节点 | 内容或示例落位 |
| --- | --- |
| `BUILDING` | 用于移动、旋转及整栋拾取。 |
| `LEVEL_01` | 首层完成面 +0.18 m，含门厅、收货带与首层立面。 |
| `LEVEL_02` | 二层完成面 +5.20 m，含上部围护与楼梯井。 |
| `ROOF` | 独立屋面、女儿墙、风罩、检修口和汇水口。 |
| `ENTRY_PEDESTRIAN` | 门槛外侧中心 `(-8.45, 0.18, 9.60)`，门洞 1.80 × 2.45 m，出门朝 +Z。 |
| `ENTRY_EQUIPMENT` | 门槛外侧中心 `(15.60, 0.18, 4.65)`，门洞 3.60 × 3.85 m，出门朝 +X。卷帘静止时下沿距门槛 2.75 m。 |

把步道或前坪接到入口节点的 Y 高程，可用两处朝向分别布置建筑前后通行。楼号独立在 `Building ID replaceable graphic`，替换贴图时保留方形版面。也可以通过下面的脚本改楼号后重新导出。位置、门洞尺寸与页面读数共用 [layout.json](layout.json)。模型尺寸为原创园区样板。

## 构造与素材

- 保温金属墙板参考 Kingspan 的竖装节点与接缝。此处自行建模，面板分缝、开口及收边按本作品布置。 [Kingspan KS Series 竖装节点](https://kipna.kingspan.com/hubfs/Website/US%20and%20CA/Documents/kingspan-ks-series-installation-guide-en.pdf#page=29)
- 设备门的帘片、两侧导轨、卷筒罩、底梁和密封条参照 Cookson 的公开部件图。 [Cookson 卷帘门部件图](https://www.cooksondoor.com/architect-tools-and-resources/rolling-door-101)
- 屋面女儿墙、卷材搭接与汇水口参照 Carlisle 的屋面细部图。 [Carlisle TPO/PVC Field Guide](https://www.carlislesyntec.com/en/Document-Viewer/thermoplastics-tpopvc-field-guide/n26FOLgbAE69fBtC_lb0RA)
- 混凝土、地坪和屋面沿用《入线》保存的 Rough Concrete。作者 Dimitrios Savva，Poly Haven，CC0 1.0。按各表面调整平铺比例及法线强度，部分材质只使用法线图。 [Rough Concrete](https://polyhaven.com/a/rough_concrete) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 三块牌面的文字使用 Noto Sans SC，模型嵌入牌面栅格图。字库由 Google 与 Adobe 的 Noto CJK 项目提供，按 SIL Open Font License 1.1 发布。 [Noto Sans SC 来源](https://github.com/google/fonts/blob/main/ofl/notosanssc/upstream_info.md) · [OFL 1.1](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)

```sh
python3 designs/data-center-building/artwork.py --font NotoSansSC-VF.ttf --label B --out /tmp/building-artwork
blender --background --factory-startup --python-exit-code 1 --python designs/data-center-building/build_model.py -- --artwork /tmp/building-artwork
node scripts/pack-glb.mjs designs/data-center-building/building.glb
node scripts/meshopt-glb.mjs compress designs/data-center-building/building.glb
```

需要普通 GLB 时，运行 `node scripts/meshopt-glb.mjs unpack designs/data-center-building/building.glb /tmp/building.glb`。
