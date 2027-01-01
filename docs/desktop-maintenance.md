# 桌面版开发维护记录

## Renderer 模块定位

当前维护入口见[渲染器模块与构建](../src/shell/README.md#渲染器模块与构建)。下文历史提交中的 renderer.ts 路径指向当时的单文件实现。查找当前实现时，可在 src/shell/renderer/desktop 中按函数名搜索。

重构前的 Git 标签为 `pre-renderer-refactor`。在独立目录恢复该版本的源码可以使用 `git worktree add --detach ../adc-before-renderer pre-renderer-refactor`，随后在新目录运行 `npm ci` 和 `npm run build`。回退源码不回退用户资料库。

## 桌面启动与内存优化

应用保留 GPU 硬件加速。同一用户配置只允许一个主实例，再次启动会还原并聚焦原窗口。首页、编辑器常驻面板和文档卡片利用现有浅蓝渐变叠加透明背景，减少实时背景模糊。短时浮层仍保留原样式。

应用库下的 `project-index-v1` 只缓存项目列表元数据，不包含正文。当前项目正常加载，其他项目首次没有索引时读取并校验，后续按文件标识、大小及时间戳复用索引。读取正文、附件和回收内容时重新解析并校验项目。若文件在启动后变更，切换时保留当前项目并提示重开。恢复副本检查仍在启动阶段执行。项目 JSON 格式未变。首页切换项目时不再打开首篇文档。主进程的 Word、Markdown、PDF、矢量图和 KaTeX 依赖在使用时加载。

本机对照使用相同的 Electron 35、默认窗口、隔离配置与合成文档。每组启动三次，轮换新旧版本，取中位数。启动时间从调用启动器到首页元素可见，含自动化开销。内存为首页显示约五秒后 Electron 各进程私有字节之和，按 MiB 取整。多项目测试使用已建立索引的 8 个项目，每项目 8 篇文档，每篇 200 个正文块。首次建立索引、首次安装和系统冷启动不在数据内。

| 指标 | 旧版 | 新版 |
| --- | ---: | ---: |
| 空白首页私有内存 | 345 MiB | 284 MiB |
| 多项目首页私有内存 | 387 MiB | 293 MiB |
| 空白首页可见 | 1214 ms | 1248 ms |
| 多项目首页可见 | 1270 ms | 1157 ms |
| 首页点击切换项目到选中显示 | 12 ms | 12 ms |
| 直接切换到另一个项目并显示第一篇文档 | 97 ms | 120 ms |
| 连续滚动 60 帧的帧间隔 P95 | 8.5 ms | 8.5 ms |

短时测试的启动时间有波动。未打开项目首次访问承担文件读取和校验时间。滚动数据只覆盖合成正文，不代表大图和复杂表格场景。验证时使用独立的测试应用配置，检查第二次启动是否聚焦已最小化的窗口，确认首页主进程未加载导入导出模块，再执行 Word、Markdown 往返和 PDF 输出。

## 编辑器内核与兼容性

- `EditorCommands.Interaction` 管理当前章节、内容块、编辑框、多选起点、按下时的编辑对象与选中 ID。重绘时按 ID 恢复，切换文档时重置。表格单元格选择用 `adc-cell-selection` 通知文档清除 Tag 选区。不要通过修改 CSS 类记录新的选择。
- `dropSlot` 根据页码和行中点查找相邻项。页面负责测量，文档负责解析插入位置。拖动内容块需要在草稿提交后重新查目标 ID，目标已删除时取消。
- `AdcNotebookApp.commitEdit` 提交可撤销修改，跨文档操作走 `commitTagTransfer`。两者在 `publishEdit` 中先核对项目、文档、版本及正反补丁，再写入历史并安排保存。新模板和导入使用 `initializeDocument`。历史回放不新增撤销记录。
- 文档层保存、撤销和重做按请求顺序执行，切换文档后跳过旧请求。文本框原生编辑历史、表格选区恢复和 Extension 未提交草稿各自保留。
- 正文快速更新与完整渲染共用 `EditorProjection.view`。无引用时提供空编号表，避免每次输入扫描全文。公式编辑、按需显示、完整渲染和 PDF 共用 `MathWrap.layout`，自动换行失败时回退原式。
- 本次没有变更界面资源、持久化字段、项目格式、命令快捷键或依赖。开发测试使用临时目录及合成数据。

## Extension 编辑器维护

- `src/shell/renderer/extension-draft.ts` 通过经典脚本加载。`hasChanges()` 比较节点顺序、属性、文本及图片身份和尺寸，不序列化图片内容。提交单项后只更新该节点的基准，保存失败时保留草稿。
- `saveSelected` 从已提交记录构造修改，新增嵌套字段仅补齐必要的父级位置。`collect(values)` 按当前顺序重算分组和分析编号。`collect()` 供模板使用，不采集字段值和图片。
- `src/shell/ic-records.ts` 中 `readRecord` 返回截图的 `fileId` 和 `source`。撤销后数组下标可能已复用，`createRecord` 优先按文件身份解析，只有缺少 ID 的旧输入才按下标解析。不要用同一位置的新图片替代丢失的文件。
- 本轮按 `npm run test:all` 的构建、资源复制和 Node 测试步骤验证，192 项通过。另做启动检查和[交互回归](editor-regression.md)。历史测试数量只对应当时版本。

要改行为，先查[现行需求](PRD.md)和[数据契约](CONTRACTS.md)。要复现用户操作，见[功能与编辑手册](desktop-editing.md)。原始[任务板](../ISSUES.md)及历史验收记录保留各自的评审范围。

## 2026-12-18 ~ 2026-12-19 迭代增补

1. **双语界面与帮助参考**
   - [i18n.ts](../src/shell/renderer/i18n.ts) 提供 `UiI18n`（默认英文 `en`，支持切换简体中文 `zh-CN`，持久化到 `localStorage['adc:ui-lang']`）。切换语言后通过 `applyStatic()`、`renderTools()` 和 `renderState()` 刷新全部静态与动态界面。
   - **Settings → Help → Markdown Math Reference** 在 [renderer.ts](../src/shell/renderer/renderer.ts) 的 `openMathReference()` 中实现，采用纯离线 KaTeX 渲染；通过 `#panel:has(#math-help-doc)[open]` Flex 布局将搜索栏与分类标签固定在顶部，仅 `.help-list` 保留唯一竖向滚动条。
2. **首页交互、排序与打开标签栏**
   - 首页文档改为**单击选中 / 双击打开**，支持 `Ctrl`/`Shift` 多选与连选、右键直接弹出单选或批量菜单、悬停仅显示全名；编辑页顶部标签栏仅展示当前会话中打开过的文档。
   - **Project Documents** 新增 `#doc-sort` 排序按钮，复用 `#project-sort` 样式与五种排序模式（`doc-sort` 持久化，拖拽排序自动切回 `manual`）；`DesktopDocumentTab` 暴露 `createdAt` 以支持按创建时间排序。
3. **Word（`.docx`）离线导入与导出**
   - 导入由 [word-package.ts](../src/shell/word-package.ts)、[word-images.ts](../src/shell/word-images.ts) 与 [word-import.ts](../src/shell/word-import.ts) 完成：使用隔离临时目录与 PowerShell `-InputFormat None -EncodedCommand` + GDI+ 将嵌入式 Visio/OLE 的 `.emf`/`.wmf`/`.emz`/`.wmz` 预览图离线转为 PNG 并保留尺寸与对齐；OMML 转换补齐 `\sum`/`\int` 积分符、`<m:eqArr>`（`cases`/`rcases`/`aligned`/`array`）、`<m:aln/>` 对齐、`&` 处理、`<m:nor/>` 正体文本以及单字符/单命令上下标去冗余花括号（如 `V_{nominal}`）。
   - 导出由 [tex-omml.ts](../src/print/tex-omml.ts) 与 [word.ts](../src/print/word.ts) 原生离线生成 `.docx`：A4 版式、可编辑 OMML 公式、全篇显式指定西文 `Times New Roman` 与中文 `宋体`。
4. **公式编辑增强、标点清洗与默认自动换行**
   - [punctuation.ts](../src/math/punctuation.ts) 新增光标感知的 `MathPunctuation.inline(source, activeCaret?)`，正文/标题/结论/表格中的行内 `$...$` 与块级公式均禁止并自动清洗中文标点，且单 `$` 不跨行。
   - 大文档视窗渲染 `equationHtml` 统一使用 KaTeX `output: 'htmlAndMathml'`，确保 `\sum`/`\int` 等大型算符在正文、Edit equation、PDF 中渲染一致。
   - 公式弹窗新增四组预设插入器（希腊小写/大写、求和·积分·矩阵·大括号、常用含 `\vec{x}` 与集合/逻辑符号），通过 `document.execCommand('insertText', ...)` 写入以保留原生 `Ctrl+Z` / `Ctrl+Y` 撤销栈；取消工具箱 `Content` 分组右键菜单。
   - [wrap.ts](../src/math/wrap.ts) 实现按视觉宽度判定的 `MathWrap.wrap(tex, maxVisual = 46)`：短公式保持单行，超宽长公式自动在顶层 `=` / `\approx` / `\equiv`（或回退 `+`/`-`）对齐换行且不改动原始 TeX。全局开关位于 Settings → Equation Auto Wrap，默认开启。偏好保存在本机 adc:wrap-equations，优先于旧文档的单条设置。切换只刷新公式视图，Word/PDF 导出使用 getExportSnapshot，不更改原始文档。
5. **文档浏览模式（默认开启，只读锁定）**
   - 文档打开时默认开启 `browseMode`（`#adcn[data-browse]`，需手动点击工具栏 `#btn-browse` 眼睛图标退出后才能编辑；返回首页或关闭标签页后重新打开会自动恢复默认开启）。开启时先落盘草稿并清除编辑焦点，锁定正文/标题输入、公式/IC 记录/表格双击编辑、[table-editor.ts](../src/shell/renderer/table-editor.ts) 单元格编辑栏与修改快捷键、代码块语言与输入、图片/表格缩放手柄、拖拽、Delete/粘贴/撤销/重做/保存/替换以及右侧 Tools/Properties 控件，仅保留阅读、复制、折叠、查找、缩放与导出。

## 交互与状态同步

- 保存进度由 AdcNotebookApp 的 onSaveStatus 回调经 adc:saveStatus 转发。仅发送项目 ID、状态与错误摘要。前端合并当前项目状态与未提交草稿，保存完成时只更新状态栏和页签标记。
- Ctrl+F 搜索时保存折叠与筛选集合，退出时恢复。全部替换达到 10 处时需确认，复用原有批量事务和撤销。删除含内容的折叠标题、至少 3 个章节或至少 10 个内容块时需确认。
- Ctrl+0 复位至 100%。导出通知只允许打开本次会话最近一次成功导出的 .docx、.pdf 或 .md 文件。

## 文档缩放与自动双页

`WorkspaceController.setZoomPercent` 管理会话缩放值。渲染器的 `changeZoom` 仅改变文稿比例并校正滚动位置。`layoutPages` 依据编辑区宽度、可见标题和内容块的实测高度排版，沿用原有编辑节点。`pageAt` 和 `insertionIndex` 先比较页序再比较纵坐标，处理右页与跨页拖放。单页为连续滚动视图，双页的页码仅用于编辑导航。

### 连续滚轮缩放

- [renderer.ts](../src/shell/renderer/renderer.ts) 在 Ctrl + 滚轮事件中累计档位。previewWheelZoom 每帧最多更新一次临时变换和百分比，起点取第一档的鼠标位置。停止输入 140 ms 或触发按键、按下鼠标、普通滚轮时，finishWheelZoom 清除预览并提交最终比例。切换文档时取消尚未提交的预览。
- 预览期间延后观察器发起的分页。编辑区 ResizeObserver 仅对宽度变化触发排版，避免横向滚动条改变高度时重复分页。双页仍需要测量可见块，长文档的最终排版可能晚于预览。
- [desktop-session.ts](../src/shell/desktop-session.ts) 的 setZoom 仅返回应用后的百分比。避免通过 okResult 构造和传递整份文档。页脚按钮仍直接提交。
- 排查卡顿时分别记录首档至最后一档的预览耗时，以及末档至精确排版完成的耗时。后者包含等待时间。复测步骤见[编辑器回归说明](editor-regression.md#连续缩放回归)。

回归时用多章节长文档，选中尚未保存的文字，连续缩小至双页，核对焦点、选区和正文。调整窗口宽度并切换侧栏，观察单双页切换。将左页的条目拖到右页首项前，检查顺序。再验证普通滚轮滚动、页脚加减号、100% 复位及 125% 快捷档。

## 首页与存储维护增补

本轮在 `a44ea5c` 后增加首页文档操作和项目路径切换。查阅[接口](CONTRACTS.md)与[恢复步骤](project-storage.md)。文档动作从 `DesktopSessionController.documentAction` 进入，项目迁移从 `changeLocation` 进入。主进程使用原生目录选择和二次确认。新位置由 [ProjectFolders](../src/shell/project-folders.ts) 管理。

Windows 本地验证通过 125 项测试。使用临时项目验证右键复制、星标、删除与恢复、切换保存位置、打开时移走目录后另存、重连和移除路径记录。另以测试覆盖单个项目 JSON 不可用和旧版共享项目迁移。移动目录模拟离线，未执行物理拔盘测试。

## 按改动定位代码

| 功能与提交 | 入口 | 回归重点 |
|---|---|---|
| 属性自动保存、删除恢复与 Search · `2de449e` | [渲染器](../src/shell/renderer/renderer.ts)、[会话控制器](../src/shell/desktop-session.ts) | 属性输入后立即切换文档，核对保存结果。检查旧删除提示、替换范围和单次撤销 |
| 标题级别、分支移动、标题格式 · `210fc96`、`90af554`、`27a7d09` | [大纲事务](../src/outline/outline-tree.ts)、[文字标记](../src/editor/text-format.ts) | 标题选区避开编号，移动后核对子树、H4 边界、自动编号与格式 |
| 撤销和重做 | [输入分组](../src/shell/renderer/desktop/core-input-history.ts)、[文档回放](../src/shell/renderer/desktop/core-history.ts)、[事务栈](../src/outline/transaction-undo.ts) | 输入、格式与 Tag 按实际顺序回放。复测保存点、选区与滚动、Extension 局部历史、跨文档剪切。见 [回放测试](../tests/shell/undo-timeline.cjs) |
| Tag 左侧手柄、右键菜单 · `6c51805` | [渲染器](../src/shell/renderer/renderer.ts) 的 `showContextMenu`、[样式](../src/shell/renderer/styles.css)、[Tag 剪贴板](../src/shell/tag-clipboard.ts) | 区分文字选区与多 Tag 选区，检查锁定状态 |
| Export、原图另存 · `c0941f2`、`3091dda` | [主进程](../src/shell/main.ts)、[Markdown](../src/print/markdown.ts)、[PDF](../src/print/pdf-export.ts) | 取消文件选择、相对图片目录、原图与预览图分离 |
| 尺寸与对齐 · `82468e0`、`1b71465` | [块模型](../src/contracts/model.ts)、`wireMedia`、`resize` 与 `alignMedia` 命令、[表格输出](../src/tables/excel-table.ts) | 两个入口、三种对齐、拖动与像素输入、重开、导出 |
| 双语 UI、首页多选与文档排序 | [i18n.ts](../src/shell/renderer/i18n.ts)、[renderer.ts](../src/shell/renderer/renderer.ts)、[desktop-session.ts](../src/shell/desktop-session.ts) | 中英文切换、单击多选/双击打开、仅展示已打开标签、自动排序禁用换位，保留跨项目拖动复制 |
| Word（`.docx`）导入与导出 | [word-package.ts](../src/shell/word-package.ts)、[word-images.ts](../src/shell/word-images.ts)、[word-import.ts](../src/shell/word-import.ts)、[tex-omml.ts](../src/print/tex-omml.ts)、[word.ts](../src/print/word.ts) | Visio/EMF/EMZ 转 PNG、OMML 积分/对齐/分段公式、导入导出往返与 `宋体`/`Times New Roman` 字体 |
| 公式标点清洗、预设、参考与默认换行 | [punctuation.ts](../src/math/punctuation.ts)、[wrap.ts](../src/math/wrap.ts)、[renderer.ts](../src/shell/renderer/renderer.ts)、[pdf-export.ts](../src/print/pdf-export.ts) | 行内 `$...$` 去中文标点、预设插入原生 `Ctrl+Z` 撤销、单滚动条参考弹窗、长短公式自动换行与导出一致 |
| 文档浏览模式（只读锁定） | [index.html](../src/shell/renderer/index.html)、[renderer.ts](../src/shell/renderer/renderer.ts)、[table-editor.ts](../src/shell/renderer/table-editor.ts)、[styles.css](../src/shell/renderer/styles.css) | 选中 tag/正文不可编辑、Delete/双击/拖拽/替换/属性全锁定、退出后立即恢复编辑 |

## 复现测试

在仓库根目录使用 PowerShell。按[桌面工程说明](../src/shell/README.md)准备本地依赖。构建命令见 [package.json](../package.json)。只用合成数据，保留单独的测试资料库和用户配置。

```powershell
npm run typecheck
npm run test:all
npm run smoke
```

`test:all` 编译并运行所有模块。`npm test` 仅覆盖 shell。若本机 `PATH` 未安装全局 `node`/`npm`，可直接借助 Electron 内置 Node（v22.14.0）执行构建与测试：

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
$env:ELECTRON_NO_ASAR = '1'
cmd /c "node_modules\electron\dist\electron.exe node_modules\typescript\bin\tsc --noEmit && node_modules\electron\dist\electron.exe node_modules\typescript\bin\tsc -p tsconfig.build.json && node_modules\electron\dist\electron.exe dist\src\shell\copy-assets.js"
```

> 注意：启动 `ADC-Notebook.exe` 或 `--smoke-real-ui` 前务必清除 `ELECTRON_RUN_AS_NODE` 与 `ELECTRON_NO_ASAR` 环境变量；且切勿向仓库提交或嵌入任何真实项目 PDK、网表或用户个人文档数据。

定位近期编辑回归时，在编译后运行以下命令。

```powershell
node --test dist/tests/shell/editing.test.js dist/tests/shell/word-import.test.js dist/tests/math/tokenizer.test.js
```

[编辑测试](../tests/shell/editing.test.ts)、[Word 往返测试](../tests/shell/word-import.test.ts)与[公式测试](../tests/math/tokenizer.test.ts)覆盖持久化、撤销重做、Word/Visio/OMML 往返、标点清洗、默认自动换行和导出标记。检查最终布局还需要实际窗口。

## 生成独立便携版并启动窗口回归

`npm run package:portable` 默认写入 `release/ADC-Notebook-win32-x64-portable`。打包器拒绝非空目录。已有版本时，可按以下步骤每次创建一个独立目录。即使上次测试失败也不会复用同一份测试数据。

```powershell
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
$trial = Join-Path ([IO.Path]::GetTempPath()) ('adc-test-' + [guid]::NewGuid())
$package = Join-Path $trial 'app'
node -e "require('./dist/src/release/package-portable.js').buildPortablePackage(process.cwd(), process.argv[1])" $package
if ($LASTEXITCODE -ne 0) { throw 'Packaging failed' }
$binary = Join-Path $package 'ADC-Notebook.exe'
$library = Join-Path $trial 'library'
$profile = Join-Path $trial 'profile'
& $binary --smoke-real-ui --library "$library" "--user-data-dir=$profile" 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw 'Window regression failed' }
```

核对输出中的 `realUiRegression.ok`、重开后的标题、表格内容和 PDF 状态。手工复测时去掉 `--smoke-real-ui`，保留两个隔离目录参数。测试入口见 [runRealUiRegression](../src/shell/main.ts)。

[打包器](../src/release/package-portable.ts)生成便携目录、第三方许可、发布说明、校验清单和三份用户手册。`checksums.sha256` 只覆盖可执行文件、主进程入口、页面入口和 KaTeX 样式。分发 ZIP 时另行压缩整个程序目录，并逐文件比对解压内容。测试资料库和配置应留在压缩包外。

后续便携版压缩包统一命名为 `adc_notebook.zip`，保留包内的 `app/` 目录。以下命令沿用上面的独立构建目录。

```powershell
$archive = Join-Path $trial 'adc_notebook.zip'
Compress-Archive -LiteralPath $package -DestinationPath $archive
Get-FileHash -LiteralPath $archive -Algorithm SHA256
```

## 媒体布局复测

1. 新建 H1，粘贴一张 240 × 120 的合成图片和一张两列两行数据的表格。确认图片居中，表格靠左。先把表格缩到 320 px。
2. 分别从 Properties 和右键菜单切换三种对齐。以每个对象所在内容区的可用宽度为准，居中时两侧留白相等，允许 1 px 舍入误差。检查另一个对象的位置未改变。
3. 右对齐时从左下角向左拖动 20 px。图片应变为 260 × 130，表格宽度应变为 340 px，右边缘保持原位。再次拖动并按 Esc，确认尺寸恢复。
4. 解锁图片比例，单改高度。单独修改表头高度、数据行高度和列宽。确认内容不变。对齐后执行 Reset size，再撤销、重做并重新打开。
5. 导出 PDF 和 Markdown。检查页面宽度限制、中文换行、图片路径与 HTML 标记，记录使用的 Markdown 阅读器。对另存图片与原文件做哈希比对。

## 验证记录与边界

| 范围 | 重构前的历史验证记录 |
|---|---|
| 类型与离线资源 | `tsc --noEmit` 与 `tsc -p tsconfig.build.json` 零错误；`smoke-check.js` 通过（检测到 63 个字体文件，`runReleaseAudit` 零外网/CDN 引用） |
| 全模块单元测试 | 173 项通过，0 失败（覆盖 math、outline、tables、print、storage、shell、Word 导入导出与公式换行） |
| 便携版窗口回归（`--smoke-real-ui`） | 使用隔离 `--library` 与 `--user-data-dir` 验证通过（退出码 `0`）：覆盖菜单断言（Settings 含 Language、Equation Auto Wrap、Restore Default Workspace、Help、Export 含 Word/Markdown/PDF）、标题双公式、表格重开、浏览模式全锁定与退出恢复、预设公式插入原生撤销、大图 PDF 导出 |
| 便携分发包 | 独立构建后核对便携目录与压缩包的 683 个文件，已同步至 `out/ic-96f457e/app`（核心产物 SHA-256 校验全部匹配）并重新生成 `out/ic-96f457e/app.zip`（约 118 MB） |

窗口冒烟测试未覆盖所有手工拖拽与物理断网场景；不同 DPI、打印设备与第三方 Word/Markdown 阅读器的最终排版仍需按目标环境核验。

## PDF 固定行距

`src/print/pdf-export.ts` 默认以 `19.5pt` 设置文字行距，保留正文换行，标题和独立公式使用各自的排版高度。19.5 磅对应 26 个整数 CSS 像素，避免 Chromium 逐行取整产生间距波动。升级 Electron 时可用 11 磅正文重复输出 12 行相同文字，检查同页基线差为 19.5 磅，并核对表格、图片与分式。

## 编辑器与归档维护

- editor-projection.ts 负责不可变块、公式、表格和大纲的界面投影。缓存以对象身份为键，编号依赖、旧版引用等动态结果单独处理。renderer/spread-layout.ts 独立管理双页测量和位置计算。
- 正文与结论通过 commitDraft 提交增量。检查时以同一批合成文档对比单次提交的数据量，另测退回完整视图、中文输入、未失焦自动保存和撤销重做。
- archive-service.ts 负责手动归档与恢复的目录选择，自动保存不再触发备份，archive-worker.ts 将导出和校验隔离到工作线程。project-audit.ts 检查项目与附件，project-archive.ts 生成和校验归档，恢复必须选择新目录。
- tests/shell/portability.test.ts 覆盖跨文档复制、源内容变更隔离、撤销、增量与回退、外部路径、离线归档、格式版本、篡改与恢复。桌面端另测后台任务，使用隔离的项目库与配置目录。

### 便携版重构验证记录

- 运行 shell、recovery、storage、print、editor、workspace、outline、tables、files、media、contracts 共 141 项关联测试，通过 141 项。
- 隔离窗口验证标题与公式、表格重开、中文正文自动保存、跨文档引用更新、PDF 导出、项目校验和归档恢复。
- 合成 100 章节、700 个内容块，连续改写一段正文 90 次，末次命令返回的 JSON 从 1,007,903 字节降为 392 字节。此数据只反映单段提交的传输规模，不代表整体内存或端到端延时。
