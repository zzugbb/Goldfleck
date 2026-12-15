# 檐下频率

[打开作品](https://zzugbb.github.io/Goldfleck/designs/rain-index/) · 环境声播放

## 体验

点「收听雨声」，依次切换店檐、巷口和车窗，比较同一场雨在三个位置的听感与画面变化。再次操作播放按钮可停止收听。

## 复用

从 [`sound.ts`](sound.ts) 开始。`rainLoop` 生成雨声循环，`Receiver` 处理不同听音位置。增加位置时同步调整 `main.ts` 的 `places`、页面选项和 `stills` 里的配图。

另见[《孔乐》](../punch-tune/README.md)，从切换环境声场转到可操作的提示音试听。
