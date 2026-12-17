"""Touches from arcs: between two touches the ball flies on one clean arc, so a rally's ball path is split into the
fewest arcs that fit it, and every place one arc ends and the next begins is a touch.

Unlike looking for sharp bends (touches.py turns), this also catches soft touches (a gentle set or free ball can't be
fitted by the same arc either) and touches hidden behind a player (the touch goes where the arc before and the arc
after meet).

An arc is a quadratic in time for x and for y (a thrown ball under gravity, as the camera sees it over a second or
two). Splitting is the best total of: how far the points stray from their arcs (in units of NOISE), plus PENALTY for
every extra arc. Worked out exactly with sums kept as running totals, so any stretch's fit costs the same to check.
Positions are in frame heights, times in seconds.
"""
from dataclasses import dataclass

import numpy as np

from .touches import Touch, frames_of, moving, ours
from .track import TrackSettings, track


@dataclass
class ArcSettings:
    min_conf: float = 0.25
    noise: float = 0.004       # frame heights: how far a detected ball strays from its true spot
    penalty: float = 40.0      # cost of one more arc (one more touch)
    min_points: int = 4        # an arc needs this many points
    max_arc: float = 3.0       # seconds: longest one arc can last
    max_gap: float = 1.0       # seconds without the ball inside one arc


class Sums:
    """Running sums for least-squares quadratics over any stretch [i, j) of points."""
    def __init__(self, t, x, y):
        T = np.vstack([t ** k for k in range(5)])                 # t^0..t^4
        self.T = np.hstack([np.zeros((5, 1)), np.cumsum(T, axis=1)])
        self.X = np.hstack([np.zeros((3, 1)), np.cumsum(np.vstack([x * t ** k for k in range(3)]), axis=1)])
        self.Y = np.hstack([np.zeros((3, 1)), np.cumsum(np.vstack([y * t ** k for k in range(3)]), axis=1)])
        self.XX = np.concatenate([[0], np.cumsum(x * x)])
        self.YY = np.concatenate([[0], np.cumsum(y * y)])

    def fit(self, i, j):
        """-> (sum of squared misses, coefficients for x, coefficients for y) for points i..j-1 (lowest power first)."""
        s = self.T[:, j] - self.T[:, i]
        A = np.array([[s[a + b] for b in range(3)] for a in range(3)])
        bx, by = self.X[:, j] - self.X[:, i], self.Y[:, j] - self.Y[:, i]
        try:
            cx, cy = np.linalg.solve(A, bx), np.linalg.solve(A, by)
        except np.linalg.LinAlgError:
            return np.inf, None, None
        sse = (self.XX[j] - self.XX[i] - cx @ bx) + (self.YY[j] - self.YY[i] - cy @ by)
        return max(0.0, float(sse)), cx, cy


def split(t, x, y, s=None):
    """One rally's ball points (in time order) -> [(i, j)]: the arcs, as stretches of points [i, j)."""
    s = s or ArcSettings()
    n = len(t)
    if n < s.min_points:
        return []
    t0 = t[0]
    sums = Sums(t - t0, x, y)
    best = np.full(n + 1, np.inf)
    best[0] = 0.0
    back = np.zeros(n + 1, int)
    gaps = np.diff(t)
    for j in range(s.min_points, n + 1):
        for i in range(j - s.min_points, -1, -1):
            if t[j - 1] - t[i] > s.max_arc:
                break
            if i < j - 1 and gaps[i:j - 1].max() > s.max_gap:
                break
            if not np.isfinite(best[i]):
                continue
            sse, _, _ = sums.fit(i, j)
            c = best[i] + sse / s.noise ** 2 + s.penalty
            if c < best[j]:
                best[j], back[j] = c, i
        # Points that fit no arc (a stray detection) may be left out, at the cost of one arc.
        if best[j - 1] + s.penalty < best[j]:
            best[j], back[j] = best[j - 1] + s.penalty, -(j - 1) - 1
    out, j = [], n
    while j > 0:
        i = back[j]
        if i < 0:
            j = -i - 1
            continue
        out.append((i, j)); j = i
    return out[::-1]


def meet(t, x, y, a, b, sums):
    """Where arc a ends and arc b begins -> (t, x, y): the time between them when they're closest."""
    (ia, ja), (ib, jb) = a, b
    _, ax, ay = sums.fit(ia, ja)
    _, bx, by = sums.fit(ib, jb)
    lo, hi = t[ja - 1], t[ib]
    if hi - lo < 1e-3:
        return float(lo), float(x[ja - 1]), float(y[ja - 1])
    ts = np.linspace(lo, hi, 25)
    d = np.hypot(np.polyval(ax[::-1], ts) - np.polyval(bx[::-1], ts), np.polyval(ay[::-1], ts) - np.polyval(by[::-1], ts))
    k = int(np.argmin(d))
    return float(ts[k]), float(np.polyval(ax[::-1], ts[k])), float(np.polyval(ay[::-1], ts[k]))


def ball_path(tracks, start, end):
    """The ball's points between start and end, from the tracks: where two tracks overlap, the longer one's."""
    pts = {}
    for tr in sorted(tracks, key=lambda tr: len(tr.points)):
        for p in tr.points:
            if start <= p[0] <= end:
                pts[round(p[0], 3)] = p
    if not pts:
        return np.zeros((0, 3))
    return np.asarray([pts[k] for k in sorted(pts)], float)


def touches_in(tracks, rallies, s=None):
    """[Touch] for every rally: each place one arc ends and the next begins, plus the start of the first arc (the serve)."""
    s = s or ArcSettings()
    out = []
    for r in rallies:
        p = ball_path(tracks, r.start, r.end)
        if len(p) < s.min_points:
            continue
        t, x, y = p[:, 0] - r.start, p[:, 1], p[:, 2]
        arcs = split(t, x, y, s)
        if not arcs:
            continue
        sums = Sums(t - t[0], x, y)
        i0 = arcs[0][0]
        out.append(Touch(float(t[i0] + r.start), float(x[i0]), float(y[i0]), 0.0, 'start'))
        for a, b in zip(arcs, arcs[1:]):
            tt, xx, yy = meet(t - t[0], x, y, a, b, sums)
            out.append(Touch(tt + t[0] + r.start, xx, yy, 1.0, 'arc'))
    return out


def find(rows, rallies, s=None, area=None):
    """balls.py rows and found rallies -> ([Touch], tracks)."""
    s = s or ArcSettings()
    tracks = [tr for tr in track(frames_of(rows, s.min_conf), TrackSettings(window=s.min_points)) if moving(tr, type('S', (), {'min_track': s.min_points})) and ours(tr, area)]
    return touches_in(tracks, rallies, s), tracks
