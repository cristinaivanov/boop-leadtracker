# Boop Leadtracker

Daily leaderboard for [MapTap](https://www.maptap.gg) and [Farflung](https://farflung.game). Paste the share text from either game and see where you placed among the Boop group, round by round.

Plain HTML/CSS/JS with no build step, hosted on GitHub Pages, with scores stored in Supabase.

## Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In the project's **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql).
3. Under **Project Settings → API**, copy the Project URL and the publishable key into [`config.js`](config.js).
4. Push to `main`; GitHub Pages serves the site.

## Develop

```sh
npx serve .     # any static server works
npm test        # parser tests
```
