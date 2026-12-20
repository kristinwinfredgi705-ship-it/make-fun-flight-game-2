// HUD, instruments and screens: altitude / speed / heading readouts,
// compass tape, artificial horizon, dials, objective banner, and the
// title, pause, victory and failure panels.
import { OBJECTIVES, MISSIONS, STRIP, clamp } from './world.js';
import { currentObjective, gradeFor, predictDrop } from './flight.js';

const INK = '#eaf4ff';
const AMBER = '#ffd166';
const TEAL = '#5eead4';

function panel(ctx, x, y, w, h, alpha = 0.58) {
  ctx.fillStyle = `rgba(10,22,38,${alpha})`;
  ctx.strokeStyle = 'rgba(140,200,235,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function text(ctx, str, x, y, size, col = INK, align = 'left', weight = 700) {
  ctx.fillStyle = col;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function headingDeg(s) {
  const deg = Math.atan2(s.vx, Math.max(8, s.speed)) * 180 / Math.PI;
  return Math.round((deg + 360) % 360);
}

export function drawHud(ctx, s, w, h) {
  const u = h / 800;
  const altFt = Math.max(0, Math.round(s.y * 3.281));
  const speedKt = Math.round(s.speed * 1.944);
  const hdg = headingDeg(s);

  // Top-left: the three numbers every pilot scans.
  panel(ctx, 18 * u, 16 * u, 330 * u, 86 * u);
  const cols = [
    ['ALT', `${altFt}`, 'ft'], ['SPEED', `${speedKt}`, 'kt'],
    ['HDG', `${String(hdg).padStart(3, '0')}°`, ''],
  ];
  cols.forEach(([label, value, unit], i) => {
    const x = (40 + i * 112) * u;
    text(ctx, label, x, 42 * u, 15 * u, TEAL);
    text(ctx, value, x, 84 * u, 37 * u, INK, 'left', 800);
    if (unit) text(ctx, unit, x + ctx.measureText(value).width + 5 * u, 84 * u, 16 * u, '#9fc3dd');
  });

  drawCompass(ctx, s, w, u, hdg);

  // Top-right: score, clock, fuel and hull.
  panel(ctx, w - 348 * u, 16 * u, 330 * u, 86 * u);
  text(ctx, 'SCORE', w - 326 * u, 42 * u, 15 * u, TEAL);
  text(ctx, `${s.score}`, w - 326 * u, 84 * u, 37 * u, AMBER, 'left', 800);
  const mins = Math.floor(s.t / 60), secs = Math.floor(s.t % 60);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, w - 42 * u, 50 * u, 26 * u, INK, 'right', 800);
  text(ctx, s.mission.name, w - 42 * u, 78 * u, 15 * u, '#9fc3dd', 'right');
  bar(ctx, w - 348 * u, 112 * u, 158 * u, 'FUEL', s.fuel / s.mission.fuel,
    s.fuel < 32 ? '#ff6b5e' : '#ffb84d', u);
  bar(ctx, w - 176 * u, 112 * u, 158 * u, 'HULL', s.hull / 100,
    s.hull < 34 ? '#ff6b5e' : TEAL, u);

  drawObjectiveBanner(ctx, s, w, h, u);
  drawFlightPathMarker(ctx, s, w, h, u);
  drawInstruments(ctx, s, h, u);
  drawThrottle(ctx, s, w, h, u);

  if (s.warning) {
    const blink = Math.sin(s.t * 7) > -0.25;
    if (blink) {
      panel(ctx, w / 2 - 240 * u, 178 * u, 480 * u, 44 * u, 0.72);
      text(ctx, `⚠ ${s.warning}`, w / 2, 209 * u, 24 * u, '#ffb4a2', 'center', 800);
    }
  }
  if (s.messageT > 0 && s.message) {
    ctx.globalAlpha = clamp(s.messageT / 0.7, 0, 1);
    panel(ctx, w / 2 - 330 * u, h - 262 * u, 660 * u, 46 * u, 0.66);
    text(ctx, s.message, w / 2, h - 231 * u, 24 * u, '#fff3d6', 'center', 800);
    ctx.globalAlpha = 1;
  }
}

function bar(ctx, x, y, w, label, frac, col, u) {
  panel(ctx, x, y, w, 40 * u, 0.5);
  text(ctx, label, x + 12 * u, y + 27 * u, 15 * u, TEAL);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 62 * u, y + 13 * u, w - 122 * u, 14 * u, 7 * u); ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.roundRect(x + 62 * u, y + 13 * u, Math.max(6 * u, (w - 122 * u) * clamp(frac, 0, 1)), 14 * u, 7 * u);
  ctx.fill();
  // Numeric read-out so a glance answers "how much is left", not just "some".
  text(ctx, `${Math.round(clamp(frac, 0, 1) * 100)}%`, x + w - 10 * u, y + 27 * u,
    15 * u, INK, 'right', 800);
}

