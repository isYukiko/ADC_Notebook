import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DesktopSessionController } from './desktop-session';
import { resolveAssetPaths, verifyOfflineAssets } from './local-assets';
import { isAllowedLocalUrl, isExternalNetworkUrl } from './offline-policy';

async function runSmokeCheck(): Promise<void> {
  const distRoot = path.resolve(__dirname, '..', '..');
  const assets = resolveAssetPaths(distRoot);
  const assetCheck = verifyOfflineAssets(assets);
  if (!assetCheck.ok) {
    throw new Error(`Missing offline assets: ${assetCheck.missing.join(', ')}`);
  }

  const html = fs.readFileSync(assets.htmlPath, 'utf8');
  for (const requiredId of [
    'adcn-app-root',
    'select-project',
    'btn-new-project',
    'doc-tag-list',
    'pane-left',
    'pane-center',
    'pane-right',
    'adcn-statusbar',
  ]) {
    if (!html.includes(requiredId)) {
      throw new Error(`Renderer HTML missing required 3-pane UI element: #${requiredId}`);
    }
  }

  if (isAllowedLocalUrl('https://cdn.jsdelivr.net/npm/katex/dist/katex.min.js')) {
    throw new Error('Offline policy failed: allowed external CDN URL');
  }
  if (!isExternalNetworkUrl('https://example.com')) {
    throw new Error('Offline policy failed: did not flag external HTTPS URL');
  }

  const tmpLib = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-shell-smoke-'));
  try {
    const session = await DesktopSessionController.open(tmpLib);
    await session.createProject('ADC_A');
    session.createDocument('presim');
    session.insertSection({ parentSectionId: null, level: 1, titleText: 'INT1' });
    const h1Id = session.getState().outline[0]?.sectionId;
    if (!h1Id) {
      throw new Error('Failed to create H1 section');
    }
    session.insertSection({ parentSectionId: h1Id, level: 2, titleText: '建立时间 ' });
    const h2Id = session.getState().outline[1]?.sectionId;
    if (!h2Id) {
      throw new Error('Failed to create H2 section');
    }
    const mathRes = session.insertInlineMathInTitle(h2Id, 5, 't_s');
    if (!mathRes.ok) {
      throw new Error(`Inline math failed: ${mathRes.message}`);
    }
    session.insertConclusion(h2Id, '初稿结论');
    const concId = session.getState().sections[1]?.blocks[0]?.id;
    if (!concId) {
      throw new Error('Conclusion block missing');
    }
    session.updateConclusion(concId, '建立时间满足 12-bit 指标');

    // Delete & Undo
    session.deleteSection(h2Id, false);
    session.undo();

    // Switch to new project ADC_B (must save ADC_A first)
    await session.createProject('ADC_B');
    session.createDocument('presim');
    await session.saveNow();
    await session.reopenLibrary();

    const finalState = session.getState();
    if (finalState.projects.length !== 2) {
      throw new Error(`Expected 2 persisted projects after reopen, got ${finalState.projects.length}`);
    }
    await session.shutdown(true);

    console.log(
      JSON.stringify(
        {
          status: 'ok',
          projectsPersisted: finalState.projects.length,
          fontCount: assetCheck.fontCount,
          threePaneUiVerified: true,
        },
        null,
        2,
      ),
    );
  } finally {
    fs.rmSync(tmpLib, { recursive: true, force: true });
  }
}

void runSmokeCheck().catch((err) => {
  console.error(err);
  process.exit(1);
});
