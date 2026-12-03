// Runs on maptap.gg or farflung.game, where it can read that site's localStorage, and hands the scores to the app in the URL fragment (never sent to any server).
function sendToApp(appUrl) {
  const host = location.hostname;
  let game;
  let entries = [];
  if (/maptap/.test(host)) {
    game = 'maptap';
    const history = {};
    for (const key of ['maptap_history_signedout', 'maptap_history']) {
      Object.assign(history, JSON.parse(localStorage.getItem(key) || '{}'));
    }
    for (const [date, day] of Object.entries(history)) {
      const rounds = day && day.roundData;
      if (rounds && rounds.length === 5 && day.finalScore > 0) entries.push([date, rounds.map((r) => [r.score, r.cityName]), day.finalScore]);
    }
  } else if (/farflung/.test(host)) {
    game = 'farflung';
    const byDate = {};
    for (const key of Object.keys(localStorage)) {
      const match = key.match(/^farflung:(?:record:v1:[^:]+:)?log:(\d{4}-\d{2}-\d{2})$/);
      if (!match) continue;
      const rounds = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(rounds) && rounds.length === 5) byDate[match[1]] = rounds.map((r) => [r.t, r.pts, r.n, r.i, r.p]);
    }
    entries = Object.entries(byDate);
  } else {
    alert('Open maptap.gg or farflung.game first, then tap this bookmark.');
    return;
  }
  if (!entries.length) {
    alert('No finished games found in this browser.');
    return;
  }
  const url = `${appUrl}#import=${encodeURIComponent(JSON.stringify({ g: game, v: entries }))}`;
  if (!window.open(url, '_blank')) location.assign(url);
}

export function bookmarkletHref(appUrl) {
  const code = `(${sendToApp.toString()})(${JSON.stringify(appUrl)})`.replace(/\n\s*/g, ' ');
  return `javascript:${encodeURIComponent(code)}`;
}
