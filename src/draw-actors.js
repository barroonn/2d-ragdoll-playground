// Ragdoll character renderer: shaded classic dummy + blocky legends with accessories.
import { OFFSETS } from './physics.js';

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function hexRgb(hex) {
  if (hex[0] !== '#') return [255, 255, 255];
  const h = hex.slice(1); const n = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}
export function mix(hexA, hexB, t) {
  if (t <= 0) return hexA; if (t >= 1) return hexB;
  const a = hexRgb(hexA), b = hexRgb(hexB);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}
const light = (c, k) => mix(c, '#ffffff', k);
const dark = (c, k) => mix(c, '#08060c', k);
const OUTLINE = 'rgba(18,11,22,.72)';

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function smoothClosed(ctx, pts) {
  const n = pts.length; const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let m = mid(pts[n - 1], pts[0]); ctx.beginPath(); ctx.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) { const p = pts[i]; const m2 = mid(p, pts[(i + 1) % n]); ctx.quadraticCurveTo(p[0], p[1], m2[0], m2[1]); }
  ctx.closePath();
}

function tube(ctx, ax, ay, bx, by, w, base, opts = {}) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + 3.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  let nx = -(by - ay), ny = bx - ax; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
  if (nx * -0.45 + ny * -0.85 < 0) { nx = -nx; ny = -ny; }
  const g = ctx.createLinearGradient(mx + nx * w / 2, my + ny * w / 2, mx - nx * w / 2, my - ny * w / 2);
  g.addColorStop(0, light(base, 0.3)); g.addColorStop(0.42, base); g.addColorStop(1, dark(base, opts.back ? 0.44 : 0.32));
  ctx.strokeStyle = g; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  if (w >= 9) {
    ctx.strokeStyle = 'rgba(255,255,255,.17)'; ctx.lineWidth = Math.max(1.4, w * 0.17);
    ctx.beginPath(); ctx.moveTo(ax + nx * w * 0.25, ay + ny * w * 0.25); ctx.lineTo(bx + nx * w * 0.25, by + ny * w * 0.25); ctx.stroke();
  }
}

function block(ctx, ax, ay, bx, by, w, base, opts = {}) {
  const dx = bx - ax, dy = by - ay; const len = Math.hypot(dx, dy) || 1; const ext = opts.extend ?? 3.5;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy, dx));
  roundRect(ctx, -ext, -w / 2, len + ext * 2, w, opts.radius ?? 4.5);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3.2; ctx.stroke();
  const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
  g.addColorStop(0, light(base, 0.26)); g.addColorStop(0.22, base); g.addColorStop(0.8, base); g.addColorStop(1, dark(base, opts.back ? 0.44 : 0.31));
  ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(-ext + 3.5, -w / 2 + 2.4, len + ext * 2 - 7, 2);
  ctx.restore();
}

function circlePart(ctx, x, y, r, base, opts = {}) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r - 1.5, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, light(base, 0.3)); g.addColorStop(0.55, base); g.addColorStop(1, dark(base, 0.34));
  ctx.fillStyle = g; ctx.fill();
}

function getMood(o) {
  if (o.ko) return 'ko';
  if (o.state === 'idle') return 'idle';
  if (o.flash > 0.45 || o.hp < 34) return 'hurt';
  if (o.speed > 1450) return 'worried';
  if (o.hp < 65) return 'ow';
  return 'happy';
}

