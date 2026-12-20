// Flight model and sortie rules: throttle, pitch, roll, wind, fuel,
// hull damage, beacon rings, parachute crates and the lake landing.
import { OBJECTIVES, MISSIONS, STRIP, terrainHeight, clamp } from './world.js';

export function newSortie(missionIndex) {
  const mission = MISSIONS[missionIndex] || MISSIONS[0];
  return {
    phase: 'title', // title | flying | paused | won | lost
    mission,
    missionIndex,
    t: 0,
    x: 0, y: 86, z: -160,
    vx: 0, vy: 0, speed: 52, // metres per second
    throttle: 0.72, roll: 0, pitch: 0,
    fuel: mission.fuel, hull: mission.hull,
    objective: 0, score: 0, cratesDropped: 0, crateTimer: 0,
    crate: null, landedCrates: [],
    message: '', messageT: 0, warning: '',
    wind: 0, gustPhase: 0, shake: 0, goArounds: 0,
    streak: 0, bestStreak: 0, // clean legs in a row; each adds bonus points
    camera: 'chase', nearMissCd: 0, finishedAt: 0, reason: '',
    stats: { rings: 0, drops: 0, bestDrop: 999, nearMisses: 0 },
  };
}

export function currentObjective(s) {
  return OBJECTIVES[Math.min(s.objective, OBJECTIVES.length - 1)];
}

function say(s, text) { s.message = text; s.messageT = 3.2; }

function addScore(s, points, why) {
  const gained = Math.round(points * s.mission.scoreMul);
  s.score += gained;
  if (why) say(s, `${why}  +${gained}`);
  return gained;
}

// A leg completed cleanly extends the streak; every link past the first
// is worth 50 more points, so a flawless sortie outscores a scrappy one
// even on the same rings and drops. Any go-around, clip or scrape ends it.
function cleanLeg(s) {
  s.streak++;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  return (s.streak - 1) * 50;
}

function breakStreak(s) { s.streak = 0; }

// Where a crate released now (or the one already falling) will land,
// simulated with the same parachute physics updateCrate uses. The HUD
// and the ground marker read this so the drop is a skill shot, not a guess.
export function predictDrop(s) {
  const c = s.crate
    ? { ...s.crate }
    : { x: s.x, y: s.y - 3, z: s.z + 6, vy: -2, vz: s.speed * 0.55, sway: 0 };
  const dt = 0.1;
  for (let i = 0; i < 400; i++) {
    c.sway += dt * 2.2;
    c.vy = Math.max(c.vy - dt * 9, -7.5);
    c.vz = Math.max(0, c.vz - dt * 14);
    c.x += (s.wind * 0.8 + Math.sin(c.sway) * 1.6) * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    if (c.y <= terrainHeight(c.x, c.z) + 1) break;
  }
  return { x: c.x, z: c.z };
}

