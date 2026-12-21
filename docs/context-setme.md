# SetMe

Updated 21 December 2026. SetMe started as the app for one volleyball pickup group and is now being turned into
something clubs and coaches pay for (landing page at setme.club since 13 December; the members' app is at `/app/`).
Today it still serves one club. The plan for many clubs is in [multi-club.md](multi-club.md), what's left to do in
[action-items.md](action-items.md), and the video technique work in [technique-spec.md](technique-spec.md).

## Users

### Today's club

**The super (one person).** Runs the group and the site. Rates every player, invites accounts, links accounts to
players by hand, runs SQL upgrades, uploads game videos and is the only one who tags them. Can view the app as any role
(View as). Works on desktop for setup and tagging, on a phone at the gym.

**Organizers.** Run game day, several of them sharing it: one may build teams while another enters scores. Turn the
WhatsApp list into the playing list, add plus ones, build and adjust teams, enter scores game by game, publish teams to
players, end the day. See everyone's ratings (All ratings) and keep private notes on players. On a phone at the hall,
or on a laptop beforehand.

**Raters.** Trusted members who rate each player on six skills, privately, in occasional batches of about 26
players. See only their own ratings. Can open Games and their own reel, like players.

**Players.** Most of the group. Several are not technical. On phones only. See published teams and scores, every
game on published game days (video, reels, the game's tagged stats and box score), their own attendance and record,
their own average rating per skill and how it changed, their own season match stats, a What to work on card and their
own player reel. They never rate.

The group coordinates in WhatsApp, and the WhatsApp list of who's coming is the list: the Sign up tab has been hidden
since 19 November because no one used it (`#signup` still opens it). A game day has about 24 players in 4 teams of 6,
with mixed genders and a handful of setters, plus ones who aren't core members, and games to 25 or until time runs out.

### Who SetMe is being built for next

Most users are expected to be coaches and solo players. Pickup groups are still supported, as a much smaller
share. Three ways to use SetMe, each a preset (see multi-club.md, modules and presets):

- **Coached teams** (training groups and match teams alike): the coach, with any assistants, rates every player
  0 to 1 per skill and gets video stats tagged automatically, then reviews and corrects them. Players see their
  ratings next to the team average, with who rated them and each rater's numbers (one rater is enough), plus their
  stats, reels and what to work on. No game days or team building.
- **Solo players**: individuals who upload their own games to watch them and track their touches, and get a
  rating (SetMe's, from their stats) and averages for themselves only, compared with their own past games.
  Tagging is automatic; they review their own touches.
- **Pickup groups**: today's club as it is, made to support many groups. Ratings anonymous to players. A smaller
  share of users: supported and offered, but coaches and solo players come first when choosing what to build.

Nothing here is confirmed by coaches yet: talking to two or three is an open action item.

## Product

A web app: a static site on Netlify (no build step, plain ES modules), a Supabase database, Netlify functions for
anything that needs the secret key, video stored on Cloudflare R2 and analysed on Modal, email through Resend. No
app-store app. No revenue yet; a pilot sign-up form and Book a call on the landing page.

| Page | For | Job |
|---|---|---|
| Rate | Raters, organizers, super | Rate each player 0 to 1 per skill, or U for "don't know"; Worth a fresh look; private notes |
| Players | Organizers, super | Roster: playing list, setters, gender, plus ones, paste from WhatsApp |
| Teams | Organizers, super | Combos, setters, captains, build balanced options, swap, drafts (compare up to four), Save for scores |
| Scores | Organizers, super | Enter games, publish to players, end the day, insights, attendance, season recap; the tag screen |
| Games | Everyone | Each game's video, tagged rallies, team numbers, box score, rotations and positions, highlight and blooper reels; To tag list and downloads for the super |
| All ratings / My ratings | Organizers and super / raters | Every rating with rater leans; a rater's own history |
| Users | Super | Invites, roles, linking accounts to players, backup, activity log |
| Lineup | Players and raters | Published teams and scores |
| Me | Linked accounts | Own attendance, record, rating, match stats (by game or by day), What to work on, My reel |
| Settings | Everyone (account menu) | Turn club emails off |
| Sign up | Hidden | Joining a game day or its waitlist; still works at `#signup` |

## Constraints

- One developer, who is also the super.
- Database changes ship as SQL files in `supabase/` that the super runs by hand in the Supabase SQL editor (34 so far).
  They must be safe to run again, and the site must keep working before they're run. Moving to CLI migrations with a
  staging project is planned before a paying club depends on it.
- Accounts are linked to players by hand. The super does it for members who can't.
- Phone-first for everyone except the super's setup and tagging. Interfaces have to survive one-handed use in a loud
  hall with interruptions.
- English interface. Player names are mostly Arabic, written in Latin script.
- Video: originals are deleted 7 days after analysis; a 720p copy is kept. Modal cost about $0.05 to $0.12 per
  20-minute video.
- The repository is public today; making it private is an action item.

## Ethical stance

- In a pickup group ratings are private. A rater sees only their own. Organizers and the super see every rating
  (organizers build teams). The database enforces this, not just the pages. In a coached team ratings are the
  coaches' open assessment: the player sees who rated them and how (planned, see multi-club.md).
- Players see one number about their ability: their own average rating (per skill and overall, once at least two
  people have rated a skill) and each day it changed. Never who rated them, any one rater's numbers, team totals, rank,
  or anyone else's rating.
- Match stats are results, not ratings: on published game days everyone sees each game's box score. Season totals
  and What to work on are private to the player (and organizers and the super).
- Teams, scores, videos and stats reach players only when an organizer publishes the game day.
- Emails go out when a game's video is up and when its stats are up, once per game; each can be turned off in
  Settings. No push notifications, streaks, leaderboards of individuals by rating, or engagement metrics.
- Data collected: name, email, gender (used only to spread women evenly), ratings, private notes, sign-ups, scores,
  game videos and match-stat tags. Usage tracking is planned (actions only, never content, members told).
- Before other clubs upload video: terms, privacy and consent for filming people (possibly children), how long video
  is kept, and whether corrections may train the models.
- Nothing from the anti-pattern catalog. Removing an account, leaving a waitlist and clearing a list are each one
  action with a confirmation where the step can't be undone.

## Success

For today's club:

| Outcome | Measure | Where it comes from |
|---|---|---|
| Games are close | Share of games decided by 3 points or fewer, and by 10 or more | Scores, Insights |
| Teams are balanced before play | Gap between highest and lowest team total | Teams page, per option |
| Teammates vary | Pairs who were teammates on the last three game days | Teams page, "Teammates again" |
| Ratings stay current | Players rated by fewer than two raters; ratings older than four months | Rate, All ratings |

For the product being sold (none measured yet):

| Outcome | Measure | Where it comes from |
|---|---|---|
| Video stats save time | Minutes to get a game's stats, against about 50 minutes of tagging per 20 minutes of video today | `docs/tagging-pace.sql`, then the usage table |
| Automatic touches can be trusted | Share of real touches found, on held-out games | The evaluation harness (technique-spec.md, F) |
| Coaches come back | Coaches who upload a second and third week | Usage table, admin dashboard |
| Someone pays | A pilot club or coach paying | — |

## Open questions

- Who pays: a club, or a coach with several teams? (multi-club.md)
- Keep original uploads for pose analysis, at a storage cost? (technique-spec.md, open issue 2)
- What's graded, and which actions are on the list? Decided with a coach.
- Does the app default to dark?
- Should the playing list belong to a date, so it can't carry over from last week? (from the game-day research,
  which is on hold)

## Docs

| File | What it is | State |
|---|---|---|
| [action-items.md](action-items.md) | Everything still to do for selling SetMe | Live |
| [decisions.md](decisions.md) | Decisions with why and what was rejected | Live |
| [multi-club.md](multi-club.md) | Many clubs on one SetMe, modules and presets | Proposal, not built |
| [technique-spec.md](technique-spec.md) | Technique analysis build spec and its open issues | Ready once the open issues are settled |
| [tagging-pace.sql](tagging-pace.sql) | How long tagging takes per rally and per touch | Query, to run |
| [research-plan-game-day.md](research-plan-game-day.md) | Research plan for game day | On hold |
| [blueprint-game-day.html](blueprint-game-day.html) | Game-day service blueprint, 5 November | Partly out of date |
