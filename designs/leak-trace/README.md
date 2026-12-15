# 寻漏 · Leak Trace

[打开作品](https://zzugbb.github.io/Goldfleck/designs/leak-trace/)

机房值班员收到 CDU 漏液告警后，第一件事是确定该去哪里查看。《寻漏》把告警对应的检测区和地板下的感应线放在同一幅图里。做类似的设施告警页时，可以先圈出需要检查的范围，再让值班员沿感应线找到发出信号的模块。

## 检查一次告警

1. 在「告警记录」点「定位到地板下」，查看 CDU 下方的告警区。LT460 按区报告漏液，具体哪一处沾液仍需现场排查。[Vertiv LT460 分区检测与地板下布置示意，第 3 页](https://www.vertiv.com/493cba/globalassets/products/monitoring-control-and-management/monitoring/liebert-leak-detection-systems2/31045-liqui-tect-460-qig-rev10_08-22-final-locked.pdf#page=3)
2. 在「检测回路」选择「感应线与固定夹」查看地面布线。再选「检测模块」回查 LT460，或选「终端接头」核对感应线末端。
3. 用图下的放大、缩小按钮细看部件。点「镜头复位」重取当前部件的初始视角，或点「返回检测区」回到同一告警的范围。

## 模型与布置

- **CDU** 复用《供回》中的 XDU2300 Top 模型。原始 OpenUSD 资产由 Vertiv 发布，采用 CC BY 4.0 许可。《供回》将其转换为浏览器使用的 GLB。[原始资产及固定版本](https://huggingface.co/datasets/Vertiv/simready-assets/tree/3d05077747b7867ab998f55bfc6ac92fec41e356/XDU2300_Top) · [许可](https://creativecommons.org/licenses/by/4.0/) · [《供回》转换说明](../cdu-loop/README.md)
- **LT460 检测模块** 依据 Vertiv 安装指南的外壳和连接示意独立建模。手册展示了模块与感应线的连接，以及感应线围绕受监测区域的布置方式。[Vertiv Liebert Liqui-tect 460 安装指南](https://www.vertiv.com/493cba/globalassets/products/monitoring-control-and-management/monitoring/liebert-leak-detection-systems2/31045-liqui-tect-460-qig-rev10_08-22-final-locked.pdf)
- **感应线和配件** 按 LT500Y、四针插头、LT500-ET 端帽和固定夹建模。未标注的夹具与护套尺寸按原厂图估算。[Vertiv 线缆与配件资料](https://www.vertiv.com/4a2464/globalassets/products/monitoring-control-and-management/monitoring/liebert-liqui-tect-cables-and-accesories.pdf)
- **场地** 的地板分块、设备位置和线缆走向为示例布置。地板按架空地板的面板、横梁和可调支座分层建模。告警色跟随感应线在底层地面的投影，虚线标出原厂模型的机位包络。供电与继电器线束延伸至场景边界。[架空地板剖面与支座图](https://www.unitileindia.com/assets/pdf/Data-Centers-Critical-Rooms/Nex-Gen/USF/NEX-GEN-2000_USF-HPL.pdf#page=3)
