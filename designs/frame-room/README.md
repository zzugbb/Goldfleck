# 留景

[打开作品](https://zzugbb.github.io/Goldfleck/designs/frame-room/) · 封面裁切

## 体验

拖动港池照片上的焦点，用方向键微调。在横幅、方形和竖幅之间切换，检查主体位置后导出 JPEG，也可载入本地照片。

## 复用

从 [`main.ts`](main.ts) 开始。`crop` 计算取景范围，`drawTo` 将其绘入目标画布。增加画幅时同步更新 `formats` 和页面选项，用贴近四角的焦点检查裁切边界。

另见[《轻片》](../image-weight/README.md)，对照图片处理时多画幅预览与局部前后对比。
