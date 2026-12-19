// flight.js — the aeroplane: arcade flight model with throttle discipline,
// stall, flaps, gear drag, fuel burn, damage and touchdown judging.
// Speeds are metres/second internally; the HUD converts to knots and feet.

import { terrainHeight, onRunway, RUNWAY, SHORT_STRIP, clamp, lerp } from './world.js';

export const KNOTS = 1.94384;   // m/s -> knots
export const FEET = 3.28084;    // m -> feet

export function freshPlane(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.heading,       // radians, 0 = north (-z), clockwise
    pitch: spawn.pitch || 0,      // radians, positive = nose up
    roll: 0,                      // radians, positive = banked right
    speed: spawn.speed,           // m/s along the flight path
    throttle: spawn.throttle ?? 0.62,
    flaps: 0,                     // 0, 1 or 2 stages
    gearDown: spawn.gearDown ?? false,
    fuel: 100,                    // percent
    damage: 0,                    // percent; 100 = unflyable
    vspeed: 0,                    // m/s vertical, for the variometer
    stalled: false,
    onGround: false,
    crashed: null,                // reason string once the flight ends badly
    landed: null,                 // touchdown report once safely down
    propAngle: 0,
    shake: 0,                     // buffet / turbulence shake amount
    wind: { x: 0, z: 0 },         // current wind vector m/s
  };
}

// Stall speed drops with flap, rises in a steep bank — turn discipline pays.
export function stallSpeed(plane) {
  const base = 26 - plane.flaps * 3.2;
  const load = 1 / Math.max(0.35, Math.cos(plane.roll));
  return base * Math.sqrt(load);
}

// One physics step. `controls` carries -1..1 pitch/roll/yaw demands plus
// throttle delta and toggles already resolved by input.js.
export function stepFlight(plane, controls, dt, weather) {
  if (plane.crashed || plane.landed) return;
  const p = plane;

  // --- controls answer at every speed, but sluggishly when slow -----------
  const authority = clamp(p.speed / 46, 0.25, 1.15);
  p.roll += (controls.roll * 1.05 - p.roll) * Math.min(1, dt * 3.4 * authority);
  if (Math.abs(controls.roll) < 0.05) p.roll *= Math.max(0, 1 - dt * 1.6); // wings level themselves
  // Elevator demand sets a target attitude; the nose settles onto it at a
  // rate that fades when slow, so approach pitch can be held precisely.
  const targetPitch = controls.pitch > 0 ? controls.pitch * 0.40 : controls.pitch * 0.48;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.3 * authority);
  p.pitch = clamp(p.pitch, -0.72, 0.62);
  // Banked lift turns the nose; rudder adds a little direct yaw.
  const turnRate = Math.tan(clamp(p.roll, -1.15, 1.15)) * 9.81 / Math.max(18, p.speed);
  p.heading += (turnRate + controls.yaw * 0.22 * authority) * dt;
  p.throttle = clamp(p.throttle + controls.throttleDelta * dt, 0, 1);

  // --- energy: thrust vs drag vs gravity along the flight path ------------
  const flapDrag = p.flaps * 1.15;
  const gearDrag = p.gearDown ? 1.5 : 0;
  const induced = Math.abs(Math.sin(p.roll)) * 2.4;
  const drag = 0.0024 * p.speed * p.speed + flapDrag + gearDrag + induced;
  const thrust = p.fuel > 0 ? p.throttle * 12.5 : 0;
  const gravityAlong = -9.81 * Math.sin(p.pitch) * 0.92;
  p.speed = clamp(p.speed + (thrust - drag + gravityAlong) * dt, 0, 118);

  // Overspeed shakes the airframe and eventually hurts it.
  if (p.speed > 102) {
    p.shake = Math.max(p.shake, (p.speed - 102) / 16);
    p.damage = clamp(p.damage + dt * (p.speed - 102) * 0.22, 0, 100);
  }

  // --- stall: nose drops, controls go mushy, buffet shakes ----------------
  const wasStalled = p.stalled;
  p.stalled = p.speed < stallSpeed(p) && !p.onGround;
  if (p.stalled) {
    p.pitch = Math.max(-0.55, p.pitch - dt * 0.85);
    p.shake = Math.max(p.shake, 0.75);
    if (!wasStalled) p.justStalled = true;
  }

  // --- fuel burn: full throttle drinks, idle sips --------------------------
  p.fuel = clamp(p.fuel - dt * (0.015 + p.throttle * p.throttle * 0.14), 0, 100);

  // --- move through the air, plus wind and gusts ---------------------------
  const gust = weather.gustAt(p.x, p.z, weather.time);
  p.wind.x = weather.baseWind.x + gust.x;
  p.wind.z = weather.baseWind.z + gust.z;
  const fx = Math.sin(p.heading) * Math.cos(p.pitch);
  const fz = -Math.cos(p.heading) * Math.cos(p.pitch);
  const fy = Math.sin(p.pitch);
  const sink = p.stalled ? -7.5 : 0;
  const prevY = p.y;
  p.x += (fx * p.speed + p.wind.x) * dt;
  p.z += (fz * p.speed + p.wind.z) * dt;
  p.y += (fy * p.speed + sink) * dt;
  p.vspeed = lerp(p.vspeed, (p.y - prevY) / Math.max(dt, 0.001), 0.35);
  p.propAngle += dt * (6 + p.throttle * 46);
  p.shake = Math.max(0, p.shake - dt * 1.8);
  if (gust.strength > 0.55) p.shake = Math.max(p.shake, gust.strength * 0.4);

  // --- ground contact: touchdown, rollout, or crash ------------------------
  const ground = terrainHeight(p.x, p.z);
  const floorY = Math.max(ground, 0) + 2.2; // gear height above the surface
  if (p.y <= floorY) {
    const overRunway = onRunway(p.x, p.z, RUNWAY) || onRunway(p.x, p.z, SHORT_STRIP);
    const sinkRate = -p.vspeed;
    if (!p.gearDown && p.speed > 14) {
      p.crashed = 'Belly landing — the gear was still up.';
      p.damage = 100;
    } else if (sinkRate > 6.5) {
      p.crashed = `Hard impact at ${Math.round(sinkRate * 196.85)} ft/min sink. The airframe gave up.`;
      p.damage = 100;
    } else if (Math.abs(p.roll) > 0.62 && p.speed > 20) {
      p.crashed = 'A wingtip dug in during the flare.';
      p.damage = 100;
    } else if (!overRunway && p.speed > 34) {
      p.crashed = ground <= 0.5
        ? 'Ditched in the sea at speed.'
        : 'Touched down on rough ground too fast.';
      p.damage = 100;
    } else {
      // A survivable arrival: score it, then roll out.
      if (!p.onGround) {
        p.touchdown = judgeTouchdown(p, sinkRate, overRunway);
        if (sinkRate > 3.4) p.damage = clamp(p.damage + (sinkRate - 3.4) * 9, 0, 100);
      }
      p.onGround = true;
      p.y = floorY;
      p.pitch = lerp(p.pitch, 0, Math.min(1, dt * 4));
      p.roll = lerp(p.roll, 0, Math.min(1, dt * 4));
      const brake = controls.brake ? 7.5 : 1.6;
      p.speed = Math.max(0, p.speed - (brake + p.throttle * -6) * dt);
      if (p.speed < 2.5 && p.throttle < 0.35) {
        p.landed = p.touchdown || judgeTouchdown(p, 0, overRunway);
      }
    }
  } else if (p.y > floorY + 6) {
    p.onGround = false;
  }

  if (p.damage >= 100 && !p.crashed) {
    p.crashed = 'The airframe was too badly damaged to keep flying.';
  }
  // Flying into a hillside at speed never reaches the gentle branch above.
  if (p.y < ground + 1.2 && p.speed > 40 && !p.crashed) {
    p.crashed = 'Flew into rising terrain.';
    p.damage = 100;
  }
}

