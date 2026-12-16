# 备电 · Centum Force

[打开作品](https://zzugbb.github.io/Goldfleck/designs/standby-power/)

园区室外备用电源布置用的单体模型。打开整机后，可以切换到侧面和端面的检修门，再区分侧面进风、箱顶风机排热和双筒排烟。园区总览用设备朝向，巡检页可以沿用同样的部件近景。

- **尺寸**　康明斯 Centum Force C2500D5A-PB 的 40 英尺高箱外廓为 **12.192 × 2.438 × 2.896 m**。箱顶双排烟筒依照片比例重建，模型总高 **3.400 m**。五金细尺寸和背向侧板也按公开图像比例估算。 [康明斯原厂数据表](https://cdn.ade-power.com/assets/pdf/generators/cummins/cummins-c2500d5a-pb-data-sheet.pdf#page=2)
- **外观构造**　按图册正立面和两端视图复原压纹面板、侧面双扇门、窄通风百叶和控制窗。顶置六组风机与带防雨盖的双排烟筒参照图册中的现场安装照片。箱体处于合门停机状态，资产范围为设备外观和可见构造。 [现场照片](https://mart.cummins.com/imagelibrary/data/assetfiles/0077857.pdf#page=2) · [原厂构造图](https://mart.cummins.com/imagelibrary/data/assetfiles/0077857.pdf#page=4) · [多角度现场照片](https://ade-power.com/generators/cummins/c2500d5a-pb)
- **导入**　[centum-force.glb](centum-force.glb) 采用米制、Y 轴向上，原点在箱底中心。带控制窗的检修面朝 +Z，电气端双开门朝 +X，散热风机舱在 −X 一侧。门、百叶、风机和烟筒分组保留，贴图内嵌。

自建发电机组外观模型及程序化贴图采用 [Apache-2.0](../../LICENSE)。

在 Blender 中重建并复核导出件：

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/standby-power/build_model.py
node --test designs/standby-power/model.test.mjs
```

在 Blender 命令末尾加 `-- --blend` 可同时生成未合并网格的可编辑源文件。
