"""Scores found touches against the tags exported from SetMe (Games, Download touches).

Tag times aren't all exact: a third of touches share a time with the next ones (several entered at one paused
moment). So matching keeps each rally's order, and gives each tag a window:
  - a touch with a time of its own: from `early` seconds before it to `late` after;
  - a group sharing one time: anywhere from the previous tag's time to that time (plus `late`).
Found touches are matched to tags in order, as many as possible (like lining up two sequences). Found touches inside a
tagged rally that match nothing are extra; ones outside every rally are counted apart (the rally finder drops most).

    python -m setme_vision.touch_eval game.mp4 [game-touches.csv] [--start --stop]
"""
import argparse
import csv
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from . import balls
from .touches import TouchSettings, find

PAD = 2.0   # seconds around a rally's first and last tag that still belong to it


@dataclass
class Tag:
    rally: int
    t: float
    lo: float
    hi: float
    action: str
    side: str
    own: bool        # has a time of its own (not shared with another touch)


def load_tags(path, early=1.0, late=0.5):
    rows = list(csv.DictReader(open(path, encoding='utf-8-sig')))
    by = defaultdict(list)
    for r in rows:
        if r['t']:
            by[int(r['rally'])].append(r)
    rallies = {}
    for k, rs in sorted(by.items()):
        ts = [float(r['t']) for r in rs]
        tags = []
        for i, r in enumerate(rs):
            t = ts[i]
            shared = ts.count(t) > 1
            prev = max([u for u in ts[:i] if u < t], default=ts[0] - PAD)
            lo, hi = (prev - 0.2, t + late) if shared else (t - early, t + late)
            tags.append(Tag(k, t, lo, hi, r['action'], r['side'], not shared))
        rallies[k] = tags
    return rallies


def match(tags, found):
    """Order-keeping matching of one rally's tags and found touch times -> [(tag index, found index)]."""
    n, m = len(tags), len(found)
    best = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            fit = tags[i - 1].lo <= found[j - 1] <= tags[i - 1].hi
            best[i][j] = max(best[i - 1][j], best[i][j - 1], best[i - 1][j - 1] + 1 if fit else -1)
    pairs, i, j = [], n, m
    while i and j:
        fit = tags[i - 1].lo <= found[j - 1] <= tags[i - 1].hi
        if fit and best[i][j] == best[i - 1][j - 1] + 1:
            pairs.append((i - 1, j - 1)); i -= 1; j -= 1
        elif best[i][j] == best[i - 1][j]:
            i -= 1
        else:
            j -= 1
    return pairs[::-1]


def score(rallies, times, start=None, stop=None):
    """rallies: load_tags(); times: found touch times -> dict of counts and per-action recall."""
    times = sorted(times)
    windows = {k: (tags[0].t - PAD, tags[-1].t + PAD) for k, tags in rallies.items()
               if (start is None or tags[0].t >= start) and (stop is None or tags[-1].t <= stop)}
    inside, used = defaultdict(list), set()
    for t in times:
        for k, (a, b) in windows.items():
            if a <= t <= b:
                inside[k].append(t); used.add(t); break
    out = {'tags': 0, 'found': 0, 'extra': 0, 'outside': 0, 'own': 0, 'own_found': 0, 'offsets': [],
           'by_action': defaultdict(lambda: [0, 0]), 'rallies': len(windows)}
    for k in windows:
        tags, f = rallies[k], inside[k]
        pairs = match(tags, f)
        out['tags'] += len(tags); out['found'] += len(pairs); out['extra'] += len(f) - len(pairs)
        hit = {i for i, _ in pairs}
        for i, tg in enumerate(tags):
            out['by_action'][tg.action][0] += 1
            out['by_action'][tg.action][1] += i in hit
            out['own'] += tg.own
            out['own_found'] += tg.own and i in hit
        out['offsets'] += [f[j] - tags[i].t for i, j in pairs if tags[i].own]
    a, b = (start or 0), (stop or 1e9)
    out['outside'] = sum(1 for t in times if t not in used and a <= t <= b)
    return out


def report(name, r):
    pct = lambda a, b: f'{a / b:.0%}' if b else '-'
    acts = ', '.join(f'{k} {v[1]}/{v[0]}' for k, v in sorted(r['by_action'].items()))
    return (f"{name}: found {r['found']}/{r['tags']} ({pct(r['found'], r['tags'])}), extra {r['extra']} in rallies, "
            f"{r['outside']} outside; own-time tags {r['own_found']}/{r['own']} ({pct(r['own_found'], r['own'])}) | {acts}")


def main(argv=None):
    ap = argparse.ArgumentParser(prog='setme_vision.touch_eval')
    ap.add_argument('video')
    ap.add_argument('tags', nargs='?')
    ap.add_argument('--start', type=float)
    ap.add_argument('--stop', type=float)
    a = ap.parse_args(argv)
    video = Path(a.video)
    cached = balls.load(video)
    if cached is None:
        raise SystemExit(f'Run python -m setme_vision.balls {video} first')
    rows, _, _ = cached
    tags = Path(a.tags) if a.tags else video.with_name(video.stem + '-touches.csv')
    found, _ = find(rows, TouchSettings())
    print(report(video.stem, score(load_tags(tags), [tc.t for tc in found], a.start, a.stop)))


if __name__ == '__main__':
    main()
