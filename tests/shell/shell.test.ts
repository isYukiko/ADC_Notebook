import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  assertNoCdnReferences,
  buildOfflineCspHeader,
  isAllowedLocalUrl,
  isExternalNetworkUrl,
} from '../../src/shell/offline-policy';
import {
  resolveAssetPaths,
  verifyOfflineAssets,
} from '../../src/shell/local-assets';
import {
  createShellEnvironmentInfo,
  DEFAULT_MOUNT_ELEMENT_ID,
  renderLocalKatexSample,
} from '../../src/shell/mount-point';
import { DesktopSessionController } from '../../src/shell/desktop-session';
import { LocalLibraryStorage } from '../../src/storage';

test('home cover uses the first figure in document order and follows deletion across reopen', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-cover-'));
  const session = await DesktopSessionController.open(dir);
  t.after(async () => {
    await session.shutdown(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await session.createProject('ADC');
  session.createDocument('presim');
  const doc = session.getState().activeDocumentId!;
  const root = session.insertSection({level: 1, parentSectionId: null, titleText: 'ADC'}).state.sections[0]!.id;
  const child = session.insertSection({level: 2, parentSectionId: root, titleText: 'FFT'}).state.sections[1]!.id;
  assert.equal(session.imagePath(doc), null);
  const source = path.join(dir, '波形.png');
  fs.writeFileSync(source, 'nested');
  assert.ok(session.insertImage(child, source).ok);
  fs.writeFileSync(source, 'parent');
  assert.ok(session.insertImage(root, source).ok);
  fs.unlinkSync(source);
  const read = () => fs.readFileSync(session.imagePath(doc)!, 'utf8');
  assert.equal(read(), 'parent');
  assert.ok((await session.saveNow()).ok);
  await session.reopenLibrary();
  assert.equal(read(), 'parent');
  const first = session.getState().sections[0]!.blocks[0]!.id;
  assert.ok(session.deleteBlock(root, first).ok);
  assert.equal(read(), 'nested');
  session.createDocument('postsim');
  assert.equal(session.imagePath(session.getState().activeDocumentId!), null);
  assert.equal(read(), 'nested');
});

test('reopen keeps the active document and original math delimiters', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-reopen-'));
  const session = await DesktopSessionController.open(dir);
  t.after(async () => {
    await session.shutdown(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await session.createProject('A');
  session.createDocument('presim');
  await session.createProject('B');
  session.createDocument('postsim');
  session.createDocument('presim');
  const id = session.insertSection({level: 1, parentSectionId: null, titleText: 'ADC'}).state.sections[0]!.id;
  const raw = 'Gain $ A_0 $ and $$ x_i^2 $$';
  assert.ok(session.insertParagraph(id, raw).ok);
  assert.ok((await session.saveNow()).ok);
  await session.reopenLibrary();
  const section = session.getState().sections[0]!;
  assert.equal(section.id, id);
  assert.equal(section.blocks[0]!.text, raw);
  assert.match(section.blocks[0]!.html!, /katex-display/);
});

test('positioned math insertion and edit can be undone independently', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-math-'));
  const session = await DesktopSessionController.open(dir);
  t.after(async () => {
    await session.shutdown(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await session.createProject('ADC');
  session.createDocument('presim');
  const id = session.insertSection({level: 1, parentSectionId: null, titleText: 'ADC'}).state.sections[0]!.id;
  session.insertParagraph(id, 'end');
  assert.equal(session.insertParagraph(id, 'bad', -1).ok, false);
  const math = session.insertMathBlock(id, 'x', 0).state.sections[0]!.blocks[0]!;
  assert.equal(math.text, '$$x$$');
  assert.equal(session.editMathBlock(math.id, 'y').state.sections[0]!.blocks[0]!.text, '$$y$$');
  assert.equal(session.undo().state.sections[0]!.blocks[0]!.text, '$$x$$');
  assert.deepEqual(session.undo().state.sections[0]!.blocks.map(b => b.text), ['end']);
});

test('offline-policy: allows local file/data/blob URLs and blocks network/CDN URLs', () => {
  assert.equal(isAllowedLocalUrl('file:///D:/ADC_Notebook/dist/index.html'), true);
  assert.equal(isAllowedLocalUrl('data:text/plain;base64,SGVsbG8='), true);
  assert.equal(isAllowedLocalUrl('blob:file:///1234'), true);

  assert.equal(isAllowedLocalUrl('https://cdn.jsdelivr.net/npm/katex/dist/katex.min.js'), false);
  assert.equal(isAllowedLocalUrl('http://localhost:3000'), false);
  assert.equal(isAllowedLocalUrl('//cdn.example.com/app.js'), false);
  assert.equal(isAllowedLocalUrl(''), false);
  assert.equal(isAllowedLocalUrl('not a url'), false);

  assert.equal(isExternalNetworkUrl('https://example.com'), true);
  assert.equal(isExternalNetworkUrl('http://127.0.0.1:8080'), true);
  assert.equal(isExternalNetworkUrl('ws://localhost:9000'), true);
  assert.equal(isExternalNetworkUrl('//unpkg.com/katex'), true);
  assert.equal(isExternalNetworkUrl('file:///C:/app/index.html'), false);
});

test('offline-policy: CSP header disables network connections and remote scripts', () => {
  const csp = buildOfflineCspHeader();
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /default-src 'self' file:/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /object-src 'none'/);
});

test('offline-policy: assertNoCdnReferences accepts local markup and rejects CDN URLs', () => {
  assert.doesNotThrow(() => {
    assertNoCdnReferences('<link rel="stylesheet" href="./assets/katex/katex.min.css">', 'local.html');
  });

  assert.throws(
    () => assertNoCdnReferences('<script src="https://unpkg.com/katex"></script>', 'bad.html'),
    /Offline policy violation/,
  );
  assert.throws(
    () => assertNoCdnReferences('@import url("http://fonts.googleapis.com/css");', 'bad.css'),
    /Offline policy violation/,
  );
  assert.throws(
    () => assertNoCdnReferences('<script src="//cdn.jsdelivr.net/npm/katex"></script>', 'bad2.html'),
    /Offline policy violation/,
  );
});

test('mount-point: renders PRD 5.2 KaTeX samples offline and rejects invalid TeX', () => {
  const inline = renderLocalKatexSample('x_i^2', false);
  assert.match(inline, /class="katex"/);

  const rootFrac = renderLocalKatexSample('\\sqrt{\\frac{kT}{C}}', true);
  assert.match(rootFrac, /class="katex-display"/);

  assert.throws(() => renderLocalKatexSample('\\unknownCommandXYZ{1}', false));
  const env = createShellEnvironmentInfo('win32');
  assert.equal(env.appVersion, JSON.parse(fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8')).version);
  assert.equal(env.mountElementId, DEFAULT_MOUNT_ELEMENT_ID);
});

test('local-assets: verifies built 3-pane UI html and KaTeX assets exist in dist', () => {
  const distRoot = path.resolve(__dirname, '..', '..');
  const assets = resolveAssetPaths(distRoot);
  const check = verifyOfflineAssets(assets);
  assert.equal(check.ok, true, `Missing assets: ${check.missing.join(', ')}`);
  assert.ok(check.fontCount > 0);

  const html = fs.readFileSync(assets.htmlPath, 'utf8');
  assert.ok(html.includes('id="btn-new-project"'));
  assert.ok(html.includes('id="pane-left"'));
  assert.ok(html.includes('id="pane-center"'));
  assert.ok(html.includes('id="pane-right"'));
  assert.ok(html.includes('id="adcn-statusbar"'));
});

test('desktop-session: full presim workflow, project switching saves A before B, and reopen preserves both', async () => {
  const tmpLib = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-desktop-'));
  try {
    const session = await DesktopSessionController.open(tmpLib);
    const pA = await session.createProject('ADC_A');
    assert.equal(pA.ok, true);
    const dA = session.createDocument('presim');
    assert.equal(dA.ok, true);

    const h1 = session.insertSection({ parentSectionId: null, level: 1, titleText: 'INT1' });
    assert.equal(h1.ok, true);
    const h1Id = h1.state.outline[0]!.sectionId;

    const h2 = session.insertSection({ parentSectionId: h1Id, level: 2, titleText: '建立时间 ' });
    assert.equal(h2.ok, true);
    const h2Id = h2.state.outline[1]!.sectionId;

    const mathRes = session.insertInlineMathInTitle(h2Id, 5, 't_s');
    assert.equal(mathRes.ok, true);
    assert.ok(mathRes.state.sections[1]!.titleHtml.includes('katex'));

    session.insertConclusion(h2Id, '初稿结论');
    const concId = session.getState().sections[1]!.blocks[0]!.id;
    session.updateConclusion(concId, '最终结论');

    session.deleteSection(h2Id, false);
    assert.equal(session.getState().outline.length, 1);
    session.undo();
    assert.equal(session.getState().outline.length, 2);

    // Switch to creating ADC_B: must save ADC_A first so both survive!
    const pB = await session.createProject('ADC_B');
    assert.equal(pB.ok, true);
    session.createDocument('presim');
    await session.saveNow();

    const reopened = await session.reopenLibrary();
    assert.equal(reopened.ok, true);
    assert.equal(reopened.state.projects.length, 2);
    await session.shutdown(true);
  } finally {
    fs.rmSync(tmpLib, { recursive: true, force: true });
  }
});

test('desktop-session: Round-3 serialized offset preserves exact order 放大器$A_0$$f_u$', async () => {
  const tmpLib = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-round3-'));
  try {
    const session = await DesktopSessionController.open(tmpLib);
    await session.createProject('ADC_R3');
    session.createDocument('presim');
    session.insertSection({ parentSectionId: null, level: 1, titleText: '放大器' });
    const h1Id = session.getState().outline[0]!.sectionId;

    const r1 = session.insertInlineMathAtSerializedOffset(h1Id, 'title', 3, 'A_0');
    assert.equal(r1.ok, true);
    assert.equal(r1.state.sections[0]!.titleText, '放大器$A_0$');

    // Caret at end of "放大器$A_0$" (serialized offset 8)
    const r2 = session.insertInlineMathAtSerializedOffset(h1Id, 'title', 8, 'f_u');
    assert.equal(r2.ok, true);
    assert.equal(r2.state.sections[0]!.titleText, '放大器$A_0$$f_u$');

    // Caret inside "$A_0$" (serialized offset 5) is safely rejected
    const inside = session.insertInlineMathAtSerializedOffset(h1Id, 'title', 5, 'x');
    assert.equal(inside.ok, false);
    assert.equal(inside.code, 'CURSOR_INSIDE_MATH');

    await session.shutdown(true);
  } finally {
    fs.rmSync(tmpLib, { recursive: true, force: true });
  }
});

test('desktop-session: blocks project switch and shutdown when saveNow fails on read-only library', async () => {
  const tmpLib = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-ro-'));
  const holder = new LocalLibraryStorage(tmpLib, { instanceId: 'active-writer-holder' });
  try {
    // Opening second session on locked library makes it readOnly
    const session = await DesktopSessionController.open(tmpLib);
    assert.equal(session.getState().readOnly, true);

    const pRes = await session.createProject('ADC_RO');
    assert.equal(pRes.ok, true);
    // Mark dirty via createDocument, which schedules autosave on read-only storage
    session.createDocument('presim');

    // Attempting to switch/create another project must fail on saveNow()!
    const blockedSwitch = await session.createProject('ADC_OTHER');
    assert.equal(blockedSwitch.ok, false);

    // Attempting graceful shutdown without force must also block and surface error
    const blockedShutdown = await session.shutdown(false);
    assert.equal(blockedShutdown.ok, false);

    await session.shutdown(true);
  } finally {
    holder.releaseLock();
    fs.rmSync(tmpLib, { recursive: true, force: true });
  }
});

test('desktop-session: Round-2 continuous editing, double inline math, Excel table edit, and tag drop', async () => {
  const tmpLib = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-round2-'));
  try {
    const session = await DesktopSessionController.open(tmpLib);
    await session.createProject('ADC_R2');
    session.createDocument('presim');
    session.insertSection({ parentSectionId: null, level: 1, titleText: 'INT1' });
    const h1Id = session.getState().outline[0]!.sectionId;
    session.insertSection({ parentSectionId: h1Id, level: 2, titleText: '建立时间分析' });
    const h2Id = session.getState().outline[1]!.sectionId;

    // Insert first inline math A_0 at offset 2, then second f_u at plain-text offset 5 (no UTF-16 out-of-bounds!)
    const m1 = session.insertInlineMathInHost(h2Id, 'title', 2, 'A_0');
    assert.equal(m1.ok, true);
    const m2 = session.insertInlineMathInHost(h2Id, 'title', 5, 'f_u');
    assert.equal(m2.ok, true);
    assert.ok(m2.state.sections[1]!.titleText.includes('$A_0$'));
    assert.ok(m2.state.sections[1]!.titleText.includes('$f_u$'));

    // Insert paragraph and edit with Chinese + $...$
    session.insertParagraph(h2Id, '');
    const pId = session.getState().sections[1]!.blocks[0]!.id;
    const pEdit = session.updateBlockInlineText(pId, 'body', '中文正文 $V_{DD}=1.2\\text{ V}$');
    assert.equal(pEdit.ok, true);
    assert.ok(pEdit.state.sections[1]!.blocks[0]!.html.includes('katex'));

    // Paste Excel table and edit a cell
    const tblRes = session.pasteExcelTable(h2Id, 'Corner\tPM\ntt\t62.5\n');
    assert.equal(tblRes.ok, true);
    const tblId = session.getState().sections[1]!.blocks[1]!.id;
    const cellRes = session.updateTableCellText(tblId, 0, 1, '64.0');
    assert.equal(cellRes.ok, true);

    // Drop H3 tag onto H2
    const h3Drop = session.dropTagOnSection('sec-h3', h2Id, 'block_gap');
    assert.equal(h3Drop.ok, true);
    assert.equal(h3Drop.state.outline.length, 3);

    // Delete block blocked while editing text, allowed when not editing, undo restores
    const blockedDel = session.deleteBlock(h2Id, pId, true);
    assert.equal(blockedDel.ok, false);
    const okDel = session.deleteBlock(h2Id, pId, false);
    assert.equal(okDel.ok, true);
    session.undo();

    await session.saveNow();
    const reopened = await session.reopenLibrary();
    assert.equal(reopened.ok, true);
    const blocks = reopened.state.sections[1]!.blocks;
    assert.ok(blocks.some((b) => b.text.includes('中文正文')));
    assert.ok(blocks.some((b) => b.rows?.[0]?.[1]?.text === '64.0'));
    await session.shutdown(true);
  } finally {
    fs.rmSync(tmpLib, { recursive: true, force: true });
  }
});

test('desktop-session: Round-3 serialized offset preserves exact order 放大器$A_0$$f_u$', async () => {
  const tmpLib = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-round3-'));
  try {
    const session = await DesktopSessionController.open(tmpLib);
    await session.createProject('ADC_R3');
    session.createDocument('presim');
    session.insertSection({ parentSectionId: null, level: 1, titleText: '放大器' });
    const h1Id = session.getState().outline[0]!.sectionId;

    const r1 = session.insertInlineMathAtSerializedOffset(h1Id, 'title', 3, 'A_0');
    assert.equal(r1.ok, true);
    assert.equal(r1.state.sections[0]!.titleText, '放大器$A_0$');

    // Caret at end of "放大器$A_0$" (serialized offset 8)
    const r2 = session.insertInlineMathAtSerializedOffset(h1Id, 'title', 8, 'f_u');
    assert.equal(r2.ok, true);
    assert.equal(r2.state.sections[0]!.titleText, '放大器$A_0$$f_u$');

    // Caret inside "$A_0$" (serialized offset 5) is safely rejected
    const inside = session.insertInlineMathAtSerializedOffset(h1Id, 'title', 5, 'x');
    assert.equal(inside.ok, false);
    assert.equal(inside.code, 'CURSOR_INSIDE_MATH');

    await session.shutdown(true);
  } finally {
    fs.rmSync(tmpLib, { recursive: true, force: true });
  }
});

test('approved UI: index, project search and templates survive relaunch without copying body data', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-ui-test-'));
  const session = await DesktopSessionController.open(dir);
  await session.createProject('ADC');
  session.createDocument('presim');
  const created = session.insertSection({level:1,parentSectionId:null,titleText:'建立时间'});
  const id = created.state.sections[0]!.id;
  session.insertParagraph(id,'合成数据 123');
  assert.equal(session.search('合成数据')[0]?.section,id);
  assert.equal(session.saveTemplate('前仿').ok,true);
  assert.ok((await session.shutdown()).ok);
  const reopened = await DesktopSessionController.open(dir);
  try {
    const home = reopened.getState();
    assert.equal(home.layout.activeView,'home');
    assert.equal(home.documents[0]?.first,'建立时间');
    assert.equal(home.documents[0]?.count,1);
    const tpl = reopened.listTemplates()[0]!;
    assert.equal(tpl.name,'前仿');
    const result = reopened.fromTemplate(tpl.id,'新版本');
    assert.ok(result.ok);
    assert.notEqual(result.state.sections[0]?.id,id);
    assert.equal(result.state.sections[0]?.blocks[0]?.text,'');
    assert.equal(reopened.insertParagraph(result.state.sections[0]!.id,'新内容').ok,true);
    assert.equal(reopened.undo().state.sections[0]?.blocks.length,1);
  } finally {
    await reopened.shutdown();
  }
});
