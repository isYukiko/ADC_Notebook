# 桌面工程与离线依赖

项目目录路由使用 project-folders.ts。默认资料库位于 Electron 用户数据目录的 library 子目录。测试时使用独立的 `--library` 和 `--user-data-dir`，不要指向实际项目。正文编辑使用原生文本输入、结构化标记和 KaTeX 预览。当前实现、使用说明与历史设计决策见 [接口](../../docs/CONTRACTS.md) 和 [存储](../../docs/project-storage.md)。

## 1. 运行环境清单

- **操作系统**：Windows 10 / 11 (x64)，单机离线运行
- **运行时**：Node.js `>= 22.0.0`（开发与构建测试已基于 Node 24.x 验证）
- **包管理与锁文件**：npm（根目录 `package.json` + `package-lock.json`）
- **桌面框架**：Electron `35.0.0`（`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`）
- **语言与构建**：TypeScript `5.8.2`（`tsconfig.json` / `tsconfig.build.json`）
- **离线数学排版**：KaTeX `0.16.21` + `@types/katex` `0.16.7`（本地 CSS/JS/woff2 字体构建时复制至 `dist/assets/katex/`）
- **离线 Word（`.docx`）处理**：`sax`、`yauzl`、`buffer-crc32`（用于纯离线解析与打包 OpenXML/ZIP，无需 Office 或 Python）
- **测试框架**：Node.js 内置 `node:test` + `node:assert/strict`（零额外测试框架依赖，断网可直接运行）

## 2. 技术选型记录与替代选项

| 维度 | 首选锁定 | 替代选项 | 锁定原因 |
|---|---|---|---|
| 桌面壳 | Electron + TypeScript | Tauri (Rust + WebView2) | 与 TypeScript/KaTeX 全栈一致，Windows 中文输入法与 Chromium 打印转 PDF 可控性强，无额外 Rust 工具链门槛 |
| 数学排版 | 本地 KaTeX (`0.16.21`) | MathJax | KaTeX 同步渲染快、包体小、字体文件明确，适合高频输入与 `trust: false` 安全约束 |

## 3. 离线资源加载策略

1. **构建期复制与校验**：`npm run build` 执行 `tsc` 后运行 `dist/src/shell/copy-assets.js`，将 `node_modules/katex/dist/{katex.min.css,katex.min.js,fonts/*}` 与 `src/shell/renderer/{index.html,styles.css}` 复制到 `dist/`，并调用 `assertNoCdnReferences` 扫描外部 URL（`http://`、`https://`、`unpkg.com`、`jsdelivr.net`、`fonts.googleapis.com` 等），发现即中断构建。
2. **运行期断网拦截**：`src/shell/main.ts` 在 `session.defaultSession.webRequest.onBeforeRequest` 拦截并取消所有非本地协议请求（仅放行 `file:`、`data:`、`blob:`、`about:`），同时注入严格 CSP（`connect-src 'none'`、`default-src 'self' file:`）并禁用新窗口与外部导航。
3. **应用挂载点**：渲染进程入口 `src/shell/renderer/index.html` 提供 `#adcn-app-root` 挂载点，按顺序加载本地经典脚本：`katex.min.js` → `math/punctuation.js` → `math/wrap.js` → `i18n.js` → `grid-tools.js` → `table-editor.js` → `spread-layout.js` → `editor-commands.js` → `editor-transaction.js` → `insertion-resolver.js` → `viewport-controller.js` → `editor-focus.js` → `editor-input.js` → `shortcut-settings.js` → `renderer.js`。`preload.ts` 暴露环境桥 `window.adcShell` 和编辑桥 `window.adcNotebook`。后者通过受限 IPC 调用 `main.ts` 注册的处理器。文档操作由 `desktop-session.ts` 处理。

## 4. 开发、构建与验证命令

```powershell
# 类型检查
npm run typecheck

# 编译 TypeScript 并复制离线 KaTeX 资源到 dist/
npm run build

# 运行 tests/shell 下的测试（node:test）
npm test

# 运行全部模块测试
npm run test:all

# 运行离线资源与 KaTeX 渲染冒烟校验
npm run smoke

# 启动 Electron 桌面应用，默认会打开用户资料库
npm start
```

开发测试应使用合成项目。隔离启动、实际窗口回归和打包命令见[桌面维护记录](../../docs/desktop-maintenance.md)。`npm run smoke` 检查离线资源和公式渲染。实际窗口回归需要另行运行 `--smoke-real-ui`。

## Extension 编辑器

用 Extension 旁的加号新建空白模板，右键 **Edit Template** 修改内置或自定义模板。编辑窗口复用主文档中的 H1–H4、Text、Math、Image、Table、Code 和 Annotation。窗口通过自身的 `webContents.ipc` 绑定独立的临时会话，不写入项目历史。Save Template 或 Ctrl+S 将标题文字、层级、块顺序、表格布局、代码语言等结构保存到当前库的 `extension-templates` 目录。正文、公式、图片及单元格内容留空。修改已有模板仅影响后续插入。

