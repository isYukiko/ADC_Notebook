import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CONTRACT_CHANGELOG,
  CONTRACT_SCHEMA_VERSION,
  computeSectionNumbers,
  deserializeProject,
  isSurrogateBoundarySafe,
  moveSection,
  serializeProject,
  validateInlinePoint,
  validateProject,
  type InlineNode,
  type Project,
  type RichTextField,
} from '../../src/contracts/index.js';
import { createSyntheticProject } from './fixtures.js';

test('contract version and changelog are defined', () => {
  assert.equal(CONTRACT_SCHEMA_VERSION, '1.0.0');
  assert.ok(CONTRACT_CHANGELOG.length > 0);
});

test('serialization round-trip preserves Chinese, inline math, conclusions, and duplicate filenames', () => {
  const project = createSyntheticProject();
  const validation = validateProject(project);
  assert.equal(validation.valid, true, JSON.stringify(validation.issues));

  const json = serializeProject(project);
  const restored = deserializeProject(json);
  assert.equal(restored.ok, true);
  if (!restored.ok) {
    return;
  }

  assert.deepEqual(restored.project, project);
  const doc = restored.project.documents['doc-presim']!;
  assert.equal(doc.sections['sec-02']!.title[1]!.kind, 'math');
  assert.equal(doc.blocks['blk-conc-01']!.kind, 'conclusion');
  assert.equal(restored.project.files['file-calc-py-1']!.displayName, 'calc.py');
  assert.equal(restored.project.files['file-calc-py-2']!.displayName, 'calc.py');
  assert.notEqual(
    restored.project.files['file-calc-py-1']!.originalPath,
    restored.project.files['file-calc-py-2']!.originalPath,
  );
});

test('computeSectionNumbers and moveSection preserve stable IDs and update numbering', () => {
  const project = createSyntheticProject();
  const doc = project.documents['doc-presim']!;

  const beforeNums = computeSectionNumbers(doc);
  assert.deepEqual(beforeNums, {
    'sec-01': '1',
    'sec-02': '2',
    'sec-02-01': '2.1',
  });

  // Move sec-02 before sec-01
  const moved = moveSection(doc, 'sec-02', null, 0);
  assert.equal(moved.ok, true);
  if (!moved.ok) {
    return;
  }

  assert.equal(moved.document.sections['sec-02']!.id, 'sec-02');
  assert.equal(moved.document.sections['sec-02-01']!.id, 'sec-02-01');
  const afterNums = computeSectionNumbers(moved.document);
  assert.deepEqual(afterNums, {
    'sec-02': '1',
    'sec-02-01': '1.1',
    'sec-01': '2',
  });
});

test('moveSection rejects moving a section into itself or its descendant', () => {
  const project = createSyntheticProject();
  const doc = project.documents['doc-presim']!;

  const selfMove = moveSection(doc, 'sec-02', 'sec-02', 0);
  assert.equal(selfMove.ok, false);
  if (!selfMove.ok) {
    assert.equal(selfMove.code, 'TREE_CYCLE');
  }

  const descMove = moveSection(doc, 'sec-02', 'sec-02-01', 0);
  assert.equal(descMove.ok, false);
  if (!descMove.ok) {
    assert.equal(descMove.code, 'TREE_CYCLE');
  }
});

