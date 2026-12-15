"""Touch finding on made-up ball paths, and scoring against tags whose times aren't all exact."""
import numpy as np

from setme_vision.touch_eval import Tag, load_tags, match, score
from setme_vision.touches import TouchSettings, find, merge, Touch


def flight(t0, t1, x0, y0, vx, vy, g=1.2, fps=30):
    t = np.arange(t0, t1, 1 / fps)
    tt = t - t0
    return [(float(a), x0 + vx * b, y0 + vy * b + 0.5 * g * b * b) for a, b in zip(t, tt)]


def rows_of(points, conf=0.8):
    return np.asarray([(t, x, y, 0.01, 0.01, conf) for t, x, y in points], np.float32)


def test_a_smooth_flight_has_no_touch():
    found, _ = find(rows_of(flight(0, 1.5, 0.2, 0.6, 0.5, -1.0)))
    assert found == []


def test_a_ball_sent_back_up_is_a_touch():
    a = flight(0, 1.0, 0.2, 0.4, 0.4, -0.6)                 # rising, then falling
    t, x, y = a[-1]
    b = flight(1.0 + 1 / 30, 2.0, x, y, -0.3, -1.2)        # hit back up and the other way
    found, _ = find(rows_of(a + b))
    assert len(found) == 1 and abs(found[0].t - 1.0) < 0.1


def test_a_ball_hidden_through_a_touch_is_a_touch():
    a = flight(0, 1.0, 0.2, 0.4, 0.4, -0.6)
    t, x, y = a[-1]
    b = flight(1.4, 2.4, x + 0.02, y - 0.05, -0.5, -1.4)   # gone for 0.4 s, comes back going the other way
    found, _ = find(rows_of(a + b))
    assert [tc.kind for tc in found] == ['hidden'] and 1.0 < found[0].t < 1.4


def test_a_ball_hidden_without_a_touch_is_not():
    a = flight(0, 2.0, 0.2, 0.4, 0.4, -0.6)
    kept = [p for p in a if not 0.9 < p[0] < 1.2]          # behind the net for a moment, same curve after
    found, _ = find(rows_of(kept))
    assert found == []


def test_weak_guesses_are_ignored():
    a = flight(0, 1.0, 0.2, 0.4, 0.4, -0.6)
    t, x, y = a[-1]
    b = flight(1.0 + 1 / 30, 2.0, x, y, -0.3, -1.2)
    assert find(rows_of(a + b, conf=0.1))[0] == []


def test_close_touches_merge_into_the_strongest():
    out = merge([Touch(1.0, 0, 0, 2, 'turn'), Touch(1.1, 0, 0, 5, 'turn'), Touch(2.0, 0, 0, 1, 'turn')], 0.25)
    assert [(tc.t, tc.strength) for tc in out] == [(1.1, 5), (2.0, 1)]


def tag(t, lo, hi, own=True):
    return Tag(1, t, lo, hi, 'pass', 'a', own)


def test_matching_keeps_order_and_windows():
    tags = [tag(10, 9, 10.5), tag(12, 11, 12.5), tag(13, 12.2, 13.5)]
    assert match(tags, [9.5, 12.3, 12.4]) == [(0, 0), (1, 1), (2, 2)]
    assert len(match(tags, [12.3])) == 1                    # one found touch fits two tags: counted once
    assert match(tags, [5, 20]) == []


def test_shared_times_get_a_window_back_to_the_previous_tag(tmp_path):
    p = tmp_path / 'tags.csv'
    p.write_text('video,game,played_on,rally,rally_t,serving,won_by,touch,t,action,grade,player,side\n'
                 'v,1,d,1,10,a,a,0,10,serve,2,A,a\n'
                 'v,1,d,1,10,a,a,1,11,pass,2,B,b\n'
                 'v,1,d,1,10,a,a,2,13,set,2,B,b\n'
                 'v,1,d,1,10,a,a,3,13,attack,2,C,b\n')
    r = load_tags(p)[1]
    assert [x.own for x in r] == [True, True, False, False]
    assert r[2].lo == 10.8 and r[2].hi == 13.5
    s = score({1: r}, [10.1, 11.2, 11.9, 12.8, 30])
    assert (s['tags'], s['found'], s['extra'], s['outside']) == (4, 4, 0, 1)
    assert s['own'] == 2 and s['own_found'] == 2
