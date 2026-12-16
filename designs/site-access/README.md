# 进场 · Site Access

[打开作品](https://zzugbb.github.io/Goldfleck/designs/site-access/)

园区大件设备在发车前核对进场路线的样板。选西门或东门，点右侧读数定位到门岗、弯道或卸货位。弯道滑块展示车辆从切入到切出的姿态，俯视图便于核对扫掠带和路缘。切换高、低车厢可以观察同一入口的顶部余量如何改变。

## 样板口径

- 门岗按车身居中且道闸抬起核对。最小单侧净空取门框净宽与含后视镜车宽之差的一半。东门净高 3.62 m，3.82 m 的高车厢差 0.20 m，3.48 m 的低车厢余 0.14 m。
- 弯道按刚性双轴车的后轴走圆弧。用含后视镜宽度的矩形外廓纳入车头和车尾。每条径向射线与转弯中各姿态的外廓求区间，得到扫掠图形。内缘量至内侧路缘带，外缘量至外侧路缘带，转向用内前轮所需的角度核对，计算为 `atan(轴距 / (后轴半径 - 半前轮轮距))`，模型按各自的内外轮角度显示。西门路线的两侧余量分别为 0.25 m 和 0.32 m。
- 卸货位核对静态停靠。把车辆停靠偏移计入两侧余量，取较窄侧 0.31 m。调节板按样板允许高差扣去车厢地板与月台的实际高差，余 0.15 m。模型中停靠位用地面轮廓表示，近景抬起分节门以查看内置调节板和坑槽边框。虚线连接段和倒车过程待核对。

页面中的尺寸是演示台账。余量是几何净差，现场核对时还需使用实际车辆、测绘、装载和作业要求。

## 构造参考

- [Austroads 设计车辆和低速转弯扫掠](https://austroads.gov.au/publications/road-design/ap-g34)
- [FAAC 起落式道闸](https://www.faac.co.uk/barriers/b680-automatic-barrier)
- [Isuzu 厢式车驾驶室、底盘和轮胎实拍](https://www.isuzucv.com/en/app/site/pdf?file=nrr_gas_specs_2024.pdf#page=1)
- [ASSA ABLOY 卸货位缓冲器、门封和调节板](https://www.assaabloy.com/au/en/solutions/products/industrial-doors/loading-dock-equipment/dock-levelers/assa-abloy-dl6120st-stepdock-inside)

## 下载与重建

原创场地、车辆和卸货设施模型采用 [Apache-2.0](../../LICENSE)。

GLB 以米为单位，Y 轴向上。门岗、弯道、卸货区和车辆都有独立命名节点，车辆可调高度的车厢、前轮和卸货位分节门也可单独控制。沥青、草地和混凝土材质内嵌在模型中。页面的路线和读数标注由数据生成。

```sh
node --experimental-transform-types --no-warnings designs/site-access/build-model.mjs
node --experimental-transform-types --no-warnings --test designs/site-access/site-access.test.mjs
```
