import * as THREE from 'three';
import { TRIALS, EXTRA, advise, spacingFromViews, startEnd, summarize, Travel } from './fit.js';
import { Panel, drawCard, drawTarget, drawGrid, drawLines } from './panels.js';

const DIST = 1.5, DEG = Math.PI / 180, KEY = 'ipd-tuner:last';
const $ = id => document.getElementById(id);

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
renderer.xr.setFramebufferScaleFactor(1.3); // sharper than default, so blur comes from the lenses
renderer.setSize(innerWidth, innerHeight);
renderer.domElement.id = 'gl';
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0c1413');
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 20);
scene.add(camera);
const stage = new THREE.Group(); // everything the user looks at; re-placed in front of the head
scene.add(stage);

const PX = 1800, aniso = renderer.capabilities.getMaxAnisotropy();
const size = d => 2 * DIST * Math.tan((d / 2) * DEG);
const charts = Object.entries({ star: [32, 18, drawTarget], grid: [50, 26, drawGrid], lines: [12, 14, drawLines] })
  .map(([name, [w, h, draw]]) => {
    const p = new Panel(size(w), size(h), PX, aniso);
    p.name = name;
    p.mesh.position.z = -DIST;
    draw(p, PX * size(1));
    return p;
  });
const card = new Panel(0.8, 0.44, PX, aniso);
stage.add(...charts.map(p => p.mesh), card.mesh);

// ---------- input: controllers or hand pinch ----------
const ray = new THREE.Raycaster();
const pointers = [0, 1].map(i => {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1.4)]),
    new THREE.LineBasicMaterial({ color: '#ffd35c' }));
  c.add(line);
  c.visible = false;
  c.addEventListener('connected', () => { c.userData.on = true; });
  c.addEventListener('disconnected', () => { c.userData.on = false; });
  c.addEventListener('select', () => press(hit(c)));
  c.addEventListener('squeeze', recenter);
  scene.add(c);
  return c;
});

function hit(c) {
  if (!step.buttons?.length) return -1;
  c.updateWorldMatrix(true, false);
  ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
  ray.ray.direction.set(0, 0, -1).transformDirection(c.matrixWorld);
  const uv = ray.intersectObject(card.mesh)[0]?.uv;
  return uv ? rects.findIndex(r => uv.x >= r.u0 && uv.x <= r.u1 && uv.y >= r.v0 && uv.y <= r.v1) : -1;
}

function press(i) {
  // With one button there is nothing to aim at: any trigger pull or pinch counts.
  if (step.buttons?.length === 1) i = 0;
  step.buttons?.[i]?.go();
}

let needPlace = true;
function recenter() { needPlace = true; }
const fwd = new THREE.Vector3();
function place(cam) {
  // Directly ahead, including pitch, so the target sits at the lens centres.
  cam.getWorldPosition(stage.position);
  cam.getWorldDirection(fwd);
  stage.quaternion.setFromEuler(new THREE.Euler(
    Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1)), Math.atan2(-fwd.x, -fwd.z), 0, 'YXZ'));
}

// ---------- live lens spacing ----------
let live = null;
const travel = new Travel();

// ---------- steps ----------
let step = {}, rects = [], hover = -1, shown = '';
let picks = [], total = TRIALS, manual = false, entry = 63, eyes = {};

/** eye: undefined = both, 1 = left only, 2 = right only (three.js XR layers). */
function show(next) {
  step = next; shown = ''; hover = -1;
  for (const p of charts) {
    p.mesh.visible = p.name === next.chart;
    p.mesh.layers.set(next.eye ?? 0);
  }
  card.mesh.position.set(0, next.chart ? -0.5 : 0, next.chart ? -1.25 : -1.3);
  card.mesh.rotation.x = next.chart ? -0.35 : 0;
  redraw();
}
function redraw() {
  const view = { title: step.title, body: typeof step.body === 'function' ? step.body() : step.body,
    buttons: step.buttons, gauge: step.gauge?.() };
  const key = JSON.stringify([view, hover]);
  if (key !== shown) { shown = key; rects = drawCard(card, view, hover); }
}

function start() {
  picks = []; total = TRIALS; manual = false; eyes = {};
  recenter();
  show({
    title: 'First, seat the headset',
    body: 'Slide it up and down on your face until this text is clearest, then tighten the strap so it stays there. '
      + 'Wear glasses if you normally play in them. The IPD wheel is on the underside, left of centre.',
    buttons: [{ label: 'It is snug and clear', go: toEnd }],
  });
}

function toEnd() {
  const end = startEnd(picks.length);
  recenter(); travel.reset();
  show({
    title: `Round ${picks.length + 1} of ${total}`,
    body: `Turn the wheel until the lenses are at their ${end} and it stops. `
      + 'Ignore any number the headset shows: judging by eye works better.',
    buttons: [{ label: `Lenses are at their ${end}`, go: sweep }],
  });
}

function sweep() {
  recenter();
  show({
    chart: 'star', title: 'Find the sharpest point',
    body: 'Look at the star. Turn the wheel slowly, go past the best point, then come back to it.',
    buttons: [{ label: 'This is sharpest', go: pick }],
  });
}

