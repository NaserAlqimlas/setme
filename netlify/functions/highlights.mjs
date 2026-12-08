// POST /.netlify/functions/highlights — highlight reels (supabase/highlights.sql, netlify/lib/video.mjs).
// Anyone who may see the game day (canSeeDay: organizers, the super, every player once it's published):
// kind: 'highlight' (default) or 'blooper': each has its own reel and video file.
//   { action: 'reel', session, game?, kind? } -> { played_on, game_n?, clips: [{ id, game, n, start, end, label }],
//        videos: { [game]: url }, file: { status, progress, error, current, url? } | null }
//      The day's highlights (or one game's), in the order played, with a link to each game's viewing copy, and the
//      reel's video file if one was made (current: it still matches the highlights; url: a download link).
// Super only:
//   { action: 'make', session, game?, kind? } -> { file }   has the worker cut the clips and join them into one video file
// Player reels, kind: 'player' (player_reels.sql). Organizers and the super: anyone's. Players and raters: only their
// own, on published game days. Making the file: the super, or a player or rater for their own reel.
//   { action: 'reel', session, kind: 'player', player?, actions?, order?: 'played' | 'action' } -> { played_on, players: [{ id, name, touches }],
//        player, name, clips, videos, file }   every tagged touch of one player that day, a few seconds each
//   { action: 'make', session, kind: 'player', player, actions? } -> { file }
// The worker reports back to video-worker (with { reel }), which saves the result.
import { caller, json, rest } from '../lib/supabase.mjs';
import { r2 } from '../lib/r2.mjs';
import { canSeeDay, shownOnly, KINDS, LINK_SECONDS, playerClips, reelClips, reelKey, sameClips, sign } from '../lib/video.mjs';
import { ACTIONS } from '../../site/js/stats.mjs';

const enc = encodeURIComponent;
const NO_TABLE = 'Highlights need the database upgrade first: run supabase/highlights.sql in the Supabase SQL Editor.';
const NOT_SET_UP = 'Video files aren\'t set up yet: the storage and worker keys go in Netlify\'s environment variables (see vision/architecture.md).';

// The day (or game) and its clips, or { error, status }.
async function load(me, sessionId, gameId, kind) {
  const [session] = await rest(`sessions?id=eq.${Number(sessionId)}&select=id,played_on,published`);
  if (!session) return { error: 'That game day is gone', status: 404 };
  const games = await rest(`games?session_id=eq.${session.id}&select=id,created_at,video_kind,video_ref,players_a,players_b&order=created_at`);
  if (!canSeeDay(me, session)) return { error: 'That game day isn\'t published yet', status: 403 };
  const game = gameId == null ? null : games.find(g => g.id === Number(gameId));
  if (gameId != null && !game) return { error: 'That game is gone', status: 404 };
  const refs = games.filter(g => g.video_kind === 'upload' && g.video_ref).map(g => g.video_ref);
  const [jobs, marks] = await Promise.all([
    refs.length ? rest(`video_jobs?id=in.(${refs.map(enc).join(',')})&select=id,status,viewing_key`) : [],
    rest(`highlights?game_id=in.(${games.map(g => g.id).join(',') || 0})&select=id,game_id,start_t,end_t,label,kind`)
      .catch(() => rest(`highlights?game_id=in.(${games.map(g => g.id).join(',') || 0})&select=id,game_id,start_t,end_t,label`)),   // before suggestions.sql
  ]);
  const job = new Map(jobs.map(j => [j.id, j]));
  const clips = reelClips(games, job, marks, kind).filter(c => !game || c.game === game.id);
  return { session, games, game, job, clips };
}

