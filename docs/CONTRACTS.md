# 模块接口与兼容性

## 现行接口补充 · 2026-12-19

- 全局公式换行偏好由渲染器读取本机存储 adc:wrap-equations，缺省开启。TagMetadata.wrapEquation 兼容旧文件，界面显示与编辑预览以全局值为准。Word 和 PDF 导出通过 getExportSnapshot(wrap) 应用偏好，不改写磁盘标签、TeX 或 Markdown 源文。
- adc:setZoom 接受百分比，返回 Promise<number>，值为工作区采用的整数百分比（20–300，非有限值回退到 100）。调用端直接更新比例与滚动位置，不能依赖返回结果取得文档状态。
- `insertMathBlock` 与 `editMathBlock` IPC 均接受可选末尾参数 `wrapEquation?: boolean`（`insertMathBlock` 默认 `true`）。
- `DesktopDocumentTab` 暴露 `createdAt` 以支持首页文档排序（`doc-sort` 持久化于本地存储）。
- `exportWord` IPC（[word.ts](../src/print/word.ts) + [tex-omml.ts](../src/print/tex-omml.ts)）与 `importWord` IPC（[word-import.ts](../src/shell/word-import.ts) + [word-package.ts](../src/shell/word-package.ts) + [word-images.ts](../src/shell/word-images.ts)）全离线处理 `.docx`：导出固定 A4 页面、可编辑 OMML 公式与 `Times New Roman` + `宋体` 字体；导入限制 64 MB，自动转换嵌入式 Visio/OLE EMF/WMF/EMZ/WMZ 预览图为 PNG。
- **浏览模式（Browse Mode）**为渲染进程本地视图状态（`#adcn[data-browse]`），不修改磁盘文档 schema；文档打开时默认开启，双击正文区域的标题或内容 Tag，或点击工具栏浏览按钮退出后可编辑，返回首页或关闭标签页后重置为默认开启。开启时禁止所有文档编辑、拖拽、删除、替换、属性修改及单元格编辑，仅允许只读浏览、复制、查找、缩放与导出。

## 现行接口补充 · 2026-12-17

- DesktopSessionController.projectAt 负责创建和重新关联项目。创建接受父目录和名称，重新关联接受独立项目根目录。ProjectFolders 维护默认资料库下的 project-folders.json。项目实际路径按 ProjectId 路由。自动保存、退出刷新、文件预览、回收站和导出必须使用同一个项目存储。
- 老项目沿用原 JSON 和文件目录。TagMetadata 的 locked、showLabels 和 numberEquation 均为可选字段。未设置时默认关闭。文字格式由 InlineTextMark 保存，上下标互斥，颜色仅接受六位十六进制值。
- 有序列表只在展示时分行生成，原始标记与换行保留在正文文本。选择与查找使用 UTF-16 偏移。公式引用按目标块 ID 存储，显示编号按阅读顺序计算。复制成组内容时改写内部引用。
- TransactionRecord 的 pairedDocumentId 和 tagTransfer 用于同项目跨文档剪切及撤销。撤销或重做要求两端配对事务同时位于各自对应栈顶部。[历史处理逻辑](../src/app/notebook-app.ts) 在配对条件不满足时返回 `PAIRED_UNDO` 或 `PAIRED_REDO`，避免只更新一端。未完成的剪切不改写源数据。

### 首页文档和项目目录

- `Document.starred` 为可选布尔值，独立于 Tag 的 important 标记。`Project.deletedDocuments` 保存本项目待恢复文档，缺省为空。`documentAction` 支持 duplicate、star、unstar、delete、restore。复制使用 Tag 剪贴板的 ID 重映射逻辑，保留项目内的文件 ID。文档列表提交成功后才替换当前模型。
- `copyDocument` 接收源项目、目标项目和文档 ID。仅接受当前项目拖往另一个可用项目。[复制逻辑](../src/shell/document-copy.ts) 复用 Tag 复制的章节、块、表格单元格与公式引用重映射，另为文件及版本生成新 ID。只复制文档用到的受管文件及其历史，核对 SHA-256 后提交目标项目。失败时清理本次创建的文件。外部路径保持引用。
- `ProjectFolders.relocate` 处理独立项目和旧版共享项目。仅在用户确认后写入新目录，校验项目与受管文件，再更新索引、写锁和自动保存目标。恢复模式可保存内存中的项目和仍可读取的文件。`forgetLocation` 仅移除未挂载路径的索引。详见[路径故障处理](project-storage.md)。

