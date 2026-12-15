# 低压配电柜

[打开作品](https://zzugbb.github.io/Goldfleck/designs/lv-switchgear/)

在供配电辅助区巡检时，从五面柜中找到 UPS 馈线、冷却液分配单元（CDU）和精密空调对应的柜号，查看柜顶落位、电缆室和可抽出的功能单元。可与[《旁路》](../ups-bypass/README.md)的供电关系、[《UPS 电池柜》](../ups-battery/README.md)的柜列排布一起参考。

## 查看与操作

- 首屏从右前方看整列，LV-03 的 QF24 抽出 310 mm。点柜体或清单选柜，柜号带与清单一起变色。柜列和正面便于横向比较，单柜只显示选中的柜。归位回到柜列，保留当前柜和行程。
- 在当前柜点门开合，点仪表看特写。点抽屉或选择层位会先收回原单元，再移出目标单元。滑块可停在中间位置。系统启用减少动态效果时直接抵达目标状态。
- 从「抽屉单元」切换正面、背面与固定托架，核对双侧导槽、六组铜夹与触片、十针辅助插头和插套。在这些特写中换层会保留当前观察面，镜头跟随所选单元。仪表可看正反面。电缆室或下部隔室特写自动开门。柜顶特写对准本柜进出线板。
- 鼠标拖动旋转、滚轮缩放、右键平移。触控支持单指旋转、双指缩放和平移。画布聚焦后用方向键、加减键和 Home。

## 场地与尺寸

沿用 Mirage A 栋二层供配电辅助区登记的 4100 × 1000 × 2200 mm 布置范围。柜列原点在占地中心，+X 从左到右，+Y 向上，+Z 朝柜前。下表为毫米，柜顶板中心 Z = −160。三处出线板的 X、Z 参考场地的 UPS 输入与两路制冷直馈落点。预留口带封盖，未布置柜外电缆。

| 柜号 | 用途 | 柜宽 | 柜中心 X | 顶板进出线中心 X |
| --- | --- | ---: | ---: | ---: |
| LV-01 | 总进线 | 800 | −1650 | −1650 |
| LV-02 | UPS 馈线 | 800 | −850 | −940 |
| LV-03 | CDU 直馈 QF24 | 1000 | 50 | 360 |
| LV-04 | 精密空调直馈 QF25 | 900 | 1000 | 1280 |
| LV-05 | 备用 | 600 | 1750 | 1750 |

柜宽分配、备用位置、柜号、分隔、门轴和内部走线均为独立设计。QF24、QF25 对应场地样板 QF-24、QF-25。上、下抽屉为备用位置。门扇从 0° 转至 82°。电缆室右铰，下部隔室左铰。主母线区、部分线缆及器件内部以封闭结构表达。未模拟开关操作、联锁、带电状态和保护逻辑。仪表读数、灯色与回路标记仅示意，不作为设计选型、接线或操作依据。未复制或修改 Mirage 实现。

## 可下载模型

GLB 使用米制，柜体底面为 Y = 0。下表定位值按毫米给出。各拆件均从完成米制转换的同一装配中提取，旋转和缩放保持不变。

| 文件 | 内容与复用基准 |
| --- | --- |
| [switchboard.glb](switchboard.glb) | 五面柜，初始关闭。节点 LV01 至 LV05 可单独选中。InspectLV03 动画展示中层抽屉与电缆室。 |
| [incomer.glb](incomer.glb) | LV-01，原点在本柜占地中心，带下部隔室门动画。 |
| [feeder.glb](feeder.glb) | LV-03，原点在本柜占地中心，含三层抽屉、固定托架、仪表和电缆室，保留 InspectLV03。 |
| [drawer.glb](drawer.glb) | LV03Drawer1，QF24。原点沿用抽屉中心线、面板中心高度与收回时柜深中心面。装回独立馈线柜时平移到 (−200, 850, 0)，沿 +Z 抽拉。底部支承面 Y = −168。 |
| [meter.glb](meter.glb) | LV03Meter，96 × 96 mm 面框，原点在安装面中心。装回独立馈线柜时平移到 (−306, 1710, 420)。 |

LV03、LV04 的 Drawer0…2 和 Tray0…2 自下而上对应 450、850、1250 mm 三个中心高度。Frame 下按 Shell、Gland、Fascia 等分组，Door 节点以铰链为轴。抽屉导槽与辅助插头为样板配合尺寸，插针与插套只表达几何关系。页面高亮、地面与灯光单独生成。页面启动仅请求整列，拆件按下载操作提供。五份 GLB 均需加载器支持 `EXT_mesh_gpu_instancing` 和 `EXT_meshopt_compression`。

## 依据与素材

- [ABB MNS 3.0 产品介绍](https://www.abb.com/global/en/areas/electrification/low-voltage/power-distribution-systems/switchgear/mns/mns3)与 [MNS 安装维护手册第 52 页](https://library.e.abb.com/public/1cb48f6856e744fa88909fd9b72b1423/MNS%20Installation%20%26%20Maintenance%20Manual%201TGC902040B0201%20Rev%20C.pdf#page=52)用于对照固定与抽出式分隔、600 mm 功能区和 25 mm 模数。样板采用 16E 高度节距。另参考[申恒电力的抽屉单元图](https://chshdl.com/list_19/108.html)与 [ABB 上海证券交易所数据中心案例](https://new.abb.com/news/detail/43965/abb-delivers-technology-leading-critical-power-solution-for-shanghai-stock-exchange-data-center-project)。
- [Schneider Electric PowerLogic 仪表目录第 144 页](https://download.se.com/files?p_Doc_Ref=PLSED309005EN_Web&p_File_name=PLSED309005EN_PowerLogic_Catalog_2024_%28Web%29.pdf#page=144)用于对照 96 mm 方形仪表、92 mm 开孔及背部卡扣。后壳和端子布局为样板设计。
- 资产由仓库内代码生成。铭牌扩展自《屋面空调》笔画字形，紧固件和冲孔几何沿用《UPS 电池柜》的建模方法，金属表面由公用脚本生成。未打包外部图片、模型、商标或字体。封面来自发布页面截图。

## 生成与测试

在仓库根目录用 Node.js 24 运行以下命令。导出复用共用网格、紧固件实例及贴图，按完整顶点属性建立索引，去重后经 Meshopt 无损压缩并逐字节验证解压结果。

```sh
node designs/lv-switchgear/model.mjs
node --experimental-transform-types --test designs/lv-switchgear/switchgear.test.mjs
```
