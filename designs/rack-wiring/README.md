# 接线簿 · DGX GB300 NVL72

这件作品供机房界面定位接线使用。整柜视图展示 18 张计算托盘的网络线束，端口台账聚焦 U37 的 8 条链路和 U45 的一条带外上联。点一条台账记录或模型中的示例线，可同时查看源口、用途、介质和对端。柜内链路的近景会同时纳入两端，出柜链路沿顶部桥架交接，并在台账显示柜外设备。

## 端口与线路依据

| 用途 | U37 端口 | 对端 |
| --- | --- | --- |
| 计算互联 | 四个 ConnectX-8 OSFP，800G XDR | Q3400-RD 的四个计算 Rail 叶交换机 |
| 存储 | BlueField-3 S1，400 GbE QSFP112 | SN5600D 存储接入叶 |
| 带内管理 | BlueField-3 M1，400 GbE QSFP112 | SN5600D 带内接入叶 |
| 带外管理 | 主板 BMC 和 BlueField BMC，1 GbE RJ45 | SN2201 端口 1、2，再由端口 49 以 100 GbE 上联 |

端口中心取自 NVIDIA SimReady 机柜 CAD 和官方 GB300 正面接口图。M1/S1 的用途按 Mission Control 的 GB300 点对点示例，带外交换机位于 U45。线束弯曲和桥架参考 Nebius 的现场照片。护套配色、分配到 SN2201 的具体编号、走线路径和柜外叶交换机的分配均为本作品的示例配置。

- [GB300 端口图](https://docs.nvidia.com/dgx/dgxgb200-user-guide/_images/network-port-types-gb300.png)
- [SN2201 端口布局](https://networking-docs.nvidia.com/sn2201hw/led-notifications#port-leds)
- [DGX GB300 SuperPOD 参考架构](https://docs.nvidia.com/pdf/dgx-spod-gb300-ra.pdf)
- [Mission Control 的 GB300 点对点接线](https://docs.nvidia.com/mission-control/docs/north-south-network-deployment-guide/2.5.0/nsnetcfg-input-file-format-manifest.html#gb300-compute-tray-connections)
- [Nebius 的 GB300 部署现场照片](https://nebius.com/blog/posts/first-live-nvidia-gb300-nvl72-deployment-in-europe)

柜体共用[《液架》来源和许可](../liquid-rack/README.md)中署名的 NVIDIA Corporation GB300 SimReady GLB，线路和插头在《接线簿》的场景中组装。
