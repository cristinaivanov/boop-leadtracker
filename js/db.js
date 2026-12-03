import { config } from '../config.js';

export const isConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey);

function request(path, options = {}) {
  return fetch(`${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${config.supabaseAnonKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  }).then(async (res) => {
    if (!res.ok) throw new Error(`Database error (${res.status}): ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  });
}

export function fetchScores(game) {
  return request(`scores?select=player,puzzle,total,parts,created_at&game=eq.${game}&order=created_at.asc`);
}

export function saveScore({ player, game, puzzle, total, parts, raw }) {
  return request('scores?on_conflict=game,puzzle,player', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ player, game, puzzle, total, parts, raw }),
  });
}
