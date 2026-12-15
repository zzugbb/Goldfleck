# 碎金 · Goldfleck

[![在线体验](https://img.shields.io/badge/Demo-Online-b58532.svg)](https://zzugbb.github.io/Goldfleck/)
[![检查与发布](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml/badge.svg?event=push&branch=main)](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml)
[![Apache-2.0 许可证](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

碎金是面向产品开发的设计参考集，收录可实际体验的页面、组件和交互细节，涵盖日常产品场景与数字孪生样板。三维作品覆盖机柜布线、机房制冷、供配电、园区设施和设备搬运等场景，部分作品提供整机、独立构件或带动画的 GLB。项目仍在开发中。

<p align="center">
  <a href="https://zzugbb.github.io/Goldfleck/"><img src="docs/assets/overview.jpg" width="700" alt="碎金目录首页，展示场景分类、界面作品和三维样板"></a>
  <br>
  <a href="https://zzugbb.github.io/Goldfleck/designs/image-weight/">轻片</a>（图片压缩对照） ·
  <a href="https://zzugbb.github.io/Goldfleck/designs/hybrid-room/">风液机房</a>（三维设备与管线）
</p>

[作品索引](designs/README.md) · [参与贡献](CONTRIBUTING.md) · [素材与授权](ASSETS.md)

## 查找作品和模型

在[作品索引](designs/README.md)按场景查看源码和说明，或在[在线目录](https://zzugbb.github.io/Goldfleck/)组合搜索。试试 `UPS 控制单元`、`3D 风机` 或 `ec-fan.glb`。目录网址可分享当前筛选，点「返回目录」会定位原卡片。

勾选[可下载 GLB](https://zzugbb.github.io/Goldfleck/?asset=glb)后，可按形态、动画和网格规模筛选同一份文件。点下载摘要直达作品页。体积排序按作品全部文件计算。复用前请查阅作品说明中的单位、朝向和素材许可。

## 本地运行

开发与 CI 使用 Node.js 24。用 nvm 管理版本时，可在项目根目录运行 `nvm use`。

```bash
git clone https://github.com/zzugbb/Goldfleck.git
cd Goldfleck
npm ci
npm run dev
```

`npm test` 运行目录检索、交互逻辑与部分模型的测试。`npm run build` 生成 `dist/`，`npm run preview` 可以预览构建结果。

站点采用 Vite 和 TypeScript 多页构建，三维作品使用 Three.js。作品位于 `designs/<id>/`，目录页代码位于 `src/gallery/`。[作品收录说明](designs/README.md#收录作品)

## 参与与许可

欢迎[报告问题或提出作品建议](https://github.com/zzugbb/Goldfleck/issues/new/choose)。提交前请阅读[贡献指南](CONTRIBUTING.md)和[行为准则](CODE_OF_CONDUCT.md)，安全问题请按[安全政策](SECURITY.md)私密报告。

项目原创代码与文档采用 [Apache-2.0](LICENSE)。第三方模型沿用各自的许可，详见[素材与授权](ASSETS.md)。
