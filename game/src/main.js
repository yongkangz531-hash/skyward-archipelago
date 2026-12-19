// main.js — SKYWARD ARCHIPELAGO boot and game loop: title, briefing, flight,
// pause, debrief and crash states; chase and cockpit cameras; deterministic
// ?shot= scenes used to take the entry's screenshots from the real game.

import {
  buildTerrainGrid, buildTown, buildTrees, buildClouds, terrainHeight, RUNWAY, clamp, lerp,
} from './world.js';
import { freshPlane, stepFlight, makeWeather } from './flight.js';
import { MISSIONS, MissionRun, loadBests, saveBest } from './missions.js';
import { Renderer } from './render3d.js';
import { drawChasePlane, drawCockpit } from './aircraft.js';
import { drawHud } from './hud.js';
import {
  drawTitleScreen, drawBriefing, drawPause, drawDebrief, drawCrash, missionCardRects,
} from './screens.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const world = {
  grid: buildTerrainGrid(),
  houses: buildTown(),
  trees: buildTrees(),
  clouds: buildClouds(),
};
const renderer = new Renderer(W, H, world);
const input = new Input(canvas);
const sound = new SoundBank();

const FREE_FLIGHT = {
  id: 'free', num: 0, name: 'Free Flight', icon: '✈',
  tagline: 'No clock, no score — just the islands.',
  brief: 'Take off from wherever you spawn and explore. Land when you like.',
  spawn: { x: 0, y: 360, z: 1700, heading: 0, speed: 56, throttle: 0.7 },
  par: 999,
};

const game = {
  state: 'title',           // title | briefing | flying | paused | debrief | crash
  time: 0,
  timeOfDay: 0,             // golden hour first
  cameraMode: 'chase',      // chase | cockpit
  missionDef: null,
  mission: null,
  plane: freshPlane(FREE_FLIGHT.spawn),
  weather: makeWeather(),
  bests: loadBests(),
  hover: -1,
  camYaw: 0, camPitch: 0, camRoll: 0,
  shakeX: 0, shakeY: 0,
  warnedAt: 0,
  touchdownHeard: false,
  shot: null,
};

function startMission(def, skipBriefing = false) {
  game.missionDef = def;
  game.mission = new MissionRun(def);
  game.plane = freshPlane(def.spawn);
  if (def.id === 'landing') game.plane.flaps = 2;
  game.weather = makeWeather(def.id === 'landing' ? { x: 7.5, z: 1.5 } : { x: 2.5, z: 1.2 });
  game.camYaw = def.spawn.heading;
  game.camPitch = 0;
  game.touchdownHeard = false;
  game.state = skipBriefing ? 'flying' : 'briefing';
  game.mission.say(`${def.name} — good luck, pilot!`, game.time, 3);
}

function finishSortie() {
  const result = game.mission.finish(game.plane);
  if (game.missionDef.id !== 'free') {
    game.bests = saveBest(game.missionDef.id, result.score);
  }
  if (game.plane.crashed) {
    game.state = 'crash';
    sound.crashBoom();
  } else {
    game.state = 'debrief';
    sound.fanfare(result.grade);
  }
  sound.updateFlight(0, 0, false);
}

// Deterministic scenes for screenshots: real game state, posed mid-action.
function setupShot(name) {
  game.shot = name;
  if (name === 'missions') {
    game.state = 'title';
    game.plane = freshPlane({ x: 420, y: 330, z: 650, heading: -0.3, speed: 62, throttle: 0.78 });
    return;
  }
  if (name === 'cover') {
    startMission(MISSIONS[0], true);
    game.mission.index = 7;
    Object.assign(game.plane, {
      x: 1520, y: 305, z: 370, heading: -0.79, pitch: 0.04, roll: -0.48,
      speed: 63, throttle: 0.8, fuel: 86, vspeed: 2.4, gearDown: false, flaps: 0,
    });
    game.mission.time = 132;
    game.mission.say('Last ring — thread it, then bring her home!', 0, 9999);
    game.cameraMode = 'chase';
  } else if (name === 'cockpit') {
    startMission(MISSIONS[0], true);
    game.mission.index = 8;
    Object.assign(game.plane, {
      x: 16, y: 98, z: 1280, heading: 0.015, pitch: -0.045, roll: 0.03,
      speed: 33, throttle: 0.34, fuel: 64, vspeed: -2.6, gearDown: true, flaps: 2,
    });
    game.mission.time = 168;
    game.mission.say('Final approach — PAPI two white, two red', 0, 9999);
    game.cameraMode = 'cockpit';
  } else if (name === 'landing') {
    startMission(MISSIONS[0], true);
    game.mission.index = 8;
    Object.assign(game.plane, {
      x: 7, y: 44, z: 735, heading: 0.01, pitch: -0.018, roll: 0.07,
      speed: 31.5, throttle: 0.3, fuel: 58, vspeed: -2.2, gearDown: true, flaps: 2,
    });
    game.mission.time = 181;
    game.mission.say('Short final — 61 kt, gear down, full flap', 0, 9999);
    game.cameraMode = 'chase';
  }
  game.camYaw = game.plane.heading;
  game.camPitch = game.plane.pitch;
  game.camRoll = game.plane.roll;
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) setupShot(shotParam);

