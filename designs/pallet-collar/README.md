# 围板箱 · Pallet Collar

[打开作品](https://zzugbb.github.io/Goldfleck/designs/pallet-collar/)

在园区收货界面放置一件待转运的货物时，需要先确定底托朝哪边、搬运车从哪面接近，以及围板叠多高。《围板箱》取自维护场坪的周转堆位这个使用场景。它也可以放在《机房楼》的设备接收带，或随《尾板》布置车后卸货区。

## 检查与复用

- 切换裸托、单层、双层，可以从同一位置比较 144、339、534 mm 三档高度。底托名义占地为 1,200 × 800 mm。带围板时，角部金属件略微探出。布置相邻箱体可按下载模型实测的最大外廓约 1,211.5 × 811.5 mm 留位。
- 选择「短端叉孔」或「长侧叉孔」，比较 227.5 mm 与 382.5 mm 的开口净宽。短端能看到地面，长侧能看到底板上缘的 45° 导角。「托盘底面」可直接查看三根底板。转到底面时，斜向补光会逐渐照亮底钉的压纹和木质压窝。
- 「下层铰链」和「上层铰链」分别对准前右角的两套五金，可看折边、轴套、内侧铆尾及跨过叠层接缝的定位片。查看上层会自动装回双层。选择「整箱总览」回到当前叠放方式，手机可用「返回条目」回到刚才的按钮。
- [完整模型](case.glb) 默认双层、空箱、开顶。单位为米，GLB 的 Y 轴向上，X 轴沿 1.2 m 的长边，根节点 `PALLET_CASE` 的原点位于底托中心的地面投影。保留 `PALLET` 即可单用底托。`COLLAR_LOWER` 和 `COLLAR_UPPER` 可分别取出，相邻两层的安装高差为 0.195 m。

## 构造与素材

- 底托的三根底板、九个支承块、三根横板与五块面板，参照 EPAL 欧式托盘构造图。面板的短钉进入横板，长钉穿过横板进入支承块。底面 27 枚钉帽藏在木质压窝里，由跑板接地。40、70、90 mm 三种钉长参考底托钉规格，压窝深度在样板中取 0.50 mm。[EPAL 欧式托盘规格](https://www.epal-pallets.org/eu-en/load-carriers/epal-euro-pallet) · [底托构造图，附录 1 第 6 页](https://www.epal-pallets.org/fileadmin/user_upload/ntg_package/Presse/EN/Supporting_material/PPWR-Conformity-declaration_EPAL-1_EN.pdf#page=6) · [Promet 托盘钉规格](https://www.prometsa.com.pl/en/epal-nails-nails-for-pallets)
- 围板参考 KRONUS 的单板款，每层四块纵纹针叶材边板，板高 195 mm、厚 19.5 mm，四套镀锌铰链的板厚为 1.25 mm。铰片从外表面折过锯切端，内侧卷耳与相邻铰片交错，共用一根销轴。定位片向下套住下一层外侧。角部轮廓和铆点位置按同类五金的公开图样估建。模型采用无品牌外观。[KRONUS 单层围板规格与照片](https://www.kronus.eu/product/pallet-collars-1200-800/) · [MyPalletsOnline 角部实拍，第 2 页](https://www.mypalletsonline.com/gb/index.php?controller=attachment&id_attachment=94#page=2) · [Metal Piechowice 铰链图录，第 5 页](https://hingespalletcollars.com/filesmetalpiechowice/catalog_hingens.pdf#page=5) · [Beagle 双片铰链与八枚铆钉](https://www.beaglehardware.com/palthng1.html)
- 放大底托时，可以沿钉帽边缘分辨木质压窝、平滑金属边和帽面的浅菱格。网纹钉帽参考工业包装用环纹钉的一种实物款式。网纹尺度和压印深浅由本作估建。[Industrispik Linan 环纹钉](https://industrispik.se/en/ring-nail/)
- 每块木料独立生成生长轮和枝节，长面、斜切面和端头可以追踪同一组纹路。转到斜光下，顺纹刨面有细微的纤维起伏，支承块的锯切端反光更散。八个箱角的锌晶沿铰片折边延续到箱内卷耳，两片铰翼分别取纹，销轴和铆头保留各自的金属光泽。
- 模型、材质、贴图与封面均由碎金原创，原厂图纸与照片仅作构造参考。原创资源随项目采用 [Apache-2.0](../../LICENSE)。

## 重新导出

在仓库根目录用 Blender 运行建模脚本。贴图随建模生成并嵌入 GLB。系统有 libjpeg-turbo 的 `jpegtran` 时，脚本会为木纹 JPEG 优化熵编码，保留解码后的像素。发布过程再合并完全相同的数据并无损压缩几何。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/pallet-collar/build_model.py -- --out /tmp/pallet-collar-raw.glb
node scripts/pack-glb.mjs /tmp/pallet-collar-raw.glb /tmp/pallet-collar-dedup.glb
node scripts/meshopt-glb.mjs compress /tmp/pallet-collar-dedup.glb designs/pallet-collar/case.glb
```

使用普通 GLB 的工具可以先运行 `node scripts/meshopt-glb.mjs unpack designs/pallet-collar/case.glb /tmp/pallet-collar.glb`。
