# 低流量 · Low Flow

[打开作品](https://zzugbb.github.io/Goldfleck/designs/low-flow/)

在柜侧总管流量下降时，从曲线上选中一个采样时刻，同时查看循环泵和供回液阀的反馈。选择任一读数可拉近到对应设备，也可以从模型上的标签回到同一行读数。适合参考 Mirage 里从液冷趋势进入设备排查的流程。

## 回放

- 14:24 的柜侧总流量为 64 L/min，低于 80 L/min 的演示下限。泵反馈运行，供液阀反馈开启，回液阀反馈过期。
- 14:25–14:26 没有流量样本，趋势留白，快照显示断采。14:27 恢复采样时流量仍低，14:28 回到演示下限以上。
- 泵与阀分别保留有效、过期和缺采状态。时间由两个方向键、上一分钟和下一分钟按钮或曲线上对应位置切换。四个测点共享同一个回放时刻。
- 近景同步显示对应读数及采样时刻，阀近景另外标明阀柄方向为示意。旋转时，标注只指向可见的对应设备。
- 流量采样来自多柜共用的柜侧总管，定位范围到 CDU 与总管。读数、采样周期和下限均用于演示。

## 模型

模型是柜侧水路的示范布置。机柜回液经回液阀进入板式换热器，再从循环泵的轴向吸入口进泵，从径向排出口经流量计、供液阀进入柜侧供液总管。板换另一对接管为设施侧，展示至接口。图上的箭头标示设计流向，阀柄和仪表外观用于识别设备。

- 柜侧回路与部件，见 [Vertiv CoolChip CDU2300 水路图](https://www.vertiv.com/49eab6/globalassets/shared/vertiv-coolchip-cdu2300_installation-commissioning-and-maintenance_gl-english_sl-80095_rev0625.pdf#page=72)。
- 板式换热器的四接管，见 [Alfa Laval 安装说明](https://www.alfalaval.com/globalassets/documents/products/heat-transfer/plate-heat-exchangers/brazed-plate-heat-exchangers/instruction-manuals/instruction-manual-brazed-plate-heat-exchangers-en.pdf#page=18)。
- 端吸离心泵的前接管、顶出接管及底座装配，见 [KSB Etanorm 产品照片与说明](https://www.ksb.com/en-se/lc/products/pump/dry-installed-pump/etanorm-etanorm-myflow-etanorm-pro/e04b)。
- 电机转到背面可见冲孔风罩及里面的风扇。电源从电机顶部接线盒的侧进线接头引出，沿底座管夹到本地接线盒。风罩孔排、风扇和外部走线用于说明结构，按同类原厂部件参考建模。[KSB 电机进线说明](https://live-commerce-proxy-e2e-sales.ksb.com/rest/v2/ksb/users/anonymous/odata/disfile?application=PDF&checksum=664be7c3345b512022890acd4b7e0129a48a4923fc78fe6294fa6c6cda7b6893&documentNumber=1514.8&documentPart=EN&documentType=YTO&documentVersion=05&extension=PDF&mimetype=application%2Fpdf&salesOrg=1000#page=26) · [IEC 风罩产品照片](https://shop.seipp-gmbh.de/en/products/iec-fan-hoods)
- 在线式电磁流量计沿外壳背面的单根 M12 线引至仪表接线盒。[Bürkert Type 8050 数据表](https://www.burkert.com/en/Media/plm/DTS/DS/ds8050-standard-eu-en.pdf#page=4)
