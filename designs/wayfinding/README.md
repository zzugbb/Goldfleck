# 导向 · 园区人行与设备入口导视

[打开作品](https://zzugbb.github.io/Goldfleck/designs/wayfinding/)

在数据中心园区的停车区或服务路交汇处，查看指向牌，辨认 A 栋，从玻璃门进入人行入口，或沿服务路找到侧面的设备卷帘门。场地布局和尺寸为原创样板。两条虚线路径用来说明牌面指向与入口位置的关系。俯视时，箭头能标出雨棚下的门前落点。

点「人行入口」或「设备入口」查看对应路线。点清单或图中牌体查看安装位置。「查看单件」将导视从场景中取出，「查看背面」可检查墙牌背板和立柱挂件。分岔指向牌另有「抱箍近景」和「底板近景」，分别对准背轨、挂座与胶垫，以及四个锚栓和立柱根部。手机可以从三维视图返回当前清单项。

## 模型复用

所有 GLB 均以米为单位，Y 轴朝上、牌面朝 +Z。墙牌以背部安装面中心为原点，立柱指向牌以底板中心为原点。整段的安装坐标和四件独立模型的牌面参数见 [signs.json](signs.json)。

| 文件 | 样板尺寸与用法 |
| --- | --- |
| [wayfinding.glb](wayfinding.glb) | 带两处入口和已安装导视的布置样板。可按独立构件节点拆分。 |
| [building-id.glb](building-id.glb) | 楼栋号牌，670 × 560 mm，背面托板包含四个安装孔和挂条。 |
| [direction-post.glb](direction-post.glb) | 上下两片共用同一立柱，每片 1190 × 250 mm，立柱总高 2.38 m。底板有四个贯穿锚孔。 |
| [pedestrian-plaque.glb](pedestrian-plaque.glb) | 人行门牌，460 × 160 mm，适合贴到《路侧》玻璃门旁的墙面。 |
| [equipment-plaque.glb](equipment-plaque.glb) | 设备门牌，460 × 160 mm，适合放在卷帘门或设备门旁可见的墙面。 |

在 Blender 中选择 `Replaceable face - assign artwork here`，在材质图里换对应的牌面贴图。换版时保留原有长宽比。也可以改 `signs.json` 中的文字、图标和箭头，再运行牌面生成脚本。`data.ts` 中的路线点用样板坐标登记，调整整个沙盘时可与新的入口位置一起更新。

沙盘里的立柱通过拓宽的路缘接入步道，避开人行横道的降缘。正面玻璃门有人行门槛与内门厅，侧面卷帘门的前坪以缓坡接到服务路，两侧收坡。屋面汇水口连到立面的矩形落水管。拆用构件时，可从整段模型参考安装面、道路和入口的相对位置。

## 构造与素材

- 铝框、换牌卡槽、立柱和表面安装底板参考 APCO AluTek 与 ASI Compass 的公开图示。尺寸、孔位、外形、牌面和安装组合为本作品原创样板。 [APCO AluTek](https://www.apcosigns.com/alutek.html) · [ASI Compass](https://asisignage.com/compass/)
- 牌面文字由 Noto Sans SC 渲染，随 GLB 嵌入的是牌面栅格图。字库由 Google 与 Adobe 的 Noto CJK 项目提供，按 SIL Open Font License 1.1 发布。 [Noto Sans SC 来源](https://github.com/google/fonts/blob/main/ofl/notosanssc/upstream_info.md) · [OFL 1.1](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)
- 场地铺装和混凝土底座沿用《入线》保存的 Rough Concrete 颜色、法线图，作者 Dimitrios Savva，Poly Haven，CC0 1.0。预制墙板和屋面卷材沿用法线图，并分别调整平铺比例及法线强度。沥青由《路侧》的原创脚本生成。 [Rough Concrete](https://polyhaven.com/a/rough_concrete) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

在有 Pillow 的 Python 环境中，用 Noto Sans SC 的本地可变字体文件运行牌面脚本，再用 Blender 导出模型。五个发布 GLB 合并相同数据引用，并用 Meshopt 无损压缩几何。需要普通 GLB 时，可用同一脚本的 `unpack` 命令解包，例如 `node scripts/meshopt-glb.mjs unpack designs/wayfinding/wayfinding.glb /tmp/wayfinding.glb`。

```sh
python3 designs/wayfinding/artwork.py --font NotoSansSC-VF.ttf --out /tmp/wayfinding-faces
blender --background --factory-startup --python-exit-code 1 --python designs/wayfinding/build-model.py -- --faces /tmp/wayfinding-faces
for asset in designs/wayfinding/*.glb; do
  node scripts/pack-glb.mjs "$asset" && node scripts/meshopt-glb.mjs compress "$asset" || exit 1
done
```
