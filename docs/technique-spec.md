# SetMe Technique Analysis: Build Spec

Date: 17 Dec 2026 · Owner: Naser Alqimlas · Status: ready to hand off, with the open issues at the end settled first

## What we are building

A technique layer on top of SetMe's existing touch detection. For each detected touch in an uploaded indoor volleyball
video, produce measured technique data:

- Ball flight arc vs ideal arc for sets, with an arc match score.
- Player pose track around each touch (joint positions per frame).
- Spike approach phases: long stride, takeoff, arm draw, contact, landing, air time.
- Set metrics: contact height, release point, tempo, distance from net.
- An overlay video: skeleton on the player, actual ball arc, ideal arc, phase labels.

Reference for the look: Instagram reel by techwithterryt, 16 Dec 2026, GPT Astra analysing volleyball clips. We are
building the measured version of that. Every number must come from detected positions, not a language model estimate.

## What already exists

- Rally detection: 279 of 342 rallies found (82%) across seven tagged games in two gyms, 80% on games not tuned on.
- Ball detector: YOLO trained on 1,995 checked frames from five games. On two held-out games it finds 85% of marked
  balls, 86% of its boxes are ball.
- Pipeline: colour/YOLO ball candidates, then ball flights, then rallies. Runs on Modal, roughly $0.05 to $0.12 per
  20-minute video.
- Ground truth: tagged games with rallies, touches, player, action, grade, time. Splits are by whole game, never by
  frame.
- Key fact: a flight is the segment between two touches. A touch is where one flight ends and the next begins. The
  current pipeline discards the joins. This build uses them.

## Scope

Indoor volleyball only. No beach. No ball landing or in/out calls. Those are parked. (Automatic grading was parked
here too; since 21 Dec 2026 it is part of goal one, automatic tagging: see action-items.md.)

## Workstreams

Run these in parallel. Each has one owner agent. Interfaces between them are the JSON schemas below. Do not change a
schema without updating this file. (See open issue 3: only parts can truly run in parallel.)

### A. Ball flight extraction

Input: existing ball detections per frame. Output: flights. A flight is a maximal run of ball positions between two
touches, with a fitted parabola.

Tasks:

- Take existing ball candidate tracks. Split at touch points using direction change and proximity to a player.
- Fit a parabola to each flight in image space. Record residuals.
- Mark flights with too few points or high residual as low confidence. Do not invent data for them.

Acceptance: on held-out tagged games, at least 85% of tagged touches are recovered as flight boundaries within 3
frames of the tagged time.

### B. Pose estimation

Input: video frames, player bounding boxes from existing detection, touch times from A. Output: joint positions per
frame for the touching player, for a window of 2 seconds before and 1 second after each touch.

Tasks:

- Evaluate MediaPipe Pose and YOLO-Pose on 200 frames from tagged games. Pick the one with fewer lost joints on
  jumping players. Record the comparison in the repo.
- Run pose only on the player crop, not full frames. Cost matters.
- Smooth joint tracks with a short median filter. Mark frames where a joint is occluded instead of guessing.

Acceptance: pose track present for at least 90% of touches in held-out games, with hip and shoulder joints tracked
through the jump for spikes.

### C. Set analysis

Input: flights from A where action is set, court calibration if available. Output per set: contact point, apex
height, tempo (contact to hitter contact), target zone, ideal arc, arc match score.

Tasks:

- Ideal arc: parabola from set contact point to the hitter contact point with apex at the height a coach would want
  for that set type. Start with one ideal per set type (quick, high outside, back set). Make the ideal heights config
  values, not constants in code.
- Arc match: 100 minus normalised area between actual and ideal curves, clamped 0 to 100. Document the formula in
  code and in the output metadata.
- Without court calibration, report heights in pixels relative to net height in frame. With calibration, report
  metres. Never mix the two in one field.

Acceptance: arc match scores on tagged sets are stable when the same video is processed twice (identical output), and
a coach reviewing 20 sets agrees the ranking of best to worst is sensible.

### D. Spike approach phases

Input: pose tracks from B for touches where action is hit. Output per spike: timestamps and measurements for long
stride, takeoff, arm draw, contact, landing, air time, jump height estimate.

Tasks:

