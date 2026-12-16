# 托运

[打开作品](https://zzugbb.github.io/Goldfleck/designs/pallet-jack/)

园区卸货点把设备移到室内之前，常先拿包装的平面尺寸估转角占地。《托运》把同一托盘单独经过与装在短叉搬运车上经过的扫掠画在一起，保留托盘尺寸、行进姿态和弯道边界，便于定位哪一侧少了空间。右侧读取边界至扫掠的最小距离，点选对象会切换俯视中的当前摆位，并在图上标出内外侧的径向测量位置。窄弯道样板只在计入车辆后出现外侧越界。

## 资产

自建搬运车模型及内嵌材质采用 [Apache-2.0](../../LICENSE)。

- [am22-short.glb](am22-short.glb) 仅含搬运车和内嵌材质。单位米，Y 轴向上，+X 朝叉尖，原点在转向轮轴中心的地面投影上。导入姿态为货叉降到底、手柄直立、转向居中。
- 参考 Jungheinrich AM 22 NH 短叉 795 mm 版。货叉外宽 520 mm，轴距 755 mm，最低叉面 83 mm，双转向轮加两组串列承载轮。泵体、叉尖小滚轮、串列摇架和连杆依据外形图与产品图建模，其中小五金和泵体内部比例按公开资料估建。选用黑色实心橡胶转向轮与 Ø82 × 64 mm 琥珀色聚氨酯承载滚轮。
- 转向与手柄有独立节点，分别为 `STEERING_AXIS` 和 `TILLER_PIVOT`。射线、定位和转角计算可读取 `FORK_LOAD_AXLE` 与 `FORK_HEEL`。原始 Blender Python 脚本为 `build_model.py`。
- [原厂产品图片与外形图](https://media.prod.shop.jungheinrichcloud.com/PCMSS/en/da5a2ce91c4d19e0f0ec804799a4da04319d9c96.pdf#page=2) · [AM 22 NH 原厂尺寸表](https://media.prod.shop.jungheinrichcloud.com/PCMSS/en/da5a2ce91c4d19e0f0ec804799a4da04319d9c96.pdf#page=3) · [原厂短叉近照](https://www.jungheinrich-profishop.co.uk/p/jungheinrich-am-22-hand-pallet-truck-with-short-forks-24302-118484/) · [串列滚轮与泵件分解图](https://www.elf-mh.com/en/electricity/fuses/kaa/kab/hand-pallet-truck-parts/jungheinrich/jungheinrich-am22)

## 校核口径

样板托盘沿叉方向长 760 mm，横宽 800 mm。两种对象保持同一托盘坐标，以串列轮组两轴中点为路径点行走半径 800 mm 的圆弧。转向轮平行于自身轨迹切线，转角由模型轴距和路径半径算出；手柄相对直立后倾 26°。通道以样板的同心弧为边界，净宽为外缘半径减内缘半径。由于两边同心，改变行进角度会改变图上已经扫过的范围，径向最小余量保持相同。

仅托盘使用矩形平面轮廓，含车使用转向后 GLB 网格与托盘的平面凸包（保守包络）。内侧量至轮廓边线的最近点，外侧量至最远顶点。该样板覆盖水平弯道、所示手柄姿态及托盘和车身，不含操作人员、货物额外探出或直线进入弯道的过渡。

运行 `node --test designs/pallet-jack/model.test.mjs` 可以复查导出模型的尺寸、叉面通孔、转向朝向和扫掠余量。