// A game day's tagged touches with video, for a player reel: who has some (for the picker), and one player's clips.
const NO_PLAYER_REELS = 'Player reels need the database upgrade first: run supabase/player_reels.sql in the Supabase SQL Editor.';
async function loadPlayer(me, sessionId, playerId, actions, byAction = false) {
  const staff = me.role === 'super' || me.role === 'organizer';
  if (!staff && !shownOnly(me)) return { error: 'Sign in first', status: 403 };
  if (!staff && me.player_id == null) return { error: 'Your account isn\'t linked to a player yet, so there\'s no reel of you. Ask an organizer.', status: 403 };
  const [session] = await rest(`sessions?id=eq.${Number(sessionId)}&select=id,played_on,published`);
  if (!session) return { error: 'That game day is gone', status: 404 };
  if (!canSeeDay(me, session)) return { error: 'That game day isn\'t published yet', status: 403 };
  if (!staff) playerId = me.player_id;   // only themselves, whatever was asked for
  const games = await rest(`games?session_id=eq.${session.id}&select=id,created_at,video_kind,video_ref&order=created_at`);
  const refs = games.filter(g => g.video_kind === 'upload' && g.video_ref).map(g => g.video_ref);
  const jobs = refs.length ? await rest(`video_jobs?id=in.(${refs.map(enc).join(',')})&select=id,status,viewing_key`) : [];
  const job = new Map(jobs.map(j => [j.id, j]));
  const touches = [];
  if (games.length) for (let from = 0; ; from += 1000) {
    const page = await rest(`touches?select=rally_id,seq,player_id,action,grade,video_t,rallies!inner(game_id)&rallies.game_id=in.(${games.map(g => g.id).join(',')})&order=rally_id,seq&limit=1000&offset=${from}`);
    touches.push(...page);
    if (page.length < 1000) break;
  }
  const rallies = [...new Map(touches.map(t => [t.rally_id, { id: t.rally_id, game_id: t.rallies.game_id }])).values()];
  const keep = Array.isArray(actions) && actions.length ? actions.filter(a => a in ACTIONS) : null;
  // Who has touches the reel could show (on a game with a finished viewing copy), most first.
  const count = new Map();
  for (const id of new Set(touches.map(t => t.player_id))) {
    const n = playerClips(games, job, rallies, touches, id).length;
    if (n) count.set(id, touches.filter(t => t.player_id === id && t.video_t != null).length);
  }
  const names = count.size ? await rest(`players?id=in.(${[...count.keys()].join(',')})&select=id,name`) : [];
  const players = names.map(p => ({ id: p.id, name: p.name, touches: count.get(p.id) })).filter(p => staff || p.id === me.player_id)
    .sort((a, b) => b.touches - a.touches || a.name.localeCompare(b.name));
  const player = playerId != null && count.has(Number(playerId)) ? Number(playerId) : null;
  const clips = player == null ? [] : playerClips(games, job, rallies, touches, player, keep, byAction);
  return { session, games, job, clips, players, player, name: names.find(p => p.id === player)?.name ?? null };
}
const latestPlayerReel = (session, player) =>
  rest(`highlight_reels?session_id=eq.${session.id}&kind=eq.player&player_id=eq.${Number(player)}&select=*&order=created_at.desc&limit=1`).then(r => r[0] ?? null);
const videoLinks = (d, bucket) => Object.fromEntries([...new Set(d.clips.map(c => c.game))].map(id => {
  const g = d.games.find(x => x.id === id);
  return [id, bucket.getUrl(d.job.get(g.video_ref).viewing_key, LINK_SECONDS)];
}));

// The newest file of this kind. Before suggestions.sql there's no kind column: every file is a highlight reel.
const latestReel = (session, game, kind) => {
  const base = `highlight_reels?session_id=eq.${session.id}&game_id=${game ? `eq.${game.id}` : 'is.null'}&select=*&order=created_at.desc&limit=1`;
  return rest(`${base}&kind=eq.${kind}`)
    .catch(e => kind === 'highlight' ? rest(base) : Promise.reject(e))
    .then(r => r[0] ?? null);
};

function fileOf(reel, clips, bucket, name) {
  if (!reel) return null;
  return { status: reel.status, progress: reel.progress, error: reel.error, current: sameClips(reel.clips, clips),
    ...(reel.status === 'done' && reel.file_key && bucket ? { url: bucket.getUrl(reel.file_key, LINK_SECONDS, name) } : {}) };
}
const fileName = (session, game, kind) => `SetMe ${kind === 'blooper' ? 'bloopers' : 'highlights'} ${session.played_on}${game ? ` game ${game.n}` : ''}.mp4`;

