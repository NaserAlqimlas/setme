# Decisions

What was decided, by whom, why, and what was turned down. Newest at the bottom. When a later decision changes an
earlier one, the earlier entry keeps its text and gets a line saying what replaced it.

## 2026-11-05 · Players see results, never ability numbers
- **Superseded 2026-11-08**: players see their own average rating and how it changed (below).
- Decided by: the designer
- Why: Ratings are a tool for balancing teams, not feedback; seeing them would make the group compare people.
- Rejected: Showing players their own ratings on Me.
- Rests on: Profile page shows ratings to the super only; ratings row-level security in supabase/schema.sql.

## 2026-11-05 · Success is close games, balanced builds and an organizer who needs few minutes
- **Added to 2026-12-13**: measures for the product being sold (time saved, touches found, coaches coming back) are in context-setme.md. Usage counts are now planned too, as a check on who uses what, not as a goal (see 2026-12-14 below).
- Decided by: Claude (default)
- Why: These are the outcomes the app exists for and they're already measurable in Scores and Teams.
- Rejected: Usage counts (visits, time on site), which reward keeping people in the app.
- Rests on: CLOSE = 3 and BLOWOUT = 10 in site/js/scores.mjs; gap and "Teammates again" on the Teams page.

## 2026-11-05 · Rate and Players stay separate pages, joined by links
- Decided by: Claude (default, recommended to the designer)
- Why: Different people do different jobs on them: a long private rating pass versus fast shared roster changes on game day. A collapsed rating section per player costs a tap per player and hides progress.
- Rejected: One page with a collapsible rating section on each player.
- Rests on: Conversation of 2026-11-05.

## 2026-11-05 · The next artifact is the game-day journey
- **Not made.** The game-day research it depended on is on hold (see 2026-12-21 below).
- Decided by: Claude (default)
- Why: Where the WhatsApp paste belongs is a question about the order of game-day steps, which only the journey answers.
- Rejected: Moving the paste box to Teams before mapping the flow.
- Rests on: Conversation of 2026-11-05.

## 2026-11-05 · Game day is mapped as two frontstage lanes, players and organizer, with WhatsApp as an unconnected support
- Decided by: Claude (default)
- Why: The two run in parallel all week and meet only through the playing list and publishing; one lane would hide which actor owns each step.
- Rejected: A single organizer timeline, which leaves out what players do and see.
- Rests on: site/js/app.js (signupPage, playersPage, saveLineup, gamesView, lineupPage); netlify/functions/build-teams.mjs.

## 2026-11-05 · Show to players stays off by default
- Decided by: Claude (default), built in PR #3 and not overturned
- Why: Organizers choose when teams reach players; a hidden draft is never shown by accident.
- Rejected: Publishing on Save for scores.
- Rests on: sessions.published default false in supabase/club.sql.

## 2026-11-05 · Game-day research uses data, one observed game day, organizer interviews and five player tests
- **On hold 2026-12-21**: not run (see below).
- Decided by: Claude (default)
- Why: The group is about 26 people; the database already counts sign-ups by who made them, and organizer and player behavior only shows when watched.
- Rejected: A survey, which can't show a pattern at this size.
- Rests on: docs/research-plan-game-day.md; signups.added_by in supabase/club.sql.

## 2026-11-05 · Someone other than the super runs the player sessions
- **On hold 2026-12-21** with the research.
- Decided by: Claude (default)
- Why: The super sees everyone's ratings; players may hold back criticism with them in the room.
- Rejected: The super running every session.
- Rests on: Ratings visibility in docs/context-setme.md.

## 2026-11-05 · The WhatsApp list stays first; Sign up runs alongside it
- **Changed 2026-11-19**: the Sign up tab is hidden; the WhatsApp list is the only list (see below).
- Decided by: the designer
- Why: Many members won't sign up in SetMe.
- Rejected: Replacing the WhatsApp list with Sign up.
- Rests on: Answer during /impeccable init, 2026-11-05.

