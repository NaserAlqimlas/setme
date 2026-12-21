# Many clubs on one SetMe: architecture proposal

December 2026. A proposal, not built. Today SetMe serves one club: one Supabase project, one site, one super.
This is what changes so that each club gets its own SetMe, with its own players, games, videos and people, and
no club can ever see another's.

## The choice: one shared system, every row labelled with its club

| | One deployment per club | **One system, club on every row (recommended)** | One database schema per club |
|---|---|---|---|
| How | a Supabase project + Netlify site per club, today's code as is | one database and one site; every table gets `club_id`; RLS keeps clubs apart | one Postgres schema per club in one project |
| Isolation | total | by RLS and server checks, so a missed check leaks | strong |
| Code changes | none | large, once | large, and Supabase's API is awkward with many schemas |
| Running it | every SQL upgrade run N times by hand; ~$25 a month per club on Supabase | one upgrade, one deploy | one upgrade applied N times |
| A new club | set up by hand, an hour or more | a row in `clubs`, seconds; later self-serve | a script |
| One person in two clubs | two logins | one login, a role in each | one login |

Separate deployments are fine for two or three clubs and fall over by ten, mostly because of the SQL upgrades
(34 so far, each run by hand). Keep it as a "dedicated" option for one big customer that insists on its own
database; the code is the same, it just has one club.

## Data

- **`clubs`**: id, slug (the address: `setme.club/<slug>` or `<slug>.setme.club`), name, settings (below),
  plan and limits, created_at.
- **`memberships`**: club_id, user_id, role (owner, organizer, rater, player), player_id. This replaces
  `profiles.role` and `profiles.player_id`: a person can coach one club and play in another. `profiles` keeps only
  the person (email, name).
- **`club_id` on every club table**: players, ratings, rating_history, rating_notes, player_aliases, sessions,
  rounds, games, game_joins, game_rotation, rallies, touches, highlights, highlight_dismissed, highlight_reels,
  video_jobs, events, signups, drafts, email_prefs, audit_log. Rallies and touches could find their club through
  the game, but RLS that checks a column on the row itself is simpler and much faster at scale.
- **Rows can't cross clubs**: foreign keys include the club (`(club_id, game_id)` references
  `games (club_id, id)`), so a touch can't point at another club's player even through a bug.
- **Indexes lead with `club_id`** on every big table (touches, rallies, ratings, rating_history), and the stats views
  (`player_stats`, `player_day_stats`) group by club, so one club's page never scans everyone's touches.

## Roles

| Today | Becomes |
|---|---|
| super (you) | **platform admin**: support and new clubs, not a member of every club by default. Seeing a club's data is logged in its activity log. |
| super's powers inside the club (invites, uploads, tagging, backups, SetMe's ratings) | **club owner** |
| organizer, rater, player | the same, per club, in `memberships` |

`my_role()` becomes `my_role(club)`, and every policy reads "a member of this row's club, with a role that may".
The SetMe stats rater account (`setme@setme.invalid`) becomes one per club.

## Server functions

