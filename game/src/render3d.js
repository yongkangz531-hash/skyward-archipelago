// render3d.js — hand-written pseudo-3D projection on Canvas 2D. The
// archipelago is a heightfield of shaded facets with fog; runway, town,
// lighthouse, trees, clouds, rings and gates are projected polygons sorted
// far-to-near. No library, no textures, no network — just geometry and light.

import {
  GRID, RUNWAY, SHORT_STRIP, LIGHTHOUSE, terrainColour, terrainHeight, clamp, lerp,
} from './world.js';
import { RING_COURSE, CANYON_GATES, CARGO_TARGET, RAFTS } from './missions.js';

// Three times of day, one palette each; golden hour is the house look.
export const TIMES_OF_DAY = [
  {
    name: 'Golden hour',
    skyTop: '#2e4a7a', skyMid: '#7d9cc4', horizon: '#f6c177', fog: [224, 196, 172],
    sun: '#ffd9a0', sunGlow: 'rgba(255,180,90,0.55)', sunAzimuth: -2.25, sunElevation: 0.16,
    light: 1.0, warm: [1.06, 0.94, 0.82], seaGlint: 'rgba(255,205,140,',
  },
  {
    name: 'Midday',
    skyTop: '#2f6fb4', skyMid: '#79b4dd', horizon: '#cfe8f2', fog: [199, 226, 238],
    sun: '#fff6da', sunGlow: 'rgba(255,246,200,0.5)', sunAzimuth: -0.7, sunElevation: 0.85,
    light: 1.08, warm: [1.0, 1.0, 1.0], seaGlint: 'rgba(255,255,240,',
  },
  {
    name: 'Dusk',
    skyTop: '#1c2447', skyMid: '#4a4470', horizon: '#e8876b', fog: [196, 128, 116],
    sun: '#ffb37a', sunGlow: 'rgba(255,140,80,0.5)', sunAzimuth: -2.5, sunElevation: 0.045,
    light: 0.72, warm: [1.05, 0.82, 0.78], seaGlint: 'rgba(255,170,110,',
  },
];

export class Renderer {
  constructor(width, height, world) {
    this.w = width; this.h = height;
    this.world = world; // { grid, houses, trees, clouds }
    this.focal = height * 0.98;
  }

  // Build camera basis vectors from yaw/pitch/roll.
  setCamera(cam) {
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    this.cam = cam;
    this.fwd = [sy * cp, sp, -cy * cp];
    const right0 = [cy, 0, sy];
    const up0 = cross(right0, this.fwd);
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    this.right = [
      right0[0] * cr - up0[0] * sr,
      right0[1] * cr - up0[1] * sr,
      right0[2] * cr - up0[2] * sr,
    ];
    this.up = [
      right0[0] * sr + up0[0] * cr,
      right0[1] * sr + up0[1] * cr,
      right0[2] * sr + up0[2] * cr,
    ];
  }

