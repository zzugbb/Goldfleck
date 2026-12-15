# 入线 · Cable Entry

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cable-entry/)

园区备用电源巡检从一张设备卡出发。打开「地下剖面」后，沿 `FE-01` 找到柴发出线箱 `GE-01`、电缆井 `EP-01` 和外墙接线盒 `JB-01`。选右侧节点或点画布上的标注，会切到对应近景。电缆井近景可同框核对井壁的两侧管口。两只端箱各有四个端接，线缆在井内连续通过。外墙盒背面的套管是入楼边界，样板电缆止于盒内端子。

- 「地表」恢复井盖和闭合端箱，可核对场坪上的对位。「地下剖面」移开前侧地表、井盖和井壁，可沿完整护管查看走向。选到端箱近景时，再打开对应护管和箱盖。「背面」可查看柴发后侧或直接定位墙后法兰。「回到全线」恢复当前视图的总览。
- 手机点清单后可回到模型，再用「回到核对清单」返回原行。模型支持拖动、缩放，也可在画布获焦后用方向键旋转、加减号缩放。
- 标高以样板铺面为 `Y=0`。井壁两侧管口轴线标高为 `−0.670 m`，两端箱底板下沿分别为 `+0.445 m` 和 `+0.565 m`，与页面显示的毫米值共用 `data.ts` 中的坐标。

## 构造参考

| 部位 | 建模依据 |
| --- | --- |
| 柴发出线箱 | 按康明斯通用构造图核对出线箱的下部穿线、护口和端子位置关系。箱体、孔位以及四根线缆的排布为样板配置。[Cummins Power Topic 9018，图 1](https://mart.cummins.com/imagelibrary/data/assetfiles/0056636.pdf#page=2) |
| 电缆井 | 参考预制拉线井的井体、可移走的盖板、拉线环和井壁开口。样板井室净尺寸按名义 3 × 2 × 3 英尺换算为 0.9144 × 0.6096 × 0.9144 m。圆孔位置、壁厚和穿管路径为样板配置。[Oldcastle Precast 构造图 264-UEP2436PB](https://oldcastleinfrastructure.com/wp-content/uploads/2018/11/8723_TX_HOU_2x3_EPB.pdf) |
| 外墙入线盒 | 参考电缆和导管穿墙时的套管与环形密封关系。接线盒造型、后方穿墙节点、两侧保护管及线路为原创样板。[Eaton 电缆与导管穿墙密封](https://www.eaton.com/ca/en-gb/catalog/environmental-seals-fire-seals/thru-wall-barrier-cable-and-conduit-sealing-device.html) |

柴发为原创机组外壳，四侧百叶由真实开口、斜折板、后网和内腔组成。检修门、撬架和支脚分别建模。百叶构造参考 [Greenheck 的剖视图](https://content.greenheck.com/public/DAMProd/Original/10002/ESD-401SM_submittal.pdf#page=1)，尺寸和角度为样板值。建筑采用局部外墙和转角样板。转至墙后可查内衬、泛水和套管的压紧法兰。以上资料用于核对构造，可见标高、管径和电缆布置均用于三维界面样板。

## 材质与许可

| 材质 | 作者、来源与许可 | 项目中的处理 |
| --- | --- | --- |
| Brown Mud | Rob Tuytel · [Poly Haven](https://polyhaven.com/a/brown_mud) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 将颜色和法线图降采样至 1536 像素，AO、粗糙度及金属度组合图降采样至 768 像素并重新编码。按米制坐标贴合局部起伏的剖面，埋入碎石和分层颜色由原创建模补充。 |
| Rough Concrete | Dimitrios Savva · [Poly Haven](https://polyhaven.com/a/rough_concrete) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 将颜色和法线图降采样至 896 像素，微调颜色饱和度和对比度后重新编码，用于铺面、井室和基础。铺面接缝、井壁孔位及台基边缘采用独立几何。 |

`materials/` 保存参与生成的贴图，导出的 GLB 已嵌入这些贴图。设备、管线、井体和场地几何为原创。漆面、镀锌件和铸铁的微表面由 `finish-maps.mjs` 生成，随 GLB 内嵌颜色、法线和粗糙度贴图。两端立管用带橡胶衬垫的抱箍和螺栓固定。

## 下载与复用

[cable-entry.glb](cable-entry.glb) 采用米制，Y 轴向上，原点为井室中心在地坪上的投影。`Generator_Outlet`、`Pull_Box`、`Building_Inlet` 和 `Feeder_FE01` 是可独立提取的节点。两组端箱盖板和 `Pull_Box_Cover` 保留独立节点，井盖和管路半壳完整导出。导入自己的园区时可以隐藏 `Terrain`，保留设备与地下连接。

- 剖切时隐藏 `Terrain_Foreground`、`Terrain_Service_Strip`、`Pull_Box_Cover`、`Pull_Box_Front_Wall`、`Pull_Box_Front_Frame`。端箱近景再隐藏对应的 `Duct_*_Front` 和 `*_Cabinet_Cover`。
- 每个主节点包含 `*_Surface_Anchor` 和 `*_Section_Anchor` 供标注与取景定位，`Building_Inlet_Rear_Anchor` 对准墙后压紧法兰。`FE01_Cable_1` 至 `FE01_Cable_4` 的 GLB 额外属性记录 `from` 和 `to`，指向两端同号的 `Terminal_*`。
- `data.ts` 包含节点编号、标高、取景和线缆路径。换成项目台账中的数据时，可沿用清单与三维的联动方式。

下载的 GLB 用 Meshopt 无损打包几何，网页和 Blender 5.2.3 已实测。其他工具可使用下列还原命令生成普通 GLB。

```sh
node scripts/meshopt-glb.mjs unpack designs/cable-entry/cable-entry.glb /tmp/cable-entry-unpacked.glb
```

重新生成发布模型时，先去重，再进行无损压缩。

```sh
node --experimental-transform-types designs/cable-entry/build-model.mjs
node scripts/pack-glb.mjs designs/cable-entry/cable-entry.glb
node scripts/meshopt-glb.mjs compress designs/cable-entry/cable-entry.glb
node --experimental-transform-types --test designs/cable-entry/model.test.mjs
```