// input: {pitch:-1..1, roll:-1..1, throttleDelta, brake, drop}
export function stepFlight(s, input, dt) {
  if (s.phase !== 'flying') return;
  s.t += dt;
  s.messageT = Math.max(0, s.messageT - dt);
  s.crateTimer = Math.max(0, s.crateTimer - dt);
  s.nearMissCd = Math.max(0, s.nearMissCd - dt);
  s.shake = Math.max(0, s.shake - dt * 2.4);

  // Wind: a slow valley breeze plus gusts that strengthen with altitude
  // and build leg by leg up the valley, so the gorge ring and the lake
  // approach are flown in noticeably rougher air than the first ring.
  s.gustPhase += dt;
  const gust = Math.sin(s.gustPhase * 0.55) + 0.6 * Math.sin(s.gustPhase * 1.37 + 2.0);
  const legRamp = 0.72 + Math.min(s.objective, 6) * 0.10;
  s.wind = gust * 5.2 * s.mission.wind * legRamp * clamp(s.y / 110, 0.35, 1.25);

  // Throttle and speed. Climbing bleeds speed, diving gains it, the
  // flap-brake (F) trades speed for a steeper, slower descent.
  s.throttle = clamp(s.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  const targetSpeed = 26 + s.throttle * 52 - (input.brake ? 13 : 0);
  s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 0.55);
  s.speed = clamp(s.speed - s.vy * dt * 0.55, 17, 88);

  // Pitch and roll answer at every speed, but a slow wing answers less.
  const authority = clamp(s.speed / 46, 0.45, 1.15);
  const targetVy = (input.pitch || 0) * 17 * authority;
  s.vy += (targetVy - s.vy) * Math.min(1, dt * 2.1);
  if (s.speed < 30) s.vy -= (30 - s.speed) * dt * 1.15; // stall sink
  const targetRoll = (input.roll || 0) * 0.85;
  s.roll += (targetRoll - s.roll) * Math.min(1, dt * 3.4);
  s.pitch += ((input.pitch || 0) * 0.32 - s.pitch) * Math.min(1, dt * 3.0);
  const targetVx = Math.sin(s.roll) * s.speed * 0.62 + s.wind;
  s.vx += (targetVx - s.vx) * Math.min(1, dt * 1.7);

  const prevZ = s.z;
  s.x = clamp(s.x + s.vx * dt, -330, 330);
  s.y += s.vy * dt;
  s.z += Math.cos(s.roll * 0.55) * s.speed * dt;
  s.y = Math.min(s.y, 330);

  // Fuel burns with throttle; an empty tank means a glide and a prayer.
  s.fuel -= dt * (0.55 + s.throttle * 1.12);
  if (s.fuel <= 0) {
    s.fuel = 0;
    s.throttle = Math.max(0, s.throttle - dt * 0.25);
    if (s.speed < 34 && s.y < 26) return lose(s, 'Out of fuel over the pines. The valley keeps the plane.');
  }

  updateCrate(s, dt);
  if (input.drop) dropCrate(s);
  checkObjective(s, prevZ);
  checkTerrain(s, dt);

  s.warning = '';
  if (s.speed < 30) s.warning = 'STALL — nose down, add power';
  else if (s.fuel < 32) s.warning = 'LOW FUEL — head for the lake';
  else if (s.hull < 34) s.warning = 'HULL CRITICAL — fly gently';
  else if (Math.abs(s.wind) > 6.4) s.warning = 'GUSTING CROSSWIND';
}

function dropCrate(s) {
  const obj = currentObjective(s);
  if (obj.kind !== 'drop' || s.crate || s.crateTimer > 0) return;
  s.crate = { x: s.x, y: s.y - 3, z: s.z + 6, vy: -2, vz: s.speed * 0.55, sway: 0 };
  s.cratesDropped++;
  s.crateTimer = 4;
  say(s, 'Crate away — watch the parachute drift');
}

function updateCrate(s, dt) {
  const c = s.crate;
  if (!c) return;
  c.sway += dt * 2.2;
  c.vy = Math.max(c.vy - dt * 9, -7.5); // parachute descent
  c.vz = Math.max(0, c.vz - dt * 14);
  c.x += (s.wind * 0.8 + Math.sin(c.sway) * 1.6) * dt;
  c.y += c.vy * dt;
  c.z += c.vz * dt;
  const ground = terrainHeight(c.x, c.z);
  if (c.y <= ground + 1) {
    c.y = ground + 1;
    s.landedCrates.push({ x: c.x, z: c.z });
    s.crate = null;
    const obj = currentObjective(s);
    if (obj.kind === 'drop') {
      const dist = Math.hypot(c.x - obj.x, c.z - obj.z);
      s.stats.bestDrop = Math.min(s.stats.bestDrop, Math.round(dist));
      if (dist <= 115) {
        s.stats.drops++;
        const pts = (dist < 26 ? 650 : dist < 55 ? 460 : 300) + cleanLeg(s);
        addScore(s, pts, (dist < 26 ? 'Bullseye drop!' : 'Supplies delivered')
          + (s.streak >= 2 ? ` · streak ×${s.streak}` : ''));
        advance(s);
      } else {
        breakStreak(s);
        say(s, `Crate landed ${Math.round(dist)} m out — line up and drop again`);
      }
    }
  }
}

