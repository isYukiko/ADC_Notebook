import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { resolveAssetPaths, verifyOfflineAssets } from '../shell/local-assets';
import { assertNoCdnReferences } from '../shell/offline-policy';

export interface ThirdPartyLicenseInfo {
  readonly name: string;
  readonly version: string;
  readonly license: string;
}

export interface ReleaseArtifactChecksum {
  readonly relativePath: string;
  readonly sha256: string;
  readonly byteSize: number;
}

export interface ReleaseAuditReport {
  readonly ok: boolean;
  readonly appVersion: string;
  readonly offlineAssetsOk: boolean;
  readonly katexFontCount: number;
  readonly cdnViolations: readonly string[];
  readonly licenses: readonly ThirdPartyLicenseInfo[];
  readonly checksums: readonly ReleaseArtifactChecksum[];
}

function sha256File(filePath: string): { sha256: string; byteSize: number } {
  const buf = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    byteSize: buf.byteLength,
  };
}

/**
 * Collects third-party package license metadata from node_modules for direct dependencies.
 */
export function collectThirdPartyLicenses(projectRoot: string): ThirdPartyLicenseInfo[] {
  const pkgPath = path.join(projectRoot, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const depNames = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ];

  const licenses: ThirdPartyLicenseInfo[] = [];
  for (const name of depNames) {
    const depPkgPath = path.join(projectRoot, 'node_modules', ...name.split('/'), 'package.json');
    if (!fs.existsSync(depPkgPath)) {
      continue;
    }
    try {
      const depPkg = JSON.parse(fs.readFileSync(depPkgPath, 'utf8')) as {
        version?: string;
        license?: string | { type?: string };
      };
      const licenseText =
        typeof depPkg.license === 'string'
          ? depPkg.license
          : (depPkg.license?.type ?? 'SEE_PACKAGE');
      licenses.push({
        name,
        version: depPkg.version ?? 'unknown',
        license: licenseText,
      });
    } catch {
      licenses.push({ name, version: 'unknown', license: 'UNKNOWN' });
    }
  }
  return licenses;
}

/**
 * Runs a full offline release readiness audit on the built dist/ directory:
 * - Verifies local KaTeX CSS/JS/fonts exist
 * - Scans built HTML/CSS/JS for any forbidden CDN or external network URLs
 * - Collects third-party license list
 * - Computes SHA-256 checksums for key entry artifacts
 */
export function runReleaseAudit(projectRoot: string): ReleaseAuditReport {
  const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')) as {
    version?: string;
  };
  if (!pkg.version) throw new Error('Missing application version in package.json.');
  const distRoot = path.join(projectRoot, 'dist');
  const assets = resolveAssetPaths(distRoot);
  const assetCheck = verifyOfflineAssets(assets);

  const cdnViolations: string[] = [];
  const filesToScan = [
    assets.htmlPath,
    assets.stylesPath,
    assets.katexCssPath,
    assets.rendererScriptPath,
  ];
  for (const f of filesToScan) {
    if (fs.existsSync(f)) {
      try {
        assertNoCdnReferences(fs.readFileSync(f, 'utf8'), path.relative(projectRoot, f));
      } catch (err) {
        cdnViolations.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  const checksumTargets = [
    path.join(distRoot, 'src', 'shell', 'main.js'),
    assets.htmlPath,
    assets.katexCssPath,
    assets.katexJsPath,
  ];
  const checksums: ReleaseArtifactChecksum[] = [];
  for (const target of checksumTargets) {
    if (fs.existsSync(target)) {
      const { sha256, byteSize } = sha256File(target);
      checksums.push({
        relativePath: path.relative(projectRoot, target).replace(/\\/g, '/'),
        sha256,
        byteSize,
      });
    }
  }

  const licenses = collectThirdPartyLicenses(projectRoot);
  const ok = assetCheck.ok && cdnViolations.length === 0 && checksums.length === checksumTargets.length;

  return {
    ok,
    appVersion: pkg.version,
    offlineAssetsOk: assetCheck.ok,
    katexFontCount: assetCheck.fontCount,
    cdnViolations,
    licenses,
    checksums,
  };
}