// Has the worker cut the clips and join them; the reel row as it is after asking (failed if the worker didn't answer).
async function startReel(req, reel, d, bucket) {
  const send = JSON.stringify({
    kind: 'reel', reel: reel.id,
    clips: d.clips.map(c => ({ source: bucket.getUrl(d.job.get(d.games.find(g => g.id === c.game).video_ref).viewing_key, 12 * 3600), start: c.start, end: c.end })),
    output: bucket.putUrl(reelKey(reel.id), 12 * 3600),
    callback: `${new URL(req.url).origin}/.netlify/functions/video-worker`,
  });
  try {
    const res = await fetch(process.env.MODAL_VIDEO_URL, { method: 'POST', headers: { 'content-type': 'application/json', ...sign(send, process.env.VIDEO_WORKER_SECRET) }, body: send });
    if (!res.ok) throw new Error(`The video file didn't start (worker said ${res.status}). Try again in a minute.`);
    return reel;
  } catch (e) {
    const [now] = await rest(`highlight_reels?id=eq.${reel.id}`, { method: 'PATCH', headers: { prefer: 'return=representation' },
      body: JSON.stringify({ status: 'failed', error: e.message, finished_at: new Date().toISOString() }) });
    return now;
  }
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const me = await caller(req);
  if (!me) return json({ error: 'Sign in first' }, 401);
  me.player_id = await rest(`profiles?id=eq.${me.id}&select=player_id`).then(r => r[0]?.player_id ?? null, () => null);
  const body = await req.json().catch(() => ({}));
  const bucket = r2();
  const kind = KINDS.includes(body.kind) ? body.kind : 'highlight';

  try {
    if (body.kind === 'player') {
      const d = await loadPlayer(me, body.session, body.player ?? null, body.actions, body.order === 'action');
      if (d.error) return json({ error: d.error }, d.status);
      if (!bucket && d.clips.length) return json({ error: NOT_SET_UP }, 503);
      const name = `SetMe ${d.name ?? 'player'} ${d.session.played_on}.mp4`;
      if (body.action === 'reel') {
        const reel = d.player == null ? null : await latestPlayerReel(d.session, d.player).catch(() => null);
        return json({ played_on: d.session.played_on, kind: 'player', players: d.players, player: d.player, name: d.name, clips: d.clips,
          videos: videoLinks(d, bucket), file: fileOf(reel, d.clips, bucket, name) });
      }
      if (body.action === 'make') {
        if (me.role === 'organizer') return json({ error: 'Only the super makes video files' }, 403);
        if (!bucket || !process.env.MODAL_VIDEO_URL || !process.env.VIDEO_WORKER_SECRET) return json({ error: NOT_SET_UP }, 503);
        if (d.player == null) return json({ error: 'Pick a player first' }, 400);
        if (!d.clips.length) return json({ error: 'That player has no tagged touches with video here' }, 400);
        const busy = await latestPlayerReel(d.session, d.player);
        if (busy && ['queued', 'processing'].includes(busy.status) && Date.now() - Date.parse(busy.updated_at) < 30 * 60e3)
          return json({ error: 'That video file is already being made' }, 409);
        const [reel] = await rest('highlight_reels', { method: 'POST', headers: { prefer: 'return=representation' },
          body: JSON.stringify({ session_id: d.session.id, game_id: null, kind: 'player', player_id: d.player, created_by: me.id,
            clips: d.clips.map(({ id, game, start, end }) => ({ id, game, start, end })) }) })
          .catch(e => { throw new Error(/player_id|kind_check|schema cache|column/i.test(e.message) ? NO_PLAYER_REELS : e.message); });
        return json({ file: fileOf(await startReel(req, reel, d, bucket), d.clips, bucket, '') });
      }
      return json({ error: 'Unknown action' }, 400);
    }

    if (body.action === 'reel') {
      const d = await load(me, body.session, body.game ?? null, kind);
      if (d.error) return json({ error: d.error }, d.status);
      if (!bucket && d.clips.length) return json({ error: NOT_SET_UP }, 503);
      const videos = Object.fromEntries([...new Set(d.clips.map(c => c.game))].map(id => {
        const g = d.games.find(x => x.id === id);
        return [id, bucket.getUrl(d.job.get(g.video_ref).viewing_key, LINK_SECONDS)];
      }));
      const n = d.game ? d.games.findIndex(g => g.id === d.game.id) + 1 : null;
      const reel = await latestReel(d.session, d.game, kind).catch(() => null);
      return json({ played_on: d.session.played_on, game_n: n, kind, clips: d.clips, videos,
        file: fileOf(reel, d.clips, bucket, fileName(d.session, d.game && { n }, kind)) });
    }

    if (body.action === 'make') {
      if (me.role !== 'super') return json({ error: 'Only the super makes video files' }, 403);
      if (!bucket || !process.env.MODAL_VIDEO_URL || !process.env.VIDEO_WORKER_SECRET) return json({ error: NOT_SET_UP }, 503);
      const d = await load(me, body.session, body.game ?? null, kind);
      if (d.error) return json({ error: d.error }, d.status);
      if (!d.clips.length) return json({ error: `There are no ${kind}s to put in a file yet` }, 400);
      const busy = await latestReel(d.session, d.game, kind);
      if (busy && ['queued', 'processing'].includes(busy.status) && Date.now() - Date.parse(busy.updated_at) < 30 * 60e3)
        return json({ error: 'That video file is already being made' }, 409);
      const [reel] = await rest('highlight_reels', { method: 'POST', headers: { prefer: 'return=representation' },
        body: JSON.stringify({ session_id: d.session.id, game_id: d.game?.id ?? null, clips: d.clips.map(({ id, game, start, end }) => ({ id, game, start, end })), created_by: me.id,
          ...(kind === 'blooper' ? { kind } : {}) }) });
      return json({ file: fileOf(await startReel(req, reel, d, bucket), d.clips, bucket, '') });
    }
  } catch (e) {
    return json({ error: /highlight/.test(e.message) && /relation|does not exist|schema cache/i.test(e.message) ? NO_TABLE : e.message }, 400);
  }
  return json({ error: 'Unknown action' }, 400);
};
