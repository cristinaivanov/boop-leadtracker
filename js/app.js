import { parseResult, GAMES } from './parse.js';
import { fetchScores, fetchScore, saveScores, isConfigured } from './db.js';
import { readImportHash } from './importer.js';
import { bookmarkletHref } from './bookmarklet.js';

const PLAYER_KEY = 'leadtracker.player';
const GAME_KEY = 'leadtracker.game';

const TIER_SHORT = { Miss: 'Miss', Common: 'Com', Uncommon: 'Unc', Rare: 'Rare', Elusive: 'Elus', Farflung: 'FF' };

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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function puzzleLabel(game, puzzle) {
  if (game === 'farflung') return `#${puzzle}`;
  const [y, m, d] = puzzle.split('-').map(Number);
  const label = `${d} ${MONTHS[m - 1]}`;
  return y === new Date().getFullYear() ? label : `${label} ${y}`;
}

function withRanks(rows, key) {
  const sorted = [...rows].sort((a, b) => b[key] - a[key]);
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || sorted[i - 1][key] !== row[key]) rank = i + 1;
    return { ...row, rank };
  });
}

const cityOf = (place) => place.split(',')[0].trim();
const countryOf = (place) => place.split(',').at(-1).trim();
const promptLabel = (id) => id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ');
const sub = (text, title = text) => (text ? `<span class="sub" title="${escapeHtml(title)}">${escapeHtml(text)}</span>` : '');

function roundCells(game, parts, { showPlaces }) {
  return (parts.rounds || []).map((r, i) => {
    if (game === 'maptap') {
      const city = parts.cities?.[i];
      return `<td class="num round">${r.score}${showPlaces ? sub(city && cityOf(city), city) : ''}</td>`;
    }
    const country = parts.countries?.[i];
    const tier = `tier tier-${r.toLowerCase()}`;
    if (!country) return `<td class="round"><span class="${tier}" title="${r}">${TIER_SHORT[r] || escapeHtml(r)}</span></td>`;
    const code = parts.codes?.[i] || country;
    return `<td class="round"><span class="${tier} country" title="${escapeHtml(country)} · ${r}"><span class="full">${escapeHtml(country)}</span><span class="short">${escapeHtml(code)}</span></span></td>`;
  }).join('');
}

function roundHeaders(rows, game) {
  const withPlaces = rows.find((r) => (game === 'maptap' ? r.parts.cities : r.parts.prompts));
  return [0, 1, 2, 3, 4].map((i) => {
    const place = game === 'maptap' ? withPlaces?.parts.cities?.[i] : withPlaces?.parts.prompts?.[i];
    if (!place) return `<th class="round">R${i + 1}</th>`;
    const [main, detail] = game === 'maptap' ? [cityOf(place), countryOf(place)] : [promptLabel(place), ''];
    return `<th class="round place" title="${escapeHtml(game === 'maptap' ? place : main)}">
      <span class="rn">R${i + 1}</span><span class="place-main">${escapeHtml(main)}</span>${detail && detail !== main ? `<span class="place-sub">${escapeHtml(detail)}</span>` : ''}</th>`;
  }).join('');
}

const ALL_TIME_LIMIT = 50;

function scoreTable(rows, { showPuzzle }) {
  const headers = showPuzzle ? [1, 2, 3, 4, 5].map((n) => `<th class="round">R${n}</th>`).join('') : roundHeaders(rows, state.game);
  return `<div class="table-wrap"><table>
    <thead><tr><th class="rank">#</th><th class="player">Player</th>${headers}<th class="num total">Total</th></tr></thead>
    <tbody>${rows.map((r) => `
      <tr class="${sameName(r.player, state.player) ? 'me' : ''}">
        <td class="rank">${r.rank}</td>
        <td class="player"><span class="name">${escapeHtml(r.player)}</span>${showPuzzle ? `<span class="when">${puzzleLabel(state.game, r.puzzle)}</span>` : ''}</td>
        ${roundCells(state.game, r.parts, { showPlaces: showPuzzle })}
        <td class="num total">${r.total}${r.parts.max ? `<span class="max">/${r.parts.max}</span>` : ''}</td>
      </tr>`).join('')}
    </tbody></table></div>`;
}

function roundKey(rows) {
  const places = state.game === 'maptap'
    ? rows.find((r) => r.parts.cities)?.parts.cities
    : rows.find((r) => r.parts.prompts)?.parts.prompts?.map((p) => p && promptLabel(p));
  if (!places) return '';
  return `<ol class="round-key">${places.map((place, i) => `<li><span>R${i + 1}</span> ${place ? escapeHtml(place) : ''}</li>`).join('')}</ol>`;
}

const TIER_KM = [['Common', 40], ['Uncommon', 55], ['Rare', 70], ['Elusive', 85], ['Farflung', 100], ['Miss', 0]];

function tierLegend() {
  if (state.game !== 'farflung') return '';
  return `<ul class="tier-legend">${TIER_KM.map(([tier, km]) => `<li><span class="tier tier-${tier.toLowerCase()}${tier === 'Miss' ? ' country' : ''}">${tier}</span> ${km} km</li>`).join('')}</ul>`;
}

