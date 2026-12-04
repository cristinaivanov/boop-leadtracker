const FARFLUNG_TIER_NAMES = {
  lost: 'Miss',
  tourist: 'Common',
  traveller: 'Uncommon',
  wayfarer: 'Rare',
  uncharted: 'Elusive',
  farflung: 'Farflung',
};
// Farflung's own code switched to the current 500 km scale on this date and counts puzzle #1 from it.
const FARFLUNG_EPOCH = '2026-10-05';
const FARFLUNG_MAX_KM = 500;
const DAY_MS = 86400000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

export function farflungNumber(isoDate) {
  const utc = (d) => Date.UTC(...d.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)));
  return Math.round((utc(isoDate) - utc(FARFLUNG_EPOCH)) / DAY_MS) + 1;
}

export function farflungDate(number) {
  const [y, m, d] = FARFLUNG_EPOCH.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + (Number(number) - 1) * DAY_MS).toISOString().slice(0, 10);
}

export function readImportHash(hash) {
  const match = hash.match(/^#import=(.+)$/);
  if (!match) return null;
  let payload;
  try {
    payload = JSON.parse(decodeURIComponent(match[1]));
  } catch {
    throw new Error("The import link is damaged. Tap the bookmark again on the game's site.");
  }
  if (payload?.g === 'maptap') return { game: 'maptap', results: maptapResults(payload.v) };
  if (payload?.g === 'farflung') return { game: 'farflung', results: farflungResults(payload.v) };
  throw new Error('The import link is for an unknown game.');
}

const isLabel = (s) => typeof s === 'string' && s.length > 0 && s.length <= 100;

// Older bookmarks send bare scores (MapTap) or [tier, km] (Farflung) without place details, and a timed-out round can lack one.
function detailsOrNone(values, isValid) {
  const cleaned = values.map((v) => (isValid(v) ? v : null));
  return cleaned.some((v) => v !== null) ? cleaned : undefined;
}

function maptapResults(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .map(([date, rounds, final]) => [date, Array.isArray(rounds) ? rounds.map((r) => (Array.isArray(r) ? r : [r])) : null, final])
    .filter(([date, rounds, final]) => ISO_DATE.test(date)
      && rounds?.length === 5 && rounds.every(([score]) => isInt(score, 0, 100))
      && isInt(final, 1, 100000))
    .map(([date, rounds, final]) => ({
      game: 'maptap',
      puzzle: date,
      total: final,
      parts: {
        rounds: rounds.map(([score]) => ({ score })),
        cities: detailsOrNone(rounds.map(([, city]) => city), isLabel),
      },
    }));
}

function farflungResults(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter(([date, rounds]) => ISO_DATE.test(date) && date >= FARFLUNG_EPOCH
      && Array.isArray(rounds) && rounds.length === 5
      && rounds.every((r) => Array.isArray(r) && Object.hasOwn(FARFLUNG_TIER_NAMES, r[0]) && isInt(r[1], 0, 100)))
    .map(([date, rounds]) => ({
      game: 'farflung',
      puzzle: String(farflungNumber(date)),
      total: rounds.reduce((sum, [, km]) => sum + km, 0),
      parts: {
        rounds: rounds.map(([tier]) => FARFLUNG_TIER_NAMES[tier]),
        max: FARFLUNG_MAX_KM,
        countries: detailsOrNone(rounds.map(([, , country]) => country), isLabel),
        codes: detailsOrNone(rounds.map(([, , , code]) => code), (c) => typeof c === 'string' && /^[A-Z]{3}$/.test(c)),
        prompts: detailsOrNone(rounds.map(([, , , , prompt]) => prompt), (p) => typeof p === 'string' && /^[a-z0-9-]{1,100}$/.test(p)),
      },
    }));
}