function advance(s) {
  s.objective++;
  if (s.objective < OBJECTIVES.length) {
    const next = OBJECTIVES[s.objective];
    say(s, `Next: ${next.label}`);
  }
}

function checkObjective(s, prevZ) {
  const obj = currentObjective(s);
  if (obj.kind === 'ring' && prevZ < obj.z && s.z >= obj.z) {
    const off = Math.hypot(s.x - obj.x, s.y - obj.y);
    if (off <= obj.r) {
      s.stats.rings++;
      const centred = off < obj.r * 0.38;
      addScore(s, (centred ? 520 : 340) + cleanLeg(s),
        (centred ? 'Dead centre through the ring!' : 'Ring threaded')
        + (s.streak >= 2 ? ` · streak ×${s.streak}` : ''));
      advance(s);
    } else if (off <= obj.r + 26) {
      s.hull -= 7; s.shake = 0.7; breakStreak(s);
      say(s, 'Clipped the ring frame — hull scratched, come back around');
      s.z = obj.z - 620; // go around for another try
    } else {
      breakStreak(s);
      say(s, 'Missed the ring — turning back for another pass');
      s.z = obj.z - 620;
      s.fuel = Math.max(0, s.fuel - 6);
    }
  }
  if (obj.kind === 'drop' && !s.crate && s.z > obj.z + 520) {
    // Sailed past the hut without releasing: circle back up the valley
    // instead of flying on into empty snow with the crate still aboard.
    breakStreak(s);
    s.z = obj.z - 700;
    s.y = Math.max(s.y, 66);
    s.fuel = Math.max(0, s.fuel - 4);
    say(s, 'Overshot the hut — turning back for the drop');
  }
  if (obj.kind === 'land' && s.z > STRIP.z1 + 260) {
    s.goArounds++; breakStreak(s);
    s.z = STRIP.z0 - 780;
    s.y = Math.max(s.y, 74);
    say(s, 'Overshot the lake — going around for another approach');
  }
}

function checkTerrain(s, dt) {
  const ground = terrainHeight(s.x, s.z);
  const onStrip = s.z > STRIP.z0 - 40 && s.z < STRIP.z1 && Math.abs(s.x) < STRIP.halfWidth + 26;
  const clearance = s.y - ground;

  // Skimming the treeline at speed is worth points, once in a while.
  if (clearance > 4 && clearance < 15 && Math.abs(s.x) > 105 && s.nearMissCd <= 0 && s.speed > 44) {
    s.stats.nearMisses++;
    s.nearMissCd = 9;
    addScore(s, 120, 'Treeline skim!');
  }

  if (s.y > ground + 2.2) return;

  // Touchdown. On the strip it can be a landing; anywhere else, damage.
  const obj = currentObjective(s);
  if (onStrip && ground < 6) {
    const gentle = s.vy > -7.5;
    const slowEnough = s.speed < 47;
    const aligned = Math.abs(s.x) < STRIP.halfWidth;
    if (obj.kind === 'land' && gentle && slowEnough && aligned) {
      s.y = 2.2; s.vy = 0;
      const style = (s.speed < 38 && Math.abs(s.x) < 12 ? 900 : 620) + cleanLeg(s);
      addScore(s, style, 'Touchdown on the ice'
        + (s.streak >= 2 ? ` · streak ×${s.streak}` : ''));
      return win(s);
    }
    if (!gentle || s.speed > 62) {
      s.hull -= 26; s.shake = 1; breakStreak(s);
      s.y = ground + 16; s.vy = 7;
      say(s, !gentle ? 'Hard arrival — bounced off the ice!' : 'Too fast — bounced, go around');
      if (s.hull <= 0) return lose(s, 'The skis folded on the ice. Rescue waits for spring.');
      return;
    }
    // A survivable arrival before the final objective: roll out, lift off.
    breakStreak(s);
    s.y = ground + 14; s.vy = 6;
    say(s, obj.kind === 'land' ? 'Off the centreline — climb away and retry' : 'Not yet — the huts still need you');
    return;
  }

  if (s.vy < -13 || s.speed > 66) {
    return lose(s, 'Into the mountainside. The aurora dims for a moment.');
  }
  s.hull -= 16 * dt * 8;
  breakStreak(s);
  s.shake = Math.max(s.shake, 0.55);
  s.y = ground + 9;
  s.vy = Math.abs(s.vy) * 0.6 + 5;
  say(s, 'Scraped the slope — climb, climb!');
  if (s.hull <= 0) return lose(s, 'One scrape too many. The ridge wins this time.');
}

