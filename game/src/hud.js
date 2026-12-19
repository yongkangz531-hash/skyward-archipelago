// hud.js — flight instruments overlaid on the world: big altitude / speed /
// heading readouts, compass strip, speed and altitude tapes, throttle, fuel
// and damage bars, mission objective with a steering arrow, minimap, and
// stall / terrain warnings. Readable at a glance, even shrunk.

import { KNOTS, FEET, headingDeg } from './flight.js';
import { ISLANDS, RUNWAY, SHORT_STRIP, terrainHeight, clamp } from './world.js';
import { roundRect } from './aircraft.js';

const INK = '#f4f8ff';
const DIM = 'rgba(220,232,245,0.72)';
const PANEL = 'rgba(10,18,30,0.55)';
const GOLD = '#ffd66e';

export function drawHud(ctx, w, h, state) {
  const { plane, mission, target, time } = state;
  const s = h / 720;
  const kt = plane.speed * KNOTS;
  const altFt = Math.max(0, plane.y * FEET);
  const hdg = headingDeg(plane);

  drawCompassStrip(ctx, w, s, hdg, target, plane);
  if (!state.cockpit) {
    // In the cockpit the steam gauges carry these; keep the glass clear.
    drawTape(ctx, 26 * s, h * 0.30, 86 * s, h * 0.40, kt, 10, 0, 220, 'KT', s);
    drawTape(ctx, w - 112 * s, h * 0.30, 86 * s, h * 0.40, altFt, 200, 0, 12000, 'FT', s);
    drawSystems(ctx, w, h, s, plane);
    drawMinimap(ctx, w, h, s, plane, target, mission);
  }
  drawTopReadouts(ctx, w, s, kt, altFt, hdg, plane);
  if (mission) drawObjective(ctx, w, s, plane, mission, target, time);
  drawWarnings(ctx, w, h, s, plane, time);
  if (mission && mission.banner && time < mission.bannerUntil) {
    drawBanner(ctx, w, h, s, mission.banner);
  }
  // Flight-path marker: where the nose is actually taking you.
  const fpmX = w / 2 + Math.sin(plane.roll) * 10 * s;
  const fpmY = h * 0.46 - plane.pitch * 120 * s;
  ctx.strokeStyle = 'rgba(140,255,190,0.9)';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.arc(fpmX, fpmY, 11 * s, 0, Math.PI * 2);
  ctx.moveTo(fpmX - 26 * s, fpmY); ctx.lineTo(fpmX - 11 * s, fpmY);
  ctx.moveTo(fpmX + 11 * s, fpmY); ctx.lineTo(fpmX + 26 * s, fpmY);
  ctx.moveTo(fpmX, fpmY - 11 * s); ctx.lineTo(fpmX, fpmY - 20 * s);
  ctx.stroke();
}

