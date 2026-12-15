# 影铸

[打开作品](https://zzugbb.github.io/Goldfleck/designs/shadow-cast/) · CSS 阴影调校

## 体验

在纸样上增加一层阴影，选择该层调整参数和颜色。移除后比较叠加差异，再复制 CSS。

## 复用

从 [`main.ts`](main.ts) 开始。`Layer` 描述单层参数，`layerCss` 生成对应样式。增加预设时保留图层顺序，让舞台预览和复制出的样式使用相同的参数。

另见[《取色标本》](../chroma-still/README.md)。把配色和层叠阴影放在两种实时预览里参照。
