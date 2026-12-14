# 素材与授权

碎金原创代码与项目文档采用 [Apache-2.0](LICENSE)，版权归 zzugbb 所有。作品素材以各自的许可说明为准，第三方模型保留原许可。设备品牌、商标和链接所指向的外部参考资料遵循各自权利人的条款。

如果素材没有标注许可，可通过 [Issue](https://github.com/zzugbb/Goldfleck/issues/new/choose) 向维护者确认复用范围。

## 随项目发布的第三方模型

| 原始资产 | 作者与许可 | 项目中的处理 |
| --- | --- | --- |
| DGX GB300 NVL72 SimReady | NVIDIA Corporation · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [原始版本](https://huggingface.co/datasets/nvidia/simready-dsx/tree/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300) | 转为 GLB，按不同视图减面、合并网格或裁取近景几何。[液架](designs/liquid-rack/README.md) · [供回](designs/cdu-loop/README.md) |
| XDU2300 Top SimReady | Vertiv · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [原始版本](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top) | 转为 GLB，部分作品提取柜架、减面并调整材质。[供回](designs/cdu-loop/README.md) · [抽芯](designs/filter-access/README.md) |

下载并再发布上述模型或其衍生文件时，请随文件保留原作者、来源、许可链接和改动说明。混合场景中的外部模型沿用对应许可。各作品的 README 记载具体模型版本、复用关系和建模参考。

## 随模型发布的第三方材质

| 原始资产 | 作者与许可 | 项目中的处理 |
| --- | --- | --- |
| [Brown Mud](https://polyhaven.com/a/brown_mud) | Rob Tuytel · Poly Haven · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 调整分辨率并重新编码颜色、法线和组合贴图，用于《入线》的土层剖面及《路侧》的花池覆土。[路侧用法](designs/roadside/README.md#构造与材质来源) |
| [Rough Concrete](https://polyhaven.com/a/rough_concrete) | Dimitrios Savva · Poly Haven · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 调整分辨率与颜色，用于《入线》的预制井、铺装和基础，《路侧》的步道、路缘和基座，《导向》的场地铺装和混凝土底座，以及《机房楼》的混凝土、地坪和屋面。《导向》的预制墙板和屋面卷材也沿用法线图。[入线用法](designs/cable-entry/README.md#材质与许可) · [路侧用法](designs/roadside/README.md#构造与材质来源) · [导向用法](designs/wayfinding/README.md#构造与素材) · [机房楼用法](designs/data-center-building/README.md#构造与素材) |

## 作品配图与参考资料

[《园区主入口》](designs/campus-entrance/README.md#构造与素材)的默认园名由 Google 与 Adobe 的 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 渲染，字体采用 [SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)。作品保留默认园名的灰度图和挤出的金属字网格，未打包字体文件。

项目的独立配图包括以文字提示生成的 ImageGen 图片，以及用脚本生成的噪点纹理。作品封面用于展示页面实景。

部分自建模型参考了公开的设备规格、安装手册和照片。对应链接放在作品说明中，便于核对场景依据和模型处理方式。
