# 园区景观喷泉 · Plaza Fountain

[打开作品](https://zzugbb.github.io/Goldfleck/designs/fountain/)

![夜景预览](cover.jpg)

用于[主入口](../campus-entrance/README.md)旁的前庭、办公楼前广场或[绿化带](../greenbelt/README.md)之间的浅水景观。可查看低喷和高喷时的轮廓、灯色与水面倒影，再按需要取用水池或单个设备。

## 预览

- 默认夜景、冰蓝环灯、主喷 1.9 m。主喷高度以水面为基准，范围为 0.7–2.3 m，步长 0.1 m。相邻两组和外侧两组分别取主喷高度的 66% 和 42%。停喷时，空中的水滴继续落下，池面波纹逐渐平息。停喷后仍可单独开灯。拖动高度重新启喷，选色会开灯。
- 点击实体或清单查看无水的池体、冠状喷头、水下环灯、溢流槽和回水格栅。斜视、正面、俯视作用于当前构件。再次点选同一项、点击返回全景或归位回到整套。清单第 06 项「喷头总成」可同时查看喷头、环灯、三点支撑和引线。单看环灯或总成时也能换色。
- 拖动旋转，滚轮缩放，右键平移。触屏可单指旋转、双指缩放平移。画布获得焦点后可用方向键、加减键和 Home。系统开启减少动态效果时显示静态帧，仍可调整喷高和灯光。

## 坐标与复用

原创喷泉模型、独立构件及程序化贴图采用 [Apache-2.0](../../LICENSE)。

米制，Y 向上，+X 沿池长向右，+Z 朝前。整套和水池以底面中心为原点，池沿最高点 Y = 0.497，外廓 8.864 × 3.866 m，水面 8 × 3 m。池底饰面 Y = 0.145，水面和后壁溢流堰顶 Y = 0.405，水深 0.26 m。五组喷头轴线 Z = 0，X 依次为 −3.04、−1.52、0、1.52、3.04 m。

| 下载 | 复用方式 |
| --- | --- |
| [fountain.glb](fountain.glb) | 整套。Basin 为池体，Stations 下的 Jet0 至 Jet4 包含喷头、环灯、支座及引线。隐藏 StillWater 可移除全部静态水景，或仅隐藏其下 Spray0 至 Spray4 保留水面。 |
| [basin.glb](basin.glb) | 空池，含分块压顶、饰面、收边、后侧 Overflow 溢流槽和右前 Collector 回水格栅。五个供水孔内径 64 mm，两处排水孔内径 78 mm。各排水口的接管与法兰归在对应的 Overflow 或 Collector 节点下，随构件一起隐藏。接口通至底面，安装位置与整套相同。 |
| [nozzle.glb](nozzle.glb) | 以底部垫片中心为原点，安装到各轴线 Y = 0.145。中央直喷、内圈五孔和外圈十孔的出口中心 Y = 0.435。斜喷嘴下端平接套座，盖板由五颗内六角螺钉固定在壳体边缘。 |
| [light.glb](light.glb) | 以环灯底面中心为原点，安装到各轴线 Y = 0.237。外径 298 mm，中心通孔直径 112 mm。三根支柱和池底引线在整套的支架组中。 |

GLB 内嵌程序生成的石材、池砖和拉丝金属纹理。静态水景固定为默认喷高，主喷、弧形水束、水滴和局部涟漪随对应的 Spray 节点一起隐藏。页面按 [layout.ts](layout.ts) 的孔位及喷高替换为 [water.ts](water.ts) 的动态喷流、散落水滴、落水波纹和反射。飞行中的水滴按发射时的喷高和供水状态计算，两个落水圈取自内外圈喷孔的抛物线落点，各圈泡沫按对应的标称飞行时间延迟变化。水面反射、波纹和灯光为视觉模拟。喷流中心线按简化抛体轨迹求解，未做风场、流量、供电或排水能力校核。构造止于可见接口，未含地下管网、循环泵和控制设备。

## 参考与生成

入口水景及照明参考 [Oakbrook Center 实景](https://crystalfountains.com/projects/oakbrook-center/)。多孔喷型参考 [Crystal NLF](https://crystalfountains.com/product/nlf-series-crown-jet/)，环形灯体和光源排布参考 [Fontana ULR mini](https://fontanafountains.com/products/lighting/fountain-lighting/ulrmini/)。溢流堰及格栅参考 [Crystal DOL](https://crystalfountains.com/product/dol-series-overflow-drain/) 和 [DSB](https://crystalfountains.com/product/dsb-series-foot-friendly-suction-drain/)。尺寸、喷孔、灯组和装配由本作独立设计。未使用原厂模型、图片或贴图。封面取自页面实际渲染。

生成器使用[金属件导出脚本](../../scripts/metalwork-glb.mjs)打包模型。导入器需支持 `EXT_mesh_gpu_instancing` 和 `EXT_meshopt_compression`，详见[导入兼容性](../../docs/model-reuse.md#导入兼容性)。

```sh
node designs/fountain/model.mjs
node --experimental-transform-types --test designs/fountain/fountain.test.mjs
python3 scripts/make-cover-previews.py --work fountain
```