## 2026-11-05 · Organizers and the super are the primary users; members who aren't technical come second
- Decided by: the designer
- Why: Organizers (phone and laptop) and the super do the work; several organizers share a game day.
- Rejected: Players as the primary audience; a single organizer on a phone.
- Rests on: Answer during /impeccable init, 2026-11-05.

## 2026-11-08 · Players see their own average rating and how it changed
- Decided by: the designer
- Why: Players want to know where they stand and whether they're improving.
- Rejected: Overall only (too little to act on); month-by-month or last-month-only change (the designer chose every change, grouped by day); no minimum or three raters before showing (the designer chose two).
- Rests on: Answers on 2026-11-08. Reverses "Players never see ratings" (PRODUCT.md principle 1, 2026-11-05). Raters are told on the Rate page.

## 2026-11-08 · Players see their own match stats
- **Widened 2026-11-15 and 2026-11-22**: players see every game's box score on published game days (see below). Season totals stay their own.
- Decided by: the designer
- Why: Players want to see what they did in tagged games, not just the organizers.
- Rejected: Nothing offered instead; asked for directly.
- Rests on: Request on 2026-11-08. Their own numbers only (aces, pass average, kills, attack efficiency, blocks, digs, and game by game), through the my-stats function; never anyone else's touches or names.

## 2026-11-08 · Tagging closes 3 days after a game day, except for the super
- **Superseded 2026-11-15**: only the super tags (Game videos, below).
- Decided by: the designer
- Why: Tags should be entered while the game is fresh; late edits change stats players already see.
- Rejected: Nothing offered instead; asked for directly.
- After that, organizers can still view a game's tags read-only (View tags).
- Rests on: TAG_DAYS and tagClosed in site/js/pages/scores.mjs; tag_open and the rallies/touches write policies in supabase/tag_window.sql.

## 2026-11-12 · What to work on, on a player's own profile
- Decided by: the designer
- Why: A suggestion the designer received: use each player's tagged stats and ratings to show them what to work on.
- Compared with the club average, not their team's: teams are rebuilt every week, so a team average mostly reflects who they were grouped with. The club average leaves the player out and needs at least 4 other players with touches of that kind, so it never stands for one or two people.
- An action speaks once the player has 10 touches of it. One strength first, then up to two things to work on; small gaps say nothing. Ratings cover skills the stats don't (hustle, consistency, or not enough touches yet). When stats and ratings disagree about a skill, it isn't mentioned.
- Rejected: comparing with teammates' average (chosen against); a 15-touch minimum (lowered to 10, as few games are tagged).
- Rests on: site/js/focus.mjs (focusAreas, clubCounts; tests/test_focus.mjs), club totals from the my-stats function, focusCard in site/js/pages/club.mjs.

## 2026-11-12 · Organizers see All ratings
- Decided by: not recorded (shipped 2026-11-12, the date added here from git)
- What: Organizers build teams, so they see everyone's ratings, rating history, leans and disagreements on All ratings, like the super. Profiles still hold emails, so organizers get raters' names through `rater_names()` instead of reading profiles. Writing is unchanged: everyone edits only their own ratings, and only the super saves SetMe's ratings or imports for others. Raters are told organizers can see their ratings (My ratings page). Needs `supabase/organizer_ratings.sql`.
- Later the same day: organizers also get each player's ratings on built teams (build-teams no longer strips them) and Players vs their ratings on Insights, since All ratings already shows them every rating.

## 2026-11-14 · Compare two drafts side by side
- Decided by: the designer
- Why: The Drafts table shows each draft's numbers, but not how two drafts differ.
- Compare two drafts, under the Drafts table: gap, issues, repeats and each skill's spread between teams, the better number marked, all checked with the raters picked above like Gap now. Then the teams paired by shared players (Team 1 in one draft can be Team 3 in the other), with who changes team and to which.
- Rejected: Nothing offered instead; asked for directly.
- Rests on: matchTeams in site/js/teams.mjs (tests/test_matchteams.mjs), compareDrafts in site/js/pages/teams.mjs.

