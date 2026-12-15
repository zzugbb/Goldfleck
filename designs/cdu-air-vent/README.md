# 排气 · Air Vent

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cdu-air-vent/)

换滤芯或充液调试时，先认出要核对的阀，再确认该从哪一面开柜。默认近看左滤筒的排气阀。右栏切换三处点位，标记、镜头和原厂资料随点位变化。「整柜定位」保留点位，标题标出镜头朝向的柜面。点模型上的编号可进入近景，点「复位」回到所选点位的柜面。浏览器从资料页返回时恢复点位、视图、角度和缩放。手机上的「返回点位」把焦点送回当前核对项。

这件作品选录滤筒顶部两处排气点和柜后低处泵入口集管上的一处排气点。点位编号为作品内的定位标记。柜前左右以面向柜门为准。[滤筒检修图 7.3](https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=62) · [柜后部件图 20000262](https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=69)

## 模型依据与复用

- 柜架沿用《抽芯》从 Vertiv XDU2300 Top 提取的模型。滤筒、卡箍、集管及泵组也与《抽芯》共用。柜架原厂版本为 `2026.10.14_02`，许可为 CC BY 4.0，按开柜观察方式展示。[固定版本原始资产](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 阀与安装座的位置依据原厂部件图，集管、并联泵与滤筒对应关系依据原厂管路图。柜内局部弯管和接头按图重建，尺寸用于三维定位展示。平顶滚花盖、偏心金属气帽和镀镍阀身参考 Caleffi 同类产品照片。安装座焊缝贴合滤筒与集管的各自曲率。XDU2300 实机阀料号未获确认。[充液说明](https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=50) · [原厂管路图](https://www.vertiv.com/49bfb5/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=72) · [Caleffi 阀体照片](https://www.caleffi.com/en-int/automatic-air-vent-5022-caleffi-502221)
- `model.ts` 的 `createModel()` 返回模型及三组阀体和标注锚点。以米为单位，Y 轴向上，+Z 朝柜前。点位键与 `data.ts` 共用，可用于把检修清单联到三维场景中的位置。
