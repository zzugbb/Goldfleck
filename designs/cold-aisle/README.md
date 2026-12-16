# 冷廊

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cold-aisle/)

冷通道封闭巡检样板。模型从两列柜面相对的总览开始，点击模型编号或检查表进入对应近景。「巡检发现」和「整改后」共用镜头，可旋转、放大或复位，对照端门、空柜位及柜顶横梁下的三处开口。空柜位近景临时隐藏观察者侧的柜列，保留目标侧柜位和邻柜。手机在画布下方也能直接定位。

- 入口双滑门各退开 320 mm，整改后沿同一导轨合拢。门扇吊轮落在上轨承托面，承托面通过门头腹板固定。两侧底部导向轮让开门扇行程。透明门芯、压条、把手及门扇四周的密封分别建模。
- A03 的 680 mm 为样板柜位节距，框内净开口小于节距。整改后，落地封板抵到两侧密封条。
- B02 的 100 mm 表示柜顶封边与横梁密封条的名义间距，整改后装入折边补板。透明顶板始终在位，四块顶板按横梁间实际跨距裁切，板边落在横梁密封条上。两列顶梁下的密封条装在折边托槽内，柜间补板的安装余缝由固定背接条封住。近景可分辨面层、双层之间的筋和固定横梁。
- 两排机柜沿用《供回》的 GB300 概览几何。中央采用架空地板送风示例，柜前进风，柜后排风。气流箭头用于读图，无测得风量、温度或计算流体动力学结果。样板不展示整房管路、风道机组及消防设施。

## 建模依据

- 双滑门、顶板横梁、柜体密封和空柜位封板参照 [APC 安装手册](https://www.se.com/us/en/download/document/TME19696/)、[双滑门产品图](https://www.se.com/us/en/product/NSAC2401/apc-netshelter-aisle-containment-dual-sliding-door-black/) 与 [APC 安装视频](https://www.youtube.com/watch?v=Y2AlMIjZXo0)。
- 封板的两种装配位置、半透明双层聚碳酸酯顶板和架空地板应用参照 [Vertiv 围护选件和结构](https://www.vertiv.com/48ee2b/globalassets/products/facilities-enclosures-and-racks/racks-and-containment/aisle-containment/aisle-containment-sales-brochure--.pdf#page=5)。两排柜、1.8 m 通道和开口尺寸为样板配置。
- 柜体源模型 DGX GB300 NVL72 © NVIDIA Corporation，CC BY 4.0。网页使用与《供回》相同的概览版本，并按材质合并静态网格用于浏览。[原厂资源与许可记录](../liquid-rack/README.md)

## GLB 复用

可下载的原创围护套件采用 [Apache-2.0](../../LICENSE)。预览中的 NVIDIA 机柜沿用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

下载的是整改后的米制围护套件，Y 向上，X 沿通道。包含两端滑门、顶板、立柱和补板，不含机柜、地板、导视和气流。具有独立节点的部件包括 `Sliding_leaf_left`、`Sliding_leaf_right`、`A03_removable_rack_bay_blanking_panel` 和 `B02_removable_roof_height_adapter`。运行 `node --experimental-transform-types designs/cold-aisle/build-model.mjs` 可从同一模型代码重建。

运行 `node --experimental-transform-types --test designs/cold-aisle/model.test.mjs` 可复核顶板与封板周边、滑门全行程与密封，以及 GLB 中的整改状态。
