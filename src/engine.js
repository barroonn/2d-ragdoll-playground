// Core game simulation: scoring, objects, ragdoll collisions, flinging, particles.
import { Ragdoll, clamp, lerp, rand } from './physics.js';
import * as S from './state.js';
import { hazardMethods } from './hazards.js';

const STEP_DT = 1 / 60;

export class GameEngine {
  constructor() {
    this.W = 480; this.H = 860; this.floorY = 660;
    this.ragdoll = new Ragdoll();
    this.ragdoll.reset(240, this.floorY);
    this.ragdollDef = S.ragdollDef();
    this.arena = S.arenaDef();
    this.entities = [];
    this.hazards = [];
    this.timers = [];
    this.particles = [];
    this.floaters = [];
    this.coinFlies = [];
    this.decals = [];
    this.bolts = [];
    this.slashes = [];
    this.pad = null;
    this.padHitCd = 0;
    this.smashCd = 0; this.flingCd = 0;
    this.combo = 0; this.comboTimer = 0;
    this.ko = false; this.koTimer = 0;
    this.status = { ice: 0, lowgrav: 0, midas: 0 };
    this.slowmoRT = 0; this.slowmoDur = 0; this.slowmoScale = 1;
    this.shake = 0; this.flash = { a: 0, color: '#ffffff' };
    this.partCd = new Array(16).fill(0);
    this.wallCd = new Array(16).fill(0);
    this._floorHandledStep = new Set();
    this.timeSinceHit = 0;
    this.time = 0; this.sideFlip = false;
    this.hooks = {};
    this.sfxAt = {};
  }

  setHooks(h) { this.hooks = h || {}; }
  setRagdoll(def) { this.ragdollDef = def; this.doRespawn(false, true); }
  setArena(def) { this.arena = def; this.doRespawn(false, true); }

  resize(W, H, floorY) {
    const oldFloor = this.floorY, oldW = this.W;
    this.W = W; this.H = H; this.floorY = floorY;
    if (oldFloor !== floorY || oldW !== W) {
      this.ragdoll.reset(W * 0.5, floorY);
      this.entities = []; this.hazards = []; this.timers = []; this.pad = null;
      this.status = { ice: 0, lowgrav: 0, midas: 0 }; this.ko = false; this.koTimer = 0; this.combo = 0; this.comboTimer = 0;
    }
  }

  sfx(name, opts) {
    const now = performance.now();
    const gap = name === 'coin' ? 45 : name === 'hit' ? 55 : name === 'explode' ? 75 : 0;
    if (gap && this.sfxAt[name] && now - this.sfxAt[name] < gap) return;
    this.sfxAt[name] = now;
    this.hooks.sound?.(name, opts);
  }
  haptic(ms) { this.hooks.haptic?.(ms); }
  requestSlowmo(durReal, scale) {
    if (this.slowmoRT <= 0.05 || scale < this.slowmoScale) { this.slowmoScale = scale; this.slowmoDur = durReal; }
    this.slowmoRT = Math.max(this.slowmoRT, durReal);
  }
  updateReal(dtReal) {
    if (this.slowmoRT > 0) {
      this.slowmoRT = Math.max(0, this.slowmoRT - dtReal);
      if (this.slowmoRT <= 0) { this.slowmoScale = 1; this.slowmoDur = 0; }
    }
    this.shake *= Math.pow(0.001, dtReal);
    if (this.shake < 0.05) this.shake = 0;
    this.flash.a = Math.max(0, this.flash.a - dtReal * 2.2);
  }
  get timeScale() { return this.slowmoRT > 0 ? this.slowmoScale : 1; }

  getBuffs() {
    const out = [];
    if (this.status.midas > 0) out.push({ id: 'midas', label: '2× COINS', t: this.status.midas, dur: 8, color: '#ffd34d', icon: 'ui_coin' });
    if (this.slowmoRT > 0) out.push({ id: 'slow', label: 'TIME WARP', t: this.slowmoRT, dur: this.slowmoDur || 4, color: '#7df9ff', icon: 'ui_clock' });
    if (this.status.lowgrav > 0) out.push({ id: 'lowgrav', label: 'LOW GRAVITY', t: this.status.lowgrav, dur: 5.5, color: '#a78bfa', icon: 'ui_arena_space' });
    if (this.status.ice > 0) out.push({ id: 'ice', label: 'SLIPPERY FLOOR', t: this.status.ice, dur: 7, color: '#7df9ff', icon: 'ui_arena_ice' });
    return out;
  }

