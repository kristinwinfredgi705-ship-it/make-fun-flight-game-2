// Aurora Ridge Rescue — entry point: input (keyboard + mouse), the
// game loop, screenshot poses, and a headless self-test autopilot.
import { buildScenery, clamp } from './world.js';
import { newSortie, stepFlight, autopilotInput, currentObjective } from './flight.js';
import {
  makeCamera, drawSky, drawValley, drawObjectives, drawWeather, drawPlane,
} from './render.js';
import { drawHud, drawTitle, drawEnd, drawPaused } from './hud.js';
import { FlightAudio } from './audio.js';

document.getElementById('fallback')?.remove();
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scenery = buildScenery();
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const autoDemo = params.get('auto') === '1';

let state = newSortie(0);
let lastObjective = 0;
let lastPhase = state.phase;
const keys = new Set();
let mouse = null; // {x,y} in -1..1 once the mouse has moved

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
}
addEventListener('resize', resize);
resize();

function startSortie() {
  const keepMission = state.missionIndex;
  state = newSortie(keepMission);
  state.phase = 'flying';
  lastObjective = 0;
  lastPhase = 'flying';
  audio.ensure();
}

addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  keys.add(key);
  if (key >= '1' && key <= '3' && state.phase !== 'flying') {
    const idx = Number(key) - 1;
    state = newSortie(idx);
    if (shot) poseForShot();
  }
  if (key === 'enter' && state.phase !== 'flying' && state.phase !== 'paused') startSortie();
  if (key === 'p' && (state.phase === 'flying' || state.phase === 'paused')) {
    state.phase = state.phase === 'flying' ? 'paused' : 'flying';
  }
  if (key === 'r' && state.phase !== 'title') startSortie();
  if (key === 'c') state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
  if (key === 'm') audio.toggleMute();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('mousemove', (e) => {
  mouse = {
    x: clamp((e.clientX / innerWidth) * 2 - 1, -1, 1),
    y: clamp((e.clientY / innerHeight) * 2 - 1, -1, 1),
  };
});
addEventListener('mousedown', () => {
  audio.ensure();
  if (state.phase === 'title') startSortie();
  else if (state.phase === 'flying') keys.add(' ');
});
addEventListener('mouseup', () => keys.delete(' '));

function readInput() {
  const input = { pitch: 0, roll: 0, throttleDelta: 0, brake: false, drop: false };
  if (keys.has('arrowup')) input.pitch += 1;
  if (keys.has('arrowdown')) input.pitch -= 1;
  if (keys.has('a') || keys.has('arrowleft')) input.roll -= 1;
  if (keys.has('d') || keys.has('arrowright')) input.roll += 1;
  if (keys.has('w') || keys.has('shift')) input.throttleDelta += 0.85;
  if (keys.has('s') || keys.has('control')) input.throttleDelta -= 0.85;
  input.brake = keys.has('f');
  input.drop = keys.has(' ');
  // The mouse steers gently when no roll/pitch key is held.
  if (mouse && input.roll === 0) input.roll = clamp(mouse.x * 1.25, -1, 1);
  if (mouse && input.pitch === 0) input.pitch = clamp(-mouse.y * 1.15, -1, 1);
  return input;
}

function watchEvents() {
  if (state.objective > lastObjective) {
    lastObjective = state.objective;
    audio.chime([880, 1174.7, 1568]);
  }
  if (state.phase !== lastPhase) {
    if (state.phase === 'won') audio.chime([659.3, 880, 1108.7, 1318.5]);
    if (state.phase === 'lost') audio.chime([392, 311.1, 261.6]);
    lastPhase = state.phase;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000 || 0.016);
  frame.last = now;
  if (!shot) {
    if (state.phase === 'flying') {
      stepFlight(state, autoDemo ? autopilotInput(state) : readInput(), dt);
    } else if (state.phase === 'title') {
      // Idle drift behind the title so the valley feels alive.
      state.t += dt;
      state.z += dt * 14;
      if (state.z > 900) state.z = -160;
      state.roll = Math.sin(state.t * 0.4) * 0.16;
    } else {
      state.t += dt * 0.25;
    }
  }
  watchEvents();
  audio.update(state);
  draw();
}

