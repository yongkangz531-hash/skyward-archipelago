[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/yongkangz531-hash/skyward-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/yongkangz531-hash/skyward-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

# SKYWARD ARCHIPELAGO — five sorties over one island chain

A complete flight game in the browser: **5 missions** with different goals,
**2 cameras** (chase and a lit cockpit with working steam gauges), a flight
model with **stall, flaps, gear drag, fuel burn, damage, wind and gusts**,
and a graded touchdown at the end of every sortie. Everything — islands,
town, lighthouse, aircraft, instruments and sound — is generated in code on
Canvas 2D and WebAudio. No libraries, no assets, no network: open
`game/index.html` from any static server and fly.

## What's inside

- **An archipelago, not a backdrop** — nine islands with sand, meadow,
  forest, rock and snow caps, a harbour town with lit windows, a striped
  lighthouse with a rotating beam, pine forests, drifting cumulus and sun
  glints on the sea. Golden hour by default; press **T** for midday and dusk.
- **A real home airfield** — runway 36 with threshold markings, centreline,
  edge and approach lights, PAPI glidepath lights that answer your approach
  angle, and a windsock streaming with the breeze.
- **Flying that rewards discipline** — banked turns bleed speed and raise
  the stall speed, flaps lower it but add drag, the gear costs speed, full
  throttle drinks fuel, overspeed shakes and damages the airframe, and a
  steep bank at low speed will stall and drop the nose.
- **Decisions, not just steering** — fuel and damage follow you through
  every sortie and count in the debrief; a crash keeps only partial credit.
- **Instruments that look flown** — attitude ball, airspeed with colour
  arcs and a stall bug, two-needle altimeter, rotating compass card,
  variometer, fuel/damage dial, warning lamps, throttle quadrant and a yoke
  that turns with your roll. The HUD adds altitude/speed/heading readouts,
  tapes, a compass strip with an objective bug, and a minimap.
- **Synthesised sound** — engine note follows throttle, wind follows
  airspeed, plus ring chimes, stall warnings, cargo, touchdown thumps and
  a debrief fanfare. **M** mutes.

## The five sorties

1. **Ring Runner** — thread 8 glowing rings around the islands against the
   clock, then land at home.
2. **Cargo Drop** — drop a parachute crate onto a marked beach; it keeps
   your speed and drifts with the wind, so the release point is the skill.
3. **Canyon Runner** — six low gates through the Kestrel Peak valley; cross
   under each bar or it doesn't count.
4. **Short Strip** — land on Palm Cay's 420 m strip in a gusting crosswind:
   full flap, gear down, crab into the wind, stop before the sand ends.
5. **Sea Rescue** — skim the waves and collect three life rafts, low
   (below 45 m) and slow, then bring them home.

Each sortie briefs before takeoff and debriefs after landing with an
S/A/B/C grade, stars, and a line-by-line breakdown (objective, time,
touchdown sink rate and centreline, fuel left, damage taken). Best results
are remembered per mission. Press **0** for free flight.

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Pitch (pull / push) |
| ← → or A / D | Bank and turn |
| Q / E | Rudder |
| Shift / Ctrl or W / S | Throttle up / down |
| F | Flaps (3 stages) |
| G | Landing gear |
| B | Wheel brakes |
| Space | Drop cargo (mission 2) |
| C | Chase / cockpit camera |
| T | Time of day |
| N | Mouse steering on/off |
| M | Mute |
| P or Esc | Pause |
| R | Restart mission |

## How it's built

Plain ES modules under `game/src/`, one job each: `world.js` (island
heightfield, runway, town, trees, clouds), `flight.js` (flight model and
touchdown judging), `missions.js` (five sorties, scoring, saved bests),
`render3d.js` (hand-written projection, terrain facets, fog, runway and
objects), `aircraft.js` (chase-view aeroplane and cockpit gauges),
`hud.js`, `screens.js`, `input.js`, `audio.js`, and `main.js` (game loop
and cameras). `main.ts` at the root hands the game in: it copies `game/`
and `screenshots/` to the output directory and writes `dossier.json` with
the vendored make.fun library.

Run it locally with any static server, e.g. `python3 -m http.server` inside
`game/`, then open the page. Verify the hand-in with
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
