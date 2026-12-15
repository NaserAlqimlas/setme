// Rally times found in a game video by the vision tool (vision/ in this repo: python -m setme_vision game.mp4 writes
// game.rallies.json). The tag screen loads them so taggers can jump from rally to rally and skip the time between.
// Kept on this device only, like the video.

// The file's text -> { video, rallies: [{ start, end }], touches: [t] } (oldest first), or throws with a message for the
// tagger. touches: the moments the vision tool thinks the ball was touched (game.touches.json; none in game.rallies.json).
export function parseRallyTimes(text) {
  let data;
  const bad = 'That isn\'t a rally times file (game.rallies.json or game.touches.json)';
  try { data = JSON.parse(text); } catch { throw new Error(bad); }
  if (!data || !Array.isArray(data.rallies)) throw new Error(bad);
  const rallies = data.rallies
    .map(r => ({ start: Number(r?.start), end: Number(r?.end) }))
    .filter(r => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start && r.start >= 0)
    .sort((a, b) => a.start - b.start);
  const touches = (Array.isArray(data.touches) ? data.touches : []).map(x => Number(x?.t))
    .filter(t => Number.isFinite(t) && t >= 0).sort((a, b) => a - b);
  if (!rallies.length && !touches.length) throw new Error('No rallies in that file');
  return { video: typeof data.video === 'string' ? data.video : null, rallies, touches };
}

// Reviewing found touches (J): the next one to look at from video time t (dir 1), or the one before (-1). A found touch
// is done once a touch is tagged within NEAR seconds of it, or it was marked not a touch (skipped: a Set of its times).
// -> index into touches, or -1.
export const NEAR = 0.35;
export function nextCue(touches, tagged, skipped, t, dir = 1) {
  const done = x => skipped.has(x) || tagged.some(y => Math.abs(y - x) <= NEAR);
  if (dir > 0) return touches.findIndex(x => x > t + 0.05 && !done(x));
  for (let i = touches.length - 1; i >= 0; i--) if (touches[i] < t - 0.05 && !done(touches[i])) return i;
  return -1;
}

// Where to jump from video time t. dir 1: the next rally starting after t. dir -1: the start of the rally t is in,
// or the one before when t is right at its start (so pressing back twice keeps going back). -> index or -1.
export function jumpTo(rallies, t, dir) {
  if (dir > 0) return rallies.findIndex(r => r.start > t + 0.5);
  for (let i = rallies.length - 1; i >= 0; i--) if (rallies[i].start < t - 1.5) return i;
  return -1;
}

// Which rally t falls in -> index or -1.
export const rallyAt = (rallies, t) => rallies.findIndex(r => t >= r.start && t <= r.end);

// Plays a video from t seconds. A video that hasn't loaded yet ignores a jump (Safari always, Chrome sometimes),
// so it starts playing (inside the tap, as phones require) and jumps once it knows its length.
export function playAt(video, t, play = true) {
  const to = Math.max(0, t);
  const jump = () => { video.currentTime = Math.min(to, Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.5) : to); };
  if (video.readyState >= 1) jump();
  else video.addEventListener('loadedmetadata', jump, { once: true });
  if (play) video.play()?.catch(() => {});
}

// Frame by frame (the < and > keys): pause, then move one frame. The frame rate is measured while the video plays
// (requestVideoFrameCallback); until then, or where the browser can't, 30 frames a second is assumed.
const fpsOf = new WeakMap();
export function watchFps(video) {
  if (!video.requestVideoFrameCallback) return;
  let last = null;
  const seen = [];
  const cb = (_, m) => {
    if (last && m.presentedFrames - last.presentedFrames === 1 && !video.paused) {
      const d = m.mediaTime - last.mediaTime;
      if (d > 0.004 && d < 0.1) seen.push(d);
    }
    last = m;
    if (seen.length >= 10) { seen.sort((a, b) => a - b); fpsOf.set(video, Math.round(1 / seen[5])); return; }
    if (video.isConnected || !last) video.requestVideoFrameCallback(cb);
  };
  video.requestVideoFrameCallback(cb);
}
export const frameStep = (t, dir, fps = 30) => Math.max(0, (Math.floor(t * fps + 1e-3) + dir + 0.5) / fps);
export function stepFrame(video, dir) {
  video.pause();
  const to = frameStep(video.currentTime, dir, fpsOf.get(video) ?? 30);
  video.currentTime = Number.isFinite(video.duration) ? Math.min(to, video.duration) : to;
}
// < (or ,) back a frame, > (or .) forward: -1, 1, or 0 for any other key.
export const frameKey = e => (e.key === '<' || e.key === ',') ? -1 : (e.key === '>' || e.key === '.') ? 1 : 0;
