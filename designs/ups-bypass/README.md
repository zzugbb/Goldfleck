# 旁路

[打开作品](https://zzugbb.github.io/Goldfleck/designs/ups-bypass/)

UPS 计划检修时，选定演练工况，分别核对四个负载是否有电、是否仍有电池后备。点击负载从读数定位机房侧穿墙点。点击设备、配电柜清单或单线图可在三维中定位对应实体。柜顶视角展示进出线，柜底剖视隐藏上部遮挡，半透明托梁保留安装位置，让直流护套、压盖和两端落线板同框。两种演练工况可以分别叠加模拟上游失电。

## 样板关系

| 工况 | 两路 IT 馈线 | CDU、精密空调 | 保有电池后备的负载 |
| --- | --- | --- | --- |
| 正常，上游可用 | 经 UPS 逆变供电 | 低压直馈有电 | 2 |
| 正常，上游失电 | 由电池经 UPS 逆变维持 | 失电 | 2（电池正在供电） |
| 检修旁路，上游可用 | 经检修旁路供电 | 低压直馈有电 | 0 |
| 检修旁路，上游失电 | 失电 | 失电 | 0 |

样板采用单一上游电源、可用电池和单套 UPS。单线图只展示本样板的供电路径，柜内连接在图上表达。站点配电拓扑、实际保护配置、电池可用容量和持续时间需按项目数据核实。

## 设备与接管

- UPS 按 Eaton 93PM Gen 2 200/250 kW 顶排风外形重建，主柜使用 560 × 1067 × 1880 mm 公称包络，左置 SIAC-B 与主柜并列总宽 875 mm。门框、金属穿孔板、屏幕、狭长状态灯、侧柜盖板和底脚依据公开图与照片建模。样板选用单电源逻辑；三维不展示断路器的操作机构。 [外形图](https://www.eaton.com/content/dam/eaton/products/backup-power-ups-surge-it-power-distribution/backup-power-ups/eaton-93pm-ups/93pm-480v/eaton-93pm-480v-gen2-250kw-ups-manual-p-164001031.pdf#page=31) · [原厂照片](https://automotive.eaton.com/us/en-us/catalog/backup-power-ups-surge-it-power-distribution/eaton-93pm-480v-ups.html)
- 电池在旁路柜对侧，从柜底接入 UPS 的 DC 落线板。旁路柜的交流线由顶板进出。下层桥架承接 UPS 组和 IT 馈线，上层桥架承接两路制冷直馈，由横档上的衬垫夹具支撑和约束。各路线表示回路的外部走向，导体根数、并行导管和现场尺寸按项目设备及施工资料确定。 [进线示意](https://www.eaton.com/content/dam/eaton/products/backup-power-ups-surge-it-power-distribution/backup-power-ups/eaton-93pm-ups/93pm-480v/eaton-93pm-480v-gen2-250kw-ups-manual-p-164001031.pdf#page=67) · [原厂单线图](https://www.eaton.com/content/dam/eaton/products/backup-power-ups-surge-it-power-distribution/backup-power-ups/eaton-93pm-ups/93pm-480v/eaton-93pm-480v-gen2-250kw-ups-manual-p-164001031.pdf#page=114) · [桥架线缆夹具](https://automotive.eaton.com/us/en-us/catalog/support-systems/cable-containment.html)
- 静态 GLB 包含五台设备、双层桥架、穿墙套管和柜底直流沟，采用米制、Y 向上，设备与八条线缆均有独立命名节点。浏览器中的路径着色与剖视由界面切换。

配电设备及管线的原创模型采用 [Apache-2.0](../../LICENSE)。

运行 `node --experimental-transform-types designs/ups-bypass/build-model.mjs` 可重建 GLB。运行 `node --experimental-transform-types --test designs/ups-bypass/model.test.mjs` 可核对四种工况、线缆端点、进出线开孔和导出模型。
