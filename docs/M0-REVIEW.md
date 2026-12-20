# M0 集成复核 · 2026-12-15

派单基线 8f6f521，复核基线 d9e1c89。沿用已安装的锁定依赖，在独立工作树构建，未增加依赖。四个分支均已由 Antigravity A 合入 main。

|任务|开发提交|合并提交|复核内容|
|---|---|---|---|
|001|44d26fe|138c2cb|Electron 桌面入口、本地资源、预加载接口和 KaTeX|
|002|395ac8d|d81e761|项目往返、结构与顺序校验、章节移动、UTF-16 选区|
|003|1f8d69a|8b761f3|行内与独立公式、错误回退和共享接口|
|004|cdfc62f|00c821b|合成样例、PVT 边界和 PRD 26 跨模块验证|

## 复核修正

- 读取异常结构时返回校验失败，检查文档和章节的归属、重复引用与层级。仍未实现所有业务字段的完整运行时校验。
- 共享 MathService 采用实际解析和渲染返回类型，保留源串及诊断范围。持久化行内节点只接受行内公式。错误预览保留分隔符和空格并转义 HTML。
- Python 参考判定使用原始裕量，避免微小负值被舍入为通过。
- 桌面测试等待首帧，校验预加载接口、挂载点、公式与字体。首次附加截图运行退出 1，重试成功，随后增加首帧等待。

## 复测

在仓库根目录使用已安装的 TypeScript、Electron 和 Node 24 运行以下命令。

~~~powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.build.json
node dist/src/shell/copy-assets.js
node --test "dist/tests/**/*.test.js"
python -B tests/fixtures/test_fixtures.py
node dist/src/shell/smoke-check.js
.\node_modules\electron\dist\electron.exe dist/src/shell/main.js --smoke-exit --capture-smoke
~~~

Node 67 项通过，Python 9 项通过。资源检查识别 60 个字体文件。Windows 桌面样例见[实机截图](m0-shell.png)。仅验证应用离线策略及本地加载，未禁用物理网卡，未执行全机网络抓包或全新安装测试。

## 后续范围

Antigravity A 在 4aae6c1、1163e87、300d03e、d9e1c89 提交了 005–020 相关代码。总表原标 DONE，单项记录未同步。保留实现，统一标 REVIEW，未自动启动新任务。当前入口只有工程样例。应先核查 005–008 并接入三栏首页、持久化、连续编辑器和章节树，再验收后续交互。中文输入、实际 Excel 粘贴、文件写失败、完整断网场景及安装包仍待实机验证。
