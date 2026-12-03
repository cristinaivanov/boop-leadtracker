export const GAMES = {
  maptap: { label: 'MapTap', url: 'https://www.maptap.gg' },
  farflung: { label: 'Farflung', url: 'https://farflung.game' },
};

export const FARFLUNG_TIERS = ['Miss', 'Common', 'Uncommon', 'Rare', 'Elusive', 'Farflung'];

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export function parseResult(text, now = new Date()) {
  if (!text || !text.trim()) throw new Error('Paste your result first.');
  if (/maptap\.gg/i.test(text)) return parseMaptap(text, now);
  if (/farflung/i.test(text)) return parseFarflung(text);
  throw new Error("That doesn't look like a MapTap or Farflung result.");
}

function parseMaptap(text, now) {
  const dateMatch = text.match(/maptap\.gg\s+([A-Za-z]+)\s+(\d{1,2})/i);
  if (!dateMatch) throw new Error("Couldn't find the date in the MapTap result.");
  const month = MONTHS.findIndex((m) => m.startsWith(dateMatch[1].toLowerCase().slice(0, 3)));
  if (month < 0) throw new Error(`Unknown month "${dateMatch[1]}".`);
  const day = Number(dateMatch[2]);

  const rounds = [...text.matchAll(/(\d{1,3})(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*)/gu)]
    .map((m) => ({ score: Number(m[1]), emoji: m[2] }));
  if (rounds.length !== 5) throw new Error(`Expected 5 MapTap rounds, found ${rounds.length}.`);

  const finalMatch = text.match(/Final score:\s*(\d+)/i);
  if (!finalMatch) throw new Error("Couldn't find the final score in the MapTap result.");

  return {
    game: 'maptap',
    puzzle: isoDate(inferYear(month, day, now), month, day),
    total: Number(finalMatch[1]),
    parts: { rounds },
  };
}

// The share text has no year, so a date more than two days ahead must belong to last year (e.g. a Dec 31 result pasted on Jan 1).
function inferYear(month, day, now) {
  const year = now.getFullYear();
  const candidate = new Date(year, month, day);
  const twoDaysAhead = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
  return candidate > twoDaysAhead ? year - 1 : year;
}

function isoDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseFarflung(text) {
  const header = text.match(/Farflung\s*#\s*(\d+)\D*?(\d+)\s*\/\s*(\d+)\s*km/i);
  if (!header) throw new Error("Couldn't find the puzzle number and distance in the Farflung result.");

  const tierPattern = new RegExp(`^\\s*(${FARFLUNG_TIERS.join('|')})(\\s*·\\s*(${FARFLUNG_TIERS.join('|')}))*\\s*$`, 'im');
  const tierLine = text.match(tierPattern);
  if (!tierLine) throw new Error("Couldn't find the round results line in the Farflung result.");
  const rounds = tierLine[0].split('·').map((t) => canonicalTier(t.trim()));
  if (rounds.length !== 5) throw new Error(`Expected 5 Farflung rounds, found ${rounds.length}.`);

  return {
    game: 'farflung',
    puzzle: header[1],
    total: Number(header[2]),
    parts: { rounds, max: Number(header[3]) },
  };
}

function canonicalTier(tier) {
  return FARFLUNG_TIERS.find((t) => t.toLowerCase() === tier.toLowerCase());
}
