import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readImportHash, farflungNumber, farflungDate } from '../js/importer.js';
import { bookmarkletHref } from '../js/bookmarklet.js';

const APP = 'https://example.test/leadtracker/';

const dec3Rounds = [[98, 'Geneva, Switzerland', 75], [91, 'Giza, Egypt', 451], [87, 'Agadir, Morocco', 651], [75, 'Ouro Preto, Minas Gerais, Brazil', 1894], [78, 'Yichang, Hubei, China', 1688]];
const maptapHistory = {
  '2026-11-26': { roundData: [97, 85, 89, 76, 78].map((score) => ({ score, cityName: 'Somewhere', distance: 100 })), finalScore: 822 },
  '2026-12-02': { roundData: [90, 57, 11].map((score) => ({ score })), finalScore: 0 },
  '2026-12-03': { roundData: dec3Rounds.map(([score, cityName, distance]) => ({ score, cityName, distance, guessLat: 46.09 })), finalScore: 822 },
};

const farflungLog = (rounds) => JSON.stringify(rounds.map(([t, pts, n = 'Romania', i = 'ROU', p = 'gold-rushes']) => ({ t, pts, n, i, p, lat: 45.2 })));
const farflungStorage = {
  'farflung:record:v1:abc:log:2026-12-03': farflungLog([
    ['traveller', 55, 'United States', 'USA', 'rainbow-mountains'],
    ['lost', 0, 'Brazil', 'BRA', 'weekend-friday-saturday'],
    ['wayfarer', 70, 'Russia', 'RUS', 'overwatch-hero-origins'],
    ['tourist', 40, 'United Kingdom', 'GBR', 'newspapers-founded-before-eighteen-hundred'],
    ['traveller', 55, 'Jordan', 'JOR', 'name-contains-j'],
  ]),
  'farflung:record:v1:abc:log:2026-12-02': farflungLog([['uncharted', 85], ['uncharted', 85], ['uncharted', 85], ['traveller', 55], ['uncharted', 85]]),
  'farflung:record:v1:abc:passport': '{}',
  'farflung:inbox-read': '{}',
};

function runBookmarklet(hostname, storage) {
  const opened = [];
  const alerts = [];
  const context = {
    location: { hostname, assign: (u) => opened.push(u) },
    localStorage: {
      getItem: (k) => storage[k] ?? null,
      key: (i) => Object.keys(storage)[i],
      get length() { return Object.keys(storage).length; },
    },
    window: { open: (u) => { opened.push(u); return {}; } },
    alert: (m) => alerts.push(m),
  };
  Object.keys(storage).forEach((k) => { context.localStorage[k] = storage[k]; });
  vm.runInNewContext(decodeURIComponent(bookmarkletHref(APP).slice('javascript:'.length)), context);
  return { opened, alerts };
}

test('Farflung puzzle numbers count from 2026-10-05', () => {
  assert.equal(farflungNumber('2026-10-05'), 1);
  assert.equal(farflungNumber('2026-12-03'), 60);
  assert.equal(farflungDate('60'), '2026-12-03');
  assert.equal(farflungDate(1), '2026-10-05');
});

test('bookmarklet on maptap.gg sends finished days to the app', () => {
  const { opened } = runBookmarklet('www.maptap.gg', { maptap_history: JSON.stringify(maptapHistory) });
  assert.equal(opened.length, 1);
  assert.ok(opened[0].startsWith(`${APP}#import=`));
  const { game, results } = readImportHash(opened[0].slice(APP.length));
  assert.equal(game, 'maptap');
  assert.deepEqual(results.map((r) => [r.puzzle, r.total]), [['2026-11-26', 822], ['2026-12-03', 822]]);
  assert.deepEqual(results[1].parts.rounds.map((r) => r.score), [98, 91, 87, 75, 78]);
  assert.deepEqual(results[1].parts.cities, dec3Rounds.map(([, city]) => city));
  assert.ok(!opened[0].includes('46.09') && !opened[0].includes('1894'), 'only scores and cities leave the game site');
});

test('bookmarklet on farflung.game sends logs that match the share text', () => {
  const { opened } = runBookmarklet('farflung.game', farflungStorage);
  const { game, results } = readImportHash(opened[0].slice(APP.length));
  assert.equal(game, 'farflung');
  const dec3 = results.find((r) => r.puzzle === '60');
  assert.equal(dec3.total, 220);
  assert.deepEqual(dec3.parts.rounds, ['Uncommon', 'Miss', 'Rare', 'Common', 'Uncommon']);
  assert.equal(results.find((r) => r.puzzle === '59').total, 395);
  assert.deepEqual(dec3.parts.countries, ['United States', 'Brazil', 'Russia', 'United Kingdom', 'Jordan']);
  assert.deepEqual(dec3.parts.codes, ['USA', 'BRA', 'RUS', 'GBR', 'JOR']);
  assert.equal(dec3.parts.prompts[0], 'rainbow-mountains');
});

test('links from older bookmarks still import, just without places', () => {
  const maptap = readImportHash(`#import=${encodeURIComponent(JSON.stringify({ g: 'maptap', v: [['2026-12-03', [98, 91, 87, 75, 78], 822]] }))}`);
  assert.equal(maptap.results[0].total, 822);
  assert.equal(maptap.results[0].parts.cities, undefined);
  const farflung = readImportHash(`#import=${encodeURIComponent(JSON.stringify({ g: 'farflung', v: [['2026-12-03', [['traveller', 55], ['lost', 0], ['wayfarer', 70], ['tourist', 40], ['traveller', 55]]]] }))}`);
  assert.equal(farflung.results[0].total, 220);
  assert.equal(farflung.results[0].parts.countries, undefined);
});

test('a round without a country keeps the other rounds\' places', () => {
  const v = [['2026-12-03', [['traveller', 55, 'Jordan', 'JOR', 'a'], ['lost', 0, null, null, 'b'], ['lost', 0, 'Peru', 'PER', 'c'], ['lost', 0, 'Chad', 'TCD', 'd'], ['lost', 0, 'Mali', 'MLI', 'e']]]];
  const { results } = readImportHash(`#import=${encodeURIComponent(JSON.stringify({ g: 'farflung', v }))}`);
  assert.deepEqual(results[0].parts.countries, ['Jordan', null, 'Peru', 'Chad', 'Mali']);
});

test('bookmarklet elsewhere explains where to use it', () => {
  const { opened, alerts } = runBookmarklet('example.com', {});
  assert.equal(opened.length, 0);
  assert.match(alerts[0], /maptap\.gg or farflung\.game/);
});

test('import rejects malformed rows instead of saving them', () => {
  const hash = `#import=${encodeURIComponent(JSON.stringify({ g: 'farflung', v: [['2026-12-03', [['bogus', 999]]], ['2026-09-01', []]] }))}`;
  assert.deepEqual(readImportHash(hash).results, []);
  assert.equal(readImportHash('#something-else'), null);
  assert.throws(() => readImportHash('#import=%E0%A4%A'), /damaged/);
});
