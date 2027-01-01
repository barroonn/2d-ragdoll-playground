// Verlet ragdoll skeleton, constraints and collision response. Units: px, seconds.
export const IDX = { HEAD: 0, NECK: 1, CHEST: 2, PELVIS: 3, SHL: 4, ELL: 5, HLL: 6, SHR: 7, ELR: 8, HLR: 9, HIPL: 10, KNL: 11, FTL: 12, HIPR: 13, KNR: 14, FTR: 15 };

export const OFFSETS = [
  [0, -214, 20],   // head
  [0, -186, 8],    // neck
  [0, -156, 15],   // chest
  [0, -106, 13],   // pelvis
  [-25, -168, 9],  // shoulder L
  [-42, -134, 8],  // elbow L
  [-46, -100, 9],  // hand L
  [25, -168, 9],   // shoulder R
  [42, -134, 8],   // elbow R
  [46, -100, 9],   // hand R
  [-13, -104, 9],  // hip L
  [-16, -54, 8],   // knee L
  [-18, -9, 9],    // foot L
  [13, -104, 9],   // hip R
  [16, -54, 8],    // knee R
  [18, -9, 9],     // foot R
];
const NAMES = ['head', 'neck', 'chest', 'pelvis', 'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR', 'hipL', 'kneeL', 'footL', 'hipR', 'kneeR', 'footR'];

// Constraint pairs with stiffness
const PAIRS = [
  [0, 1, 1], [1, 2, 1], [2, 3, 1],
  [2, 4, 1], [2, 7, 1], [1, 4, 1], [1, 7, 1], [4, 7, 0.9],
  [3, 10, 1], [3, 13, 1], [10, 13, 0.9],
  [4, 5, 1], [5, 6, 1], [7, 8, 1], [8, 9, 1],
  [10, 11, 1], [11, 12, 1], [13, 14, 1], [14, 15, 1],
  [4, 10, 0.55], [7, 13, 0.55],
];

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const dist2 = (x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; };

export class Ragdoll {
  constructor() {
    this.parts = OFFSETS.map(([ox, oy, r], i) => ({
      i, name: NAMES[i], ox, oy, r, mass: r * r, x: 0, y: 0, px: 0, py: 0, contact: 0,
    }));
    this.constraints = PAIRS.map(([a, b, stiff]) => {
      const A = OFFSETS[a], B = OFFSETS[b];
      return { a, b, len: Math.hypot(B[0] - A[0], B[1] - A[1]), stiff };
    });
    this.homeX = 240; this.homeY = 700; this.floorY = 700;
    this.state = 'idle'; // 'idle' | 'active' | 'ko'
    this.hp = 100; this.maxHp = 100;
    this.grabIndex = -1; this.grabTarget = { x: 0, y: 0 };
    this.time = 0; this.flash = 0; this.bandages = 0; this.idleT = 0; this.lastSpeed = 0;
    this.trail = [];
    this.reset(240, 700);
  }

  reset(cx, floorY) {
    this.homeX = cx; this.floorY = floorY; this.homeY = floorY;
    this.state = 'idle'; this.hp = this.maxHp; this.grabIndex = -1;
    this.flash = 0; this.bandages = 0; this.idleT = 0; this.trail.length = 0; this.time = 0;
    this._syncIdle(0);
  }

  _syncIdle(t) {
    const sway = Math.sin(t * 1.1) * 2.2;
    const breath = Math.sin(t * 2.1) * 1.8;
    const handSway = Math.sin(t * 1.5) * 3.2;
    const headTilt = Math.sin(t * 0.8 + 0.5) * 2.0;
    for (const p of this.parts) {
      let x = this.homeX + p.ox, y = this.floorY + p.oy;
      const upper = p.oy < -120;
      if (upper) { x += sway * (-p.oy - 100) / 110; y += breath; }
      if (p.i === 6 || p.i === 9) { x += handSway; y += Math.sin(t * 2.3 + p.i) * 1.6; }
      if (p.i === 0) { x += headTilt; y += Math.sin(t * 2.1) * 0.8; }
      p.x = x; p.y = y; p.px = x; p.py = y;
      p.contact = 0;
    }
  }

  wake(vx = 0, vy = 0) {
    if (this.state !== 'idle') { if (vx || vy) this.addVelocity(vx, vy); return false; }
    this.state = 'active';
    for (const p of this.parts) { p.px = p.x - vx / 60; p.py = p.y - vy / 60; }
    return true;
  }

  addVelocity(vx, vy, angular = 0) {
    const c = this.center();
    for (const p of this.parts) {
      const dvx = vx + (angular ? -angular * (p.y - c.y) : 0);
      const dvy = vy + (angular ? angular * (p.x - c.x) : 0);
      p.px -= dvx / 60; p.py -= dvy / 60;
    }
  }

