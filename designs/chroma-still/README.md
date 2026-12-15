# 取色标本

[打开作品](https://zzugbb.github.io/Goldfleck/designs/chroma-still/) · 界面配色

## 体验

选一支色票，在柑橘照片上拖动取样针。方向键移动一个像素，按住 Shift 每次移动十个像素。单色复制 HEX，整组复制 CSS。

## 复用

从 [`main.ts`](main.ts) 开始。沿 `sample` 查看原图像素取样，沿 `project` 查看取样针在缩放后的画面中如何定位。换用自己的照片时，保留原图坐标，窗口变化后再换算显示位置。

另见[《微标》](../favicon-cut/README.md)，用选出的配色制作图标，查看缩到标签页后的辨识度。
