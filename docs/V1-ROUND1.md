# V1 第一轮返工联合验收

受测提交 7712a51。四个分支合并后，类型检查及构建成功，Node 80/80、Python 9/9、[原复现用例](v1-round1-probes.json) 14/14。便携版在 Windows 隔离库下 --smoke-verify 退出 0，[窗口截图](v1-round1.png) 显示两级章节及结论。此测试通过预加载接口驱动，未覆盖用户控件。未在干净断网系统实测。

**暂不发布**。在构建目录用 [控件测试](desktop-controls-review.cjs) 生成独立测试入口，保持产品渲染器与 IPC 不变。使用 Electron 运行 dist/src/shell/verify-ui.js --smoke-verify --library <全新测试库> --screenshot <结果.json>。[实测数据](desktop-controls-results.json) 仅适用于此版本，界面重构后需增加新版交互测试。

- 创建项目和 presim，添加 H1、H2。+正文仅插入固定示例，无法改写。
- 同一章连续点击两次公式，第二次报 UTF-16 越界。标题序列化长度和原子节点偏移语义不一致。
- 点击 +结论，输入新文字，失焦，直接全局保存、重开，恢复为“待确认结论”。单独点更新结论不是全局保存的替代。
- 工具箱没有可拖动按钮，H3、表格、脚本、仿真等按钮缺处理。缺真实 Excel 粘贴、右键和 Delete 操作及 PDF 导出入口。项目仅在顶部下拉列表。
- 新一轮以实际界面操作为准，保留原验收用例。只有完成复核才可合并 main。