// Flight-path marker: where the plane is actually going, offset from the
// nose by drift and climb — the cue that makes crosswinds readable.
function drawFlightPathMarker(ctx, s, w, h, u) {
  const x = w / 2 + clamp(s.vx * 2.4, -110, 110) * u;
  const y = h * 0.46 - clamp(s.vy * 3.2, -80, 80) * u;
  ctx.strokeStyle = 'rgba(94,234,212,0.92)';
  ctx.lineWidth = 3 * u;
  ctx.beginPath(); ctx.arc(x, y, 15 * u, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 34 * u, y); ctx.lineTo(x - 18 * u, y);
  ctx.moveTo(x + 18 * u, y); ctx.lineTo(x + 34 * u, y);
  ctx.moveTo(x, y - 30 * u); ctx.lineTo(x, y - 18 * u);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(x, y, 3.4 * u, 0, 6.29); ctx.fill();
}

function drawCompass(ctx, s, w, u, hdg) {
  const cw = 430 * u, x0 = w / 2 - cw / 2;
  panel(ctx, x0, 16 * u, cw, 52 * u, 0.5);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, 16 * u, cw, 52 * u, 12); ctx.clip();
  const pxPerDeg = 4.4 * u;
  const firstDeg = Math.floor((hdg - 70) / 5) * 5;
  for (let raw = firstDeg; raw <= hdg + 70; raw += 5) {
    const deg = ((raw % 360) + 360) % 360;
    const x = w / 2 + (raw - hdg) * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : 'rgba(180,215,240,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x, 52 * u);
    ctx.lineTo(x, (major ? 34 : 43) * u);
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S'
        : deg === 270 ? 'W' : `${deg / 10}`;
      text(ctx, label, x, 30 * u, 17 * u, deg === 0 ? AMBER : INK, 'center', 800);
    }
  }
  ctx.restore();
  // Lubber line and the objective bearing bug.
  ctx.fillStyle = AMBER;
  poly2(ctx, [
    [w / 2 - 9 * u, 16 * u], [w / 2 + 9 * u, 16 * u], [w / 2, 30 * u],
  ]);
  const obj = currentObjective(s);
  const bearing = Math.atan2(obj.x - s.x, Math.max(30, obj.z - s.z)) * 180 / Math.PI;
  const rel = clamp(((bearing - hdg + 540) % 360) - 180, -68, 68);
  ctx.fillStyle = '#ff8c42';
  ctx.save();
  ctx.translate(w / 2 + rel * 4.4 * u, 60 * u);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-6 * u, -6 * u, 12 * u, 12 * u);
  ctx.restore();
}

function poly2(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}

function drawObjectiveBanner(ctx, s, w, h, u) {
  const obj = currentObjective(s);
  const dist = Math.max(0, Math.round(Math.hypot(obj.x - s.x, obj.z - s.z)));
  const done = OBJECTIVES.slice(0, s.objective).length;
  panel(ctx, w / 2 - 290 * u, 78 * u, 580 * u, 64 * u, 0.55);
  const icon = obj.kind === 'ring' ? '◎' : obj.kind === 'drop' ? '▣' : '✈';
  text(ctx, `${icon}  ${obj.label}`, w / 2 - 40 * u, 106 * u, 21 * u, '#fff3d6', 'center', 800);
  text(ctx, `${dist} m`, w / 2 + 268 * u, 106 * u, 21 * u, AMBER, 'right', 800);
  // One-line flying hint for this leg; on a drop it becomes the release cue.
  let hint, hintCol = '#b9d6ec';
  if (obj.kind === 'ring') {
    hint = `Centre it for bonus${s.streak >= 1 ? ` · streak ×${s.streak}` : ''} · gusts build up the valley`;
  } else if (obj.kind === 'drop') {
    const p = predictDrop(s);
    const pd = Math.round(Math.hypot(p.x - obj.x, p.z - obj.z));
    if (s.crate) { hint = `Crate falling — predicted ${pd} m from the hut`; }
    else if (pd <= 55) { hint = `● DROP NOW — predicted ${pd} m from the hut`; hintCol = '#7dffb0'; }
    else hint = 'Amber marker = where the crate will land · SPACE on the target';
  } else {
    hint = 'Flap-brake F · touch down slow, gentle, on the centreline';
  }
  text(ctx, hint, w / 2, 132 * u, 16.5 * u, hintCol, 'center', 700);
  // Progress pips for the seven legs of the sortie.
  for (let i = 0; i < OBJECTIVES.length; i++) {
    const x = w / 2 + (i - 3) * 34 * u;
    ctx.fillStyle = i < done ? TEAL : i === s.objective ? AMBER : 'rgba(190,220,245,0.4)';
    ctx.beginPath(); ctx.arc(x, 160 * u, (i === s.objective ? 8 : 6) * u, 0, 6.29); ctx.fill();
  }
}