### 标题、保存与历史

- [Section](../src/contracts/model.ts) 的 `title` 是 `InlineNode[]`，编号由大纲层级和顺序计算。标题格式只写入文字节点。构建大纲与导出时读取相同的标题内容。移动分支使用 [moveSectionWithTx](../src/outline/outline-tree.ts)，保留子树和块身份。
- [预加载桥](../src/shell/preload.ts) 通过 `window.adcNotebook` 暴露 `edit`、`saveNow`、`undo` 和 `redo`。删除提示使用 `undo({documentId, revision})` 检查目标。原生文本输入历史和文档事务分开处理，回归时应分别验证焦点变化与结构编辑。
- [渲染器](../src/shell/renderer/renderer.ts) 通过 `pendingDraftFlushes` 跟踪尚未完成的保存。媒体尺寸和对齐共用同一块的提交队列。拖动期间只预览，松手后提交，取消时还原。

### 图片和表格布局

[模型](../src/contracts/model.ts) 将布局放在块上。[桌面控制器](../src/shell/desktop-session.ts) 在 `EditCommand` 中接收 `section` 与 `block`，校验块归属、类型和取值，再通过 `replaceBlock` 记录事务。

| 操作 | 持久化字段 | 约束与旧文档行为 |
|---|---|---|
| `alignMedia` | `alignment` | `left`、`center`、`right`。仅图片可选，默认居中。表格固定居中，忽略旧版表格对齐字段 |
| `resize`，`size.kind = image` | `widthPx`、`heightPx`、`lockAspect` | 宽高为 1 至 32768 的整数像素。未定尺寸时按原图与可用宽度显示，默认锁定比例 |
| `resize`，`size.kind = table` | `columnWidthsPx`、`rowHeightsPx` | 列宽 32 至 32768，行高 24 至 32768，均为整数像素。列数等于表头列数，行数等于数据行数加一，索引 0 是表头 |
| `resize`，`size = null` | 清除该块的尺寸字段 | 保留对齐、内容、标签和文件引用 |

`MediaSize` 是编辑命令和视图使用的联合类型。磁盘上的字段均可选，旧项目无需批量重写。图片调整只改变显示尺寸。表格整体缩放按各列各行的比例分配整数像素，最小值按列和行分别计算。

### 导出兼容性

- [PDF](../src/print/pdf-export.ts) 用 figure 控制图片对齐。[表格 HTML](../src/tables/excel-table.ts) 用列宽百分比和行高表示布局。页面宽度限制和单元格换行可能改变最终尺寸。
- [Markdown](../src/print/markdown.ts) 为未设置布局的媒体保留普通图片和表格语法。手动调整尺寸或明确选择对齐后，使用 HTML。图片对齐写入外层 `p` 的 `align`，HTML 表格固定写入 `margin-inline:auto`。禁用 HTML 或清理样式的阅读器可能忽略这些设置。

## 历史接口设计

此稿定义跨模块行为，具体类型由 [002](../issues/002.md) 落地，供第一批任务同时使用。版本不兼容时由协调者组织迁移。

| 边界 | 提供者 | 约定 | 消费者 |
|---|---|---|---|
| 文档模型 | 002 | Project → Document → Section → Block。每个对象有不可变 ID、修订及有序子项。显示编号由顺序计算 | 全部 |
| 行内字段 | 002、007 | 标题、正文、结论、说明均维护有序的 text 与 math 节点；独立公式是单独的块 | 003、008、012、016、017、018 |
| 数学排版 | 003 | tokenize(source, context)、render(tex, display)、serialize(nodes)。错误携带区间与源文本。不得信任外部 HTML | 007、017 |
| 文档操作 | 007、008 | 事务记录目标 ID、基线修订、插入位置、选区、变更和逆操作。相同事务一次撤销 | 009、011、012、016 |
| 保存与恢复 | 006 | load、commit(expectedRevision)、snapshot、restoreToNewLibrary。返回持久化版本或冲突、只读、空间不足等错误 | 009、014、018 |
| 文件关联 | 010 | reference、copy、externalText 分离。脚本以文件 ID 和版本 ID 定位，快照不依赖当前工作副本 | 013、014、015、018 |
| 验证记录 | 013 | 保留原始值、单位、上下限、计划点 ID、工况与判定原因。无效值不转换成 0 | 018、023、024 |

