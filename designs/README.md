# 设计作品

这里存放碎金收录的成品。完整页面和单个组件都各占一个目录，对应一个可直接访问的作品页。页面可以铺满整个视口，组件可以只占画面的一角，展示方式由作品自己决定。

```
designs/
  types.ts        作品资料的公共类型
  <id>/
    index.html    作品页，对应 /designs/<id>/
    design.ts     随作品放在一起的收录资料
    cover.jpg     可选，首页直接使用的作品实景截图（16:9）
    # 样式、脚本、资源都放在这个目录里
```

`<id>` 用简短的英文或拼音目录名。每个带 `index.html` 的子目录都会自动构建成独立页面。准备在总览中展示时，在作品目录里添加 `design.ts` 即可。下面是一件音乐播放器的收录资料。

```ts
import type { DesignMeta } from '../types'

export default {
  title: '唱片播放器',
  scene: '音乐播放',
  kind: 'component',
  styles: ['复古'],
} satisfies DesignMeta
```

`scene` 用于当前总览分组。`kind` 可选 `page` 或 `component`，`styles` 可以省略。这两个字段为后续按类型和风格浏览提供资料。

字体、配色、布局和交互样式都保留在作品目录内。登记前，单独打开作品页，从访客的角度看一遍最值得留下的画面。如果特色在交互上，就亲手走完那段交互。
