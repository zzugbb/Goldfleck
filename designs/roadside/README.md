# 路侧 · 园区道路与室外陈设

[打开作品](https://zzugbb.github.io/Goldfleck/designs/roadside/)

布置数据中心、厂区或办公园区的停车区、步行入口和设备场坪外侧时，可以把这里的步道、路缘、绿化和小型设施直接放进场景。整段沙盘宽 12.00 m、深 10.70 m，串起三个停车位、带降缘的步行接入口、转角花池和楼栋门前铺装。

全景可绕看正背面和场地边缘。俯视适合检查车位标线、路缘开口和连续步道。右侧点选构件可定位到沙盘中的模型，点模型也可切换说明。人行道提供降缘近景，坡段长 1.68 m、中央净宽 1.44 m，两侧以斜翼接步道，坡面内嵌提示铺装。路灯提供灯头光学组件及底板与检修盖近景。在手机上，点选列表会把模型带回视口，随后可以返回原构件。沙盘里的尺寸用于样板落位。

## 模型复用

原创场景与独立构件模型采用 [Apache-2.0](../../LICENSE)。铺装和花池使用的 Poly Haven 贴图采用 CC0 1.0，详见[构造与材质来源](#构造与材质来源)。

所有 GLB 均以米为单位、Y 轴朝上。材质和贴图内嵌。整段模型保留独立命名的构件层级。

| 文件 | 落位 |
| --- | --- |
| [roadside.glb](roadside.glb) | 整段沙盘。原点在停车区道路完成面，主体前方朝 +Z。 |
| [sidewalk.glb](sidewalk.glb) | 2.40 × 1.80 m 步道模块，原点在模块顶面中心，沿 X 每 2.40 m 拼接。 |
| [curb-straight.glb](curb-straight.glb) | 起点沿 +X 延伸 780 mm，宽 125 mm、高 255 mm，顶面高出道路 150 mm。起点在临路侧的道路完成面。 |
| [curb-corner.glb](curb-corner.glb) | 三块弧段组成 90° 外转角，外缘半径 1.20 m，共用直段剖面与安装标高。起点沿 +X 接入，转向 −Z。 |
| [tree.glb](tree.glb) / [tree-lite.glb](tree-lite.glb) | 乔木精细版与轻量版，原点在根颈地面。两版共用树干、分枝和冠形，轻量版简化叶片。精细版株高约 5.49 m。 |
| [shrub.glb](shrub.glb) | 多枝低灌木，株高约 0.77 m，原点在根颈地面。 |
| [lamp.glb](lamp.glb) | 总高 4.10 m，原点在底板中心的安装面，灯头朝 +Z。灯杆、检修盖、底板及紧固件可独立选择。 |
| [bollard.glb](bollard.glb) | 总高 1.00 m，钢管柱身直径 114 mm，原点在底板中心的安装面。 |

## 构造与材质来源

- 路缘的斜面、外转角和降缘参考 Marshalls 的预制路缘产品。直段示例采用 780 × 125 × 255 mm 的单件外廓，转弯半径和降缘为本沙盘设定。 [Marshalls 路缘产品](https://www.marshalls.co.uk/landscaping/kerb/products/british-standard-kerb) · [Marshalls 路缘尺寸图](https://media.marshalls.co.uk/image/upload/v1652876519/Marshalls-Kerb-Guide-May-22-Web-Friendly.pdf#page=4)
- 路灯的锥形杆、手孔和锚板参考 Holophane RTS，灯头、灯杆高度和配件尺寸为原创样板。 [Holophane RTS](https://www.acuitybrands.com/products/detail/1314174/holophane/rts-hlp-pole/round-tapered-steel-pole)
- 护柱参照 Marshalls RB101 的 114 mm × 1.00 m 地面安装形式，底板、锚栓和反光带采用本作品的几何。 [Marshalls RB101](https://www.marshalls.co.uk/landscaping/landscape-protection/products/rb101-bollard)
- 铺装和花池沿用《入线》已登记的 Poly Haven 贴图。使用 Rob Tuytel 的 Brown Mud 颜色与法线，以及 Dimitrios Savva 的 Rough Concrete 颜色与法线，均按 CC0 1.0 免费公开。本作品改变了贴图的平铺比例，并用材质色调系数区分土壤、路缘和各组铺装。 [Brown Mud](https://polyhaven.com/a/brown_mud) · [Rough Concrete](https://polyhaven.com/a/rough_concrete) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 乔木与灌木为原创的阔叶植被示意。精细版用网格连接细枝与叶柄，轻量版沿用相同树干和冠形。树皮与沥青由脚本生成。

在仓库根目录运行下列命令可重新导出 GLB。

```sh
blender --background --factory-startup --python-exit-code 1 --python designs/roadside/build-model.py
```

导出后，先对各文件执行 `node scripts/pack-glb.mjs 文件.glb`。发布版的整段、两种乔木、灌木、路灯和护柱再执行 Meshopt 无损压缩。步道和路缘的贴图占体积的大部分，继续使用普通 GLB。

```sh
for asset in roadside tree tree-lite shrub lamp bollard; do
  node scripts/meshopt-glb.mjs compress "designs/roadside/${asset}.glb"
done
```

压缩版可在网页和 Blender 5.2.3 中直接打开。其他工具如需解压，请参阅[解压 Meshopt](../../docs/model-reuse.md#解压-meshopt)。
