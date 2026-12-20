# ADC Notebook 本地任务板

近期维护提交和测试证据见[桌面维护记录](docs/desktop-maintenance.md)。当前桌面维护范围见 [需求增补](docs/PRD.md) 和 [发布检查](docs/PLAN.md)。项目存储、列表、文字格式和无模糊插入的回归用例位于 tests/shell/editing.test.ts。本表记录原有编号任务的评审状态。

每一行链接到一个独立 issue。状态以主分支的 issue 文件为准，集成者同时维护此索引。READY 表示没有技术前置，UI 已于 2026-12-15 确认。M0 分派至 Antigravity A–D，005–020 已有代码，REVIEW 表示待逐项复核和集成，不能视为已交付。详见 [M0 复核记录](docs/M0-REVIEW.md)。

| 编号 | 阶段 | 流 | 任务 | 当前状态 | 前置合入 | PRD 用例 |
|---|---|---|---|---|---|---|
| [001](issues/001.md) | M0 | A | 桌面工程骨架与离线依赖 | DONE | 无 | 08 |
| [002](issues/002.md) | M0 | B | 文档模型与共享接口 | DONE | 无 | 01 09 12 27 |
| [003](issues/003.md) | M0 | C | Markdown 数学排版核心 | DONE | 无 | 02 26 27 28 |
| [004](issues/004.md) | M0 | D | 验收样例与断网测试基线 | DONE | 无 | 03 08 20 26 27 28 |
| [005](issues/005.md) | M1 | A | 项目首页与三栏桌面导航 | REVIEW | [001](issues/001.md) [002](issues/002.md) | 10 17 |
| [006](issues/006.md) | M1 | B | 资料库与自动保存 | REVIEW | [001](issues/001.md) [002](issues/002.md) | 07 10 28 |
| [007](issues/007.md) | M1 | C | 连续编辑器与嵌入式公式 | REVIEW | [001](issues/001.md) [002](issues/002.md) [003](issues/003.md) | 02 11 17 26 27 28 |
| [008](issues/008.md) | M1 | D | 章节树、编号与结构撤销 | REVIEW | [001](issues/001.md) [002](issues/002.md) | 11 12 13 19 25 28 |
| [009](issues/009.md) | M2 | A | 首条可用流程与命令路由 | REVIEW | [005](issues/005.md) [006](issues/006.md) [007](issues/007.md) [008](issues/008.md) | 10 11 12 17 25 27 28 |
| [010](issues/010.md) | M2 | B | 仿真文件与脚本版本 | REVIEW | [002](issues/002.md) [006](issues/006.md) | 03 04 05 08 16 |
| [011](issues/011.md) | M2 | C | Excel 粘贴与可编辑表格 | REVIEW | [004](issues/004.md) [007](issues/007.md) | 25 26 |
| [012](issues/012.md) | M2 | D | 三级 Tag 工具箱与拖放 | REVIEW | [005](issues/005.md) [007](issues/007.md) [008](issues/008.md) | 01 11 17 25 27 |
| [013](issues/013.md) | M3 | A | 仿真记录、指标与 PVT 状态 | REVIEW | [004](issues/004.md) [010](issues/010.md) [012](issues/012.md) | 03 16 20 |
| [014](issues/014.md) | M3 | B | 快照、回收站与备份恢复 | REVIEW | [006](issues/006.md) [008](issues/008.md) [010](issues/010.md) | 04 07 09 28 |
| [015](issues/015.md) | M3 | C | 波形图片、题注与交叉引用 | REVIEW | [007](issues/007.md) [008](issues/008.md) [010](issues/010.md) | 06 12 28 |
| [016](issues/016.md) | M3 | D | 模板设计器、组合与复用 | REVIEW | [007](issues/007.md) [008](issues/008.md) [012](issues/012.md) | 01 14 15 18 25 28 |
| [017](issues/017.md) | M4 | A | 文档样式与离线 PDF | REVIEW | [009](issues/009.md) [011](issues/011.md) [015](issues/015.md) | 06 13 19 28 |
| [018](issues/018.md) | M4 | B | 全文搜索、整块引用与筛选 | REVIEW | [008](issues/008.md) [010](issues/010.md) [014](issues/014.md) | 05 09 19 28 |
| [019](issues/019.md) | M4 | C | Windows 离线构建与发行检查 | REVIEW | [009](issues/009.md) [010](issues/010.md) [015](issues/015.md) | 07 08 16 26 |
| [020](issues/020.md) | M4 | D | V1 集成回归与交付 | REVIEW | [004](issues/004.md) [009](issues/009.md) [011](issues/011.md) [012](issues/012.md) [013](issues/013.md) [014](issues/014.md) [015](issues/015.md) [016](issues/016.md) [017](issues/017.md) [018](issues/018.md) [019](issues/019.md) | 01-20 25-28 |
| [021](issues/021.md) | V2 | A | 字段引用和双向链接 | BACKLOG | [020](issues/020.md) | 21 |
| [022](issues/022.md) | V2 | B | 内容块版本和个人知识库 | BACKLOG | [020](issues/020.md) | 22 |
| [023](issues/023.md) | V2 | C | 项目汇总与明细跳转 | BACKLOG | [020](issues/020.md) | 23 |
| [024](issues/024.md) | V3 | D | 本地 CSV 验证与报告 | BACKLOG | [020](issues/020.md) [023](issues/023.md) | 24 |

