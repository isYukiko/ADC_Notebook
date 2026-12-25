import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { assertNoCdnReferences } from './offline-policy';

/**
 * Copies static renderer files and offline KaTeX assets into dist/
 * so the built desktop shell runs without external network or CDN access.
 */
export function copyOfflineAssets(projectRoot: string): {
  copiedFiles: number;
  copiedFonts: number;
} {
  const distRoot = path.join(projectRoot, 'dist');
  const srcRendererDir = path.join(projectRoot, 'src', 'shell', 'renderer');
  const distRendererDir = path.join(distRoot, 'src', 'shell', 'renderer');
  const katexSrcDir = path.join(projectRoot, 'node_modules', 'katex', 'dist');
  const katexDistDir = path.join(distRoot, 'assets', 'katex');
  const katexFontsSrc = path.join(katexSrcDir, 'fonts');
  const katexFontsDist = path.join(katexDistDir, 'fonts');

  fs.mkdirSync(distRendererDir, { recursive: true });
  fs.mkdirSync(katexFontsDist, { recursive: true });

  fs.copyFileSync(path.join(srcRendererDir, 'notebook.png'), path.join(distRendererDir, 'notebook.png'));
  let copiedFiles = 1 + emitRendererModules(srcRendererDir,distRendererDir);
  for (const fileName of ['index.html', 'styles.css']) {
    const srcFile = path.join(srcRendererDir, fileName);
    const destFile = path.join(distRendererDir, fileName);
    const content = fs.readFileSync(srcFile, 'utf8');
    assertNoCdnReferences(content, `src/shell/renderer/${fileName}`);
    fs.writeFileSync(destFile, content, 'utf8');
    copiedFiles += 1;
  }

  for (const fileName of ['katex.min.css', 'katex.min.js']) {
    const srcFile = path.join(katexSrcDir, fileName);
    const destFile = path.join(katexDistDir, fileName);
    if (!fs.existsSync(srcFile)) {
      throw new Error(`Missing local KaTeX asset: ${srcFile}. Run npm install first.`);
    }
    fs.copyFileSync(srcFile, destFile);
    copiedFiles += 1;
  }

  const katexCss = fs.readFileSync(path.join(katexDistDir, 'katex.min.css'), 'utf8');
  assertNoCdnReferences(katexCss, 'dist/assets/katex/katex.min.css');

  let copiedFonts = 0;
  if (fs.existsSync(katexFontsSrc)) {
    for (const fontFile of fs.readdirSync(katexFontsSrc)) {
      const srcFont = path.join(katexFontsSrc, fontFile);
      const destFont = path.join(katexFontsDist, fontFile);
      if (fs.statSync(srcFont).isFile()) {
        fs.copyFileSync(srcFont, destFont);
        copiedFonts += 1;
      }
    }
  }

  // Ship the same local font definitions for editor, previews and PDF.
  const texDir=path.join(srcRendererDir,'math-fonts');
  const overrides=fs.readFileSync(path.join(texDir,'tex.css'),'utf8');
  assertNoCdnReferences(overrides,'math-fonts/tex.css');
  for(const name of ['mjx-tex-n.woff2','mjx-tex-mi.woff2','OFL.txt']){
    fs.copyFileSync(path.join(texDir,name),path.join(katexFontsDist,name));
    if(name.endsWith('.woff2'))copiedFonts++;else copiedFiles++;
  }
  fs.appendFileSync(path.join(katexDistDir,'katex.min.css'),'\n'+overrides);
  if(process.platform==='win32'){
    buildVisioReader(projectRoot);
    copiedFiles++;
  }
  return { copiedFiles, copiedFonts };
}

// Compile once at build time rather than spawning PowerShell and compiling on each paste.
export function buildVisioReader(root:string){
  const framework=path.join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET');
  const compiler=['Framework64','Framework'].map(dir=>path.join(framework,dir,'v4.0.30319','csc.exe')).find(p=>fs.existsSync(p));
  if(!compiler)throw new Error('Building the Visio reader requires the Windows .NET Framework 4 compiler.');
  const source=path.join(root,'src','shell','visio-reader.cs');
  const output=path.join(root,'dist','src','shell','visio-reader.exe');
  execFileSync(compiler,['/nologo','/optimize+','/target:exe','/reference:System.Drawing.dll','/out:'+output,source],
    {windowsHide:true,stdio:'inherit'});
}

// Keep feature modules separate in source without loading dozens of file URLs on launch.
function emitRendererModules(source:string,out:string){
  const {buildSync}=require('esbuild') as typeof import('esbuild');
  buildSync({
    entryPoints:[path.join(source,'renderer.ts')],
    outfile:path.join(out,'renderer.js'),
    platform:'browser',format:'iife',target:'chrome134',
    bundle:true,minify:true,sourcemap:'external',charset:'utf8'
  });
  return 1;
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, '..', '..', '..');
  const result = copyOfflineAssets(projectRoot);
  console.log(
    `[copy-assets] Copied ${result.copiedFiles} static/KaTeX files and ${result.copiedFonts} font files.`,
  );
}
