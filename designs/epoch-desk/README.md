# 对时

[打开作品](https://zzugbb.github.io/Goldfleck/designs/epoch-desk/) · 日志时间换算

## 体验

输入 Unix 时间戳，切换自动、秒和毫秒，或改用 ISO 日期。同时核对 UTC、上海和自选时区，复制所需格式。

## 复用

从 [`time.ts`](time.ts) 开始。`parseUnix` 和 `parseIso` 负责解析，`localTime` 负责显示。复用时可用同一时刻的秒值和毫秒值对照，检查切换时区后对应的时间点是否保持一致。

另见[《时格》](../cron-calendar/README.md)，用月历视角核对时间配置在实际日期上的落点。
