# Architecture

SetMe is an invite-only site for a volleyball club: rate players, build balanced teams, record scores, tag match
stats from game video, and share teams, results, reels and recaps with the players.

It is a static single-page site on Netlify, a set of Netlify Functions, a Supabase project (Postgres + Auth),
Cloudflare R2 for video files, a video worker on Modal, and Resend for email. There is no build step and no
framework: the browser loads plain ES modules from `site/`.

```
 Browser (site/)                    Netlify Functions (netlify/)              Supabase
 ───────────────                    ────────────────────────────              ────────
 app.js + pages/*.mjs ── supabase-js (publishable key) ──────────────────▶   Auth, Postgres (RLS)
   │                                                                            ▲
   ├── POST /.netlify/functions/<name> ──▶ functions/*.mjs ── secret key ──────┘
   │        (bearer token)                   │
   │                                         ├── signed links ──▶ Cloudflare R2 (videos, reel files)
   ├── PUT video parts (signed links) ───────┼────────────────▶  R2
   │                                         ├── start job ─────▶ Modal worker (vision/worker)
   │                                         │                     └── signed callbacks ─▶ video-worker.mjs
   │                                         └── email ──────────▶ Resend
   └── video playback (signed R2 links)
```

- **What the browser may read and write itself** (rating, editing players, tagging, reading profiles) goes straight
  to Supabase with the publishable key. Row Level Security (RLS) decides what each user can see and change.
- **Anything that needs data across users or admin powers** (building teams, a player's own averages, video, emails,
  invites) goes through a function. The function checks the caller's role, then uses the secret key.
- **Video never passes through Netlify.** The browser uploads parts straight to R2 with short-lived signed links,
  and plays the viewing copy the same way. The worker reads and writes R2 through signed links too.

## Roles

`profiles.role` is one of these. The super can "View as" any other role to see the site as they do; the database
still treats them as the super.

