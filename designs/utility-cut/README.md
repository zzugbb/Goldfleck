# 井下 · Below Grade

[打开作品](https://zzugbb.github.io/Goldfleck/designs/utility-cut/)

园区道路施工前的地下管线定位样板。先选西段或东段查涉及管线，再从右侧点击管段或井点，在地表、局部剖面和平面台账之间核对位置。平面台账使用固定俯视方向，可缩放。四个井点都能切换到剖切近景，查看井壁穿孔、踏步或线缆支架。近景移开观察侧井壁并隐藏旁边无关的管段，GLB 中保留完整构件。点 A 栋入楼标记或「查看入楼近景」可放大看预埋钢套管与压紧密封。

- 西段涉及 TX-01、TX-02。沿 T01 可找到 A 栋基础上的两路穿墙通信管。选中范围外的管段仍可从清单核对，预查数量遵循选中的路段。
- 东段涉及 TX-01、TX-03、RW-01。TX-03 的平面记录用虚线表示，GLB 中没有对应的地下管段。
- 涉及范围按管段中心线与拟施工矩形的平面相交判定。列表中的埋深是整段在样板地坪下的管顶覆土深度。现场使用时，管径、定位误差、台账时效和探测资料需要随实际项目接入。

## 构造参考

通信接续井参考预制井的穿墙开口和铸铁座圈，雨水井参考预制底座、调平构造和井身装配。井位、井深、管径和建筑布局采用演示尺寸。

- [Oldcastle 预制公用接续井构造图](https://oldcastleinfrastructure.com/wp-content/uploads/2018/11/BG_LEB_12x6x7_Vault-MTEMC-612_53591.pdf#page=1)
- [Oldcastle 雨水井、井盖与井身装配图](https://oldcastleinfrastructure.com/wp-content/uploads/2018/11/020-48MH.pdf#page=1)
- [Eaton 穿墙通信导管压紧式密封](https://www.eaton.com/us/en-us/catalog/environmental-seals-fire-seals/link-seal-environmental-seal-for-conduit.html)
- [Trelleborg 雨水井管口柔性连接构造](https://www.trelleborg.com/en/waterinfrastructure/products-and-solutions/seals-for-pipes-and-manholes-and-ancillary-equipment/connectors/pipe-to-manhole/trelleborg-911)
- [FHWA 地下管线资料分级](https://www.fhwa.dot.gov/programadmin/PUS.html)

## 模型复用与验证

原创地下管线、井室及场地模型采用 [Apache-2.0](../../LICENSE)。

模型以米为单位，Y 轴向上，地表 Y=0。隐藏对应的 `Ground_*` 可得到局部剖面。同时隐藏 `Cover_*` 和 `Section_face_*` 可打开相应井的剖切近景。管段和井室分别保留命名节点，便于接入其他三维场景。地表、土体和混凝土的颜色与法线贴图内嵌在 GLB。

```sh
node --experimental-transform-types --no-warnings designs/utility-cut/build-model.mjs
node --experimental-transform-types --no-warnings --test designs/utility-cut/model.test.mjs
```
