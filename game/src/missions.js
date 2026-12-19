// missions.js — five sorties with different goals over the same archipelago:
// a ring race, a cargo drop, a low canyon run, a short-strip landing in a
// crosswind, and a sea rescue. Each briefs, tracks, scores S/A/B/C and
// remembers its best result in localStorage.

import { RUNWAY, SHORT_STRIP, clamp } from './world.js';

export const MISSIONS = [
  {
    id: 'rings', num: 1, name: 'Ring Runner', icon: '◎',
    tagline: 'Thread 8 glowing rings around the islands, against the clock.',
    brief: 'Fly through each ring in order — the next one burns gold. '
      + 'Bank hard, keep the throttle honest, and bring her home to land for the full score.',
    spawn: { x: 0, y: 330, z: 1500, heading: 0, speed: 58, throttle: 0.72 },
    par: 150,
  },
  {
    id: 'cargo', num: 2, name: 'Cargo Drop', icon: '▣',
    tagline: 'Drop supplies onto the marked beach — accuracy is everything.',
    brief: 'The crate falls with your speed and drifts with the wind. '
      + 'Line up low and slow over the target beach and press SPACE to release.',
    spawn: { x: -600, y: 380, z: 2600, heading: -0.6, speed: 52, throttle: 0.66 },
    par: 120,
  },
  {
    id: 'canyon', num: 3, name: 'Canyon Runner', icon: '≋',
    tagline: 'Stay under the gate line through the Kestrel Peak valley.',
    brief: 'Six low gates thread the valley. Cross each one below its bar — '
      + 'climb over and it does not count. Terrain is close and unforgiving.',
    spawn: { x: -1500, y: 300, z: -900, heading: -0.85, speed: 56, throttle: 0.7 },
    par: 130,
  },
  {
    id: 'landing', num: 4, name: 'Short Strip', icon: '≡',
    tagline: 'Land on Palm Cay’s 420 m strip in a gusting crosswind.',
    brief: 'Full flap, gear down, 60 knots over the fence. The wind will push '
      + 'you sideways — crab into it and straighten late. Stop before the sand runs out.',
    spawn: { x: -4400, y: 260, z: 1500, heading: Math.PI / 2, speed: 44, throttle: 0.5, gearDown: true },
    par: 90,
  },
  {
    id: 'rescue', num: 5, name: 'Sea Rescue', icon: '✚',
    tagline: 'Skim the waves and collect three life rafts, low and slow.',
    brief: 'Rafts drift south of Home Island. Pass within 60 m and below 45 m '
      + 'to pick each one up — too fast or too high and you sail past.',
    spawn: { x: 0, y: 300, z: 600, heading: Math.PI, speed: 54, throttle: 0.68 },
    par: 140,
  },
];

// Ring course: positions/heights chosen to force banks, climbs and dives.
export const RING_COURSE = [
  { x: 0, y: 300, z: -700, r: 62 },
  { x: -1150, y: 380, z: -1500, r: 58 },
  { x: -2350, y: 520, z: -2050, r: 58 },
  { x: -1200, y: 330, z: -2950, r: 56 },
  { x: 500, y: 430, z: -3300, r: 56 },
  { x: 2050, y: 380, z: -2550, r: 58 },
  { x: 2500, y: 300, z: -1100, r: 58 },
  { x: 900, y: 260, z: -250, r: 64 },
];

// Canyon gates: cross below `barY` within `halfWidth` of the gate centre.
export const CANYON_GATES = [
  { x: -2050, z: -1450, barY: 300, halfWidth: 150 },
  { x: -2450, z: -1850, barY: 330, halfWidth: 140 },
  { x: -2750, z: -2250, barY: 360, halfWidth: 140 },
  { x: -2600, z: -2700, barY: 330, halfWidth: 150 },
  { x: -2050, z: -3000, barY: 300, halfWidth: 160 },
  { x: -1400, z: -3100, barY: 280, halfWidth: 180 },
];

export const CARGO_TARGET = { x: -2900, z: 2350, r: 130 };
export const RAFTS = [
  { x: -500, z: 2300 }, { x: 650, z: 2900 }, { x: -150, z: 3500 },
];