| Role | Who | Sees and does |
|---|---|---|
| `super` | the site owner (one) | everything: users, invites, backups, uploading and tagging video, making reel files |
| `organizer` | runs game days | Players, Teams, Scores, Games, All ratings (every rater's ratings), private notes |
| `rater` | rates players | Rate, My ratings (their own), Lineup, Games on published days, their own profile and reel |
| `player` | club member | Lineup, Games on published days, their own profile (own average rating, own stats), their own reel |

A login is linked to a player through `profiles.player_id` (set by the super on Users). Players and raters only see
published game days.

## What each role may see (the privacy rules)

These come from the decisions in `docs/decisions.md`.

- **Ratings.** A rater reads only their own rating rows. Organizers and the super read everyone's, but only from
  raters who still rate (`rates_now`; `organizer_ratings.sql`, `active_raters.sql`). Players can't read ratings:
  RLS gives them no rows.
- **A player's own rating.** Players see the plain average of what everyone rated them, per skill and overall, and
  how it changed (`my-rating` function, `myrating.mjs`). Never who rated them, how many raters, or any one rater's
  values.
- **Private notes** (`rating_notes`) are seen only by the person who wrote them, and only organizers and the super
  can write them.
- **Match stats** are observations, not ratings. Players see their own stats on their profile (`my-stats`), and
  everyone's tagged numbers for games on published days (Games). Recaps are made to be shared with the group.
- **Game days.** Organizers and the super see every day. Players and raters see published days only, and then every
  game on them (decided 2026-11-22), with video and stats.
- **Reels.** Highlight and blooper reels: anyone who can see the day. Player reels: organizers and the super for
  anyone; players and raters only their own (the server ignores any other player id they send).
- **Video.** Only the super uploads and tags. Originals are deleted 7 days after analysis; the 720p viewing copy is
  kept for watching. Links to video are signed and expire.
- **Secrets.** The Supabase secret key, R2 keys, worker secret and Resend key live only in Netlify's environment
  variables (and a git-ignored `.env` for local runs). `site/config.js` holds only the public URL and publishable key.

## Files

```
site/
  index.html             shell: header, nav, #app; loads vendor/supabase.js and js/app.js
  config.js              Supabase URL + publishable key (public)
  style.css              all styles; light and dark from CSS variables; phone rules under max-width 640px
  vendor/supabase.js     supabase-js 2.45.4, self-hosted
  js/
    app.js               routing (PAGES, URL hash), sign-in and invite flow, account menu, View as
    ui.mjs               shared helpers: Supabase client, h() element builder, seg(), toggle(), stacked(), toast(),
                         dialogs, callFn() for functions, TEAM_COLORS
    pages/
      rate.mjs           Rate: one player at a time, with the rating guide
      ratings.mjs        My ratings / All ratings: tables with rankings, Core members / Plus ones filter, club
                         averages, match stats, SetMe's ratings, rating history charts, raters, private notes
      players.mjs        Players: who's playing (paste a WhatsApp list), setter roles, aliases, plus ones
      teams.mjs          Teams: build, edit, swap, captains, save for the day, drafts, share images
      scores.mjs         Scores: games and rounds, scores, the tag screen (video, rally times, tagging), insights,
                         attendance, season recap
      games.mjs          Games: game days, each game's video and stats on one page, highlights, uploads, reels
      reel.mjs           highlight, blooper and player reels; making a reel into a video file
      club.mjs           Sign up, Lineup, player profiles
      settings.mjs       which club emails you get
      users.mjs          Users (super): accounts, invites, backup, activity
    teams.mjs            rating maths and the team builder (shared with the server)
    scores.mjs           results vs predictions, rotation, insights, adjust for results
    stats.mjs            match stats: actions and grades, tallies, recaps, SetMe's ratings from stats
    averages.mjs         club averages and bands (above / about / below), rankOf for the # column
    myrating.mjs         a player's own averaged rating
    focus.mjs            "what to work on" for a player's profile
    club.mjs             attendance, a player's record, season awards
    paste.mjs            matching pasted names to players
    csv.mjs              ratings CSV import, export and template
    courtimg.mjs, recapimg.mjs, seasonimg.mjs    the share images (PNG on a canvas)
    highlights.mjs, suggest.mjs                  marking highlights and bloopers; suggestions from crowd noise
    rallytimes.mjs       rally times from the video analysis; seeking, frame stepping
    upload.mjs, uploadparts.mjs, uploadtray.mjs  resumable video uploads in parts, and the upload panel
    bulkmatch.mjs        matching several uploaded files to games
    gamesearch.mjs       search on Games
netlify/
  functions/             one file per endpoint (below)
  lib/
    supabase.mjs         REST and admin calls with the secret key; caller(req) -> { id, role }
    video.mjs            video rules shared by the functions: who may watch, reel clips, player clips, signatures
    gamedays.mjs         the Games page's data, as the caller may see it
    r2.mjs               Cloudflare R2 signing (AWS Signature V4, no packages)
    email.mjs, news.mjs  Resend email; club emails about games
    accountlink.mjs      invite and reset links that survive link previews
supabase/
  schema.sql             the whole database: tables, functions, triggers, RLS. Every upgrade file below is also
                         appended here, so a new project only needs this one.
  *.sql                  upgrades, each safe to run more than once, run in the SQL Editor when a feature needs them
vision/                  video analysis: rally finding (Python), the Modal worker, reel cutting (vision/architecture.md)
tools/make_seed.py       vb_skill.md -> private/ seed SQL + test fixture
tests/                   node --test files, pure functions only (no network, no browser)
docs/                    decisions.md (what was decided and why), research notes
PRODUCT.md               who SetMe is for and what it's trying to do
```

## Functions

All are `POST`, take a JSON body, and check the bearer token (`caller`) except where noted.

| Function | Who | What |
|---|---|---|
| `build-teams` | organizer, super | build options; check your own teams; suggestions; predictions stored with games; who has rated (`listRaters`) |
| `admin` | super | invites, reset links, roles, linking accounts to players, the SetMe rater account |
| `forgot-password` | anyone (no sign-in) | emails a reset link; same answer whether or not the address exists |
| `rate-queue` | raters and up | player ids worth a fresh look on Rate (few raters, anchors) |
| `my-rating` | linked accounts | the caller's own averaged rating and its history (super: anyone's) |
| `my-stats` | linked accounts | the caller's own tagged stats (super: anyone's) |
| `club-averages` | organizer, super | each player next to the club's middle and range, by ratings and by stats |
| `game-view` | everyone signed in | Games: the days and games the caller may see; one game's rallies, video link, highlights |
| `video` | everyone (watch), super (upload) | list videos, signed watch links; start, resume, finish, retry, cancel uploads |
| `highlights` | who may see the day | highlight, blooper and player reels; `make` sends a reel to the worker to become one file |
| `video-worker` | the worker (signed) | progress and results for analysis jobs and reel files; deletes a reel's older files |
| `video-cleanup` | scheduled, daily | deletes originals 7 days after analysis, cancels stale uploads, fails stuck jobs |
| `notify` | super | "stats are up" emails when a game is fully tagged |