function pick() {
  if (!manual && live != null && travel.moved) return record(live);
  manual = true;
  askNumber();
}

function askNumber() {
  const nudge = d => () => { entry = Math.min(76, Math.max(52, entry + d)); redraw(); };
  show({
    title: 'What number does the headset show?',
    body: () => `The browser did not report the wheel moving. Nudge the wheel slightly to see the headset's own IPD number, then match it here: ${entry} mm`,
    buttons: [{ label: 'Save', go: () => record(entry) }, { label: '− 1', go: nudge(-1) }, { label: '+ 1', go: nudge(1) }],
  });
}

function record(mm) {
  picks.push(mm);
  picks.length < total ? toEnd() : result();
}

function result() {
  const r = summarize(picks);
  save(r);
  recenter();
  const again = { label: 'Two more rounds', go: () => { total += EXTRA; toEnd(); } };
  const check = { label: 'Check the fit', go: () => eye(1) };
  show({
    title: `Your best setting: ${r.target} mm`,
    body: () => (r.certain
      ? `Your picks agreed within ${r.spread.toFixed(1)} mm. `
      : `Your picks varied by ${r.spread.toFixed(1)} mm, so treat this as a rough answer. `)
      + (manual || live == null ? `Turn the wheel until the headset shows about ${r.target}.`
        : Math.abs(live - r.target) <= 0.5 ? `Lenses are at ${live.toFixed(1)} mm. You are there.`
          : `Lenses are at ${live.toFixed(1)} mm. Turn the wheel to move them ${live < r.target ? 'wider' : 'closer'}.`),
    gauge: () => ({ live: manual ? null : live && Math.round(live * 10) / 10, target: r.target }),
    buttons: r.certain ? [check, again] : [again, check],
  });
}

function eye(n) {
  const name = n === 1 ? 'left' : 'right';
  const answer = v => () => { eyes[name] = v; n === 1 ? eye(2) : gridCheck(); };
  recenter();
  show({
    chart: 'star', eye: n, title: `Only your ${name} eye sees the chart`,
    body: 'Keep both eyes open. Is the star sharp?',
    buttons: [{ label: 'Sharp', go: answer(true) }, { label: 'Blurry', go: answer(false) }],
  });
}

function gridCheck() {
  const answer = v => () => { eyes.grid = v; linesCheck(); };
  recenter();
  show({
    chart: 'grid', title: 'Is the grid clear and straight?',
    body: 'Keep looking at the dot and notice the edges without moving your eyes to them.',
    buttons: [{ label: 'Clear', go: answer('clear') }, { label: 'Soft all round', go: answer('edges') },
      { label: 'One side worse', go: answer('side') }],
  });
}

function linesCheck() {
  const answer = v => () => { eyes.lines = v; verdict(); };
  recenter();
  show({
    chart: 'lines', title: 'How many lines do you see?',
    body: 'Relax your eyes and look between the lines for a few seconds.',
    buttons: [{ label: 'Two', go: answer('two') }, { label: 'More, or ghosts', go: answer('double') }],
  });
}

function verdict() {
  const a = advise(eyes);
  recenter();
  show({
    title: a.title, body: a.body,
    buttons: [
      a.ok ? { label: 'Finish', go: () => renderer.xr.getSession()?.end() } : { label: 'Check again', go: () => eye(1) },
      { label: 'Start over', go: start }],
  });
}

// ---------- loop ----------
renderer.setAnimationLoop((_, frame) => {
  if (!frame) return;
  const pose = frame.getViewerPose(renderer.xr.getReferenceSpace());
  if (pose) {
    live = spacingFromViews(pose.views);
    travel.add(live);
    if (needPlace) { renderer.xr.updateCamera(camera); place(camera); needPlace = false; }
  }
  const aim = step.buttons?.length > 1;
  let h = -1;
  for (const p of pointers) {
    p.children[0].visible = aim && !!p.userData.on;
    if (aim && p.userData.on) h = Math.max(h, hit(p));
  }
  hover = h;
  redraw();
  renderer.render(scene, camera);
});

// ---------- landing page ----------
function save(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch {} last(); }
function last() {
  let r; try { r = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (r) $('last').textContent = `Last result on this headset: ${r.target} mm${r.certain ? '' : ' (rough)'}`;
}
async function enter() {
  $('go').disabled = true;
  try {
    const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['hand-tracking'] });
    s.addEventListener('end', () => { $('go').disabled = false; });
    await renderer.xr.setSession(s);
    renderer.xr.setFoveation(0); // full resolution everywhere
    start();
  } catch (e) { $('status').textContent = `VR did not start: ${e.message}`; $('go').disabled = false; }
}
$('go').onclick = enter;
last();
(async () => {
  const ok = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
  $('go').hidden = !ok;
  $('status').textContent = ok ? 'Takes about three minutes. Have one controller in hand, or just pinch.'
    : !isSecureContext ? 'This page needs HTTPS before the browser will allow VR.'
      : 'Open this page in the browser on your Quest 3 to begin.';
})();

// Read-only view for the emulator test.
window.__ipd = { get s() { return { title: step.title, live, picks: [...picks], manual, buttons: step.buttons?.map(b => b.label) }; }, press };
