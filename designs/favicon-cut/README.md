# 微标

[打开作品](https://zzugbb.github.io/Goldfleck/designs/favicon-cut/) · 图标制作

## 体验

输入一到两个字符，调整底色、字色和圆角，同时查看标签页和 16、32、48 像素预览。可分别下载 ICO 和 SVG。

## 复用

从 [`export.ts`](export.ts) 开始。`paint`、`svgIcon` 和 `icoFile` 共用图标设定。字形位于 `glyph.ts`。增加字形后先在最小尺寸检查笔画，再对照浏览器标签效果。

另见[《留景》](../frame-room/README.md)，对照同一素材如何适应不同尺寸与画幅。
