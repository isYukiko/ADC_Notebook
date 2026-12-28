import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { writeWord } from '../../src/print/word';
import { DesktopSessionController } from '../../src/shell/desktop-session';
import { all, child, wordParts, xml } from '../../src/shell/word-package';

test('Word wraps only oversized display equations and keeps editable math and numbering', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-word-wrap-'));
  const session = await DesktopSessionController.open(dir);
  t.after(async () => {
    await session.shutdown(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await session.createProject('Wrap');
  session.createDocument('Equations');
  const section = session.insertSection({parentSectionId: null, level: 1, titleText: 'Test'}).state.sections[0]!.id;
  // About 36 em fits the page until the centered equation needs room for (1.1).
  const fits = 'y=' + Array(22).fill('x').join('+');
  const long = 'y=' + Array(40).fill('x_{1}').join('+');
  const manual = '\\begin{aligned}a&=b\\\\&=c\\end{aligned}';
  session.insertMathBlock(section, fits);
  session.insertMathBlock(section, fits, undefined, true, false);
  session.insertMathBlock(section, manual);
  session.insertParagraph(section, '$$' + fits + '$$\n$' + long + '$\n$$' + long + '$$');
  session.insertConclusion(section, '$$' + long + '$$');

  for (const enabled of [true, false]) {
    const { document, project } = session.getExportSnapshot(enabled)!;
    const dest = path.join(dir, 'output.docx');
    writeWord(document, project, dest, () => null);
    const doc = xml((await wordParts(dest)).get('word/document.xml'));
    const equations = all(doc, 'm:oMath');
    assert.deepEqual(equations.map(n => !!child(n, 'm:eqArr')),
      [false, enabled, true, false, false, enabled, enabled]);
    if (enabled) assert.equal(child(equations[1], 'm:eqArr')!.children.length, 2);
    assert.equal(child(equations[2], 'm:eqArr')!.children.length, 2);
    assert.equal(all(equations[5]!, 'm:sSub').length, 40);
    assert.equal(all(doc, 'w:t').filter(n => n.text === '(1.1)').length, 1);
  }
});
