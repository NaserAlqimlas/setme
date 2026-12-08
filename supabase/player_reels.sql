-- Player reels (Games → a game day → Player reel): a few seconds around every tagged touch of one player, joined
-- into one video file like highlight reels. Needs highlights.sql and suggestions.sql first. Safe to run more than once.
alter table public.highlight_reels add column if not exists player_id bigint references public.players on delete cascade;
alter table public.highlight_reels drop constraint if exists highlight_reels_kind_check;
alter table public.highlight_reels add constraint highlight_reels_kind_check check (kind in ('highlight', 'blooper', 'player'));
create index if not exists highlight_reels_player on public.highlight_reels (session_id, player_id, created_at desc);