## 2026-11-15 · Worth a fresh look says which way, for organizers and the super
- Decided by: the designer
- Why: "Results don't match their ratings" didn't say how. Organizers and the super can already see every rating and Insights' Players vs their ratings, so telling them which way and by how much reveals nothing new.
- For them: "Their teams do 1.5 points a game worse than rated (won 3 of 10): maybe rated too high", the same numbers as Insights.
- Raters still get only the name and "Results don't match their ratings": the server never sends them which way, so their ratings aren't steered and they learn nothing about anyone's ratings.
- Rests on: how in netlify/functions/rate-queue.mjs (organizer and super only), resultsWhy in site/js/pages/rate.mjs.

## 2026-11-15 · Game videos are uploaded, kept to watch, and only the super tags
- **Changed 2026-11-22**: every player watches every game on published game days, not only their own (see below). The other defaults stand.
- Decided by: the designer
- Why: Analysing in the background and letting organizers and players watch their games needs the video off the device. Keeping a 720p copy costs little (R2, about 0.4 GB a game, about $0.80 a month after a year); keeping originals doesn't.
- What: the super uploads a game's video on its tag screen. A worker on Modal makes a 720p copy to watch and finds the rally times; the uploader is emailed (Resend) when it's done or has failed. The original is deleted 7 days after analysis; the copy is kept until its game is deleted. Organizers watch every game, players only games they played in (on published game days), on Videos. Tagging becomes the super's alone (it was organizers up to 3 days after the game day); organizers still see the tags.
- Defaults chosen by Claude, not yet confirmed: players see only their own games; only the super uploads; a note on Videos says games may be filmed and anyone can ask an organizer to be left out.
- Rejected: Supabase Storage (needs Pro at $25 a month); keeping originals (about 2 GB a game); a cut, rallies-only video (rally times with Next rally do the same without a second file).
- Rests on: supabase/video.sql, netlify/functions/video*.mjs, netlify/lib/{r2,video,email}.mjs, vision/worker/, site/js/pages/games.mjs (was videos.mjs), the tag screen in site/js/pages/scores.mjs.

## 2026-11-15 · Invites and password resets are emailed through Resend
- Decided by: the designer
- Why: The free plan's 3,000 emails a month is far more than the club needs, and sending links by hand is a chore.
- What: Invite and Reset link email the person when RESEND_API_KEY is set. The link still shows on the Users page, so it can be sent by hand if the email doesn't arrive or can't be sent (Resend only delivers to other people once a domain is verified).
- Rests on: admin.mjs, accountEmail in netlify/lib/email.mjs.

## 2026-11-15 · Games page: each game's video and stats on one page, and players see everyone in their game
- **Widened 2026-11-22**: players see every game on published days, not only games they played in (see below).
- Decided by: the designer
- Why: Watching a game and reading its numbers belong together, and players wanted their games, not just a video list.
- What: Games replaces Videos for players, organizers and the super: game days, newest first, and per game the video (Next rally), the tagged rallies (tap to watch), team numbers (side-out, aces, kills, blocks, errors), a box score with every player's line, and "Your game". Organizers and the super see every game; a player sees games they played in on published days, and in those games everyone's line.
- Changes: players used to see only their own match stats. Now the players in a game see each other's lines for that game. Season totals on Me stay private to the player and the organizers.
- Rejected: Team totals and own line only (keeps the old rule, asked and declined); putting games inside Me (organizers and the super need a way in too).
- Rests on: netlify/functions/game-view.mjs, buildDays in netlify/lib/gamedays.mjs (tests/test_gamedays.mjs), site/js/pages/games.mjs.

