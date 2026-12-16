# 上联 · 桥架检修影响预览

[打开作品](https://zzugbb.github.io/Goldfleck/designs/uplink/)

用于确定一段桥架进入检修范围后，哪些计算柜还有已核实的上联。页面默认选中 T-01。左侧标出桥架区段和光纤，右侧列出两台计算柜和四条上联。点一条上联可查看全线，点「定位源端」或「定位对端」可近看对应交换机的插口。桥架、台账和端头共用同一份布线记录。

| 光纤 | 源端 | 对端 | 检修区段 |
| --- | --- | --- | --- |
| F01 | R01 / LEAF-01 / 29 | N01 / SPINE-01 / 01 | T-01 |
| F02 | R01 / LEAF-01 / 32 | N02 / SPINE-02 / 01 | T-01 |
| F03 | R02 / LEAF-02 / 29 | N01 / SPINE-01 / 04 | T-01 |
| F04 | R02 / LEAF-02 / 32 | N02 / SPINE-02 / 04 | T-02 |

- 检修 T-01 时，R01 的两条路都经过检修段，R02 保留 F04。检修 T-02 时，R01 保留两条，R02 保留 F03。
- 可模拟 F04 未登记走线。两端身份仍可核对，三维只画这条线已知的端头。若其余线路都经过检修段，该柜显示「走线待核实」。若已有一条确认避开检修段，则同时列明已保留条数与待核实条数。
- 结果依据登记的物理路径和所选区段计算。业务连通性、光功率、端口运行状态和现场施工条件需要各自核对。
- 四台机柜、两条梯式桥架、桥架横档与接板、护弯出线件、光纤、交换机端口及接头均在米制 GLB 内。支路经护弯槽越过连续侧板，在桥架内回落到对应走线槽。GLB 保存完整样板。浏览时的检修标记和资料缺失状态由页面生成。光纤护套按 3 mm 外径建模，检修总览加宽显示状态线。交换机使用通用 1U、双排 QSFP28 布局，端口编号以及桥架区段为样板记录。

设备形态参考 [NVIDIA Spectrum SN2000 硬件手册](https://docs.nvidia.com/nvidia-spectrum-sn2000-1u-switch-systems-hardware-user-manual.pdf)；介质与连接型式参考 [Cisco 100GBASE-SR4 规格](https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/transceiver-modules/datasheet-c78-736282.html)和 [Corning 3 mm MPO 跳线规格](https://ecatalog.corning.com/optical-communications/IN/en/Fiber-Optic-Cable-Assemblies/Indoor-Cable-Assemblies/Multifiber-Indoor-Cable-Assemblies/12-Fiber-MTP%C2%AE-PRO-Jumper/p/J757512QEZ-NB003MI)；梯式桥架和护弯件参考 [Eaton 梯式桥架设计指南](https://www.eaton.com/content/dam/eaton/products/support-systems/cable-management/b-line-cable-tray-design-considerations.pdf#page=4)及 [KwikSplice 侧壁护弯出线件](https://www.eaton.com/my/en-us/catalog/support-systems/kwiksplice-cable-tray.html)。室内拓扑参考 [Juniper 叶脊组网示例](https://www.juniper.net/documentation/en_US/day-one-books/DO_Apstra.pdf#page=11)。

端口近景可分辨冲压金属笼、口沿弹片、光模块壳和 MPO 插头。光模块主体截面按 18.35 × 8.5 mm 建模。双排端口笼的冲压构造和弹片参考 TE 的堆叠式连接座，端口编号沿用样板台账。[SFF-8661 模块图纸](https://members.snia.org/document/dl/25959#page=13) · [TE 2227666-2 连接座](https://www.te.com/en/product-2227666-2.html)

原创机柜、桥架、交换机和光纤模型采用 [Apache-2.0](../../LICENSE)。

模型使用 `EXT_mesh_gpu_instancing`，详见[导入兼容性](../../docs/model-reuse.md#导入兼容性)。运行 `node designs/uplink/build-model.mjs` 可重新生成 GLB。
