import { parseResult, GAMES } from './parse.js';
import { fetchScores, saveScore, isConfigured } from './db.js';

const PLAYER_KEY = 'leadtracker.player';
const GAME_KEY = 'leadtracker.game';

const TIER_SHORT = { Miss: '✗', Common: 'Com', Uncommon: 'Unc', Rare: 'Rare', Elusive: 'Elus', Farflung: 'FF' };

const state = {
  player: localStorage.getItem(PLAYER_KEY) || '',
  game: localStorage.getItem(GAME_KEY) || 'maptap',
  view: 'day',
  puzzle: null,
  scores: [],
  loading: false,
  error: '',
};

const $ = (sel) => document.querySelector(sel);

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function sameName(a, b) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function puzzlesFor(scores, game) {
  const unique = [...new Set(scores.map((s) => s.puzzle))];
  return game === 'farflung' ? unique.sort((a, b) => Number(a) - Number(b)) : unique.sort();
}

function puzzleLabel(game, puzzle) {
  if (game === 'farflung') return `#${puzzle}`;
  const [y, m, d] = puzzle.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function withRanks(rows, key) {
  const sorted = [...rows].sort((a, b) => b[key] - a[key]);
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || sorted[i - 1][key] !== row[key]) rank = i + 1;
    return { ...row, rank };
  });
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  return groups;
}

function rankCell(rank) {
  return ['🥇', '🥈', '🥉'][rank - 1] || rank;
}

function roundCells(game, parts) {
  return (parts.rounds || []).map((r) => {
    if (game === 'maptap') return `<td class="num round">${r.score}<span class="emoji">${escapeHtml(r.emoji)}</span></td>`;
    return `<td class="round"><span class="tier tier-${r.toLowerCase()}" title="${r}">${TIER_SHORT[r] || escapeHtml(r)}</span></td>`;
  }).join('');
}

