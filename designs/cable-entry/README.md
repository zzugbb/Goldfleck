# 入线 · Cable Entry

园区备用电源巡检从一张设备卡出发。打开「地下剖面」后，沿 `FE-01` 找到柴发出线箱 `GE-01`、电缆井 `EP-01` 和外墙接线盒 `JB-01`。选右侧节点或点画布上的标注，会切到对应近景。电缆井近景可同框核对井壁的两侧管口。两只端箱各有四个端接，线缆在井内连续通过。外墙盒背面的套管是入楼边界，样板电缆止于盒内端子。

- 「地表」恢复井盖和闭合端箱，可核对场坪上的对位。「地下剖面」移开前侧地表、井壁和半边保护管。「回到全线」恢复当前剖切方式的总览。
- 手机点清单后可回到模型，再用「回到核对清单」返回原行。模型支持拖动、缩放，也可在画布获焦后用方向键旋转、加减号缩放。
- 标高以样板铺面为 `Y=0`。井壁两侧管口轴线标高为 `−0.670 m`，两端箱底板下沿分别为 `+0.445 m` 和 `+0.565 m`，与页面显示的毫米值共用 `data.ts` 中的坐标。

## 构造参考

| 部位 | 建模依据 |
| --- | --- |
| 柴发出线箱 | 原创裁取场景。按康明斯通用构造图核对下进线、出线箱底部护口和端子位置关系。箱体、孔位以及四根线缆的排布为样板配置。[Cummins Power Topic 9018，图 1](https://mart.cummins.com/imagelibrary/data/assetfiles/0056636.pdf#page=2) |
| 电缆井 | 参考预制拉线井的井体、可移走的盖板、拉线环和井壁开口。样板井室净尺寸按名义 3 × 2 × 3 英尺换算为 0.9144 × 0.6096 × 0.9144 m。圆孔位置、壁厚和穿管路径为样板配置。[Oldcastle Precast 构造图 264-UEP2436PB](https://oldcastleinfrastructure.com/wp-content/uploads/2018/11/8723_TX_HOU_2x3_EPB.pdf) |
| 外墙入线盒 | 参考电缆和导管穿墙时的套管与环形密封关系。接线盒造型、后方穿墙节点、两侧保护管及线路为原创样板。[Eaton 电缆与导管穿墙密封](https://www.eaton.com/ca/en-gb/catalog/environmental-seals-fire-seals/thru-wall-barrier-cable-and-conduit-sealing-device.html) |

GLB 的几何和材质由本仓库程序生成，沿用碎金《井下》的矿物表面生成程序。以上资料用于核对构造，可见标高、管径和电缆布置均用于三维界面样板。

## 下载与复用

[cable-entry.glb](cable-entry.glb) 采用米制，Y 轴向上，原点为井室中心在地坪上的投影。`Generator_Outlet`、`Pull_Box`、`Building_Inlet` 和 `Feeder_FE01` 是可独立提取的节点。两组端箱盖板和 `Pull_Box_Cover` 保留独立节点，井盖和管路半壳完整导出。导入自己的园区时可以隐藏 `Terrain`，保留设备与地下连接。

- 剖切时隐藏 `Terrain_Foreground`、`Terrain_Service_Strip`、`Pull_Box_Cover`、`Pull_Box_Front_Wall`、`Pull_Box_Front_Frame` 与两段 `Duct_*_Front`。端箱近景再隐藏对应的 `*_Cabinet_Cover`。
- 每个主节点包含 `*_Surface_Anchor` 和 `*_Section_Anchor` 供标注与取景定位。`FE01_Cable_1` 至 `FE01_Cable_4` 的 GLB 额外属性记录 `from` 和 `to`，指向两端同号的 `Terminal_*`。
- `data.ts` 包含节点编号、标高、取景和线缆路径。换成项目台账中的数据时，可沿用清单与三维的联动方式。

```sh
node --experimental-transform-types designs/cable-entry/build-model.mjs
node scripts/pack-glb.mjs designs/cable-entry/cable-entry.glb
node --experimental-transform-types --test designs/cable-entry/model.test.mjs
```
