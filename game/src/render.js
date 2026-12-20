// Scene rendering: aurora sky, snow valley, pine slopes, beacon rings,
// lamplit huts, the frozen lake strip and the rescue ski-plane.
// A hand-rolled perspective projection keeps it dependency-free.
import { OBJECTIVES, HUTS, STRIP, terrainHeight, riverCentre, clamp, lerp } from './world.js';
import { currentObjective, predictDrop } from './flight.js';

export function makeCamera(s, w, h) {
  const back = s.camera === 'cockpit' ? 4 : 46;
  return {
    x: s.x * 0.72, y: s.y + (s.camera === 'cockpit' ? 3 : 13), z: s.z - back,
    cx: w / 2, horizon: h * 0.46, focal: h * 1.02, w, h,
  };
}

export function project(cam, x, y, z) {
  const dz = z - cam.z;
  if (dz < 3) return null;
  const scale = cam.focal / dz;
  return { x: cam.cx + (x - cam.x) * scale, y: cam.horizon + (cam.y - y) * scale, scale, dz };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, s, scenery, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, '#0a1230');
  g.addColorStop(0.42, '#173a5e');
  g.addColorStop(0.72, '#3d7d8c');
  g.addColorStop(0.92, '#e8a06a');
  g.addColorStop(1, '#f6c489');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Stars fading toward the dawn horizon.
  for (const star of scenery.stars) {
    const tw = 0.55 + 0.45 * Math.sin(s.t * 1.7 + star.tw);
    ctx.globalAlpha = tw * (1 - star.y * 1.35);
    ctx.fillStyle = '#eaf4ff';
    ctx.beginPath();
    ctx.arc(star.x * w, star.y * h, star.r, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Moon with a soft halo, upper right.
  const mx = w * 0.83, my = h * 0.14;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
  halo.addColorStop(0, 'rgba(240,246,255,0.5)');
  halo.addColorStop(1, 'rgba(240,246,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 90, my - 90, 180, 180);
  ctx.fillStyle = '#f2f6ff';
  ctx.beginPath(); ctx.arc(mx, my, 21, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(190,205,230,0.55)';
  ctx.beginPath(); ctx.arc(mx - 7, my + 4, 4.5, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 6, my - 8, 3.2, 0, 6.29); ctx.fill();

  drawAurora(ctx, s, w, h);
  drawFarPeaks(ctx, s, w, h);
}

// Two translucent aurora curtains, slowly breathing.
function drawAurora(ctx, s, w, h) {
  const bands = [
    { base: 0.10, amp: 34, hue: 'rgba(94,255,190,', a: 0.46, ph: 0 },
    { base: 0.17, amp: 26, hue: 'rgba(150,120,255,', a: 0.32, ph: 2.4 },
    { base: 0.05, amp: 20, hue: 'rgba(80,220,255,', a: 0.26, ph: 4.1 },
  ];
  for (const b of bands) {
    ctx.beginPath();
    for (let x = -40; x <= w + 40; x += 26) {
      const y = h * b.base
        + Math.sin(x * 0.0042 + s.t * 0.24 + b.ph) * b.amp
        + Math.sin(x * 0.011 - s.t * 0.13 + b.ph) * b.amp * 0.35;
      x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = w + 40; x >= -40; x -= 26) {
      const y = h * b.base + h * 0.17
        + Math.sin(x * 0.0042 + s.t * 0.24 + b.ph) * b.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, h * b.base - 30, 0, h * b.base + h * 0.19);
    grad.addColorStop(0, b.hue + '0)');
    grad.addColorStop(0.35, b.hue + b.a + ')');
    grad.addColorStop(1, b.hue + '0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }
}

// Silhouette ranges on the horizon, parallaxed by heading.
function drawFarPeaks(ctx, s, w, h) {
  const layers = [
    { y: 0.50, amp: 66, col: '#2b4a73', seed: 1.3, par: 0.02 },
    { y: 0.53, amp: 46, col: '#1d3757', seed: 4.6, par: 0.05 },
  ];
  for (const L of layers) {
    ctx.beginPath();
    ctx.moveTo(-20, h * L.y + 60);
    for (let x = -20; x <= w + 20; x += 34) {
      const n = Math.abs(Math.sin((x + s.x * L.par * 10) * 0.006 + L.seed))
        + 0.55 * Math.abs(Math.sin(x * 0.017 + L.seed * 2.0));
      ctx.lineTo(x, h * L.y - n * L.amp + 42);
    }
    ctx.lineTo(w + 20, h * L.y + 80);
    ctx.closePath();
    ctx.fillStyle = L.col;
    ctx.fill();
  }
}

export function drawValley(ctx, s, scenery, cam) {
  const zStart = Math.floor((cam.z - 60) / 40) * 40;
  // Ground strips, far to near.
  for (let z = zStart + 1280; z >= zStart; z -= 40) {
    const shade = ((z / 40) % 2 + 2) % 2;
    const a = project(cam, -640, 0, z), b = project(cam, 640, 0, z);
    const c = project(cam, 640, 0, z + 40), d = project(cam, -640, 0, z + 40);
    if (!a || !b || !c || !d) continue;
    poly(ctx, [a, b, c, d], shade ? '#c9d9ea' : '#bccfe4');
    // Frozen river band winding through the strip.
    const rc0 = riverCentre(z), rc1 = riverCentre(z + 40);
    const r = [
      project(cam, rc0 - 19, 0.4, z), project(cam, rc0 + 19, 0.4, z),
      project(cam, rc1 + 19, 0.4, z + 40), project(cam, rc1 - 19, 0.4, z + 40),
    ];
    if (r.every(Boolean)) poly(ctx, r, shade ? '#8fd0dd' : '#7cc2d4');
  }
  drawSlopes(ctx, cam, zStart);
  drawStrip(ctx, s, cam);
  drawVillage(ctx, scenery, cam);
  drawTrees(ctx, scenery, cam);
  drawRocks(ctx, scenery, cam);
}

// The valley walls: stepped ridge faces with snow caps and pine shadow.
function drawSlopes(ctx, cam, zStart) {
  for (const side of [-1, 1]) {
    for (let z = zStart + 1240; z >= zStart; z -= 80) {
      const inner0 = project(cam, side * 168, terrainHeight(side * 168, z), z);
      const inner1 = project(cam, side * 168, terrainHeight(side * 168, z + 80), z + 80);
      const mid0 = project(cam, side * 300, terrainHeight(side * 300, z), z);
      const mid1 = project(cam, side * 300, terrainHeight(side * 300, z + 80), z + 80);
      const top0 = project(cam, side * 520, terrainHeight(side * 520, z), z);
      const top1 = project(cam, side * 520, terrainHeight(side * 520, z + 80), z + 80);
      if (!inner0 || !inner1 || !mid0 || !mid1 || !top0 || !top1) continue;
      const alt = ((z / 80) % 2 + 2) % 2;
      poly(ctx, [inner0, mid0, mid1, inner1], side < 0
        ? (alt ? '#33506e' : '#2c4763') : (alt ? '#47688a' : '#3f5f80'));
      poly(ctx, [mid0, top0, top1, mid1], side < 0
        ? (alt ? '#5d7d9e' : '#547391') : (alt ? '#7d9bb8' : '#7290ae'));
      // Snow cap highlight along the crest.
      ctx.strokeStyle = 'rgba(240,248,255,0.75)';
      ctx.lineWidth = Math.max(1, top0.scale * 2.4);
      ctx.beginPath(); ctx.moveTo(top0.x, top0.y); ctx.lineTo(top1.x, top1.y); ctx.stroke();
    }
  }
}

// The frozen lake landing strip: ice sheet, centreline, threshold lights.
function drawStrip(ctx, s, cam) {
  const corners = [
    project(cam, -86, 0.5, STRIP.z0 - 130), project(cam, 86, 0.5, STRIP.z0 - 130),
    project(cam, 86, 0.5, STRIP.z1 + 90), project(cam, -86, 0.5, STRIP.z1 + 90),
  ];
  if (!corners.every(Boolean)) return;
  poly(ctx, corners, '#a8dbe6');
  const runway = [
    project(cam, -STRIP.halfWidth, 0.8, STRIP.z0), project(cam, STRIP.halfWidth, 0.8, STRIP.z0),
    project(cam, STRIP.halfWidth, 0.8, STRIP.z1), project(cam, -STRIP.halfWidth, 0.8, STRIP.z1),
  ];
  if (runway.every(Boolean)) poly(ctx, runway, '#e9f4f8');
  // Centreline dashes and edge lights.
  for (let z = STRIP.z0 + 24; z < STRIP.z1; z += 46) {
    const a = project(cam, 0, 1, z), b = project(cam, 0, 1, z + 22);
    if (!a || !b) continue;
    ctx.strokeStyle = '#e2703a';
    ctx.lineWidth = Math.max(1.4, a.scale * 1.7);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  const blink = Math.sin(s.t * 4.2) > 0;
  for (let z = STRIP.z0; z <= STRIP.z1; z += 58) {
    for (const side of [-1, 1]) {
      const p = project(cam, side * (STRIP.halfWidth + 5), 2.2, z);
      if (!p) continue;
      ctx.fillStyle = blink ? '#ffd166' : '#c98f2e';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, p.scale * 1.5), 0, 6.29); ctx.fill();
    }
  }
  // Pressure cracks wandering across the lake ice, fixed by seed so the
  // sheet reads as frozen water rather than a painted rectangle.
  ctx.strokeStyle = 'rgba(90,150,175,0.55)';
  for (let i = 0; i < 14; i++) {
    const seed = i * 37.7;
    let x = -78 + ((Math.sin(seed) * 43758.5) % 1 + 1) % 1 * 156;
    let z = STRIP.z0 - 110 + i * 46;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const p = project(cam, x, 0.7, z);
      if (!p) break;
      k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      x += Math.sin(seed + k * 1.9) * 26;
      z += 30 + Math.cos(seed + k) * 12;
    }
    ctx.stroke();
  }
  // PAPI glidepath lights left of the threshold: white = above the path,
  // red = below it, two and two when the approach is on slope.
  const glideY = clamp((STRIP.z0 + 130 - s.z) * 0.052, 1.5, 68);
  const err = s.y - glideY;
  const whites = err > 16 ? 4 : err > 5 ? 3 : err > -5 ? 2 : err > -16 ? 1 : 0;
  for (let i = 0; i < 4; i++) {
    const p = project(cam, -STRIP.halfWidth - 18 - i * 9, 2.6, STRIP.z0 + 6);
    if (!p) continue;
    ctx.fillStyle = i < whites ? '#ffffff' : '#ff4d4d';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, p.scale * 2.0), 0, 6.29); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Windsock by the threshold, streaming with the live crosswind.
  const sockBase = project(cam, STRIP.halfWidth + 26, 0, STRIP.z0 - 30);
  const sockTop = project(cam, STRIP.halfWidth + 26, 15, STRIP.z0 - 30);
  if (sockBase && sockTop && sockBase.dz < 1200) {
    ctx.strokeStyle = '#dfeaf4';
    ctx.lineWidth = Math.max(1.6, sockBase.scale * 1.2);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const dir = s.wind >= 0 ? 1 : -1;
    const len = (10 + Math.min(16, Math.abs(s.wind) * 2.2)) * sockTop.scale;
    const flutter = Math.sin(s.t * 6.3) * 2.4 * sockTop.scale;
    for (let i = 0; i < 3; i++) {
      const x0 = sockTop.x + dir * len * (i / 3), x1 = sockTop.x + dir * len * ((i + 1) / 3);
      const r0 = (3.6 - i * 0.9) * sockTop.scale, r1 = (2.7 - i * 0.9) * sockTop.scale;
      poly(ctx, [
        { x: x0, y: sockTop.y - r0 + flutter * (i / 3) },
        { x: x1, y: sockTop.y - r1 + flutter * ((i + 1) / 3) },
        { x: x1, y: sockTop.y + r1 + flutter * ((i + 1) / 3) },
        { x: x0, y: sockTop.y + r0 + flutter * (i / 3) },
      ], i % 2 ? '#fff3d6' : '#ff8c42');
    }
  }
  const label = project(cam, 0, 3, STRIP.z0 + 58);
  if (label && label.dz < 900) {
    ctx.fillStyle = 'rgba(23,52,77,0.85)';
    ctx.font = `700 ${Math.max(11, label.scale * 11)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('LAKE STRIP', label.x, label.y);
  }
}

function drawVillage(ctx, scenery, cam) {
  for (const house of scenery.village) {
    const p = project(cam, house.x, 0, house.z);
    if (!p || p.dz > 1050) continue;
    const w = house.w * p.scale, hgt = house.w * 0.72 * p.scale;
    ctx.fillStyle = '#3a2e33';
    ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
    poly(ctx, [
      { x: p.x - w * 0.62, y: p.y - hgt }, { x: p.x, y: p.y - hgt * 1.62 },
      { x: p.x + w * 0.62, y: p.y - hgt },
    ], '#e8eef6');
    ctx.fillStyle = `rgba(255,196,92,${house.lit})`;
    const ww = Math.max(1.4, w * 0.16);
    ctx.fillRect(p.x - w * 0.28, p.y - hgt * 0.62, ww, ww * 1.2);
    ctx.fillRect(p.x + w * 0.14, p.y - hgt * 0.62, ww, ww * 1.2);
  }
}

function drawTrees(ctx, scenery, cam) {
  for (const tree of scenery.trees) {
    const dz = tree.z - cam.z;
    if (dz < 6 || dz > 980) continue;
    const ground = terrainHeight(tree.x, tree.z);
    const p = project(cam, tree.x, ground, tree.z);
    if (!p || p.x < -60 || p.x > cam.w + 60) continue;
    const h = tree.h * p.scale;
    if (h < 2.4) continue;
    const wHalf = h * 0.30;
    const greens = ['#173d33', '#1d4a3a', '#24543f', '#14332c'];
    ctx.fillStyle = greens[Math.floor(tree.tone * 4) % 4];
    for (let tier = 0; tier < 3; tier++) {
      const ty = p.y - h * (0.34 * tier);
      const tw = wHalf * (1 - tier * 0.26);
      poly(ctx, [
        { x: p.x - tw, y: ty }, { x: p.x, y: ty - h * 0.52 }, { x: p.x + tw, y: ty },
      ], ctx.fillStyle);
    }
    // Snow dusting on the crown.
    ctx.fillStyle = 'rgba(238,246,255,0.8)';
    poly(ctx, [
      { x: p.x - wHalf * 0.20, y: p.y - h * 0.94 },
      { x: p.x, y: p.y - h * 1.20 },
      { x: p.x + wHalf * 0.20, y: p.y - h * 0.94 },
    ], ctx.fillStyle);
  }
}

function drawRocks(ctx, scenery, cam) {
  for (const rock of scenery.rocks) {
    const p = project(cam, rock.x, terrainHeight(rock.x, rock.z), rock.z);
    if (!p || p.dz > 700) continue;
    const s = rock.s * p.scale;
    poly(ctx, [
      { x: p.x - s, y: p.y }, { x: p.x - s * 0.3, y: p.y - s * 0.85 },
      { x: p.x + s * 0.55, y: p.y - s * 0.6 }, { x: p.x + s, y: p.y },
    ], '#5a6b7d');
  }
}

export function drawObjectives(ctx, s, cam) {
  const active = currentObjective(s);
  // Huts first (they sit under their drop targets).
  for (const hut of HUTS) drawHut(ctx, s, cam, hut);
  for (const obj of OBJECTIVES) {
    if (obj.kind === 'ring') drawRing(ctx, s, cam, obj, obj === active);
    if (obj.kind === 'drop') drawDropTarget(ctx, s, cam, obj, obj === active);
  }
  if (active.kind === 'drop') drawDropMarker(ctx, s, cam, active);
  if (s.crate) drawCrate(ctx, cam, s.crate, true);
  for (const c of s.landedCrates) drawCrate(ctx, cam, { ...c, y: terrainHeight(c.x, c.z) + 1 }, false);
}

function drawRing(ctx, s, cam, obj, isActive) {
  const p = project(cam, obj.x, obj.y, obj.z);
  if (!p || p.dz > 1500) return;
  const r = obj.r * p.scale;
  // Beacon pillar so the ring can be found from far up the valley.
  if (isActive) {
    const base = project(cam, obj.x, 0, obj.z);
    if (base) {
      const grad = ctx.createLinearGradient(0, p.y, 0, base.y);
      grad.addColorStop(0, 'rgba(255,209,102,0.34)');
      grad.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - Math.max(2, r * 0.05), p.y, Math.max(4, r * 0.10), base.y - p.y);
    }
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1, 0.94);
  ctx.strokeStyle = isActive ? '#ffd166' : 'rgba(190,215,235,0.55)';
  ctx.lineWidth = Math.max(2.4, r * 0.085);
  ctx.shadowColor = isActive ? 'rgba(255,190,80,0.9)' : 'transparent';
  ctx.shadowBlur = isActive ? 18 : 0;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = isActive ? '#fff3d6' : 'rgba(230,242,252,0.5)';
  ctx.lineWidth = Math.max(1.2, r * 0.03);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, 6.29); ctx.stroke();
  // Rotating beacon lamps around the frame.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283 + s.t * (isActive ? 1.15 : 0.3);
    ctx.fillStyle = i % 2 ? '#ff8c42' : '#ffe9b0';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(1.8, r * 0.045), 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
}

function drawDropTarget(ctx, s, cam, obj, isActive) {
  const p = project(cam, obj.x, 0.6, obj.z);
  if (!p || p.dz > 1400) return;
  const pulse = isActive ? 1 + Math.sin(s.t * 3.4) * 0.08 : 1;
  for (const [rad, col] of [[52, 'rgba(255,140,66,0.30)'], [34, 'rgba(255,209,102,0.42)'], [17, 'rgba(255,243,214,0.75)']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rad * p.scale * pulse, rad * p.scale * 0.30 * pulse, 0, 0, 6.29);
    ctx.fill();
  }
  if (isActive) {
    const top = project(cam, obj.x, 120, obj.z);
    if (top) {
      const grad = ctx.createLinearGradient(0, top.y, 0, p.y);
      grad.addColorStop(0, 'rgba(255,140,66,0)');
      grad.addColorStop(1, 'rgba(255,140,66,0.36)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - 3, top.y, 6, p.y - top.y);
    }
  }
}

// Predicted crate landing point on the snow: amber while lining up,
// green inside scoring range, so the release moment is readable at speed.
function drawDropMarker(ctx, s, cam, obj) {
  const pred = predictDrop(s);
  const p = project(cam, pred.x, 1.2, pred.z);
  if (!p || p.dz > 1400) return;
  const onTarget = Math.hypot(pred.x - obj.x, pred.z - obj.z) <= 55;
  const col = onTarget ? '#7dffb0' : '#ffd166';
  const pulse = 1 + Math.sin(s.t * 5) * 0.14;
  const rx = Math.max(7, 26 * p.scale * pulse), ry = rx * 0.32;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2, p.scale * 1.8);
  ctx.shadowColor = col;
  ctx.shadowBlur = onTarget ? 16 : 8;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - rx * 0.55, p.y - ry * 0.55); ctx.lineTo(p.x + rx * 0.55, p.y + ry * 0.55);
  ctx.moveTo(p.x + rx * 0.55, p.y - ry * 0.55); ctx.lineTo(p.x - rx * 0.55, p.y + ry * 0.55);
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (p.dz < 950) {
    ctx.fillStyle = col;
    ctx.font = `800 ${Math.max(11, 9 * p.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(onTarget ? 'DROP POINT ✓' : 'DROP POINT', p.x, p.y - ry - 8);
  }
}

function drawHut(ctx, s, cam, hut) {
  const p = project(cam, hut.x, 0, hut.z);
  if (!p || p.dz > 1300) return;
  const w = 30 * p.scale, h = 17 * p.scale;
  // Warm light pool on the snow.
  ctx.fillStyle = 'rgba(255,190,100,0.20)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + h * 0.06, w * 0.95, h * 0.30, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#4a3226';
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = '#5d4030';
  for (let i = 1; i < 4; i++) ctx.fillRect(p.x - w / 2, p.y - h + (h / 4) * i, w, Math.max(1, p.scale));
  poly(ctx, [
    { x: p.x - w * 0.62, y: p.y - h }, { x: p.x, y: p.y - h * 1.78 },
    { x: p.x + w * 0.62, y: p.y - h },
  ], '#eef4fb');
  poly(ctx, [
    { x: p.x - w * 0.62, y: p.y - h }, { x: p.x, y: p.y - h * 1.78 },
    { x: p.x, y: p.y - h },
  ], '#d7e4f2');
  // Lit windows and door.
  ctx.fillStyle = '#ffc95e';
  ctx.fillRect(p.x - w * 0.36, p.y - h * 0.72, w * 0.18, h * 0.34);
  ctx.fillRect(p.x + w * 0.18, p.y - h * 0.72, w * 0.18, h * 0.34);
  ctx.fillStyle = '#2e1f18';
  ctx.fillRect(p.x - w * 0.08, p.y - h * 0.78, w * 0.16, h * 0.78);
  // Chimney smoke curling into the still air.
  for (let i = 0; i < 5; i++) {
    const ph = (s.t * 0.24 + i * 0.2) % 1;
    ctx.fillStyle = `rgba(230,238,248,${0.34 * (1 - ph)})`;
    ctx.beginPath();
    ctx.arc(p.x + w * 0.30 + ph * w * 0.5, p.y - h * 1.55 - ph * h * 1.5,
      (2.4 + ph * 6) * p.scale, 0, 6.29);
    ctx.fill();
  }
  if (p.dz < 760) {
    ctx.fillStyle = 'rgba(255,243,214,0.92)';
    ctx.font = `700 ${Math.max(10, 8.5 * p.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(hut.name + ' HUT', p.x, p.y - h * 2.05);
  }
}

function drawCrate(ctx, cam, crate, falling) {
  const p = project(cam, crate.x, crate.y, crate.z);
  if (!p || p.dz > 1100) return;
  const s = Math.max(3, 5.2 * p.scale);
  if (falling) {
    // Orange parachute canopy and lines.
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 2.5, s * 2.1, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 2.5, s * 1.25, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.9)';
    ctx.lineWidth = Math.max(1, p.scale * 0.5);
    for (const dx of [-1.9, -0.7, 0.7, 1.9]) {
      ctx.beginPath();
      ctx.moveTo(p.x + dx * s, p.y - s * 2.45);
      ctx.lineTo(p.x, p.y - s * 0.5);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.strokeStyle = '#5d3a1e';
  ctx.lineWidth = Math.max(1, p.scale * 0.6);
  ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.beginPath();
  ctx.moveTo(p.x - s / 2, p.y - s / 2); ctx.lineTo(p.x + s / 2, p.y + s / 2);
  ctx.moveTo(p.x + s / 2, p.y - s / 2); ctx.lineTo(p.x - s / 2, p.y + s / 2);
  ctx.stroke();
}

// Snow spray, wingtip vapour and drifting flakes near the camera.
export function drawWeather(ctx, s, cam) {
  const randSeed = Math.floor(s.t * 14);
  ctx.fillStyle = 'rgba(245,250,255,0.75)';
  for (let i = 0; i < 90; i++) {
    const n = Math.sin(i * 127.1 + randSeed * 0.7) * 43758.5;
    const fx = (n - Math.floor(n)) * cam.w;
    const fy = ((Math.sin(i * 311.7) * 12543.2) % 1 + 1) % 1;
    const y = (fy * cam.h + s.t * (26 + Math.abs(s.wind) * 7) + i * 13) % cam.h;
    const drift = s.wind * 3.2;
    ctx.globalAlpha = 0.22 + (i % 5) * 0.11;
    ctx.beginPath();
    ctx.arc((fx + drift * (y / cam.h) + cam.w) % cam.w, y, 1 + (i % 3) * 0.7, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The rescue ski-plane in chase view: cream and rescue-orange livery,
// high wing, ski gear, blinking nav lights, landing-light cone.
export function drawPlane(ctx, s, w, h) {
  if (s.camera === 'cockpit') return drawCockpit(ctx, s, w, h);
  const shakeX = (Math.random() - 0.5) * s.shake * 9;
  const shakeY = (Math.random() - 0.5) * s.shake * 7;
  const cx = w / 2 + s.roll * w * 0.045 + shakeX;
  const cy = (s.phase === 'title' ? h * 0.68 : h * 0.585) - s.pitch * h * 0.05 + shakeY;
  const u = (h / 800) * (s.phase === 'title' ? 0.8 : 0.92); // unit scale
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.roll * 0.92);

  // Landing-light cone reaching into the dusk ahead.
  const cone = ctx.createLinearGradient(0, 0, 0, -h * 0.34);
  cone.addColorStop(0, 'rgba(255,230,170,0.20)');
  cone.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = cone;
  poly(ctx, [
    { x: -16 * u, y: -6 * u }, { x: 16 * u, y: -6 * u },
    { x: 120 * u, y: -h * 0.34 }, { x: -120 * u, y: -h * 0.34 },
  ], cone);

  // Tailplane (nearest the camera, drawn first so the fuselage overlaps it).
  poly(ctx, [
    { x: -104 * u, y: 40 * u }, { x: -16 * u, y: 24 * u },
    { x: 16 * u, y: 24 * u }, { x: 104 * u, y: 40 * u },
    { x: 92 * u, y: 54 * u }, { x: -92 * u, y: 54 * u },
  ], '#d95f33');

  // Main wing, slight dihedral, orange tips.
  poly(ctx, [
    { x: -216 * u, y: -30 * u }, { x: -30 * u, y: -50 * u },
    { x: 30 * u, y: -50 * u }, { x: 216 * u, y: -30 * u },
    { x: 208 * u, y: -12 * u }, { x: -208 * u, y: -12 * u },
  ], '#f2e4c8');
  poly(ctx, [
    { x: -216 * u, y: -30 * u }, { x: -166 * u, y: -36 * u },
    { x: -166 * u, y: -16 * u }, { x: -208 * u, y: -12 * u },
  ], '#e2703a');
  poly(ctx, [
    { x: 216 * u, y: -30 * u }, { x: 166 * u, y: -36 * u },
    { x: 166 * u, y: -16 * u }, { x: 208 * u, y: -12 * u },
  ], '#e2703a');
  // Aileron hinge lines.
  ctx.strokeStyle = 'rgba(150,115,70,0.55)';
  ctx.lineWidth = 2 * u;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 70 * u, -28 * u);
    ctx.lineTo(side * 204 * u, -18 * u);
    ctx.stroke();
  }
  // Wing struts.
  ctx.strokeStyle = '#8a6a4a';
  ctx.lineWidth = 4.5 * u;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 22 * u, 34 * u);
    ctx.lineTo(side * 128 * u, -24 * u);
    ctx.stroke();
  }

  // Fuselage tapering away from the camera, cabin glass lit from inside.
  const body = ctx.createLinearGradient(-34 * u, 0, 34 * u, 0);
  body.addColorStop(0, '#c9b18c');
  body.addColorStop(0.5, '#f7ecd2');
  body.addColorStop(1, '#b89a72');
  poly(ctx, [
    { x: -30 * u, y: 44 * u }, { x: -27 * u, y: -34 * u },
    { x: -13 * u, y: -78 * u }, { x: 13 * u, y: -78 * u },
    { x: 27 * u, y: -34 * u }, { x: 30 * u, y: 44 * u },
  ], body);
  // Rescue cheatline along the fuselage.
  poly(ctx, [
    { x: -29 * u, y: 8 * u }, { x: 29 * u, y: 8 * u },
    { x: 30 * u, y: 24 * u }, { x: -30 * u, y: 24 * u },
  ], '#e2703a');
  // Cabin windows glowing amber.
  ctx.fillStyle = '#ffd98a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 17 * u, -46 * u, 9.5 * u, 13 * u, side * 0.18, 0, 6.29);
    ctx.fill();
  }
  ctx.fillStyle = '#2c4a63';
  ctx.beginPath();
  ctx.ellipse(0, -66 * u, 13 * u, 10 * u, 0, 0, 6.29);
  ctx.fill();
  // Cargo door outline on the rear fuselage.
  ctx.strokeStyle = 'rgba(120,90,55,0.65)';
  ctx.lineWidth = 2 * u;
  ctx.strokeRect(-19 * u, -6 * u, 38 * u, 34 * u);
  // Vertical fin rising from the tail, nearest the camera.
  poly(ctx, [
    { x: -11 * u, y: 34 * u }, { x: -5 * u, y: -44 * u },
    { x: 11 * u, y: -52 * u }, { x: 14 * u, y: 34 * u },
  ], '#e2703a');
  poly(ctx, [
    { x: -6 * u, y: -24 * u }, { x: 12 * u, y: -29 * u },
    { x: 13 * u, y: -8 * u }, { x: -4 * u, y: -4 * u },
  ], '#fff3d6');
  ctx.fillStyle = '#17344d';
  ctx.font = `800 ${16 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('R', 4 * u, -8 * u);

  // Ski gear: struts and long orange skis.
  ctx.strokeStyle = '#4c4238';
  ctx.lineWidth = 5 * u;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18 * u, 40 * u);
    ctx.lineTo(side * 52 * u, 86 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 6 * u, 44 * u);
    ctx.lineTo(side * 52 * u, 86 * u);
    ctx.stroke();
  }
  for (const side of [-1, 1]) {
    poly(ctx, [
      { x: side * 52 * u - 34 * u, y: 96 * u }, { x: side * 52 * u + 30 * u, y: 96 * u },
      { x: side * 52 * u + 44 * u, y: 86 * u }, { x: side * 52 * u + 30 * u, y: 104 * u },
      { x: side * 52 * u - 34 * u, y: 104 * u },
    ], '#e2703a');
  }

  // Nav lights: red left, green right, white tail strobe.
  const strobe = (s.t % 1.1) < 0.09;
  ctx.fillStyle = '#ff4d4d';
  ctx.beginPath(); ctx.arc(-214 * u, -22 * u, 6 * u, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3dff7a';
  ctx.beginPath(); ctx.arc(214 * u, -22 * u, 6 * u, 0, 6.29); ctx.fill();
  if (strobe) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(2 * u, -64 * u, 7 * u, 0, 6.29); ctx.fill();
  }
  // Wingtip vapour when pulling hard.
  if (Math.abs(s.roll) > 0.42 || s.vy > 11) {
    ctx.strokeStyle = 'rgba(245,250,255,0.4)';
    ctx.lineWidth = 3.4 * u;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 212 * u, -18 * u);
      ctx.quadraticCurveTo(side * 248 * u, 26 * u, side * 230 * u, 88 * u);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCockpit(ctx, s, w, h) {
  // Nose and glareshield; instruments are drawn by the HUD module.
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.86);
  ctx.quadraticCurveTo(w * 0.5, h * 0.74, w, h * 0.86);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2703a';
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.845, w * 0.085, h * 0.045, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,34,42,0.85)';
  ctx.lineWidth = Math.max(5, h * 0.012);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + side * w * 0.47, h * 0.98);
    ctx.lineTo(w / 2 + side * w * 0.30, h * 0.60);
    ctx.stroke();
  }
}