## 2026-11-19 · The Sign up tab is hidden; the WhatsApp list is the list
- Decided by: the designer (PR #41)
- Why: No one used it; the group says it's coming in WhatsApp.
- What: Sign up is gone from the nav and from Me for everyone. `#signup` still opens it, and the tables stay.
- Rests on: `hidden: true` on the signup entry in PAGES, site/js/app.js.

## 2026-11-22 · Every player watches every game on published game days
- Decided by: the designer (PRs #49 and #53)
- What: On published game days players and raters see every game: video, highlight and blooper reels, the game's tagged stats and box score. Unpublished days stay hidden. Only organizers and the super change anything on Games.
- Rejected: Only games a player played in (the 2026-11-15 default).
- Rests on: netlify/functions/game-view.mjs, site/js/pages/games.mjs.

## 2026-11-22 · Club emails when a game's video is up and when its stats are up
- Decided by: the designer (PRs #53 and #56)
- What: One email per game to everyone who may watch it when the video is up, and one when the super presses Done tagging. Each can be turned off on Settings. This is the one exception to "no notifications": at most two emails per game, about the game, never about the person's own use.
- Rests on: supabase/emails.sql, netlify/lib/email.mjs, the Settings page.

## 2026-11-29 · Plus ones, and organizers may add them
- Decided by: the designer (PRs #70, #73 and #74)
- What: Players who aren't core members are marked plus ones, with who brought them. Organizers may add new players only as plus ones; core members and deleting players stay with the super. A name close to an existing player (Nasser B ~ Nasser) is asked about and defaults to a new plus one rather than quietly becoming that player. All ratings and Match stats can show everyone, core members or plus ones.
- Rests on: supabase/plus_ones.sql, supabase/organizer_plus_ones.sql.

## 2026-12-08 · Player reels: each player sees and downloads only their own
- Decided by: the designer (PRs #83 to #85)
- What: A player reel is every tagged touch of one player on a game day, in played order or grouped by action. Players and raters get My reel on published days and can make their own reel's video file; the server forces their own player. Organizers can't make reel files; the super can make any.
- Rests on: supabase/player_reels.sql.

## 2026-12-13 · SetMe is turned into something clubs and coaches pay for
- Decided by: the designer (PR #88)
- What: A landing page at setme.club for coaches and players: what works today and what's coming, a pilot sign-up (Netlify Forms) and Book a call. The members' app moves to `/app/`; old links are forwarded. Next steps are in docs/action-items.md.
- Changes: context-setme.md was written for one group with no revenue; rewritten 2026-12-21.

## 2026-12-13 · Many clubs on one system, the club on every row (proposed, not confirmed)
- Decided by: Claude (recommended), not yet confirmed by the designer
- Why: Separate deployments mean every SQL upgrade run by hand per club, and fall over by about ten clubs.
- Rejected: A deployment per club (kept as a "dedicated" option for one big customer); a schema per club.
- Open: club or coach as the paying unit; path or subdomain. See docs/multi-club.md.

## 2026-12-13 · Modules and presets per club type (proposed, not built)
- Decided by: the designer asked for it; the split was Claude's proposal (PR #90)
- What: Roster, game days, team building, scores, video and stats, reels and development as modules; presets for pickup group, coach, club and solo player; pickup group and coach first. See docs/multi-club.md.

## 2026-12-14 · The new look: 1980s Olympic posters on Gruvbox
- Decided by: the designer (PRs #89, #91 and #92)
- What: Moscow 1980 and Seoul 1988 poster language: Gruvbox base, Seoul blue, a sunset stripe, pill buttons, bold italic headings, fixed action colours (serve blue, receive aqua, set yellow, hit orange, block purple, dig green, error red). No Olympic rings or ring-like circles. Light theme on warm paper (#f6f3ec). Main buttons yellow with navy text in light, burnt orange #ad521e in dark and on the landing page. The ball's yellow stays for the loader, setters and first place.
- Rejected: the cream wash in light (ill received); neon orange #fe8019 for main actions.
- Open: a new logo; whether the app defaults to dark.
- Rests on: site/style.css, site/landing.css, .impeccable/surfaces/site-index-html.md.

## 2026-12-14 · Usage tracking and an admin dashboard (planned)
- Decided by: the designer (PR #93)
- Why: To know who uses SetMe and how (docs/action-items.md).
- What: A usage table of actions only, never content (no rating values, no notes); one row per tagging session, never per touch; 90 days kept, then daily totals; members told in one plain line. An Admin page for the super.
- Changes: 2026-11-05 rejected usage counts as a measure of success. That still holds: usage is checked, never aimed at (no streaks, nothing to keep people in the app).

## 2026-12-14 · The super can download a game's video and its tagged touches
- Decided by: the designer (PRs #94 and #95)
- What: Download → Video (the original while it's kept, else the watching copy) and Touches (a spreadsheet, one row per touch). Download all touches on the To tag card. Super only.
- Rests on: site/js/touchcsv.mjs (tests/test_touchcsv.mjs), the video and game-view functions.

## 2026-12-17 · Technique analysis: models detect, code measures; frame-accurate tags first
- Decided by: the designer (PRs #96 to #98)
- What: Technique numbers come only from detected positions, never a language model's estimate. Touches are found where the ball's path bends; splitting paths into arcs found more touches but split too eagerly, so it's kept for reference only. The touch-by-touch review on the tag screen is kept but was slower than tagging by hand. Next: mark about 300 touches to the exact frame, then the evaluation harness. UI transitions are a separate project.
- Rests on: docs/technique-spec.md, vision/setme_vision/touches.py and arcs.py.

## 2026-12-21 · The game-day research is on hold
- Decided by: Claude (default during the docs tidy-up), easy to reverse
- Why: Its questions were about Sign up and the playing list, and Sign up has been hidden since 2026-11-19. The work has moved to coaches and video, where the coach conversations in action-items.md come first.
- Rejected: Deleting the plan; it stays in docs/research-plan-game-day.md for when game day is worked on again.

## 2026-12-21 · Three ways to use SetMe, and open ratings in coached teams
- Decided by: the designer
- What: SetMe comes in three versions: coached teams; pickup groups (today's club as it is, made to support many groups); and solo players, who watch their own games, track their touches and get a rating and averages for themselves (the rating is SetMe's, from their stats, since no one else rates them). Coaches use both video stats and the 0 to 1 skill ratings. Coaches may have assistants who rate with them, and one rating is enough to show a player. In a coached team the player sees their rating next to the team average, with who rated them and how; in a pickup group raters stay anonymous and the 2-rater minimum stays.
- Why: In a pickup group ratings balance teams, so raters stay hidden; in a coached team they're the coaches' assessment, given openly. A coached team stays together, so its average is a fair comparison, unlike a pickup group's weekly teams.
- Changes: the league-team preset is folded into one coached-team preset (Claude's suggestion). Ratings become their own module, apart from team building, so coaches get ratings without team building. See docs/multi-club.md.
- Open: whether assistants also tag and upload (the coach's choice is proposed); whether coached-team players see raters' notes (proposed: no, notes stay private to their writer).
- Same day: a solo player is compared with their own past games, never with other players.
- Same day: tagging is meant to be automatic, with the coach reviewing and correcting in a coached team, and the player reviewing their own touches in the solo version. Until touch finding is good enough, both tag by hand.

## 2026-12-21 · Goal one is automatic tagging, to 75%
- Decided by: the designer
- Why: Tagging by hand (about 50 minutes per 20-minute video) is what stands between SetMe and coaches or solo players using it. At 75% the product works: people review instead of tagging.
- What: Automatic tagging from A to Z: the touch, its action, its grade and who made it. Automatic grading is no longer parked. It comes before everything else in action-items.md. The 75% is scored on held-out games against frame-accurate marks.
- Same day: coaches and solo players track one team only. Their own players are named; the other side's touches are found (rallies and grades need them) but not named. Coaches are asked to film from behind the baseline on their own side.
- Same day: near side only for now. A set with the team on the far side isn't analysed; far side is a later version. The 75% is measured on near-side touches.
- Open: what exactly the 75% counts (proposed in action-items.md); how players are named in coached teams.

## 2026-12-21 · Most users will be coaches and solo players; pickup groups a smaller share
- Decided by: the designer
- What: Most users are expected to be solo players or coaches, so they come first when choosing what to build. Pickup groups are still supported and offered, as a much smaller share: today's club moves onto the many-club system as one, and other groups can use it. The solo player version moves from "later" to first, next to coached teams.
