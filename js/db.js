import { config } from '../config.js';

export const isConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey);

function request(path, options = {}) {
  return fetch(`${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: config.supabaseAnonKey,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  }).then(async (res) => {
    const body = await res.text();
    if (!res.ok) throw new Error(`Database error (${res.status}): ${body}`);
    return body ? JSON.parse(body) : null;
  });
}

export function fetchScores(game) {
  return request(`scores?select=player,puzzle,total,parts,created_at&game=eq.${game}&order=created_at.asc`);
}

export async function fetchScore(game, puzzle, player) {
  const q = new URLSearchParams({ select: 'total,parts', game: `eq.${game}`, puzzle: `eq.${puzzle}`, player: `eq.${player}` });
  const rows = await request(`scores?${q}`);
  return rows[0] ?? null;
}

export function saveScores(rows) {
  return request('scores?on_conflict=game,puzzle,player', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows.map(({ player, game, puzzle, total, parts, raw = null }) => ({ player, game, puzzle, total, parts, raw }))),
  });
}
