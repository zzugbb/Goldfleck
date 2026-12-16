# 余量 · 液冷服务器上架预审

[打开作品](https://zzugbb.github.io/Goldfleck/designs/rack-headroom/)

同一台待上架设备分别试放到三台候选机柜。选中候选可以看见哪里卡住，点小节标题可以看整类资源，也可点 A 路、B 路、液冷或风冷读数单独定位。风冷定位本柜进风面。点「机位」会切到柜前，金色框标出从低 U 位起找到的第一段连续空位。供电视图标亮从 A、B 配电柜到所选机柜的路径，冷却视图标亮所选机柜所在 CDU 的整个二次侧，包含共用设备的供回液分支。颜色直接落在原模型的管壁和电缆上，近看可以辨认接头及软管插入的位置。

- 样板参数为 4 U、新增电力 8.0 kW、液冷分担 6.0 kW。三台机柜各自试放一次，修改参数后可重新核对。参数尚未提交时保留已有结果，并标出这次结果采用的参数。
- 占用和预留的 U 位均不可分配。A/B 两路分别用装上后的整柜负载与单路配置上限比较，等于上限时显示「已达上限」。可模拟 B 路上限缺资料，如已有明确的缺额，结果仍显示拦截原因。
- CDU 的已用值汇总所辖机柜的液冷分担。上限是样板在选定工况下分配给机列的预算。风冷按机柜单独核对，新增热量是新增电力减去液冷分担。
- 三维场景采用米制。GLB 包含 42 U 机柜、配电柜、CDU 和对应路径。机柜的 19 英寸安装面板宽 482.6 mm，前后各有一对 2 mm 折边冲孔立柱，方孔横向中心距 465.1 mm。空位可以看见贯通方孔和导轨，已占与预留位置用安装面板和紧固件表达。配电由柜顶进线接至母线端馈，每柜通过各路插接箱下引。CDU 二次侧通过刚性主管、带隔离阀的支路和柔性软管接到柜顶活接。CDU 一次侧只建到柜后接口。数据、几何和判断均为独立样板。

样板容量核对按配置预算进行。实际部署要用本机房的预算和设备资料，并核对供液流量、压差、上游供电余量和其他现场条件。 [Schneider Electric 容量管理白皮书](https://download.se.com/files?p_Doc_Ref=SPD_NRAN-6C25XM_EN#page=2) · [Vertiv CDU 工况规格](https://www.vertiv.com/490035/globalassets/shared/vertiv-coolchip-cdu-br-en-gl-sl-80233-web.pdf#page=8)

几何参考预制母线、插接箱、供回液及机柜安装标准。样板采用通用设备尺寸和外观。 [Schneider Electric iBusway](https://www.se.com/uk/en/product-range/60018-ibusway-for-data-centre/) · [Vertiv 液冷参考设计](https://www.vertiv.com/49661a/globalassets/documents/ai-hub-reference-design/vertiv-360ai-4xl400e-reference-designs-en-emea-sl-80085-web-1.pdf#page=10) · [Rittal 19 英寸安装尺寸](https://www.rittal.com/imf3/none/3_9077/5302053_Technische_gegevens_EN/#page=1) · [Rittal 42 U 冲孔立柱](https://www.rittal.com/pdf-creator/variant/ua-en/5302106#page=3)

原创机柜、供配电及液冷管路模型采用 [Apache-2.0](../../LICENSE)。

模型使用 `EXT_mesh_gpu_instancing`，详见[导入兼容性](../../docs/model-reuse.md#导入兼容性)。运行 `node designs/rack-headroom/build-model.mjs` 可重新生成模型。
