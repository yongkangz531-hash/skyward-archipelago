// aircraft.js — the aeroplane you look at: a detailed chase-view taildragger
// (spinning prop, flaps, gear, nav lights, registration) and a lit cockpit
// with working attitude, airspeed, altimeter, compass, fuel and damage
// gauges whose needles really move.

import { KNOTS, FEET, headingDeg, stallSpeed } from './flight.js';
import { clamp } from './world.js';

const PAINT = {
  cream: '#f3ead6', creamShade: '#d9cbae', red: '#c33d2e', redDark: '#96291d',
  teal: '#1f6f78', glass: 'rgba(140,205,235,0.85)', dark: '#2b2f36',
};

// Chase view: the aircraft seen from behind and slightly above, rolled with
// the bank, pitching a little with the climb. Drawn big and low in frame so
// the world stays visible over its wings.
export function drawChasePlane(ctx, w, h, plane, time) {
  const cx = w / 2;
  const cy = h * 0.735 + Math.sin(time * 2.1) * 2.5;
  const s = h / 720; // design scale
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.62);
  ctx.scale(s, s);
  const pitchSquash = 1 - Math.abs(plane.pitch) * 0.22;
  ctx.scale(1, pitchSquash);

  // Soft shadow blob is drawn by the caller on the ground; here, the plane.
  // --- main wing (low wing, slight dihedral, red tips) ---------------------
  const flapDrop = plane.flaps * 7;
  wing(ctx, -1, flapDrop);
  wing(ctx, 1, flapDrop);

  // --- tailplane + fin ------------------------------------------------------
  ctx.fillStyle = PAINT.creamShade;
  ctx.beginPath();
  ctx.moveTo(-118, 34); ctx.lineTo(-30, 22); ctx.lineTo(30, 22); ctx.lineTo(118, 34);
  ctx.lineTo(104, 52); ctx.lineTo(-104, 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAINT.red;
  ctx.beginPath();
  ctx.moveTo(-118, 34); ctx.lineTo(-88, 30); ctx.lineTo(-80, 50); ctx.lineTo(-104, 52);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(118, 34); ctx.lineTo(88, 30); ctx.lineTo(80, 50); ctx.lineTo(104, 52);
  ctx.closePath(); ctx.fill();
  // Fin rising toward the viewer, rudder hinge line, registration.
  ctx.fillStyle = PAINT.red;
  ctx.beginPath();
  ctx.moveTo(-13, 46); ctx.quadraticCurveTo(-16, -38, -4, -74);
  ctx.quadraticCurveTo(10, -78, 15, -40); ctx.lineTo(14, 46);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAINT.cream;
  ctx.beginPath();
  ctx.moveTo(-13, 10); ctx.quadraticCurveTo(-14, -30, -6, -58);
  ctx.lineTo(12, -52); ctx.lineTo(13, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAINT.teal;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-1', 0, -18);
  ctx.strokeStyle = 'rgba(60,40,30,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(4, -66); ctx.lineTo(5, 44); ctx.stroke();

  // --- fuselage: tapered body from tail cone to cowling --------------------
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, PAINT.creamShade);
  bodyGrad.addColorStop(0.38, PAINT.cream);
  bodyGrad.addColorStop(0.72, '#fff8e8');
  bodyGrad.addColorStop(1, PAINT.creamShade);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-17, 58);
  ctx.quadraticCurveTo(-44, 6, -42, -52);
  ctx.quadraticCurveTo(-40, -104, -24, -128);
  ctx.quadraticCurveTo(0, -142, 24, -128);
  ctx.quadraticCurveTo(40, -104, 42, -52);
  ctx.quadraticCurveTo(44, 6, 17, 58);
  ctx.quadraticCurveTo(0, 68, -17, 58);
  ctx.closePath(); ctx.fill();
  // Cheatline stripe along the body.
  ctx.strokeStyle = PAINT.red;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-40, -34); ctx.quadraticCurveTo(-43, 8, -20, 52);
  ctx.moveTo(40, -34); ctx.quadraticCurveTo(43, 8, 20, 52);
  ctx.stroke();

  // --- canopy with pilot silhouette and glass shine -------------------------
  const glassGrad = ctx.createLinearGradient(-30, -120, 30, -40);
  glassGrad.addColorStop(0, 'rgba(190,230,250,0.95)');
  glassGrad.addColorStop(0.55, PAINT.glass);
  glassGrad.addColorStop(1, 'rgba(70,130,175,0.9)');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(-27, -44);
  ctx.quadraticCurveTo(-30, -104, -8, -122);
  ctx.quadraticCurveTo(14, -126, 26, -104);
  ctx.quadraticCurveTo(31, -70, 27, -44);
  ctx.quadraticCurveTo(0, -34, -27, -44);
  ctx.closePath(); ctx.fill();
  // Pilot head + headset.
  ctx.fillStyle = '#3a2e28';
  ctx.beginPath(); ctx.arc(0, -86, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a4636';
  ctx.beginPath(); ctx.arc(0, -92, 13, Math.PI, 0); ctx.fill();
  ctx.fillStyle = PAINT.dark;
  ctx.fillRect(-16, -92, 6, 12); ctx.fillRect(10, -92, 6, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-20, -108); ctx.quadraticCurveTo(-24, -76, -18, -52);
  ctx.stroke();
  // Canopy frame.
  ctx.strokeStyle = PAINT.redDark;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-27, -44); ctx.quadraticCurveTo(-30, -104, -8, -122);
  ctx.quadraticCurveTo(14, -126, 26, -104); ctx.quadraticCurveTo(31, -70, 27, -44);
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-29, -78); ctx.quadraticCurveTo(0, -70, 29, -78); ctx.stroke();

  // --- cowling + spinning propeller disc ------------------------------------
  ctx.fillStyle = PAINT.red;
  ctx.beginPath();
  ctx.ellipse(0, -132, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAINT.redDark;
  ctx.beginPath();
  ctx.ellipse(0, -136, 30, 10, 0, 0, Math.PI);
  ctx.fill();
  const propR = 96;
  ctx.fillStyle = 'rgba(40,36,34,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -140, propR, propR * 0.30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,36,34,0.28)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, -140, propR, propR * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
  // Two blurred blades at the current prop angle.
  for (const off of [0, Math.PI]) {
    const a = plane.propAngle + off;
    const bx = Math.cos(a) * propR * 0.94;
    const by = -140 + Math.sin(a) * propR * 0.28;
    ctx.strokeStyle = 'rgba(52,42,36,0.55)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -140); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(243,234,214,0.8)';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(bx * 0.86, -140 + (by + 140) * 0.86);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.fillStyle = PAINT.dark;
  ctx.beginPath(); ctx.arc(0, -140, 9, 0, Math.PI * 2); ctx.fill();

  // --- landing gear ----------------------------------------------------------
  if (plane.gearDown) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(side * 34, 6); ctx.lineTo(side * 66, 62);
      ctx.stroke();
      ctx.fillStyle = PAINT.red;
      ctx.beginPath();
      ctx.ellipse(side * 68, 76, 15, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d1f24';
      ctx.beginPath();
      ctx.ellipse(side * 68, 80, 12, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9ced6';
      ctx.beginPath(); ctx.arc(side * 68, 80, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 56); ctx.lineTo(0, 82); ctx.stroke();
    ctx.fillStyle = '#1d1f24';
    ctx.beginPath(); ctx.ellipse(0, 90, 7, 11, 0, 0, Math.PI * 2); ctx.fill();
  }

  // --- nav lights: red port, green starboard, white tail strobe -------------
  navLight(ctx, -296, -6, '#ff3b30', time);
  navLight(ctx, 296, -6, '#2ee66b', time);
  if (Math.sin(time * 6.2) > 0.82) navLight(ctx, 0, 60, '#ffffff', time, true);

  ctx.restore();
}

function wing(ctx, side, flapDrop) {
  const tipX = side * 300, rootX = side * 30;
  const grad = ctx.createLinearGradient(rootX, 0, tipX, 0);
  grad.addColorStop(0, PAINT.cream);
  grad.addColorStop(0.82, PAINT.cream);
  grad.addColorStop(0.83, PAINT.red);
  grad.addColorStop(1, PAINT.redDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(rootX, -38);
  ctx.lineTo(tipX, -16);
  ctx.quadraticCurveTo(tipX + side * 8, -4, tipX - side * 6, 8);
  ctx.lineTo(rootX, 30);
  ctx.closePath(); ctx.fill();
  // Aileron hinge + flap section that droops with flap stage.
  ctx.strokeStyle = 'rgba(90,70,50,0.4)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(side * 120, 16); ctx.lineTo(tipX - side * 14, 4);
  ctx.stroke();
  if (flapDrop > 0) {
    ctx.fillStyle = PAINT.creamShade;
    ctx.beginPath();
    ctx.moveTo(side * 40, 28);
    ctx.lineTo(side * 118, 18);
    ctx.lineTo(side * 118, 18 + flapDrop);
    ctx.lineTo(side * 40, 28 + flapDrop);
    ctx.closePath(); ctx.fill();
  }
  // Wing walk + rivet line near the root.
  ctx.fillStyle = 'rgba(43,47,54,0.55)';
  ctx.fillRect(Math.min(rootX, side * 74), -6, Math.abs(74 - 30), 26);
}

function navLight(ctx, x, y, colour, time, strobe = false) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, strobe ? 34 : 24);
  glow.addColorStop(0, colour);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = strobe ? 0.95 : 0.75 + Math.sin(time * 3) * 0.15;
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, strobe ? 34 : 24, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
}

// ---------------------------------------------------------------------------
// Cockpit: glareshield, six-pack of steam gauges, throttle quadrant, yoke.
// The panel is backlit amber; needles are driven by the live flight state.
// ---------------------------------------------------------------------------
export function drawCockpit(ctx, w, h, plane, time) {
  const s = h / 720;
  // Windscreen pillars and roof.
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.085, 0); ctx.lineTo(w * 0.155, h * 0.52);
  ctx.lineTo(0, h * 0.6); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.915, 0); ctx.lineTo(w * 0.845, h * 0.52);
  ctx.lineTo(w, h * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);
  // Centre post + rear-view mirror.
  ctx.fillRect(w / 2 - 5 * s, 0, 10 * s, h * 0.16);
  roundRect(ctx, w / 2 - 74 * s, h * 0.045, 148 * s, 40 * s, 10 * s);
  ctx.fillStyle = '#14181f'; ctx.fill();
  const mirrorGrad = ctx.createLinearGradient(0, h * 0.045, 0, h * 0.1);
  mirrorGrad.addColorStop(0, '#8fb8d8'); mirrorGrad.addColorStop(1, '#e8b98a');
  roundRect(ctx, w / 2 - 68 * s, h * 0.045 + 5 * s, 136 * s, 30 * s, 7 * s);
  ctx.fillStyle = mirrorGrad; ctx.fill();
  // Prop blur across the windscreen.
  ctx.fillStyle = 'rgba(35,32,30,0.055)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.52, w * 0.30, h * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const off of [0, Math.PI]) {
    const a = plane.propAngle + off;
    ctx.strokeStyle = 'rgba(45,38,34,0.30)';
    ctx.lineWidth = 15 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.52);
    ctx.lineTo(w / 2 + Math.cos(a) * w * 0.29, h * 0.52 + Math.sin(a) * h * 0.29);
    ctx.stroke();
  }

  // --- panel ---------------------------------------------------------------
  const panelY = h * 0.635;
  const panelGrad = ctx.createLinearGradient(0, panelY, 0, h);
  panelGrad.addColorStop(0, '#2e333d');
  panelGrad.addColorStop(0.12, '#23272f');
  panelGrad.addColorStop(1, '#171a20');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, panelY + 26 * s);
  ctx.quadraticCurveTo(w / 2, panelY - 34 * s, w, panelY + 26 * s);
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  // Glareshield lip with stitching.
  ctx.strokeStyle = '#454c59';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 30 * s);
  ctx.quadraticCurveTo(w / 2, panelY - 30 * s, w, panelY + 30 * s);
  ctx.stroke();
  // Registration placard.
  ctx.fillStyle = '#e8dcc0';
  ctx.font = `700 ${17 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('SKYWARD · SKY-1', 34 * s, panelY + 58 * s);
  ctx.fillStyle = '#9aa5b5';
  ctx.font = `${13 * s}px system-ui, sans-serif`;
  ctx.fillText('ARCHIPELAGO TOURER', 34 * s, panelY + 80 * s);

  // --- six-pack gauges -------------------------------------------------------
  const gy = panelY + 118 * s;
  const gr = 57 * s;
  const gx = (i) => w / 2 + (i - 2.5) * 132 * s;
  drawAirspeed(ctx, gx(0), gy, gr, plane);
  drawAttitude(ctx, gx(1), gy, gr, plane);
  drawAltimeter(ctx, gx(2), gy, gr, plane);
  drawCompass(ctx, gx(3), gy, gr, plane);
  drawVerticalSpeed(ctx, gx(4), gy, gr, plane);
  drawEngineGauge(ctx, gx(5), gy, gr, plane);

  // Warning lamps row above the gauges.
  const lamps = [
    ['STALL', plane.stalled, '#ff3b30'],
    ['GEAR', plane.gearDown, '#2ee66b'],
    ['FLAP ' + plane.flaps, plane.flaps > 0, '#ffb340'],
    ['FUEL', plane.fuel < 22, '#ff3b30'],
    ['DMG', plane.damage > 35, '#ff3b30'],
  ];
  lamps.forEach(([label, on, colour], i) => {
    const lx = w / 2 + (i - 2) * 104 * s;
    const ly = panelY + 34 * s;
    roundRect(ctx, lx - 44 * s, ly - 14 * s, 88 * s, 28 * s, 6 * s);
    ctx.fillStyle = on ? colour : '#2b3038';
    ctx.fill();
    if (on && label === 'STALL' && Math.sin(time * 9) > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
    }
    ctx.fillStyle = on ? '#16181d' : '#7c8694';
    ctx.font = `700 ${14 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx, ly + 1);
  });
  ctx.textBaseline = 'alphabetic';

  // --- throttle quadrant + yoke ---------------------------------------------
  const qx = w * 0.845, qy = panelY + 66 * s;
  roundRect(ctx, qx - 34 * s, qy, 68 * s, 168 * s, 12 * s);
  ctx.fillStyle = '#1d2129'; ctx.fill();
  ctx.strokeStyle = '#3d4450'; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.fillStyle = '#9aa5b5';
  ctx.font = `700 ${12 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('THR', qx, qy + 22 * s);
  const slotTop = qy + 38 * s, slotBot = qy + 142 * s;
  ctx.fillStyle = '#101318';
  roundRect(ctx, qx - 7 * s, slotTop, 14 * s, slotBot - slotTop, 7 * s);
  ctx.fill();
  const leverY = slotBot - plane.throttle * (slotBot - slotTop);
  ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 6 * s;
  ctx.beginPath(); ctx.moveTo(qx, slotBot); ctx.lineTo(qx, leverY); ctx.stroke();
  ctx.fillStyle = '#c33d2e';
  ctx.beginPath(); ctx.arc(qx, leverY, 15 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(qx - 5 * s, leverY - 5 * s, 5 * s, 0, Math.PI * 2); ctx.fill();

  // Yoke, turning with roll, pushing/pulling with pitch.
  const yokeX = w * 0.30, yokeY = h * 0.868 + plane.pitch * 46 * s;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(plane.roll * 0.85);
  ctx.strokeStyle = '#14161b';
  ctx.lineWidth = 17 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-104 * s, -26 * s);
  ctx.quadraticCurveTo(-96 * s, 34 * s, -30 * s, 40 * s);
  ctx.lineTo(30 * s, 40 * s);
  ctx.quadraticCurveTo(96 * s, 34 * s, 104 * s, -26 * s);
  ctx.stroke();
  ctx.fillStyle = '#22262f';
  roundRect(ctx, -46 * s, 6 * s, 92 * s, 52 * s, 14 * s);
  ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SKYWARD', 0, 38 * s);
  ctx.restore();
  ctx.fillStyle = '#1d2129';
  ctx.fillRect(yokeX - 13 * s, yokeY + 40 * s, 26 * s, h - yokeY);
}

function gaugeFace(ctx, x, y, r, label) {
  const grad = ctx.createRadialGradient(x, y - r * 0.3, r * 0.2, x, y, r);
  grad.addColorStop(0, '#2c313b');
  grad.addColorStop(1, '#14171d');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#565f6e';
  ctx.lineWidth = r * 0.055;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,110,0.28)';
  ctx.lineWidth = r * 0.02;
  ctx.beginPath(); ctx.arc(x, y, r * 0.93, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c8b490';
  ctx.font = `600 ${r * 0.19}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
}