- Long stride: penultimate step, measured as horizontal hip displacement between last two foot plants.
- Takeoff: first frame both feet off floor. Landing: first frame either foot back on floor. Air time is the
  difference.
- Arm draw: frame of maximum elbow flexion of the hitting arm before contact.
- Jump height: hip rise from standing hip height to peak, in pixels relative to player height in frame. Label it an
  estimate.

Acceptance: phase timestamps within 3 frames of manual tags on 30 tagged spikes.

### E. Overlay rendering

Input: original video, outputs from A to D. Output: MP4 with skeleton overlay, actual arc in one colour, ideal arc in
another, phase labels, and a metrics panel per touch.

Tasks:

- Render at source resolution and frame rate. No re-encoding quality loss beyond one pass.
- Design language: SetMe direction, Moscow 1980 and Seoul 1988 poster language with Gruvbox colours. No Olympic rings
  or ring-like circles.
- Every metric shown must be traceable to a field in the JSON output. Nothing decorative that looks like data.

Acceptance: overlay for a 20-minute video renders in under 5 minutes on Modal and costs under $0.20.

### F. Evaluation harness

Input: tagged games, outputs from A to D. Output: a report per run: touch boundary accuracy, pose coverage, phase
timing error, arc match distribution.

Tasks:

- One command runs the full pipeline on a held-out game and prints the report.
- Splits by whole game. Any tuning on a game removes it from held-out.
- Fail loudly if a metric regresses more than 2 points from the last recorded run.

Acceptance: a new agent can run the harness from the README alone.

## Data schemas

Flight:

```json
{
  "flight_id": "string",
  "start_frame": 0,
  "end_frame": 0,
  "points": [{"frame": 0, "x": 0.0, "y": 0.0}],
  "parabola": {"a": 0.0, "b": 0.0, "c": 0.0, "residual": 0.0},
  "confidence": "high | low"
}
```

Touch:

```json
{
  "touch_id": "string",
  "frame": 0,
  "player_id": "string",
  "action": "receive | set | hit | block | dig | serve",
  "flight_in": "flight_id or null",
  "flight_out": "flight_id or null"
}
```

Set metrics:

```json
{
  "touch_id": "string",
  "set_type": "quick | high_outside | back | other",
  "contact_frame": 0,
  "apex_height_px": 0.0,
  "tempo_s": 0.0,
  "arc_match": 0,
  "units": "px_relative_to_net | metres"
}
```

Spike phases:

```json
{
  "touch_id": "string",
  "long_stride_frame": 0,
  "takeoff_frame": 0,
  "arm_draw_frame": 0,
  "contact_frame": 0,
  "landing_frame": 0,
  "air_time_s": 0.0,
  "jump_height_estimate_px": 0.0
}
```

## UI transitions

Reference: Instagram reel by theecommguy, 10 high-craft transitions. Use these where they fit the product, not
everywhere (see open issue 4):

- Skeleton handoff for video processing: the shimmer reveals the touch list and overlay as results land, no hard swap
  from loading to done.
- Button to progress for upload: the upload button becomes the progress bar, then turns back into the button.
- Tab pill glide for stats views (touches, sets, spikes): front edge of the pill moves first, back edge catches up.
- Origin-aware menu for player cards: the menu grows from the player row or court position clicked.
- Search expand for player search: icon unrolls into the field.
- Velocity tilt for dragging players between teams in the balancer: the card tilts with drag speed.
- Hold to confirm for destructive actions (delete video, delete game): press and hold, release early and it drains
  back.
- Toggle squash for settings toggles: knob stretches as it slides, lands round.
- Magnetic button on desktop landing page primary call to action only. Not in the app.
- Liquid fill for rating or arc match dials: fills like a glass and settles. Use sparingly, one place.

Motion must never delay data. If a transition makes a coach wait to see a number, cut the transition.

## Rules for the swarm

- Read this file and the existing pipeline code before writing anything.
- One workstream per agent. Integrate through the schemas, not through shared code edits.
- No language model in the measurement path. Models detect, code measures.
- Every number in the output must be reproducible from the input video and config.
- Report accuracy on held-out games with every change. No accuracy claim without the harness output.
- If a workstream is blocked, say exactly what input is missing. Do not fake it with placeholder data that looks real.
- Keep Modal cost per 20-minute video under $0.30 total, pipeline plus overlay.

