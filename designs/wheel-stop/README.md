# 车挡 · Wheel Stop

[打开作品](https://zzugbb.github.io/Goldfleck/designs/wheel-stop/)

在园区停车区布置车位末端时，可以用这个样板核对挡轮器如何对齐车位，以及轮胎停住时车头会占用多少步道。单件可放入《路侧》的停车区，或在数字孪生沙盘中沿多个车位重复布置。

## 观察和读数

- 「挡轮器单件」可绕看两条长边、两端和底面。四个固定孔从正面看由左至右编号。从上方斜看时，点可见的椭圆形孔口，就能放大承托台阶和下方小孔。翻到单件下方点同一孔，可以看见底面出口的倒角。近景标题显示孔号，选择「固定孔近景」可从底面翻回同一孔的上口。下载件采用安装前状态。
- 「车位俯视」查看两轮、车位线、路缘和步道。「停车侧视」中，圆点跟随靠近观察者一侧的胎面接点，被路缘遮住时隐藏。放大或平移到画面边缘，说明文字会移到接点的另一侧。橙线从保险杠最前端投到脚下的铺装、路缘或沥青面，绿线量出可用步道的水平宽度。车位示例展示装好孔塞的状态。调节「车挡中心至路缘」，两视图会沿用同一个位置。
- 样板车位宽 2.80 m、深 5.10 m。路缘临车面为基准，步道宽 1.80 m，路缘高 150 mm。样板小车的平面轮廓长 4.40 m、宽 1.73 m，两轮中心距 1.40 m，轮胎直径 640 mm、宽 195 mm，前轴中心至前保险杠的水平距离为 860 mm。这些是场景设定。
- 计算将轮胎视为停在平地上的刚性圆，沿来车方向求它首次接触挡轮器剖面的位置，再从轴心量到前保险杠。若车头伸过路缘，就从步道全宽中扣除伸入量。默认车挡中心距路缘 480 mm，车头伸入约 118 mm，步道剩余约 1.682 m。调整到 900 mm 时，车头收回车位，步道保有全宽。

## 模型复用

[挡轮器单件 GLB](wheel-stop.glb) 以米为单位，安装面中心为原点。Y 轴朝上，X 轴沿 1.65 m 长边，+Z 朝来车一侧。将原点放在停车位中心线与预定的车挡安装横线交点。车轮、保险杠轮廓、铺装与量线属于展示场景，下载件只包含橡胶本体和反光嵌片。

根节点 `WHEEL_STOP` 下可分别取用 `BODY` 和 `REFLECTORS`。两侧长面各有五段反光标，两个短端各有一片。四个孔沿顶面中线均布。实体与计算共用[剖面和孔位数据](profile.json)，[停车几何](layout.ts)可单独复用。

## 构造与素材

- 外廓 1,650 × 150 × 100 mm、四个固定点、黑色再生橡胶与黄色反光标参考 Saferoads K1402000。两侧和端部嵌片的数量、走向与外形参照原厂俯视和立面图。孔间距约 450 mm、端部偏距约 150 mm 由图形比例估取。孔内台阶、倒角和颗粒纹理按样板建模。[原厂规格与实拍](https://www.saferoads.com.au/rubber-wheel-stop) · [产品数据表](https://www.saferoads.com.au/upload/files/DS_Rubber%20Wheel%20Stop.pdf) · [外形尺寸图](https://www.saferoads.com.au/upload/images/RUBBER%20WHEEL%20STOP.jpg)
- 车位视图中的黑色孔塞参考原厂装配说明第 2 页。退距、车型和净宽读数用于比较本样板的布局。[原厂装配说明](https://www.saferoads.com.au/upload/files/INSSOP003-7-Install-Wheelstop.pdf#page=2)
- 近景按原厂照片表现模压胶面上压平的胶粒、零星孔点，以及黄色反光条在日光下的细颗粒。十二片反光条嵌入带斜唇的浅槽，胶粒与嵌片边缘的微观尺度按照片估取。孔壁使用周向连续的纹理。[原厂近照](https://www.saferoads.com.au/media/rubber-wheel-stops.jpg)
- 挡轮器、场地、车轮、材质和贴图由碎金原创，封面取自作品实景。原厂图文仅用于对照，模型采用无品牌外观。原创资源采用 [Apache-2.0](../../LICENSE)。

## 重新导出

在仓库根目录运行 Blender 和项目的无损打包工具。橡胶与反光面的贴图随 GLB 内嵌。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/wheel-stop/build_model.py -- --out /tmp/wheel-stop-raw.glb
node scripts/pack-glb.mjs /tmp/wheel-stop-raw.glb /tmp/wheel-stop-dedup.glb
node scripts/meshopt-glb.mjs compress /tmp/wheel-stop-dedup.glb designs/wheel-stop/wheel-stop.glb
```

需要普通 GLB 时，运行 `node scripts/meshopt-glb.mjs unpack designs/wheel-stop/wheel-stop.glb /tmp/wheel-stop.glb`。
