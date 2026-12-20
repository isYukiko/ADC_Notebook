import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { BlockId, SimulationBlock } from '../../src/contracts';
import {
  cloneSimulationSetup,
  evaluatePvtMetric,
  summarizeVerificationItems,
} from '../../src/simulation';

test('simulation: evaluates PRD 20 PVT cases (58->FAIL, 60->PASS, bad unit->ERROR, blank->unchecked)', () => {
  const fixturePath = path.resolve(
    __dirname,
    '..',
    '..',
    '..',
    'src',
    'fixtures',
    'scenarios',
    'prd_20_pvt_expected.json',
  );
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as {
    cases: Array<{
      id: string;
      parameter: string;
      lowerLimit: number | null;
      upperLimit: number | null;
      limitUnit: string;
      resultValue: number | string | null;
      resultUnit: string;
      expectedStatus: string;
      expectedMargin: number | null;
    }>;
  };

  for (const c of fixture.cases) {
    const res = evaluatePvtMetric({
      parameter: c.parameter,
      lowerLimit: c.lowerLimit === null ? undefined : String(c.lowerLimit),
      upperLimit: c.upperLimit === null ? undefined : String(c.upperLimit),
      unit: c.resultUnit ?? '',
      expectedUnit: c.limitUnit,
      rawValue: c.resultValue === null ? '' : String(c.resultValue),
      corner: 'tt',
    });
    const expectedStatus = c.expectedStatus === '未检查' ? 'unchecked' : c.expectedStatus;
    assert.equal(res.status, expectedStatus, `Failed case ${c.id}`);
    if (c.expectedMargin !== null && c.expectedMargin !== undefined) {
      assert.equal(res.margin, c.expectedMargin, `Failed margin ${c.id}`);
    }
  }
});

test('simulation: deduplicates repeated refs and never marks all-NA as PASS', () => {
  const dedup = summarizeVerificationItems([
    { id: 'm1', status: 'FAIL', stage: 'draft' },
    { id: 'm1', status: 'FAIL', stage: 'draft', isDuplicateRef: true },
    { id: 'm2', status: 'PASS', stage: 'reviewed' },
  ]);
  assert.equal(dedup.badge, 'FAIL');
  assert.equal(dedup.counts.FAIL, 1);
  assert.equal(dedup.counts.PASS, 1);

  const allNa = summarizeVerificationItems([
    { id: 'm3', status: 'N/A', stage: 'reviewed' },
    { id: 'm4', status: 'PASS', stage: 'deprecated' },
  ]);
  assert.equal(allNa.badge, 'NO_VALID_ITEMS');
  assert.equal(allNa.displayText, '暂无验证项');
});

test('simulation: cloneSimulationSetup clears history and conclusion for new run', () => {
  const ts = '2026-12-15T00:00:00.000Z';
  const sim: SimulationBlock = {
    id: 'blk-sim-1' as BlockId,
    kind: 'simulation',
    revision: 2,
    name: 'Tran_Settling',
    circuitRevision: 'R05',
    history: 'H017',
    fileRefs: [],
    conclusion: [{ kind: 'text', text: '旧结论' }],
    tags: { labels: ['INT1'], important: false, stage: 'reviewed' },
    createdAt: ts,
    updatedAt: ts,
  };
  const cloned = cloneSimulationSetup(sim, 'blk-sim-2' as BlockId, 'R06');
  assert.equal(cloned.history, undefined);
  assert.deepEqual(cloned.conclusion, []);
  assert.equal(cloned.circuitRevision, 'R06');
  assert.equal(cloned.tags.stage, 'draft');
});
