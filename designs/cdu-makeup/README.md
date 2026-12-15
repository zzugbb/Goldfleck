# 补液 · Coolant Makeup

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cdu-makeup/)

从储液罐低液位开始，先确定干露的是哪个测点，再看补液路线。P5 将外部容器中的液体经吸液枪和自封快接送入储液罐。P4 从罐底取液，经止回阀接到二次侧。高液位会令 P5 停止，极低液位会禁止 P4。受限路径保留管路和原因提示，并收起流向标记。两泵互锁。[Vertiv 补液原理与液位逻辑](https://www.vertiv.com/49c664/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=50)

作品默认打开低液位剖看，指向干露的低位开关。点「整柜总览」可旋转观察柜体，点「补液舱」或 P5、P4 路径可查看柜右下部管路。「部件近景」返回上一次查看的部件或测点，右栏也可直接定位。三种液位只是巡检样板，剖面的液面和开关状态由同一份样板数据计算。手机上从模型下方的「返回核对」可回到刚查看的入口。

## 实物依据

- 柜内补液泵和储液罐的位置取自 XDU2300 原厂部件图。吸液枪在左前立柱存放，图中展示的是使用时外接容器、软管及快接的关系。二次侧汇入关系取自原厂管路图。吸液枪使用时的容器位置、接头内部、泵的具体料号与柜内短管的弯折缺少公开依据，场景以连接关系与结构示意表达。[原厂部件位置](https://www.vertiv.com/49c664/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=68) · [原厂管路图](https://www.vertiv.com/49c664/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=72)
- 马达、泵头端口、防振安装脚和快接的金属套筒、紧固面及软管压接细节参考同类部件原厂产品照片。机柜金属与管件反光另以同类 CDU 开柜现场照片比对。模型的布置、料号和表面处理为参考重建。[Xylem 泵产品照片](https://www.xylem.com/siteassets/brand/flojet/resources/technical-brochure/flojet-lf-plus-rlfp222202d-datasheet.pdf#page=1) · [Parker 快接产品照片](https://www.parker.com/content/dam/Parker-com/Literature/Canada/Canada-Support-Assets/WK-MK112-Hydraulic-Quick-Coupler-Sept-2017.pdf#page=5) · [同类开柜现场照片](https://www.theregister.com/2025/11/20/heavy_industry_invades_sc25/)

## 模型复用

[`chassis.glb`](chassis.glb) 从《供回》使用的 Vertiv XDU2300 Top 提取并减面。整柜总览展示柜架、外侧板、前后门和顶板，进入补液舱后隐藏外壳。原始版本为 `2026.10.14_02`，许可 CC BY 4.0。运行 `node designs/cdu-makeup/build-chassis.mjs` 可重新生成。[原始模型](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top) · [许可](https://creativecommons.org/licenses/by/4.0/)

`model.ts` 的 `createModel()` 以米为单位，Y 向上、+Z 朝柜前。它返回独立可定位的部件组。P4 和 P5 各自的管段与流向标记从同一组曲线生成，灯光、标签和镜头由作品页单独设置。
