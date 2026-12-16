# 贡献指南

欢迎[报告问题、提出改进建议或推荐作品](https://github.com/zzugbb/Goldfleck/issues/new/choose)。交流请遵循[行为准则](CODE_OF_CONDUCT.md)。

## 准备改动

- 先查找已有 Issue。报告问题时请附上作品链接、复现步骤和实际结果。
- 推荐作品时，请说明使用场景和值得参考的交互。新增作品按[收录说明](designs/README.md#收录作品)登记。引入外部素材前请核对[素材与授权](ASSETS.md)。
- 项目在 `main` 上维护。每次提交聚焦一个可独立验证的改动，使用中文 Conventional Commits，例如 `feat: 新增时间轴区间选择样板`。

## 验证与提交

使用 Node.js 24，在仓库根目录运行 `npm ci` 安装依赖。提交前运行以下检查。

```bash
npm test
npm run build
```

- 改动界面时，在桌面和窄屏下走一遍关键操作，核对相关作品、返回目录和下载入口。
- 改动模型时，下载实际文件，按[复用指南](docs/model-reuse.md)核对尺寸、方向、构件和动画。
- 在提交或拉取请求中记录验证环境、操作和结果。界面变化可附截图。

## 构建与发布

[GitHub Actions](https://github.com/zzugbb/Goldfleck/actions/workflows/pages.yml) 在拉取请求和 `main` 更新时运行测试、检查模型、构建站点并执行浏览器巡检。检查通过后，`main` 自动发布到 [GitHub Pages](https://zzugbb.github.io/Goldfleck/)，随后抽查线上文件与构建结果是否一致。

本地复查线上子路径时，使用 Python 3 和已安装的 Chrome。要加测移动端 WebKit，先运行 `npx playwright-core install webkit`，然后给下方的 `test:browser` 命令追加 `--webkit`。

```bash
node scripts/check-models.mjs
npm run build -- --base=/Goldfleck/
python3 scripts/check-site.py /Goldfleck/
npm run test:browser -- /Goldfleck/
npm run preview -- --base=/Goldfleck/
```
