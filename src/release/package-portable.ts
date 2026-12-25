import { execFileSync } from 'node:child_process';
import * as os from 'node:os';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { collectThirdPartyLicenses, runReleaseAudit } from './release-audit';

export interface PortableBuildResult {
  readonly ok: boolean;
  readonly outputDir: string;
  readonly exePath: string;
  readonly checksumsPath: string;
  readonly licensesPath: string;
  readonly releaseNotesPath: string;
  readonly totalCopiedFiles: number;
}

function copyDirRecursive(srcDir: string, destDir: string): number {
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(destDir, entry.name);
    // The browser entry bundles these TypeScript modules into renderer.js.
    if(entry.name==='desktop' && path.basename(srcDir)==='renderer')continue;
    if (entry.isDirectory()) {
      count += copyDirRecursive(src, dst);
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dst);
      count += 1;
    }
  }
  return count;
}

function embedNotebookIcon(root: string, exe: string) {
  const framework = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET');
  const compiler = ['Framework64', 'Framework'].map(dir => path.join(framework, dir, 'v4.0.30319', 'csc.exe')).find(p => fs.existsSync(p));
  if (!compiler) throw new Error('Embedding the Windows icon requires the .NET Framework 4 compiler.');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-icon-'));
  try {
    const tool = path.join(temp, 'icon-builder.exe');
    execFileSync(compiler, ['/nologo', '/optimize+', '/reference:System.Drawing.dll', '/out:' + tool,
      path.join(root, 'src', 'release', 'notebook-icon.cs')], { windowsHide: true });
    execFileSync(tool, [exe, path.join(root, 'src', 'shell', 'renderer', 'notebook.png')], { windowsHide: true });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function sha256File(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/**
 * Builds a standalone offline Windows portable package from local Electron + dist + katex.
 * Requires zero external network access.
 */
export function buildPortablePackage(
  projectRoot: string,
  outputDir = path.join(projectRoot, 'release', 'ADC-Notebook-win32-x64-portable'),
): PortableBuildResult {
  const audit = runReleaseAudit(projectRoot);
  if (!audit.ok) {
    throw new Error(`Release audit failed before packaging: ${audit.cdnViolations.join('; ')}`);
  }

  const electronDist = path.join(projectRoot, 'node_modules', 'electron', 'dist');
  const katexDir = path.join(projectRoot, 'node_modules', 'katex');
  const distDir = path.join(projectRoot, 'dist');
  if (!fs.existsSync(electronDist)) {
    throw new Error(`Missing local Electron runtime at ${electronDist}`);
  }

  if (fs.existsSync(outputDir) && fs.readdirSync(outputDir).length) {
    throw Error('Use a new or empty staging directory to protect existing portable files.');
  }
  fs.mkdirSync(outputDir, { recursive: true });

  let totalCopiedFiles = 0;
  totalCopiedFiles += copyDirRecursive(electronDist, outputDir);

  // Rename electron.exe -> ADC-Notebook.exe for standalone portable launch
  const defaultExe = path.join(outputDir, 'electron.exe');
  const appExe = path.join(outputDir, 'ADC-Notebook.exe');
  if (fs.existsSync(defaultExe)) {
    fs.renameSync(defaultExe, appExe);
    if (process.platform === 'win32') embedNotebookIcon(projectRoot, appExe);
  }

  const appRoot = path.join(outputDir, 'resources', 'app');
  fs.mkdirSync(appRoot, { recursive: true });

  // Copy minimal package.json (only runtime fields)
  const rootPkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
    main: string;
  };
  fs.writeFileSync(
    path.join(appRoot, 'package.json'),
    JSON.stringify({ name: rootPkg.name, version: rootPkg.version, private: true, main: rootPkg.main }, null, 2),
    'utf8',
  );
  totalCopiedFiles += 1;

  totalCopiedFiles += copyDirRecursive(distDir, path.join(appRoot, 'dist'));
  totalCopiedFiles += copyDirRecursive(katexDir, path.join(appRoot, 'node_modules', 'katex'));

  for(const dep of ['sax','yauzl','buffer-crc32','fd-slicer','pend']){
    const dest=path.join(appRoot,'node_modules',dep);
    const files=dep==='sax'?['lib/sax.js','LICENSE.md']:['index.js','LICENSE'];
    for(const file of [...files,'package.json']){
      const target=path.join(dest,file);
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.copyFileSync(path.join(projectRoot,'node_modules',dep,file),target);
      totalCopiedFiles++;
    }
  }

  // Write THIRD_PARTY_LICENSES.txt
  const licenses = collectThirdPartyLicenses(projectRoot);
  const licensesPath = path.join(outputDir, 'THIRD_PARTY_LICENSES.txt');
  fs.writeFileSync(
    licensesPath,
    [
      'ADC Notebook - Third-Party Licenses',
      '===================================',
      ...licenses.map((l) => `- ${l.name}@${l.version}: ${l.license}`),
      '',
    ].join('\n'),
    'utf8',
  );

  // Write RELEASE_NOTES.md
  const releaseNotesPath = path.join(outputDir, 'RELEASE_NOTES.md');
  fs.writeFileSync(
    releaseNotesPath,
    [
      `# ADC Notebook v${audit.appVersion} (Windows Portable)`,
      '',
      '- 运行环境：Windows 10/11 (x64)，免安装、无需 Office / Python / 开发工具 / 外网连接。',
      '- 新项目使用 New Project → Browse… 选择独立的父目录。Open Project 可重新打开含 library.meta.json 的单个项目文件夹。右键 Show in Explorer 可以查看位置。',
      '- 旧资料库默认在 Electron 用户数据目录的 library 子目录。使用 --library 的用户升级时请沿用原路径。升级前请保存退出并备份整个项目文件夹和默认资料库。只更新程序目录。',
      '- 正文支持数字加英文句点和空格创建有序列表。Enter 续号，空项 Enter 结束。选中文字后 Ctrl+I 斜体，Ctrl+Shift+= 上标，Ctrl+= 下标，依次按 Alt、H、4 删除线。',
      '- 右键单击正文或首页文档预览中的图片，选择 Save image as… 可另存原始 PNG 或 JPEG。',
      '- Ctrl+F 查找替换，Ctrl+Alt+R 插入公式引用。Ctrl 或 Shift 点击色条多选 Tag。插入 Tag 时原文保持清晰。',
      '- 离线策略：内置本地 KaTeX 0.16.21 与字体，运行期拦截所有外网请求并注入 `connect-src \'none\'` CSP。',
      '- 使用说明见随包提供的使用手册。程序目录与项目目录分开存放。',
      '',
    ].join('\n'),
    'utf8',
  );

  for (const guide of ['project-storage.md','desktop-editing.md','ic-workflow.md']) {
    fs.copyFileSync(path.join(projectRoot,'docs',guide),path.join(outputDir,guide));
  }

  // Write checksums.sha256
  const checksumTargets = [
    appExe,
    path.join(appRoot, 'dist', 'src', 'shell', 'main.js'),
    path.join(appRoot, 'dist', 'src', 'shell', 'renderer', 'index.html'),
    path.join(appRoot, 'dist', 'src', 'shell', 'renderer', 'notebook.png'),
    path.join(appRoot, 'dist', 'assets', 'katex', 'katex.min.css'),
  ];
  const checksumsPath = path.join(outputDir, 'checksums.sha256');
  const checksumLines = checksumTargets
    .filter((f) => fs.existsSync(f))
    .map((f) => `${sha256File(f)}  ${path.relative(outputDir, f).replace(/\\/g, '/')}`);
  fs.writeFileSync(checksumsPath, checksumLines.join('\n') + '\n', 'utf8');

  return {
    ok: true,
    outputDir,
    exePath: appExe,
    checksumsPath,
    licensesPath,
    releaseNotesPath,
    totalCopiedFiles,
  };
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, '..', '..', '..');
  const res = buildPortablePackage(projectRoot);
  console.log(JSON.stringify(res, null, 2));
}
