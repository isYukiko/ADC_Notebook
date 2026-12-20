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

  let copiedFiles = 0;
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
  return { copiedFiles, copiedFonts };
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, '..', '..', '..');
  const result = copyOfflineAssets(projectRoot);
  console.log(
    `[copy-assets] Copied ${result.copiedFiles} static/KaTeX files and ${result.copiedFonts} font files.`,
  );
}
