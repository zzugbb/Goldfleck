# 快接 · Quick Disconnect

[打开作品](https://zzugbb.github.io/Goldfleck/designs/quick-connect/)

柜后有两根外形相近的软管时，从供液或回液开始，可核对计算节点和柜后歧管的两个接点。清单按当前介质流向排列，点三维软管或接头会同步更新台账。点台账定位时，接头可见就保留当前角度，接头被遮挡时恢复到可见的观察角度。近景用同一组插头与插座展示插合、分离，以及拇指锁扣和软管端。手机可从模型返回台账。画布获得焦点时，方向键可以旋转。

## 实物依据

- 采用 CPC Everis UQD04 的手动快接组合。软管侧为 3/8 英寸锁定倒钩插座 `UQD04D17006LBLU/LRED`，节点侧为 SAE-6 插头 `UQD04D46006BLU/RED`。外壳、六角扳手位、嵌入壳体的锁扣与蓝红标记参考原厂部件照。模型外露螺纹采用 9/16-18 的螺距。[插座产品图](https://www.cpcworldwide.com/Liquid-Cooling/Products/Blind-Mate/UQD04-UQDB04/ID/UQD04D17006LBLU) · [插头产品图](https://www.cpcworldwide.com/Liquid-Cooling/Products/Blind-Mate/UQD04-UQDB04/ID/UQD04D46006BLU)
- 插头总长 45.4 mm，插座总长约 71.5 mm。定位肩、配合面和受口比例参考 OCP 的 UQD04 接口图。CPC 新版表格的插座总长英制栏为 2.81 英寸，模型采用与英制栏相符的约 71.5 mm。可见阀面和插合行程为外观示意，节点面板、歧管及软管路径为巡检样板。两根支路软管在倒钩上压接，歧管顶部用独立接头接柜外的供回液总管，模型在机柜外边界截断。歧管安装和供回软管参考公开设备资料。[nVent 歧管安装图](https://www.nvent.com/sites/default/files/acquiadam_assets/2022-11/nVent-SB-H85398-DNSCooling-USEN.pdf#page=8)[CPC 尺寸图](https://www.cpcworldwide.com/Portals/0/Downloadable-Content/TRM/Literature/Spec-Sheets/CPC-Everis-UQD04-UQDB04-Spec-Sheet.pdf#page=2) · [OCP UQD 接口规范](https://www.opencompute.org/documents/ocp-universal-quick-disconnect-uqd-specification-rev-1-0-2-pdf/#page=6)

## 资产复用

自建快接插头与插座模型采用 [Apache-2.0](../../LICENSE)。

[`uqd04.glb`](uqd04.glb) 包含已对轴的两组快接，采用米制，Y 轴向上，轴向从节点到软管为 +X。两组模型位于 Y = ±0.030 m。可以保留整组，也可以分别取其下以 CPC 零件号命名的插头和插座。将 `Node mounting face` 对齐节点面板外表面，将软管起点对齐 `Hose seat`。原有的 `Node threaded end` 与 `Hose barb end` 标记伸入对接件的端点，便于核对装配覆盖。需要参数化接入时，`model.ts` 的 `createCoupling()` 返回分开的 `root`、`plug` 与 `socket`。GLB 和页面模型使用同一套重建几何。
