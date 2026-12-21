-- How long tagging takes: seconds per rally and per touch, and tagging minutes per minute of video.
-- Read only. Run in the Supabase SQL editor. Decides whether "time saved" is the pitch (docs/action-items.md).
--
-- The tag screen saves a moment after each change, so a rally's updated_at is when it was last changed. Tagging
-- time is the gaps between one rally's save and the next, in the order they were saved; a gap over 5 minutes is
-- counted as a break and left out (raise or lower break_s below). Rough on purpose:
--   - a rally edited later (a fixed touch, a moved tag) jumps to the end of the order and adds a long gap, which
--     usually counts as a break; games fixed long after tagging show more breaks and less time;
--   - the first rally's own time isn't counted;
--   - games tagged live, without a video, have no video minutes.
-- For a clean number, time one session by hand as well (watching, deciding who touched it, grading).

with params as (select 300 as break_s),
saved as (
  select r.game_id, r.video_t,
    (select count(*) from public.touches t where t.rally_id = r.id) as touches,
    extract(epoch from r.updated_at - lag(r.updated_at) over (partition by r.game_id order by r.updated_at)) as gap_s
  from public.rallies r
),
per_game as (
  select s.game_id,
    count(*) as rallies,
    sum(s.touches) as touches,
    (max(s.video_t) - min(s.video_t)) / 60 as video_min,
    sum(s.gap_s) filter (where s.gap_s <= p.break_s) / 60 as tagging_min,
    count(*) filter (where s.gap_s > p.break_s) as breaks
  from saved s cross join params p
  group by s.game_id
)
select se.played_on, g.id as game, pg.rallies, pg.touches,
  round(pg.video_min::numeric, 1) as video_min,
  round(pg.tagging_min::numeric, 1) as tagging_min,
  round((pg.tagging_min * 60 / pg.rallies)::numeric, 1) as s_per_rally,
  round((pg.tagging_min * 60 / nullif(pg.touches, 0))::numeric, 1) as s_per_touch,
  round((pg.tagging_min / nullif(pg.video_min, 0))::numeric, 2) as tag_min_per_video_min,
  pg.breaks
from per_game pg
join public.games g on g.id = pg.game_id
join public.sessions se on se.id = g.session_id
order by se.played_on desc, g.id;
