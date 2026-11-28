import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameKey, frameStep } from '../site/js/rallytimes.mjs';

test('< and > (and , .) step one frame', () => {
  assert.equal(frameKey({ key: '<' }), -1);
  assert.equal(frameKey({ key: ',' }), -1);
  assert.equal(frameKey({ key: '>' }), 1);
  assert.equal(frameKey({ key: '.' }), 1);
  assert.equal(frameKey({ key: 'n' }), 0);
});

test('a step lands in the middle of the next or previous frame, and never before the start', () => {
  assert.equal(Math.round(frameStep(1, 1) * 30 * 10) / 10, 31.5);
  assert.equal(Math.round(frameStep(1, -1) * 30 * 10) / 10, 29.5);
  let t = 2; for (let i = 0; i < 5; i++) t = frameStep(t, 1);
  assert.equal(Math.floor(t * 30), 65);
  assert.equal(Math.floor(frameStep(2, 1, 60) * 60), 121);
  assert.equal(frameStep(0, -1), 0);
});
