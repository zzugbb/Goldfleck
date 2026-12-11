# 贡献指南

欢迎修复问题、补充资料、改进现有交互，或提交新的设计作品。

## 开始之前

- 遇到操作问题或发现展示与资料不符时，请先查找已有 Issue。新报告可以附上作品链接、操作步骤和相关资料。
- 新作品请先说明用户在什么场景下要完成什么任务，以及这个例子里哪处设计值得参考。涉及多个页面或较多模型资源的改动，可以先用作品提案沟通。
- 从 `main` 创建分支。每次提交聚焦一个可独立验证的改动，使用中文 Conventional Commits，例如 `feat: 新增时间轴区间选择样板`。

## 验证与提交

使用 Node.js 24，运行 `npm ci` 安装依赖。提交前执行：

```bash
npm test
npm run build
```

界面改动请走一遍关键操作，并检查窄屏布局。作品页改动请直接打开该页，核对返回目录、相关作品以及下载入口（适用时）。涉及模型时，一并核对 GLB 的尺寸、方向和下载文件。

目录、模型下载或部署路径发生变化时，可在[验收记录](docs/acceptance.md)补充本次复核的版本、环境与结果。

新作品的目录结构、资料字段、封面和模型处理见[作品收录说明](designs/README.md)。新增或替换外部素材时，在作品说明中写明作者、来源、许可及改动。[素材与授权](ASSETS.md)

在拉取请求中说明改动目的、验证结果和素材变动。界面前后变化可附截图。讨论请遵循[行为准则](CODE_OF_CONDUCT.md)。

## 构建与发布

[GitHub Actions](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml) 在拉取请求及 `main` 更新时运行测试与生产构建。通过检查的 `main` 会部署到 [GitHub Pages](https://zzugbb.github.io/Goldfleck/)。

本地复查与线上相同的子路径构建时，运行 `npm run build -- --base=/Goldfleck/`，再运行 `npm run preview -- --base=/Goldfleck/`，打开输出地址后的 `/Goldfleck/`。
