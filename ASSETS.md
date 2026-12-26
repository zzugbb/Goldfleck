# 素材与授权

除另有说明外，碎金的原创代码、项目文档、三维模型（含独立构件与组合场景）、动画、程序化材质与贴图均采用 [Apache-2.0](LICENSE)，版权归 zzugbb 所有。再分发时请附上许可证副本，保留适用的版权和署名声明，并在修改过的文件中标明改动。

第三方模型、材质和字体沿用各自的许可。同一份 GLB 可能包含不同来源的构件，复用前请从[作品索引](designs/README.md)查阅对应说明。对未标明许可的素材，可通过 [Issue](https://github.com/zzugbb/Goldfleck/issues/new/choose) 确认复用范围。

## 随项目发布的第三方模型

| 原始资产 | 作者与许可 | 项目中的处理 |
| --- | --- | --- |
| DGX GB300 NVL72 SimReady | NVIDIA Corporation · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [原始版本](https://huggingface.co/datasets/nvidia/simready-dsx/tree/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300) | 转为 GLB，按不同视图减面、合并网格或裁取近景几何。[液架](designs/liquid-rack/README.md) · [供回](designs/cdu-loop/README.md) |
| XDU2300 Top SimReady | Vertiv · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [原始版本](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top) | 转为 GLB，部分作品提取柜架、减面并调整材质。[供回](designs/cdu-loop/README.md) · [抽芯](designs/filter-access/README.md) |

再发布上述模型或其衍生文件时，请保留原作者、来源、许可链接和已有改动说明，并注明自己的改动。例如，[《风液机房》](designs/hybrid-room/README.md#模型复用)的整房下载包含上述两款设备。[《冷廊》](designs/cold-aisle/README.md#glb-复用)只在预览中展示 NVIDIA 机柜，下载的围护套件不含机柜。

## 随模型发布的第三方材质

| 原始资产 | 作者与许可 | 项目中的处理 |
| --- | --- | --- |
| [Brown Mud](https://polyhaven.com/a/brown_mud) | Rob Tuytel · Poly Haven · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 调整分辨率并重新编码，作为[入线](designs/cable-entry/README.md#材质与许可)和[路侧](designs/roadside/README.md#构造与材质来源)的土壤贴图。 |
| [Rough Concrete](https://polyhaven.com/a/rough_concrete) | Dimitrios Savva · Poly Haven · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 调整分辨率和颜色，用于[入线](designs/cable-entry/README.md#材质与许可)、[路侧](designs/roadside/README.md#构造与材质来源)、[导向](designs/wayfinding/README.md#构造与素材)和[机房楼](designs/data-center-building/README.md#构造与素材)的铺装及建筑表面。 |

## 字体与字形

Google 与 Adobe 的 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 字体采用 [SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)。[《导向》](designs/wayfinding/README.md#构造与素材)和[《机房楼》](designs/data-center-building/README.md#构造与素材)嵌入了用该字体渲染的牌面图。[《园区主入口》](designs/campus-entrance/README.md#构造与素材)保留默认园名的灰度图和挤出的金属字网格。项目未打包字体文件。

## 项目演示视频

[演示视频](README.md#项目演示)结合了作品录屏和三维模型渲染，README 中的作品预览图截自视频。片中[风液机房](designs/hybrid-room/README.md#模型复用)使用了 NVIDIA 机柜和 Vertiv 冷却液分配单元，来源与署名见[第三方模型](#随项目发布的第三方模型)。配乐由 Sound 生成，混音中加入了[《孔乐》](designs/punch-tune/README.md)的纸带演奏声。

## 作品配图与参考资料

项目使用 ImageGen 根据文字提示生成示例配图，用于展示页面效果与交互。这些配图不在上述 Apache-2.0 授权范围内。[《帧谱》](designs/frame-ledger/README.md)的噪点纹理由脚本生成，按程序化贴图授权。作品封面取自实际页面，画面中的素材沿用各自的许可。

部分园区和机房样板参考了 Mirage 项目的场地尺寸、设备编号和模拟监测点位。运行碎金和导入模型均无需该项目。

自建模型参考的公开设备规格、安装手册和照片见各作品说明。项目许可不涵盖第三方品牌、商标和外部参考资料。
