# 交班条

[打开作品](https://zzugbb.github.io/Goldfleck/designs/shift-slip/) · 值班交接

## 体验

从事件簿勾选需要交接的事项，补充本班备注。打开交班纸核对内容，再复制 Markdown。取消全部选择并清空备注可检查空状态。

## 复用

从 [`slip.ts`](slip.ts) 开始。`ShiftEvent` 和 `shift` 定义示例事件与班次。替换数据后检查纸面记录、选中数量和复制文本是否来自同一组选项。

另见[《时格》](../cron-calendar/README.md)，对照班次交接和日历触发记录的紧凑编排。
