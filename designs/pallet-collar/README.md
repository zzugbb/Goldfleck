# 围板箱 · Pallet Collar

在园区收货界面放置一件待转运的货物时，需要先确定底托朝哪边、搬运车从哪面接近，以及围板叠多高。《围板箱》取自维护场坪的周转堆位这个使用场景。它也可以放在《机房楼》的设备接收带，或随《尾板》布置车后卸货区。

## 检查与复用

- 切换裸托、单层、双层，可以从同一位置比较 144、339、534 mm 三档高度。底托名义占地为 1,200 × 800 mm。带围板时，角部金属件略微探出。布置相邻箱体可按下载模型实测的最大外廓约 1,213.1 × 813.1 mm 留位。
- 选择「入叉面」查看短端的两个叉孔，旋转到长侧可以看到轮子跨越底板时接触的斜边。「转角铰链」对准下层前右角，可看外侧铰片、定位片及箱内的紧固件。选择「整箱」回到当前层数的总览。
- [完整模型](case.glb) 默认双层、空箱、开顶。单位为米，GLB 的 Y 轴向上，X 轴沿 1.2 m 的长边，根节点 `PALLET_CASE` 的原点位于底托中心的地面投影。保留 `PALLET` 即可单用底托。`COLLAR_LOWER` 和 `COLLAR_UPPER` 可分别取出，相邻两层的安装高差为 0.195 m。

## 构造与素材

- 底托的三根底板、九个支承块、三根横板与五块面板，参照 EPAL 欧式托盘构造图。板材走向、底板上缘倒角和钉位可在底面与叉孔近景核对。[EPAL 欧式托盘规格](https://www.epal-pallets.org/eu-en/load-carriers/epal-euro-pallet) · [底托构造图，附录 1 第 6 页](https://www.epal-pallets.org/fileadmin/user_upload/ntg_package/Presse/EN/Supporting_material/PPWR-Conformity-declaration_EPAL-1_EN.pdf#page=6)
- 围板参考 KRONUS 的单板款，每层四块纵纹针叶材边板，板高 195 mm、厚 19.5 mm，四套镀锌铰链的板厚为 1.25 mm。外置定位片向下包住下一层。角部轮廓和铆点位置按同类五金的公开图样估建。模型采用无品牌外观。[KRONUS 单层围板规格与照片](https://www.kronus.eu/product/pallet-collars-1200-800/) · [Metal Piechowice 铰链图录，第 5 页](https://hingespalletcollars.com/filesmetalpiechowice/catalog_hingens.pdf#page=5) · [Beagle 双片铰链与八枚铆钉](https://www.beaglehardware.com/palthng1.html)
- 模型、材质、木纹贴图与封面均由碎金原创。长面按木纤维方向映射，切面单独映射端纹。八角铰片共用细锌晶的底色与粗糙度贴图，销轴和铆钉另用光洁的金属材质。原厂图纸和照片仅作构造参考。原创资源随项目采用 [Apache-2.0](../../LICENSE)。

## 重新导出

在仓库根目录用 Blender 运行建模脚本。贴图随建模生成并嵌入 GLB。发布过程先合并完全相同的数据，再无损压缩几何。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/pallet-collar/build_model.py -- --out /tmp/pallet-collar-raw.glb
node scripts/pack-glb.mjs /tmp/pallet-collar-raw.glb /tmp/pallet-collar-dedup.glb
node scripts/meshopt-glb.mjs compress /tmp/pallet-collar-dedup.glb designs/pallet-collar/case.glb
```

使用普通 GLB 的工具可以先运行 `node scripts/meshopt-glb.mjs unpack designs/pallet-collar/case.glb /tmp/pallet-collar.glb`。
