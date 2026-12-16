# 尾板 · Van Lift

[打开作品](https://zzugbb.github.io/Goldfleck/designs/tail-lift/)

设备已经到车尾，场坪却没有固定月台。样板把平地、车厢地板和车载平台放在同一道剖面关系中。切换三种姿态，能看到平台什么时候与门槛搭接板接合、什么时候触地，以及当前最外缘吃掉多少车后空间。

## 模型

自建厢式车、尾板模型及内嵌动画采用 [Apache-2.0](../../LICENSE)。

- [独立尾板](tail-lift.glb) 包含安装架、双举升臂、两只举升缸、倾转油缸、铝合金平台与搭接板。
- [整车＋尾板](van-with-tail-lift.glb) 在同一尾板上加入按原厂图重做的欧宝 Vivaro A 短轴低顶左舵厢式车和可开合尾门。尾板装在 `TAIL_LIFT_DH_LSP_TYPE_04` 节点下。两个文件共用同一套升降和倾转动作。
- 两份 GLB 都以米为单位，Y 轴向上，+X 指向车尾外侧。原点为车尾门槛的地面投影，`CARGO_THRESHOLD` 标记与车厢地板接合的位置。三个取景时刻为 0 秒收起、2.35 秒车厢接驳、3.7 秒落地。查看器从 GLB 动画取姿态。
- 参考 Dhollandia DH-LSP.07.04 的 1,450 × 1,300 mm 平台、650 mm 举升臂和 674 mm 臂间距。厢式车以 Vauxhall Vivaro A 短轴低顶原厂手册为准，长 4,782 mm、车身宽 1,904 mm、高 1,960 mm、轴距 3,098 mm，车尾门槛高 549 mm。前灯、窗框、装载舱和尾门按实拍校对，驾驶台、仪表和方向盘参考欧宝左舵手册。内饰小件、尾板安装梁和连接支架按原厂图估建，安放到另一车型时按实际车架、地板和尾门定位。 [原厂实拍与技术图](https://www.dhollandia.com/files/DH-LSP.07.04-EN-10.pdf) · [原厂车型构造与尺寸](https://www.vauxhall.co.uk/content/dam/vauxhall/Home/PDFs/historical-brochures/discounted-models/vivaro/Vivaro_July_2013.pdf#page=40) · [欧宝左舵仪表台](https://public.servicebox-parts.com/OVddb/OV/de_DE/Vivaro/2011_2016/2013_5/manual_user/om_vivaro_kta-2682_5-de_eu_my13_ed0113_16_de_de_online.pdf#page=12)

## 车后余量

车厢地板高 549 mm。平台先展开并降到尾门下方，尾门打开后，固定在车厢门槛的搭接板翻出。接驳时平台低于车厢地板 10 mm，搭接板外缘落在平台上。平台落地时搭接板留在门槛处。 [Dhollandia 原厂动作图示](https://shop.dhollandia.com/loaddocument?UID=mcqwCEEct3eugg#page=37)

外伸取尾板全部可见几何在 X 轴上的最远点，与车尾基准比较，车后余量取边界位置减外伸。场坪给出 2.35 m 和 1.45 m 两个可用长度，俯视线段对应当前读数。另按 60 Hz 对卸货动画逐点取样，显示全程最小余量。落地状态的离地量取薄楔形板尖最低点。接驳状态核对平台承载面靠近车身的一端与车厢地板的高差。

在 Blender 后台运行 `build_model.py` 可重建两份 GLB。运行 `node --test designs/tail-lift/model.test.mjs` 可复核两个资产的姿态和读数。
