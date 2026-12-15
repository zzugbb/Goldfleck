# 换热 · Heat Exchange

[打开作品](https://zzugbb.github.io/Goldfleck/designs/heat-exchange/)

柜侧供液升温时，先把两条回路放在同一时刻看。《换热》将柜侧供回液与设施侧供回水并列排列，每侧各列一对温度和一条总管流量。可从读数回查对应的测点。这种排法适合需要跨设备或跨回路核对读数的监测页面。

## 测点

六个编号与安装位置沿用 Mirage 的模拟监测定义，见 Mirage 仓库中的 `src/hybrid-monitoring.ts`。不同侧的「供」与「回」各自对应下面的流向。

| 位置 | 供温 | 回温 | 体积流量 |
| --- | --- | --- | --- |
| 柜侧 | TT-21，CDU 送往计算柜 | TT-22，计算柜返回 CDU | FT-21，计算柜共用的供液总管 |
| 设施侧 | TT-31，室外干式冷却器送往 CDU | TT-32，CDU 返回室外干式冷却器 | FT-31，返回干式冷却器的回水管 |

## 回放

`data.ts` 独立编排了 09:40 至 09:49 的十个合成快照。选中的分钟表示回看时刻，每条读数另有采样时刻 `observedAt`。两侧温差都按本侧回温减供温计算。只有供温和回温均有效且采自同一时刻，才显示差值。

| 时刻 | 可以核对的情况 |
| --- | --- |
| 09:44 | 柜侧供液升至 29.4 °C，回液为 35.4 °C，两者相差 6.0 °C。设施侧供回水相差 4.8 °C，设施回水流量缺采。 |
| 09:45 | 设施回水温度过期，上一次采样在 09:44。设施侧暂时无法计算温差。 |
| 09:46 | 柜侧回温仍有效，但采自 09:45，与供温相差一分钟。页面保留两条读数，柜侧温差暂缺。 |
| 09:47 | 设施供水温度缺采。柜侧供回液均有同刻读数，可继续核对该侧温差。 |
| 09:48 | 六个测点均恢复同刻采样，柜侧温差为 5.9 °C，设施侧温差为 4.7 °C。 |

## 模型

采用板框式换热器示范布置。正面左侧设施水从下口进入、上口流出，右侧柜侧液从上口进入、下口流出。箭头标示两侧的逆流方向。四支温套装在各接管，流量计分别落在设施回水和柜侧供液的直管段。

点板换本体或「板换近景」可转看板片挂槽、承载梁与后立柱。仪表近景留出接头和机头的观察空间。转到背面导致测点被挡时，再点同一行读数可回到能看见测点的角度。

- 四只温度变送器从机头侧面密封接头引出信号线，经带余弯的短引线进入接线槽。两只一体式电磁流量计从壳体背面分别引出电源线和信号线，各侧线槽汇到就地接线盒。仪表外壳、支架和线槽走向为样板布置。[Endress+Hauser 温度变送器进线](https://portal.endress.com/dla/5000842/3334/000/12/BA01028TEN_2522-00.pdf#page=19) · [Siemens 一体式流量计进线](https://cache.industry.siemens.com/dl/files/683/109810683/att_1103281/v1/A5E02338368en_MAG_5000-6000_OI_en-US.pdf?download=true#page=24)
- 板片、垫片、承载梁与两侧逆流，见 [Alfa Laval 板框式换热器工作原理](https://www.alfalaval.com/microsites/gphe/tools/how-gphes-work/)及 [四口接管样图](https://assets.alfalaval.com/documents/p245774af/alfa-laval-8240120948-t6pfg-20m-plates-alloy-316.pdf#page=1)。
- 测量直管段与法兰装配，见 [Siemens 直管段说明](https://cache.industry.siemens.com/dl/files/684/109810684/att_1103287/v1/A5E03063678en_SITRANS_FM_MAG5100W_OI_en-US.pdf?download=true#page=23)及[密封垫装配图](https://cache.industry.siemens.com/dl/files/684/109810684/att_1103287/v1/A5E03063678en_SITRANS_FM_MAG5100W_OI_en-US.pdf?download=true#page=27)。
