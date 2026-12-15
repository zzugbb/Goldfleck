# 页边有据

[打开作品](https://zzugbb.github.io/Goldfleck/designs/margin-notes/) · 引文溯源

## 体验

从观察手记中选择一条结论，在原文里核对对应行，再用「回看结论」返回。窄屏下可检查往返后的阅读位置。

## 复用

从 [`reader.ts`](reader.ts) 开始。`notes` 保存结论与原文的对应关系，`showNote` 处理摘录和页码。替换文章后逐条复核引文起止行，避免正文增删造成错位。

另见[《帧谱》](../frame-ledger/README.md)，对照如何从结论或事件定位到原始片段。
