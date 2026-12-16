# 箱变 · Terra 6C

[打开作品](https://zzugbb.github.io/Goldfleck/designs/compact-substation/)

用于园区外景布置的户外钢壳箱式变电站单体。按 ABB Terra 6C 钢制外壳建模，原厂 6° 屋盖版本外廓为 **2734 × 1534 × 1997 mm**。端面门、双联散热百叶、深色屋盖和混凝土底座以原厂实物图为参照。背向门板、锁具及其余细尺寸为基于图册比例的外观建模。资产范围为闭门外壳与底座。 [ABB 外形尺寸与结构](https://library.e.abb.com/public/18da47cd9df9a4a3c1257b1300573565/Product%20Sheet%20Terra%206C%20GB.pdf#page=1) · [ABB 实物图](https://webimages.imagebank.abb.com/public/default/product/9AAC30403436/presentation)

[terra-6c.glb](terra-6c.glb) 采用米制，Y 轴朝上，落地原点为底座中心。散热长面朝 +Z，原厂照片中可见的端面门朝 +X。钢壳、顶盖、端面门及混凝土底座均保留独立节点。预览照明和地面属于展示环境，导出件只含设备与底座。

自建箱变外壳与底座模型采用 [Apache-2.0](../../LICENSE)。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/compact-substation/build_model.py
node --test designs/compact-substation/model.test.mjs
```

若需继续在 Blender 中编辑，可在生成命令末尾添加 `-- --blend`，同目录会生成压缩后的 `terra-6c.blend`。