export function gradeFor(score) {
  return score >= 90 ? 'S' : score >= 75 ? 'A' : score >= 55 ? 'B' : score >= 35 ? 'C' : 'D';
}
export function starsFor(score) {
  return score >= 85 ? 3 : score >= 60 ? 2 : score >= 35 ? 1 : 0;
}

const SAVE_KEY = 'skyward-archipelago-best-v1';
export function loadBests() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); }
  catch { return {}; }
}
export function saveBest(id, score) {
  const bests = loadBests();
  if (!bests[id] || score > bests[id].score) {
    bests[id] = { score, grade: gradeFor(score), stars: starsFor(score) };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(bests)); } catch { /* private mode */ }
  }
  return bests;
}

// Live mission state; main.js feeds it the plane each frame and reads back
// events ('ring', 'gate-miss', 'splash', …) for sound and banners.
export class MissionRun {
  constructor(def) {
    this.def = def;
    this.time = 0;
    this.index = 0;               // next ring / gate / raft
    this.events = [];
    this.crate = null;            // falling cargo {x,y,z,vx,vy,vz}
    this.dropScore = null;
    this.gatesHit = 0;
    this.raftsGot = 0;
    this.finished = false;
    this.result = null;
    this.banner = '';
    this.bannerUntil = 0;
  }

  say(text, now, seconds = 2.6) {
    this.banner = text;
    this.bannerUntil = now + seconds;
  }

  // Where the HUD arrow should point right now.
  target(plane) {
    switch (this.def.id) {
      case 'rings': {
        const r = RING_COURSE[this.index];
        return r ? { ...r, label: `RING ${this.index + 1}/${RING_COURSE.length}` }
                 : { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z, label: 'LAND AT HOME' };
      }
      case 'cargo':
        return this.dropScore === null
          ? { x: CARGO_TARGET.x, y: 10, z: CARGO_TARGET.z, label: 'DROP ZONE — SPACE' }
          : { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z, label: 'LAND AT HOME' };
      case 'canyon': {
        const g = CANYON_GATES[this.index];
        return g ? { x: g.x, y: g.barY - 40, z: g.z, label: `GATE ${this.index + 1}/${CANYON_GATES.length} — STAY LOW` }
                 : { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z, label: 'LAND AT HOME' };
      }
      case 'landing':
        return { x: SHORT_STRIP.x, y: SHORT_STRIP.elevation, z: SHORT_STRIP.z, label: 'PALM CAY STRIP' };
      case 'rescue': {
        const r = RAFTS[this.index];
        return r ? { x: r.x, y: 6, z: r.z, label: `RAFT ${this.index + 1}/${RAFTS.length} — LOW & SLOW` }
                 : { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z, label: 'LAND AT HOME' };
      }
      default: return null;
    }
  }

  update(plane, dt, now, dropPressed) {
    if (this.finished) return;
    this.time += dt;
    const id = this.def.id;

    if (id === 'rings' && this.index < RING_COURSE.length) {
      const r = RING_COURSE[this.index];
      const d = Math.hypot(plane.x - r.x, plane.y - r.y, plane.z - r.z);
      if (d < r.r) {
        this.index++;
        this.events.push('ring');
        this.say(this.index >= RING_COURSE.length
          ? 'All rings clear — bring her home and land!'
          : `Ring ${this.index} of ${RING_COURSE.length}!`, now);
      }
    }

    if (id === 'canyon' && this.index < CANYON_GATES.length) {
      const g = CANYON_GATES[this.index];
      const d = Math.hypot(plane.x - g.x, plane.z - g.z);
      if (d < g.halfWidth) {
        if (plane.y < g.barY) {
          this.index++; this.gatesHit++;
          this.events.push('ring');
          this.say(`Gate ${this.gatesHit} clean — under the bar!`, now);
        } else if (d < 60) {
          this.index++;
          this.events.push('gate-miss');
          this.say('Too high — that gate does not count.', now);
        }
      }
    }

    if (id === 'cargo') {
      if (dropPressed && !this.crate && this.dropScore === null) {
        this.crate = {
          x: plane.x, y: plane.y - 3, z: plane.z,
          vx: Math.sin(plane.heading) * plane.speed * 0.92,
          vy: plane.vspeed, vz: -Math.cos(plane.heading) * plane.speed * 0.92,
        };
        this.events.push('cargo-away');
        this.say('Cargo away!', now, 1.6);
      }
      if (this.crate) {
        const c = this.crate;
        c.vy -= 9.81 * dt * 0.55;              // parachute slows the fall
        c.vx += (plane.wind.x - c.vx) * dt * 0.35;
        c.vz += (plane.wind.z - c.vz) * dt * 0.35;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.y <= 4) {
          const miss = Math.hypot(c.x - CARGO_TARGET.x, c.z - CARGO_TARGET.z);
          this.dropScore = Math.round(clamp(100 - miss * 0.55, 0, 100));
          this.events.push('splash');
          this.say(miss < 40 ? `Bullseye — ${Math.round(miss)} m from the marker!`
            : `Crate down ${Math.round(miss)} m from the marker. Land at home to finish.`, now, 3.4);
          this.crate = { ...c, y: 4, landed: true };
        }
      }
    }

