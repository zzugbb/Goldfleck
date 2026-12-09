# 同源

两台机柜的 A/B 都有电，只有 R01 的每一路分别接不同的样板上游。选择一个上游失电，在右侧同时核对运行状态与线源。选择配电柜可追出它的全部馈线。选择 A 或 B 路可定位该馈线，切到柜后查看对应 0U PDU、插座、插头和设备电源输入。失电线路在连续实体护套上显示红色断续标记。

| 工况 | R01 双路独立 | R02 双路同源 |
| --- | --- | --- |
| 正常 | A/S1、B/S2 均带电 | A/S1、B/S1 均带电 |
| S1 失电 | 仅 B/S2 | 两路失电 |
| S2 失电 | 仅 A/S1 | A、B 均由 S1 供电 |

S1、S2 的独立性是演练输入。样板从两台上游柜馈出端追到机柜电源，按电气连接推演端点可用性。设备由剩余一路带载是样板假设，现场需同时确认供电容量、设备电源策略和实际独立性。

复用《双路》已建模的 800 mm 级机柜、0U PDU 和电源线结构，为本作品专用的柜顶进线开孔。配电柜、分层电缆梯架、馈线夹具和接头按样板布置。原厂说明中的后置 PDU 安装位置可参照 [Vertiv VR Rack 安装指南](https://www.vertiv.com/4a85f3/globalassets/shared/vertiv-vr-rack-user-guide-sl-11425.pdf#page=22)。

GLB 采用米制、Y 向上。两台配电柜、两台机柜、四条馈线、柜后 PDU 和电源线各有命名节点。以 Node.js 22.18 或以上运行 `node --experimental-transform-types designs/shared-source/build-model.mjs` 可重建文件。运行 `node --experimental-transform-types --test designs/shared-source/model.test.mjs` 可核对工况、馈线、开孔及导出的模型。
