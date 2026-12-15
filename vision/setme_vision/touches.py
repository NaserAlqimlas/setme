"""Touches: the moments something hit the ball, found from where the ball was in each frame (balls.py).

Between touches the ball flies on a smooth curve. A touch breaks it: the ball's velocity jumps (a set sent back up, a
hit driven down, a pass that kills a serve's speed). So the finder follows the ball's track and looks for points where
the velocity just before differs a lot from the velocity just after. When a player's body hides the ball through a
touch, its track ends and a new one starts somewhere the old one wasn't heading: that's a touch too.

Positions are in frame heights (0 top, 1 bottom), times in seconds.

    python -m setme_vision.touches game.mp4     # after python -m setme_vision.balls game.mp4

writes game.touches.json: the rallies found and the touches in them, for the tag screen (Load rally times), which
jumps from touch to touch (J) instead of playing the whole game.
"""
import argparse
import json
from pathlib import Path

from dataclasses import dataclass

import numpy as np

from .segment import Settings, segment
from .track import Track, TrackSettings, flights_of, track


@dataclass
class TouchSettings:
    min_conf: float = 0.25     # detector confidence a candidate needs to be followed
    side: int = 4              # points fitted on each side of a possible touch
    min_turn: float = 0.9      # velocity change (frame heights a second) that counts as a touch
    rel_turn: float = 0.6      # ... and as a share of the faster of the two speeds
    min_speed: float = 0.4     # the ball must fly at least this fast on one side (not held or rolling)
    merge: float = 0.25        # seconds: touches closer than this are one
    hidden_gap: float = 0.7    # seconds a ball can vanish through a touch and still be followed
    hidden_miss: float = 0.12  # how far (frame heights) the new track starts from where the old was heading
    min_track: int = 6         # points a track needs to count


# Tuned on two tagged games (57 and 73, Dec 2026) against tags shifted 3 s as a luck baseline; held-out games 31 and 56
# scored the same (about 17 to 20 points over luck). Proposes about one touch per tagged touch inside rallies.
TUNED = TouchSettings(min_conf=0.25, side=8, min_turn=0.3, rel_turn=0.5, min_speed=0.2, hidden_miss=0.1, merge=0.25)
# Rally finding from the same tracks, with the settings tuned for the trained detector (yolo-comparison, Nov 2026).
RALLY_TRACK = TrackSettings(max_wobble=0.01, min_speed=0.3)
RALLY = Settings(gap=3.0, min_len=3.0, min_speed=0.5)
VERSION = 1


@dataclass
class Touch:
    t: float
    x: float
    y: float
    strength: float           # velocity change, frame heights a second
    kind: str                 # 'turn': seen on the curve; 'hidden': across a gap in the track

    def as_dict(self):
        return {'t': round(self.t, 3), 'x': round(self.x, 4), 'y': round(self.y, 4), 'strength': round(self.strength, 2), 'kind': self.kind}


def frames_of(rows, min_conf):
    """balls.py rows -> [(t, [(x, y), ...])] for the tracker, confident candidates only."""
    rows = rows[rows[:, 5] >= min_conf]
    out = []
    if not len(rows):
        return out
    order = np.argsort(rows[:, 0], kind='stable')
    rows = rows[order]
    cuts = np.flatnonzero(np.diff(rows[:, 0])) + 1
    for g in np.split(rows, cuts):
        out.append((float(g[0, 0]), [(float(x), float(y)) for x, y in g[:, 1:3]]))
    return out


def _vel(t, v, at):
    """Velocity at time `at` from a quadratic (or line, when short) fit of v over t."""
    tt = t - at
    deg = 2 if len(t) >= 4 else 1
    c = np.polyfit(tt, v, deg)
    return c[-2]


def signal(tr, side):
    """For each point of a track: (t, x, y, velocity change, faster speed), or nan where it can't be judged (too near
    an end, or a gap inside the fitted stretch). Depends only on the track and `side`, so it's worked out once."""
    p = np.asarray(tr.points, float)
    n, k = len(p), side
    out = np.full((n, 5), np.nan)
    out[:, :3] = p
    for i in range(k, n - k):
        L, R = p[i - k:i + 1], p[i:i + k + 1]
        if L[-1, 0] - L[0, 0] > 0.5 or R[-1, 0] - R[0, 0] > 0.5:
            continue
        vl = np.array([_vel(L[:, 0], L[:, 1], p[i, 0]), _vel(L[:, 0], L[:, 2], p[i, 0])])
        vr = np.array([_vel(R[:, 0], R[:, 1], p[i, 0]), _vel(R[:, 0], R[:, 2], p[i, 0])])
        out[i, 3] = np.hypot(*(vr - vl))
        out[i, 4] = max(np.hypot(*vl), np.hypot(*vr))
    return out


def turns(tr, s, sig=None):
    """Touches seen on one track's curve -> [Touch]. sig: signal(tr, s.side), when already worked out."""
    sig = signal(tr, s.side) if sig is None else sig
    dv, fast = sig[:, 3], sig[:, 4]
    with np.errstate(invalid='ignore'):
        ok = (fast >= s.min_speed) & (dv >= s.min_turn) & (dv >= s.rel_turn * fast)
    return [Touch(float(t), float(x), float(y), float(d), 'turn') for t, x, y, d, _ in sig[ok]]


