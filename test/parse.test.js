import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResult } from '../js/parse.js';

const dec3 = new Date(2026, 11, 3);

test('parses a MapTap result', () => {
  const r = parseResult('www.maptap.gg December 3\n98🔥 91👑 87🎓 75🙂 78😁\nFinal score: 822', dec3);
  assert.equal(r.game, 'maptap');
  assert.equal(r.puzzle, '2026-12-03');
  assert.equal(r.total, 822);
  assert.deepEqual(r.parts.rounds.map((x) => x.score), [98, 91, 87, 75, 78]);
  assert.equal(r.parts.rounds[1].emoji, '👑');
});

test('MapTap date from late December pasted in January belongs to last year', () => {
  const r = parseResult('www.maptap.gg December 31\n1🔥 2🔥 3🔥 4🔥 5🔥\nFinal score: 10', new Date(2027, 0, 1));
  assert.equal(r.puzzle, '2026-12-31');
});

test('MapTap handles emoji with variation selectors', () => {
  const r = parseResult('www.maptap.gg Jan 5\n100❤️ 0😭 55☹️ 70🙂 99🎯\nFinal score: 500', dec3);
  assert.deepEqual(r.parts.rounds.map((x) => x.score), [100, 0, 55, 70, 99]);
});

test('parses a Farflung result', () => {
  const r = parseResult('Farflung #60 · 220/500 km\nUncommon · Miss · Rare · Common · Uncommon\nhttps://farflung.game/s/27sx4g?e=60');
  assert.equal(r.game, 'farflung');
  assert.equal(r.puzzle, '60');
  assert.equal(r.total, 220);
  assert.equal(r.parts.max, 500);
  assert.deepEqual(r.parts.rounds, ['Uncommon', 'Miss', 'Rare', 'Common', 'Uncommon']);
});

test('rejects unrelated text', () => {
  assert.throws(() => parseResult('hello'), /doesn't look like/);
});
