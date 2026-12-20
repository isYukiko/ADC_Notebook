import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { runReleaseAudit } from '../../src/release';

test('release: offline audit passes with zero CDN violations, valid checksums, and license list', () => {
  const projectRoot = path.resolve(__dirname, '..', '..', '..');
  const report = runReleaseAudit(projectRoot);
  assert.equal(report.ok, true, `Violations: ${report.cdnViolations.join('; ')}`);
  assert.equal(report.offlineAssetsOk, true);
  assert.ok(report.katexFontCount > 0);
  assert.equal(report.cdnViolations.length, 0);
  assert.ok(report.licenses.some((l) => l.name === 'katex'));
  assert.ok(report.checksums.length >= 4);
});
