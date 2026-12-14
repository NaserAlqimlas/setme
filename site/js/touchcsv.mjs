// Tagged touches as a spreadsheet, next to the game videos they came from (the super only; Games page). For checking
// automatic touch-finding against what a person tagged.
// One row per touch, in video order. video: the name "Download video" saves the game's file under, without its
// extension, so rows and files match. side: a or b (games.team_a's side is a), from the game's lineups and late
// joiners; empty when the player is on neither. t and rally_t: seconds into the video, empty when tagged live.

export const videoStem = id => `setme-game-${id}`;

// The original upload keeps its own extension; the copy made for watching is always an mp4.
export function videoFile(id, fileName, original) {
  const ext = original && /\.([a-z0-9]{2,4})$/i.exec(fileName ?? '')?.[1]?.toLowerCase();
  return `${videoStem(id)}.${ext || 'mp4'}`;
}

export const COLUMNS = ['video', 'game', 'played_on', 'rally', 'rally_t', 'serving', 'won_by', 'touch', 't', 'action', 'grade', 'player', 'side'];

const num = v => v == null || v === '' ? null : Number(v);
const round = v => v == null ? null : Math.round(v * 100) / 100;

// games: [{ id, played_on, players_a, players_b, joins: [{ side, player_id }] }]
// rallies: [{ game_id, seq, video_t, serving, won_by, touches: [{ seq, player_id, action, grade, video_t }] }]
// names: Map player id -> name.
export function touchRows(games, rallies, names = new Map()) {
  const byGame = new Map(games.map(g => [g.id, g]));
  const sideOf = new Map(games.map(g => {
    const m = new Map();
    for (const p of g.players_a ?? []) m.set(Number(p), 'a');
    for (const p of g.players_b ?? []) m.set(Number(p), 'b');
    for (const j of g.joins ?? []) if (!m.has(Number(j.player_id))) m.set(Number(j.player_id), j.side);
    return [g.id, m];
  }));
  const rows = [];
  const mine = [...rallies].filter(r => byGame.has(r.game_id)).sort((x, y) => x.game_id - y.game_id || x.seq - y.seq);
  let game = null, n = 0;
  for (const r of mine) {
    if (r.game_id !== game) { game = r.game_id; n = 0; }
    n++;
    const g = byGame.get(r.game_id);
    for (const t of [...(r.touches ?? [])].sort((x, y) => x.seq - y.seq)) {
      rows.push({
        video: videoStem(g.id), game: g.id, played_on: g.played_on ?? null, rally: n, rally_t: round(num(r.video_t)),
        serving: r.serving, won_by: r.won_by ?? null, touch: t.seq, t: round(num(t.video_t)), action: t.action, grade: t.grade,
        player: names.get(Number(t.player_id)) ?? `#${t.player_id}`, side: sideOf.get(g.id).get(Number(t.player_id)) ?? null,
      });
    }
  }
  return rows;
}

const cell = v => {
  const s = v == null ? '' : String(v);
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const touchesCsv = rows => [COLUMNS.join(','), ...rows.map(r => COLUMNS.map(c => cell(r[c])).join(','))].join('\r\n') + '\r\n';