## Data model

The whole schema is in `supabase/schema.sql`. Main tables:

| Table | What it holds |
|---|---|
| `profiles` | one per login: email, display_name, role, player_id. Made by a trigger when an auth user is created. |
| `players` | name, gender, setting (M main / B backup / N), playing, active, tier (stand-in level when unrated), anchor, plus_one, brought_by |
| `ratings` | one row per rater per player: receiving, hitting, hustle, serve, blocking, setting_skill, consistency (0 to 1 in .25 steps, null = unknown) |
| `rating_history` | one row per changed skill, written only by a trigger; taps within 10 minutes merge |
| `rating_notes` | private notes: author_id, player_id, text; RLS keeps each row to its author |
| `player_aliases` | names matched by hand before, so pasted lists match them next time |
| `sessions` | one per game day: played_on, teams, captains, raters, all_game, published |
| `rounds` | earlier rounds of a game day, with their teams and captains |
| `games` | session_id, team_a, team_b, players on each side, score_a, score_b (null = incomplete), predicted, video_kind, video_ref |
| `game_joins`, `game_rotation` | late arrivals and substitutions; serving order |
| `rallies`, `touches` | tagged stats: a rally (video time, serving, won_by) and its touches (player, action, grade 0–3, video time) |
| `video_jobs` | an upload and its analysis: status, progress, R2 keys, rally times |
| `highlights`, `highlight_dismissed` | marked highlight and blooper stretches; suggestions the super dismissed |
| `highlight_reels` | a reel made into one MP4 in R2: kind (highlight, blooper, player), session, game or player, status, clips |
| `events`, `signups` | game days open for sign-up, and who signed up |
| `drafts` | kept lineups (organizers) |
| `email_prefs` | which club emails each person gets |
| `audit_log` | who changed what, written by triggers and functions; super reads |

