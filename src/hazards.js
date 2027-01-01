// Entity simulation, explosions, hazards, particles and floating UI effects.
import { clamp, lerp, rand } from './physics.js';
import { OBJ_BY_ID } from './catalog.js';

const DT = 1 / 60;

export const hazardMethods = {
  // ═══════════════════════════ ENTITY UPDATES ═══════════════════════════
  updateEntities(dt) {
    const floorY = this.floorY, W = this.W;
    for (const e of this.entities) {
      if (e.dead) continue;
      e.age += dt; e.hitCd = Math.max(0, e.hitCd - dt);

      if (e.kind === 'projectile' || e.kind === 'drop' || e.kind === 'explosive') {
        if (e.def.homing) {
          const t = this.aimPoint(); let dx = t.x - e.x, dy = t.y - e.y; const d = Math.hypot(dx, dy) || 1;
          const sp = Math.hypot(e.vx, e.vy) || 1;
          e.vx += (dx / d) * e.def.homing * dt; e.vy += (dy / d) * e.def.homing * dt;
          const ns = Math.hypot(e.vx, e.vy) || 1; const maxS = Math.max(sp, e.def.speed || 800) * 1.15;
          if (ns > maxS) { e.vx *= maxS / ns; e.vy *= maxS / ns; }
        }
        const g = 2000 * (e.grav ?? 0.3);
        const steps = clamp(Math.ceil(Math.hypot(e.vx, e.vy) * dt / 16), 1, 6);
        const sdt = dt / steps;
        for (let s = 0; s < steps; s++) {
          e.vy += g * sdt; e.x += e.vx * sdt; e.y += e.vy * sdt;
          if (e.y + e.r > floorY) {
            e.y = floorY - e.r;
            if (e.vy > 0) {
              const impact = e.vy;
              if (e.def.exD && impact > 70) { this.explodeEntity(e); break; }
              e.vy = -e.vy * (e.rest ?? 0.3); if (Math.abs(e.vy) < 85) e.vy = 0;
              e.vx *= 0.9;
              if (impact > 260) {
                this.spawnDust(e.x, floorY, clamp(Math.round(impact / 320), 2, 6));
                this.sfx('thud', { v: clamp(impact / 1900, 0.15, 0.6) });
                if (e.kind === 'explosive') { this.explodeEntity(e); break; }
              }
            }
          }
          if (!e.entered && e.x > e.r + 8 && e.x < W - e.r - 8) e.entered = true;
          if (e.entered) {
            if (e.x - e.r < 8 && e.vx < 0) { e.x = 8 + e.r; e.vx = -e.vx * (e.rest ?? 0.3); }
            else if (e.x + e.r > W - 8 && e.vx > 0) { e.x = W - 8 - e.r; e.vx = -e.vx * (e.rest ?? 0.3); }
          }
          if (e.dead) break;
        }
        if (e.dead) continue;
        if (e.kind === 'explosive') { e.fuse -= dt; if (e.fuse <= 0) { this.explodeEntity(e); continue; } }
        if (e.def.homing) e.rot = Math.atan2(e.vy, e.vx) + Math.PI / 4;
        else e.rot += e.vrot * dt;
        if (e.age > e.life || e.y > this.H + 500) e.dead = true;

      } else if (e.kind === 'vehicle') {
        e.x += e.vx * dt;
        e.y = e.baseY + (e.def.bob ? Math.sin(e.age * 11) * e.def.bob : 0);
        if (e.def.vehicleBounce) {
          if ((e.x - e.r < 12 && e.vx < 0) || (e.x + e.r > W - 12 && e.vx > 0)) {
            e.vx = -e.vx; e.age = Math.min(e.age, 1.2); this.spawnDust(e.x, floorY, 4); this.sfx('thud', { v: 0.5 });
          }
        }
        if (e.def.tidal && Math.random() < 0.5) this.spawnDust(clamp(e.x + rand(-e.r, e.r), 10, W - 10), floorY - rand(0, 60), 1);
        e.rot += e.vrot * dt;
        if (e.x < -e.size - 30 || e.x > W + e.size + 30 || e.age > e.life) e.dead = true;

      } else if (e.kind === 'creature') {
        if (e.def.fly) {
          const rx = this.ragdoll.center().x;
          const sideX = clamp(rx + (e.dir > 0 ? -135 : 135), 95, W - 95);
          if (!e.hovering) {
            e.x += e.vx * dt;
            if ((e.dir > 0 && e.x >= sideX) || (e.dir < 0 && e.x <= sideX)) { e.hovering = true; e.vx = 0; }
          } else {
            e.x = lerp(e.x, clamp(this.ragdoll.center().x + (e.dir > 0 ? -135 : 135), 95, W - 95), 0.03);
            e.y = e.baseY + Math.sin(e.age * 3.1) * 14;
            e.fireT -= dt;
            if (e.fireT <= 0 && e.fireLeft > 0) { e.fireT = 0.62; e.fireLeft--; this.spawnFireball(e); }
            if (e.fireLeft <= 0 && e.age > 1.2) {
              if (e.vx === 0) e.vx = -e.dir * 520;
              e.x += e.vx * dt; e.y -= 24 * dt;
              if (e.x < -e.size - 20 || e.x > W + e.size + 20) e.dead = true;
            }
          }
          e.rot = Math.sin(e.age * 2.5) * 0.06;
          if (e.age > e.life) e.dead = true;
        } else {
          e.x += e.vx * dt;
          if (e.def.hop > 0) {
            e.hopV -= 2400 * dt; e.hopY += e.hopV * dt;
            if (e.hopY <= 0) { e.hopY = 0; e.hopV = e.def.hop; }
          }
          e.y = e.baseY - (e.hopY || 0);
          e.rot = e.def.hop > 100 ? Math.sin(e.age * 14) * 0.05 : 0;
          if (e.def.sparkle && Math.random() < 0.4) {
            this.addParticle({ type: 'spark', x: e.x - e.dir * e.r * 0.7 + rand(-14, 14), y: e.y + rand(-12, 18), vx: -e.dir * rand(20, 80), vy: rand(-50, 10), gravity: 80, drag: 0.5, life: rand(0.4, 0.8), size: rand(2.5, 4.5), color: ['#ff7eb6', '#ffd34d', '#7df9ff', '#b388ff'][Math.floor(rand(0, 4))], rot: 0, vr: 0 });
          }
          if (e.x < -e.size - 30 || e.x > W + e.size + 30 || e.age > e.life) e.dead = true;
        }
      }
      if (e.dead) continue;

      // wake the dummy right before contact
      if (this.ragdoll.state === 'idle' && !this.ko) {
        const rc = this.ragdoll.center();
        const near = Math.hypot(e.x - rc.x, e.y - rc.y) < e.r + 160;
        if (near || e.def.fly) { this.ragdoll.wake(); this.hooks.onWake?.(); }
      }
      if (!this.ko) this.collideEntity(e);
    }
    if (this.entities.some(e => e.dead)) this.entities = this.entities.filter(e => !e.dead);
  },

  spawnFireball(e) {
    const t = this.aimPoint(); const dx = t.x - e.x, dy = t.y - e.y; const d = Math.hypot(dx, dy) || 1; const sp = 900;
    const def = { id: 'fireball', size: 52, dmg: 9, exR: 86, exF: 820, exD: 16, exColor: '#ff8a2a', knock: 320, mass: 1.2, rest: 0.3, homing: 950, speed: 900 };
    this.entities.push(this.mkEntity(def, { icon: 'ui_fire', kind: 'projectile', x: e.x, y: e.y + 22, vx: dx / d * sp, vy: dy / d * sp, r: 17, size: 52, rest: 0.3, grav: 0.1, life: 3.4, vrot: rand(-6, 6) }));
    this.sfx('fire');
  },

  spawnHomingProjectile(opts) {
    const t = this.aimPoint(); const dx = opts.tx - t.x, dy = opts.ty - t.y; const d = Math.hypot(dx, dy) || 1;
    const def = { id: opts.id || 'homing', size: opts.size || 28, dmg: opts.dmg || 4, homing: opts.homing || 3200, speed: opts.speed || 620, mass: 0.3, rest: 0.3, knock: opts.knock || 80, exD: opts.exD || 0, exR: opts.exR || 0, exF: opts.exF || 0, exColor: opts.color || '#ffb347' };
    this.entities.push(this.mkEntity(def, { icon: opts.icon || 'bees', kind: 'projectile', x: opts.x, y: opts.y, vx: dx / d * (opts.speed || 620) + rand(-60, 60), vy: dy / d * (opts.speed || 620) + rand(-60, 60), r: (opts.size || 28) * 0.32, size: opts.size || 28, rest: 0.3, grav: opts.grav ?? 0.03, life: opts.life || 2.4, vrot: rand(-12, 12) }));
  },

  spawnDrop(opts) {
    const def = { id: opts.id || 'tempdrop', size: opts.size || 50, dmg: opts.dmg || 10, exR: opts.exR || 0, exF: opts.exF || 0, exD: opts.exD || 0, exColor: opts.exColor || '#ffb347', knock: opts.knock || 260, mass: opts.mass || 2, rest: opts.rest ?? 0.3, grav: opts.grav ?? 1.2 };
    this.entities.push(this.mkEntity(def, { icon: opts.icon || 'bomb', kind: 'drop', x: opts.x, y: opts.y, vx: opts.vx ?? rand(-35, 35), vy: opts.vy ?? 120, r: (opts.size || 50) * 0.34, size: opts.size || 50, rest: opts.rest ?? 0.3, grav: opts.grav ?? 1.2, life: 4.2, rot: rand(-0.4, 0.4), vrot: rand(-5, 5) }));
  },

  collideEntity(e) {
    const P = this.ragdoll.parts; const dt = DT;
    const kinematic = e.kind === 'vehicle' || e.kind === 'creature';
    const kb = e.def.knock ?? 300; const rest = e.rest ?? 0.35; let touched = false;
    for (const p of P) {
      if (p.i === this.ragdoll.grabIndex) continue;
      const dx = p.x - e.x, dy = p.y - e.y; const d = Math.hypot(dx, dy) || 0.001; const minD = p.r * 0.85 + e.r;
      if (d >= minD) continue;
      const nx = dx / d, ny = dy / d;
      p.x = e.x + nx * minD; p.y = e.y + ny * minD;
      const pvx = (p.x - p.px) * 60, pvy = (p.y - p.py) * 60;
      const evx = e.vx || 0, evy = e.vy || 0;
      const rel = (pvx - evx) * nx + (pvy - evy) * ny;
      if (rel < 0) {
        const evn = evx * nx + evy * ny;
        let targetRel;
        if (kinematic) targetRel = Math.max(0, evn) * 0.95 + Math.abs(kb) * 0.9 + 130;
        else targetRel = -rel * rest + kb * 0.55;
        const nvx = evx + nx * targetRel, nvy = evy + ny * targetRel;
        p.px = p.x - nvx * dt; p.py = p.y - nvy * dt;
      }
      touched = true;
    }
    if (!touched || e.hitCd > 0) return;
    e.hitCd = kinematic ? 0.26 : 0.2;
    const objSpeed = Math.hypot(e.vx || 0, e.vy || 0);
    const speedRel = objSpeed + (kinematic ? 380 : 220);
    const raw = (e.def.dmg || 0) * clamp(0.72 + speedRel / 1900, 0.72, 1.5);
    const rc = this.ragdoll.center();
    const hx = clamp(e.x + (rc.x - e.x) * 0.3, 20, this.W - 20), hy = clamp(e.y - 22, 100, this.floorY - 20);
    this.sfx('bonk', { v: clamp((e.def.mass || 2) / 8, 0.2, 1) });
    this.spawnBurst(hx, hy, { colors: ['#ffffff', '#ffd34d'], count: 5, speed: 240, life: 0.3, size: 3, gravity: 600 });
    if (!kinematic) {
      e.vx *= 0.82; e.vy = e.vy * 0.82 - 70;
      if (e.kind === 'drop') e.vx += rand(-40, 40);
      if (e.def.exD > 0 && e.kind !== 'explosive') { this.explodeEntity(e); return; }
    }
    if (raw > 0) this.addDamageHit(raw, hx, hy, { source: e.kind, impact: speedRel });
  },

  explodeEntity(e) {
    if (e.dead && e.exploded) return;
    e.dead = true; e.exploded = true;
    const d = e.def;
    this.explode(e.x, e.y, { r: d.exR || 110, force: d.exF || 1000, dmg: d.exD ?? d.exr ?? 0, color: d.exColor || '#ffb347', flash: d.flash, shake: d.shake, cluster: d.cluster || 0, clR: d.clR, clF: d.clF, clD: d.clExD });
  },

  // ═══════════════════════════ EXPLOSIONS ═══════════════════════════
  explode(x, y, opts = {}) {
    const r = opts.r || 110, force = opts.force || 1000, dmg = opts.dmg || 0, color = opts.color || '#ffb347';
    const small = !!opts.small;
    this.spawnExplosionFx(x, y, r, color, small);
    this.shake = Math.max(this.shake, opts.shake || clamp(r * 0.065, 4, 30));
    if (!small) this.sfx('explode', { v: clamp(r / 280, 0.2, 1) });
    if (opts.flash) {
      this.flash.a = Math.max(this.flash.a, opts.flash === true ? 0.95 : opts.flash);
      this.flash.color = opts.flash === true ? '#fff8e1' : color;
    } else if (r >= 150) {
      this.flash.a = Math.max(this.flash.a, clamp((r - 140) / 520, 0.08, 0.4)); this.flash.color = color;
    }
    this.decals.push({ x: clamp(x, 20, this.W - 20), y: this.floorY - 2, w: Math.max(20, r * 0.9), alpha: 0.3, life: 10, age: 0 });
    if (this.decals.length > 24) this.decals.shift();
    if (this.ko) return;
    if (this.ragdoll.state === 'idle') { this.ragdoll.wake(); this.hooks.onWake?.(); }

    let best = 0, any = false;
    for (const p of this.ragdoll.parts) {
      if (p.i === this.ragdoll.grabIndex) continue;
      const dx = p.x - x, dy = p.y - y; const d = Math.hypot(dx, dy) || 1; const reach = r + p.r;
      if (d < reach) {
        const f = Math.pow(clamp(1 - d / reach, 0, 1), 0.65); const a = force * f;
        p.px -= (dx / d * a * DT); p.py -= ((dy / d * a - force * 0.24 * f) * DT);
        any = true; if (f > best) best = f;
      }
    }
    const c = this.ragdoll.center();
    const cf = clamp(1 - Math.hypot(c.x - x, c.y - y) / (r + 80), 0, 1);
    if (dmg > 0 && (any || cf > 0.22)) {
      const raw = dmg * clamp(Math.max(best * 0.72 + cf * 0.42, 0.4), 0.4, 1.15);
      this.addDamageHit(raw, clamp(x + (c.x - x) * 0.35, 24, this.W - 24), clamp(y - 24, 100, this.floorY - 24), { source: 'explosion', impact: 700 });
    }
    for (const e of this.entities) {
      if (e.dead) continue;
      const dx = e.x - x, dy = e.y - y; const d = Math.hypot(dx, dy) || 1;
      if (d < r * 1.25) { const f = clamp(1 - d / (r * 1.25), 0, 1); e.vx += dx / d * force * 0.35 * f; if (e.kind === 'projectile' || e.kind === 'drop') e.vy -= force * 0.25 * f; }
    }
    if (opts.cluster > 0 && !this.ko) {
      for (let i = 0; i < opts.cluster; i++) {
        const ox = x + rand(-r * 0.78, r * 0.78), oy = clamp(y + rand(-r * 0.25, r * 0.45), 100, this.floorY - 14);
        this.schedule(0.09 + i * 0.1, () => this.explode(ox, oy, { r: opts.clR || r * 0.62, force: opts.clF || force * 0.58, dmg: opts.clD || dmg * 0.45, color, small: true }));
      }
    }
  },

  // ═══════════════════════════ HAZARDS ═══════════════════════════
  activateHazard(def, ov = {}) {
    const dd = { ...def, ...ov };
    const mode = dd.mode;
    const W = this.W, floorY = this.floorY;
    const rc = this.ragdoll.center();
    const rx = clamp(rc.x, 70, W - 70);
    const wake = () => { if (this.ragdoll.state === 'idle') { this.ragdoll.wake(); this.hooks.onWake?.(); } };
    const pushVisual = (extra) => {
      const h = { id: 'h' + (++this._hazSeq), mode: 'visual', icon: dd.iconId || dd.id, def: dd, x: rx, y: 180, t: 0, dur: dd.dur ?? 1.5, follow: false, ttl: (dd.dur ?? 1.5) + 0.25, ...extra };
      if (extra.mode === 'visual') h.dur = extra.dur ?? dd.dur ?? 1.5;
      h.ttl = (extra.ttl ?? (extra.dur ?? dd.dur ?? 1.5) + 0.2);
      this.hazards.push(h); return h;
    };

    if (mode === 'random') { this.rollRandom(dd); return; }
    if (mode === 'chaos') { this.castChaos(dd); return; }

    if (mode === 'trampoline') {
      this.pad = { x: clamp(rx, 92, W - 92), w: 156, t: dd.dur || 8, def: dd };
      this.spawnRing(this.pad.x, floorY - 10, '#7df9ff', 74);
      this.spawnBurst(this.pad.x, floorY - 12, { colors: ['#7df9ff', '#ff7eb6', '#ffd34d'], count: 14, speed: 320, life: 0.5, size: 4, gravity: 500 });
      this.sfx('boing');
      return;
    }
    if (mode === 'ice') {
      this.status.ice = dd.dur || 7; wake();
      this.spawnRing(rx, floorY - 8, '#9ee8ff', 120); this.sfx('freeze');
      pushVisual({ icon: dd.iconId || dd.id, x: rx, y: floorY - 90, dur: dd.dur, follow: true, offX: 0, offY: -70 });
      return;
    }
    if (mode === 'lowgrav') {
      this.status.lowgrav = dd.dur || 5.5; wake();
      this.ragdoll.addVelocity(rand(-80, 80), -520, rand(-0.8, 0.8));
      this.spawnRing(rx, floorY - 100, '#a78bfa', 110); this.sfx('space');
      return;
    }
    if (mode === 'slow') {
      this.requestSlowmo(Math.max(1.5, dd.dur || 4), 0.42); wake();
      this.spawnRing(rx, clamp(rc.y, 180, floorY - 80), '#7df9ff', 130); this.sfx('slow');
      return;
    }
    if (mode === 'midas') {
      this.status.midas = dd.dur || 8; wake();
      this.sfx('coin'); this.spawnRing(rx, floorY - 100, '#ffd34d', 120);
      pushVisual({ x: clamp(rx, 80, W - 80), y: 178, dur: dd.dur, follow: true, offX: 0, offY: 0 });
      const n = 6;
      for (let i = 0; i < n; i++) {
        this.schedule(0.15 + i * ((dd.dur || 8) - 0.4) / n, () => {
          const c = this.ragdoll.center(); const tx = clamp(c.x + rand(-40, 40), 30, W - 30), ty = clamp(c.y - rand(20, 70), 130, floorY - 34);
          this.explode(tx, ty, { r: 68, force: 760, dmg: dd.dmg * 0.21, color: '#ffd34d', small: true });
          this.spawnBurst(tx, ty, { colors: ['#ffd34d', '#fff3b0', '#ffb21c'], count: 12, speed: 330, life: 0.5, size: 4.5, gravity: 600 });
          this.addCoinFlies(tx, ty, 4, 25); this.sfx('coin'); this.shake = Math.max(this.shake, 5);
        });
      }
      return;
    }
    if (mode === 'bees') {
      wake(); const n = dd.count || 9; pushVisual({ x: rx, y: clamp(rc.y - 150, 150, floorY - 200), dur: dd.dur, follow: true });
      for (let i = 0; i < n; i++) {
        this.schedule(i * 0.07, () => {
          const c = this.ragdoll.center(); const a = rand(0, Math.PI * 2); const dist = rand(150, 195);
          this.spawnHomingProjectile({ icon: 'bees', id: 'bee', size: 30, x: clamp(c.x + Math.cos(a) * dist, 20, W - 20), y: clamp(c.y + Math.sin(a) * dist, 110, floorY - 40), tx: c.x, ty: c.y, speed: 600, dmg: dd.dmg / n * 1.4, knock: 90, homing: 4200, life: 2.3 });
        });
      }
      this.sfx('buzz');
      return;
    }
    if (mode === 'rain') {
      wake(); const n = dd.count || 12; const dur = dd.dur || 2; pushVisual({ x: W / 2, y: 170, dur: dur + 0.3 });
      for (let i = 0; i < n; i++) {
        this.schedule(i * dur / n, () => {
          const t = this.aimPoint(); const sx = clamp(t.x + rand(-135, 135), 34, W - 34);
          this.spawnDrop({ icon: dd.subIcon || 'ui_rock', id: 'avalancheRock', x: sx, y: -46 - rand(0, 140), vx: rand(-30, 30), vy: 180, size: dd.subSize || 44, dmg: dd.dmg / n * 1.3, grav: 1.25, mass: 2.4, rest: 0.26, knock: 280 });
        });
      }
      return;
    }
    if (mode === 'fireworks') {
      wake(); const n = dd.bursts || 5; const dur = dd.dur || 1.5; pushVisual({ x: rx, y: clamp(rc.y - 90, 200, floorY - 140), dur, follow: true, offX: 0, offY: -40 });
      const palette = dd.confetti ? ['#ff4d8d', '#ffd34d', '#7df9ff', '#7dff8a', '#b388ff', '#ff8a3d'] : ['#ff5a5a', '#ffd34d', '#7df9ff', '#ff7eb6', '#7dff8a'];
      for (let i = 0; i < n; i++) {
        this.schedule(0.06 + i * dur / n, () => {
          const c = this.ragdoll.center(); const tx = clamp(c.x + rand(-125, 125), 40, W - 40); const ty = clamp(c.y - rand(10, 170), 150, floorY - 70); const color = palette[i % palette.length];
          this.explode(tx, ty, { r: dd.exR || 100, force: dd.exF || 980, dmg: dd.dmg / n * 1.2, color, small: true });
          this.spawnBurst(tx, ty, { colors: palette, count: 18, speed: 430, life: 0.75, size: 5, gravity: 420 });
          this.sfx('firework'); this.haptic(8);
        });
      }
      return;
    }
    if (mode === 'lightning') {
      wake(); const n = dd.count || 5; const dur = dd.dur || 1.2; pushVisual({ x: rx, y: 175, dur: dur + 0.16, follow: true, offX: rand(-50, 50), offY: 0 });
      for (let i = 0; i < n; i++) {
        this.schedule(0.12 + i * dur / n, () => {
          const c = this.ragdoll.center(); const tx = clamp(c.x + rand(-95, 95), 24, W - 24); const ty = clamp(c.y + rand(-30, 30), 130, floorY - 26);
          this.strikeAt(tx, ty, dd.dmg / n * 1.15, 900, '#ffe066');
        });
      }
      return;
    }
    if (mode === 'reaper') {
      wake(); const n = dd.count || 4; const dur = dd.dur || 1.7; pushVisual({ x: rx, y: 170, dur: dur + 0.2, follow: true, offX: 0, offY: 0 });
      for (let i = 0; i < n; i++) {
        this.schedule(0.14 + i * dur / n, () => {
          const c = this.ragdoll.center(); const side = i % 2 === 0 ? 1 : -1; const f = dd.force || 1800;
          for (const p of this.ragdoll.parts) { p.px -= side * f * 0.55 * DT; p.py -= (-f * rand(0.28, 0.48)) * DT; }
          this.slashes.push({ x: clamp(c.x, 60, W - 60), y: clamp(c.y - 20, 140, floorY - 50), angle: side > 0 ? -0.7 : 0.7, life: 0.26, max: 0.26, dir: side });
          this.spawnBurst(c.x, c.y, { colors: ['#b388ff', '#2a1b4d', '#ffffff'], count: 14, speed: 420, life: 0.45, size: 4.5, gravity: 300 });
          this.sfx('slash'); this.shake = Math.max(this.shake, 7);
          this.addDamageHit(dd.dmg / n * 1.15, clamp(c.x, 24, W - 24), clamp(c.y - 30, 120, floorY - 30), { source: 'reaper', impact: 700 });
        });
      }
      return;
    }
    if (mode === 'bomber') {
      wake(); const n = dd.count || 3; const dur = dd.dur || 1.9; const fly = dd.flyingSaucer;
      const h = pushVisual({ x: clamp(rx, 90, W - 90), y: 165, dur: dur + 0.35, follow: true, offX: 0, offY: 0 });
      for (let i = 0; i < n; i++) {
        this.schedule(0.18 + i * (dur - 0.3) / n, () => {
          const c = this.ragdoll.center(); const sx = clamp(c.x + rand(-90, 90), 34, W - 34);
          this.spawnDrop({ icon: fly ? 'rocket' : 'bomb', id: fly ? 'plasmaBolt' : 'droneBomb', x: sx, y: 195, vy: 150, vx: rand(-20, 20), size: 46, dmg: dd.dmg / n * 0.3, exD: dd.dmg / n * 1.08, exR: dd.exR || 100, exF: dd.exF || 1050, exColor: dd.boltColor || (fly ? '#7df9ff' : '#ffb347'), grav: 1.3, mass: 1.6, rest: 0.3, knock: 300 });
          this.sfx('drop', { heavy: false });
        });
      }
      return;
    }
    if (mode === 'meteor') {
      wake(); const n = dd.count || 5; const dur = dd.dur || 2.1; pushVisual({ x: W / 2, y: 170, dur: dur + 0.3 });
      for (let i = 0; i < n; i++) {
        this.schedule(0.1 + i * dur / n, () => {
          const c = this.ragdoll.center(); const sx = clamp(c.x + rand(-130, 130), 40, W - 40);
          this.spawnDrop({ icon: 'meteor', id: 'hazardMeteor', x: sx, y: -70 - rand(0, 80), vx: rand(-20, 20), vy: 260, size: 64, dmg: dd.dmg / n * 0.32, exD: dd.dmg / n * 1.05, exR: dd.exR || 130, exF: dd.exF || 1300, exColor: '#ff7a2a', grav: 1.55, mass: 4, rest: 0.2, knock: 420 });
          this.sfx('whoosh', { v: 0.7 });
        });
      }
      return;
    }
    if (mode === 'volcano') {
      wake(); const n = dd.bursts || 5; const dur = dd.dur || 1.6; const dragon = !!dd.dragon;
      pushVisual({ x: dragon ? clamp(W - 100, 90, W - 90) : 62, y: dragon ? 190 : floorY - 74, dur: dur + 0.3, follow: false });
      const colors = dragon ? ['#ff5a1f', '#ffb21c', '#ffe066'] : ['#ff5a1f', '#ff8a3d', '#ffd34d'];
      for (let i = 0; i < n; i++) {
        this.schedule(0.12 + i * dur / n, () => {
          const c = this.ragdoll.center(); const tx = clamp(c.x + rand(-110, 110), 36, W - 36); const ty = clamp(c.y + rand(-30, 30), 150, floorY - 60);
          this.spawnHomingProjectile({ icon: dragon ? 'ui_fire' : 'ui_fire', id: 'lavaBomb', size: 54, x: dragon ? W - 150 : 90, y: dragon ? 200 : floorY - 110, tx, ty, speed: 700, dmg: dd.dmg / n * 0.15, knock: 300, homing: 1800, life: 2.2, exD: dd.dmg / n * 1.05, exR: dd.exR || 112, exF: dd.exF || 1120, color: colors[i % colors.length] });
          this.sfx('fire');
        });
      }
      return;
    }

    // ── continuous hazards ──
    const base = { id: 'h' + (++this._hazSeq), def: dd, mode, icon: dd.iconId || dd.id, dmg: dd.dmg ?? 35, force: dd.force ?? 1800, size: dd.size ?? 96, radius: dd.radius ?? 185, t: 0, dur: dd.dur ?? 2.5, data: {} };
    const push = (extra, tickInterval, share = 0.9) => {
      const h = Object.assign(base, extra); h.tickInterval = tickInterval; h.nTicks = Math.max(1, Math.round(h.dur / tickInterval));
      h.rawTick = (h.dmg * share) / h.nTicks; h.tick = 0.2; h.tickInterval = tickInterval;
      // fix tick count slightly: tick at 0.2, 0.2+interval, ... <= dur-0.05
      h.nTicks = Math.max(1, Math.floor((h.dur - 0.2) / tickInterval) + 1);
      h.rawTick = (h.dmg * share) / h.nTicks;
      this.hazards.push(h); return h;
    };

    if (mode === 'tornado' || mode === 'sharknado') {
      wake(); const shark = mode === 'sharknado';
      const interval = 0.46, dur = dd.dur ?? 4.2, radius = dd.radius ?? 185, force = dd.force ?? 2300;
      const h = push({ x: rx, y: floorY - 185, radius, force, dur, data: { dir: Math.random() < 0.5 ? 1 : -1 } }, interval, shark ? 0.55 : 0.9);
      if (shark) {
        for (let i = 0; i < 5; i++) this.schedule(0.25 + i * 0.55, () => {
          this.spawnDrop({ icon: 'ui_shark', id: 'shark', x: clamp(h.x + rand(-radius * 0.55, radius * 0.55), 30, W - 30), y: h.y - rand(60, 150), vx: rand(-100, 100), vy: -40, size: 62, dmg: 8, exD: 9, exR: 70, exF: 880, exColor: '#5cc8ff', grav: 1.15, mass: 3, rest: 0.3, knock: 380 });
          this.sfx('chomp');
        });
      }
      return;
    }
    if (mode === 'spin') {
      wake(); const radius = dd.radius ?? 150; push({ x: rx, y: floorY - 100, radius, force: dd.force ?? 2600, dur: dd.dur ?? 3.8, data: { dir: Math.random() < 0.5 ? 1 : -1 } }, 0.38, 0.92); return;
    }
    if (mode === 'magnet' || mode === 'bubbles') {
      wake(); const bubbles = mode === 'bubbles'; const liftY = dd.liftY ?? 340; const dur = dd.dur ?? 2.4;
      push({ x: rx, y: 165, anchorY: floorY - liftY, force: bubbles ? 4400 : 5200, dur, data: { bubbles } }, 0.38, bubbles ? 0.75 : 1.0);
      if (bubbles) for (let i = 0; i < 7; i++) this.schedule(0.1 + i * 0.35, () => { const c = this.ragdoll.center(); this.addParticle({ type: 'bubble', x: c.x + rand(-45, 45), y: c.y + rand(-30, 30), vx: rand(-30, 30), vy: rand(-110, -50), gravity: -10, drag: 0.2, life: rand(0.7, 1.2), size: rand(10, 22), color: '#9ee8ff', rot: 0, vr: 0 }); this.sfx('bubble'); });
      return;
    }
    if (mode === 'blackhole') {
      wake(); const h = push({ x: rx, y: clamp(rc.y - 110, 230, floorY - 190), radius: dd.radius ?? 230, force: dd.force ?? 2800, dur: dd.dur ?? 2.9, finalDmg: (dd.dmg ?? 55) * 0.34 }, 0.4, 0.72); return;
    }
    if (mode === 'fan') {
      wake(); const dir = rc.x < W / 2 ? 1 : -1; push({ x: dir > 0 ? 52 : W - 52, y: floorY - 190, force: dd.force ?? 2600, dur: dd.dur ?? 3.6, data: { dir } }, 0.4, 0.95); return;
    }
    if (mode === 'quake') {
      wake(); push({ x: W / 2, y: 175, force: dd.force ?? 1300, dur: dd.dur ?? 2.6, data: {} }, 0.3, 1.0); return;
    }
    if (mode === 'laser') {
      wake(); push({ x: rx, y: 185, force: dd.force ?? 800, dur: dd.dur ?? 2.1, data: {} }, 0.26, 1.0); this.sfx('laser'); return;
    }
    if (mode === 'nova') {
      wake(); this.hazards.push({ id: 'h' + (++this._hazSeq), def: dd, mode: 'nova', icon: dd.id, x: rx, y: clamp(rc.y - 40, 180, floorY - 170), t: 0, dur: dd.dur ?? 0.55, radius: 60, tick: 0, rawTick: 0 });
      this.sfx('charge'); return;
    }
  },

  rollRandom(dd) {
    const picks = [
      ['meteor', { dur: 1.9, count: 4, exR: 130, exF: 1300, iconId: 'meteor' }],
      ['tornado', { dur: 3.3, force: 2300, radius: 185, iconId: 'tornado' }],
      ['lightning', { dur: 1.2, count: 4, iconId: 'lightning' }],
      ['blackhole', { dur: 2.4, force: 2700, radius: 220, iconId: 'black_hole' }],
      ['fireworks', { dur: 1.4, bursts: 5, exR: 108, exF: 1000, iconId: 'firework' }],
      ['fan', { dur: 2.9, force: 2600, iconId: 'giant_fan' }],
      ['quake', { dur: 2.3, force: 1300, iconId: 'earthquake' }],
      ['rain', { dur: 1.7, count: 10, iconId: 'avalanche', subIcon: 'ui_rock', subSize: 44 }],
      ['spin', { dur: 3.0, force: 2500, radius: 150, iconId: 'carousel' }],
      ['magnet', { dur: 2.1, liftY: 360, iconId: 'giant_magnet' }],
    ];
    const [mode, p] = picks[Math.floor(Math.random() * picks.length)];
    const name = (OBJ_BY_ID[p.iconId]?.name || mode).toUpperCase();
    const c = this.ragdoll.center();
    this.spawnFloater(`ROLLED: ${name}!`, clamp(c.x, 120, this.W - 120), 320, { roll: true, life: 1.35 });
    this.sfx('dice');
    this.hazards.push({ id: 'h' + (++this._hazSeq), mode: 'visual', icon: 'giant_dice', def: dd, x: clamp(c.x, 80, this.W - 80), y: 250, t: 0, dur: 0.9, ttl: 1.1, follow: true, offX: 0, offY: -40 });
    this.activateHazard({ ...dd, ...p, mode, dmg: dd.dmg });
  },

  castChaos(dd) {
    const W = this.W, rc = this.ragdoll.center();
    this.hazards.push({ id: 'h' + (++this._hazSeq), mode: 'visual', icon: 'chaos_portal', def: dd, x: clamp(rc.x, 80, W - 80), y: 210, t: 0, dur: 2.4, ttl: 2.7, follow: true, offX: 0, offY: -40 });
    this.sfx('portal');
    const presets = [
      ['tornado', { dur: 3.0, force: 2400, radius: 185, iconId: 'tornado' }],
      ['meteor', { dur: 1.7, count: 4, exR: 130, exF: 1350, iconId: 'meteor' }],
      ['lightning', { dur: 1.1, count: 4, iconId: 'lightning' }],
      ['blackhole', { dur: 2.2, force: 2800, radius: 225, iconId: 'black_hole' }],
      ['spin', { dur: 2.8, force: 2600, radius: 150, iconId: 'carousel' }],
      ['nova', { dur: 0.5, exR: 230, exF: 2200, iconId: 'supernova' }],
    ];
    for (let i = presets.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [presets[i], presets[j]] = [presets[j], presets[i]]; }
    const chosen = presets.slice(0, 3);
    chosen.forEach(([mode, p], i) => {
      this.schedule(i * 0.72, () => {
        const name = (OBJ_BY_ID[p.iconId]?.name || mode).toUpperCase();
        const c = this.ragdoll.center();
        this.spawnFloater(name + '!', clamp(c.x, 100, W - 100), 300, { roll: true, life: 1.0 });
        this.activateHazard({ ...dd, ...p, mode, dmg: dd.dmg * 0.62 });
      });
    });
  },

  updateHazards(dt) {
    const W = this.W;
    for (const h of this.hazards) {
      h.t += dt;
      if (h.mode === 'visual') {
        if (h.follow) {
          const targetX = clamp(this.ragdoll.center().x + (h.offX || 0), 56, W - 56);
          h.x = lerp(h.x, targetX, 0.09);
          h.y = lerp(h.y, h.followY ?? h.y, 0.08);
        }
        if (h.t >= (h.ttl ?? h.dur + 0.2)) h.dead = true;
        continue;
      }
      if (h.mode === 'nova') {
        if (h.t >= h.dur) {
          this.explode(h.x, h.y, { r: h.def.exR || 275, force: h.def.exF || 2300, dmg: h.def.dmg || 60, color: '#ffe066', flash: 0.7, shake: 30 });
          this.spawnBurst(h.x, h.y, { colors: ['#ffe066', '#fff', '#ffb21c', '#ff7a1a'], count: 28, speed: 720, life: 0.9, size: 6, gravity: 300 });
          h.dead = true;
        }
        continue;
      }
      // continuous hazard
      const c = this.ragdoll.center();
      if (h.mode === 'laser') h.x = lerp(h.x, clamp(c.x, 34, W - 34), 0.11);
      h.tick -= dt;
      if (h.tick <= 0 && h.t <= h.dur - 0.02) {
        h.tick += h.tickInterval;
        if (h.mode === 'laser') {
          if (Math.abs(c.x - h.x) < 140) this.addDamageHit(h.rawTick, h.x, clamp(c.y, 140, this.floorY - 30), { source: 'laser', impact: 500 });
        } else if (h.mode === 'quake') {
          for (const p of this.ragdoll.parts) { p.px -= rand(-380, 380) * DT; p.py -= -rand(620, 980) * DT; }
          this.spawnBurst(rand(40, W - 40), this.floorY - 10, { colors: ['#b7a58c', '#6b6258', '#ffd34d'], count: 12, speed: 420, life: 0.5, size: 4, gravity: 900 });
          this.shake = Math.max(this.shake, 11); this.sfx('rumble');
          this.addDamageHit(h.rawTick, clamp(c.x, 30, W - 30), clamp(c.y - 20, 120, this.floorY - 30), { source: 'quake', impact: 600 });
        } else {
          const dmgX = clamp(c.x + (h.mode === 'magnet' || h.mode === 'bubbles' ? rand(-20, 20) : 0), 28, W - 28);
          this.addDamageHit(h.rawTick, dmgX, clamp(c.y - 24, 120, this.floorY - 30), { source: h.mode, impact: 500 });
          if (h.mode === 'bubbles') { const p = { x: dmgX + rand(-30, 30), y: clamp(c.y - rand(0, 60), 120, this.floorY - 40) }; this.addParticle({ type: 'bubble', x: p.x, y: p.y, vx: 0, vy: -30, life: 0.28, size: 26, color: '#9ee8ff', gravity: 0 }); this.sfx('bubble'); }
          if (h.mode === 'blackhole') this.shake = Math.max(this.shake, 4);
        }
      }
      if (h.t >= h.dur) {
        if (h.mode === 'blackhole') {
          this.explode(h.x, h.y, { r: (h.radius || 230) * 0.74, force: (h.force || 2800) * 0.9, dmg: h.finalDmg || 0, color: '#a78bfa', flash: 0.42, shake: 17 });
        } else if (h.mode === 'bubbles') {
          const c2 = this.ragdoll.center();
          for (let i = 0; i < 5; i++) this.addParticle({ type: 'bubble', x: c2.x + rand(-35, 35), y: c2.y + rand(-35, 35), vx: rand(-30, 30), vy: rand(-40, 10), life: 0.35, size: rand(14, 26), color: '#9ee8ff', gravity: 0 });
          this.explode(c2.x, c2.y, { r: 92, force: 900, dmg: (h.def.dmg || 35) * 0.3, color: '#9ee8ff', small: true });
        } else if (h.mode === 'magnet') {
          this.spawnRing(h.x, h.anchorY, '#ffd34d', 60); this.sfx('pop');
        }
        h.dead = true;
      }
    }
    if (this.hazards.some(h => h.dead)) this.hazards = this.hazards.filter(h => !h.dead);
  },

  applyHazardForces(dt) {
    const P = this.ragdoll.parts;
    for (const h of this.hazards) {
      const mode = h.mode;
      if (mode === 'tornado' || mode === 'sharknado') {
        const cx = h.x, cy = h.y; const R = h.radius * 1.08; const s = h.data.dir;
        for (const p of P) {
          if (p.i === this.ragdoll.grabIndex) continue;
          const dx = p.x - cx, dy = (p.y - cy) * 0.82; const d = Math.hypot(dx, dy) || 1; if (d > R) continue;
          const f = clamp(1 - d / R, 0, 1); const ux = dx / d, uy = dy / d; const tx = -uy * s, ty = ux * s;
          const k = h.force * (0.35 + f);
          const ax = (tx * 0.95 - ux * 0.3) * k;
          const ay = ty * 0.45 * k - h.force * (1.55 + 0.65 * f) + ux * 0;
          p.px -= ax * dt * dt; p.py -= ay * dt * dt;
        }
      } else if (mode === 'spin') {
        const cx = h.x, cy = h.y; const R = h.radius * 2.1; const s = h.data.dir;
        for (const p of P) {
          if (p.i === this.ragdoll.grabIndex) continue;
          const dx = p.x - cx, dy = p.y - cy; const d = Math.hypot(dx, dy) || 1; if (d > R) continue;
          const f = clamp(1 - d / R, 0, 1); const ux = dx / d, uy = dy / d; const tx = -uy * s, ty = ux * s;
          const k = h.force * (0.4 + f);
          const ax = tx * 1.05 * k - ux * h.force * 0.42;
          const ay = ty * 0.75 * k - h.force * (0.52 + 0.55 * f);
          p.px -= ax * dt * dt; p.py -= ay * dt * dt;
        }
      } else if (mode === 'magnet' || mode === 'bubbles') {
        const ax0 = h.x, ay0 = h.anchorY; const bubbles = mode === 'bubbles';
        for (const p of P) {
          if (p.i === this.ragdoll.grabIndex) continue;
          let dx = ax0 - p.x, dy = ay0 - p.y; const d = Math.hypot(dx, dy) || 1;
          const pull = bubbles ? 0.55 : 1.0;
          const f = clamp(d / 170, 0.25, 1.15);
          const ux = dx / d, uy = dy / d; const tx = -uy * (bubbles ? 0.12 : 0.32), ty = ux * (bubbles ? 0.12 : 0.32);
          const a = h.force * f * pull;
          p.px -= (ux * a + tx * h.force * 0.4) * dt * dt;
          p.py -= (uy * a + ty * h.force * 0.4 - (bubbles ? 0 : 0)) * dt * dt;
          if (d < 76) { p.px += (p.x - p.px) * 0.1; p.py += (p.y - p.py) * 0.1; }
        }
      } else if (mode === 'blackhole') {
        const cx = h.x, cy = h.y; const R = h.radius * 2.0;
        for (const p of P) {
          if (p.i === this.ragdoll.grabIndex) continue;
          const dx = cx - p.x, dy = cy - p.y; const d = Math.hypot(dx, dy) || 1; if (d > R) continue;
          const f = clamp(1 - d / R, 0.2, 1); const ux = dx / d, uy = dy / d; const tx = -uy * 0.65, ty = ux * 0.65;
          const a = h.force * f;
          p.px -= (ux * a + tx * a * 0.62) * dt * dt;
          p.py -= (uy * a + ty * a * 0.62) * dt * dt;
          if (d < 64) { p.px += (p.x - p.px) * 0.14; p.py += (p.y - p.py) * 0.14; }
        }
      } else if (mode === 'fan') {
        const dirX = h.data.dir;
        for (const p of P) {
          if (p.i === this.ragdoll.grabIndex) continue;
          const gust = 0.82 + 0.18 * Math.sin(this.time * 7 + p.y * 0.018);
          const ax = dirX * h.force * gust;
          const ay = -h.force * 0.2 * (0.55 + 0.45 * Math.sin(this.time * 5.2 + p.x * 0.02)) + Math.sin(this.time * 9 + p.y * 0.03) * h.force * 0.12;
          p.px -= ax * dt * dt; p.py -= ay * dt * dt;
        }
      } else if (mode === 'laser') {
        for (const p of P) {
          if (p.i === this.ragdoll.grabIndex) continue;
          const dx = p.x - h.x; if (Math.abs(dx) > 52) continue;
          const f = clamp(1 - Math.abs(dx) / 52, 0, 1);
          const ax = -dx * 26 * f + rand(-1, 1) * h.force * 0.8;
          const ay = h.force * (1.2 + f * 1.1);
          p.px -= ax * dt * dt; p.py -= ay * dt * dt;
        }
      }
    }
  },

  strikeAt(x, y, raw, force, color) {
    const W = this.W, floorY = this.floorY;
    // jagged bolt visual
    const pts = [{ x: x + rand(-28, 28), y: 40 }];
    const segs = 5; for (let i = 1; i <= segs; i++) { pts.push({ x: lerp(pts[0].x, x, i / segs) + (i < segs ? rand(-20, 20) : 0), y: lerp(40, y, i / segs) }); }
    this.bolts.push({ pts, life: 0.2, max: 0.2, color: color || '#ffe066', x, y });
    this.flash.a = Math.max(this.flash.a, 0.24); this.flash.color = '#fff3b0';
    this.shake = Math.max(this.shake, 9);
    this.spawnRing(x, y, color || '#ffe066', 56);
    this.spawnBurst(x, y, { colors: [color || '#ffe066', '#fff', '#ffb21c'], count: 14, speed: 420, life: 0.45, size: 4.5, gravity: 500 });
    this.sfx('zap');
    if (this.ragdoll.state === 'idle') { this.ragdoll.wake(); this.hooks.onWake?.(); }
    for (const p of this.ragdoll.parts) {
      if (p.i === this.ragdoll.grabIndex) continue;
      const dx = p.x - x, dy = p.y - y; const d = Math.hypot(dx, dy); const reach = 105 + p.r;
      if (d < reach) { const f = clamp(1 - d / reach, 0.2, 1); p.px -= (dx / (d || 1) * force * 0.5 * f) * DT; p.py -= (force * 0.55 * f + dy / (d || 1) * force * 0.25 * f) * DT; }
    }
    this.addDamageHit(raw, clamp(x, 24, W - 24), clamp(y - 16, 110, floorY - 26), { source: 'lightning', impact: 800 });
  },

  // ═══════════════════════════ FX ═══════════════════════════
  addParticle(p) {
    if (this.particles.length > 520) this.particles.splice(0, 24);
    this.particles.push({ x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: 0, life: 0.5, age: 0, size: 4, color: '#fff', rot: 0, vr: 0, delay: 0, type: 'spark', ...p });
  },
  spawnBurst(x, y, o = {}) {
    const colors = o.colors || ['#fff']; const n = o.count || 8;
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rand(-(o.spread ?? 0.6), o.spread ?? 0.6) : rand(0, Math.PI * 2);
      const sp = rand((o.speed || 250) * 0.35, o.speed || 250);
      this.addParticle({ type: o.type || 'spark', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), gravity: o.gravity ?? 600, drag: o.drag ?? 1.1, life: rand((o.life || 0.5) * 0.6, o.life || 0.5), size: rand((o.size || 4) * 0.6, o.size || 4), color: colors[Math.floor(rand(0, colors.length))], rot: rand(0, 6), vr: rand(-10, 10) });
    }
  },
  spawnDust(x, y, count = 5) {
    for (let i = 0; i < count; i++) this.addParticle({ type: 'smoke', x: clamp(x + rand(-14, 14), 10, this.W - 10), y: y - rand(0, 8), vx: rand(-90, 90), vy: -rand(10, 85), gravity: -30, drag: 1.9, life: rand(0.45, 0.9), size: rand(5, 11), color: Math.random() < 0.3 ? '#ffd34d' : '#c9c3b8', rot: 0, vr: 0 });
  },
  spawnRing(x, y, color, size) { this.addParticle({ type: 'ring', x, y, vx: 0, vy: 0, life: 0.36, size, color }); },
  spawnFloater(text, x, y, o = {}) {
    this.floaters.push({ text, x, y, age: 0, life: o.life || 0.95, vy: o.ko ? -18 : -66, delay: o.delay || 0, ...o });
    if (this.floaters.length > 60) this.floaters.splice(0, 10);
  },
  addCoinFlies(x, y, count, value = 1) {
    for (let i = 0; i < count; i++) {
      this.coinFlies.push({ sx: x + rand(-16, 16), sy: y + rand(-12, 12), x, y, t: -i * 0.035, delay: rand(0.08, 0.2), dur: rand(0.5, 0.78), rot: rand(0, 6), vr: rand(-7, 7) });
      if (this.coinFlies.length > 90) this.coinFlies.shift();
    }
  },
  spawnExplosionFx(x, y, r, color, small = false) {
    const ringLife = small ? 0.28 : 0.42;
    this.addParticle({ type: 'ring', x, y, life: ringLife, size: r, color });
    this.addParticle({ type: 'ring', x, y, life: ringLife * 0.8, size: r * 0.62, color: '#fff7d6', delay: 0.04 });
    this.addParticle({ type: 'glow', x, y, life: small ? 0.2 : 0.32, size: r * 0.85, color });
    if (small && r < 80) return;
    const col = [color, '#fff3c4', '#ffd34d', '#ff7a1a', '#ffffff'];
    const sparks = clamp(Math.round(r / 6), 10, 34);
    for (let i = 0; i < sparks; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(160, 380 + r * 1.8);
      this.addParticle({ type: i % 4 === 0 ? 'star' : 'spark', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 110, gravity: 700, drag: 1.25, life: rand(0.35, 0.8), size: rand(3.5, 7.5), color: col[Math.floor(rand(0, col.length))], rot: rand(0, 6), vr: rand(-12, 12) });
    }
    const smokeN = clamp(Math.round(r / 24), 3, 11);
    for (let i = 0; i < smokeN; i++) {
      const a = rand(0, Math.PI * 2), d = rand(0, r * 0.35);
      this.addParticle({ type: 'smoke', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * rand(20, 90), vy: -rand(25, 100), gravity: -35, drag: 1.3, life: rand(0.8, 1.5), size: rand(16, 16 + r * 0.12), color: i % 3 === 0 ? '#5a5048' : '#343846', rot: 0, vr: 0 });
    }
  },

  updateFx(dt) {
    // particles
    for (const p of this.particles) {
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.gravity * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.rot += p.vr * dt;
    }
    if (this.particles.some(p => p.age >= p.life)) this.particles = this.particles.filter(p => p.age < p.life);
    // floaters
    for (const f of this.floaters) {
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.age += dt; f.y += f.vy * dt; f.vy *= Math.exp(-2.4 * dt); f.x += Math.sin(f.age * 9) * 12 * dt;
    }
    if (this.floaters.some(f => f.age >= f.life)) this.floaters = this.floaters.filter(f => f.age < f.life);
    // coins flying to HUD
    const target = this.hooks.coinTarget?.() || { x: this.W - 70, y: 48 };
    for (const c of this.coinFlies) {
      c.t += dt;
      if (c.t < c.delay) { c.x = c.sx; c.y = c.sy + Math.sin(c.t * 8) * 4; continue; }
      const u = clamp((c.t - c.delay) / c.dur, 0, 1); const e = u * u * (3 - 2 * u);
      c.x = lerp(c.sx, target.x, e); c.y = lerp(c.sy, target.y, e) - Math.sin(u * Math.PI) * 58; c.rot += c.vr * dt;
    }
    if (this.coinFlies.some(c => c.t >= c.delay + c.dur)) this.coinFlies = this.coinFlies.filter(c => c.t < c.delay + c.dur);
    // decals, bolts, slashes
    for (const d of this.decals) d.age += dt;
    if (this.decals.some(d => d.age >= d.life)) this.decals = this.decals.filter(d => d.age < d.life);
    for (const b of this.bolts) b.life -= dt; if (this.bolts.some(b => b.life <= 0)) this.bolts = this.bolts.filter(b => b.life > 0);
    for (const s of this.slashes) s.life -= dt; if (this.slashes.some(s => s.life <= 0)) this.slashes = this.slashes.filter(s => s.life > 0);
  },
};
