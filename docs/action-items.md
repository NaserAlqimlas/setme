# Action items

What's still to do for turning SetMe into something clubs and coaches pay for. Tick items off as they're done; add
the date and what was learned next to each. Started 13 December 2026.

## Video stats: find out what's true before building

- [ ] Run the tagging-pace query (in this conversation, 13 Dec) on the tagged games: seconds per rally vs per touch.
      A 20-minute video takes about 50 minutes to tag today. Decides whether "time saved" is the pitch.
- [ ] Time one tagging session split into watching, deciding who touched it, and grading.
- [ ] Score `suggestAction` (stats.mjs) against the tagged actions: the free baseline for automatic actions.
- [ ] Rally finding counted by touches, not rallies: how many tagged touches fall outside every found rally.
- [ ] How late tags are pressed: the gap between a tag's time and the real touch, for the touch-matching window.
- [ ] Re-tag two or three rallies per game completely, to check the tags don't skip touches.
- [ ] Freeze the evaluation set: whole games kept aside, results per game, near and far side apart.
- [ ] Touch candidates from the breaks in the ball's curve before flights are joined (`track.py`, `join`),
      scored on held-out games; ball hidden vs real touch scored apart.
- [ ] Debugging overlay: detected flights and touch candidates over the video, next to the tags.

## Technique analysis (see technique-spec.md)

- [ ] Frame-accurate ground truth: a "mark exact touch" mode on the tag screen, then about 300 touches on 3 or 4
      games and 30 spikes (takeoff, contact, landing) marked to the frame.
- [ ] Decide whether to keep original uploads (needed for pose; today deleted 7 days after analysis).
- [ ] The evaluation harness, then flight boundaries (A) to 85% within 3 frames, then pose (B), sets (C), spikes (D),
      overlay (E).

## Market

- [ ] Look at what Balltime, Hudl and others do and charge today.
- [ ] Talk to two or three coaches: what they'd pay for, one player's touches or the whole team, which actions.
- [ ] Decide the action list with a coach (dig vs receive on a free ball, block touch vs attack error).
- [ ] Decide what's graded: every touch, some actions, or none (grading is most of the watching).

## Many clubs and scaling (see multi-club.md)

- [ ] Decide: is the paying unit a club or a coach with several teams; path or subdomain.
- [ ] Make the repo private.
- [ ] Move SQL upgrades to Supabase CLI migrations, with a staging project.
- [ ] `clubs` and `memberships`; `club_id` on every table (default club 1, so nothing breaks).
- [ ] Club owner role split from platform admin.
- [ ] Server helper bound to a club, and a two-club leak test per function.
- [ ] Club in the site's address; club picker; per-club settings (ball colour, weights, features, retention).
- [ ] R2 keys by club; video jobs counted and capped per club.
- [ ] Error reporting and alerts; rate limits on heavy functions.
- [ ] Terms, privacy and consent for uploaded video and for training on corrections.
- [ ] Later, after a pilot pays: self-serve club sign-up, billing.

## What each user gets (see multi-club.md, modules and presets)

- [ ] Split the app into modules: roster, game days, team building, scores, video and stats, reels, development.
- [ ] `clubs.type` and `clubs.modules`; each page in `PAGES` names its module; functions check the module too.
- [ ] Setup question "What are you using SetMe for?" picks a preset; club settings to change it.
- [ ] Presets first for pickup group (everything) and coach (roster, video and stats, reels, development).
- [ ] A home screen per type and role: organizer, coach, player.
- [ ] Words per club type (game day, session or match; group, squad or team).
- [ ] Later: club/team and solo player presets; a personal Me area across clubs.
- [ ] Later, for coaches: practice vs match videos, shared notes and goals, progress over weeks, send a player
      their reel, several teams under one coach.

## Usage tracking (who uses SetMe, and how)

- [ ] Landing page visits: Cloudflare Web Analytics (free, no cookies) or Netlify Analytics ($9 a month). Pick one;
      Cloudflare needs a free account and its token.
- [ ] A `usage` table in Supabase: person, club, event, page, time, small optional detail. Upgrade SQL safe to run
      again; the app works before it runs.
- [ ] `track()` in the app for moments, not motion: pages opened and real actions (teams built, scores saved,
      video uploaded, reel made, stats viewed, pilot form sent). One row per tagging session, never per touch.
      Actions only, never content: no rating values, no notes.
- [ ] Keep events 90 days; a nightly job rolls older ones into daily totals per person and feature, kept for good.
      Indexes by time, person and club.
- [ ] A Usage tab on Users (super only): active this week and month, each person's last visit, which features
      are used and by whom, drop-off from invite to second week, game-day timing (list to teams to first score),
      video uploads, tagging minutes per video, reels made.
- [ ] Quick win first: each member's last sign-in (Supabase already records it) on the Users page.
- [ ] One plain line in the app telling members that usage is recorded to improve SetMe.

## Admin dashboard (super only; later the platform admin across clubs)

- [ ] An Admin page in SetMe, backed by one function that gathers everything with the secret key, super only.
- [ ] Usage: active this week and month, last visits, new and gone-quiet members, features by role, drop-off
      from invite to coming back (from the usage table).
- [ ] Pilot and growth: pilot sign-ups saved to Supabase too (not only Netlify Forms), each marked contacted, in
      pilot or declined; landing page visits next to sign-ups.
- [ ] Video: uploads, analyses done, failed or stuck, R2 storage and its cost, processing time a month as a Modal
      cost estimate, videos still to tag and tagging minutes per video.
- [ ] Health: which SQL upgrades have run and which are missing (checked against the database), failed emails,
      function errors, invites never accepted.
- [ ] Club data: game days and games, tagged vs untagged, players with too few raters, unlinked accounts,
      duplicate-looking players.
- [ ] First: the SQL-upgrade check and the video health section (useful before any usage data exists).

## Brand

- [ ] New logo for the new design language (1980s Olympic poster, indoor volleyball): replace the ball mark in
      `site/icon.svg`, the app's inline symbol (`site/app/index.html`), the landing page and the share images.
- [ ] Tag screen action buttons in the action colours (serve blue, receive aqua, set yellow, hit orange, block
      purple, dig green, error red).
- [ ] Decide whether the app defaults to dark (the video-review look) or keeps following the device.

## Parked

- In/out calls and landing spots (79% near half, 55% far half).
- Automatic grading.
- Ball-flight arcs as a feature (build only the debugging overlay for now).