  schedule(delay, fn) { this.timers.push({ t: delay, fn }); }

  // ───────────────────────────── main fixed step ─────────────────────────────
  step(dt = STEP_DT) {
    this.time += dt;
    this._floorHandledStep.clear();
    this.smashCd = Math.max(0, this.smashCd - dt);
    this.flingCd = Math.max(0, this.flingCd - dt);
    this.padHitCd = Math.max(0, this.padHitCd - dt);
    for (let i = 0; i < this.partCd.length; i++) { this.partCd[i] = Math.max(0, this.partCd[i] - dt); this.wallCd[i] = Math.max(0, this.wallCd[i] - dt); }
    for (const k of ['ice', 'lowgrav', 'midas']) this.status[k] = Math.max(0, this.status[k] - dt);
    this.timeSinceHit += dt;

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.comboTimer = 0; if (this.combo > 0) { this.combo = 0; this.hooks.onCombo?.(0); } }
    }
    if (this.pad) { this.pad.t -= dt; if (this.pad.t <= 0) { this.pad = null; this.spawnRing(this.ragdoll.center().x, this.floorY - 8, '#7df9ff', 30); } }

    // scheduled events
    if (this.timers.length) {
      const due = [];
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const tm = this.timers[i]; tm.t -= dt;
        if (tm.t <= 0) { this.timers.splice(i, 1); due.push(tm); }
      }
      due.sort((a, b) => a.t - b.t);
      for (const tm of due) { if (!this.ko) tm.fn(); }
    }

    if (this.ko) {
      this.koTimer -= dt;
      if (this.koTimer <= 0) { this.doRespawn(false); return; }
    }

    this.applyHazardForces(dt);
    this.updateHazards(dt);

    // health trickle after a calm stretch
    if (!this.ko && this.ragdoll.state === 'active' && this.timeSinceHit > 3.4 && this.ragdoll.hp < this.ragdoll.maxHp) {
      this.ragdoll.hp = Math.min(this.ragdoll.maxHp, this.ragdoll.hp + 10 * dt);
      this.ragdoll.bandages = clamp(Math.ceil((1 - this.ragdoll.hp / 100) * 4), 0, 4);
    }

    this.ragdoll.step(dt, this._env());
    this.updateEntities(dt);
    this.updateFx(dt);
  }

  _env() {
    const mods = this.arena.mods;
    const ice = this.status.ice > 0;
    const lowg = this.status.lowgrav > 0;
    return {
      gravity: 2000 * mods.gravity * (lowg ? 0.3 : 1),
      wind: (mods.wind || 0) * (0.7 + 0.3 * Math.sin(this.time * 0.7)),
      floorY: this.floorY, left: 8, right: this.W - 8,
      bounce: mods.bounce,
      friction: ice ? 0.015 : mods.friction,
      floorProps: (x) => {
        const f = ice ? 0.015 : mods.friction;
        if (this.pad && Math.abs(x - this.pad.x) < this.pad.w * 0.5) return { bounce: 0.9, boost: 1080, pad: this.pad };
        return { bounce: mods.bounce, friction: f };
      },
      onFloor: (p, impact, vx, pad, final) => this._onFloor(p, impact, vx, pad, final),
      onWall: (p, speed, final) => this._onWall(p, speed, final),
    };
  }

  _onFloor(p, impact, vxRaw, pad, final) {
    // NOTE: the physics solver reports contacts during its last resolve pass (final=false), not
    // only in the trailing pass, so we accept them here and de-duplicate per step/part instead.
    if (this.ko) return;
    if (pad) {
      if (impact > 80 && this.padHitCd <= 0) {
        this.padHitCd = 0.22;
        this.spawnRing(p.x, this.floorY - 8, '#7df9ff', 28);
        this.spawnDust(p.x, this.floorY, 3);
        this.sfx('boing');
        const raw = Math.max(2, pad.def.dmg * 0.27);
        this.addDamageHit(raw, p.x, p.y - 18, { source: 'pad', impact });
      }
      return;
    }
    if (impact < 360) return;
    if (this._floorHandledStep.has(p.i)) return;
    this._floorHandledStep.add(p.i);
    if (this.partCd[p.i] > 0) return;
    this.partCd[p.i] = 0.24;
    const raw = clamp((impact - 350) * 0.052, 2, 46);
    this.spawnDust(p.x, this.floorY, clamp(Math.round(impact / 180), 2, 9));
    this.sfx('thud', { v: clamp(impact / 1500, 0.2, 1) });
    this.addDamageHit(raw, p.x, p.y - 22, { source: 'floor', impact });
  }

  _onWall(p, speed, final) {
    if (this.ko || speed < 850) return;
    if (this.wallCd[p.i] > 0) return;
    this.wallCd[p.i] = 0.3;
    const raw = clamp((speed - 850) * 0.04 + 2, 2, 24);
    this.spawnBurst(p.x, p.y, { colors: ['#fff3c4', '#ffd34d'], count: 6, speed: 220, life: 0.35, size: 3, gravity: 500 });
    this.sfx('thud', { v: 0.7 });
    this.addDamageHit(raw, p.x, p.y - 12, { source: 'wall', impact: speed });
  }

  // ───────────────────────────── scoring & KO ─────────────────────────────
  addDamageHit(raw, x, y, opts = {}) {
    if (this.ko || raw <= 0) return 0;
    if (this.ragdoll.state === 'idle') this.ragdoll.wake();
    const crit = !opts.noCrit && Math.random() < S.critChance();
    const dmg = Math.max(1, Math.round(raw * S.damageMult() * (crit ? 2 : 1)));
    const r = this.ragdoll;
    r.hp = Math.max(0, r.hp - dmg);
    r.flash = 1;
    r.bandages = clamp(Math.ceil((1 - r.hp / 100) * 4), 0, 4);
    this.timeSinceHit = 0;

    this.combo += 1;
    this.comboTimer = S.comboWindow();
    const stats = S.state.data.stats;
    if (this.combo > (stats.maxCombo || 0)) S.bumpStat('maxCombo', this.combo - (stats.maxCombo || 0));
    this.hooks.onCombo?.(this.combo);

    const comboMult = 1 + Math.min(this.combo, 45) * 0.035;
    const midas = this.status.midas > 0 ? 2 : 1;
    const arenaMul = 1 + this.arena.coinBonus;
    const coins = Math.max(1, Math.round(dmg * comboMult * S.coinMult() * arenaMul * midas));
    S.grantCoins(coins, true);
    S.bumpStat('damageDealt', dmg);
    this.hooks.onCoins?.(coins, x, y, { crit, dmg });
    const ups = S.addXp(dmg * 0.8);
    if (ups.length) this.hooks.onLevelUps?.(ups);

    // visuals
    const px = clamp(x, 24, this.W - 24), py = clamp(y, 90, this.floorY - 20);
    this.spawnFloater(String(dmg), px + rand(-8, 8), py - 16, { crit });
    this.spawnFloater(`+${coins}`, px + rand(12, 26), py + 8, { coin: true, delay: 0.05 });
    this.spawnBurst(px, py, { colors: crit ? ['#ffe066', '#ff9f1c', '#fff'] : ['#ffffff', '#ffd34d', '#ff9f1c'], count: crit ? 12 : 6, speed: crit ? 360 : 250, life: 0.38, size: crit ? 4.5 : 3.2, gravity: 700 });
    if (crit) { this.spawnRing(px, py, '#ffd34d', 26); this.shake = Math.max(this.shake, 7); this.spawnFloater('CRIT!', px, py - 42, { critLabel: true }); }
    const nFly = clamp(1 + Math.floor(coins / 18), 1, 5);
    this.addCoinFlies(px, py, nFly, coins);
    this.sfx('hit', { crit, combo: this.combo, v: clamp(dmg / 40, 0.25, 1) });
    if (crit) this.sfx('crit');
    this.sfx('coin');
    this.haptic(crit ? 22 : 10);
    if (r.hp <= 0) this.triggerKO();
    return dmg;
  }

  triggerKO() {
    if (this.ko) return;
    this.ko = true; this.koTimer = 2.7;
    const d = S.state.data;
    const comboMult = 1 + Math.min(this.combo, 45) * 0.035;
    const midas = this.status.midas > 0 ? 2 : 1;
    const arenaMul = 1 + this.arena.coinBonus;
    const bonus = Math.max(1, Math.round((35 + d.level * 3 + this.combo * 3) * comboMult * S.coinMult() * arenaMul * midas));
    S.grantCoins(bonus, true);
    S.bumpStat('kos', 1);
    const ups = S.addXp(25);
    const info = { bonus, combo: this.combo, levelUps: ups };
    this.combo = 0; this.comboTimer = 0;
    this.hooks.onCombo?.(0);
    this.requestSlowmo(0.5, 0.35);
    this.shake = Math.max(this.shake, 15);
    const c = this.ragdoll.center();
    for (let i = 0; i < 26; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(220, 680);
      this.addParticle({ type: i % 3 === 0 ? 'star' : 'spark', x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, gravity: 900, drag: 1.2, life: rand(0.6, 1.1), size: rand(4, 8), color: ['#ffd34d', '#ff7a1a', '#ff4d6d', '#7df9ff', '#b388ff'][i % 5], rot: rand(0, 6), vr: rand(-8, 8) });
    }
    this.spawnRing(c.x, c.y, '#ffd34d', 110);
    this.spawnFloater('K.O.!', clamp(c.x, 90, this.W - 90), Math.max(170, c.y - 70), { ko: true });
    this.addCoinFlies(c.x, c.y, 8, bonus);
    this.sfx('ko');
    this.haptic(60);
    this.hooks.onKO?.(info);
    if (ups.length) this.hooks.onLevelUps?.(ups);
  }

  doRespawn(manual = false, silent = false) {
    this.entities = []; this.hazards = []; this.timers = [];
    this.bolts = []; this.slashes = [];
    this.pad = null; this.padHitCd = 0;
    this.status = { ice: 0, lowgrav: 0, midas: 0 };
    this.partCd.fill(0); this.wallCd.fill(0);
    this.ko = false; this.koTimer = 0;
    this.combo = 0; this.comboTimer = 0;
    this.smashCd = Math.min(this.smashCd, 0.25); this.flingCd = 0;
    this.ragdoll.reset(this.W * 0.5, this.floorY);
    this.ragdollDef = S.ragdollDef();
    this.arena = S.arenaDef();
    if (!silent) {
      this.hooks.onCombo?.(0);
      this.hooks.onRespawn?.({ manual });
      if (manual) { this.spawnRing(this.ragdoll.homeX, this.floorY - 100, '#7df9ff', 80); this.sfx('pop'); }
    }
  }

  // ───────────────────────────── fling controls ─────────────────────────────
  grabStart(x, y) {
    if (this.ko) return false;
    const idx = this.ragdoll.nearestPart(x, y, 76);
    if (idx < 0) return false;
    if (this.ragdoll.state === 'idle') { this.ragdoll.wake(); this.hooks.onWake?.(); }
    this.ragdoll.grabIndex = idx;
    this.ragdoll.grabTarget.x = x; this.ragdoll.grabTarget.y = y;
    this._ptr = [{ x, y, t: performance.now() }];
    this.hooks.onGrab?.(true);
    this.sfx('grab');
    return true;
  }
  grabMove(x, y) {
    if (this.ragdoll.grabIndex < 0) return;
    const cx = clamp(x, 26, this.W - 26), cy = clamp(y, 70, this.floorY - 12);
    this.ragdoll.grabTarget.x = cx; this.ragdoll.grabTarget.y = cy;
    const now = performance.now(), h = this._ptr || (this._ptr = []);
    h.push({ x: cx, y: cy, t: now });
    while (h.length > 2 && now - h[0].t > 200) h.shift();
  }
  grabEnd() {
    const idx = this.ragdoll.grabIndex; if (idx < 0) return;
    let v = this.ragdoll.velocity(idx);
    // A very fast flick can deliver its last pointermove and the pointerup in the same frame, so the
    // physics never sees the final jump. Fall back to the pointer's own recent travel in that case.
    const h = this._ptr || [], now = performance.now(), last = h[h.length - 1];
    if (last && now - last.t < 70) {
      let ref = null;
      for (let i = h.length - 2; i >= 0; i--) { ref = h[i]; if (last.t - ref.t >= 40) break; }
      if (ref) {
        const dtp = Math.max(0.01, (last.t - ref.t + (now - last.t)) / 1000);
        let pvx = (last.x - ref.x) / dtp, pvy = (last.y - ref.y) / dtp;
        let ps = Math.hypot(pvx, pvy);
        const sp0 = Math.hypot(v.vx, v.vy);
        if (ps > 430 && ps > sp0 * 1.35) {
          const cap = Math.min(ps, 3200), k = cap / ps;
          pvx *= k; pvy *= k; ps = cap;
          this.ragdoll.addVelocity(pvx * 0.94 - v.vx, pvy * 0.94 - v.vy, (pvx >= 0 ? 1 : -1) * ps * 0.0006);
          v = { vx: pvx * 0.94, vy: pvy * 0.94 };
        }
      }
    }
    this.ragdoll.grabIndex = -1;
    this.hooks.onGrab?.(false);
    const fling = S.flingMult() - 1;
    if (fling > 0) this.ragdoll.addVelocity(v.vx * fling, v.vy * fling);
    const sp = Math.hypot(v.vx, v.vy);
    if (sp > 430 && !this.ko) {
      S.recordFling(sp);
      this.hooks.onFling?.({ power: sp, mega: false });
      this.sfx('whoosh', { v: clamp(sp / 1800, 0.3, 1) });
    }
  }
  megaFling() {
    if (this.ko || this.flingCd > 0) return false;
    if (this.ragdoll.state === 'idle') { this.ragdoll.wake(); this.hooks.onWake?.(); }
    const fm = S.flingMult();
    const c = this.ragdoll.center();
    const dx = this.W * 0.5 - c.x;
    let vx = clamp(dx * 2.0, -820, 820) + rand(-160, 160);
    if (Math.abs(vx) < 360) vx = (Math.random() < 0.5 ? -1 : 1) * rand(420, 760);
    const vy = -1680 * fm;
    const ang = (vx > 0 ? -1 : 1) * rand(0.9, 1.7);
    this.ragdoll.addVelocity(vx, vy, ang);
    this.flingCd = 3.2;
    const sp = Math.hypot(vx, vy);
    S.recordFling(sp);
    this.timeSinceHit = Math.min(this.timeSinceHit, 1.5);
    this.shake = Math.max(this.shake, 9);
    this.spawnRing(c.x, this.floorY - 14, '#ffd34d', 72);
    this.spawnDust(c.x, this.floorY, 12);
    for (let i = 0; i < 10; i++) this.addParticle({ type: 'spark', x: c.x + rand(-30, 30), y: c.y + rand(20, 90), vx: rand(-120, 120), vy: rand(100, 420), gravity: 600, drag: 1, life: rand(0.3, 0.6), size: rand(3, 5), color: '#ffd34d', rot: 0, vr: 0 });
    this.sfx('whoosh', { v: 1 });
    this.sfx('rocket');
    this.haptic(22);
    this.hooks.onFling?.({ power: sp, mega: true });
    return true;
  }

  // ───────────────────────────── object usage ─────────────────────────────
  useObject(def) {
    if (this.ko || this.smashCd > 0) return false;
    this.smashCd = S.smashCooldown();
    S.bumpStat('objectsUsed', 1);
    if (def.kind === 'hazard') { this.activateHazard(def); }
    else { this.spawnObject(def); }
    return true;
  }

  aimPoint() {
    if (this.ragdoll.state === 'idle') return { x: this.ragdoll.homeX, y: this.floorY - 150 };
    const c = this.ragdoll.center();
    const v = this.ragdoll.velocity(2);
    return { x: c.x + clamp(v.vx * 0.06, -70, 70), y: c.y + clamp(v.vy * 0.04, -50, 50) };
  }

  mkEntity(def, props) {
    return {
      def, icon: props.icon || def.visualId || def.id, kind: def.kind,
      x: 0, y: 0, vx: 0, vy: 0, r: 20, size: def.size || 60, rest: def.rest ?? 0.35,
      grav: def.grav ?? 0.4, life: 5.5, age: 0, rot: 0, vrot: 0, hitCd: 0, dead: false, entered: false,
      ...props,
    };
  }

  spawnObject(def) {
    const target = this.aimPoint();
    const c = this.ragdoll.center();
    let side;
    if (c.x < this.W * 0.38) side = 'right';
    else if (c.x > this.W * 0.62) side = 'left';
    else { this.sideFlip = !this.sideFlip; side = this.sideFlip ? 'right' : 'left'; }
    const dir = side === 'left' ? 1 : -1;
    const size = def.size || 64;
    const gScale = def.grav ?? 0.4;
    const kind = def.kind;

    if (kind === 'projectile') {
      const sx = dir > 0 ? -size * 0.8 : this.W + size * 0.8;
      const sy = clamp(target.y - 42 - Math.random() * 46, 120, this.floorY - 100);
      const dx = target.x + rand(-16, 16) - sx, dy = target.y - sy;
      const t = Math.max(0.18, Math.abs(dx) / def.speed);
      const g = 2000 * gScale;
      const vx = dx / t; const vy = dy / t - 0.5 * g * t;
      const spin = def.spin ? def.spin * dir : (Math.random() < 0.5 ? -1 : 1) * rand(2, 5);
      this.entities.push(this.mkEntity(def, { kind: 'projectile', x: sx, y: sy, vx, vy, r: size * 0.34, size, rest: def.rest ?? 0.35, grav: gScale, life: 5.5, rot: rand(-0.3, 0.3), vrot: spin }));
      this.sfx('throw', { heavy: (def.mass || 1) > 3 });
    } else if (kind === 'drop') {
      const sx = clamp(target.x + rand(-28, 28), 52, this.W - 52);
      const sy = -size * 0.65 - rand(10, 60);
      this.entities.push(this.mkEntity(def, { kind: 'drop', x: sx, y: sy, vx: rand(-35, 35), vy: 130, r: size * 0.34, size, rest: def.rest ?? 0.3, grav: gScale, life: 6, rot: rand(-0.25, 0.25), vrot: rand(-2.5, 2.5) }));
      this.sfx('drop', { heavy: (def.mass || 2) > 5 });
    } else if (kind === 'explosive') {
      const sx = dir > 0 ? -size * 0.9 : this.W + size * 0.9;
      const sy = clamp(target.y - 90 - rand(0, 50), 140, this.floorY - 140);
      const T = 0.92 + Math.random() * 0.1 + Math.min(0.3, size / 450) + (def.id === 'nuke' ? 0.22 : 0);
      const dx = target.x + rand(-18, 18) - sx, dy = target.y - sy;
      const g = 2000 * gScale;
      const vx = dx / T; const vy = dy / T - 0.5 * g * T;
      this.entities.push(this.mkEntity(def, { kind: 'explosive', x: sx, y: sy, vx, vy, r: size * 0.34, size, rest: def.rest ?? 0.25, grav: gScale, life: 3.4, fuse: T + 0.28, rot: 0, vrot: dir * rand(2.5, 5) }));
      this.sfx('throw', { heavy: true });
    } else if (kind === 'vehicle') {
      const sx = dir > 0 ? -size * 0.62 : this.W + size * 0.62;
      const baseY = this.floorY - size * 0.36;
      const life = (this.W + size * 1.5) / def.speed + 1.6;
      this.entities.push(this.mkEntity(def, { kind: 'vehicle', x: sx, y: baseY, baseY, vx: dir * def.speed, vy: 0, r: size * 0.38, size, mass: def.mass ?? 4, life, rot: 0, vrot: def.spin ? -dir * Math.abs(def.spin) : 0, dir }));
      this.sfx('engine', { heavy: (def.mass || 4) > 8 });
    } else if (kind === 'creature') {
      const r = size * 0.36;
      if (def.fly) {
        const sx = dir > 0 ? -size * 0.6 : this.W + size * 0.6;
        const baseY = clamp(target.y - 190, 150, 330);
        this.entities.push(this.mkEntity(def, { kind: 'creature', x: sx, y: baseY, baseY, vx: dir * def.speed, vy: 0, r: size * 0.36, size, mass: def.mass ?? 6, life: 6.5, rot: 0, dir, fireLeft: def.fireballs || 0, fireT: 0.55, hovering: false }));
        this.sfx('roar');
      } else {
        const baseY = this.floorY - r * 0.92;
        const sx = dir > 0 ? -size * 0.62 : this.W + size * 0.62;
        this.entities.push(this.mkEntity(def, { kind: 'creature', x: sx, y: baseY, baseY, vx: dir * def.speed, vy: 0, r, size, mass: def.mass ?? 4, life: (this.W + size * 1.5) / def.speed + 1.5, rot: 0, dir, hopY: 0, hopV: def.hop || 0 }));
        this.sfx('roar', { small: (def.mass || 2) < 3 });
      }
    }
  }

  _envDummy() { return null; }
}

// Attach hazard & entity update methods defined in hazards.js
Object.assign(GameEngine.prototype, hazardMethods);
