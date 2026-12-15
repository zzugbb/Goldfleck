# 孔乐

[打开作品](https://zzugbb.github.io/Goldfleck/designs/punch-tune/) · 游戏提示音编排

## 体验

选择拾取、通关或存档谱样，点纸带上的格子打孔。用方向键移格，调整 BPM 后试听并导出 WAV。清空后可以还原谱样。

## 复用

从 [`audio.ts`](audio.ts) 开始。`presets` 保存谱样，`renderPcm` 生成采样，`wav` 负责封装。修改节拍数或音高时同时核对纸带行列和末音的衰减时间。

另见[《檐下频率》](../rain-index/README.md)，对照音序编排和环境声切换的试听方式。