## Definition of done

A coach uploads a 20-minute indoor match video and gets: touch list, set arc match scores, spike phase breakdowns, and
an overlay video, with accuracy numbers from the harness attached. Correction time for a human reviewing the output is
under 10 minutes.

---

## Open issues and notes (17 Dec 2026)

Where things stood when this spec was written, and what has to be settled before the acceptance bars mean anything.

### Where touch finding is today (Workstream A)

- `vision/setme_vision/balls.py` caches every frame's ball candidates (`game.balls.npz`); `touches.py` finds touches
  where the ball's path bends sharply or it vanishes through a touch; `touch_eval.py` scores against exported tags.
- Tuned on games 57 and 73; held-out 31 and 56 score the same: about 60 to 78% of tags with their own time are found,
  17 to 20 points over a luck baseline (the same touches shifted 3 s). That's what a blunt ruler can show, not
  the method's true accuracy.
- Splitting each rally's ball path into the fewest clean arcs (`vision/setme_vision/arcs.py`, the "flight boundary"
  idea in A) found more tagged touches (up to 83%) but split too eagerly: only 5 to 8 points over luck. Bends stay
  for now.
- About 1 rally in 10 has the ball nearly unseen, and soft touches (a free ball, a dig into the net) barely bend the
  path. Ideas not yet tried: a touch on the other side whenever the ball crosses the net; a touch where the ball
  stops dead or drops; dropping floor bounces.
- The touch-by-touch review on the tag screen (J, X, K) was tried on game 77 and was slower than tagging by hand: too
  many misses and false stops. Kept, but not the way forward until A is much better.

### 1. Ground truth isn't fine enough for "within 3 frames" (blocks A, D and F)

Today's tags are pressed after the touch is seen: 0.3 to 1 s late (10 to 30 frames), and about a third share one time
with other touches (entered at one paused moment). Nothing can be scored to 3 frames against them. Needed first:

- About 300 touches across 3 or 4 games marked on the exact contact frame (the tag screen steps frame by frame with
  < and >; a dedicated "mark exact touch" mode would make it fast).
- About 30 spikes with takeoff, contact and landing frames, for D.

Roughly an hour of careful marking, which can be split between people. Without it, A, D and F can't honestly pass or
fail.

### 2. Originals and camera placement decide B and D

- Original uploads are deleted 7 days after analysis; what's left is a 720p copy. Pose on a far-side hitter at 720p
  loses joints constantly. Technique analysis needs the originals kept (a storage cost decision, perhaps per plan).
- From behind the baseline, far-court hitters are small and the net hides their feet; "both feet off the floor" and
  stride need a side or corner view at a decent size. The pilot should tell coaches where to put the camera, and the
  harness should report results per camera angle.
- (21 Dec 2026) Decided: near side only for now. The team being analysed is always on the camera's side, filmed
  from behind its own baseline; far side is a later version. Acceptance bars are measured on near-side touches.

### 3. Only part of it can run in parallel

B needs touch times from A; C and D need actions and pose; E needs everything. The rule against placeholder data
rules out building C, D and E against fake inputs. What can start alongside A: the pose model comparison in B (on
frames around tagged touches) and the harness in F.

### 4. UI transitions are a separate project

They don't belong in the measurement spec. Designs are shown before any are built.

### 5. Held-out games need refreshing

Games 57 and 73 have been tuned on; 31 and 56 have been run once as held-out and should stay untouched. New tagged
games (with the frame-accurate marks above) should be added as held-out as tuning continues.

### 6. "Who" stays out for now

(Added 21 Dec 2026.) The solo player version needs only "which touches are mine": one person to follow, perhaps
from a shirt colour or number they give. That may come before naming every player for coached teams.

Pose for "the touching player" means the person nearest the ball at the contact frame: geometry, not identity. The
`player_id` field stays empty until naming players is taken on (court position plus the rotation SetMe already knows
is the most promising route).

### Order of work

1. Frame-accurate ground truth (a "mark exact touch" mode on the tag screen, then one game marked).
2. The harness (F) against it: one command, report per game and camera angle, fails on regressions.
3. A, improved against the new ruler, aiming for 85% within 3 frames.
4. The pose model comparison for B, on 200 frames.
5. C (set arcs), then D (spike phases), then E (overlay).
