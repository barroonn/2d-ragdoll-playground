// Canvas orchestration: assets, resize, layered scene composition.
import { EMOJI_FILES } from './emoji-list.js';
import { drawRagdoll } from './draw-actors.js';
import { clamp, lerp } from './physics.js';
import { paintArenaBg, TAU, rgba, rr, glow } from './arenas.js';
import * as FX from './render-fx.js';

const W = 480;
const FONT = "'Lilita One', 'Arial Black', 'Trebuchet MS', sans-serif";

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.images = {};
    this.loaded = 0; this.total = EMOJI_FILES.length + 2; this.ready = false;
    this.cssW = 390; this.cssH = 844; this.dpr = 1; this.scalePx = 1;
    this.H = 1000; this.floorY = 780;
    this.bg = null; this.bgKey = ''; this.bgScale = 1;
    this.trail = [];
    this.lastT = performance.now();
  }

  load(onProgress) {
    const names = [...new Set([...EMOJI_FILES, 'ui_heart', 'ui_coin'])];
    this.total = names.length;
    return Promise.all(names.map(name => new Promise(resolve => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { this.loaded++; onProgress?.(this.loaded / this.total); resolve(); };
      im.onerror = () => { this.loaded++; onProgress?.(this.loaded / this.total); resolve(); };
      im.src = `assets/emoji/${name}.svg`;
      this.images[name] = im;
    }))).then(() => { this.ready = true; return true; });
  }

  resize(cssW, cssH, floorY) {
    this.cssW = cssW; this.cssH = cssH;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(cssW * this.dpr), bh = Math.round(cssH * this.dpr);
    if (this.canvas.width !== bw || this.canvas.height !== bh) { this.canvas.width = bw; this.canvas.height = bh; }
    this.scalePx = (cssW / W) * this.dpr;
    this.H = cssH * W / cssW;
    this.floorY = floorY;
  }

  ensureBg(arena) {
    const key = `${arena.id}|${Math.round(this.floorY)}|${Math.round(this.H)}`;
    if (this.bg && this.bgKey === key) return;
    this.bgScale = Math.max(1, Math.min(2, this.dpr));
    this.bg = paintArenaBg(arena.id, W, this.H, this.floorY, this.bgScale);
    this.bgKey = key;
  }

  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const k = W / r.width;
    return { x: (clientX - r.left) * k, y: (clientY - r.top) * k };
  }

  draw(engine, dtReal) {
    const ctx = this.ctx, fy = engine.floorY, now = performance.now(), t = engine.time;
    const arena = engine.arena;
    this.ensureBg(arena);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // clear (letterbox bleed)
    ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // camera shake (screen shake + earthquake rumble)
    let sh = engine.shake;
    let quake = 0;
    for (const h of engine.hazards) if (h.mode === 'quake' && !h.dead) quake = Math.max(quake, 1);
    const ts = now / 1000;
    const ox = sh ? (Math.sin(ts * 96) * 0.55 + Math.sin(ts * 61 + 1.3) * 0.35) * sh * 0.5 : 0;
    const oy = sh ? (Math.cos(ts * 84 + 0.7) + Math.sin(ts * 49) * 0.5) * sh * 0.42 : 0;
    const qx = quake ? Math.sin(ts * 72) * 5 * quake : 0, qy = quake ? Math.cos(ts * 91) * 7 * quake : 0;
    ctx.setTransform(this.scalePx, 0, 0, this.scalePx, (ox + qx) * this.scalePx, (oy + qy) * this.scalePx);

    // 1. arena backdrop
    if (this.bg) ctx.drawImage(this.bg, 0, 0, W, this.H);
    else { ctx.fillStyle = '#141a30'; ctx.fillRect(0, 0, W, this.H); }

    // 2. ambient particles + ground effects
    FX.drawAmbient(ctx, engine, t, dtReal);
    FX.drawArenaGroundFx(ctx, engine, t);

    // 3. hazards behind actors
    FX.drawHazards(ctx, engine, this.images, 'back');

    // 4. entities
    FX.drawEntities(ctx, engine, this.images);

    // 5. ragdoll (+ speed trail)
    const r = engine.ragdoll, P = r.parts;
    const speed = r.state === 'active' ? r.avgSpeed() : 0;
    this._updateTrail(r, speed, now);
    this._drawTrail(ctx, engine, r, now);
    drawRagdoll(ctx, P, engine.ragdollDef, {
      state: r.state, hp: r.hp, flash: r.flash, bandages: r.bandages,
      time: r.time, speed, floorY: fy, W, ko: engine.ko,
    });
    if (engine.ko) this._drawKOStars(ctx, r, t);
    if (r.grabIndex >= 0 && !engine.ko) this._drawGrab(ctx, r, t);

    // 6. health bar
    if (!engine.ko && r.state === 'active') this._drawHpBar(ctx, engine, r);

    // 7. hazards in front (laser), fx layers
    FX.drawHazards(ctx, engine, this.images, 'front');
    FX.drawParticles(ctx, engine);
    FX.drawBolts(ctx, engine);
    FX.drawSlashes(ctx, engine);
    this._drawCoinFlies(ctx, engine, t);
    this._drawFloaters(ctx, engine);
    this._drawTopFx(ctx, engine, t);

    // 8. white/color flash overlay
    if (engine.flash.a > 0.01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = clamp(engine.flash.a, 0, 1);
      ctx.fillStyle = engine.flash.color || '#ffffff';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
  }

  // ───────────── ragdoll speed trail ─────────────
  _updateTrail(r, speed, now) {
    const head = r.parts[0];
    if (r.state === 'active' && speed > 520) {
      this.trail.push({ x: head.x, y: head.y, t: now });
      if (this.trail.length > 9) this.trail.shift();
    }
    while (this.trail.length && now - this.trail[0].t > 260) this.trail.shift();
  }
  _drawTrail(ctx, engine, r, now) {
    if (this.trail.length < 2) return;
    const def = engine.ragdollDef, col = def.palette.accent || '#ffd166';
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.trail.length - 1; i++) {
      const p = this.trail[i], u = 1 - (now - p.t) / 260;
      if (u <= 0) continue;
      const k = i / this.trail.length;
      glow(ctx, p.x, p.y, 22 + k * 26, col, 0.16 * u * k);
    }
    // speed lines around the body
    const speed = r.avgSpeed();
    if (speed > 1100) {
      const a = clamp((speed - 1100) / 1600, 0, 0.55);
      const c = r.center(), v = r.velocity(2), sp = Math.hypot(v.vx, v.vy) || 1;
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * 26, nx = -v.vy / sp, ny = v.vx / sp;
        const x = c.x + nx * off, y = c.y + ny * off;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - v.vx / sp * (50 + i * 14), y - v.vy / sp * (50 + i * 14)); ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawKOStars(ctx, r, t) {
    const h = r.parts[0];
    ctx.save(); ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = 'rgba(40,20,0,.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = t * 5 + i * TAU / 4;
      const x = h.x + Math.cos(a) * 36, y = h.y - 40 + Math.sin(a) * 12;
      const sz = 7 + Math.sin(a) * 2.5;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const aa = -Math.PI / 2 + k * Math.PI / 5, rr2 = k % 2 ? sz * 0.45 : sz; const px = x + Math.cos(aa) * rr2, py = y + Math.sin(aa) * rr2; if (k === 0) ctx.moveTo(x + Math.cos(aa) * rr2, y + Math.sin(aa) * rr2); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  _drawGrab(ctx, r, t) {
    const p = r.parts[r.grabIndex], g = r.grabTarget;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(g.x, g.y); ctx.stroke(); ctx.setLineDash([]);
    // ring at part
    ctx.strokeStyle = 'rgba(125,249,255,.9)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 22 + Math.sin(t * 14) * 2.5, 0, TAU); ctx.stroke();
    // target reticle
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(g.x, g.y, 15, t * 2, t * 2 + 1.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(g.x, g.y, 15, t * 2 + Math.PI, t * 2 + Math.PI + 1.6); ctx.stroke();
    // velocity arrow
    const v = r.velocity(r.grabIndex), sp = Math.hypot(v.vx, v.vy);
    if (sp > 180) {
      const k = clamp(sp / 2400, 0, 1), len = 26 + k * 74;
      const ux = v.vx / sp, uy = v.vy / sp;
      const ex = g.x + ux * len, ey = g.y + uy * len;
      const col = k > 0.62 ? '#ff5d6e' : k > 0.3 ? '#ffd34d' : '#7df9ff';
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(g.x + ux * 18, g.y + uy * 18); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex + ux * 12, ey + uy * 12); ctx.lineTo(ex - uy * 9 - ux * 2, ey + ux * 9 - uy * 2); ctx.lineTo(ex + uy * 9 - ux * 2, ey - ux * 9 - uy * 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  _drawHpBar(ctx, engine, r) {
    const top = r.top();
    const ratio = clamp(r.hp / r.maxHp, 0, 1);
    const bw = 104, bh = 13;
    const bx = clamp(top.x - bw / 2, 30, W - bw - 10);
    const by = clamp(top.y - 34, 92, engine.floorY - 70);
    ctx.save();
    // plate
    ctx.fillStyle = 'rgba(7,10,24,.8)'; rr(ctx, bx - 22, by - 5, bw + 28, bh + 10, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5; ctx.stroke();
    // heart icon
    const im = this.images.ui_heart;
    if (im && im.complete && im.naturalWidth) ctx.drawImage(im, bx - 19, by - 3, 20, 20);
    // track
    ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(ctx, bx, by, bw, bh, 6.5); ctx.fill();
    // fill
    const col = ratio > 0.55 ? '#4fe07a' : ratio > 0.28 ? '#ffd34d' : '#ff5a6a';
    ctx.fillStyle = col; rr(ctx, bx, by, Math.max(7, bw * ratio), bh, 6.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.34)'; rr(ctx, bx + 2.5, by + 1.5, Math.max(3, bw * ratio - 5), 3.8, 2); ctx.fill();
    // quarter ticks
    ctx.fillStyle = 'rgba(6,8,18,.4)'; for (const q of [0.25, 0.5, 0.75]) ctx.fillRect(bx + bw * q - 1, by + 1, 2, bh - 2);
    // low hp blink outline
    if (ratio <= 0.28) { ctx.strokeStyle = `rgba(255,90,106,${0.5 + 0.5 * Math.sin(engine.time * 14)})`; ctx.lineWidth = 2.5; rr(ctx, bx - 1.5, by - 1.5, bw + 3, bh + 3, 8); ctx.stroke(); }
    ctx.restore();
  }

  _drawCoinFlies(ctx, engine, t) {
    const im = this.images.ui_coin;
    const target = engine.hooks.coinTarget?.() || { x: W - 70, y: 48 };
    for (const c of engine.coinFlies) {
      let x, y, u = 0;
      if (c.t < c.delay) { x = c.sx; y = c.sy + Math.sin(c.t * 8) * 4; }
      else { u = clamp((c.t - c.delay) / c.dur, 0, 1); x = c.x; y = c.y; }
      const a = 1 - Math.pow(u, 3);
      const sz = lerp(22, 15, u);
      ctx.save(); ctx.globalAlpha = Math.max(0.15, a);
      glow(ctx, x, y, sz * 1.15, '#ffd34d', 0.42 * a);
      ctx.translate(x, y); ctx.rotate(c.rot * 1.4);
      if (im && im.complete && im.naturalWidth) ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
      else { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(0, 0, sz / 2, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }

  _drawFloaters(ctx, engine) {
    for (const f of engine.floaters) {
      if (f.delay > 0) continue;
      const u = f.age / f.life;
      if (u >= 1) continue;
      const appear = clamp(f.age / 0.13, 0, 1);
      const fade = clamp((1 - u) / 0.28, 0, 1);
      const pop = 1 - Math.pow(1 - appear, 3);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.globalAlpha = fade;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (f.ko) {
        const sc = 0.4 + 0.72 * pop + 0.06 * Math.sin(Math.min(1, f.age / 0.4) * Math.PI);
        ctx.scale(sc, sc); ctx.rotate(-0.075);
        ctx.font = `96px ${FONT}`;
        ctx.shadowColor = 'rgba(255,150,40,.85)'; ctx.shadowBlur = 26;
        ctx.strokeStyle = 'rgba(22,10,34,.95)'; ctx.lineWidth = 20; ctx.strokeText('K.O.!', 0, 0);
        ctx.shadowBlur = 0;
        const g = ctx.createLinearGradient(0, -46, 0, 40);
        g.addColorStop(0, '#fffbe0'); g.addColorStop(0.42, '#ffd23f'); g.addColorStop(0.8, '#ff8a1f'); g.addColorStop(1, '#ff4d6d');
        ctx.fillStyle = g; ctx.fillText('K.O.!', 0, 0);
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5; ctx.strokeText('K.O.!', 0, 0);
      } else if (f.roll) {
        ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
        ctx.font = `24px ${FONT}`;
        const w = ctx.measureText(f.text).width + 40;
        ctx.fillStyle = 'rgba(42,20,86,.9)'; rr(ctx, -w / 2, -22, w, 44, 22); ctx.fill();
        ctx.strokeStyle = `rgba(190,140,255,${0.6 + 0.4 * Math.sin(engine.time * 12)})`; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillText(f.text, 0, 2);
      } else if (f.coin) {
        ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
        ctx.font = `26px ${FONT}`;
        ctx.strokeStyle = 'rgba(60,28,0,.92)'; ctx.lineWidth = 6; ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = '#ffd84d'; ctx.fillText(f.text, 0, 0);
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `26px ${FONT}`; ctx.fillText(f.text, 0, -1.5); ctx.globalAlpha *= 0.35; ctx.fillStyle = '#ffd84d'; ctx.fillText(f.text, 0, 0);
      } else if (f.critLabel) {
        ctx.scale(0.4 + 0.75 * pop, 0.4 + 0.75 * pop); ctx.rotate(-0.14);
        ctx.font = `28px ${FONT}`;
        ctx.strokeStyle = 'rgba(60,24,0,.95)'; ctx.lineWidth = 8; ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = '#ffe066'; ctx.fillText(f.text, 0, 0);
      } else {
        const isCrit = !!f.crit;
        const sc = (isCrit ? 0.45 : 0.55) + (isCrit ? 0.8 : 0.55) * pop;
        ctx.scale(sc, sc);
        ctx.font = `${isCrit ? 50 : 36}px ${FONT}`;
        if (isCrit) { ctx.shadowColor = 'rgba(255,190,40,.9)'; ctx.shadowBlur = 16; }
        ctx.strokeStyle = isCrit ? 'rgba(90,34,0,.95)' : 'rgba(18,12,34,.92)'; ctx.lineWidth = isCrit ? 10 : 8; ctx.strokeText(f.text, 0, 0);
        ctx.shadowBlur = 0;
        ctx.fillStyle = isCrit ? '#ffd23f' : '#ffffff'; ctx.fillText(f.text, 0, 0);
      }
      ctx.restore();
    }
  }

  _drawTopFx(ctx, engine, t) {
    // low-gravity shimmer at top edge + slow-mo frame tint
    if (engine.status.lowgrav > 0) {
      const a = clamp(engine.status.lowgrav / 1.2, 0, 1) * 0.35;
      const g = ctx.createLinearGradient(0, 0, 0, 140); g.addColorStop(0, `rgba(167,139,250,${a})`); g.addColorStop(1, 'rgba(167,139,250,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 140);
    }
    if (engine.slowmoRT > 0 && engine.slowmoScale < 0.8) {
      const a = clamp(engine.slowmoRT / 0.5, 0, 1);
      const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, `rgba(125,249,255,${0.16 * a})`); g.addColorStop(0.5, 'rgba(125,249,255,0)'); g.addColorStop(1, `rgba(125,249,255,${0.16 * a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, this.H);
    }
  }
}