function draw() {
  const w = canvas.width, h = canvas.height;
  const cam = makeCamera(state, w, h);
  drawSky(ctx, state, scenery, w, h);
  drawValley(ctx, state, scenery, cam);
  drawObjectives(ctx, state, cam);
  drawWeather(ctx, state, cam);
  drawPlane(ctx, state, w, h);
  // Soft vignette to seat the scene.
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vg.addColorStop(0, 'rgba(4,10,22,0)');
  vg.addColorStop(1, 'rgba(4,10,22,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  if (state.phase === 'title') drawTitle(ctx, state, w, h);
  else {
    drawHud(ctx, state, w, h);
    if (state.phase === 'paused') drawPaused(ctx, w, h);
    if (state.phase === 'won' || state.phase === 'lost') drawEnd(ctx, state, w, h);
  }
}

// Deterministic poses for the maker's screenshots: real game states,
// reached by setting the sortie up exactly as play would leave it.
function poseForShot() {
  if (shot === 'title') {
    state = newSortie(0);
    Object.assign(state, { z: 240, x: -18, y: 92, roll: 0.14, t: 6.4, speed: 54 });
  } else if (shot === 'ring') {
    state = newSortie(1);
    Object.assign(state, {
      phase: 'flying', z: 1740, x: 38, y: 112, vx: 9, vy: 5, speed: 58,
      throttle: 0.78, roll: 0.34, pitch: 0.16, objective: 2, score: 1750,
      t: 74, fuel: 141, hull: 93, wind: 4.6, streak: 2, bestStreak: 2,
      message: 'Ring threaded · streak ×2  +585', messageT: 2.6,
    });
    state.stats.rings = 1; state.stats.drops = 1;
  } else if (shot === 'drop') {
    state = newSortie(0);
    Object.assign(state, {
      phase: 'flying', z: 2380, x: -28, y: 74, vx: -6, vy: -2, speed: 49,
      throttle: 0.64, roll: -0.28, pitch: -0.08, objective: 3, score: 2980,
      t: 132, fuel: 118, hull: 88, wind: -3.8, streak: 3, bestStreak: 3,
      crate: { x: -94, y: 32, z: 2692, vy: -7.5, vz: 4, sway: 1.2 },
      landedCrates: [{ x: 70, z: 1408 }],
      message: 'Crate away — watch the parachute drift', messageT: 2.8,
    });
    state.stats.rings = 2; state.stats.drops = 1;
  } else if (shot === 'win') {
    state = newSortie(0);
    Object.assign(state, {
      phase: 'won', z: 4990, x: 4, y: 2.2, speed: 21, throttle: 0.08,
      objective: 6, score: 5780, t: 218, finishedAt: 218, fuel: 74, hull: 91,
      streak: 7, bestStreak: 7,
      reason: 'Every hut fed, plane home on the ice. Fuel bonus 344, hull bonus 546.',
    });
    state.stats = { rings: 3, drops: 3, bestDrop: 19, nearMisses: 2 };
  }
  lastObjective = state.objective;
  lastPhase = state.phase;
}

// Headless self-test: fly the whole sortie on autopilot in fast time
// and report the outcome in the document title and body.
function runSelfTest() {
  state = newSortie(1);
  state.phase = 'flying';
  let steps = 0;
  while (state.phase === 'flying' && steps < 60 * 420) {
    stepFlight(state, autopilotInput(state), 1 / 60);
    steps++;
  }
  const obj = currentObjective(state);
  const result = {
    phase: state.phase, score: state.score, objective: state.objective,
    objectiveKind: obj.kind, seconds: Math.round(state.t),
    fuel: Math.round(state.fuel), hull: Math.round(state.hull),
    rings: state.stats.rings, drops: state.stats.drops,
    bestDrop: state.stats.bestDrop, goArounds: state.goArounds,
    bestStreak: state.bestStreak,
    reason: state.reason,
  };
  document.title = `SELFTEST ${JSON.stringify(result)}`;
  document.body.textContent = `SELFTEST ${JSON.stringify(result)}`;
  window.__auroraSelfTest = result;
}

if (params.get('selftest') === '1') {
  runSelfTest();
} else {
  if (shot) poseForShot();
  if (autoDemo && !shot) startSortie();
  requestAnimationFrame(frame);
}
window.__aurora = { get state() { return state; }, startSortie };