// Bottom-left instrument cluster: artificial horizon + two dials.
function drawInstruments(ctx, s, h, u) {
  const cy = h - 120 * u;
  // Artificial horizon.
  const hx = 104 * u, hr = 76 * u;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, cy, hr, 0, 6.29); ctx.clip();
  ctx.translate(hx, cy);
  ctx.rotate(-s.roll);
  ctx.translate(0, clamp(s.pitch * 90, -34, 34) * u);
  ctx.fillStyle = '#2e6da8';
  ctx.fillRect(-hr * 1.6, -hr * 1.6, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-hr * 1.6, 0, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#f4f8ff';
  ctx.fillRect(-hr * 1.6, -2 * u, hr * 3.2, 4 * u);
  for (const dy of [-36, -18, 18, 36]) {
    ctx.fillRect(-22 * u, dy * u - 1.5 * u, 44 * u, 3 * u);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,210,240,0.8)';
  ctx.lineWidth = 3 * u;
  ctx.beginPath(); ctx.arc(hx, cy, hr, 0, 6.29); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 5 * u;
  ctx.beginPath();
  ctx.moveTo(hx - 44 * u, cy); ctx.lineTo(hx - 14 * u, cy);
  ctx.lineTo(hx, cy + 10 * u); ctx.lineTo(hx + 14 * u, cy);
  ctx.lineTo(hx + 44 * u, cy);
  ctx.stroke();
  text(ctx, 'ATTITUDE', hx, cy + hr + 24 * u, 14 * u, TEAL, 'center');

  dial(ctx, 248 * u, cy, 58 * u, 'SPEED kt', s.speed * 1.944, 0, 175, u);
  dial(ctx, 380 * u, cy, 58 * u, 'ALT ft', Math.max(0, s.y * 3.281), 0, 1100, u);
}

function dial(ctx, cx, cy, r, label, value, lo, hi, u) {
  ctx.fillStyle = 'rgba(10,22,38,0.66)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,240,0.8)';
  ctx.lineWidth = 3 * u;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? INK : 'rgba(180,215,240,0.55)';
    ctx.lineWidth = (i % 5 === 0 ? 3 : 1.6) * u;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const frac = clamp((value - lo) / (hi - lo), 0, 1);
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 4.4 * u;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, 6 * u, 0, 6.29); ctx.fill();
  text(ctx, `${Math.round(value)}`, cx, cy + r * 0.52, 19 * u, INK, 'center', 800);
  text(ctx, label, cx, cy + r + 24 * u, 14 * u, TEAL, 'center');
}

// Bottom-right: throttle quadrant, crate status, wind readout.
function drawThrottle(ctx, s, w, h, u) {
  const x = w - 330 * u, y = h - 168 * u;
  panel(ctx, x, y, 312 * u, 150 * u, 0.55);
  text(ctx, 'THROTTLE', x + 20 * u, y + 34 * u, 16 * u, TEAL);
  text(ctx, `${Math.round(s.throttle * 100)}%`, x + 292 * u, y + 38 * u, 26 * u, AMBER, 'right', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath(); ctx.roundRect(x + 20 * u, y + 50 * u, 272 * u, 18 * u, 9 * u); ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + 312 * u, 0);
  grad.addColorStop(0, '#5eead4'); grad.addColorStop(0.7, '#ffd166'); grad.addColorStop(1, '#ff8c42');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x + 20 * u, y + 50 * u, Math.max(10 * u, 272 * u * s.throttle), 18 * u, 9 * u);
  ctx.fill();

  const obj = currentObjective(s);
  const crateText = s.crate ? 'CRATE FALLING…'
    : obj.kind === 'drop' ? (s.crateTimer > 0 ? 'RELOADING CRATE' : 'SPACE — DROP CRATE')
    : obj.kind === 'land' ? `STRIP ${Math.max(0, Math.round(STRIP.z0 - s.z))} m AHEAD`
    : 'CRATES READY';
  text(ctx, crateText, x + 20 * u, y + 102 * u, 19 * u,
    obj.kind === 'drop' && !s.crate && s.crateTimer <= 0 ? AMBER : INK, 'left', 800);
  const windKt = Math.round(Math.abs(s.wind) * 1.944);
  const arrow = s.wind > 0.6 ? '→' : s.wind < -0.6 ? '←' : '·';
  text(ctx, `WIND ${arrow} ${windKt} kt   V/S ${s.vy >= 0 ? '+' : ''}${Math.round(s.vy * 3.281 * 0.6)}`,
    x + 20 * u, y + 132 * u, 17 * u, '#9fc3dd');
}