  // World point -> screen point, or null when behind the camera.
  project(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const cz = dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2];
    if (cz < 4) return null;
    const cx = dx * this.right[0] + dy * this.right[1] + dz * this.right[2];
    const cyv = dx * this.up[0] + dy * this.up[1] + dz * this.up[2];
    return {
      x: this.w / 2 + (cx * this.focal) / cz,
      y: this.h / 2 - (cyv * this.focal) / cz,
      depth: cz,
      scale: this.focal / cz,
    };
  }

  fogMix(colour, depth, palette) {
    const t = clamp((depth - 1300) / 5000, 0, 0.78);
    const r = Math.round(lerp(colour[0], palette.fog[0], t));
    const g = Math.round(lerp(colour[1], palette.fog[1], t));
    const b = Math.round(lerp(colour[2], palette.fog[2], t));
    return `rgb(${r},${g},${b})`;
  }

  draw(ctx, scene) {
    const palette = TIMES_OF_DAY[scene.timeOfDay];
    this.setCamera(scene.camera);
    this.drawSky(ctx, palette, scene);
    this.drawTerrain(ctx, palette, scene);
    this.drawObjects(ctx, palette, scene);
  }

  drawSky(ctx, palette, scene) {
    const grad = ctx.createLinearGradient(0, 0, 0, this.h * 0.72);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(0.55, palette.skyMid);
    grad.addColorStop(1, palette.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);
    // Distant sea below the horizon line, so the world never ends in sky.
    const horizonY = this.h / 2 + Math.tan(scene.camera.pitch) * this.focal
      - (scene.camera.y / 9000) * this.focal;
    ctx.fillStyle = `rgb(${Math.round(lerp(30, palette.fog[0], 0.52))},${Math.round(lerp(92, palette.fog[1], 0.52))},${Math.round(lerp(128, palette.fog[2], 0.52))})`;
    ctx.fillRect(0, Math.max(0, horizonY), this.w, this.h);

    // Sun disc + glow in its azimuth/elevation direction.
    const sunDir = [
      Math.sin(palette.sunAzimuth) * Math.cos(palette.sunElevation),
      Math.sin(palette.sunElevation),
      -Math.cos(palette.sunAzimuth) * Math.cos(palette.sunElevation),
    ];
    const sp = this.project(
      this.cam.x + sunDir[0] * 8000,
      this.cam.y + sunDir[1] * 8000,
      this.cam.z + sunDir[2] * 8000,
    );
    if (sp) {
      const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 340);
      glow.addColorStop(0, palette.sunGlow);
      glow.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sp.x - 340, sp.y - 340, 680, 680);
      ctx.fillStyle = palette.sun;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 30, 0, Math.PI * 2); ctx.fill();
    }
    this.sunDir = sunDir;
  }

  drawTerrain(ctx, palette, scene) {
    const { grid } = this.world;
    const n = grid.n, step = GRID.step;
    const camI = Math.round((this.cam.x - GRID.min) / step);
    const camJ = Math.round((this.cam.z - GRID.min) / step);
    const R = 36; // cells each way ≈ 5.4 km view radius
    const facets = [];
    for (let j = Math.max(0, camJ - R); j < Math.min(n - 1, camJ + R); j++) {
      for (let i = Math.max(0, camI - R); i < Math.min(n - 1, camI + R); i++) {
        const x0 = GRID.min + i * step, z0 = GRID.min + j * step;
        const h00 = grid.heights[j * n + i], h10 = grid.heights[j * n + i + 1];
        const h01 = grid.heights[(j + 1) * n + i], h11 = grid.heights[(j + 1) * n + i + 1];
        const cx = x0 + step / 2, cz = z0 + step / 2;
        const dx = cx - this.cam.x, dz = cz - this.cam.z;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > 5400 * 5400) continue;
        const depth = dx * this.fwd[0] + dz * this.fwd[2];
        if (depth < -step) continue;
        facets.push({ i, j, x0, z0, h00, h10, h01, h11, depth, dist: Math.sqrt(dist2) });
      }
    }
    facets.sort((a, b) => b.depth - a.depth);

    for (const f of facets) {
      const sea = f.h00 <= 0.5 && f.h10 <= 0.5 && f.h01 <= 0.5 && f.h11 <= 0.5;
      const y00 = Math.max(f.h00, 0), y10 = Math.max(f.h10, 0);
      const y01 = Math.max(f.h01, 0), y11 = Math.max(f.h11, 0);
      const p00 = this.project(f.x0, y00, f.z0);
      const p10 = this.project(f.x0 + step, y10, f.z0);
      const p11 = this.project(f.x0 + step, y11, f.z0 + step);
      const p01 = this.project(f.x0, y01, f.z0 + step);
      if (!p00 || !p10 || !p11 || !p01) continue;
      if (Math.max(p00.x, p10.x, p11.x, p01.x) < -80 || Math.min(p00.x, p10.x, p11.x, p01.x) > this.w + 80) continue;
      if (Math.max(p00.y, p10.y, p11.y, p01.y) < -80 || Math.min(p00.y, p10.y, p11.y, p01.y) > this.h + 80) continue;

      const hAvg = (f.h00 + f.h10 + f.h01 + f.h11) / 4;
      const slope = Math.max(Math.abs(f.h10 - f.h00), Math.abs(f.h01 - f.h00)) / step;
      let colour = terrainColour(hAvg, slope);
      // Facet shading: faces turned toward the sun catch the light.
      const nx = (f.h00 - f.h10) / step, nz = (f.h00 - f.h01) / step;
      const nl = Math.hypot(nx, 1, nz);
      const lit = clamp(0.62 + ((nx / nl) * this.sunDir[0] + (1 / nl) * Math.max(0.25, this.sunDir[1] * 2.2)
        + (nz / nl) * this.sunDir[2]) * 0.55, 0.45, 1.22) * palette.light;
      // Gentle checker variation so flat meadows and sea read as surfaces.
      const hash = Math.sin(f.i * 127.1 + f.j * 311.7) * 43758.5453;
      const vary = sea
        ? 1 + Math.sin(f.i * 12.9898 + f.j * 78.233 + scene.time * 0.7) * 0.05
        : 1 + ((hash - Math.floor(hash)) - 0.5) * 0.09;
      colour = [
        clamp(colour[0] * lit * vary * palette.warm[0], 0, 255),
        clamp(colour[1] * lit * vary * palette.warm[1], 0, 255),
        clamp(colour[2] * lit * vary * palette.warm[2], 0, 255),
      ];
      ctx.fillStyle = this.fogMix(colour, f.dist, palette);
      ctx.beginPath();
      ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y);
      ctx.lineTo(p11.x, p11.y); ctx.lineTo(p01.x, p01.y);
      ctx.closePath(); ctx.fill();
      // Sun glints dancing on the water.
      if (sea && f.dist < 3200) {
        const glint = Math.sin(f.i * 39.7 + f.j * 17.3 + scene.time * 2.4);
        if (glint > 0.93) {
          ctx.fillStyle = `${palette.seaGlint}${(glint - 0.93) * 7})`;
          const gx = (p00.x + p11.x) / 2, gy = (p00.y + p11.y) / 2;
          ctx.fillRect(gx - 7, gy - 1.5, 14, 3);
        }
      }
    }
  }

  // Everything standing on the terrain, depth-sorted as one list.
  drawObjects(ctx, palette, scene) {
    const items = [];
    const push = (x, y, z, draw) => {
      const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
      const depth = dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2];
      if (depth > 6 && depth < 6500) items.push({ depth, draw });
    };

    push(RUNWAY.x, RUNWAY.elevation, RUNWAY.z, () => this.drawRunway(ctx, palette, scene, RUNWAY, true));
    push(SHORT_STRIP.x, SHORT_STRIP.elevation, SHORT_STRIP.z,
      () => this.drawRunway(ctx, palette, scene, SHORT_STRIP, false));
    push(LIGHTHOUSE.x, 40, LIGHTHOUSE.z, () => this.drawLighthouse(ctx, palette, scene));

    for (const house of this.world.houses) {
      if (Math.hypot(house.x - this.cam.x, house.z - this.cam.z) > 3400) continue;
      push(house.x, RUNWAY.elevation + house.h / 2, house.z,
        () => this.drawHouse(ctx, palette, house));
    }
    for (const tree of this.world.trees) {
      if (Math.hypot(tree.x - this.cam.x, tree.z - this.cam.z) > 2700) continue;
      push(tree.x, tree.y + tree.s, tree.z, () => this.drawTree(ctx, palette, tree));
    }
    for (const cloud of this.world.clouds) {
      const drift = (scene.time * 6) % 12000;
      const cx = cloud.x + drift > 6000 ? cloud.x + drift - 12000 : cloud.x + drift;
      push(cx, cloud.y, cloud.z, () => this.drawCloud(ctx, palette, cloud, cx));
    }

    if (scene.missionId === 'rings' || scene.showRings) {
      RING_COURSE.forEach((ring, idx) => {
        push(ring.x, ring.y, ring.z, () => this.drawRing(ctx, ring, idx, scene));
      });
    }
    if (scene.missionId === 'canyon') {
      CANYON_GATES.forEach((gate, idx) => {
        push(gate.x, gate.barY, gate.z, () => this.drawGate(ctx, gate, idx, scene));
      });
    }
    if (scene.missionId === 'cargo') {
      push(CARGO_TARGET.x, 8, CARGO_TARGET.z, () => this.drawCargoTarget(ctx, scene));
      if (scene.crate) {
        const c = scene.crate;
        push(c.x, c.y, c.z, () => this.drawCrate(ctx, c));
      }
    }
    if (scene.missionId === 'rescue') {
      RAFTS.forEach((raft, idx) => {
        if (idx < scene.objectiveIndex) return;
        push(raft.x, 6, raft.z, () => this.drawRaft(ctx, raft, scene));
      });
    }
    if (scene.target) {
      const t = scene.target;
      push(t.x, t.y + 30, t.z, () => this.drawTargetBeacon(ctx, t, scene));
    }

    items.sort((a, b) => b.depth - a.depth);
    for (const item of items) item.draw();
  }

  // A flat quad on the ground from four world corners.
  groundQuad(ctx, corners, fill) {
    const pts = corners.map(([x, y, z]) => this.project(x, y, z));
    if (pts.some((p) => !p)) return null;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fill();
    return pts;
  }

  drawRunway(ctx, palette, scene, strip, isHome) {
    const horiz = strip.headingDeg === 90;
    const halfL = strip.length / 2, halfW = strip.width / 2;
    const y = strip.elevation + 0.6;
    const corner = (along, across) => horiz
      ? [strip.x + along, y, strip.z + across]
      : [strip.x + across, y, strip.z + along];
    // Asphalt with a lighter apron shoulder.
    this.groundQuad(ctx, [corner(-halfL - 26, -halfW - 16), corner(halfL + 26, -halfW - 16),
      corner(halfL + 26, halfW + 16), corner(-halfL - 26, halfW + 16)], '#5b6066');
    this.groundQuad(ctx, [corner(-halfL, -halfW), corner(halfL, -halfW),
      corner(halfL, halfW), corner(-halfL, halfW)], '#3c4046');
    // Threshold piano keys at both ends.
    for (const endSign of [-1, 1]) {
      for (let k = -2; k <= 2; k++) {
        const a0 = endSign * (halfL - 4), a1 = endSign * (halfL - 46);
        this.groundQuad(ctx, [
          corner(a0, k * halfW * 0.36 - 2.4), corner(a0, k * halfW * 0.36 + 2.4),
          corner(a1, k * halfW * 0.36 + 2.4), corner(a1, k * halfW * 0.36 - 2.4),
        ], 'rgba(245,245,240,0.92)');
      }
    }
    // Centreline dashes and edge lines.
    for (let a = -halfL + 70; a < halfL - 60; a += 64) {
      this.groundQuad(ctx, [corner(a, -1.1), corner(a, 1.1), corner(a + 34, 1.1), corner(a + 34, -1.1)],
        'rgba(245,245,240,0.9)');
    }
    for (const side of [-1, 1]) {
      this.groundQuad(ctx, [corner(-halfL, side * (halfW - 1.6)), corner(halfL, side * (halfW - 1.6)),
        corner(halfL, side * halfW), corner(-halfL, side * halfW)], 'rgba(240,240,235,0.85)');
    }
    // Runway designator painted near the near threshold.
    const numAt = isHome ? corner(halfL - 96, 0) : corner(-halfL + 80, 0);
    const np = this.project(numAt[0], numAt[1], numAt[2]);
    if (np && np.depth < 2600) {
      ctx.save();
      ctx.translate(np.x, np.y);
      ctx.scale(1, 0.42);
      ctx.fillStyle = 'rgba(250,250,246,0.95)';
      ctx.font = `700 ${Math.max(9, 30 * np.scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(isHome ? '36' : '09', 0, 0);
      ctx.restore();
    }
    // Edge lights glowing in the evening, approach lights on the home strip.
    const lightStep = 90;
    for (let a = -halfL; a <= halfL; a += lightStep) {
      for (const side of [-1, 1]) {
        const [lx, , lz] = corner(a, side * (halfW + 5));
        const p = this.project(lx, y + 1.6, lz);
        if (!p) continue;
        const r = clamp(2.6 * p.scale, 1.2, 5);
        ctx.fillStyle = 'rgba(255,214,130,0.35)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe2a0';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (isHome) {
      // Approach light bar leading to the 36 threshold + PAPI glidepath lights.
      for (let i = 1; i <= 5; i++) {
        const p = this.project(RUNWAY.x, y + 1.4, RUNWAY.thresholdZ + i * 62);
        if (!p) continue;
        const r = clamp(3 * p.scale, 1.4, 6);
        ctx.fillStyle = 'rgba(255,240,200,0.4)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3cf';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
      const plane = scene.plane;
      const distToThreshold = Math.max(60, plane.z - RUNWAY.thresholdZ);
      const glide = Math.atan2(plane.y - RUNWAY.elevation, distToThreshold) * 180 / Math.PI;
      const whites = glide > 3.6 ? 4 : glide > 3.1 ? 3 : glide > 2.6 ? 2 : glide > 2.1 ? 1 : 0;
      for (let i = 0; i < 4; i++) {
        const p = this.project(RUNWAY.x - halfW - 22 - i * 11, y + 2, RUNWAY.thresholdZ - 130);
        if (!p) continue;
        const r = clamp(3.4 * p.scale, 1.6, 7);
        ctx.fillStyle = i < whites ? '#ffffff' : '#ff3b30';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
      // Windsock beside the apron, streaming with the breeze.
      const base = this.project(RUNWAY.x + 120, y, RUNWAY.z + 180);
      const top = this.project(RUNWAY.x + 120, y + 17, RUNWAY.z + 180);
      if (base && top) {
        ctx.strokeStyle = '#d8dde2'; ctx.lineWidth = Math.max(1, 1.6 * base.scale);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        const sockEnd = this.project(
          RUNWAY.x + 120 + scene.wind.x * 3.4, y + 15.4, RUNWAY.z + 180 + scene.wind.z * 3.4);
        if (sockEnd) {
          ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = Math.max(2, 4.4 * base.scale);
          ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(sockEnd.x, sockEnd.y); ctx.stroke();
        }
      }
    }
  }

  drawHouse(ctx, palette, house) {
    const baseY = RUNWAY.elevation;
    const hw = house.w / 2, hd = house.d / 2;
    const c = [
      [house.x - hw, baseY, house.z - hd], [house.x + hw, baseY, house.z - hd],
      [house.x + hw, baseY, house.z + hd], [house.x - hw, baseY, house.z + hd],
    ];
    const top = c.map(([x, , z]) => [x, baseY + house.h, z]);
    const faces = [
      { pts: [c[3], c[2], top[2], top[3]], shade: 0.92 },  // south
      { pts: [c[1], c[2], top[2], top[1]], shade: 0.74 },  // east
      { pts: [c[0], c[1], top[1], top[0]], shade: 0.62 },  // north
      { pts: [c[0], c[3], top[3], top[0]], shade: 0.8 },   // west
    ];
    const wall = hexToRgb(house.wall);
    for (const face of faces) {
      const pts = face.pts.map(([x, y, z]) => this.project(x, y, z));
      if (pts.some((p) => !p)) continue;
      const depth = pts[0].depth;
      ctx.fillStyle = this.fogMix(
        [wall[0] * face.shade, wall[1] * face.shade, wall[2] * face.shade], depth, palette);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fill();
    }
    // Pitched roof: two slabs meeting at a ridge along z.
    const ridgeY = baseY + house.h + house.w * 0.34;
    const roof = hexToRgb(house.roof);
    const slabs = [
      [[house.x - hw - 2, baseY + house.h, house.z - hd - 2],
       [house.x, ridgeY, house.z - hd - 2],
       [house.x, ridgeY, house.z + hd + 2],
       [house.x - hw - 2, baseY + house.h, house.z + hd + 2]],
      [[house.x + hw + 2, baseY + house.h, house.z - hd - 2],
       [house.x + hw + 2, baseY + house.h, house.z + hd + 2],
       [house.x, ridgeY, house.z + hd + 2],
       [house.x, ridgeY, house.z - hd - 2]],
    ];
    slabs.forEach((slab, si) => {
      const pts = slab.map(([x, y, z]) => this.project(x, y, z));
      if (pts.some((p) => !p)) return;
      const shade = si === 0 ? 1.05 : 0.78;
      ctx.fillStyle = this.fogMix(
        [roof[0] * shade, roof[1] * shade, roof[2] * shade], pts[0].depth, palette);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fill();
    });
    // Lit windows on the south face when close enough to read them.
    const centre = this.project(house.x, baseY + house.h * 0.55, house.z + hd);
    if (centre && centre.depth < 1500) {
      ctx.fillStyle = 'rgba(255,205,120,0.9)';
      const s = Math.max(1.4, 2.6 * centre.scale);
      for (let wy = 0; wy < Math.floor(house.h / 13); wy++) {
        for (let wx = -1; wx <= 1; wx++) {
          if ((wx * 7 + wy * 3 + Math.floor(house.x)) % 3 === 0) continue;
          const p = this.project(
            house.x + wx * house.w * 0.28, baseY + 8 + wy * 13, house.z + hd + 0.4);
          if (p) ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 1.25);
        }
      }
    }
  }

  drawTree(ctx, palette, tree) {
    const base = this.project(tree.x, tree.y, tree.z);
    const tip = this.project(tree.x, tree.y + tree.s * 2.1, tree.z);
    if (!base || !tip) return;
    const wHalf = tree.s * 0.52 * base.scale;
    if (wHalf < 0.7) return;
    const green = [38 + tree.tone * 26, 96 + tree.tone * 34, 52 + tree.tone * 18];
    ctx.fillStyle = this.fogMix(green, base.depth, palette);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(base.x - wHalf, base.y);
    ctx.lineTo(base.x + wHalf, base.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = this.fogMix([green[0] * 0.72, green[1] * 0.72, green[2] * 0.72], base.depth, palette);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(base.x, base.y);
    ctx.lineTo(base.x + wHalf, base.y);
    ctx.closePath(); ctx.fill();
  }

  drawCloud(ctx, palette, cloud, cx) {
    const p = this.project(cx, cloud.y, cloud.z);
    if (!p) return;
    const r = cloud.r * p.scale;
    if (r < 6) return;
    const warm = palette.name === 'Midday' ? '255,255,255' : '255,226,205';
    for (let i = 0; i < cloud.puffs; i++) {
      const a = cloud.seed + i * 2.39;
      const ox = Math.cos(a) * r * 0.52, oy = Math.sin(a * 1.7) * r * 0.13;
      const pr = r * (0.34 + 0.1 * Math.sin(a * 3.1));
      const grad = ctx.createRadialGradient(p.x + ox, p.y + oy, 1, p.x + ox, p.y + oy, pr);
      grad.addColorStop(0, `rgba(${warm},0.82)`);
      grad.addColorStop(0.7, `rgba(${warm},0.42)`);
      grad.addColorStop(1, `rgba(${warm},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, pr, 0, Math.PI * 2); ctx.fill();
    }
    // Flat shaded belly so clouds sit in the sky, not on it.
    ctx.fillStyle = 'rgba(120,130,160,0.10)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.16, r * 0.78, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawLighthouse(ctx, palette, scene) {
    const groundY = Math.max(terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z), 2);
    const bands = 6;
    for (let i = 0; i < bands; i++) {
      const y0 = groundY + (LIGHTHOUSE.height * i) / bands;
      const y1 = groundY + (LIGHTHOUSE.height * (i + 1)) / bands;
      const w0 = 13 - i * 1.1, w1 = 13 - (i + 1) * 1.1;
      const pts = [
        this.project(LIGHTHOUSE.x - w0, y0, LIGHTHOUSE.z),
        this.project(LIGHTHOUSE.x + w0, y0, LIGHTHOUSE.z),
        this.project(LIGHTHOUSE.x + w1, y1, LIGHTHOUSE.z),
        this.project(LIGHTHOUSE.x - w1, y1, LIGHTHOUSE.z),
      ];
      if (pts.some((p) => !p)) return;
      ctx.fillStyle = i % 2 === 0 ? '#f4efe4' : '#c8452c';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < 4; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.closePath(); ctx.fill();
      // Shaded eastern half for roundness.
      ctx.fillStyle = 'rgba(40,30,40,0.22)';
      ctx.beginPath();
      ctx.moveTo((pts[0].x + pts[1].x) / 2, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y); ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo((pts[3].x + pts[2].x) / 2, pts[3].y);
      ctx.closePath(); ctx.fill();
    }
    const lamp = this.project(LIGHTHOUSE.x, groundY + LIGHTHOUSE.height + 6, LIGHTHOUSE.z);
    if (!lamp) return;
    // Rotating beam, strongest at dusk.
    const beamAngle = scene.time * 0.55;
    const beamEnd = this.project(
      LIGHTHOUSE.x + Math.sin(beamAngle) * 1500,
      groundY + LIGHTHOUSE.height - 30,
      LIGHTHOUSE.z - Math.cos(beamAngle) * 1500);
    if (beamEnd && palette.name !== 'Midday') {
      ctx.fillStyle = 'rgba(255,240,190,0.16)';
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(beamEnd.x, beamEnd.y - 26 * beamEnd.scale);
      ctx.lineTo(beamEnd.x, beamEnd.y + 26 * beamEnd.scale);
      ctx.closePath(); ctx.fill();
    }
    const glow = ctx.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, 42 * lamp.scale + 8);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 42 * lamp.scale + 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2, 5 * lamp.scale), 0, Math.PI * 2); ctx.fill();
  }

  drawRing(ctx, ring, idx, scene) {
    const isNext = idx === scene.objectiveIndex;
    const done = idx < scene.objectiveIndex;
    // Rings billboard toward the pilot, so the gate always reads as a
    // circle to thread whatever line you take into it.
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const ca = Math.cos(a) * ring.r, sa = Math.sin(a) * ring.r;
      const px = ring.x + this.right[0] * ca + this.up[0] * sa;
      const py = ring.y + this.right[1] * ca + this.up[1] * sa;
      const pz = ring.z + this.right[2] * ca + this.up[2] * sa;
      const p = this.project(px, py, pz);
      if (!p) return;
      pts.push(p);
    }
    const pulse = isNext ? 1 + Math.sin(scene.time * 4.2) * 0.16 : 1;
    const stroke = (width, style) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = Math.max(1.6, width * pts[0].scale * pulse);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    };
    if (done) { stroke(3.2, 'rgba(120,220,170,0.4)'); return; }
    if (isNext) {
      stroke(11, 'rgba(255,190,60,0.30)');
      stroke(5.4, '#ffc23c');
      stroke(2.2, '#fff3cf');
      // Guide chevrons inside the next ring.
      const c = this.project(ring.x, ring.y, ring.z);
      if (c) {
        ctx.fillStyle = 'rgba(255,240,200,0.95)';
        const s = clamp(15 * c.scale, 5, 30);
        const bob = Math.sin(scene.time * 4.2) * s * 0.22;
        ctx.beginPath();
        ctx.moveTo(c.x - s, c.y - s * 0.5 + bob);
        ctx.lineTo(c.x, c.y + s * 0.35 + bob);
        ctx.lineTo(c.x + s, c.y - s * 0.5 + bob);
        ctx.lineTo(c.x + s, c.y - s * 0.08 + bob);
        ctx.lineTo(c.x, c.y + s * 0.78 + bob);
        ctx.lineTo(c.x - s, c.y - s * 0.08 + bob);
        ctx.closePath(); ctx.fill();
      }
    } else {
      stroke(7, 'rgba(70,200,220,0.22)');
      stroke(3.6, 'rgba(96,214,232,0.9)');
    }
  }

  drawGate(ctx, gate, idx, scene) {
    const isNext = idx === scene.objectiveIndex;
    const groundY = Math.max(terrainHeight(gate.x, gate.z), 0);
    const colour = isNext ? '#ffc23c' : idx < scene.objectiveIndex ? 'rgba(120,220,170,0.55)' : 'rgba(96,214,232,0.85)';
    for (const side of [-1, 1]) {
      const px = gate.x + side * gate.halfWidth;
      const base = this.project(px, groundY, gate.z);
      const top = this.project(px, gate.barY, gate.z);
      if (!base || !top) return;
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(2, 5 * base.scale);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2.4, 6 * base.scale), 0, Math.PI * 2); ctx.fill();
    }
    const l = this.project(gate.x - gate.halfWidth, gate.barY, gate.z);
    const r = this.project(gate.x + gate.halfWidth, gate.barY, gate.z);
    if (l && r) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(2, 4.4 * l.scale);
      ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawCargoTarget(ctx, scene) {
    const { x, z, r } = CARGO_TARGET;
    for (const [radius, fill] of [[r, 'rgba(255,90,60,0.30)'], [r * 0.62, 'rgba(255,240,220,0.4)'],
      [r * 0.3, 'rgba(255,90,60,0.55)']]) {
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const p = this.project(x + Math.cos(a) * radius, 3.2, z + Math.sin(a) * radius);
        if (!p) return;
        pts.push(p);
      }
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fill();
    }
    // Orange smoke column so the beach can be found from altitude.
    for (let i = 0; i < 7; i++) {
      const rise = ((scene.time * 14 + i * 26) % 180);
      const p = this.project(x + Math.sin(i * 2.1 + scene.time) * 9, 8 + rise, z);
      if (!p) continue;
      ctx.fillStyle = `rgba(255,122,60,${0.5 * (1 - rise / 190)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, (7 + rise * 0.09) * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCrate(ctx, crate) {
    const p = this.project(crate.x, crate.y, crate.z);
    if (!p) return;
    const s = clamp(9 * p.scale, 2.5, 46);
    if (!crate.landed) {
      // Parachute canopy above the crate.
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.5, s * 1.25, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,50,40,0.8)';
      ctx.lineWidth = Math.max(1, s * 0.06);
      for (const side of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(p.x + side * s * 1.15, p.y - s * 1.5);
        ctx.lineTo(p.x, p.y - s * 0.4);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(p.x - s * 0.55, p.y - s * 0.4, s * 1.1, s * 0.9);
    ctx.strokeStyle = '#5f472a';
    ctx.lineWidth = Math.max(1, s * 0.09);
    ctx.strokeRect(p.x - s * 0.55, p.y - s * 0.4, s * 1.1, s * 0.9);
    ctx.beginPath();
    ctx.moveTo(p.x - s * 0.55, p.y + s * 0.05); ctx.lineTo(p.x + s * 0.55, p.y + s * 0.05);
    ctx.stroke();
  }

  drawRaft(ctx, raft, scene) {
    const bob = Math.sin(scene.time * 1.6 + raft.x * 0.01) * 0.7;
    const p = this.project(raft.x, 2 + bob, raft.z);
    if (!p) return;
    const s = clamp(15 * p.scale, 3, 60);
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - s * 0.1, s * 0.62, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Survivor waving + flare smoke.
    ctx.fillStyle = '#26436b';
    ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.42, s * 0.16, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const rise = ((scene.time * 11 + i * 30) % 150);
      const sp = this.project(raft.x + 8, 6 + rise, raft.z);
      if (!sp) continue;
      ctx.fillStyle = `rgba(255,90,60,${0.45 * (1 - rise / 160)})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(1.6, (5 + rise * 0.07) * sp.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTargetBeacon(ctx, target, scene) {
    const top = this.project(target.x, target.y + 130, target.z);
    const mid = this.project(target.x, target.y + 26 + Math.sin(scene.time * 3) * 6, target.z);
    if (!top || !mid) return;
    ctx.strokeStyle = 'rgba(255,214,110,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.setLineDash([]);
    const s = clamp(13 * mid.scale, 6, 26);
    ctx.fillStyle = '#ffd66e';
    ctx.save();
    ctx.translate(mid.x, mid.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.restore();
  }
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