function handleToggles() {
  for (const key of input.takeToggles()) {
    sound.unlock();
    if (key === 'm') { sound.setMuted(!sound.muted); continue; }
    if (key === 't') { game.timeOfDay = (game.timeOfDay + 1) % 3; continue; }

    if (game.state === 'title') {
      const idx = ['1', '2', '3', '4', '5'].indexOf(key);
      if (idx >= 0) { sound.click(); startMission(MISSIONS[idx]); }
      if (key === '0') { sound.click(); startMission(FREE_FLIGHT, true); }
    } else if (game.state === 'briefing') {
      if (key === 'enter' || key === ' ') { game.state = 'flying'; sound.click(); }
      if (key === 'escape') game.state = 'title';
    } else if (game.state === 'flying') {
      if (key === 'c') game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
      if (key === 'f') {
        game.plane.flaps = (game.plane.flaps + 1) % 3;
        sound.gearClunk();
        game.mission.say(`Flaps ${game.plane.flaps === 0 ? 'up' : `stage ${game.plane.flaps}`}`,
          game.time, 1.4);
      }
      if (key === 'g') {
        game.plane.gearDown = !game.plane.gearDown;
        sound.gearClunk();
        game.mission.say(game.plane.gearDown ? 'Gear down — three greens' : 'Gear up',
          game.time, 1.4);
      }
      if (key === 'n') {
        input.mouse.steer = !input.mouse.steer;
        game.mission.say(input.mouse.steer ? 'Mouse steering on' : 'Mouse steering off',
          game.time, 1.4);
      }
      if (key === 'p' || key === 'escape') game.state = 'paused';
      if (key === 'r') startMission(game.missionDef, true);
    } else if (game.state === 'paused') {
      if (key === 'p' || key === 'escape') game.state = 'flying';
      if (key === 'r') startMission(game.missionDef, true);
      if (key === '0') game.state = 'title';
    } else if (game.state === 'debrief' || game.state === 'crash') {
      if (key === 'enter' || key === 'escape') game.state = 'title';
      if (key === 'r') startMission(game.missionDef, true);
    }
  }

  const click = input.takeClick();
  if (click) {
    sound.unlock();
    if (game.state === 'title') {
      const rects = missionCardRects(W, H);
      const idx = rects.findIndex((r) =>
        click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h);
      if (idx >= 0) { sound.click(); startMission(MISSIONS[idx]); }
    } else if (game.state === 'briefing') {
      game.state = 'flying';
    } else if (game.state === 'debrief' || game.state === 'crash') {
      game.state = 'title';
    }
  }
  // Hover highlight on the title cards.
  if (game.state === 'title') {
    const mx = input.mouse.x * W, my = input.mouse.y * H;
    const rects = missionCardRects(W, H);
    game.hover = rects.findIndex((r) =>
      mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
  }
}

function currentTarget() {
  if (!game.mission) return null;
  if (game.missionDef.id === 'free') {
    return { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z, label: 'HOME RUNWAY' };
  }
  return game.mission.target(game.plane);
}

function cameraFor(dt) {
  const plane = game.plane;
  if (game.state === 'title') {
    // Slow orbit over the home island behind the mission cards.
    const a = game.shot ? -0.62 : game.time * 0.021;
    const radius = 2650;
    return {
      x: Math.sin(a) * radius, y: 560, z: Math.cos(a) * radius,
      yaw: -a, pitch: -0.17, roll: 0,
    };
  }
  // Smooth chase: yaw/pitch/roll chase the aircraft so the camera never fights.
  const k = game.shot ? 1 : Math.min(1, dt * 4.2);
  let yawDelta = plane.heading - game.camYaw;
  while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  game.camYaw += yawDelta * k;
  game.camPitch = lerp(game.camPitch, plane.pitch, k);
  game.camRoll = lerp(game.camRoll, plane.roll, Math.min(1, dt * 5));

  const shake = plane.shake * 0.012;
  game.shakeX = (Math.random() - 0.5) * shake;
  game.shakeY = (Math.random() - 0.5) * shake;

  if (game.cameraMode === 'cockpit') {
    return {
      x: plane.x, y: plane.y + 2.4, z: plane.z,
      yaw: plane.heading + game.shakeX,
      pitch: plane.pitch * 0.92 - 0.015 + game.shakeY,
      roll: -plane.roll * 0.94,
    };
  }
  const back = 40, up = 12.5;
  const fx = Math.sin(game.camYaw), fz = -Math.cos(game.camYaw);
  return {
    x: plane.x - fx * back,
    y: plane.y + up - Math.sin(game.camPitch) * back * 0.55,
    z: plane.z - fz * back,
    yaw: game.camYaw + game.shakeX,
    pitch: game.camPitch * 0.62 - 0.055 + game.shakeY,
    roll: -game.camRoll * 0.46,
  };
}

function drawGroundShadow(camera) {
  const plane = game.plane;
  const groundY = Math.max(terrainHeight(plane.x, plane.z), 0);
  const heightAbove = plane.y - groundY;
  if (heightAbove > 420 || game.cameraMode === 'cockpit') return;
  renderer.setCamera(camera);
  const p = renderer.project(plane.x, groundY + 0.8, plane.z);
  if (!p) return;
  const size = clamp(30 * p.scale, 4, 130);
  ctx.fillStyle = `rgba(10,20,16,${clamp(0.42 - heightAbove / 1100, 0.05, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, size, size * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  game.time += dt;
  game.weather.time = game.time;
  handleToggles();

  const plane = game.plane;
  if (game.state === 'flying' && !game.shot) {
    const controls = input.flightControls();
    stepFlight(plane, controls, dt, game.weather);
    const dropPressed = input.keys.has(' ');
    game.mission.update(plane, dt, game.time, dropPressed);
    for (const event of game.mission.events.splice(0)) {
      if (event === 'ring') sound.ringChime();
      else if (event === 'gate-miss') sound.gateBuzz();
      else if (event === 'cargo-away') sound.cargoAway();
      else if (event === 'splash') sound.splash();
    }
    if (plane.justStalled) { sound.warningBeep(); plane.justStalled = false; }
    if (plane.stalled && game.time - game.warnedAt > 0.85) {
      sound.warningBeep();
      game.warnedAt = game.time;
    }
    if (plane.touchdown && !game.touchdownHeard) {
      game.touchdownHeard = true;
      sound.touchdownThump(plane.touchdown.sinkFpm > 450);
      game.mission.say(`${plane.touchdown.word} — touchdown ${plane.touchdown.score}/100`,
        game.time, 3.2);
    }
    sound.updateFlight(plane.throttle, plane.speed, true);
    if (plane.crashed || plane.landed) finishSortie();
  } else if (game.shot && game.state === 'flying') {
    plane.propAngle += dt * 30; // prop blur stays alive in posed scenes
  }

  const camera = cameraFor(dt);
  const target = game.state === 'title' ? null : currentTarget();
  renderer.draw(ctx, {
    camera,
    plane,
    missionId: game.missionDef ? game.missionDef.id : null,
    objectiveIndex: game.mission ? game.mission.index : 0,
    target: game.state === 'flying' || game.state === 'briefing' ? target : null,
    crate: game.mission ? game.mission.crate : null,
    timeOfDay: game.timeOfDay,
    time: game.time,
    wind: plane.wind,
    showRings: game.state === 'title',
  });
  drawGroundShadow(camera);

  if (game.state === 'title') {
    drawTitleScreen(ctx, W, H, game.bests, game.hover, game.time);
    return;
  }
  if (game.cameraMode === 'cockpit') drawCockpit(ctx, W, H, plane, game.time);
  else drawChasePlane(ctx, W, H, plane, game.time);
  drawHud(ctx, W, H, {
    plane, mission: game.mission, target, time: game.time,
    cockpit: game.cameraMode === 'cockpit',
  });

  if (game.state === 'briefing') drawBriefing(ctx, W, H, game.missionDef);
  else if (game.state === 'paused') drawPause(ctx, W, H);
  else if (game.state === 'debrief') drawDebrief(ctx, W, H, game.missionDef, game.mission.result, plane);
  else if (game.state === 'crash') {
    drawCrash(ctx, W, H, game.missionDef, plane.crashed, game.mission.result);
  }
}
requestAnimationFrame(frame);