`extension-structure.ts` 按正文顺序在目标位置展开普通标签，重新生成 ID，整个插入只占一步撤销。图片用空的 `fileId` 表示待填充，可原位选图或粘贴。空公式双击编辑。旧文档中的扩展记录由 `extensions-preview.ts` 只读展示，保留字段、截图、折叠和导出，不改写原记录。新版扩展沿用正文编辑器。旧自定义工具首次使用前需右键编辑模板。已移除 Tag Groups，过去插入的内容仍可单独编辑。定向测试入口为 `node --test tests/shell/extension-structure.cjs` 和设置 `ADC_SUITE=extension-templates` 后运行 `node tests/shell/p0.cjs`。

### 渲染器模块与构建

`renderer/renderer.ts` 是桌面入口，按顺序注册命令和事件，然后请求首屏状态。输入分发在导航和拖放注册之后启用，焦点监听器在状态指示器就位后安装。新增监听器应使用显式的安装函数，并测试弹窗和嵌套编辑器的按键优先级。

`renderer/desktop/` 使用 TypeScript 的具名导出。文件名前缀代表功能范围。

| 范围 | 维护入口 | 重点回归 |
| --- | --- | --- |
| 扩展 | ui-tools、interaction-insert、extension-structure、extension-templates | 原生模板编辑与展开，旧记录兼容 |
| 桌面界面 | ui-navigation、ui-dialogs、ui-search、ui-settings、ui-properties | 项目切换、取消弹窗、搜索定位、属性焦点 |
| 交互 | interaction-drag、interaction-selection、interaction-focus、interaction-keyboard、core-history | 插入顺序、多选、撤销重做、快捷键穿透 |
| 内容块 | tags-block、tags-heading、tags-text、tags-code、tags-equation、tags-images、tags-table | 就地编辑、跨文档粘贴、单元格键盘、图片裁剪 |
| 文档刷新 | render-document、render-reuse、render-layout、render-zoom、render-math | 节点复用、跨屏操作、视口、公式延迟加载 |

`renderer.ts` 负责启动和连接各模块。只有它能把 `renderDocument` 连接到 `editorStore`。选择变化、存储位置修复、拖拽状态等反向通知也在入口连接。表格只有在局部更新失败时才调用挂载方传入的重建函数。

#### 依赖与状态边界

- `contracts.ts` 描述视图数据。`editor-store.ts` 集中持有当前快照、浏览模式和附加状态提示。两者都不引入运行时依赖。`runtime.ts` 提供窗口桥和共享 DOM 引用，通过 `sessionState` 访问同一个 store。
- 普通编辑使用 `runAction`，项目操作和文档导航使用 `runTransition`。需要保留原节点的交互在 IPC 前调用 `beginEdit()`，返回后调用它生成的一次性提交函数。只有 `editor-commit.ts` 能直接校验回复和提交快照。返回原标签页后，离开前发出的局部响应也会失效。
- 保存或切换侧栏可保留原版本号。切换文档、放弃草稿及恢复允许用权威快照替换当前版本。局部更新用 `patch` 保留输入框和表格节点，完整刷新先捕获旧视口，再发布新快照。缩放和保存反馈分别用 `setZoom()` 和 `setSaveStatus()`。
- `core-history-log.ts` 保存事务对应的选区，`core-history.ts` 协调撤销重做。`core-draft-queue.ts` 处理草稿刷新。写入历史的命令无需导入撤销按钮和键盘处理逻辑。

运行 `npm run test:architecture` 可单独检查桌面依赖图和状态边界。检查使用本地 esbuild 的运行时依赖，包含再导出、静态路径的动态导入和 require，忽略纯类型引用。出现循环时测试打印闭合路径。优先下移共享数据或由上层传入明确回调。测试已纳入 `npm test`、`npm run test:p0` 和 `npm run test:all`。

`npm run build` 先让 TypeScript 检查并编译，再由 `copy-assets.ts` 调用本地 esbuild，把桌面入口和功能模块合成一个浏览器脚本。只运行 tsc 会产生面向 CommonJS 的中间结果，不能直接用于 Electron 窗口。开发工具已锁定版本，首次拉取请使用 `npm ci`。部署只需原有脚本入口，不需要 Node 模块加载权限或网络连接。

### 编辑命令与回归