test('validateProject rejects duplicate IDs, tree cycles, and block math in titles', () => {
  const base = createSyntheticProject();

  // 1. Duplicate ID (block reuses section ID)
  const dupProject: Project = {
    ...base,
    documents: {
      'doc-presim': {
        ...base.documents['doc-presim']!,
        blocks: {
          ...base.documents['doc-presim']!.blocks,
          'sec-01': {
            ...base.documents['doc-presim']!.blocks['blk-para-01']!,
            id: 'sec-01',
          },
        },
      },
    },
  };
  const dupRes = validateProject(dupProject);
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.issues.some((i) => i.code === 'DUPLICATE_ID'));

  // 2. Tree cycle
  const cycleProject: Project = {
    ...base,
    documents: {
      'doc-presim': {
        ...base.documents['doc-presim']!,
        sections: {
          ...base.documents['doc-presim']!.sections,
          'sec-02-01': {
            ...base.documents['doc-presim']!.sections['sec-02-01']!,
            childSectionIds: ['sec-02'],
          },
        },
      },
    },
  };
  const cycleRes = validateProject(cycleProject);
  assert.equal(cycleRes.valid, false);
  assert.ok(cycleRes.issues.some((i) => i.code === 'TREE_CYCLE'));

  // 3. Block-level math in section title
  const invalidTitleMath = { kind: 'math', tex: 'A_0', display: true } as unknown as InlineNode;
  const titleMathProject: Project = {
    ...base,
    documents: {
      'doc-presim': {
        ...base.documents['doc-presim']!,
        sections: {
          ...base.documents['doc-presim']!.sections,
          'sec-01': {
            ...base.documents['doc-presim']!.sections['sec-01']!,
            title: [invalidTitleMath],
          },
        },
      },
    },
  };
  const titleRes = validateProject(titleMathProject);
  assert.equal(titleRes.valid, false);
  assert.ok(titleRes.issues.some((i) => i.code === 'BLOCK_MATH_IN_TITLE'));
});

test('UTF-16 surrogate pair boundary check rejects splitting surrogate pairs', () => {
  // '𠮷' is U+20BB7, encoded as 2 UTF-16 code units (\uD842\uDFB7).
  const text = '增益𠮷测试';
  assert.equal(isSurrogateBoundarySafe(text, 2), true);
  assert.equal(isSurrogateBoundarySafe(text, 3), false);
  assert.equal(isSurrogateBoundarySafe(text, 4), true);

  const field: RichTextField = {
    hostId: 'blk-para-01',
    field: 'body',
    nodes: [{ kind: 'text', text }],
  };

  const okRes = validateInlinePoint(field, {
    hostId: 'blk-para-01',
    field: 'body',
    nodeIndex: 0,
    utf16Offset: 4,
  });
  assert.equal(okRes.valid, true);

  const badRes = validateInlinePoint(field, {
    hostId: 'blk-para-01',
    field: 'body',
    nodeIndex: 0,
    utf16Offset: 3,
  });
  assert.equal(badRes.valid, false);
  assert.equal(badRes.issues[0]?.code, 'INVALID_UTF16_OFFSET');
});

test('malformed project JSON and inconsistent document order fail safely', () => {
  const project = createSyntheticProject();
  for (const data of [{}, [], { ...project, documents: { broken: null } },
    { ...project, documentOrder: [] },
    { ...project, documentOrder: [...project.documentOrder, ...project.documentOrder] }]) {
    assert.equal(deserializeProject(JSON.stringify(data)).ok, false);
  }
});

test('shared math service round-trips PRD 26 synthetic samples and renders offline', async () => {
  const { mathService } = await import('../../src/math/index.js');
  const { readFileSync } = await import('node:fs');
  const fixture = JSON.parse(readFileSync('src/fixtures/scenarios/prd_26_math_and_excel.json', 'utf8'));
  assert.ok(fixture.mathSamples.length >= 4);
  for (const sample of fixture.mathSamples) {
    const result = mathService.tokenize(sample.source, 'body');
    assert.deepEqual(result.errors, []);
    assert.equal(result.nodes.length, 1);
    const node = result.nodes[0];
    assert.ok(node?.kind === 'math');
    assert.equal(node.tex, sample.tex);
    assert.equal(node.display, sample.display);
    assert.equal(mathService.serialize(result.nodes), sample.source);
    assert.equal(mathService.render(node.tex, node.display).ok, true);
  }
});

test('invalid formulas keep delimiters and whitespace in the escaped preview', async () => {
  const { mathService, renderNodes } = await import('../../src/math/index.js');
  const source = '中文 $ \\badcmd{<x>} $';
  const preview = renderNodes(mathService.tokenize(source, 'body').nodes);
  assert.equal(preview.errors.length, 1);
  assert.equal(preview.html, '中文 $ \\badcmd{&lt;x&gt;} $');
});
