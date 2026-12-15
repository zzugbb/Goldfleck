# 工具柜 · Tool Cabinet

[打开作品](https://zzugbb.github.io/Goldfleck/designs/tool-cabinet/)

在机房楼运维支持区安排领用工具、存放备件和推车停靠。可以先在中列试取黄色工具箱，再看柜前放一辆检修推车时还能不能把门开足。

![工具柜发布页实景](./cover.jpg)

## 操作与读数

- **柜体总览**　左列为透视门料盒柜，中列为带工具挂板的工具箱柜，右列为分隔抽屉柜。分别选择一列后，在 0–90° 之间同步转动两扇门。右柜三层抽屉行程各 500 mm，中轨走半程。换层先收回上一层，拉出前双门打开到位，合门先收屉。
- **构件近看**　点模型、编号或清单查看透视门、冲孔板、箱扣、铰链、抽屉和门锁连杆。特写自动摆好门扇和抽屉。直接点选时，铰链按所在柜列、门扇和高度定位，门锁、工具箱和抽屉也按实际位置定位。连续看多个特写后按归位回到先前角度和摆位，手动操作过门或抽屉则保留操作。再次归位恢复初始视角。拖动旋转，滚轮缩放，右键或 Shift 加拖动平移。画布聚焦后可用方向键、加减键和 Home。触屏单指转动，双指缩放和平移，从清单进入可返回原选项。
- **调层取箱**　支承面高 825 mm，箱高 176 mm。上层板厚 30 mm，顶面可选 1050–1175 mm，按 25 mm 间距换孔，四只层板托同步换位。最低档箱顶只余 19 mm，提起后仍低于 24 mm 挡边。升至 1075 mm 后余 44 mm，先提 25 mm，再水平移出 540 mm。放回时反向运动。换层板位置时重置工具箱，移出后可选「放回并近看挡边」，沿原路收箱后进入特写。悬空位置用于演示手提路径。
- **柜前停靠**　按需加载[检修推车](../service-cart/README.md)和[检修工作台](../workbench/README.md)靠近柜子的一段。俯视时两条量线分别对应含把手的柜前沿至上盘近缘、上盘远缘至台端。转开俯视角或量线超出画面时隐藏。点击「尝试全开」可观察门扇转至投影边界的过程。切换车距直接展示对应停靠位置，未模拟行车轨迹。

从模型读取两扇门相对铰轴的水平凸包，包括转把和折边。以整车近端投影平面为界，受限时开角向下取至 0.1°。采用保守的水平投影，未利用推车上下盘之间的镂空。车距从闭门把手最前端起算。下表读数只用于当前样板。

| 车距 | 双门实际开角 | 门到车 | 车到台端 |
| ---: | ---: | ---: | ---: |
| 180 mm | 30.8° | 0.3 mm | 480 mm |
| 365 mm | 90° | 0 mm | 295 mm |
| 460 mm | 90° | 95 mm | 200 mm |

365 mm 是投影相切位置。未预留人员站位、手部空间、加工公差或动态缓冲。定位、载荷、防倾倒、锚固和通道要求须按实际设备与现场另行核定。

## 装配与下载

Mirage 一层运维支持区预留柜位 2550 × 640 × 1830 mm，柜前至检修台端部 1360 mm。仅参照登记尺寸和相对位置，未使用其模型或实现。三列各宽 848 mm，相邻外壳留缝 3 mm。工作台单段绕 Y 旋转 −90°，原点放在 (0.2, 0, 2.43) m，台端位于 Z = 1.68 m。推车与中柜居中，车深 700 mm。

所有 GLB 使用米制，Y 向上，+Z 朝操作者，正面看 +X 向右。柜体原点在闭合外廓中心的地面投影，底脚 Y = 0。下载件为闭门、收屉、工具归位状态，包含内嵌材质和纹理。页面控制、量线、地面阴影和其他作品独立于下载件，无预烘焙动画。需支持 EXT_meshopt_compression。

| 文件 | 字节 | 放置与复用 |
| --- | ---: | --- |
| [三联柜](./tool-cabinet.glb) | 2,571,348 | TOOL_CABINET，含 BAY_1、BAY_2、BAY_3，三列共 50 只料盒 |
| [料盒柜](./bins.glb) | 1,086,168 | X = −0.851 m，含透视门和六层料盒，盒内零件随对应 BIN |
| [工具箱柜](./tools.glb) | 2,091,912 | X = 0，含 TOOL_WALL、SERVICE_KIT、PICK_SHELF、LIP、ADJUSTABLE |
| [抽屉柜](./drawers.glb) | 1,691,768 | X = 0.851 m，TRAY_0 至 2 从上到下沿 +Z 移动 0–0.5 m，MID 同编号走半程 |
| [层板](./shelf.glb) | 41,684 | 770 × 500 × 30 mm，原点在底面中央，装入时 Z = −0.028 m，Y 取顶面高度减 0.03 m |
| [工具箱](./toolbox.glb) | 343,468 | 464 × 356 × 176 mm，原点为箱壳中心在脚垫底面的投影，放入中柜取 (0, 0.825, 0.032) m |
| [零件盒](./bin.glb) | 73,140 | 单只蓝色空盒，底面前沿中点为原点。每排五只，X 中心距 0.151 m，Z = 0.189 m |

DOOR_L_1 到 DOOR_R_3 的局部原点位于竖向铰轴，左右扇绕 Y 分别转负角和正角。锁杆在解锁位，锁芯与传动盒、抽屉滚珠机构、工具箱内部和卡扣只表现外观。工具箱上方的可调总成 ADJUSTABLE 包含层板与支托，局部 Y 为层板底面高度。挂板有 19 × 13 个实孔，背面带深色衬板。右柜上方的备用箱为 SPARE_KIT。两个工具箱共用壳体、箱扣 CASE_CATCH 和后铰链 CASE_HINGE。三层抽屉共用屉体，编号卡与备件跟随各自的 TRAY。

## 参考与制作

- [Treston 100/50/200-4](https://www.treston.com/storage-systems/shelves-and-cabinets/shelving-cabinets/shelving-system-cabinet-10050200-4)及[开门产品图](https://www.treston.com/storage-systems/shelves-and-cabinets/shelving-cabinets/shelving-cabinet-10050200-2x-shelf-2x-0)用于核对工业柜的门、层板、抽屉与挂板组合。[工位应用案例](https://www.treston.com/about-us/customer-stories)用于了解生产和装配环境。
- [LISTA 双开门柜](https://configurator.lista.com/en/Hinged-door-cabinet-with-2-solid-sheet-doors-hinge-mounted-and-partition-WxDxH-1000x580x1950mm-6-shelves-6-drawers-2-pull-out-shelves-CODE-Lock-Ruby-red-RAL-3003-Grey-metallic-NCS-S-6502-B-2714019.html?artikelgruppe=3241)参考 25 mm 调整间距和四点支承。[柜体目录](https://www.lista.com/userdata/Services/Downloads/Kataloge/LISTA%20Katalog/Kapitel%20EN/lis-kat-168-217-sks-en-low.pdf#page=24)参考 10 mm 方孔和 38 mm 孔距。
- [Uline H-8447 装配图](https://img.uline.com/is/content/uline/PH-8447pdf#page=3)参考柜体拆分、转把、上下锁杆及导向件。[Pelican 1500](https://www.pelican.com/us/en/product/cases/1500)参考硬壳工具箱的材料、外形尺度、扣件及包胶提手。

本作独立设计列宽、箱体、铰链、挡边、行程和停靠位置，未引用原厂承载或防护等级。使用仓库已有的工作台几何辅助函数和零件盒生成器，新增构件、标签与材质由代码生成。无新增第三方模型或图片。封面为发布构建实景。

在仓库根目录使用 Node.js 24 运行 `node designs/tool-cabinet/model.mjs` 重建七份模型。固定件按子装配和材质合并，重复件共享网格。转换为米制后，去除圆角和旋转体收口处面积为零的三角面，保留其余三角面的坐标、法线和 UV。复用 pack-glb 和 Meshopt，压缩后解压逐字节比对。运行 `npm test` 和 `npm run build -- --base=/Goldfleck/` 验证。
