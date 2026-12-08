// A highlight reel (#reel/<session> for a game day, #reel/<session>/<game> for one game), or a blooper reel
// (#bloopers/...): the highlights (or bloopers) marked on Games, played back to back from each game's video. Every player can watch the day's reel once the day is published
// (netlify/functions/highlights.mjs). The reel can be made into one video file to download: the super makes it,
// anyone watching downloads it once it's ready.
import { callFn, fill, h, me, pageHead, render, seg, toast, withSpinner } from '../ui.mjs';
import { ACTIONS } from '../stats.mjs';
import { playAt } from '../rallytimes.mjs';
import { dayTitle } from './teams.mjs';

const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let poll = null;
const plural = w => /s$/.test(w) ? `${w}es` : `${w}s`;   // Pass -> Passes, Serve -> Serves
// Player reels: which actions to show (null: all); kept while the app is open.
let playerActions = null, playerOrder = 'played';   // order: as played, or grouped by action

// kind 'player' (#player-reel/<session>[/<player>]): every tagged touch of one player that day, a few seconds each.
export async function reelPage(session, game, kind = 'highlight', player = null) {
  clearTimeout(poll);
  const isPlayer = kind === 'player';
  const ask = isPlayer ? { kind, player, actions: playerActions, order: playerOrder } : { game, kind };
  let d;
  try { d = await callFn('highlights', { action: 'reel', session, ...ask }); }
  catch (e) { return h('div', {}, back(), h('p', { class: 'warn' }, e.message)); }
  const word = isPlayer ? 'clips' : kind === 'blooper' ? 'bloopers' : 'highlights';
  const mineOnly = isPlayer && me.role !== 'super' && me.role !== 'organizer';
  const title = isPlayer ? (mineOnly ? 'My reel' : d.name ? `${d.name}'s reel` : 'Player reel') : d.game_n ? `Game ${d.game_n} ${word}` : word[0].toUpperCase() + word.slice(1);
  const head = pageHead(title, dayTitle(d.played_on));
  const pick = isPlayer ? playerPicker(session, d, mineOnly) : null;
  if (!d.clips.length) return h('div', {}, back(), head, pick, h('div', { class: 'card empty' },
    isPlayer ? (!d.players.length ? (mineOnly ? 'None of your touches from this day are tagged on a game with video yet.' : 'No tagged touches with video from this day yet. Tag a game that has an uploaded video on Scores first.')
      : d.player == null ? 'Pick a player to see every touch they were tagged with.' : 'None of their touches are in the actions picked.')
      : me.role === 'super' ? `No ${word} yet. Open a game on Games and mark them under its video.` : `No ${word} from this day yet.`));

  const clips = d.clips, video = h('video', { controls: true, playsinline: true, preload: 'metadata' });
  let at = -1;
  const now = h('div', { class: 'reel-now' });
  const list = h('ol', { class: 'reel-list' });
  const go = i => {
    if (i < 0 || i >= clips.length) return;
    at = i;
    const c = clips[i], src = d.videos[c.game];
    if (video.dataset.game !== String(c.game)) { video.src = src; video.dataset.game = String(c.game); }
    playAt(video, c.start);
    paint();
  };
  // Played with the video's own button before choosing a clip: that's the first clip.
  video.addEventListener('play', () => { if (at < 0) { at = 0; paint(); } });
  // Moving on when a clip's end is reached; after the last one the reel stops there.
  video.addEventListener('timeupdate', () => {
    const c = clips[at];
    if (!c || video.paused || video.currentTime < c.end) return;
    if (at + 1 < clips.length) go(at + 1);
    else { video.pause(); at = clips.length; paint(); }
  });
  const paint = () => {
    const c = clips[at];
    fill(now, c ? h('span', {}, h('b', {}, `${at + 1} of ${clips.length}`), ` · Game ${c.n} at ${clock(c.start)}`, c.label && ` · ${c.label}`)
      : at >= clips.length ? h('span', {}, h('b', {}, 'That\'s the reel.'), ' ', h('button', { class: 'ghost sm', onclick: () => go(0) }, '↺ Play again'))
        : h('span', { class: 'muted' }, `${clips.length} ${clips.length === 1 ? word.replace(/s$/, '') : word}`));
    // Grouped by action: a heading over each action's clips.
    const group = i => isPlayer && playerOrder === 'action' && clips[i].action !== clips[i - 1]?.action
      && h('li', { class: 'reel-group', 'aria-hidden': 'true' }, `${plural(ACTIONS[clips[i].action]?.label ?? 'Other')} (${clips.filter(c => c.action === clips[i].action).length})`);
    fill(list, clips.flatMap((c, i) => [group(i), h('li', { class: i === at ? 'on' : null },
      h('button', { type: 'button', onclick: () => go(i) }, h('span', { class: 'muted small' }, `Game ${c.n}`), ` ${clock(c.start)}`, c.label && h('span', { class: 'muted small' }, ` · ${c.label}`)))]));
  };
  paint();
  // The first clip is ready on screen (its first frame), so the reel starts at once when Play is tapped.
  video.src = d.videos[clips[0].game]; video.dataset.game = String(clips[0].game);
  playAt(video, clips[0].start, false);
  const total = clips.reduce((t, c) => t + c.end - c.start, 0);
  const full = () => (video.requestFullscreen?.() ?? video.webkitRequestFullscreen?.() ?? video.webkitEnterFullscreen?.())?.catch?.(() => {});
  const start = h('button', { class: 'reel-start', onclick: () => go(0) }, `▶ Play the ${kind === 'blooper' ? 'bloopers' : 'reel'} · ${clock(total)}`);
  const fileBox = h('div', { class: 'card' });
  paintFile(fileBox, d.file, { session, ask, word, clips: clips.length });

  return h('div', {}, back(), head, pick,
    h('div', { class: 'card reel-card' },
      h('div', { class: 'video-frame' }, withSpinner(video)),
      h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center' },
        start, h('button', { class: 'ghost sm', onclick: () => go(Math.max(0, at - 1)) }, '◀ Back'),
        h('button', { class: 'ghost sm', onclick: () => go(Math.min(clips.length - 1, at + 1)) }, 'Next ▶'),
        now, h('span', { class: 'grow' }), h('button', { class: 'ghost sm', onclick: full }, '⛶ Full screen'))),
    h('div', { class: 'card' }, h('h3', {}, 'In this reel'), list),
    fileBox);
}

