# 拾则

[打开作品](https://zzugbb.github.io/Goldfleck/designs/regex-loupe/) · 正则试写

## 体验

修改 JavaScript 正则表达式、标志或样本文本，重新匹配。用前后按钮在捕获记录间移动，核对原文高亮和 UTF-16 索引。

## 复用

从 [`matcher.ts`](matcher.ts) 开始。匹配器在 Worker 中返回命中区间与捕获结果。复用时保留 `main.ts` 的中止处理，特别测试空匹配、无匹配和含表情符号的样本。

另见[《印证》](../digest-press/README.md)，对照文本命中和文件摘要怎样标示差异。
