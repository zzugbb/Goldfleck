# 层见 · 园区办公楼

[打开作品](https://zzugbb.github.io/Goldfleck/designs/campus-section/)

[`campus.glb`](campus.glb) 是一块 58 × 41 米的模拟园区地块，含一栋五层办公楼、入口广场、车道及绿化。模型以米为单位，Y 轴朝上，主入口朝 +Z。树干、枝条和叶片都是网格几何，石材、沥青和屋面砾石的纹理随 GLB 一起导出。

| 节点 | 内容 | 楼面标高 |
| --- | --- | --- |
| `SITE` | 地块、铺装、道路与绿化 | |
| `LEVEL_01` | 首层大堂 | 0.0 m |
| `LEVEL_02` | 办公层 | 4.1 m |
| `LEVEL_03` | 办公层 | 7.7 m |
| `LEVEL_04` | 办公层 | 11.3 m |
| `LEVEL_05` | 办公层 | 14.9 m |
| `ROOF` | 屋顶和设备区 | 18.5 m |

做楼层查看时，按节点名控制显隐即可。查看三层时，可以保留地块和一、二层，隐藏四、五层及屋顶。需要把目标层接入自己的场景时，可直接从 GLB 中提取对应节点。楼层节点下的 `Structure`、`Facade` 和 `Fitout` 分别对应结构、立面和室内陈设。室内布局用于演示楼层查看。

原创建筑、植被模型及程序化贴图采用 [Apache-2.0](../../LICENSE)。

建筑几何由 [Blender 脚本](build_model.py) 生成。[植物几何](campus_plants.py)和[表面纹理](campus_surfaces.py)可以分别调整。从仓库根目录运行下列命令会重新生成同目录的 `campus.glb`。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/campus-section/build_model.py
```