// ── faces ──
function drawClassicFace(ctx, mood, skin, o) {
  const ink = '#22171c';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const eyeY = -2;
  if (mood === 'idle' || mood === 'happy') {
    const blink = mood === 'idle' && (o.time % 3.6) < 0.11;
    if (blink) {
      ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-11, eyeY + 1); ctx.lineTo(-4.5, eyeY + 1); ctx.moveTo(4.5, eyeY + 1); ctx.lineTo(11, eyeY + 1); ctx.stroke();
    } else {
      for (const s of [-1, 1]) {
        ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(s * 7.8, eyeY, 2.9, 4.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(s * 7.8 - 1, eyeY - 1.6, 1.05, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.strokeStyle = ink; ctx.lineWidth = 2.3; ctx.beginPath();
    if (mood === 'happy') ctx.arc(0, 5.5, 7.5, 0.16 * Math.PI, 0.84 * Math.PI); else { ctx.moveTo(-5, 8.5); ctx.quadraticCurveTo(0, 11, 5, 8.5); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70,35,30,.55)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-11.5, eyeY - 7.5); ctx.lineTo(-5.5, eyeY - 8.5); ctx.moveTo(5.5, eyeY - 8.5); ctx.lineTo(11.5, eyeY - 7.5); ctx.stroke();
  } else if (mood === 'worried') {
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(s * 7.8, eyeY, 4.6, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(s * 7.8, eyeY + 0.5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.ellipse(0, 9.5, 4.6, 5.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, 11, 2.8, 2.2, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-12.5, -9.5); ctx.lineTo(-5, -12); ctx.moveTo(12.5, -9.5); ctx.lineTo(5, -12); ctx.stroke();
  } else if (mood === 'ow') {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-11.5, eyeY - 3.2); ctx.lineTo(-5, eyeY + 0.5); ctx.lineTo(-11.5, eyeY + 4); ctx.moveTo(11.5, eyeY - 3.2); ctx.lineTo(5, eyeY + 0.5); ctx.lineTo(11.5, eyeY + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 10); ctx.quadraticCurveTo(-3, 7.2, 0, 10); ctx.quadraticCurveTo(3, 12.8, 6, 10); ctx.stroke();
  } else if (mood === 'hurt') {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.7;
    ctx.beginPath(); ctx.moveTo(-12, eyeY - 3.5); ctx.lineTo(-5.5, eyeY); ctx.lineTo(-12, eyeY + 3.5); ctx.moveTo(12, eyeY - 3.5); ctx.lineTo(5.5, eyeY); ctx.lineTo(12, eyeY + 3.5); ctx.stroke();
    ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.ellipse(0, 10.5, 6.2, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e5606b'; ctx.beginPath(); ctx.ellipse(0, 12.5, 3.2, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,180,255,.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(15, -14); ctx.quadraticCurveTo(18, -9, 15, -7); ctx.stroke();
  } else { // ko
    ctx.strokeStyle = ink; ctx.lineWidth = 3;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 8 - 4, eyeY - 4); ctx.lineTo(s * 8 + 4, eyeY + 4); ctx.moveTo(s * 8 + 4, eyeY - 4); ctx.lineTo(s * 8 - 4, eyeY + 4); ctx.stroke(); }
    ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.moveTo(-6.5, 6.5); ctx.quadraticCurveTo(0, 5, 6.5, 6.5); ctx.quadraticCurveTo(6, 15.5, 0, 15.5); ctx.quadraticCurveTo(-6, 15.5, -6.5, 6.5); ctx.fill();
    ctx.fillStyle = '#ff6b7a'; ctx.beginPath(); ctx.ellipse(0, 13.2, 3.8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  // blush dots
  if (mood !== 'ko') { ctx.fillStyle = 'rgba(255,110,100,.2)'; ctx.beginPath(); ctx.ellipse(-13.5, 5.5, 3.2, 2, 0, 0, Math.PI * 2); ctx.ellipse(13.5, 5.5, 3.2, 2, 0, 0, Math.PI * 2); ctx.fill(); }
}

function drawBlockyFace(ctx, mood, o, def) {
  const ink = '#1c1418'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (mood === 'idle' || mood === 'happy') {
    const blink = mood === 'idle' && (o.time % 3.4) < 0.12;
    ctx.fillStyle = ink;
    if (blink) { ctx.fillRect(-11, -2.5, 7, 2); ctx.fillRect(4, -2.5, 7, 2); }
    else { roundRect(ctx, -11, -6.5, 6.5, 9.5, 3.2); ctx.fill(); roundRect(ctx, 4.5, -6.5, 6.5, 9.5, 3.2); ctx.fill(); }
    ctx.strokeStyle = ink; ctx.lineWidth = 2.7; ctx.beginPath();
    if (mood === 'happy') ctx.arc(0, 3, 8.2, 0.14 * Math.PI, 0.86 * Math.PI); else { ctx.moveTo(-6.5, 8.5); ctx.quadraticCurveTo(0, 12.5, 6.5, 8.5); }
    ctx.stroke();
  } else if (mood === 'worried') {
    for (const s of [-1, 1]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(s * 8, -3, 4.8, 5.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(s * 8, -2.3, 2.3, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.ellipse(0, 9, 4.4, 5.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-12.5, -9.5); ctx.lineTo(-5, -12); ctx.moveTo(12.5, -9.5); ctx.lineTo(5, -12); ctx.stroke();
  } else if (mood === 'ow') {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(-11.5, -6.5); ctx.lineTo(-5, -2.8); ctx.lineTo(-11.5, 0.8); ctx.moveTo(11.5, -6.5); ctx.lineTo(5, -2.8); ctx.lineTo(11.5, 0.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6.5, 10); ctx.quadraticCurveTo(-3, 7.3, 0, 10); ctx.quadraticCurveTo(3, 12.6, 6.5, 10); ctx.stroke();
  } else if (mood === 'hurt') {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(-11.5, -6.5); ctx.lineTo(-5, -2.8); ctx.lineTo(-11.5, 0.8); ctx.moveTo(11.5, -6.5); ctx.lineTo(5, -2.8); ctx.lineTo(11.5, 0.8); ctx.stroke();
    ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.ellipse(0, 10.5, 6.2, 5.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff6b7a'; ctx.beginPath(); ctx.ellipse(0, 12.4, 3.2, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = ink; ctx.lineWidth = 3.1;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 8 - 4, -6.5); ctx.lineTo(s * 8 + 4, 1.5); ctx.moveTo(s * 8 + 4, -6.5); ctx.lineTo(s * 8 - 4, 1.5); ctx.stroke(); }
    ctx.fillStyle = '#2a1418'; roundRect(ctx, -6.5, 6, 13, 9.5, 4.2); ctx.fill();
    ctx.fillStyle = '#ff6b7a'; ctx.beginPath(); ctx.ellipse(0, 13.2, 3.6, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// ── accessories & details ──
function drawCape(ctx, P, base) {
  const shL = P[4], shR = P[7], pel = P[3];
  const midX = (shL.x + shR.x) / 2, midY = (shL.y + shR.y) / 2;
  const dx = pel.x - midX, dy = pel.y - midY; const L = Math.hypot(dx, dy) || 1; const ux = dx / L, uy = dy / L; const nx = -uy, ny = ux;
  const w = 30 + L * 0.28; const len = L * 2.1;
  const a = [midX - nx * 30 - ux * 6, midY - ny * 30 - uy * 6];
  const b = [midX + nx * 30 + ux * 6, midY + ny * 30 + uy * 6];
  const c = [b[0] + ux * len + nx * w, b[1] + uy * len + ny * w];
  const d = [a[0] + ux * len - nx * w, a[1] + uy * len - ny * w];
  smoothClosed(ctx, [a, b, c, [pel.x + ux * len * 1.04, pel.y + uy * len * 1.04], d]);
  const g = ctx.createLinearGradient(a[0], a[1], c[0], c[1]); g.addColorStop(0, light(base, 0.15)); g.addColorStop(0.5, base); g.addColorStop(1, dark(base, 0.45));
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
}

function drawTorso(ctx, P, pal, def, flashAmt) {
  const chest = P[2], pelvis = P[3];
  const cx = chest.x, cy = chest.y; let ux = pelvis.x - cx, uy = pelvis.y - cy; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L; const nx = -uy, ny = ux;
  const top = mix(pal.top, '#ffffff', flashAmt), bot = mix(pal.top, '#08060c', 0.35);
  const pt = (s, off) => [cx + ux * L * s + nx * off, cy + uy * L * s + ny * off];
  const outline = [pt(-0.2, 0), pt(-0.14, -21), pt(0.2, -22.5), pt(0.58, -17.5), pt(1.02, -20), pt(1.1, 0), pt(1.02, 20), pt(0.58, 17.5), pt(0.2, 22.5), pt(-0.14, 21)];
  smoothClosed(ctx, outline);
  const g = ctx.createLinearGradient(cx - nx * 26, cy - ny * 26, cx + nx * 26, cy + ny * 26);
  g.addColorStop(0, light(top, 0.3)); g.addColorStop(0.42, top); g.addColorStop(1, bot);
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; ctx.stroke();
  // subtle cloth highlight
  ctx.save(); smoothClosed(ctx, outline); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.ellipse(cx + ux * L * 0.14 - nx * 10, cy + uy * L * 0.14 - ny * 10, 9, 21, Math.atan2(uy, ux) - Math.PI / 2, 0, Math.PI * 2); ctx.fill();
  // belt
  const b1 = pt(0.88, -22), b2 = pt(0.88, 22);
  ctx.strokeStyle = dark(pal.bottom, 0.25); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke();
  if (def.style === 'classic') {
    // zipper
    ctx.strokeStyle = 'rgba(20,14,18,.4)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx + ux * L * -0.04, cy + uy * L * -0.04); ctx.lineTo(cx + ux * L * 0.86, cy + uy * L * 0.86); ctx.stroke();
    // belt buckle
    const bk = pt(0.88, 0); ctx.fillStyle = pal.accent; roundRect(ctx, bk[0] - 4, bk[1] - 4, 8, 8, 2); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke();
    // crash-test target
    const t = pt(0.34, -1);
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(t[0], t[1], 9, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#22171c'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(t[0] - 6, t[1]); ctx.lineTo(t[0] + 6, t[1]); ctx.moveTo(t[0], t[1] - 6); ctx.lineTo(t[0], t[1] + 6); ctx.stroke();
    // collar
    const cl = pt(-0.08, 0); ctx.strokeStyle = light(pal.top, 0.35); ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(pt(-0.02, -11)[0], pt(-0.02, -11)[1]); ctx.lineTo(cl[0], cl[1] + 3); ctx.lineTo(pt(-0.02, 11)[0], pt(-0.02, 11)[1]); ctx.stroke();
  } else {
    const acc = def.accessory;
    if (acc === 'question') {
      const t = pt(0.34, 0); ctx.font = '900 34px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = 'rgba(30,36,48,.6)'; ctx.lineWidth = 4;
      ctx.save(); ctx.translate(t[0], t[1]); ctx.rotate(Math.atan2(uy, ux) - Math.PI / 2); ctx.strokeText('?', 0, 3); ctx.fillText('?', 0, 3); ctx.restore();
    } else if (acc === 'cupcake') {
      for (const [s, o] of [[0.2, -9], [0.36, 7], [0.6, -4]]) { const q = pt(s, o); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(q[0], q[1], 3, 0, Math.PI * 2); ctx.fill(); }
      const b = pt(0.88, 0); ctx.fillStyle = '#fff'; roundRect(ctx, b[0] - 5, b[1] - 5, 10, 10, 3); ctx.fill();
    } else if (acc === 'ninja') {
      ctx.strokeStyle = '#151018'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(pt(0.82, -22)[0], pt(0.82, -22)[1]); ctx.lineTo(pt(0.82, 22)[0], pt(0.82, 22)[1]); ctx.stroke();
      ctx.strokeStyle = pal.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(pt(0.3, -22)[0], pt(0.3, -22)[1]); ctx.lineTo(pt(0.72, 20)[0], pt(0.72, 20)[1]); ctx.stroke();
    } else if (acc === 'glasses') {
      for (let i = 0; i < 4; i++) { const q = pt(0.2 + i * 0.14, -9 + (i % 2) * 10); ctx.fillStyle = 'rgba(125,255,176,.75)'; ctx.fillRect(q[0] - 1.5, q[1] - 4, 3, 8); }
      const p = pt(0.62, 17); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(pt(-0.02, 7)[0], pt(-0.02, 7)[1]); ctx.lineTo(pt(0.35, 6)[0], pt(0.35, 6)[1]); ctx.stroke();
    } else if (acc === 'pirate') {
      const t = pt(0.86, 0); ctx.strokeStyle = '#f1d27a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(pt(0.86, -21)[0], pt(0.86, -21)[1]); ctx.lineTo(pt(0.86, 21)[0], pt(0.86, 21)[1]); ctx.stroke();
      ctx.fillStyle = '#f1d27a'; roundRect(ctx, t[0] - 6, t[1] - 5, 12, 10, 2); ctx.fill(); ctx.strokeStyle = '#5a3d12'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (acc === 'robot') {
      const q = pt(0.36, 0); ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(Math.atan2(uy, ux) - Math.PI / 2);
      ctx.fillStyle = '#1a2230'; roundRect(ctx, -13, -11, 26, 22, 4); ctx.fill(); ctx.strokeStyle = '#8fa3b8'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#5ff3ff'; ctx.beginPath(); ctx.arc(-6, -2, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(2, -2, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-8, 5, 16, 2.2); ctx.restore();
    } else if (acc === 'space') {
      const q = pt(0.34, 0); ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(Math.atan2(uy, ux) - Math.PI / 2);
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 4 : 9; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(20,14,18,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
      const b = pt(0.82, 0); ctx.strokeStyle = '#4f46e5'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(pt(0.82, -21)[0], pt(0.82, -21)[1]); ctx.lineTo(pt(0.82, 21)[0], pt(0.82, 21)[1]); ctx.stroke();
    } else if (acc === 'king') {
      ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(pt(-0.1, -21)[0], pt(-0.1, -21)[1]); ctx.lineTo(pt(0.9, -19)[0], pt(0.9, -19)[1]); ctx.moveTo(pt(-0.1, 21)[0], pt(-0.1, 21)[1]); ctx.lineTo(pt(0.9, 19)[0], pt(0.9, 19)[1]); ctx.stroke();
      const q = pt(0.36, 0); ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(q[0], q[1], 8.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#7a4a08'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#e11d48'; ctx.beginPath(); ctx.arc(q[0], q[1], 3.6, 0, Math.PI * 2); ctx.fill();
      const f1 = pt(0.0, -19), f2 = pt(0.0, 19); ctx.fillStyle = '#fff7e6'; ctx.beginPath(); ctx.arc(f1[0], f1[1], 7, 0, Math.PI * 2); ctx.arc(f2[0], f2[1], 7, 0, Math.PI * 2); ctx.fill();
    } else if (acc === 'void') {
      ctx.strokeStyle = pal.accent; ctx.lineWidth = 2.2; ctx.shadowColor = pal.accent; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(pt(0.15, -6)[0], pt(0.15, -6)[1]); ctx.lineTo(pt(0.34, 5)[0], pt(0.34, 5)[1]); ctx.lineTo(pt(0.52, -7)[0], pt(0.52, -7)[1]); ctx.lineTo(pt(0.72, 4)[0], pt(0.72, 4)[1]); ctx.stroke(); ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

function drawHead(ctx, P, pal, def, mood, flashAmt, o) {
  const head = P[0], neck = P[1];
  // neck
  const nx = head.x - neck.x, ny = head.y - neck.y; const nl = Math.hypot(nx, ny) || 1;
  const headAng = Math.atan2(nx, -ny);
  const neckBase = def.style === 'blocky' ? mix(pal.skinDark, '#fff', flashAmt) : mix(pal.skinDark, '#fff', flashAmt * 0.5);
  tube(ctx, neck.x, neck.y - ny * 0.15, head.x - nx * 0.45, head.y - ny * 0.45, def.style === 'blocky' ? 15 : 14, neckBase);
  ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(headAng);
  const skin = mix(pal.skin, '#ffffff', flashAmt);
  const skinDark = mix(pal.skinDark, '#ffffff', flashAmt * 0.6);
  const acc = def.accessory || 'none';
  const blocky = def.style === 'blocky';

  if (def.glow) { const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 38); g.addColorStop(0, def.glow + '88'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill(); }

  if (blocky) {
    const maskHead = acc === 'ninja';
    const headBase = maskHead ? pal.top : (acc === 'robot' ? skin : skin);
    // ears / side nubs
    if (acc === 'robot') { ctx.fillStyle = dark(headBase, 0.3); roundRect(ctx, -26, -7, 6, 14, 2); ctx.fill(); roundRect(ctx, 20, -7, 6, 14, 2); ctx.fill(); }
    // main block
    roundRect(ctx, -21, -21, 42, 41, 8);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4.4; ctx.stroke();
    const g = ctx.createLinearGradient(-20, -22, 18, 24);
    g.addColorStop(0, light(headBase, 0.3)); g.addColorStop(0.42, headBase); g.addColorStop(1, dark(headBase, 0.32));
    ctx.fillStyle = g; ctx.fill();
    // top highlight
    ctx.fillStyle = 'rgba(255,255,255,.2)'; roundRect(ctx, -16, -18, 28, 3.2, 1.6); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.13)'; roundRect(ctx, 14.5, -17, 3.5, 32, 1.8); ctx.fill();
    if (maskHead) {
      // eye slit skin band
      roundRect(ctx, -21, -8, 42, 15, 2); ctx.fillStyle = skin; ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(12, -8, 9, 15);
      // lower mask crease
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-14, 9); ctx.lineTo(14, 9); ctx.stroke();
      drawBlockyFace(ctx, mood, o, def);
    } else {
      drawBlockyFace(ctx, mood, o, def);
    }
    // accessories
    if (acc === 'bacon') {
      ctx.lineCap = 'round';
      const strips = [[-22, -12, -26, -30, -8, -36, -2, -23], [-16, -20, -10, -36, 10, -37, 12, -22], [-4, -21, 4, -38, 22, -32, 19, -16], [8, -20, 20, -34, 32, -22, 25, -10]];
      for (const s of strips) {
        ctx.strokeStyle = '#3b1d10'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.bezierCurveTo(s[2], s[3], s[4], s[5], s[6], s[7]); ctx.stroke();
        ctx.strokeStyle = pal.hair; ctx.lineWidth = 6.4; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.bezierCurveTo(s[2], s[3], s[4], s[5], s[6], s[7]); ctx.stroke();
        ctx.strokeStyle = pal.hairLight || '#e6a070'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(s[0] + 1, s[1] - 1); ctx.bezierCurveTo(s[2] + 1, s[3] + 1, s[4] + 1, s[5] + 2, s[6] - 1, s[7] - 1); ctx.stroke();
      }
    } else if (acc === 'question') {
      ctx.fillStyle = mix(pal.hair, '#fff', 0.1); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-21, -11); ctx.quadraticCurveTo(-22, -27, 0, -27); ctx.quadraticCurveTo(23, -28, 22, -10); ctx.quadraticCurveTo(11, -18, -3, -15); ctx.quadraticCurveTo(-12, -14, -21, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (acc === 'cupcake') {
      ctx.fillStyle = mix(pal.hair, '#fff', 0.12); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6;
      for (const [x, y, r] of [[-18, -21, 13], [0, -29, 15], [18, -21, 13], [-9, -14, 11], [10, -14, 11]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#fff'; for (const [x, y, c] of [[-12, -26, '#7df9ff'], [4, -31, '#ffd34d'], [14, -20, '#7dffb0'], [-2, -18, '#fff'], [20, -30, '#7df9ff']]) { ctx.save(); ctx.translate(x, y); ctx.rotate(0.6); ctx.fillStyle = c; roundRect(ctx, -4, -1.3, 8, 2.6, 1.3); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#e11d48'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(1, -40, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3b6b2a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(2, -46); ctx.quadraticCurveTo(6, -53, 12, -52); ctx.stroke();
    } else if (acc === 'ninja') {
      ctx.strokeStyle = '#f5d04a'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(-22, -10.5); ctx.lineTo(22, -10.5); ctx.stroke();
      ctx.fillStyle = '#c9283a'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(20, -10); ctx.quadraticCurveTo(34, -22, 42, -10); ctx.quadraticCurveTo(34, -9, 31, -1); ctx.quadraticCurveTo(27, -8, 20, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(21, -8); ctx.quadraticCurveTo(34, 0, 38, 13); ctx.quadraticCurveTo(29, 7, 20, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (acc === 'glasses') {
      // hair cap
      ctx.fillStyle = pal.hair; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-21, -12); ctx.quadraticCurveTo(-20, -29, 2, -28); ctx.quadraticCurveTo(22, -28, 21, -13); ctx.quadraticCurveTo(10, -19, -2, -16); ctx.quadraticCurveTo(-12, -14, -21, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(125,255,176,.24)'; ctx.strokeStyle = '#141820'; ctx.lineWidth = 2.8;
      roundRect(ctx, -17, -8, 15, 12, 4); ctx.fill(); ctx.stroke(); roundRect(ctx, 2, -8, 15, 12, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(2, -3); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-9, -5); ctx.stroke();
    } else if (acc === 'pirate') {
      // eyepatch + strap
      ctx.strokeStyle = '#1a1114'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-21, -8); ctx.lineTo(21, -5); ctx.stroke();
      ctx.fillStyle = '#1a1114'; ctx.beginPath(); ctx.ellipse(-8, -2.2, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f1d27a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-13, -2); ctx.lineTo(-3, -2); ctx.stroke();
      // beard
      ctx.fillStyle = pal.hair; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-18, 9); ctx.quadraticCurveTo(-16, 30, 0, 34); ctx.quadraticCurveTo(17, 30, 18, 9); ctx.quadraticCurveTo(8, 17, 0, 13); ctx.quadraticCurveTo(-9, 17, -18, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
      // tricorn hat
      ctx.fillStyle = '#2a1d1b'; ctx.strokeStyle = '#140c0b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-33, -13); ctx.quadraticCurveTo(-30, -28, -20, -27); ctx.quadraticCurveTo(-10, -46, 0, -30); ctx.quadraticCurveTo(11, -46, 20, -27); ctx.quadraticCurveTo(30, -28, 33, -13); ctx.quadraticCurveTo(0, -21, -33, -13); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f1d27a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-27, -18); ctx.quadraticCurveTo(0, -25, 27, -18); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -28, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#2a1d1b'; ctx.beginPath(); ctx.arc(-1.5, -28.6, 1.1, 0, Math.PI * 2); ctx.arc(1.5, -28.6, 1.1, 0, Math.PI * 2); ctx.fill();
    } else if (acc === 'robot') {
      // antenna
      ctx.strokeStyle = '#8fa3b8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(0, -35); ctx.stroke();
      ctx.fillStyle = '#5ff3ff'; ctx.shadowColor = '#5ff3ff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, -37, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      // rivets
      ctx.fillStyle = '#dfe9f5'; for (const [x, y] of [[-16, 14], [16, 14], [-16, -15], [16, -15]]) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill(); }
      // glowing eyes overlay (blocky face already drew black eyes; add cyan bars)
      if (mood !== 'ko' && mood !== 'hurt' && mood !== 'ow') {
        ctx.fillStyle = '#5ff3ff'; ctx.shadowColor = '#5ff3ff'; ctx.shadowBlur = 8;
        roundRect(ctx, -11, -3, 6.5, 3.6, 1.6); ctx.fill(); roundRect(ctx, 4.5, -3, 6.5, 3.6, 1.6); ctx.fill(); ctx.shadowBlur = 0;
      }
      // mouth grille
      ctx.fillStyle = '#1a2230'; roundRect(ctx, -9, 7.5, 18, 7, 2); ctx.fill(); ctx.strokeStyle = '#8fa3b8'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(-3, 14); ctx.moveTo(3, 8); ctx.lineTo(3, 14); ctx.stroke();
    } else if (acc === 'space') {
      ctx.fillStyle = pal.hair; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-15, -19); ctx.quadraticCurveTo(-6, -32, 8, -26); ctx.quadraticCurveTo(2, -23, 0, -19); ctx.closePath(); ctx.fill(); ctx.stroke();
      // bubble helmet
      ctx.fillStyle = 'rgba(160,220,255,.13)'; ctx.strokeStyle = 'rgba(205,240,255,.85)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, -2, 31, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -2, 25, Math.PI * 1.08, Math.PI * 1.38); ctx.stroke();
      ctx.fillStyle = '#94a3b8'; roundRect(ctx, -20, 24, 40, 7, 3); ctx.fill();
    } else if (acc === 'king') {
      ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#6b4106'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-21, -18); ctx.lineTo(-24, -38); ctx.lineTo(-11, -29); ctx.lineTo(0, -43); ctx.lineTo(11, -29); ctx.lineTo(24, -38); ctx.lineTo(21, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.moveTo(-18, -21); ctx.lineTo(-19, -33); ctx.lineTo(-10, -26); ctx.lineTo(0, -38); ctx.lineTo(10, -26); ctx.lineTo(19, -33); ctx.lineTo(18, -21); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e11d48'; ctx.strokeStyle = '#6b4106'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -22, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7df9ff'; ctx.beginPath(); ctx.arc(-14, -24, 2.2, 0, Math.PI * 2); ctx.arc(14, -24, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (acc === 'void') {
      // glowing cracks + eyes overlay
      ctx.strokeStyle = pal.accent; ctx.lineWidth = 2; ctx.shadowColor = pal.accent; ctx.shadowBlur = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -21); ctx.lineTo(-10, -12); ctx.lineTo(-14, -7); ctx.moveTo(12, -21); ctx.lineTo(8, -15); ctx.lineTo(16, -11); ctx.stroke();
      if (mood !== 'ko' && mood !== 'hurt' && mood !== 'ow') { ctx.fillStyle = '#e9d5ff'; for (const s of [-1, 1]) { roundRect(ctx, s * 8 - 3.4, -5.5, 6.8, 8.5, 3); ctx.fill(); } }
      ctx.shadowBlur = 0;
    }
    // bandages drawn outside in world
    ctx.restore();
    return;
  }

  // ── classic (Rusty) head ──
  circlePart(ctx, -21, 2, 5.4, skinDark); circlePart(ctx, 21, 2, 5.4, skinDark);
  ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 19.5, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(-7, -9, 3, 0, 0, 23);
  g.addColorStop(0, light(skin, 0.34)); g.addColorStop(0.5, skin); g.addColorStop(1, dark(skin, 0.34));
  ctx.fillStyle = g; ctx.fill();
  // hair cap
  const hair = mix(pal.hair, '#fff', flashAmt * 0.5);
  ctx.fillStyle = hair; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-21, -5); ctx.quadraticCurveTo(-23, -24, -4, -23); ctx.quadraticCurveTo(18, -26, 22, -6); ctx.quadraticCurveTo(13, -13, 4, -13); ctx.quadraticCurveTo(-8, -10, -13, -15); ctx.quadraticCurveTo(-18, -13, -21, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-13, -19); ctx.quadraticCurveTo(-4, -22, 6, -20); ctx.stroke();
  drawClassicFace(ctx, mood, skin, o);
  ctx.restore();
}

function drawBandage(ctx, x, y, angle, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(s, s);
  roundRect(ctx, -11, -4.5, 22, 9, 4); ctx.fillStyle = '#f2d6a2'; ctx.fill(); ctx.strokeStyle = 'rgba(90,60,30,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
  roundRect(ctx, -4.5, -3, 9, 6, 2); ctx.fillStyle = '#ffeccb'; ctx.fill();
  ctx.fillStyle = 'rgba(150,100,60,.45)'; for (const dx of [-7.5, 7.5]) for (const dy of [-1.5, 1.5]) { ctx.beginPath(); ctx.arc(dx, dy, 0.7, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

export function drawRagdoll(ctx, P, def, o = {}) {
  const pal = def.palette; const blocky = def.style === 'blocky'; const acc = def.accessory || 'none';
  const flashAmt = clamp01((o.flash || 0) * 0.75);
  const mood = o.mood || getMood(o);
  const bandages = o.bandages || 0;
  const head = P[0], chest = P[2], pelvis = P[3], shL = P[4], elL = P[5], haL = P[6], shR = P[7], elR = P[8], haR = P[9];
  const hipL = P[10], knL = P[11], ftL = P[12], hipR = P[13], knR = P[14], ftR = P[15];
  const back = (c) => mix(c, '#08060c', 0.2);
  const F = (c) => mix(c, '#ffffff', flashAmt);

  // shadow
  if (o.floorY !== undefined) {
    const top = o.top || { x: pelvis.x, y: Math.min(head.y, chest.y) - 20, minX: Math.min(haL.x, haR.x, ftL.x, ftR.x) - 16, maxX: Math.max(haL.x, haR.x, ftL.x, ftR.x) + 16 };
    const w = clamp(Math.max(top.maxX - top.minX + 36, 90), 90, 190); const hgt = clamp01(1 - (o.floorY - top.y) / 760);
    ctx.save(); ctx.translate(clamp(top.x, 20, (o.W || 480) - 20), o.floorY - 2); ctx.scale(1, 0.24);
    const gr = ctx.createRadialGradient(0, 0, w * 0.1, 0, 0, w * 0.62); gr.addColorStop(0, `rgba(0,0,0,${0.28 + 0.2 * hgt})`); gr.addColorStop(0.55, `rgba(0,0,0,${0.1 + 0.12 * hgt})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, w * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  if (acc === 'king') drawCape(ctx, P, '#b3122e');

  const limbDraw = (a, b, wA, wB, base, opts = {}) => {
    if (blocky) {
      if (opts.split) {
        // upper/lower blocks with separate widths
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        block(ctx, a.x, a.y, mx, my, opts.wUp || wA, base, opts);
        block(ctx, mx, my, b.x, b.y, wB, base, opts);
      } else block(ctx, a.x, a.y, b.x, b.y, wA, base, opts);
    } else {
      if (opts.split) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        tube(ctx, a.x, a.y, mx, my, wA, base, opts); tube(ctx, mx, my, b.x, b.y, wB, base, opts);
        circlePart(ctx, mx, my, wB * 0.42, base);
      } else tube(ctx, a.x, a.y, b.x, b.y, wA, base, opts);
    }
  };

  // right (back) arm & leg
  if (blocky) {
    const armBase = back(F(pal.skin));
    limbDraw(shR, elR, 16, 16, armBase, { back: true, extend: 4 });
    limbDraw(elR, haR, 16, 16, armBase, { back: true, extend: 4 });
    const legBase = back(F(pal.bottom));
    limbDraw(hipR, knR, 17.5, 17.5, legBase, { back: true, extend: 4 });
    limbDraw(knR, ftR, 17.5, 17.5, legBase, { back: true, extend: 4 });
    const sx = Math.sign(ftR.x - knR.x) || 1;
    block(ctx, ftR.x, ftR.y, ftR.x + sx * 14, ftR.y + 3, 17.5, back(dark(pal.bottom, 0.3)), { back: true, extend: 2, radius: 4 });
  } else {
    const topB = back(F(pal.top)), skinB = back(F(pal.skin)), botB = back(F(pal.bottom)), shoeB = back(F('#201a20'));
    limbDraw(shR, elR, 17, 17, topB, { back: true });
    tube(ctx, elR.x, elR.y, haR.x, haR.y, 13.5, skinB, { back: true });
    circlePart(ctx, haR.x, haR.y, 9.5, skinB);
    limbDraw(hipR, knR, 21, 21, botB, { back: true });
    tube(ctx, knR.x, knR.y, ftR.x, ftR.y, 16.5, botB, { back: true });
    const sx = Math.sign(ftR.x - pelvis.x) || 1;
    tube(ctx, ftR.x, ftR.y, ftR.x + sx * 13, ftR.y + 3.5, 13, shoeB, { back: true });
  }

  // torso
  drawTorso(ctx, P, pal, def, flashAmt);

  // left (front) leg
  if (blocky) {
    const legBase = F(pal.bottom);
    limbDraw(hipL, knL, 17.5, 17.5, legBase, { extend: 4 });
    limbDraw(knL, ftL, 17.5, 17.5, legBase, { extend: 4 });
    const sx = Math.sign(ftL.x - knL.x) || 1;
    block(ctx, ftL.x, ftL.y, ftL.x + sx * 14, ftL.y + 3, 17.5, dark(pal.bottom, 0.3), { extend: 2, radius: 4 });
  } else {
    limbDraw(hipL, knL, 21, 21, F(pal.bottom));
    tube(ctx, knL.x, knL.y, ftL.x, ftL.y, 16.5, F(pal.bottom));
    const sx = Math.sign(ftL.x - pelvis.x) || 1;
    tube(ctx, ftL.x, ftL.y, ftL.x + sx * 13, ftL.y + 3.5, 13, dark(F(pal.bottom), 0.35));
    // knee pad accent on classic dummy
    circlePart(ctx, knL.x, knL.y, 5.4, dark(pal.accent, 0.15));
    circlePart(ctx, knR.x, knR.y, 5.2, dark(back(pal.accent), 0.1));
  }

  // left (front) arm
  if (blocky) {
    const armBase = F(pal.skin);
    limbDraw(shL, elL, 16, 16, armBase, { extend: 4 });
    limbDraw(elL, haL, 16, 16, armBase, { extend: 4 });
  } else {
    limbDraw(shL, elL, 17, 17, F(pal.top));
    tube(ctx, elL.x, elL.y, haL.x, haL.y, 13.5, F(pal.skin));
    circlePart(ctx, haL.x, haL.y, 9.5, F(pal.skin));
    // elbow joint pad
    circlePart(ctx, elL.x, elL.y, 5, dark(F(pal.top), 0.28));
    circlePart(ctx, elR.x, elR.y, 4.8, dark(back(pal.top), 0.25));
  }

  // head
  drawHead(ctx, P, pal, def, mood, flashAmt, o);

  // bandages
  if (bandages > 0) {
    const bandPts = [
      [(chest.x + shL.x) / 2 + 3, (chest.y + shL.y) / 2 + 4, 0.55],
      [(hipR.x + knR.x) / 2, (hipR.y + knR.y) / 2, -0.5],
      [(elL.x + haL.x) / 2, (elL.y + haL.y) / 2, 0.9],
      [head.x - 8, head.y - 11, -0.45],
    ];
    for (let i = 0; i < Math.min(4, bandages); i++) {
      const [bx, by, ba] = bandPts[i];
      const ang = ba + Math.atan2(pelvis.y - chest.y, pelvis.x - chest.x) * 0.25;
      drawBandage(ctx, bx, by, ang, i === 3 ? 0.8 : 1);
    }
  }
}

// Static preview for shop cards; draws into a canvas sized by CSS.
export function renderRagdollPreview(canvas, def, opts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth || opts.w || 100, ch = canvas.clientHeight || opts.h || 120;
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height);
  const P = OFFSETS.map(([ox, oy, r], i) => ({ i, x: ox, y: oy, r }));
  // slight cute idle sway
  const t = opts.time ?? 0;
  const sway = Math.sin(t * 1.4) * 2.0;
  for (const p of P) { if (p.y < -120) p.x += sway * (-p.y - 100) / 110; }
  if (def.accessory === 'king' || def.accessory === 'bacon' || def.accessory === 'cupcake') { /* fine */ }
  const padX = 16, padTop = 34, padBottom = 10;
  const scale = Math.min((cw - padX * 2) / 108, (ch - padTop - padBottom) / 238);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // floor glow
  const gr = ctx.createRadialGradient(cw / 2, ch - 8, 4, cw / 2, ch - 8, cw * 0.42); gr.addColorStop(0, 'rgba(0,0,0,.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.translate(cw / 2, ch - 8); ctx.scale(1, 0.25); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, cw * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save();
  ctx.translate(cw / 2, ch - padBottom - 8); ctx.scale(scale, scale); ctx.translate(0, 8);
  drawRagdoll(ctx, P, def, { state: 'idle', hp: 100, flash: 0, time: t + 1.2, floorY: undefined, bandages: 0 });
  ctx.restore();
}