Views: `player_stats` and `player_day_stats` (per-player tallies from touches), `tagged_games`. Security-definer
functions do what RLS alone can't, each checking the caller: `my_role()`, `my_player()`, `rates_now()`,
`player_games()`, `published_lineups()`, `lineup_names()`, `rater_names()`, `save_game_tags()`,
`move_game_tags()`, `start_round()`, `undo_round()`, `set_game_joins()`, `set_game_rotation()`, `tag_open()`
(tagging is the super's only).

Combos (play together / keep apart) are not stored: the Teams page keeps them in memory and sends them with each
build.

### Upgrades

Each feature that needed the database changed came with its own SQL file in `supabase/`, run once in the Supabase
SQL Editor. They're written to be safe to run again, and the site keeps working before they run: a feature that
needs one says so, or stays hidden. Recent ones: `score_unknown.sql` (incomplete games), `captains.sql`,
`rating_notes.sql`, `plus_ones.sql`, `organizer_plus_ones.sql`, `player_reels.sql`.

## Pages

`PAGES` in `app.js` lists each page and the roles that see it. The URL hash picks the page. A render that's
overtaken by a newer one is dropped, so tapping two tabs quickly shows the second.

| Page | Roles | Talks to |
|---|---|---|
| Rate | rater, organizer, super | `ratings` (own rows, saved per tap), `rate-queue` |
| My ratings / All ratings | rater (own) / organizer, super (all) | `ratings`, `rating_history`, `rating_notes`, `club-averages`, `player_stats` |
| Players | organizer, super | `players`, `player_aliases` |
| Teams | organizer, super | `build-teams`, `sessions`, `drafts` |
| Scores | organizer, super | `sessions`, `rounds`, `games`, `build-teams` (predict); tag screen: `rallies`, `touches`, `video`, `save_game_tags` |
| Games | everyone | `game-view`, `video`, `highlights` |
| Reels (`#reel/…`, `#bloopers/…`, `#player-reel/…`) | as above | `highlights` |
| Lineup | player, rater | `published_lineups()` |
| Profile (`#player/ID`) | organizer, super: anyone; others: their own | `player_games()`, `my-rating`, `my-stats` |
| Settings | everyone | `email_prefs` |
| Users | super | `profiles`, `admin`, `audit_log`, every table for Backup |

## Sign-in, invites and email

- Email + password only; public sign-up is off.
- The super invites people on Users. `admin` makes a Supabase link and turns it into a link to the site
  (`?token_hash=…&type=invite|recovery`). The site shows a **Continue** page and only uses the token when the
  person taps it, because WhatsApp and mail scanners open links on their own and would use it up.
- After verifying, the person sets a password. Forgot password on the sign-in page emails a reset link the same way.
- Email goes through Resend (`lib/email.mjs`): invites, resets, "video ready", "stats are up". Each person picks
  which club emails they get on Settings. Without Resend set up, the super copies links by hand.
- supabase-js runs with an in-page lock instead of `navigator.locks`, which hung in some browsers.

## Team building (`site/js/teams.mjs`)

Shared by the server (`build-teams`) and the browser.

### Combining ratings: `combineRatings(players, ratings)`

1. **Rater leans.** For each skill, every rating is treated as *player's level + rater's lean*. Both are fitted
   together from players rated by two or more people, and the leans are centred so the average rater has none. A
   rater needs 5 shared ratings in a skill before their lean is used; until then they count half
   (`UNCALIBRATED_WEIGHT`).
2. **Combine.** Each rating has its rater's lean taken out, then ratings are averaged per player per skill.
3. **Fill gaps.** A skill nobody rated, for a player with other skills rated, follows how far above or below the
   group they are on the rest. Consistency nobody rated: the group's average. A player nobody rated: their `tier`,
   flagged as a guess.
4. **Disagreements.** Players whose raters' totals (after leans) are 1 or more apart.

### Strength

`weightedTotal` = receiving × 1.5 + hitting × 1.25 + serve × 1 + hustle × .75 + blocking × .5. Consistency is not
part of strength. Setters who set all game have their setting counted and their receiving and hitting counted for
less (`teamSkills`, `ALL_GAME`, `SETTING_WEIGHT`).

**Adjust for results** (off by default; `resultAdjustments` in `scores.mjs`): after 15 scored games, each player
moves by how their teams did against predictions, pulled toward zero as if they'd played 15 games level with
their ratings, capped at ±.75. Never changes stored ratings or predictions.

### Building: `buildTeams(...)`

- **Units.** Together-combos merge into units that always move as one.
- **Cost** (lower is better):

  | Rule | Penalty |
  |---|---|
  | Team weighted total away from the average | 4 × squared difference |
  | Each skill uneven across teams | squared difference |
  | Strongest − weakest team over .25 | 50 per extra .25 |
  | Team without exactly one main setter | 100, plus 100 per extra main setter |
  | Team with no main setter and no backup | 40 |
  | Team with 2+ backups | 5 |
  | Women more than 1 apart (Spread women, on by default) | 100 per extra |
  | Weak passers, unrated or inconsistent players bunched | 20 per extra beyond 1, plus a small squared term |
  | Keep-apart pair on one team | 100 |
  | Teammates from recent game days (Mix up teammates) | 1 last day, .5 the one before, .25 the one before that |

- **Search.** Random restarts (up to 3,000 in a 7-second budget on the server), each improved by swapping units
  between teams until no swap helps. Seeded random, so runs can differ slightly under the time limit.
- **Options.** Up to 3 distinct lineups, each at least 4 player moves from the others.
- **Editing.** Tap two players on different teams to swap them; locks keep players on their team; suggestions are
  the best one-for-one swaps scored with the same cost. On phones, tapping a player opens a swap panel.
- **Captains.** A team is named after its captain (`teamNames`), else its setter; captains are saved with the day.

### `build-teams` steps

1. Check the caller is an organizer or the super.
2. Load active players and ratings with the secret key; keep only the picked raters' ratings when `raters` is sent.
3. Combine, then build (or, with `teams`, describe the teams as given and suggest swaps; with `predict`, return
   only each team's numbers to store with a game).
4. Each option gets `byRater`: every picked rater's team totals from their ratings alone.

## Scores and match stats

- **Scores** (`scores.mjs`): margins (a game stopped early is scaled to 25), round-robin rotation, insights (close
  games, blowouts, how often the higher-rated team won, points per 1.0 of rated gap), suggested weights from 30
  games. A score can be left unknown: the game is marked Incomplete and left out of results and standings.
- **Tagging** (Scores → Tag, super only): watch the game's video and tap player → action → grade (0–3). Each tag
  keeps its video time. Rallies have uuids made in the browser and are saved through `save_game_tags` in one
  transaction, only what changed; a copy stays in the browser until the save goes through. `<` and `>` (or `,`
  and `.`) step the video one frame (`frameKey` in `rallytimes.mjs`).
- **Stats** (`stats.mjs`): per-player serve, pass, set, attack, block and dig numbers; game and day recaps as
  share images.
- **SetMe** (`statRatings`): a rater account whose ratings come from the stats, ranked and spread over 0–1. The
  super previews and saves them; from then on SetMe is combined like any rater.
- **Club averages** (`averages.mjs`): each player next to the club's middle player and usual range, marked above,
  about or below, by ratings and by stats (needs 6 players; stats need 3 tagged games).

## Video

Full detail, setup and costs: `vision/architecture.md`.

1. **Upload** (super): the browser sends the file to R2 in parts through signed links, resumable, from the upload
   panel. `video` creates the `video_jobs` row and hands out the links.
2. **Analysis**: `video` starts the Modal worker (`vision/worker/job.py`) with signed links. It makes a 720p viewing
   copy (HDR turned into ordinary colour), finds rally times from the ball's colour and movement, and measures crowd
   noise for highlight suggestions. It reports progress to `video-worker`, signed with `VIDEO_WORKER_SECRET`.
3. **Watching**: Games and the tag screen play the viewing copy through short-lived signed links. While analysis
   runs, the page says so and shows progress.
4. **Reels**: highlights and bloopers are marked under a game's video; player reels are cut around one player's
   tagged touches (`playerClips`). `highlights` `make` sends the clips to the worker (`vision/worker/reel.py`),
   which joins them into one MP4 in R2 for download.
5. **Clean-up**: `video-cleanup` runs daily: originals go 7 days after analysis; viewing copies stay while their
   game exists.

## Styling

`style.css` defines colours as variables on `:root`, with a dark set under `prefers-color-scheme`. Fonts: Barlow
Condensed for headings, Inter for text. Phones get their own rules under `max-width: 640px`: tables become stacked
cards, Teams folds its setup once teams are built and shows slim two-up team cards. On wider screens, a table taller
than the screen scrolls in its own box with the header row pinned.

## Tests

`npm test` runs `node --test` over `tests/test_*.mjs`. Tests cover the pure modules (team building, combining
ratings, scores, stats, paste matching, reels, uploads, video rules) with no network or browser. Database changes
are checked by running the SQL on a local Postgres before shipping.

## Deployment

- Netlify runs `npm test` on every deploy; a failing test stops the deploy, so the live site keeps the last good
  version. It publishes `site/` and bundles `netlify/functions/` with esbuild (`netlify.toml`).
- Pushing to `master` deploys. Work goes on a branch, through a pull request, then merges.
- Netlify's secret scanning is told that `SUPABASE_URL` and `site/config.js` are public by design.
- Environment variables (Netlify): Supabase URL and secret key, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `MODAL_VIDEO_URL`, `VIDEO_WORKER_SECRET`, `RESEND_API_KEY`, `RESEND_FROM`.
  Without the video or email ones, those features say they aren't set up and everything else works.
- The Modal worker is deployed separately from `vision/` (`modal deploy worker/modal_app.py`).
