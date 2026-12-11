# 碎金 · Goldfleck

[![在线体验](https://img.shields.io/badge/Demo-Online-b58532.svg)](https://zzugbb.github.io/Goldfleck/)
[![检查与发布](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml/badge.svg?event=push&branch=main)](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml)
[![Apache-2.0 许可证](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

碎金是一个面向产品开发的设计参考集，收录可实际体验的页面、界面组件和交互细节，涵盖日常产品场景与数字孪生样板。部分作品提供可下载复用的三维模型。

[本地运行](#本地运行) · [参与贡献](CONTRIBUTING.md) · [素材与授权](ASSETS.md)

项目仍在开发中，作品和目录会持续更新。每件作品都有独立的体验页，可以观察布局、试用交互，也可以从一个具体的使用场景出发，找出值得带回自己项目的细节。

## 作品选览

| 界面与交互 | 三维样板 |
| --- | --- |
| [![轻片：拖动分界线比较图片压缩效果](designs/image-weight/cover-small.webp)](https://zzugbb.github.io/Goldfleck/designs/image-weight/) | [![风液机房：在三维场景中查看设备与连接](designs/hybrid-room/cover-small.webp)](https://zzugbb.github.io/Goldfleck/designs/hybrid-room/) |
| [轻片](https://zzugbb.github.io/Goldfleck/designs/image-weight/)展示图片压缩的对比与取舍。[页边有据](https://zzugbb.github.io/Goldfleck/designs/margin-notes/)展示如何从结论跳到引文。 | [风液机房](https://zzugbb.github.io/Goldfleck/designs/hybrid-room/)把设备与连接放回同一个空间。[供回](https://zzugbb.github.io/Goldfleck/designs/cdu-loop/)用二维示意和三维视图对照液路。 |

## 本地运行

开发与 CI 使用 Node.js 24。用 nvm 管理版本时，可在项目根目录运行 `nvm use`。

```bash
git clone https://github.com/zzugbb/Goldfleck.git
cd Goldfleck
npm ci
npm run dev
```

`npm test` 运行目录检索、交互逻辑与部分模型的测试。`npm run build` 生成 `dist/`，`npm run preview` 可以预览构建结果。

站点采用 Vite 和 TypeScript 多页构建，三维作品使用 Three.js。作品位于 `designs/<id>/`，目录页代码位于 `src/gallery/`。[作品收录说明](designs/README.md)

## 参与与许可

欢迎[报告问题或提出作品建议](https://github.com/zzugbb/Goldfleck/issues/new/choose)。提交前请阅读[贡献指南](CONTRIBUTING.md)和[行为准则](CODE_OF_CONDUCT.md)，安全问题请按[安全政策](SECURITY.md)私密报告。

项目原创代码与文档采用 [Apache-2.0](LICENSE)。第三方模型沿用各自的许可，详见[素材与授权](ASSETS.md)。
