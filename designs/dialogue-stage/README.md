# 候场

[打开作品](https://zzugbb.github.io/Goldfleck/designs/dialogue-stage/) · 对白排演

## 体验

在台本中选一句对白，调整语速，观察舞台逐字显示。点「改词」增补角色或台词，保存后从编辑处继续，最后复制 JSON。

## 复用

从 [`main.ts`](main.ts) 开始。用 `Cue` 表示台词。将选中的句子和已揭示的字数分开维护，切句时重新安排计时。修改剧本时用含表情符号的文本检查分字。

另见[《错山》](../fold-stage/README.md)，对照纸片层次和舞台构图在可操作场景里的用法。
