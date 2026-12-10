import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayTallies } from '../site/js/stats.mjs';

test('a player\'s stats per game day: every game that day added up, newest day first', () => {
  const games = [
    { id: 3, played_on: '2026-12-06', mine: 25, theirs: 20 },
    { id: 2, played_on: '2026-12-06', mine: 18, theirs: 25 },
    { id: 4, played_on: '2026-12-06', mine: 25, theirs: 22 },
    { id: 1, played_on: '2026-11-29', mine: null, theirs: null },
  ];
  const touches = [
    { game_id: 2, action: 'serve', grade: 3 }, { game_id: 3, action: 'serve', grade: 0 }, { game_id: 4, action: 'pass', grade: 2 },
    { game_id: 1, action: 'attack', grade: 3 }, { game_id: 9, action: 'serve', grade: 3 },
  ];
  const days = dayTallies(touches, games);
  assert.deepEqual(days.map(d => [d.played_on, d.games, d.wins, d.losses]), [['2026-12-06', 3, 2, 1], ['2026-11-29', 1, 0, 0]]);
  assert.deepEqual(days[0].tally.counts.serve, { 0: 1, 1: 0, 2: 0, 3: 1 });
  assert.equal(days[0].tally.counts.pass[2], 1);
  assert.equal(days[1].tally.counts.attack[3], 1);
});