// Grade a touchdown: sink rate, centreline, speed and runway alignment.
export function judgeTouchdown(plane, sinkRate, overRunway) {
  const atShortStrip = Math.abs(plane.x - SHORT_STRIP.x) < 320
    && Math.abs(plane.z - SHORT_STRIP.z) < 320;
  const centre = atShortStrip
    ? Math.abs(plane.z - SHORT_STRIP.z)
    : Math.abs(plane.x - RUNWAY.x);
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  const align = atShortStrip
    ? Math.min(Math.abs(headingDeg - 90), Math.abs(headingDeg - 270))
    : Math.min(Math.abs(headingDeg - 360), Math.abs(headingDeg - 180), Math.abs(headingDeg));
  let score = 100;
  score -= Math.max(0, sinkRate - 1.2) * 16;
  score -= Math.max(0, centre - 6) * 1.4;
  score -= Math.max(0, plane.speed * KNOTS - 68) * 0.9;
  score -= Math.max(0, align - 4) * 1.1;
  if (!overRunway) score -= 35;
  score = Math.round(clamp(score, 0, 100));
  const word = score >= 90 ? 'Greased it on' : score >= 75 ? 'Smooth arrival'
    : score >= 55 ? 'Firm but fine' : score >= 35 ? 'Rough landing' : 'Any landing you walk away from…';
  return {
    score, word, sinkFpm: Math.round(sinkRate * 196.85),
    centrelineM: Math.round(centre), speedKt: Math.round(plane.speed * KNOTS),
    overRunway,
  };
}

// Weather: a steady breeze plus slow-moving gust cells for wind-shear feel.
export function makeWeather(baseWind = { x: 2.5, z: 1.2 }) {
  return {
    baseWind,
    time: 0,
    gustAt(x, z, t) {
      const a = Math.sin(x * 0.00045 + t * 0.11) * Math.cos(z * 0.0005 - t * 0.07);
      const b = Math.sin((x + z) * 0.0003 - t * 0.16);
      const strength = Math.max(0, a * b);
      return { x: a * 3.4, z: b * 2.6, strength };
    },
  };
}

export function headingDeg(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}