function needle(ctx, x, y, r, angle, colour = '#ffb340') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-r * 0.07, r * 0.16);
  ctx.lineTo(0, -r * 0.82);
  ctx.lineTo(r * 0.07, r * 0.16);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, Math.PI * 2); ctx.fill();
}

function tickRing(ctx, x, y, r, count, startAngle, sweep, labelEvery, labelFn) {
  ctx.fillStyle = '#dfe6ee';
  ctx.strokeStyle = '#dfe6ee';
  ctx.font = `600 ${r * 0.21}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const a = startAngle + (i / count) * sweep;
    const major = i % labelEvery === 0;
    ctx.lineWidth = major ? r * 0.045 : r * 0.022;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * r * 0.80, y - Math.cos(a) * r * 0.80);
    ctx.lineTo(x + Math.sin(a) * r * (major ? 0.68 : 0.74), y - Math.cos(a) * r * (major ? 0.68 : 0.74));
    ctx.stroke();
    if (major && labelFn) {
      ctx.fillText(labelFn(i), x + Math.sin(a) * r * 0.52, y - Math.cos(a) * r * 0.52);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

const GAUGE_START = -Math.PI * 0.75;
const GAUGE_SWEEP = Math.PI * 1.5;

function drawAirspeed(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, 'KNOTS');
  // Colour arcs: white flap range, green normal, yellow caution, red line.
  const arc = (fromKt, toKt, colour) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.86,
      GAUGE_START + (fromKt / 200) * GAUGE_SWEEP - Math.PI / 2,
      GAUGE_START + (toKt / 200) * GAUGE_SWEEP - Math.PI / 2);
    ctx.stroke();
  };
  arc(38, 85, '#e8e8e8'); arc(52, 145, '#3fae5a'); arc(145, 182, '#e8c33c'); arc(182, 186, '#e03a2e');
  tickRing(ctx, x, y, r, 20, GAUGE_START, GAUGE_SWEEP, 2, (i) => String(i * 10));
  const kt = clamp(plane.speed * KNOTS, 0, 200);
  needle(ctx, x, y, r, GAUGE_START + (kt / 200) * GAUGE_SWEEP);
  // Stall bug.
  const stallKt = stallSpeed(plane) * KNOTS;
  const a = GAUGE_START + (stallKt / 200) * GAUGE_SWEEP;
  ctx.fillStyle = '#ff5040';
  ctx.beginPath();
  ctx.arc(x + Math.sin(a) * r * 0.86, y - Math.cos(a) * r * 0.86, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#4a86c4';
  ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#7a5a3c';
  ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(-r * 1.4, pitchPx - r * 0.022, r * 2.8, r * 0.044);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = r * 0.03;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = pitchPx - deg * r * 0.02;
    const half = (Math.abs(deg) === 20 ? 0.34 : 0.22) * r;
    ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(half, yy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bank pointer.
  ctx.strokeStyle = '#ffd23c';
  ctx.lineWidth = r * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.14);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd23c';
  ctx.beginPath(); ctx.arc(x, y, r * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.96); ctx.lineTo(-r * 0.09, -r * 0.8); ctx.lineTo(r * 0.09, -r * 0.8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#565f6e';
  ctx.lineWidth = r * 0.055;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c8b490';
  ctx.font = `600 ${r * 0.19}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r * 0.82);
}

