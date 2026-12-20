import * as fs from 'node:fs';
import * as path from 'node:path';
import { assertNoCdnReferences } from './offline-policy';

export interface ShellAssetPaths {
  /** Root directory containing compiled output (e.g., dist). */
  distRoot: string;
  htmlPath: string;
  stylesPath: string;
  preloadPath: string;
  rendererScriptPath: string;
  katexDir: string;
  katexCssPath: string;
  katexJsPath: string;
  katexFontsDir: string;
}

const REQUIRED_KATEX_FONTS = [
  'KaTeX_Main-Regular.woff2',
  'KaTeX_Math-Italic.woff2',
] as const;

/**
 * Resolves all local shell and KaTeX asset paths relative to the compiled dist root.
 */
export function resolveAssetPaths(distRoot: string): ShellAssetPaths {
  const shellDist = path.join(distRoot, 'src', 'shell');
  const katexDir = path.join(distRoot, 'assets', 'katex');
  return {
    distRoot,
    htmlPath: path.join(shellDist, 'renderer', 'index.html'),
    stylesPath: path.join(shellDist, 'renderer', 'styles.css'),
    preloadPath: path.join(shellDist, 'preload.js'),
    rendererScriptPath: path.join(shellDist, 'renderer', 'renderer.js'),
    katexDir,
    katexCssPath: path.join(katexDir, 'katex.min.css'),
    katexJsPath: path.join(katexDir, 'katex.min.js'),
    katexFontsDir: path.join(katexDir, 'fonts'),
  };
}

/**
 * Verifies that all required offline assets exist locally and contain no CDN links.
 */
export function verifyOfflineAssets(paths: ShellAssetPaths): {
  ok: boolean;
  missing: string[];
  fontCount: number;
} {
  const requiredFiles = [
    paths.htmlPath,
    paths.stylesPath,
    paths.preloadPath,
    paths.rendererScriptPath,
    paths.katexCssPath,
    paths.katexJsPath,
  ];

  const missing: string[] = [];
  for (const filePath of requiredFiles) {
    if (!fs.existsSync(filePath)) {
      missing.push(filePath);
    }
  }

  for (const fontName of REQUIRED_KATEX_FONTS) {
    const fontPath = path.join(paths.katexFontsDir, fontName);
    if (!fs.existsSync(fontPath)) {
      missing.push(fontPath);
    }
  }

  let fontCount = 0;
  if (fs.existsSync(paths.katexFontsDir)) {
    fontCount = fs.readdirSync(paths.katexFontsDir).length;
  }

  if (fs.existsSync(paths.htmlPath)) {
    const html = fs.readFileSync(paths.htmlPath, 'utf8');
    assertNoCdnReferences(html, 'renderer/index.html');
  }

  if (fs.existsSync(paths.katexCssPath)) {
    const css = fs.readFileSync(paths.katexCssPath, 'utf8');
    assertNoCdnReferences(css, 'assets/katex/katex.min.css');
  }

  return {
    ok: missing.length === 0,
    missing,
    fontCount,
  };
}
