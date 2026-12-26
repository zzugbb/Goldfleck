<h1 align="center">
  <img src="public/goldfleck.svg" width="30" alt=""> 碎金 · <em>Goldfleck</em>
</h1>

<p align="center"><strong>面向产品开发的交互设计与三维模型参考集</strong></p>

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/"><img src="https://img.shields.io/badge/Demo-Online-b58532.svg" alt="在线体验"></a>
  <a href="https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml?query=branch%3Amain"><img src="https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml/badge.svg?event=push&amp;branch=main" alt="检查与发布"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-blue.svg" alt="Apache-2.0 许可证"></a>
</p>

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/">在线体验</a> ·
  <a href="#项目演示">视频演示</a> ·
  <a href="designs/README.md">作品索引</a> ·
  <a href="https://zzugbb.github.io/Goldfleck/?asset=glb">模型下载</a>
</p>

从[图片压缩](https://zzugbb.github.io/Goldfleck/designs/image-weight/)、纸带编曲到园区与机房的数字孪生，每件作品都能在线体验、查看源码。部分作品还提供模型下载，详见 [GLB 复用指南](docs/model-reuse.md)。

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/designs/punch-tune/"><img src="docs/assets/punch-tune.jpg" width="32%" alt="孔乐，给纸带打孔并试听旋律"></a>
  <a href="https://zzugbb.github.io/Goldfleck/designs/campus-section/"><img src="docs/assets/campus-section.jpg" width="32%" alt="层见，逐层展开园区办公楼"></a>
  <a href="https://zzugbb.github.io/Goldfleck/designs/precision-ac/"><img src="docs/assets/precision-ac.jpg" width="32%" alt="机房精密空调，查看滤芯、盘管与离心风机"></a>
</p>

## 项目演示

从[《落点》](https://zzugbb.github.io/Goldfleck/designs/motion-press/)复制 CSS 缓动曲线，或下载[风液机房](https://zzugbb.github.io/Goldfleck/designs/hybrid-room/)里的[离心风机](https://zzugbb.github.io/Goldfleck/designs/precision-ac/#glb-ec-fan)，在 Three.js 中播放叶轮动画。

https://github.com/user-attachments/assets/e6332375-8b38-4497-a80d-c09ce0dec08c

<p align="center">
  72 秒 · 720p · <a href="https://github.com/zzugbb/Goldfleck/raw/refs/heads/main/docs/assets/goldfleck-promo-v24.1-1080p.mp4">下载 1080p 原片（72.5 MB）</a>
</p>

<details>
<summary>查看作品目录截图</summary>

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/"><img src="docs/assets/overview.jpg" width="700" alt="碎金目录首页，展示场景分类、界面作品和三维样板"></a>
</p>

</details>

## 本地运行

开发与 CI 使用 Node.js 24。使用 nvm 时，进入项目目录后先运行 `nvm use`。

```bash
git clone https://github.com/zzugbb/Goldfleck.git
cd Goldfleck
npm ci
npm run dev
```

打开终端输出的本地地址。`npm test` 运行测试，`npm run build` 构建站点，`npm run preview` 预览构建结果。

站点使用 Vite、TypeScript 和 Three.js。目录页源码在 [src/gallery/](src/gallery/)，各作品的源码与说明见[作品索引](designs/README.md)。

## 参与与许可

[反馈问题或推荐作品](https://github.com/zzugbb/Goldfleck/issues/new/choose) · [贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [私密报告安全问题](SECURITY.md)

项目原创代码、文档、三维模型、动画及程序化材质与贴图采用 [Apache-2.0](LICENSE)。第三方资源沿用各自的许可，具体范围与署名要求见[素材与授权](ASSETS.md)。
