# 冷机 · Trane Sintesis

[打开作品](https://zzugbb.github.io/Goldfleck/designs/air-cooled-chiller/)

园区风冷冷水机组的独立模型。先用整机确认进风长边、顶部排风和水管接入端，再在冷冻水接口近景核对供回水方向。部件视角还可用于查看风机、微通道冷凝器、螺杆压缩机和控制柜。

- **机型尺寸**　RTAF 245 SE SN，标准效率与标准噪声配置。机身长 × 宽 × 高为 **6.770 × 2.200 × 2.584 m**。配置为两台螺杆压缩机、两排共 12 台 Ø800 mm 轴流风机和 12 片微通道冷凝器。 [原厂尺寸表](https://www.trane.com/content/dam/Trane/Commercial/lar/es/product-systems/catalog/sintesis_prime_rtaf_air-cooled_chiller.pdf#page=30) · [原厂配置表](https://www.trane.com/Resources/Partners/a41a3b61-a631-48b1-a8d8-3f25d0783c05/documents/RLC-SVX032B-GB_1225.pdf#page=11)
- **冷冻水接口**　两程壳管蒸发器采用 DN150 沟槽接口。从机外面对水室，左口出水，通向园区冷冻水供水管。右口进水，接园区回水管。水室有顶部放气和底部排水接头。现场阀组和外接管按各项目另行布置。 [原厂接管示意](https://www.trane.com/Resources/Partners/a41a3b61-a631-48b1-a8d8-3f25d0783c05/documents/RLC-SVX032B-GB_1225.pdf#page=121)
- **冷媒回路**　两个回路各有独立油分离器，压缩机排气先经过油分离器再到冷凝器，分离出的油从下部返回压缩机。模型表现了这段可见配管，设备位置和弯管尺寸按公开资料比例复原。 [原厂冷媒与润滑回路](https://www.trane.com/Resources/Partners/a41a3b61-a631-48b1-a8d8-3f25d0783c05/documents/RLC-SVX032B-GB_1225.pdf#page=171)
- **外观依据**　钣金、压缩机、管口中心及五金细节按原厂外形图和同系列实拍比例复原。模型用于园区摆位和可视化，施工接管定位以实际订货图为准。 [原厂系列外形图](https://www.tranehk.com/files/Products/RLC-PRC046D-GB_0416.pdf#page=51) · [同系列整机实拍](https://www.hosbv.com/en/product/10321/waterchillers/Trane-RTAF-280-XE-SN.html)
- **模型导入**　[trane-rtaf-245.glb](trane-rtaf-245.glb) 采用米制，Y 轴向上，原点位于底部机架中心。冷冻水接管端朝 +X，控制柜端朝 −X。水室、两个管口、风机、冷凝器模块、压缩机和柜门保留命名节点，材质与纹理均嵌入文件。

自建冷水机组模型及内嵌材质采用 [Apache-2.0](../../LICENSE)。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/air-cooled-chiller/build_model.py
node --test designs/air-cooled-chiller/model.test.mjs
```

在 Blender 命令末尾加 `-- --blend` 可同时输出可编辑源文件。