    if (id === 'rescue' && this.index < RAFTS.length) {
      const r = RAFTS[this.index];
      const d = Math.hypot(plane.x - r.x, plane.z - r.z);
      if (d < 70 && plane.y < 48 && plane.speed < 46) {
        this.index++; this.raftsGot++;
        this.events.push('ring');
        this.say(this.index >= RAFTS.length
          ? 'All rafts aboard — land at home!'
          : `Raft ${this.raftsGot} rescued!`, now);
      } else if (d < 70 && (plane.y >= 48 || plane.speed >= 46)) {
        this.say(plane.y >= 48 ? 'Too high to grab the raft!' : 'Too fast to grab the raft!', now, 1.2);
      }
    }
  }

  // Score the sortie once the plane is down (or crashed). Returns the
  // debrief lines the results screen shows.
  finish(plane) {
    this.finished = true;
    const id = this.def.id;
    const lines = [];
    let score = 0;

    const timeScore = clamp(100 - Math.max(0, this.time - this.def.par) * 0.55, 15, 100);
    if (id === 'rings') {
      const done = this.index / RING_COURSE.length;
      score = done * 62 + (done === 1 ? timeScore * 0.23 : 0);
      lines.push(['Rings threaded', `${this.index} / ${RING_COURSE.length}`]);
      lines.push(['Course time', `${formatTime(this.time)} (par ${formatTime(this.def.par)})`]);
    } else if (id === 'cargo') {
      score = (this.dropScore ?? 0) * 0.78;
      lines.push(['Drop accuracy', this.dropScore === null ? 'never dropped' : `${this.dropScore} / 100`]);
      lines.push(['Sortie time', formatTime(this.time)]);
    } else if (id === 'canyon') {
      score = (this.gatesHit / CANYON_GATES.length) * 70 + (this.gatesHit === CANYON_GATES.length ? timeScore * 0.15 : 0);
      lines.push(['Gates under the bar', `${this.gatesHit} / ${CANYON_GATES.length}`]);
      lines.push(['Run time', `${formatTime(this.time)} (par ${formatTime(this.def.par)})`]);
    } else if (id === 'landing') {
      score = 30;
      lines.push(['Strip', 'Palm Cay, 420 m, crosswind']);
    } else if (id === 'rescue') {
      score = (this.raftsGot / RAFTS.length) * 66 + (this.raftsGot === RAFTS.length ? timeScore * 0.19 : 0);
      lines.push(['Rafts rescued', `${this.raftsGot} / ${RAFTS.length}`]);
      lines.push(['Sortie time', formatTime(this.time)]);
    }

    if (plane.landed) {
      const t = plane.landed;
      score += t.score * (id === 'landing' ? 0.7 : 0.15);
      lines.push(['Touchdown', `${t.word} — ${t.score}/100`]);
      lines.push(['Sink at touchdown', `${t.sinkFpm} ft/min at ${t.speedKt} kt`]);
      lines.push(['Centreline', t.overRunway ? `${t.centrelineM} m off` : 'off the runway']);
    } else if (plane.crashed) {
      score *= 0.35;
      lines.push(['Outcome', 'Aircraft lost — score heavily reduced']);
    }
    score -= plane.damage * 0.12;
    lines.push(['Fuel remaining', `${Math.round(plane.fuel)}%`]);
    lines.push(['Airframe damage', `${Math.round(plane.damage)}%`]);

    score = Math.round(clamp(score, 0, 100));
    this.result = { score, grade: gradeFor(score), stars: starsFor(score), lines };
    return this.result;
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
