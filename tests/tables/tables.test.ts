import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { BlockId } from '../../src/contracts';
import {
  createTableBlockFromTsv,
  parseExcelClipboardTsv,
  renderTableForPrint,
  updateTableCell, editTableCells,
} from '../../src/tables';

test('tables: parses PRD 26 Excel TSV fixture with multiline Chinese cell and empty cells', () => {
  const tsvPath = path.resolve(
    __dirname,
    '..',
    '..',
    '..',
    'src',
    'fixtures',
    'scenarios',
    'prd_26_excel_paste.tsv',
  );
  const raw = fs.readFileSync(tsvPath, 'utf8');
  const rows = parseExcelClipboardTsv(raw);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], ['Corner', 'Temp(C)', 'PM(deg)', 'Note']);
  assert.equal(rows[2]![2], '');
  assert.equal(rows[3]![3], 'PM 低于 60\n需复测 INT1');

  const created = createTableBlockFromTsv(raw, { blockId: 'blk-tbl-01' as BlockId });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.block.rows.length, 3);
  const edited = updateTableCell(created.block, 1, 2, '61.2');
  assert.equal(edited.rows[1]![2]?.text, '61.2');

  const html = renderTableForPrint(edited);
  assert.ok(html.includes('<br />'));
  assert.ok(html.includes('61.2'));
});

test('tables: handles trailing empty column, escaped quotes, single column, and empty input', () => {
  const trailing = parseExcelClipboardTsv('A\tB\t\n1\t"he""llo"\t\n');
  assert.deepEqual(trailing, [
    ['A', 'B', ''],
    ['1', 'he"llo', ''],
  ]);

  const singleCol = parseExcelClipboardTsv('Item\nVdd\nVss\n');
  assert.deepEqual(singleCol, [['Item'], ['Vdd'], ['Vss']]);

  const emptyRes = createTableBlockFromTsv('', { blockId: 'blk-empty' as BlockId });
  assert.equal(emptyRes.ok, false);
});

test('tables: malformed TSV with unclosed quote or stray trailing chars falls back losslessly', () => {
  const unclosed = parseExcelClipboardTsv('A\tB\r\n"未闭合\t2\r\n3\t4\r\n');
  assert.deepEqual(unclosed, [
    ['A', 'B'],
    ['"未闭合', '2'],
    ['3', '4'],
  ]);

  const strayAfterClose = parseExcelClipboardTsv('H1\tH2\n"abc"def\t10\n');
  assert.deepEqual(strayAfterClose, [
    ['H1', 'H2'],
    ['"abc"def', '10'],
  ]);
});

test('batch editing shares untouched rows and cells and increments the table revision once',()=>{
  const created = createTableBlockFromTsv('A\tB\tC\n1\t2\t3\n4\t5\t6',{blockId:'grid' as BlockId});
  assert.ok(created.ok);
  const {block}=created;
  const edits=[{row:-1,col:0,text:'H'},{row:0,col:0,text:'X'},{row:0,col:1,text:'Y'}];
  const updated=editTableCells(block,edits)!;
  assert.equal(updated.revision,block.revision+1);
  assert.equal(updated.headers[0],'H');
  assert.deepEqual(updated.rows[0]!.map(c=>c.text),['X','Y','3']);
  assert.equal(updated.rows[1],block.rows[1]);
  assert.equal(updated.rows[0]![2],block.rows[0]![2]);
  assert.equal(editTableCells(block,[...edits,{row:5,col:1,text:'bad'}]),undefined);
  assert.equal(block.headers[0],'A');
  assert.equal(block.rows[0]![0]!.text,'1');
});
