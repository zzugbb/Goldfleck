# 冷塔 · BAC FXV

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cooling-tower/)

园区闭式冷却塔摆位与工艺流体接管核对样板。整机用于判断风道、接管和检修的朝向，工艺水近景把上出口和下入口直接标在管口上。外置喷淋泵、吸水管和立管组成独立的喷淋回路。

- **机型与尺寸**　BAC FXV-0806A-16D-H，单进风、标准风机外廓。原厂图表的 W × L × H 为 8′6″ × 6′0″ × 12′7″，即 **2.591 × 1.829 × 3.835 m**。接管侧的泵外伸 P 为 **0.457 m**，含泵总深 **2.286 m**。 [原厂立面与接口方向](https://baltimoreaircoil.com/download_api_endpoint/5842/B014_PAHBvi_FXV_ED_20230630.pdf#page=5) · [原厂型号尺寸表](https://baltimoreaircoil.com/download_api_endpoint/5842/B014_PAHBvi_FXV_ED_20230630.pdf#page=6)
- **造型依据**　使用原厂构造图和系列现场照交叉核对。外观包含闭合的检修门、下部集水盘、单侧进风格栅、塔顶轴流风机和外露喷淋管。五金、接口中心局部尺寸、风机护网和泵体按其公开图像比例复原。现场外接管和检修平台属于站点布置。 [原厂零件图](https://baltimoreaircoil.com/download_api_endpoint/5229/FXV_CCCT_PartsMap_20220405.pdf#page=1) · [原厂现场照片](https://baltimoreaircoil.com/sites/default/files/2020-03/FXV_4.png)
- **导入**　[bac-fxv-0806.glb](bac-fxv-0806.glb) 采用米制。Y 朝上，原点在集水盘支承面中心，接管与检修面朝 +Z，单进风面朝 +X。进出水口、风机、格栅、泵、立管和检修门保留独立节点。

自建冷却塔模型采用 [Apache-2.0](../../LICENSE)。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/cooling-tower/build_model.py
node --test designs/cooling-tower/model.test.mjs
```

在 Blender 命令末尾加 `-- --blend` 可同时输出可编辑源文件。
