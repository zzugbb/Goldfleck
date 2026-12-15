# 园区主入口 · Campus Entrance

[打开作品](https://zzugbb.github.io/Goldfleck/designs/campus-entrance/)

用于数据中心园区总览、访客导览和入口近景布置。把园名石、人行入口、门卫室、道闸与横移大门放在同一段路上，可单独检查各构件，也可按现场园名下载。沿步道可接[《园区绿化带》](../greenbelt/README.md)，大件进场路线可参考[《进场》](../site-access/README.md)。

## 预览和换字

- 点击模型上的构件或右栏同名项单独查看，再点该项或按归位按钮回到整体。斜视、正面、俯视作用于当前对象。构件视图左下角可切到立体字、轮轨、后门拉手、闸杆承托或门锁与拉手特写。轮轨镜头跟随门扇，点“返回构件”恢复全件。拖动旋转、右键平移、滚轮缩放，触屏用单指和双指。聚焦画布后可用方向键、加减键和 Home。
- 大门和双向闸杆可分别控制，途中可以反向。选择减少动态效果时直接切换到终点。人行门和门卫室后门固定在关闭位置。日夜、镜头和开合只影响预览。
- 默认示例名为“云栖科技园”。输入框上限为 10 个 UTF-16 代码单元，清空后恢复默认。编辑时浏览器从本机字体提取轮廓，保留内孔并挤出 72 mm 的金属字，按 3.50 × 0.645 m 的范围等比居中。字形和生僻字覆盖随系统字体变化。先检查预览再复用。
- 换字后，整体和园名石下载均使用新网格。字形操作在本机完成，未上传园名。两份文件保留其余 GLB 数据，另写字形顶点、法线和索引，因此大小随字数、笔画变化。
- 整体入口可直接下载。首次换字需要单独加载园名石，等待期间点击园名石会在生成后自动下载一次，继续编辑会取消上次的下载请求。加载失败时可点击园名石重试。

## 坐标与复用

米制，Y 向上，面向 +Z 的园外来车方向，正视时 +X 向右。整体以道路中心线和场地中线交点为原点，沥青面 Y = 0，铺装面 Y = 0.12，底板下缘 Y = −0.282。底板 22.8 × 10 m，树冠会越出底板。左右路缘之间 7.20 m，中岛宽 0.607 m，岛两侧各约 3.30 m。与更窄的主路拼接时需另留渐变段。门楼檐宽 14.70 m，檐下灯具下缘约 4.525 m。

拆件各自以落地面为 Y = 0，保持原朝向。按表中 XYZ 平移即可复位。整体另含 Plaza 场地、Portico 门楼与墙、Planting 种植。

| 文件 | 原场景位置（m） | 内容 |
| --- | --- | --- |
| [entrance.glb](entrance.glb) | 0, 0, 0 | 含道路、铺装、中岛、雨棚、石柱、檐灯、庭院灯与绿化的整套入口 |
| [monument.glb](monument.glb) | −7.98, 0.134, 2.55 | 石身 Quarried 和可替换的 LETTERING，字背贴合局部 Z = 0.816 的切面 |
| [gate.glb](gate.glb) | 0, 0, −2.75 | 以关闭时门扇中心为基准，含 14.91 m 轨道、轮组、导向架与端挡 |
| [booth.glb](booth.glb) | 6.37, 0.12, −0.012 | 独立玻璃门卫室，含后门、桌椅、显示器、键盘和台灯。上方百叶收口属于门楼 |
| [barriers.glb](barriers.glb) | 0, 0, 2.19 | 左右机箱、闸杆、中岛和承托。整套与拆件均含 WestPlinth 和 EastPlinth 两块 0.12 m 高的垫座，复位时保留，嵌入铺装预留口 |
| [pedestrian.glb](pedestrian.glb) | 8.935, 0.12, 0.56 | 石柱、门框、格栅、铰链、双面拉手和读卡器 |

GLB 保留关闭姿态及运动枢轴，无烘焙动画。复用时可参考 [motion.ts](motion.ts)。SLIDING_LEAF 沿 −X 移动 7.38 m，7.30 m 门扇收回后最右点为 X = −3.73。轮踏面半径 0.096 m，轮缘半径 0.103 m，轨顶 Y = 0.032 m，行走轮绕 Z 转动，顶导轮按实际接触行程绕 Y 转动。WEST_PIVOT 和 EAST_PIVOT 分别绕 Z 转动 +90° 和 −90°，杆长 3.68 m，轴高 1.03 m。杆位于雨棚前方，抬升时避开檐口。

雨棚金属面层向后找坡约 1.5%，沿后檐设折边檐沟和两处雨水口，柱后设直径 108 mm 的落水管和管卡。仅表现可见构造，未建模檐内横管及地下管路。园名石表面采用程序生成的颗粒和层纹，夜景照明来自预览页，GLB 不含场景灯光。

尺寸、材质、园名、运动时间与灯光均为本作独立设计。仅作沙盘外观与状态演示，未涵盖基础工程、内部传动、电气控制、车流联锁或实际车辆通行校核。Mirage 只用于理解场景需求。

## 构造与素材

- 入口空间关系参考 [EJE 的 Marsden Park 数据中心方案，第 11 页](https://majorprojects.planningportal.nsw.gov.au/prweb/PRRestService/mp/01/getContent?AttachRef=EXH-77769468%2120250328T040714.312+GMT#page=11)，玻璃窗、转角框和裙墙参考 [Par-Kut SEC-019](https://www.parkut.com/galleries/sec-019/)。
- 轨道、支承轮和导向柱参考 [Betafence Robusta SR 构造图](https://www.betafence.com/sites/default/files/media_root/betafence_robusta_sr_sliding_gate_flyer_en.pdf#page=2)，闸杆与机箱装配参考 [FAAC B680H 图 5、6、8](https://www.faac.co.uk/productfiles/278_Manual_rad82906.pdf#page=7)。
- 景石与字面关系参考 [Tom Pearman 公共艺术项目](https://www.guildford.gov.uk/media/33506/Tom-Pearman-public-artist-projects-and-proposals/pdf/tom-pearman-public-artist-PROJECTS_AND_PROPOSAL.pdf?ccp=true&m=1624462090027#page=14) 和 [Gemini 金属字装配图](https://geminimade.com/wp-content/uploads/CAST-METAL-STUD-MOUNT_3_23_22.pdf#page=1)。没有打包以上参考图、原厂模型或图纸。
- 默认字形取自 Google 与 Adobe 的 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc)，许可为 [SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)。仓库保留一行文字的压缩灰度图和挤出结果，不分发字库。植物沿用本站[《园区绿化带》生成器](../greenbelt/nursery.mjs)，重排树木、灌丛和草穗，另加花序。其余几何及表面纹理由本作脚本生成，封面来自实际页面。

## 生成与验证

使用 Node.js 24。在仓库根目录运行以下命令。已有 name.bin 可直接构建，仅重制默认字样时才需要 Pillow 和 Noto Sans SC 可变字体。

```sh
python3 designs/campus-entrance/name-mask.py /path/to/NotoSansSC.ttf
node designs/campus-entrance/model.mjs
node --experimental-transform-types --test designs/campus-entrance/entrance.test.mjs
python3 scripts/make-cover-previews.py --work campus-entrance
```

同材质固定件分组批处理，重复格栅、铺装及植物以实例保存。通过项目的 [metalwork-glb](../../scripts/metalwork-glb.mjs) 嵌入纹理、合并重复引用并做 Meshopt 无损往返验证。查看器需支持 EXT_meshopt_compression 和 EXT_mesh_gpu_instancing。可运行 `node scripts/meshopt-glb.mjs unpack designs/campus-entrance/entrance.glb /tmp/entrance.glb` 去掉几何压缩，实例扩展仍保留。
