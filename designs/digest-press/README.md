# 印证

[打开作品](https://zzugbb.github.io/Goldfleck/designs/digest-press/) · 文件校验

## 体验

用内置 abc.txt 或拖入本地文件，在计算期间可取消。将预期的 SHA-256 摘要粘贴到比对区，改动一位，观察首处差异。

## 复用

从 [`digest.worker.ts`](digest.worker.ts) 开始。Worker 分块读文件并报告进度。接入其他文件选择器时，沿用 `main.ts` 的取消与切换逻辑，避免旧任务覆盖新结果。

另见[《拾则》](../regex-loupe/README.md)，从分组对读切换到在原文中高亮命中位置。