| [025](docs/desktop-editing.md) | Desktop | Codex | Project bin, English UI, properties, block moves, code, H4 and PDF destination | DONE | 6427e8d | 93 tests and packaged desktop checks |
| [026](docs/ic-workflow.md) | Desktop | Codex | Project sort, heading moves, IC Design and Tag groups | DONE | c802c29 | 96 tests and desktop checks |
| [027](docs/editor-regression.md) | Editor | Codex | Atomic replace and table edit history | DONE | ccbb248 | 138 tests and portable UI checks |
| [028](docs/desktop-editing.md#quick-tags-and-drag-gestures) | Editor | Codex | Slash picker, group drag, Ctrl-copy and tag conversion | DONE | eee4d44 | 143 tests and portable UI checks |
| [029](docs/desktop-editing.md#workspace-controls) | Desktop | Codex | Simplify navigation, document views, split menus and multi-tag filtering | DONE | a23f271 | Desktop regression and portable UI |
| [030](docs/desktop-editing.md) | Editor | Codex | Delete selected tags in a single transaction | DONE | adbb048 | 145 tests and portable UI |
| [031](docs/desktop-maintenance.md) | Print | Codex | Fixed 19.5 pt PDF line spacing | DONE | c7c0621 | PDF baseline measurement |
| [032](docs/desktop-editing.md#editing-table-cells) | Tables | Codex | Multiline editing, selection, spans, styling and export | DONE | 8b3f194 | 148 tests and packaged UI |
| [033](docs/desktop-editing.md#resizing-images-and-tables) | Tables | Codex | AutoFit widths and heights to rendered content | DONE | 8a3eda7 | Electron AutoFit regression |
| [034](docs/desktop-editing.md#editing-table-cells) | Tables | Codex | Cell selection, row and column insertion, alignment | DONE | c78b862 | 149 tests and Electron UI |
| [035](docs/desktop-editing.md#editing-table-cells) | Tables | Codex | Horizontal cell alignment only | DONE | b0f1d75 | Alignment regression |
| [036](docs/desktop-editing.md) | Tags | Codex | Remove stage, importance and movement locking | DONE | 19d3793 | Legacy movement and clipboard tests |
| [037](docs/desktop-editing.md#working-with-grid-data) | Tables | Codex | Grid operations, engineering notation, statistics, conditional formats and formulas | DONE | c1efc86 | Excel round trip and desktop regression |
| [038](docs/desktop-editing.md#closing-menus-and-dialogs) | Shell | Codex | Dismiss dialogs and menus with Escape or an outside click | DONE | 58ac943 | Modal and menu UI regression |
| [039](docs/desktop-editing.md#text-and-cell-formatting) | Editor | Codex | Aligned formatting controls, menus, palette and inline font sizes | DONE | c54410b | Renderer and export regression |
| [040](docs/desktop-editing.md#text-and-cell-formatting) | Editor | Codex | Compact toolbars, three size presets, selection feedback and cascading menus | DONE | 190a265 | Menu and formatting regression |

[开发规划](docs/PLAN.md) · [协作规则](AGENTS.md) · [需求基线](docs/PRD.md)