const back = () => h('p', {}, h('a', { href: '#games' }, '← Games'));

// The video file: download it when it's ready; the super makes it (again, once highlights change). While it's being
// made, this checks back every few seconds.
function paintFile(box, file, { session, ask, word, clips }) {
  const opts = { session, ask, word, clips };
  clearTimeout(poll);
  // The super makes files; on a player reel, a player or rater makes their own (the server allows nothing else).
  const sup = me.role === 'super' || (ask?.kind === 'player' && me.role !== 'organizer');
  const make = async btn => {
    btn.disabled = true; btn.textContent = 'Starting…';
    try { paintFile(box, (await callFn('highlights', { action: 'make', session, ...ask })).file, opts); }
    catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Try again'; }
  };
  const makeBtn = label => { const b = h('button', { class: 'ghost sm' }, label); b.onclick = () => make(b); return b; };
  const busy = file && ['queued', 'processing'].includes(file.status);
  box.hidden = !file && !sup;
  if (box.hidden) return;
  fill(box, h('h3', {}, 'Video file'),
    !file ? [h('p', { class: 'muted small' }, `Joins the ${clips} ${clips === 1 ? word.replace(/s$/, '') : word} into one video to download and share. It takes a few minutes.`), makeBtn('Make video file')]
      : busy ? [h('p', {}, file.status === 'queued' ? 'Starting…' : `Making it… ${Math.round((file.progress ?? 0) * 100)}%`), h('progress', { max: 1, value: file.progress ?? 0 })]
        : file.status === 'failed' ? [h('p', { class: 'warn' }, `It couldn't be made: ${file.error ?? 'something went wrong'}`), sup && makeBtn('Try again')]
          : [h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;align-items:center' },
            file.url && h('a', { class: 'button', href: file.url, download: '' }, '⬇ Download video'),
            !file.current && h('span', { class: 'muted small' }, `The ${word} have changed since it was made.`),
            sup && !file.current && makeBtn('Make it again'))]);
  if (busy) poll = setTimeout(async () => {
    if (!box.isConnected) return;
    try { paintFile(box, (await callFn('highlights', { action: 'reel', session, ...ask })).file, opts); }
    catch { poll = setTimeout(() => paintFile(box, file, opts), 10000); }
  }, 5000);
}


// Player reels: whose reel, and which of their actions. Picking a player goes to their address, so it can be shared.
function playerPicker(session, d, mineOnly) {
  const sel = h('select', { 'aria-label': 'Player' }, h('option', { value: '' }, 'Choose a player'),
    d.players.map(p => h('option', { value: p.id, selected: p.id === d.player }, `${p.name} (${p.touches})`)));
  sel.onchange = () => { location.hash = sel.value ? `#player-reel/${session}/${sel.value}` : `#player-reel/${session}`; };
  const on = a => !playerActions || playerActions.includes(a);
  const chip = (a, label) => h('button', { type: 'button', class: 'filter-chip', 'aria-pressed': String(a ? on(a) && !!playerActions : !playerActions), onclick: () => {
    if (!a) playerActions = null;
    else {
      const now = playerActions ? [...playerActions] : [];
      playerActions = now.includes(a) ? now.filter(x => x !== a) : [...now, a];
      if (!playerActions.length || playerActions.length === Object.keys(ACTIONS).length) playerActions = null;
    }
    render();
  } }, label);
  return h('div', { class: 'card' },
    !mineOnly && h('label', { class: 'field' }, h('span', {}, 'Player'), sel),
    d.players.length > 0 && h('div', { class: 'field', style: mineOnly ? null : 'margin-top:10px' }, h('span', {}, 'Order'),
      seg([['played', 'As played'], ['action', 'By action']], playerOrder, v => { playerOrder = v; render(); }, 'Order')),
    d.players.length > 0 && h('div', { class: 'field', style: 'margin-top:10px' }, h('span', {}, 'Actions'),
      h('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' }, chip(null, 'All'), Object.entries(ACTIONS).map(([a, x]) => chip(a, x.label)))),
    h('p', { class: 'muted small', style: 'margin:10px 0 0' }, `Every touch ${mineOnly ? 'you were' : 'they were'} tagged with on this day, from a few seconds before to just after. Only games with an uploaded video.`));
}
