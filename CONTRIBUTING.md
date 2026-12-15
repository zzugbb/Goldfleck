# 贡献指南

欢迎修复问题、补充资料、改进现有交互，或提交新的设计作品。

## 开始之前

- 遇到操作问题或发现展示与资料不符时，请先查找已有 Issue。新报告可以附上作品链接、操作步骤和相关资料。
- 新作品请先说明用户在什么场景下要完成什么任务，以及这个例子里哪处设计值得参考。涉及多个页面或较多模型资源的改动，可以先用作品提案沟通。
- 项目在 `main` 上维护。每次提交聚焦一个可独立验证的改动，使用中文 Conventional Commits，例如 `feat: 新增时间轴区间选择样板`。

## 验证与提交

使用 Node.js 24，运行 `npm ci` 安装依赖。提交前执行：

```bash
npm test
npm run build
```

界面改动请走一遍关键操作，并检查窄屏布局。作品页改动请直接打开该页，核对返回目录、相关作品以及下载入口（适用时）。涉及模型时，一并核对 GLB 的尺寸、方向和下载文件。

验证环境、操作和实际结果随提交或拉取请求记录。[早期验收记录](https://github.com/zzugbb/Goldfleck/blob/60ecc043e52c542b5346bd645d93846490305b9a/docs/acceptance.md)保留在 Git 历史中。

新增作品时，运行 `npm run index`，随作品目录提交一份 README，说明使用场景、主要交互和可复用内容。引用资料时附上来源，新增或替换外部素材时写明作者、来源、许可或授权、署名及改动。[作品收录说明](designs/README.md#收录作品) · [素材与授权](ASSETS.md) · [《液架》署名示例](designs/liquid-rack/README.md#署名与许可)

界面前后变化可附截图。讨论请遵循[行为准则](CODE_OF_CONDUCT.md)。

## 构建与发布

[GitHub Actions](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml) 在拉取请求及 `main` 更新时运行测试、模型检查、生产构建和浏览器巡检。检查摘要列出模型体积变化和需复核的封面。通过检查的 `main` 会部署到 [GitHub Pages](https://zzugbb.github.io/Goldfleck/)，随后抽查线上文件与本次构建是否一致。

默认构建完成后，可用 `python3 scripts/check-site.py` 核对站内引用、锚点、GLB 下载和文档链接。全站巡检使用已安装的 Chrome。要加测移动端 WebKit，先运行 `npx playwright-core install webkit`，再给下方浏览器命令追加 `--webkit`。按线上子路径复查时运行以下命令。

```bash
node scripts/check-models.mjs
npm run build -- --base=/Goldfleck/
python3 scripts/check-site.py /Goldfleck/
npm run test:browser -- /Goldfleck/
npm run preview -- --base=/Goldfleck/
```