  velocity(i) {
    const p = this.parts[i];
    return { vx: (p.x - p.px) * 60, vy: (p.y - p.py) * 60 };
  }
  center() {
    const P = this.parts;
    return { x: (P[0].x + P[2].x + P[3].x) / 3, y: (P[0].y + P[2].y + P[3].y) / 3 };
  }
  top() {
    let minX = 1e9, maxX = -1e9, minY = 1e9;
    for (const p of this.parts) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y - p.r < minY) minY = p.y - p.r; }
    return { x: (minX + maxX) / 2, y: minY, minX, maxX };
  }
  avgSpeed() {
    let s = 0; const P = this.parts;
    for (const p of P) s += Math.hypot(p.x - p.px, p.y - p.py) * 60;
    return s / P.length;
  }
  nearestPart(x, y, maxDist = 70) {
    let best = -1, bestD = maxDist * maxDist;
    for (const p of this.parts) {
      const d = dist2(x, y, p.x, p.y);
      const reach = p.r + 34;
      if (d < reach * reach && d < bestD) { bestD = d; best = p.i; }
    }
    return best;
  }
  wakeTime() { this.wake(); }

  step(dt, env) {
    this.time += dt;
    this.idleT += dt;
    if (this.state === 'idle') {
      this._syncIdle(this.time);
      this.flash = Math.max(0, this.flash - dt * 5);
      return;
    }
    this.flash = Math.max(0, this.flash - dt * 5);
    const P = this.parts, gi = this.grabIndex, gt = this.grabTarget;
    const g = env.gravity, gw = env.wind || 0;
    const dt2 = dt * dt;
    const damp = 1 - 0.0016;
    // integrate
    for (const p of P) {
      if (p.i === gi) {
        const ox = p.x, oy = p.y;
        p.px = ox; p.py = oy;
        p.x = lerp(p.x, gt.x, 0.78); p.y = lerp(p.y, gt.y, 0.78);
        continue;
      }
      let vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx + gw * dt2;
      p.y += vy + g * dt2;
    }
    // constraints + floor
    for (let it = 0; it < 5; it++) {
      this._solve(gi, gt);
      if (it === 2 || it === 4) this._collide(env, it === 4);
    }
    this._collide(env, true, true);
    // clamp extreme speeds
    for (const p of P) {
      const vx = (p.x - p.px) / dt, vy = (p.y - p.py) / dt;
      const sp = Math.hypot(vx, vy);
      if (sp > 3400) { const k = 3400 / sp; p.px = p.x - vx * k * dt; p.py = p.y - vy * k * dt; }
    }
  }

  _solve(gi, gt) {
    const P = this.parts;
    for (const c of this.constraints) {
      const a = P[c.a], b = P[c.b];
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - c.len) / d * c.stiff;
      const aw = a.i === gi ? 0 : 1, bw = b.i === gi ? 0 : 1;
      const tw = aw + bw || 1;
      if (aw) { a.x += dx * diff * (aw / tw) * 1; a.y += dy * diff * (aw / tw) * 1; }
      if (bw) { b.x -= dx * diff * (bw / tw) * 1; b.y -= dy * diff * (bw / tw) * 1; }
    }
    if (gi >= 0) { P[gi].x = gt.x; P[gi].y = gt.y; }
  }

  _collide(env, withCallbacks, final = false) {
    const P = this.parts, dt = 1 / 60;
    const floorY = env.floorY, left = env.left ?? 0, right = env.right ?? 480;
    for (const p of P) {
      if (p.i === this.grabIndex) continue;
      // floor
      if (p.y + p.r > floorY) {
        const vyRaw = (p.y - p.py) / dt;
        const vxRaw = (p.x - p.px) / dt;
        p.y = floorY - p.r;
        let e = env.bounce, boost = 0, baseFriction = env.friction;
        let pad = null;
        if (env.floorProps) { const fp = env.floorProps(p.x); if (fp) { e = fp.bounce ?? e; boost = fp.boost || 0; pad = fp.pad || null; if (fp.friction !== undefined) baseFriction = fp.friction; } }
        let nvy = vyRaw > 0 ? -vyRaw * e : vyRaw;
        if (pad && vyRaw > 60) { nvy = -Math.max(vyRaw * e, boost); }
        if (Math.abs(nvy) < 45) nvy = 0;
        const friction = vyRaw > 260 ? baseFriction * 0.3 : baseFriction;
        let nvx = vxRaw * (1 - friction);
        if (pad && vyRaw > 60) nvx = vxRaw * 0.92;
        p.py = p.y - nvy * dt;
        p.px = p.x - nvx * dt;
        if (withCallbacks && env.onFloor) {
          const impact = Math.max(0, vyRaw);
          if (impact > 30 || (pad && impact > 60)) env.onFloor(p, impact, vxRaw, pad, final);
        }
        p.contact = 1;
      } else {
        p.contact = Math.max(0, p.contact - 0.12);
      }
      // walls
      if (p.x - p.r < left) {
        const vxRaw = (p.x - p.px) / dt;
        p.x = left + p.r;
        if (vxRaw < 0) { const nvx = -vxRaw * 0.35; p.px = p.x - nvx * dt; if (withCallbacks && env.onWall) env.onWall(p, -vxRaw, final); }
      } else if (p.x + p.r > right) {
        const vxRaw = (p.x - p.px) / dt;
        p.x = right - p.r;
        if (vxRaw > 0) { const nvx = -vxRaw * 0.35; p.px = p.x - nvx * dt; if (withCallbacks && env.onWall) env.onWall(p, vxRaw, final); }
      }
      // soft ceiling guard far above screen so nothing escapes forever
      if (p.y < -900) { p.y = -900; if ((p.y - p.py) < 0) p.py = p.y; }
    }
  }
}