def hidden(tracks, s):
    """Touches across a gap: a track ends and another starts soon after, not where the first was heading."""
    found = []
    ts = sorted(tracks, key=lambda tr: tr.points[0][0])
    for a in ts:
        ta, xa, ya = a.points[-1]
        nxt = [b for b in ts if 0 < b.points[0][0] - ta <= s.hidden_gap]
        if not nxt:
            continue
        b = min(nxt, key=lambda b: b.points[0][0])
        tb, xb, yb = b.points[0]
        px, py = a.predict(tb)
        miss = float(np.hypot(px - xb, py - yb))
        if miss >= s.hidden_miss:
            found.append(Touch((ta + tb) / 2, (xa + xb) / 2, (ya + yb) / 2, miss / max(tb - ta, 1e-3), 'hidden'))
    return found


def merge(touches, gap):
    """Touches closer than gap seconds -> the strongest of them."""
    out = []
    for tc in sorted(touches, key=lambda x: x.t):
        if out and tc.t - out[-1].t < gap:
            if tc.strength > out[-1].strength:
                out[-1] = tc
        else:
            out.append(tc)
    return out


def moving(tr, s):
    """A track that moves like a ball at some point (not a head, a still ball on the floor or a light)."""
    p = np.asarray(tr.points, float)
    if len(p) < s.min_track:
        return False
    span = p[-1, 0] - p[0, 0]
    reach = float(np.hypot(np.ptp(p[:, 1]), np.ptp(p[:, 2])))
    return span > 0 and reach >= 0.05


def inside(area, x, y):
    """Point in polygon (area: [(x, y)] in frame heights)."""
    n, hit = len(area), False
    for i in range(n):
        (x1, y1), (x2, y2) = area[i], area[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            hit = not hit
    return hit


def ours(tr, area, share=0.3):
    """A track that spends some of its time over our court (area), not one on the next court along."""
    if area is None:
        return True
    return sum(inside(area, x, y) for _, x, y in tr.points) >= share * len(tr.points)


def find(rows, s=None, ts=None, area=None):
    """balls.py rows -> ([Touch], tracks). area: our court and the air above it (frame heights), to ignore the
    next court's ball; None looks everywhere."""
    s = s or TouchSettings()
    ts = ts or TrackSettings(window=s.min_track)
    tracks = [tr for tr in track(frames_of(rows, s.min_conf), ts) if moving(tr, s) and ours(tr, area)]
    found = [tc for tr in tracks for tc in turns(tr, s)] + hidden(tracks, s)
    return merge(found, s.merge), tracks


def rallies_of(rows, duration=None, min_conf=0.25, area=None):
    """balls.py rows -> [Rally], from the flights of the confident candidates' tracks."""
    tracks = [tr for tr in track(frames_of(rows, min_conf), RALLY_TRACK) if ours(tr, area)]
    return segment([f for tr in tracks for f in flights_of(tr, RALLY_TRACK)], duration, RALLY)


def in_rallies(touches, rallies, pad=0.5):
    """Only the touches inside a rally (with pad seconds either side): between rallies the ball is bounced and rolled."""
    return [tc for tc in touches if any(r.start - pad <= tc.t <= r.end + pad for r in rallies)]


def area_of(video):
    """Our court for this video, from game.court.json: its 'area' polygon (video pixels) when marked, else the area
    worked out from its corners. None when the court isn't marked (then the whole frame)."""
    from . import court
    import cv2
    p = court.court_file(video)
    if not p.exists():
        return None
    data = json.loads(p.read_text())
    cap = cv2.VideoCapture(str(video)); w, h = cap.get(cv2.CAP_PROP_FRAME_WIDTH), cap.get(cv2.CAP_PROP_FRAME_HEIGHT); cap.release()
    poly = data.get('area') or court.search_area(data['corners'], (w, h))
    return [(x / h, y / h) for x, y in poly]


def result(name, duration, rallies, touches):
    """What game.touches.json holds: rallies like game.rallies.json (so the tag screen loads it the same way), and touches."""
    return {'version': VERSION, 'video': name, 'duration': round(duration, 2),
            'rallies': [r.as_dict() for r in rallies], 'touches': [tc.as_dict() for tc in touches]}


def main(argv=None):
    from . import balls
    ap = argparse.ArgumentParser(prog='setme_vision.touches', description='Find the touches in a game video.')
    ap.add_argument('video')
    ap.add_argument('--out', help='where to write (default: game.touches.json next to the video)')
    a = ap.parse_args(argv)
    video = Path(a.video)
    cached = balls.load(video)
    if cached is None:
        raise SystemExit(f'Run python -m setme_vision.balls {video} first')
    rows, _, duration = cached
    area = area_of(video)
    rallies = rallies_of(rows, duration, area=area)
    touches = in_rallies(find(rows, TUNED, area=area)[0], rallies)
    out = Path(a.out) if a.out else video.with_suffix('.touches.json')
    out.write_text(json.dumps(result(video.name, duration, rallies, touches), indent=1))
    print(f'{video.name}: {len(rallies)} rallies, {len(touches)} touches -> {out}')


if __name__ == '__main__':
    main()
