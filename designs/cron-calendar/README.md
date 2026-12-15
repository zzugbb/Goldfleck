# 时格

[打开作品](https://zzugbb.github.io/Goldfleck/designs/cron-calendar/) · 定时任务预览

## 体验

选择「工作日早九点」，切换 UTC 与 UTC+08:00，核对月历和接下来五次触发。修改表达式后可直接复制。

## 复用

从 [`schedule.ts`](schedule.ts) 开始。`parseCron` 接收五个字段，`matchesDay` 处理日期与星期的关系，`upcoming` 生成后续时刻。接入调度器前先比对字段数和日期规则。此页只做预览。

另见[《对时》](../epoch-desk/README.md)，对照同一时间配置在多个时区的表示。