export function drawTitle(ctx, s, w, h) {
  const u = h / 800;
  ctx.fillStyle = 'rgba(6,14,28,0.34)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'AURORA RIDGE', w / 2, h * 0.20, 92 * u, '#ffffff', 'center', 900);
  text(ctx, 'R E S C U E', w / 2, h * 0.20 + 72 * u, 54 * u, AMBER, 'center', 900);
  text(ctx, 'Thread the beacon rings · parachute supplies to snowed-in huts · land on the frozen lake',
    w / 2, h * 0.20 + 118 * u, 23 * u, '#d9ecfa', 'center', 600);

  // Mission cards.
  MISSIONS.forEach((m, i) => {
    const cw = 330 * u, x = w / 2 + (i - 1) * (cw + 26 * u) - cw / 2, y = h * 0.52;
    const chosen = i === s.missionIndex;
    panel(ctx, x, y, cw, 128 * u, chosen ? 0.82 : 0.52);
    if (chosen) {
      ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4 * u;
      ctx.beginPath(); ctx.roundRect(x, y, cw, 128 * u, 12); ctx.stroke();
    }
    text(ctx, `${i + 1}`, x + 26 * u, y + 52 * u, 40 * u, chosen ? AMBER : TEAL, 'left', 900);
    text(ctx, m.name, x + 66 * u, y + 48 * u, 25 * u, INK, 'left', 900);
    text(ctx, m.note, x + 26 * u, y + 86 * u, 18 * u, '#b9d6ec');
    text(ctx, `SCORE ×${m.scoreMul}`, x + 26 * u, y + 114 * u, 17 * u, AMBER, 'left', 800);
  });

  text(ctx, 'ENTER — TAKE OFF', w / 2, h * 0.52 + 196 * u, 34 * u, '#ffffff', 'center', 900);
  text(ctx, 'W/S throttle · ↑↓ pitch · A/D or ←→ roll · mouse steers · SPACE drop crate · F flap-brake · C camera · P pause',
    w / 2, h - 42 * u, 20 * u, '#cfe6f7', 'center', 600);
}

export function drawEnd(ctx, s, w, h) {
  const u = h / 800;
  ctx.fillStyle = 'rgba(6,14,28,0.52)';
  ctx.fillRect(0, 0, w, h);
  const won = s.phase === 'won';
  panel(ctx, w / 2 - 400 * u, h * 0.20, 800 * u, 468 * u, 0.88);
  text(ctx, won ? '🏔  SORTIE COMPLETE' : '✦  SORTIE LOST', w / 2, h * 0.20 + 78 * u,
    52 * u, won ? AMBER : '#ffb4a2', 'center', 900);
  wrapText(ctx, s.reason, w / 2, h * 0.20 + 130 * u, 700 * u, 24 * u, '#d9ecfa');
  const rows = [
    ['FINAL SCORE', `${s.score}`],
    ['GRADE', gradeFor(s)],
    ['RINGS THREADED', `${s.stats.rings} / 3`],
    ['SUPPLY DROPS', `${s.stats.drops} / 3`],
    ['BEST DROP', s.stats.bestDrop > 900 ? '—' : `${s.stats.bestDrop} m from the hut`],
    ['BEST STREAK', s.bestStreak ? `${s.bestStreak} clean legs in a row` : '—'],
    ['TIME', `${Math.floor(s.finishedAt / 60)}:${String(Math.floor(s.finishedAt % 60)).padStart(2, '0')}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = h * 0.20 + 196 * u + i * 38 * u;
    text(ctx, label, w / 2 - 300 * u, y, 20 * u, TEAL);
    text(ctx, value, w / 2 + 300 * u, y, 24 * u, INK, 'right', 800);
  });
  text(ctx, 'ENTER — FLY AGAIN      1/2/3 — CHANGE MISSION', w / 2, h * 0.20 + 524 * u,
    24 * u, '#ffffff', 'center', 800);
}

export function drawPaused(ctx, w, h) {
  const u = h / 800;
  ctx.fillStyle = 'rgba(6,14,28,0.5)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'PAUSED', w / 2, h * 0.44, 64 * u, '#ffffff', 'center', 900);
  text(ctx, 'P — resume · R — restart sortie · C — camera · M — sound',
    w / 2, h * 0.44 + 54 * u, 23 * u, '#d9ecfa', 'center', 600);
}

function wrapText(ctx, str, cx, y, maxWidth, size, col) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, cx, ly, size, col, 'center', 600);
      line = word; ly += size * 1.35;
    } else line = trial;
  }
  if (line) text(ctx, line, cx, ly, size, col, 'center', 600);
}