function drawAltimeter(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, 'ALTITUDE');
  tickRing(ctx, x, y, r, 10, 0, Math.PI * 2, 1, (i) => String(i));
  const feet = Math.max(0, plane.y * FEET);
  needle(ctx, x, y, r, (feet % 1000) / 1000 * Math.PI * 2);
  // Short fat thousands needle.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((feet % 10000) / 10000 * Math.PI * 2);
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, r * 0.1); ctx.lineTo(0, -r * 0.48); ctx.lineTo(r * 0.1, r * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `700 ${r * 0.26}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(feet)), x, y + r * 0.34);
}

function drawCompass(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, 'HEADING');
  const hdg = headingDeg(plane);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-hdg * Math.PI / 180);
  const points = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  ctx.fillStyle = '#dfe6ee';
  ctx.font = `700 ${r * 0.24}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  points.forEach((label, i) => {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = label === 'N' ? '#ff5040' : '#dfe6ee';
    ctx.fillText(label, 0, -r * 0.66);
    ctx.restore();
  });
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  // Fixed lubber line + digital readout.
  ctx.fillStyle = '#ffd23c';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.98); ctx.lineTo(x - r * 0.09, y - r * 0.8); ctx.lineTo(x + r * 0.09, y - r * 0.8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `700 ${r * 0.3}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(hdg) % 360).padStart(3, '0')}°`, x, y + r * 0.16);
}

