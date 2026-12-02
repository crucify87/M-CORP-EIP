import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const source = readFileSync(new URL('../src/evaluations.ts', import.meta.url), 'utf8');
const { requiredScoreKeys, validScores, averageScore } = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const scores = () => Object.fromEntries(requiredScoreKeys.map(key => [key, 3]));

test('all required items must have integer scores from one to five', () => {
  assert.equal(requiredScoreKeys.length, 11);
  assert.equal(validScores(scores()), true);
  for (const key of requiredScoreKeys) {
    const missing = scores(); delete missing[key];
    assert.equal(validScores(missing), false);
    for (const invalid of [0, 6, 1.5, NaN, '3', null]) assert.equal(validScores({...scores(), [key]: invalid}), false);
  }
});
test('leadership is optional and cannot distort the mean when omitted', () => {
  assert.equal(averageScore(scores()), '3.00');
  assert.equal(validScores({...scores(), leadership: 5}), true);
  assert.equal(averageScore({...scores(), leadership: 5}), '3.17');
  assert.equal(validScores({...scores(), leadership: 0}), false);
  assert.equal(validScores({...scores(), invented: 5}), false);
  assert.equal(averageScore({}), '—');
});
