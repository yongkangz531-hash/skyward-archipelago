// screens.js — title and mission select over the live archipelago, pause,
// debrief with grade and stars, and the crash report. Everything is drawn
// on the same canvas; mission cards report their rectangles for clicks.

import { MISSIONS, formatTime } from './missions.js';
import { CONTROL_HELP } from './input.js';
import { roundRect } from './aircraft.js';

const GOLD = '#ffd66e';
const INK = '#f4f8ff';
const DIM = 'rgba(220,232,245,0.78)';

export function missionCardRects(w, h) {
  const s = h / 720;
  const cardW = 232 * s, cardH = 196 * s, gap = 16 * s;
  const totalW = MISSIONS.length * cardW + (MISSIONS.length - 1) * gap;
  const x0 = w / 2 - totalW / 2;
  const y = h * 0.545;
  return MISSIONS.map((_, i) => ({ x: x0 + i * (cardW + gap), y, w: cardW, h: cardH }));
}

export function drawTitleScreen(ctx, w, h, bests, hoverIndex, time) {
  const s = h / 720;
  // Soft vignette so type sits over the sunset scene.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(8,16,30,0.42)');
  grad.addColorStop(0.45, 'rgba(8,16,30,0.10)');
  grad.addColorStop(1, 'rgba(8,16,30,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = `700 ${19 * s}px system-ui, sans-serif`;
  ctx.fillText('·  F I V E   S O R T I E S   O V E R   O N E   A R C H I P E L A G O  ·', w / 2, h * 0.105);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18 * s;
  ctx.shadowOffsetY = 4 * s;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${86 * s}px system-ui, sans-serif`;
  ctx.fillText('SKYWARD', w / 2, h * 0.205);
  ctx.font = `900 ${54 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe3a8';
  ctx.fillText('A R C H I P E L A G O', w / 2, h * 0.278);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = INK;
  ctx.font = `600 ${20 * s}px system-ui, sans-serif`;
  ctx.fillText('Chase & cockpit views · stall, flaps, fuel and damage · ring races, cargo drops, canyon runs,',
    w / 2, h * 0.335);
  ctx.fillText('short-strip landings and sea rescues — every sortie ends with a graded touchdown.',
    w / 2, h * 0.37);

  // Feature chips.
  const chips = ['5 MISSIONS', '2 CAMERAS (C)', 'LIVE GAUGES', 'PAPI + RUNWAY LIGHTS',
    'WIND & GUSTS', 'S/A/B/C GRADES'];
  ctx.font = `700 ${13.5 * s}px system-ui, sans-serif`;
  const widths = chips.map((c) => ctx.measureText(c).width + 30 * s);
  const total = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 10 * s;
  let cx = w / 2 - total / 2;
  chips.forEach((chip, i) => {
    roundRect(ctx, cx, h * 0.405, widths[i], 30 * s, 15 * s);
    ctx.fillStyle = 'rgba(10,20,36,0.62)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,110,0.55)';
    ctx.lineWidth = 1.4 * s; ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.fillText(chip, cx + widths[i] / 2, h * 0.405 + 20 * s);
    cx += widths[i] + 10 * s;
  });

  ctx.fillStyle = INK;
  ctx.font = `800 ${21 * s}px system-ui, sans-serif`;
  ctx.fillText('CHOOSE YOUR SORTIE — click a card or press 1–5', w / 2, h * 0.505);

  const rects = missionCardRects(w, h);
  MISSIONS.forEach((mission, i) => {
    const r = rects[i];
    const hover = i === hoverIndex;
    const lift = hover ? -8 * s : 0;
    roundRect(ctx, r.x, r.y + lift, r.w, r.h, 16 * s);
    ctx.fillStyle = hover ? 'rgba(16,34,56,0.92)' : 'rgba(10,22,38,0.82)';
    ctx.fill();
    ctx.strokeStyle = hover ? GOLD : 'rgba(160,195,230,0.4)';
    ctx.lineWidth = (hover ? 3 : 1.6) * s;
    ctx.stroke();
    // Number + icon medallion.
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(r.x + 34 * s, r.y + lift + 38 * s, 21 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2430';
    ctx.font = `900 ${22 * s}px system-ui, sans-serif`;
    ctx.fillText(mission.icon, r.x + 34 * s, r.y + lift + 46 * s);
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.font = `700 ${12.5 * s}px system-ui, sans-serif`;
    ctx.fillText(`MISSION ${mission.num} · PAR ${formatTime(mission.par)}`, r.x + 66 * s, r.y + lift + 32 * s);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${(mission.name.length > 11 ? 19.5 : 23) * s}px system-ui, sans-serif`;
    ctx.fillText(mission.name, r.x + 66 * s, r.y + lift + 58 * s);
    ctx.fillStyle = DIM;
    ctx.font = `500 ${14.5 * s}px system-ui, sans-serif`;
    wrapText(ctx, mission.tagline, r.x + 18 * s, r.y + lift + 92 * s, r.w - 36 * s, 20 * s);
    // Best result / stars.
    const best = bests[mission.id];
    ctx.font = `700 ${14 * s}px system-ui, sans-serif`;
    if (best) {
      ctx.fillStyle = GOLD;
      ctx.fillText(`${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)}  BEST ${best.score} · ${best.grade}`,
        r.x + 18 * s, r.y + lift + r.h - 18 * s);
    } else {
      ctx.fillStyle = 'rgba(220,232,245,0.5)';
      ctx.fillText('☆☆☆  NOT FLOWN YET', r.x + 18 * s, r.y + lift + r.h - 18 * s);
    }
    ctx.textAlign = 'center';
  });

  ctx.fillStyle = DIM;
  ctx.font = `600 ${15.5 * s}px system-ui, sans-serif`;
  const pulse = 0.72 + Math.sin(time * 2.6) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillText('Arrows / A D fly · Shift throttle · F flaps · G gear · C camera · T time of day · M mute',
    w / 2, h * 0.925);
  ctx.globalAlpha = 1;
  ctx.font = `500 ${13.5 * s}px system-ui, sans-serif`;
  ctx.fillText('Free flight: press 0.  Every island, gauge and sound is generated in code — fully offline.',
    w / 2, h * 0.962);
}

export function drawBriefing(ctx, w, h, mission) {
  const s = h / 720;
  ctx.fillStyle = 'rgba(6,12,22,0.55)';
  ctx.fillRect(0, 0, w, h);
  const bw = 680 * s, bh = 330 * s;
  const x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  roundRect(ctx, x, y, bw, bh, 20 * s);
  ctx.fillStyle = 'rgba(12,24,42,0.94)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4 * s; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(`MISSION ${mission.num} OF 5`, w / 2, y + 48 * s);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${44 * s}px system-ui, sans-serif`;
  ctx.fillText(`${mission.icon}  ${mission.name}`, w / 2, y + 100 * s);
  ctx.fillStyle = INK;
  ctx.font = `500 ${19 * s}px system-ui, sans-serif`;
  wrapText(ctx, mission.brief, x + 56 * s, y + 148 * s, bw - 112 * s, 27 * s, true);
  ctx.fillStyle = DIM;
  ctx.font = `600 ${16 * s}px system-ui, sans-serif`;
  ctx.fillText('Watch fuel and damage — they turn every sortie into decisions.', w / 2, y + bh - 84 * s);
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${21 * s}px system-ui, sans-serif`;
  ctx.fillText('ENTER / CLICK — TAKE OFF', w / 2, y + bh - 40 * s);
}

export function drawPause(ctx, w, h) {
  const s = h / 720;
  ctx.fillStyle = 'rgba(6,12,22,0.62)';
  ctx.fillRect(0, 0, w, h);
  const bw = 560 * s, bh = 560 * s;
  const x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  roundRect(ctx, x, y, bw, bh, 20 * s);
  ctx.fillStyle = 'rgba(12,24,42,0.95)'; ctx.fill();
  ctx.strokeStyle = 'rgba(160,195,230,0.5)'; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${40 * s}px system-ui, sans-serif`;
  ctx.fillText('PAUSED', w / 2, y + 62 * s);
  ctx.textAlign = 'left';
  CONTROL_HELP.forEach(([key, action], i) => {
    const ly = y + 112 * s + i * 29 * s;
    ctx.fillStyle = GOLD;
    ctx.font = `700 ${16 * s}px system-ui, sans-serif`;
    ctx.fillText(key, x + 56 * s, ly);
    ctx.fillStyle = INK;
    ctx.font = `500 ${16 * s}px system-ui, sans-serif`;
    ctx.fillText(action, x + 250 * s, ly);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.font = `600 ${16 * s}px system-ui, sans-serif`;
  ctx.fillText('P / Esc resume · R restart · Q… no, Q is rudder. Esc twice for menu.', w / 2, y + bh - 30 * s);
}

export function drawDebrief(ctx, w, h, mission, result, plane) {
  const s = h / 720;
  ctx.fillStyle = 'rgba(6,12,22,0.45)';
  ctx.fillRect(0, 0, w, h);
  const bw = 640 * s, bh = 500 * s;
  const x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  roundRect(ctx, x, y, bw, bh, 20 * s);
  ctx.fillStyle = 'rgba(12,24,42,0.94)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4 * s; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(`${mission.name.toUpperCase()} — DEBRIEF`, w / 2, y + 46 * s);
  // Grade medallion.
  const gradeColour = result.grade === 'S' ? '#ffd23c' : result.grade === 'A' ? '#7fd08a'
    : result.grade === 'B' ? '#6ec3e8' : '#e8a06e';
  ctx.fillStyle = gradeColour;
  ctx.beginPath(); ctx.arc(w / 2, y + 122 * s, 46 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16202e';
  ctx.font = `900 ${56 * s}px system-ui, sans-serif`;
  ctx.fillText(result.grade, w / 2, y + 142 * s);
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${30 * s}px system-ui, sans-serif`;
  ctx.fillText(`${'★'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}`, w / 2, y + 206 * s);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${26 * s}px system-ui, sans-serif`;
  ctx.fillText(`SCORE ${result.score} / 100`, w / 2, y + 242 * s);
  // Detail lines.
  result.lines.forEach(([label, value], i) => {
    const ly = y + 284 * s + i * 30 * s;
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.font = `600 ${16.5 * s}px system-ui, sans-serif`;
    ctx.fillText(label, x + 70 * s, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = `700 ${16.5 * s}px system-ui, sans-serif`;
    ctx.fillText(value, x + bw - 70 * s, ly);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${19 * s}px system-ui, sans-serif`;
  ctx.fillText('ENTER — NEXT SORTIE MENU · R — FLY IT AGAIN', w / 2, y + bh - 34 * s);
}

export function drawCrash(ctx, w, h, mission, reason, result) {
  const s = h / 720;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(40,8,6,0.25)');
  grad.addColorStop(1, 'rgba(20,4,4,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const bw = 660 * s, bh = 400 * s;
  const x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  roundRect(ctx, x, y, bw, bh, 20 * s);
  ctx.fillStyle = 'rgba(26,14,16,0.94)'; ctx.fill();
  ctx.strokeStyle = '#ff6a55'; ctx.lineWidth = 2.4 * s; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a70';
  ctx.font = `900 ${44 * s}px system-ui, sans-serif`;
  ctx.fillText('AIRCRAFT LOST', w / 2, y + 72 * s);
  ctx.fillStyle = INK;
  ctx.font = `500 ${20 * s}px system-ui, sans-serif`;
  wrapText(ctx, reason, x + 60 * s, y + 122 * s, bw - 120 * s, 29 * s, true);
  if (result) {
    ctx.fillStyle = DIM;
    ctx.font = `600 ${17 * s}px system-ui, sans-serif`;
    ctx.fillText(`Partial credit: ${result.score} / 100 (grade ${result.grade}) — the mission was not finished.`,
      w / 2, y + 222 * s);
  }
  ctx.fillStyle = DIM;
  ctx.font = `500 ${16.5 * s}px system-ui, sans-serif`;
  wrapText(ctx, 'Lessons that keep you alive: gear down before the flare, full flap for the short strip, '
    + 'never let speed decay in a steep bank, and go around early rather than forcing a bad approach.',
    x + 60 * s, y + 262 * s, bw - 120 * s, 24 * s, true);
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${20 * s}px system-ui, sans-serif`;
  ctx.fillText('R — TRY AGAIN · ENTER — MISSION MENU', w / 2, y + bh - 38 * s);
}

// Word-wrap helper; optionally centres each line.
export function wrapText(ctx, text, x, y, maxWidth, lineHeight, centre = false) {
  const words = text.split(' ');
  let line = '';
  let ly = y;
  const prevAlign = ctx.textAlign;
  if (centre) ctx.textAlign = 'center';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, centre ? x + maxWidth / 2 : x, ly);
      line = word;
      ly += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, centre ? x + maxWidth / 2 : x, ly);
  ctx.textAlign = prevAlign;
  return ly;
}