function drawVerticalSpeed(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, 'VERT SPD');
  tickRing(ctx, x, y, r, 8, -Math.PI * 0.75, Math.PI * 1.5, 2,
    (i) => String(Math.abs(i - 4) / 2));
  ctx.fillStyle = '#9aa5b5';
  ctx.font = `${r * 0.17}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('1000 FT/MIN', x, y - r * 0.34);
  const fpm = clamp(plane.vspeed * 196.85, -2000, 2000);
  // Zero points left (9 o'clock); climb swings the needle up, descent down.
  needle(ctx, x, y, r, -Math.PI / 2 + (fpm / 2000) * Math.PI * 0.7);
}

function drawEngineGauge(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r, 'FUEL · DMG');
  // Two arcs: fuel (amber) and damage (red) sharing one dial.
  const arc = (frac, radius, colour) => {
    ctx.strokeStyle = '#333a45';
    ctx.lineWidth = r * 0.13;
    ctx.beginPath();
    ctx.arc(x, y, radius, GAUGE_START - Math.PI / 2, GAUGE_START + GAUGE_SWEEP - Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, radius, GAUGE_START - Math.PI / 2,
      GAUGE_START + clamp(frac, 0, 1) * GAUGE_SWEEP - Math.PI / 2);
    ctx.stroke();
  };
  arc(plane.fuel / 100, r * 0.78, plane.fuel < 22 ? '#ff5040' : '#ffb340');
  arc(plane.damage / 100, r * 0.56, '#e03a2e');
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `700 ${r * 0.27}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(plane.fuel)}%`, x, y + r * 0.08);
  ctx.fillStyle = '#9aa5b5';
  ctx.font = `${r * 0.18}px system-ui, sans-serif`;
  ctx.fillText(`DMG ${Math.round(plane.damage)}%`, x, y + r * 0.32);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