## 行内公式的共享样例

输入为 `INT1 增益 $A_0$ 与带宽 $f_u$`，宿主可换为章节标题、正文或结论。

```json
{"hostId":"sec-01","field":"title","nodes":[{"kind":"text","text":"INT1 增益 "},{"kind":"math","tex":"A_0","display":false},{"kind":"text","text":" 与带宽 "},{"kind":"math","tex":"f_u","display":false}]}
```

- 插入点用宿主 ID、字段、节点位置、文本偏移保存。偏移单位约定为 UTF-16，光标不能截断代理对或输入法组合文本。拖入段间用块落点，行内用书签。打开弹窗前保存书签，宿主失效时取消并提示。
- 行内源码用一对单美元符，块级用双美元符。分隔符不算入 tex。序列化保持源文；不存渲染后的 HTML 作为真值。公式不单独进入章节计数。渲染、索引、导出和大纲复用相同节点。
- 先匹配双美元，未配对或转义的美元符保持文本。无效表达式不覆盖上次有效值。公式编辑器取消后恢复原选区。标题禁止块级公式。
- 同一份合成数据须通过输入、移动、撤销、保存重开、模板复制、检索和 PDF 输出。关联任务 002、003、007、008、012、016、017、018、020。

## Table cell layout

`TableBlock.cellStyles` and `TableBlock.spans` are optional sparse maps keyed by `row:col`. Row -1 is the header. Data rows and columns start at zero. Existing documents omit both fields. A span records its height and width at its top-left address. Cell styles support `align` (left, center, right). Text stays vertically centered. Legacy `vertical` values are ignored. The `cells` action accepts `{op:'insert',side:'above'|'below'|'left'|'right'}` with one visible anchor. Insertions reindex styles, dimensions and spans together. Covered cell IDs stay in the rectangular grid. Their text is empty and hidden addresses reject edits.

Merge stores only original text lengths next to the combined content. Edits invalidate the lengths. Splitting without lengths keeps the edited text in the top-left cell. Formatting keys use the logical grid, independent of DOM cell indices. `changeCells` validates the entire selection before committing a single block patch. Imported HTML uses a fixed style allowlist and bounded spans.

### Engineering grids

Table tags opt into editor-only axes through `showCoordinates`. A1 maps to `-1:0`. `CellStyle.engineering` is optional and defaults to false. An optional `rule` stores an operator, operands a and b, and a hex fill. Source strings stay in the document. Numeric results, display strings and conditional fills are cached per immutable block and never replace source cells.

Grid operations use the existing `cells` action. Paste, erase, deleteRows, deleteCols, transpose and rule create one undoable replacement each. New pasted grids are limited to 250,000 cells on expansion. Calculation is offline, restricted to the local grid and bounded by expression length, reference depth and a work budget. Import validates optional HTML attributes. Tagged tables keep the same storage schema.

## 文档投影与归档格式

- 原生项目沿用 1.0.0 的 ReferenceBlock。mode=live 使用同项目内 targetDocumentId 与 targetBlockId 解析。仅兼容旧数据，已移除创建与跳转入口。引用不拥有源文件，删除引用不会级联删除。
- adc:commitDraft 接收文档 ID、基准修订号、章节 ID、块 ID、字段和值。匹配时返回单块、文档和项目修订信息以及状态栏。基准过期时回传完整视图，目标文档已切换时拒绝写入。结构化变更仍使用整份视图。
- 归档格式 ADC Notebook v1 独立于原生格式。manifest.json 列出除清单自身以外的所有常规文件，以相对路径、字节数、SHA-256 识别。恢复仅复制经校验的项目 JSON 与受管附件，拒绝未知版本、额外文件、损坏和链接路径。