function win(s) {
  s.phase = 'won';
  s.finishedAt = s.t;
  const fuelBonus = Math.round(s.fuel * 4);
  const hullBonus = Math.round(s.hull * 6);
  s.score += Math.round((fuelBonus + hullBonus) * s.mission.scoreMul);
  s.reason = `Every hut fed, plane home on the ice. Fuel bonus ${fuelBonus}, hull bonus ${hullBonus}.`;
}

function lose(s, reason) {
  s.phase = 'lost';
  s.finishedAt = s.t;
  s.reason = reason;
}

export function gradeFor(s) {
  if (s.phase !== 'won') return '—';
  if (s.score >= 5200) return 'S';
  if (s.score >= 4300) return 'A';
  if (s.score >= 3400) return 'B';
  return 'C';
}

// A simple autopilot used by the self-test (and the ?auto=1 demo):
// steer at the objective, lead the crate drop, flare for the lake.
export function autopilotInput(s) {
  const obj = currentObjective(s);
  const input = { pitch: 0, roll: 0, throttleDelta: 0, brake: false, drop: false };
  let tx = obj.x, ty = obj.kind === 'ring' ? obj.y : obj.kind === 'drop' ? 66 : 30;
  if (obj.kind === 'land') {
    const dist = STRIP.z0 + 130 - s.z;
    ty = clamp(dist * 0.052, 1.5, 68);
    tx = 0;
    input.brake = s.speed > 39;
    input.throttleDelta = s.speed > 41 ? -1.6 : s.speed < 35 ? 0.9 : 0;
  } else {
    input.throttleDelta = s.throttle < 0.74 ? 1.2 : s.throttle > 0.82 ? -1.2 : 0;
  }
  if (obj.kind === 'drop') {
    // Aim upwind of the hut so the parachute drifts back onto it.
    tx = obj.x - s.wind * 5;
    if (!s.crate && s.crateTimer <= 0) {
      // Release when the predicted parachute landing sits on the target —
      // the same marker the player watches — or, failing that, as the hut
      // slides underneath, rather than carrying the crate past it.
      const p = predictDrop(s);
      if ((Math.hypot(p.x - obj.x, p.z - obj.z) < 48 && p.z <= obj.z + 16)
        || (obj.z - s.z < 40 && Math.abs(s.x - obj.x) < 80)) input.drop = true;
    }
  }
  const groundAhead = terrainHeight(s.x + s.vx * 1.6, s.z + s.speed * 1.6);
  if (s.y < groundAhead + 34 && obj.kind !== 'land') ty = Math.max(ty, groundAhead + 52);
  input.pitch = clamp((ty - s.y) / (obj.kind === 'land' ? 13 : 26), -1, 1);
  input.roll = clamp((tx - s.x) / 55 - s.vx / 60, -1, 1);
  return input;
}