function renderDay() {
  const rows = withRanks(state.scores.filter((s) => s.puzzle === state.puzzle), 'total');
  if (!rows.length) return '<p class="empty">No scores yet. Paste yours above!</p>';
  const roundHeaders = [1, 2, 3, 4, 5].map((n) => `<th class="round">R${n}</th>`).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th class="rank">#</th><th class="player">Player</th>${roundHeaders}<th class="num total">Total</th></tr></thead>
    <tbody>${rows.map((r) => `
      <tr class="${sameName(r.player, state.player) ? 'me' : ''}">
        <td class="rank">${rankCell(r.rank)}</td>
        <td class="player">${escapeHtml(r.player)}</td>
        ${roundCells(state.game, r.parts)}
        <td class="num total">${r.total}${r.parts.max ? `<span class="max">/${r.parts.max}</span>` : ''}</td>
      </tr>`).join('')}
    </tbody></table></div>`;
}

function renderAllTime() {
  const byPuzzle = groupBy(state.scores, (s) => s.puzzle);
  const winners = new Set();
  for (const rows of byPuzzle.values()) {
    const best = Math.max(...rows.map((r) => r.total));
    rows.filter((r) => r.total === best).forEach((r) => winners.add(`${r.puzzle}|${r.player.toLowerCase()}`));
  }
  const byPlayer = groupBy(state.scores, (s) => s.player.trim().toLowerCase());
  const stats = [...byPlayer.values()].map((rows) => ({
    player: rows.at(-1).player,
    played: rows.length,
    wins: rows.filter((r) => winners.has(`${r.puzzle}|${r.player.toLowerCase()}`)).length,
    avg: Math.round(rows.reduce((sum, r) => sum + r.total, 0) / rows.length),
    best: Math.max(...rows.map((r) => r.total)),
  }));
  if (!stats.length) return '<p class="empty">No scores yet.</p>';
  const rows = withRanks(stats, 'avg');
  return `<div class="table-wrap"><table>
    <thead><tr><th class="rank">#</th><th class="player">Player</th><th class="num">Avg</th><th class="num">Best</th><th class="num">Wins</th><th class="num">Played</th></tr></thead>
    <tbody>${rows.map((r) => `
      <tr class="${sameName(r.player, state.player) ? 'me' : ''}">
        <td class="rank">${rankCell(r.rank)}</td>
        <td class="player">${escapeHtml(r.player)}</td>
        <td class="num total">${r.avg}</td><td class="num">${r.best}</td><td class="num">${r.wins}</td><td class="num">${r.played}</td>
      </tr>`).join('')}
    </tbody></table></div>`;
}

function render() {
  $('#name-screen').hidden = Boolean(state.player);
  $('#main').hidden = !state.player;
  $('#setup-warning').hidden = isConfigured;
  $('#player-name').textContent = state.player;
  $('#change-name').hidden = !state.player;

  document.querySelectorAll('[data-game]').forEach((b) => b.classList.toggle('active', b.dataset.game === state.game));
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
  $('#play-link').href = GAMES[state.game].url;
  $('#play-link').textContent = `Play ${GAMES[state.game].label} ↗`;

  const puzzles = puzzlesFor(state.scores, state.game);
  const idx = puzzles.indexOf(state.puzzle);
  $('#day-nav').hidden = state.view !== 'day' || !puzzles.length;
  $('#day-label').textContent = state.puzzle ? puzzleLabel(state.game, state.puzzle) : '';
  $('#prev-day').disabled = idx <= 0;
  $('#next-day').disabled = idx < 0 || idx >= puzzles.length - 1;

  const board = $('#board');
  if (state.error) board.innerHTML = `<p class="error">${escapeHtml(state.error)}</p>`;
  else if (state.loading && !state.scores.length) board.innerHTML = '<p class="empty">Loading…</p>';
  else board.innerHTML = state.view === 'day' ? renderDay() : renderAllTime();
}

async function load({ selectPuzzle } = {}) {
  if (!isConfigured) return render();
  state.loading = true;
  state.error = '';
  render();
  try {
    state.scores = await fetchScores(state.game);
    const puzzles = puzzlesFor(state.scores, state.game);
    state.puzzle = selectPuzzle ?? (puzzles.includes(state.puzzle) ? state.puzzle : puzzles.at(-1) ?? null);
  } catch (e) {
    state.error = e.message;
  }
  state.loading = false;
  render();
}

function switchGame(game) {
  if (game === state.game) return;
  state.game = game;
  state.puzzle = null;
  state.scores = [];
  localStorage.setItem(GAME_KEY, game);
  load();
}

function showStatus(message, kind) {
  const el = $('#paste-status');
  el.textContent = message;
  el.className = `status ${kind}`;
}

$('#name-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#name-input').value.trim();
  if (!name) return;
  state.player = name;
  localStorage.setItem(PLAYER_KEY, name);
  render();
  load();
});

$('#change-name').addEventListener('click', () => {
  $('#name-input').value = state.player;
  state.player = '';
  render();
  $('#name-input').focus();
});

$('#paste-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = $('#paste-input').value;
  let result;
  try {
    result = parseResult(raw);
  } catch (err) {
    return showStatus(err.message, 'error');
  }
  if (!isConfigured) return showStatus('The database is not connected yet.', 'error');

  const button = $('#paste-submit');
  button.disabled = true;
  showStatus('Saving…', 'info');
  try {
    await saveScore({ ...result, player: state.player, raw: raw.trim() });
    $('#paste-input').value = '';
    state.view = 'day';
    if (result.game !== state.game) {
      state.game = result.game;
      state.scores = [];
      localStorage.setItem(GAME_KEY, result.game);
    }
    await load({ selectPuzzle: result.puzzle });
    const mine = withRanks(state.scores.filter((s) => s.puzzle === result.puzzle), 'total').find((r) => sameName(r.player, state.player));
    const count = state.scores.filter((s) => s.puzzle === result.puzzle).length;
    showStatus(`Saved ${GAMES[result.game].label} ${puzzleLabel(result.game, result.puzzle)}: ${result.total}. You're #${mine?.rank} of ${count}.`, 'success');
  } catch (err) {
    showStatus(err.message, 'error');
  } finally {
    button.disabled = false;
  }
});

document.querySelectorAll('[data-game]').forEach((b) => b.addEventListener('click', () => switchGame(b.dataset.game)));
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { state.view = b.dataset.view; render(); }));

function stepPuzzle(delta) {
  const puzzles = puzzlesFor(state.scores, state.game);
  const next = puzzles[puzzles.indexOf(state.puzzle) + delta];
  if (next) { state.puzzle = next; render(); }
}
$('#prev-day').addEventListener('click', () => stepPuzzle(-1));
$('#next-day').addEventListener('click', () => stepPuzzle(1));

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.player) load();
});

render();
if (state.player) load();
