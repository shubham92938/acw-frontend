import test from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, previewCsv } from '../src/workspace/export.js';

test('preview CSV escapes content and spreadsheet formulas', () => {
  assert.equal(csvCell('  =SUM(A1:A2)'), '"\'  =SUM(A1:A2)"');
  assert.equal(csvCell('"quoted", value'), '"""quoted"", value"');
  assert.equal(csvCell('+1'), '"\'+1"');
  assert.match(previewCsv(['Name'], [['Example']]), /PREVIEW ONLY — NOT AN OFFICIAL RECORD/);
});
