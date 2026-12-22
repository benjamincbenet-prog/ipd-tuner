import test from 'node:test';
import assert from 'node:assert/strict';
import { spacingFromViews, summarize, startEnd, Travel, advise } from '../src/fit.js';
const view = (eye, x) => ({ eye, transform: { position: { x, y: 0, z: 0 } } });
test('spacing in mm', () => {
  assert.ok(Math.abs(spacingFromViews([view('left', -.0315), view('right', .0315)]) - 63) < 1e-6);
  assert.equal(spacingFromViews([view('none', 0)]), null);
  assert.equal(spacingFromViews([view('left', 0), view('right', 0)]), null);
});
test('median resists one bad pick, and spread flags it', () => {
  const r = summarize([64, 64.2, 63.8, 70]);
  assert.equal(r.target, 64); assert.equal(r.certain, false);
  assert.equal(summarize([64, 64.4, 63.6, 64]).certain, true);
});
test('alternates ends', () => assert.notEqual(startEnd(0), startEnd(1)));
test('travel ignores jitter', () => {
  const t = new Travel(); t.add(63); t.add(63.1); assert.equal(t.moved, false); t.add(65); assert.equal(t.moved, true);
});
test('advice', () => {
  const good = { left: true, right: true, grid: 'clear', lines: 'two' };
  assert.equal(advise(good).ok, true);
  assert.equal(advise({ ...good, grid: 'edges' }).ok, true);
  assert.match(advise({ ...good, grid: 'side' }).title, /One side/);
  assert.match(advise({ ...good, grid: 'side', lines: 'double' }).title, /double/);
  assert.match(advise({ ...good, right: false }).title, /right eye/);
  assert.match(advise({ ...good, left: false, right: false }).title, /Both/);
});
