# 轻片

[打开作品](https://zzugbb.github.io/Goldfleck/designs/image-weight/) · 图片压缩

## 体验

拖入图片，调整最长边、质量与输出格式。拖动分界线或使用左右方向键对照细节，打开两倍视图后再决定是否下载。

## 复用

从 [`main.ts`](main.ts) 开始。沿 `Source` 和 `Result` 查看原图与编码结果如何分离。更换编码器时，用实际输出字节计算体积，并保留浏览器不支持 WebP 导出时的 JPEG 选项。

另见[《留景》](../frame-room/README.md)，从压缩对照切换到同素材的多画幅预览。
