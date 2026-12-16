<h1 align="center">碎金 · Goldfleck</h1>

<p align="center"><strong>面向产品开发的交互设计与三维模型参考集</strong></p>

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/"><img src="https://img.shields.io/badge/Demo-Online-b58532.svg" alt="在线体验"></a>
  <a href="https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml?query=branch%3Amain"><img src="https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml/badge.svg?event=push&amp;branch=main" alt="检查与发布"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-blue.svg" alt="Apache-2.0 许可证"></a>
</p>

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/">在线体验</a> ·
  <a href="designs/README.md">作品索引</a> ·
  <a href="https://zzugbb.github.io/Goldfleck/?asset=glb">模型下载</a> ·
  <a href="docs/model-reuse.md">复用指南</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

在浏览器中体验日常产品的页面与组件。进入数字孪生场景，还可以查看园区设施、追踪机柜布线和供电路径，或观察设备检修过程。可下载的三维模型包括整机、独立构件和组合场景，部分 GLB 内含动画。

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/"><img src="docs/assets/overview.jpg" width="700" alt="碎金目录首页，展示场景分类、界面作品和三维样板"></a>
  <br>
  <a href="https://zzugbb.github.io/Goldfleck/designs/image-weight/">轻片</a>（图片压缩） ·
  <a href="https://zzugbb.github.io/Goldfleck/designs/hybrid-room/">风液机房</a>（设备与管线） ·
  <a href="https://zzugbb.github.io/Goldfleck/designs/precision-ac/">机房精密空调</a>（构件与动画）
</p>

## 本地运行

开发与 CI 使用 Node.js 24。使用 nvm 时，进入项目目录后先运行 `nvm use`。

```bash
git clone https://github.com/zzugbb/Goldfleck.git
cd Goldfleck
npm ci
npm run dev
```

打开终端输出的本地地址。`npm test` 运行测试，`npm run build` 生成 `dist/`，`npm run preview` 预览构建结果。

站点使用 Vite、TypeScript 和 Three.js。目录页源码在 [src/gallery/](src/gallery/)，每件作品的源码与说明在 [designs/](designs/README.md) 下的独立目录中。

## 参与与许可

欢迎[报告问题或提出作品建议](https://github.com/zzugbb/Goldfleck/issues/new/choose)。交流请遵循[行为准则](CODE_OF_CONDUCT.md)，安全问题请按[安全政策](SECURITY.md)私密报告。

项目原创代码、文档、三维模型、动画及程序化材质与贴图采用 [Apache-2.0](LICENSE)。第三方资源沿用各自的许可，具体范围与署名要求见[素材与授权](ASSETS.md)。
