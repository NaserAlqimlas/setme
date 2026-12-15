"""Every frame's ball candidates from the trained detector, saved next to the video (game.balls.npz), so touch finding
can be tried again and again without running the detector each time (it's the slow part: minutes per game).

    python -m setme_vision.balls game.mp4 [--model ball.pt] [--start 0 --stop 60]

Rows are (t, x, y, w, h, confidence): t in seconds, the rest in frame heights (0 top, 1 bottom; x from the left edge),
several per frame, most confident first. A frame with nothing has no rows.
"""
import argparse
import sys
import time
from pathlib import Path

import cv2
import numpy as np

COLUMNS = ('t', 'x', 'y', 'w', 'h', 'conf')


def cache_path(video):
    return Path(video).with_suffix('.balls.npz')


def detect_all(video, model='ball.pt', conf=0.1, keep=5, imgsz=1280, start=0.0, stop=None, batch=8, on_progress=None):
    """Runs the detector over the video -> (rows, fps, duration)."""
    from ultralytics import YOLO
    import torch
    device = 'mps' if torch.backends.mps.is_available() else 0 if torch.cuda.is_available() else 'cpu'
    net = YOLO(str(model))
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise SystemExit(f"Can't open {video}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    height = cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
    duration = cap.get(cv2.CAP_PROP_FRAME_COUNT) / fps
    cap.set(cv2.CAP_PROP_POS_MSEC, start * 1000)
    i = round(start * fps)
    rows, frames, times = [], [], []

    def run():
        for t, r in zip(times, net.predict(frames, imgsz=imgsz, conf=conf, device=device, verbose=False, max_det=keep)):
            for (cx, cy, w, h), c in sorted(zip(r.boxes.xywh.tolist(), r.boxes.conf.tolist()), key=lambda b: -b[1]):
                rows.append((t, cx / height, cy / height, w / height, h / height, c))
        frames.clear(); times.clear()

    while True:
        ok, frame = cap.read()
        t = i / fps
        if not ok or (stop is not None and t > stop):
            break
        frames.append(frame); times.append(t)
        if len(frames) == batch:
            run()
            if on_progress:
                on_progress(t)
        i += 1
    if frames:
        run()
    cap.release()
    return np.asarray(rows, np.float32).reshape(-1, 6), fps, duration


def save(video, rows, fps, duration):
    np.savez_compressed(cache_path(video), rows=rows, fps=fps, duration=duration)


def load(video):
    """-> (rows, fps, duration), or None when the video hasn't been run yet."""
    p = cache_path(video)
    if not p.exists():
        return None
    d = np.load(p)
    return d['rows'], float(d['fps']), float(d['duration'])


def main(argv=None):
    ap = argparse.ArgumentParser(prog='setme_vision.balls', description='Save every frame\'s ball candidates.')
    ap.add_argument('video')
    ap.add_argument('--model', help='the trained detector (default: ball.pt next to the video)')
    ap.add_argument('--start', type=float, default=0)
    ap.add_argument('--stop', type=float)
    ap.add_argument('--conf', type=float, default=0.1)
    a = ap.parse_args(argv)
    video = Path(a.video)
    began, last = time.time(), 0.0

    def progress(t):
        nonlocal last
        if time.time() - last > 10:
            last = time.time()
            print(f'  {t / 60:5.1f} min done, {(t - a.start) / max(1e-6, time.time() - began):.2f}x real time', flush=True)

    rows, fps, duration = detect_all(video, a.model or video.with_name('ball.pt'), a.conf, start=a.start, stop=a.stop, on_progress=progress)
    save(video, rows, fps, duration)
    print(f'{video.name}: {len(rows)} candidates in {time.time() - began:.0f} s -> {cache_path(video).name}')


if __name__ == '__main__':
    sys.exit(main())
