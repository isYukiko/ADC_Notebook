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
3. **应用挂载点**：渲染进程入口 `src/shell/renderer/index.html` 提供 `#adcn-app-root` 挂载点，按顺序加载本地经典脚本：`katex.min.js` → `math/punctuation.js` → `math/wrap.js` → `i18n.js` → `grid-tools.js` → `table-editor.js` → `renderer.js`。`preload.ts` 暴露环境桥 `window.adcShell` 和编辑桥 `window.adcNotebook`。后者通过受限 IPC 调用 `main.ts` 注册的处理器。文档操作由 `desktop-session.ts` 处理。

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