function drawTopReadouts(ctx, w, s, kt, altFt, hdg, plane) {
  const items = [
    ['ALT', `${Math.round(altFt).toLocaleString('en-US')} FT`],
    ['SPD', `${Math.round(kt)} KT`],
    ['HDG', `${String(Math.round(hdg) % 360).padStart(3, '0')}°`],
    ['V/S', `${plane.vspeed >= 0 ? '+' : ''}${Math.round(plane.vspeed * 196.85)}`],
  ];
  const bw = 158 * s, bh = 54 * s;
  const x0 = w / 2 - (items.length * bw) / 2;
  items.forEach(([label, value], i) => {
    const x = x0 + i * bw;
    roundRect(ctx, x + 4 * s, 14 * s, bw - 8 * s, bh, 10 * s);
    ctx.fillStyle = PANEL; ctx.fill();
    ctx.strokeStyle = 'rgba(160,195,230,0.35)';
    ctx.lineWidth = 1.4 * s; ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = `700 ${13 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, 34 * s);
    ctx.fillStyle = INK;
    ctx.font = `800 ${25 * s}px system-ui, sans-serif`;
    ctx.fillText(value, x + bw / 2, 60 * s);
  });
}

function drawCompassStrip(ctx, w, s, hdg, target, plane) {
  const stripW = 460 * s, x0 = w / 2 - stripW / 2, y = 80 * s;
  roundRect(ctx, x0, y, stripW, 34 * s, 8 * s);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.save();
  roundRect(ctx, x0, y, stripW, 34 * s, 8 * s);
  ctx.clip();
  const pxPerDeg = stripW / 90;
  ctx.textAlign = 'center';
  for (let d = -50; d <= 50; d += 5) {
    const heading = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (headingDelta(heading, hdg)) * pxPerDeg;
    if (x < x0 + 6 || x > x0 + stripW - 6) continue;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = (major ? 2.2 : 1.2) * s;
    ctx.beginPath();
    ctx.moveTo(x, y + 22 * s);
    ctx.lineTo(x, y + (major ? 12 : 17) * s);
    ctx.stroke();
    if (major) {
      const label = heading === 0 ? 'N' : heading === 90 ? 'E' : heading === 180 ? 'S'
        : heading === 270 ? 'W' : String(heading / 10);
      ctx.fillStyle = heading === 0 ? '#ff8a70' : INK;
      ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
      ctx.fillText(label, x, y + 13 * s);
    }
  }
  // Objective bug on the strip.
  if (target) {
    const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z)) * 180 / Math.PI;
    const rel = headingDelta(((bearing % 360) + 360) % 360, hdg);
    if (Math.abs(rel) < 46) {
      const x = w / 2 + rel * pxPerDeg;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(x, y + 30 * s);
      ctx.lineTo(x - 7 * s, y + 19 * s);
      ctx.lineTo(x + 7 * s, y + 19 * s);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(w / 2, y + 2 * s);
  ctx.lineTo(w / 2 - 8 * s, y - 8 * s);
  ctx.lineTo(w / 2 + 8 * s, y - 8 * s);
  ctx.closePath(); ctx.fill();
}

function headingDelta(a, b) {
  let d = a - b;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

// Vertical tape (airspeed left, altitude right) with a boxed current value.
function drawTape(ctx, x, y, wdt, hgt, value, step, min, max, unit, s) {
  roundRect(ctx, x, y, wdt, hgt, 10 * s);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(160,195,230,0.3)';
  ctx.lineWidth = 1.3 * s; ctx.stroke();
  ctx.save();
  roundRect(ctx, x, y, wdt, hgt, 10 * s);
  ctx.clip();
  const pxPerUnit = (hgt * 0.62) / (step * 4);
  const first = Math.floor((value - step * 4) / step) * step;
  ctx.textAlign = 'center';
  for (let v = first; v <= value + step * 4; v += step) {
    if (v < min || v > max) continue;
    const yy = y + hgt / 2 - (v - value) * pxPerUnit;
    if (yy < y + 8 || yy > y + hgt - 8) continue;
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(x + wdt * 0.62, yy);
    ctx.lineTo(x + wdt * 0.92, yy);
    ctx.stroke();
    ctx.fillStyle = DIM;
    ctx.font = `600 ${14 * s}px system-ui, sans-serif`;
    ctx.fillText(v >= 1000 ? `${v / 1000}k` : String(v), x + wdt * 0.34, yy + 5 * s);
  }
  ctx.restore();
  // Current-value box in the middle.
  roundRect(ctx, x - 4 * s, y + hgt / 2 - 21 * s, wdt + 8 * s, 42 * s, 8 * s);
  ctx.fillStyle = 'rgba(8,14,24,0.88)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `800 ${23 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(value)}`, x + wdt / 2, y + hgt / 2 + 2 * s);
  ctx.fillStyle = GOLD;
  ctx.font = `700 ${11 * s}px system-ui, sans-serif`;
  ctx.fillText(unit, x + wdt / 2, y + hgt / 2 + 16 * s);
}

// Throttle / fuel / damage bars plus gear & flap state, lower left.
function drawSystems(ctx, w, h, s, plane) {
  const x = 26 * s, y = h - 168 * s, bw = 196 * s;
  roundRect(ctx, x - 10 * s, y - 14 * s, bw + 20 * s, 158 * s, 12 * s);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(160,195,230,0.3)';
  ctx.lineWidth = 1.3 * s; ctx.stroke();
  const bar = (label, frac, colour, row, text) => {
    const by = y + row * 40 * s;
    ctx.fillStyle = DIM;
    ctx.font = `700 ${13 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x, by + 4 * s);
    roundRect(ctx, x + 52 * s, by - 9 * s, bw - 52 * s, 17 * s, 5 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    roundRect(ctx, x + 52 * s, by - 9 * s, Math.max(6 * s, (bw - 52 * s) * clamp(frac, 0, 1)), 17 * s, 5 * s);
    ctx.fillStyle = colour; ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `700 ${13 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(text, x + bw - 4 * s, by + 4 * s);
  };
  bar('THR', plane.throttle, '#7fd08a', 0, `${Math.round(plane.throttle * 100)}%`);
  bar('FUEL', plane.fuel / 100, plane.fuel < 22 ? '#ff5040' : '#ffb340', 1, `${Math.round(plane.fuel)}%`);
  bar('DMG', plane.damage / 100, '#ff5040', 2, `${Math.round(plane.damage)}%`);
  ctx.textAlign = 'left';
  ctx.font = `700 ${14 * s}px system-ui, sans-serif`;
  ctx.fillStyle = plane.gearDown ? '#2ee66b' : DIM;
  ctx.fillText(plane.gearDown ? '● GEAR DOWN' : '○ GEAR UP', x, y + 3 * 40 * s + 6 * s);
  ctx.fillStyle = plane.flaps > 0 ? '#ffb340' : DIM;
  ctx.fillText(`FLAPS ${plane.flaps}/2`, x + 118 * s, y + 3 * 40 * s + 6 * s);
}

function drawObjective(ctx, w, s, plane, mission, target, time) {
  const x = w / 2 - 300 * s, y = 126 * s, bw = 600 * s;
  roundRect(ctx, x, y, bw, 46 * s, 10 * s);
  ctx.fillStyle = 'rgba(10,18,30,0.5)'; ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${16 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(`${mission.def.icon} ${mission.def.name.toUpperCase()}`, x + 18 * s, y + 29 * s);
  if (target) {
    const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
    const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z));
    const rel = bearing - plane.heading;
    // Steering arrow rotates toward the objective.
    const ax = x + bw - 196 * s, ay = y + 23 * s;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -14 * s); ctx.lineTo(9 * s, 10 * s); ctx.lineTo(0, 4 * s); ctx.lineTo(-9 * s, 10 * s);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = `700 ${16 * s}px system-ui, sans-serif`;
    ctx.fillText(`${target.label}`, x + 218 * s, y + 29 * s);
    ctx.fillStyle = DIM;
    ctx.font = `600 ${15 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
      x + bw - 18 * s, y + 29 * s);
  }
  ctx.fillStyle = DIM;
  ctx.font = `600 ${14 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  const m = Math.floor(mission.time / 60), sec = Math.floor(mission.time % 60);
  ctx.fillText(`${m}:${String(sec).padStart(2, '0')}`, x + bw - 18 * s, y - 8 * s);
}

function drawMinimap(ctx, w, h, s, plane, target, mission) {
  const size = 196 * s;
  const x = w - size - 26 * s, y = h - size - 26 * s;
  roundRect(ctx, x - 8 * s, y - 8 * s, size + 16 * s, size + 16 * s, 14 * s);
  ctx.fillStyle = 'rgba(10,24,40,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(160,195,230,0.4)';
  ctx.lineWidth = 1.4 * s; ctx.stroke();
  ctx.save();
  roundRect(ctx, x, y, size, size, 10 * s);
  ctx.clip();
  ctx.fillStyle = '#1d4e6e';
  ctx.fillRect(x, y, size, size);
  const scale = size / 11500;
  const mapX = (wx) => x + size / 2 + wx * scale;
  const mapY = (wz) => y + size / 2 + wz * scale;
  // Islands as soft blobs, home runway as a strip.
  for (const isl of ISLANDS) {
    const r = isl.r * scale * 0.86;
    const grad = ctx.createRadialGradient(mapX(isl.x), mapY(isl.z), 1, mapX(isl.x), mapY(isl.z), r);
    grad.addColorStop(0, isl.h > 170 ? '#c9c2b2' : '#5d9c58');
    grad.addColorStop(0.75, '#6fae63');
    grad.addColorStop(1, 'rgba(232,205,150,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(mapX(isl.x), mapY(isl.z), r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(mapX(RUNWAY.x) - 1.6 * s, mapY(RUNWAY.z - 450), 3.2 * s, 900 * scale);
  ctx.fillRect(mapX(SHORT_STRIP.x - 210), mapY(SHORT_STRIP.z) - 1.4 * s, 420 * scale, 2.8 * s);
  ctx.fillStyle = DIM;
  ctx.font = `600 ${11 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('HOME', mapX(320), mapY(120));
  ctx.fillText('PALM CAY', mapX(-2900), mapY(1500) + 20 * s);
  // Objective dot, pulsing.
  if (target) {
    const pulse = 4.5 * s + Math.sin(performance.now() / 240) * 1.6 * s;
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(mapX(target.x), mapY(target.z), pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,110,0.5)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.arc(mapX(target.x), mapY(target.z), pulse + 5 * s, 0, Math.PI * 2); ctx.stroke();
  }
  // Own ship: a little plane triangle on heading.
  ctx.save();
  ctx.translate(mapX(plane.x), mapY(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9 * s); ctx.lineTo(6 * s, 7 * s); ctx.lineTo(0, 3.4 * s); ctx.lineTo(-6 * s, 7 * s);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.font = `700 ${12 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('N ↑', x + 4 * s, y + 16 * s);
}

function drawWarnings(ctx, w, h, s, plane, time) {
  const ground = Math.max(terrainHeight(plane.x, plane.z), 0);
  const agl = plane.y - ground;
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff3b30']);
  else if (agl < 55 && plane.vspeed < -4 && !plane.onGround) {
    warnings.push(['TERRAIN — PULL UP', '#ff3b30']);
  } else if (plane.fuel <= 0) warnings.push(['ENGINE STARVED — GLIDE TO A LANDING', '#ffb340']);
  else if (plane.fuel < 18) warnings.push(['LOW FUEL', '#ffb340']);
  if (plane.damage > 55) warnings.push(['AIRFRAME CRITICAL', '#ff3b30']);
  warnings.forEach(([text, colour], i) => {
    if (Math.sin(time * 7) < -0.55 && colour === '#ff3b30') return; // blink
    const y = h * 0.30 + i * 44 * s;
    ctx.font = `800 ${24 * s}px system-ui, sans-serif`;
    const tw = ctx.measureText(text).width;
    roundRect(ctx, w / 2 - tw / 2 - 20 * s, y - 28 * s, tw + 40 * s, 40 * s, 9 * s);
    ctx.fillStyle = 'rgba(30,6,6,0.62)'; ctx.fill();
    ctx.strokeStyle = colour; ctx.lineWidth = 2 * s; ctx.stroke();
    ctx.fillStyle = colour;
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, y);
  });
}

function drawBanner(ctx, w, h, s, text) {
  ctx.font = `800 ${30 * s}px system-ui, sans-serif`;
  const tw = ctx.measureText(text).width;
  const y = h * 0.295;
  roundRect(ctx, w / 2 - tw / 2 - 26 * s, y - 36 * s, tw + 52 * s, 52 * s, 12 * s);
  ctx.fillStyle = 'rgba(12,22,36,0.66)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, y);
}