- `editor-commands.ts` 维护三态选区、可逆操作记录和保存互斥。正文用 ID 标识选区，Extension 用当前弹窗内的元素标识选区。读取选区使用只读集合，修改通过状态机方法完成。
- `editor-transaction.ts` 先检查回复归属和顺序，再记录原选区、执行 `prepare`、发布快照并更新视图。最后由 `settle` 恢复选区、焦点与视口，再记录重做位置。过期回复只可清理自己仍持有的草稿。失败回复仅在显式请求回滚时更新视图，不写历史。
- `tests/shell/transaction-stale.cjs` 在独立 Electron 实例中分别延迟重做和草稿响应，验证新快照抵达后仍可恢复段落、光标与文字，并检查连续输入时后续字符不会被旧回复清除。这两项已纳入 `npm run test:p0`。单独运行可在构建后使用 `node tests/shell/transaction-stale.cjs`。
- `insertion-resolver.ts` 解析选区和拖放落点。保留插入点两侧的 ID，松手使用预览结果。直接投在折叠标题上插入正文开头，投在下方间隙则追加到整个子树之后。
- `viewport-controller.ts` 管理阅读锚点、最小滚动和主动导航。撤销时若仍停留在自动跳转的落点，则返回原位置。用户随后滚动过时优先保留视野。表格按可见单元格和合并行校正偏移。
- `editor-focus.ts` 管理焦点归属、编辑状态判定和弹窗生命周期。状态指示器读取当前编辑器的状态，单元格编辑仍由 `table-editor.ts` 处理。
- `editor-input.ts` 处理按键重复、双 Enter、快捷键映射和导航。正文与 Extension 使用同一映射入口，优先处理最上层确认框和弹出菜单。新增绑定时不要在子编辑器再次解析原始快捷键。
- `shortcut-settings.ts` 管理 Help 中的快捷键分组、查找、录入及冲突检查。正文插入和表格换行使用不同的按键作用范围。浏览模式可以选中、复制标签，剪切和粘贴需要退出浏览模式。
- `renderer.ts` 连接视图和文档操作，负责实际插入、删除、渲染及恢复选区。

### 撤销、重做与保存点

- 正文、标题、代码、样式和 Tag 使用当前文档的一条历史。快捷键、工具栏和右键菜单共用回放入口。浏览模式禁用回放。非文档输入控件由控件自己处理。
- 同一字段中光标连续且间隔小于 1 秒的同类输入合并。粘贴、每次输入法确认、格式操作和拖动各自记步。后台草稿刷新可以跨越同一组。显式保存、失焦、回放会结束分组。校验失败的行内公式可在原输入框撤销和重试。
- 单元格编辑期间保留局部步骤，离开后一次编辑会话合并成一个文档步骤。选区操作和结构变更独立记步。局部历史最多 200 步，文本估算上限为 4 MiB。
- 文档历史在当前进程内按项目和文档隔离。保存、切换和重新打开标签页保留历史。放弃更改会清除对应历史，重启只恢复草稿。保存状态按实际内容比较。跨文档复制只修改目标。剪切的两端必须同时处于配对位置才能回放，存在移动内容的关联文档在保存或放弃前一起确认。
- 每个文档共用 200 步、约 32 MiB 的撤销与重做预算。按共享对象估算补丁大小，淘汰最早步骤。选区与表格增量缓存跟随事务 ID 清理。Extension 每次打开建立独立历史，最多 100 步，文本和截图载荷预算约 16 MiB。单步超出预算时仍保留最近一步。
- 构建后运行 `node tests/shell/undo-timeline.cjs` 与 `node tests/shell/transaction-stale.cjs`。另用 `node tests/shell/p0.cjs --viewport` 复测即时撤销和主动滚动后的视口。

新增交互时，用 `remember(undo, redo)` 成对登记。对拖动、尺寸和样式可使用 `EditorCommands.swap`。只保留受影响的节点和引用。Save Tag 和 Save 共用弹窗保存保护，先占用再等待图片读取。单项保存后保留历史，撤销后需再次保存才会更新已提交内容。

构建后运行 `node --test dist/tests/shell/editor-commands.test.js`。界面回归需覆盖撤销后改写、重新插入已删除字段、快捷键重绑、保存后重开，以及确认框打开时底层记录保持不变。

## Incremental edit replies

The desktop editor sends the project ID, document ID and revision with supported edit commands. `DocumentFrames` keeps one active projection. A one-block edit reuses the other views. Same-size grids can omit untouched rows. A grid with dependent formulas or formatting rules still recalculates when its numeric inputs change. Structural replies include the new section order and reuse blocks by verified identity. A stale base or an unsupported change uses the full snapshot. If the renderer loses its base in transit, it fetches the current snapshot once without replaying the command.

Run `npm run test:p0` for correctness. For timing, run `node tests/shell/edit-latency.cjs` after building with Playwright available, or pass a packaged executable as the first argument. Keep window size, scaling, workload order and machine load consistent. The benchmark uses temporary documents. Compare median `replay` (keydown to the first frame showing the change), `cpuFor6.Layout` (cumulative layout over three undo/redo pairs) and `cell` (draft flush plus geometry read), all in milliseconds. The measurements exclude disk persistence. Timing stays outside the pass/fail suite.
