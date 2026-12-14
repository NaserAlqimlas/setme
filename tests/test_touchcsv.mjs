// The super's download of tagged touches: one row per touch in video order, sides from lineups and late joiners,
// and names that match the downloaded video files.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { touchRows, touchesCsv, videoFile, videoStem } from '../site/js/touchcsv.mjs';

const games = [
  { id: 7, played_on: '2026-12-06', players_a: [1, 2], players_b: [3, 4], joins: [{ side: 'b', player_id: 5 }] },
  { id: 9, played_on: '2026-12-06', players_a: [1], players_b: [3] },
];
const rallies = [
  { game_id: 9, seq: 1, video_t: 3, serving: 'a', won_by: 'a', touches: [{ seq: 0, player_id: 1, action: 'serve', grade: 3, video_t: 3.1 }] },
  { game_id: 7, seq: 2.5, video_t: '40.123', serving: 'b', won_by: null, touches: [
    { seq: 1, player_id: 5, action: 'set', grade: 2, video_t: 42 },
    { seq: 0, player_id: 1, action: 'pass', grade: 2, video_t: null }] },
  { game_id: 7, seq: 1, video_t: 10, serving: 'a', won_by: 'b', touches: [{ seq: 0, player_id: 2, action: 'serve', grade: 0, video_t: 10.5 }] },
  { game_id: 99, seq: 1, video_t: 1, serving: 'a', won_by: 'a', touches: [{ seq: 0, player_id: 1, action: 'serve', grade: 1, video_t: 1 }] },
];
const names = new Map([[1, 'Carter'], [2, 'Nguyen'], [5, 'Rossi, J']]);

test('one row per touch, in game, rally and touch order; rallies numbered from 1 in each game', () => {
  const rows = touchRows(games, rallies, names);
  assert.deepEqual(rows.map(r => [r.game, r.rally, r.touch, r.action]), [[7, 1, 0, 'serve'], [7, 2, 0, 'pass'], [7, 2, 1, 'set'], [9, 1, 0, 'serve']]);
  assert.equal(rows[1].rally_t, 40.12);
  assert.equal(rows[1].t, null);               // tagged without a time
  assert.equal(rows[0].won_by, 'b');
  assert.equal(rows[1].won_by, null);
});

test('sides from the lineups, then late joiners; unknown players keep their id', () => {
  const rows = touchRows(games, rallies, names);
  assert.deepEqual(rows.map(r => r.side), ['a', 'a', 'b', 'a']);
  assert.equal(touchRows(games, [{ game_id: 9, seq: 1, serving: 'a', touches: [{ seq: 0, player_id: 8, action: 'dig', grade: 1 }] }], names)[0].player, '#8');
  assert.equal(touchRows(games, [{ game_id: 9, seq: 1, serving: 'a', touches: [{ seq: 0, player_id: 8, action: 'dig', grade: 1 }] }], names)[0].side, null);
});

test('the video column matches the downloaded file name', () => {
  assert.equal(videoStem(7), 'setme-game-7');
  assert.equal(videoFile(7, 'IMG_5276.MOV', true), 'setme-game-7.mov');
  assert.equal(videoFile(7, 'IMG_5276.MOV', false), 'setme-game-7.mp4');   // the watching copy
  assert.equal(videoFile(7, 'no-extension', true), 'setme-game-7.mp4');
  assert.equal(touchRows(games, rallies, names)[0].video, 'setme-game-7');
});

test('the spreadsheet: a header, empty cells for blanks, quoted commas', () => {
  const csv = touchesCsv(touchRows(games, rallies, names));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'video,game,played_on,rally,rally_t,serving,won_by,touch,t,action,grade,player,side');
  assert.equal(lines[2], 'setme-game-7,7,2026-12-06,2,40.12,b,,0,,pass,2,Carter,a');
  assert.equal(lines[3], 'setme-game-7,7,2026-12-06,2,40.12,b,,1,42,set,2,"Rossi, J",b');
  assert.equal(touchesCsv([]), 'video,game,played_on,rally,rally_t,serving,won_by,touch,t,action,grade,player,side\r\n');
});
