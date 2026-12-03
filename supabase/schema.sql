create table if not exists public.scores (
  id bigint generated always as identity primary key,
  player text not null check (char_length(player) between 1 and 40),
  game text not null check (game in ('maptap', 'farflung')),
  puzzle text not null,
  total integer not null,
  parts jsonb not null default '{}',
  raw text,
  created_at timestamptz not null default now(),
  unique (game, puzzle, player)
);

alter table public.scores enable row level security;

-- No accounts: anyone with the link can read and submit, like the group chat it replaces.
create policy "anyone can read scores" on public.scores for select to anon using (true);
create policy "anyone can add scores" on public.scores for insert to anon with check (true);
create policy "anyone can resubmit scores" on public.scores for update to anon using (true) with check (true);