function renderDay() {
  const rows = withRanks(state.scores.filter((s) => s.puzzle === state.puzzle), 'total');
  if (!rows.length) return '<p class="empty">No scores yet. Paste yours above!</p>';
  return roundKey(rows) + scoreTable(rows, { showPuzzle: false }) + tierLegend();
}

function renderAllTime() {
  if (!state.scores.length) return '<p class="empty">No scores yet.</p>';
  const oldestFirst = puzzlesFor(state.scores, state.game);
  const byAge = [...state.scores].sort((a, b) => oldestFirst.indexOf(a.puzzle) - oldestFirst.indexOf(b.puzzle));
  return scoreTable(withRanks(byAge, 'total').slice(0, ALL_TIME_LIMIT), { showPuzzle: true }) + tierLegend();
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
  $('#play-link').textContent = `Play ${GAMES[state.game].label}`;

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
  if (pendingImport) runImport();
  else load();
});

$('#change-name').addEventListener('click', () => {
  $('#name-input').value = state.player;
  state.player = '';
  render();
  $('#name-input').focus();
});

async function showPuzzle(game, puzzle) {
  state.view = 'day';
  if (game !== state.game) {
    state.game = game;
    state.scores = [];
    localStorage.setItem(GAME_KEY, game);
  }
  await load({ selectPuzzle: puzzle });
}

let pendingImport = null;
try {
  pendingImport = readImportHash(location.hash);
} catch (err) {
  showStatus(err.message, 'error');
}
if (location.hash) history.replaceState(null, '', location.pathname + location.search);

async function runImport() {
  const { game, results } = pendingImport;
  pendingImport = null;
  const label = GAMES[game].label;
  if (!results.length) {
    showStatus(`No finished ${label} games were found to import.`, 'error');
    return load();
  }
  showStatus(`Importing ${results.length} ${label} games…`, 'info');
  try {
    await saveScores(results.map((r) => ({ ...r, player: state.player })));
    const newest = results.map((r) => r.puzzle).sort(game === 'farflung' ? (a, b) => a - b : undefined).at(-1);
    await showPuzzle(game, newest);
    showStatus(`Imported ${results.length} ${label} ${results.length === 1 ? 'game' : 'games'}.`, 'success');
  } catch (err) {
    showStatus(err.message, 'error');
  }
}

const appUrl = location.origin + location.pathname;
$('#bookmarklet-link').href = bookmarkletHref(appUrl);
$('#copy-bookmarklet').addEventListener('click', async () => {
  const button = $('#copy-bookmarklet');
  try {
    await navigator.clipboard.writeText(bookmarkletHref(appUrl));
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => { button.textContent = 'Copy bookmark code'; }, 2000);
});

let saving = false;

async function submitResult(raw) {
  if (saving) return;
  let result;
  try {
    result = parseResult(raw);
  } catch (err) {
    return showStatus(err.message, 'error');
  }
  if (!isConfigured) return showStatus('The database is not connected yet.', 'error');

  saving = true;
  document.querySelectorAll('#clipboard-button, #paste-submit').forEach((b) => { b.disabled = true; });
  showStatus('Saving…', 'info');
  try {
    const existing = await fetchScore(result.game, result.puzzle, state.player);
    const parts = existing?.total === result.total ? { ...existing.parts, ...result.parts, rounds: existing.parts.rounds ?? result.parts.rounds } : result.parts;
    await saveScores([{ ...result, parts, player: state.player, raw: raw.trim() }]);
    $('#paste-input').value = '';
    $('#paste-form').hidden = true;
    await showPuzzle(result.game, result.puzzle);
    const mine = withRanks(state.scores.filter((s) => s.puzzle === result.puzzle), 'total').find((r) => sameName(r.player, state.player));
    const count = state.scores.filter((s) => s.puzzle === result.puzzle).length;
    showStatus(`Saved ${GAMES[result.game].label} ${puzzleLabel(result.game, result.puzzle)}: ${result.total}. You're #${mine?.rank} of ${count}.`, 'success');
  } catch (err) {
    showStatus(err.message, 'error');
  } finally {
    saving = false;
    document.querySelectorAll('#clipboard-button, #paste-submit').forEach((b) => { b.disabled = false; });
  }
}

function showManualPaste(message) {
  $('#paste-form').hidden = false;
  $('#paste-input').focus();
  showStatus(message, 'error');
}

$('#clipboard-button').addEventListener('click', async () => {
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    return showManualPaste("Couldn't read your clipboard. Paste your result below instead.");
  }
  if (!text.trim()) return showStatus('Your clipboard is empty. Copy your result in the game first.', 'error');
  submitResult(text);
});

$('#paste-form').addEventListener('submit', (e) => {
  e.preventDefault();
  submitResult($('#paste-input').value);
});

document.addEventListener('paste', (e) => {
  if (!state.player || e.target.closest?.('input, textarea')) return;
  const text = e.clipboardData?.getData('text') ?? '';
  if (text.trim()) {
    e.preventDefault();
    submitResult(text);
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
if (state.player) {
  if (pendingImport) runImport();
  else load();
}
