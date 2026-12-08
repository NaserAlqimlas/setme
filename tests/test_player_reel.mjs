import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playerClips } from '../netlify/lib/video.mjs';

const games = [{ id: 2, created_at: '2026-12-01T19:30', video_ref: 'v2' }, { id: 1, created_at: '2026-12-01T19:00', video_ref: 'v1' }, { id: 3, created_at: '2026-12-01T20:00', video_ref: 'v3' }];
const jobs = new Map([['v1', { status: 'done', viewing_key: 'k1' }], ['v2', { status: 'done', viewing_key: 'k2' }], ['v3', { status: 'processing' }]]);
const rallies = [{ id: 'r1', game_id: 1 }, { id: 'r2', game_id: 2 }, { id: 'r3', game_id: 3 }];
const touches = [
  { rally_id: 'r2', seq: 1, player_id: 7, action: 'serve', grade: 3, video_t: 50 },
  { rally_id: 'r1', seq: 1, player_id: 7, action: 'pass', grade: 2, video_t: 100 },
  { rally_id: 'r1', seq: 3, player_id: 7, action: 'attack', grade: 3, video_t: 104 },   // overlaps the pass: one clip
  { rally_id: 'r1', seq: 2, player_id: 8, action: 'set', grade: 2, video_t: 102 },      // someone else
  { rally_id: 'r1', seq: 4, player_id: 7, action: 'dig', grade: 1, video_t: null },     // tagged live: no video time
  { rally_id: 'r3', seq: 1, player_id: 7, action: 'pass', grade: 1, video_t: 10 },      // video not ready
  { rally_id: 'r1', seq: 5, player_id: 7, action: 'serve', grade: 0, video_t: 2 },      // near the start: from 0
];

test('a player reel: clips around their touches, in the order played, close ones joined', () => {
  const clips = playerClips(games, jobs, rallies, touches, 7);
  assert.deepEqual(clips.map(c => [c.game, c.n, c.start, c.end, c.label]), [
    [1, 1, 0, 4, 'Serve · Error'],
    [1, 1, 96, 106, 'Pass · Good, Attack · Kill'],
    [2, 2, 46, 52, 'Serve · Ace'],
  ]);
});

test('a player reel can keep only some actions', () => {
  assert.deepEqual(playerClips(games, jobs, rallies, touches, 7, ['serve']).map(c => c.label), ['Serve · Error', 'Serve · Ace']);
  assert.deepEqual(playerClips(games, jobs, rallies, touches, 9), []);
});

test('a player reel grouped by action: serves first, each action on its own', () => {
  const clips = playerClips(games, jobs, rallies, touches, 7, null, true);
  assert.deepEqual(clips.map(c => [c.action, c.n, c.start, c.label]), [
    ['serve', 1, 0, 'Serve · Error'],
    ['serve', 2, 46, 'Serve · Ace'],
    ['pass', 1, 96, 'Pass · Good'],
    ['attack', 1, 100, 'Attack · Kill'],
  ]);
});
