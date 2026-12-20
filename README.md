# ADC Notebook

Windows 离线桌面笔记工具，供模拟 IC 工程师整理设计推导、仿真、PVT、测试图片和脚本版本。便携版解压后运行 ADC-Notebook.exe，无需安装 Office 或 Python。

[编辑器维护与回归测试](docs/editor-regression.md) · [缩放与双页](docs/desktop-editing.md#page-zoom-and-two-page-view)

按住 Ctrl 滚动滚轮可调整文稿大小。点击底部百分比回到 100%。公式自动换行在 Settings → Equation Auto Wrap 中统一设置，快捷键列表在 Settings → Help → Keyboard Shortcuts。

## 项目存储与升级

1. 选择 **New Project → Browse…**，选一个独立于程序的父目录。预览显示即将新建的项目文件夹。已有目录不会被覆盖。
2. 在首页点击项目路径或右键 **Show in Explorer** 查看实际位置。**Open Project** 可以重新关联整个独立项目文件夹。
3. 升级前保存并退出程序。备份完整的项目文件夹，只替换程序目录。旧版资料库继续按原位置读取。旧项目共用一个资料库，备份时保留整个资料库。使用过 `--library` 的用户应沿用原路径。

[项目存储与恢复](docs/project-storage.md) · [编辑与快捷键](docs/desktop-editing.md) · [IC Design 工作流](docs/ic-workflow.md)

## 开发与维护

从[桌面维护记录](docs/desktop-maintenance.md)开始，按功能定位代码、复现测试和核对发布产物。当前桌面版覆盖双语界面（English / 简体中文）、文档浏览模式、标题与正文富文本、分支拖动、统一搜索、Word（`.docx`）导入与导出（含 Visio 图像与可编辑 OMML 公式）、Markdown 导入与导出、PDF 导出、公式预设插入/自动换行/参考手册，以及图片和表格的尺寸与对齐。

- 开发环境和离线约束见 [桌面工程说明](src/shell/README.md)。按锁文件准备依赖后，执行 `npm run build`、`npm run test:all` 和 `npm start`。
- [当前需求及历史基线](docs/PRD.md) · [开发规划](docs/PLAN.md) · [接口和兼容性](docs/CONTRACTS.md) · [任务记录](ISSUES.md)
- [原型](prototype/ADC-Notebook-UI.html) 仅供回顾交互设计。历史验收记录针对各自标明的提交。
