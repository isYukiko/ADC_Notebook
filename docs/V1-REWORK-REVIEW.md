# ADC Notebook 返工联合验收

2026-12-15 · Windows · 受测提交 22c0a65 · integration/v1-review

**基础笔记流程通过，V1 整体验收未通过。** main 保持 35edf67。预览包适用于合成数据试用，保留完整目录运行。默认资料库可能与之前的预览版本共用，试用时建议通过 --library 指定独立目录。

## 验收过程

初次合入 c3867d2、12a6888、b58070c、4554bae 后，原 14 项检查转绿，但实际控件存在问题，见 [第一轮](V1-ROUND1.md)。第二轮收到 02e737a、7fe71a0 两份完成通知，修复正文编辑、结论保存、重命名与排序持久化、重开后新增文档修订冲突。第三轮收到 22c0a65 完成通知，修复持续聚焦未写盘与公式顺序。通知均与分支提交核对。以下为独立复测结果。

|测试范围|结果|
|---|---|
|TypeScript 类型检查及构建|通过|
|Node 全量测试 / Python 合成样例|86/86、9/9|
|原复现用例|[14/14](round3-probes.json)，含快速新建、立即关闭、异常退出写锁、PVT、模板及路径处理|
|新增文档保存回归|[2/2](check-document-persistence.cjs)，验证重命名排序及重开新增|
|Windows 便携程序|独立合成库运行 --smoke-real-ui，退出 0，[窗口截图](round3-window.png)|
|焦点与写盘|[控件结果](round3-controls.json) 中 persistedBy3s 与 retainedFocus 均为 true。检查时从磁盘读取了本次输入。|
|公式与导出|标题末尾先插入 A_0 再插入 f_u，保存重开后顺序正确。已渲染并查看 [单页 PDF](presim.pdf)，可见中文、下标、结论、表格。|
|表格|合成剪贴板的双列 TSV 正确导入，另测单元格改成 63.8 后重开仍保留。未用真实 Excel 客户端。|

## 仍阻断完整交付

- 007/012（PRD 27）行内拖放。正文首字后投放 tag-math，正文未新增公式。renderer.ts 的章节 drop 处理固定传入章节 ID 与标题长度，desktop-session.ts 固定向标题插入 A_0。应根据实际标题、正文、结论、段间落点及选区定位，验证取消、回改与撤销。
- 工具箱当前有 7 个可拖动按钮。图片、代码、仿真、PVT、脚本、文件/路径、INT1 和待复测 8 个入口禁用。脚本版本管理、文件关联及仿真记录仍不能从该界面完成。
- 未验收完整模板设计、检索与筛选、备份恢复、文档及组合模板删除撤销的窗口流程。未执行干净系统物理断网、网络抓包、Windows 125% 缩放、中文输入法实际组词、真实 Excel 和长表宽图跨页。不能将模块单测视为 24 条 PRD 用户场景通过。

## 复测入口

在有已安装依赖的工作树执行 npm run test:all、python -B tests/fixtures/test_fixtures.py、node docs/acceptance-probes.cjs、node docs/check-document-persistence.cjs。先构建便携包，再在隔离测试工作树执行 node docs/check-focused-input.cjs 生成额外测试入口。使用 Electron 启动 dist/src/shell/verify-ui.js --smoke-verify --library <全新合成库> --screenshot <结果.json>，检查结果字段，不能只看进程退出码。控件检查使用 DOM 输入和拖放事件，未模拟物理鼠标或操作系统剪贴板。此测试入口不应包含在分发包中。