- Every request names its club (`club` in the body, from the page's address), and `caller(req)` returns the
  membership for that club, or refuses.
- **The main risk.** The functions use the secret key, which skips RLS. One query without `club_id=eq.` returns
  every club's rows. Two defences:
  1. all reads go through a helper bound to the club (`clubRest(club)`) that adds the filter and refuses a path
     without it; the secret key is used directly only for admin work;
  2. a test per function that runs it against two clubs and fails if anything from the other club comes back.
- Functions that read everything today and must read one club: `my-stats` and `club-averages` (all of
  `player_stats`), `build-teams` (all ratings), `rate-queue`, `video-cleanup` (fine across clubs, but by club for
  each club's retention setting).

## Site

- The club is in the address: `setme.club/<slug>/#games` (one certificate, simple) or `<slug>.setme.club`
  (needs a wildcard domain on Netlify). Every Supabase query adds `.eq('club_id', club)`; RLS is the backstop.
- After sign-in: straight to your club, or a club picker if you're in several.
- **Club settings** replace things written into the code for one club today: name, logo and colours, the ball's
  colour for video analysis (`detect.py` is tuned to a yellow-and-blue ball), team-builder weights (`WEIGHTS`),
  tag window, which features are on (team building for pickup groups; ratings and video stats for both), the
  rating rules (raters needed, whether players see who rated them, club or team average; see modules and presets),
  and how long videos are kept.

## Video and storage

- R2 keys gain the club: `clubs/<club>/originals/…`, `clubs/<club>/viewing/…`, `clubs/<club>/reels/…`. Deleting a
  club deletes one prefix.
- Jobs carry the club, so worker time and storage are counted per club (for plan limits and billing), and one
  club uploading 30 videos can't hold up everyone else (a cap on running jobs per club).
- Modal's spending limit stays as the overall safety net.

## Email and sign-in

- One Supabase Auth for everyone. An invite creates a membership in the inviting club; inviting an existing person
  just adds the membership.
- Emails say which club they're from; the sender stays the platform's verified domain.
- Later: self-serve "start a club" (creates the club and makes you owner), then billing per club (Stripe).

## Moving today's club over without breaking it

1. Upgrade SQL: create `clubs` with today's club as club 1; add `club_id` to every table with **default 1**, then
   backfill. Today's code keeps working untouched, because every new row lands in club 1.
2. `memberships` filled from `profiles` (role, player_id). Policies check membership **or** the old role, so the
   site works before and after the code changes.
3. Ship the code that passes the club everywhere, with the two-club tests.
4. Second upgrade: drop the defaults and the old-role fallbacks, make `club_id` not null, switch the foreign keys to
   include the club.
5. Make a second club (a test club) and check it sees nothing of club 1.

## Running it once others depend on it

These matter as soon as a paying club does, multi-club or not:

- **Migrations instead of pasting SQL**: the Supabase CLI with numbered migration files, run on deploy, and a
  staging project to try each upgrade first. The rule that the site works before the SQL runs can relax then.
- **Backups and restore per club**: Supabase's daily backups are for the whole database; the Users page backup
  becomes a per-club export.
- **Limits**: Netlify functions stop at 10 seconds by default (team building uses up to 7); a rate limit per club
  and per person on the heavier functions.
- **Errors and uptime**: error reporting on functions and the site, and an alert when video jobs fail.
- **Private repo**: the code is public today.
- **Terms, privacy and consent**: what a club agrees to when it uploads video of people (possibly children), how
  long it's kept, and whether corrections may train the models.

## What each club gets: modules, presets and homes

Clubs use SetMe for different things: a pickup group runs game days, a coach rates their players and reviews video,
a player wants their own touches. A coach never wants the playing list or team building. So SetMe is split into **modules** a club switches
on, with **presets by club type**, and each person's screens shaped by their role in that club. One app, no forks.

**Modules** (what exists today, grouped):

| Module | Pages and features |
|---|---|
| Roster | players, aliases, plus ones |
| Game days | sign-ups, playing list, Lineup |
| Ratings | Rate, All ratings / My ratings, a player's own rating, Worth a fresh look |
| Team building | Teams, drafts, combos (needs Ratings) |
| Scores | games, rounds, standings, insights, attendance, season recap |
| Video and stats | uploads, rally finding, tagging, stats, Games page |
| Reels | highlights, bloopers, player reels |
| Development | What to work on, private notes |

**Presets**, picked by one question at setup ("What are you using SetMe for?") and changeable in club settings:

| Type | On | Off |
|---|---|---|
| Pickup group | everything | none |
| Coached team (training group or match team) | roster, ratings, scores, video and stats, reels, development | game days, team building |
| Solo player | video and stats, reels, ratings (just them) | everything else |

A league team is a coached team: it was its own preset until 21 December 2026 and was folded in. Practice vs match
videos are told apart inside it (Later, for coaches).

**Ratings differ by type** (club settings, set by the preset):

| | Pickup group | Coached team |
|---|---|---|
| Who rates | raters picked by the super or owner | the coach and their assistants |
| Raters needed before a player sees a skill | 2 | 1 |
| The player sees who rated them | never | yes, each rater by name |
| The player sees each rater's numbers | never, only the average | yes, per skill, plus the average |
| Compared with | the club average (teams change every week) | the team average |
| Raters' private notes | private to their writer | private to their writer |

Ratings exist to balance teams in a pickup group, so raters stay anonymous there. In a coached team they're the
coaches' assessment of each player, given openly, so the player sees who said what.

**A solo player** uploads their own games, watches them, tracks their touches, and gets a rating and averages for
themselves. With no one else to rate them, the rating is SetMe's own, worked out from their tagged stats (the SetMe
stats rater that exists today, in `stats.mjs`), per skill, with how it changes over time. Averages are their own
(pass average, attack efficiency and the rest), game by game and over weeks, and each game is compared with their
past games, never with other players. No roster, other players or club.

**Tagging is automatic, then reviewed**: SetMe finds the touches, who made them, the action and the grade; in a
coached team the coach (or an assistant) reviews and corrects them, and a solo player reviews their own. Today's
touch finding is far from this (technique-spec.md, open issues), so automatic tagging is the critical path for both
versions. Two different "who" problems: a coached team needs every touch named to a player; a solo player needs
only "which touches are mine", which may be easier (one person to follow, a shirt colour or number they give).

**Roles in a coached team**: the coach is the club owner; assistants rate with the coach (whether they also tag and upload is
the coach's choice) but don't run the club (invites, settings, billing); players see their own ratings, stats and reels.

**A home per type and role**: the pickup organizer opens on "next game day: list, teams, scores"; a coach on "videos
to review, players to check on, latest session's stats"; a player on "my last game: stats, reel, what to work on";
a solo player on "upload a game, my touches".

**Words per type**: a game day is a session or a match for a coach; a group is a squad or team; raters are
coaches and assistants in a coached team. A label table per club type, not separate code.

**People in several clubs**: a personal Me area gathers their own stats and reels from every club they're in;
each club still sees only its own data.

**Later, for coaches**: practice vs match videos with stats kept apart; notes and goals per player, shared or
private; progress over weeks (per-day stats as a trend); send one player their reel and stats; several teams under
one coach or club (U16, U18).

**In the code**: `clubs.type` and `clubs.modules`; each entry in `PAGES` (app.js) names its module next to its roles,
and the nav shows a page only when both match; server functions check the module as well as the role, so a module
switched off is closed, not just hidden. Modules map onto pricing plans later.

**First**: coached team and solo player, expected to be most users. Pickup group comes along too (today's club
moves onto the new system with it, and other groups can use it), as a smaller share; it gets new work after the
other two.

## Open decisions

- Is the paying unit a club, or a coach with several teams? If coaches with several squads are the first buyers,
  the tenant might be an organisation with teams inside it.
- Address: path (`/slug`) or subdomain.
- Until automatic tagging is good enough, coaches and solo players tag by hand (about 50 minutes per 20-minute
  video). Is the product worth paying for before then, and which version waits for it?
