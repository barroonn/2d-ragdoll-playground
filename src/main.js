// 2D Ragdoll Playground — boot, input, HUD, shop UI and the frame loop.
import { GameEngine } from './engine.js';
import { Renderer } from './render.js';
import { Sfx } from './audio.js';
import * as S from './state.js';
import {
  OBJECTS, OBJ_BY_ID, CATEGORIES, RARITY, RAGDOLLS, RAG_BY_ID, ARENAS, UPGRADES, MILESTONES, xpNeeded,
} from './catalog.js';
import { MISSION_TYPES } from './state.js';
import { renderRagdollPreview } from './draw-actors.js';
import * as P from './pages.js';

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const STEP = 1 / 60;

// ───────────────────────────── boot state ─────────────────────────────
S.loadState();
const app = $('#app'), canvas = $('#game');
const sfx = new Sfx();
const renderer = new Renderer(canvas);
const game = new GameEngine();
window.RR = { game, S, sfx, renderer, ui: {} };

const ui = {
  sheetOpen: false, tab: 'objects', filter: 'all',
  previews: [], previewT: 1.2, previewAcc: 0,
  detailId: null, crate: { mode: 'idle', item: null }, crateBusy: false, dailyAutoShown: false,
};
window.RR.ui = ui;

let displayedCoins = S.state.data.coins;
let loaded = false;

// ───────────────────────────── helpers ─────────────────────────────
function vibrate(ms) {
  if (S.state.data.settings.haptics === false) return;
  try { navigator.vibrate?.(Math.min(60, Math.max(0, ms))); } catch (e) { /* unsupported */ }
}
function toast(text, kind = '', iconId = null) {
  const wrap = $('#toasts'); if (!wrap) return;
  while (wrap.children.length >= 3) wrap.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = (iconId ? `<img src="assets/emoji/${iconId}.svg" alt="">` : '') + `<span>${text}</span>`;
  wrap.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2100);
}
const sfxErr = (() => { let t = 0; return () => { const n = performance.now(); if (n - t > 180) { t = n; sfx.play('error'); } }; })();

function popCoin() {
  const el = $('#coinPill');
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}

// ───────────────────────────── game <-> UI hooks ─────────────────────────────
function coinTargetWorld() {
  const cr = $('#coinPill').getBoundingClientRect(), ar = canvas.getBoundingClientRect();
  if (!ar.width) return { x: 480 - 70, y: 48 };
  const k = 480 / ar.width;
  return { x: (cr.left + cr.width / 2 - ar.left) * k, y: (cr.top + cr.height / 2 - ar.top) * k };
}

let lvlTimer = 0, koTimer = 0;
function showLevelUp(ups) {
  if (!ups || !ups.length) return;
  const u = ups[ups.length - 1];
  let reward = 0; const unlocks = [];
  for (const x of ups) { reward += x.reward || 0; for (const z of x.unlocks || []) unlocks.push(z); }
  $('#levelBannerTitle').textContent = `Lv ${u.level} · ${S.levelTitle(u.level)}`;
  $('#levelBannerSub').textContent = `+${P.fmt(reward)} bonus coins` + (unlocks.length ? ` · ${unlocks.join(' · ')}` : '');
  const b = $('#levelBanner'); b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  sfx.play('levelup'); vibrate(30);
  clearTimeout(lvlTimer); lvlTimer = setTimeout(() => { b.hidden = true; }, 3000);
  refreshHud(true);
}
function showKo(info) {
  $('#koBonus').textContent = `+${P.fmt(info.bonus)} coins` + (info.combo > 1 ? ` · ${info.combo} hit combo!` : '!');
  const b = $('#koBanner'); b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(koTimer); koTimer = setTimeout(() => { b.hidden = true; }, 2200);
  refreshHud(true);
}
function hideBanners() { $('#koBanner').hidden = true; $('#levelBanner').hidden = true; }

function updateCombo(n) {
  const rib = $('#comboRibbon');
  if (n >= 2) {
    rib.hidden = false;
    $('#comboText').textContent = `COMBO ×${n}`;
    rib.style.setProperty('--combo', '100%');
    rib.classList.remove('pop'); void rib.offsetWidth; rib.classList.add('pop');
  } else rib.hidden = true;
}

game.setHooks({
  sound: (name, opts) => sfx.play(name, opts),
  haptic: vibrate,
  coinTarget: coinTargetWorld,
  onCoins: () => { popCoin(); },
  onCombo: n => updateCombo(n),
  onKO: info => showKo(info),
  onRespawn: () => { hideBanners(); updateCombo(0); refreshHud(true); },
  onLevelUps: ups => showLevelUp(ups),
  onGrab: b => { app.classList.toggle('grabbing', b); if (b) markHintDone(); },
  onWake: () => markHintDone(),
  onFling: () => markHintDone(),
});

// ───────────────────────────── layout ─────────────────────────────
function layout() {
  const cssW = app.clientWidth, cssH = app.clientHeight;
  if (cssW < 10 || cssH < 10) return;
  // The buff chip row is transient (slow-mo, midas, …) and pushes the dock upward while it shows.
  // Leave it out of the floor calculation so the playfield never shifts (and never resets the dummy)
  // when a buff appears mid-action.
  const dock = $('#hudBottom'), chips = $('#buffChips');
  let dockH = dock.offsetHeight || 200;
  if (chips && chips.offsetHeight > 0) {
    const gap = parseFloat(getComputedStyle(dock).rowGap) || 0; // flex gap shrinks on short screens
    dockH -= chips.offsetHeight + gap;
  }
  const k = 480 / cssW;
  const worldH = cssH * k;
  const floorY = clamp((cssH - dockH - 8) * k, Math.min(330, worldH - 60), worldH - 80);
  renderer.resize(cssW, cssH, floorY);
  game.resize(480, worldH, floorY);
}
let layoutQueued = false;
function queueLayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => { layoutQueued = false; layout(); });
}

// ───────────────────────────── HUD refresh ─────────────────────────────
function refreshSlots() {
  const d = S.state.data;
  $$('.slot').forEach((el, i) => {
    const o = OBJ_BY_ID[d.equipped[i]] || OBJECTS[0];
    const im = el.querySelector('img'); const src = `assets/emoji/${o.id}.svg`;
    if (im.getAttribute('src') !== src) im.src = src;
    el.classList.toggle('active', i === d.selectedSlot);
    el.setAttribute('aria-label', `Slot ${i + 1}: ${o.name}`);
    el.title = o.name;
  });
  const sel = S.equippedObject(); const rar = RARITY[sel.rarity];
  $('#slotName').textContent = sel.name;
  const sr = $('#slotRarity'); sr.textContent = rar.name; sr.style.setProperty('--rc', rar.color);
  const kind = sel.kind === 'hazard' ? 'Special' : sel.kind[0].toUpperCase() + sel.kind.slice(1);
  $('#smashSub').textContent = `${sel.name} · ${kind}`;
}

function refreshMissionChip() {
  const ms = S.activeMissions();
  const unclaimed = ms.filter(m => !m.claimed);
  const ready = unclaimed.some(m => m.progress.done);
  const claimed = ms.length - unclaimed.length;
  $('#missionChipCount').textContent = `${claimed}/3`;
  const chip = $('#missionChip'); chip.classList.toggle('ready', ready);
  const cur = [...unclaimed].sort((a, b) => (b.progress.done ? 1 : 0) - (a.progress.done ? 1 : 0))[0];
  if (!cur) {
    $('#missionChipLabel').textContent = 'All daily missions done!';
    $('#missionChipFill').style.width = '100%';
  } else {
    const def = MISSION_TYPES[cur.type];
    $('#missionChipLabel').textContent = def.label.replace('{t}', P.fmt(cur.target));
    $('#missionChipFill').style.width = Math.round(clamp(cur.progress.value / cur.target, 0, 1) * 100) + '%';
  }
}

let buffSig = '';
function updateBuffChips(force = false) {
  const buffs = game.getBuffs();
  const el = $('#buffChips');
  const sig = buffs.map(b => b.id).join('|');
  if (force || sig !== buffSig) {
    buffSig = sig;
    el.innerHTML = buffs.map(b => `<div class="buff" style="--bc:${b.color}"><img src="assets/emoji/${b.icon}.svg" alt="">${b.label} <span></span><i class="bfill"></i></div>`).join('');
    if (!buffs.length) return;
  }
  for (let i = 0; i < buffs.length; i++) {
    const n = el.children[i], b = buffs[i]; if (!n) continue;
    n.querySelector('span').textContent = `${Math.ceil(b.t)}s`;
    n.querySelector('.bfill').style.width = Math.round(clamp(b.t / (b.dur || 1), 0, 1) * 100) + '%';
  }
}

function refreshHud(immediate = false) {
  const d = S.state.data;
  $('#lvlNum').textContent = d.level;
  $('#lvlTitle').textContent = S.levelTitle(d.level);
  const need = xpNeeded(d.level);
  $('#xpFill').style.width = (clamp(d.xp / need, 0, 1) * 100).toFixed(1) + '%';
  if (immediate) displayedCoins = d.coins;
  $('#coinCount').textContent = P.fmt(displayedCoins);
  refreshSlots();
  $('#collectionCount').textContent = `${d.ownedObjects.length} / ${OBJECTS.length}`;
  $('#giftDot').hidden = !S.dailyRewardAmount().canClaim;
  const cratePool = OBJECTS.some(o => !d.ownedObjects.includes(o.id) && o.price > 0);
  $('#crateDot').hidden = !(cratePool && d.coins >= S.cratePrice());
  refreshMissionChip();
  updateBuffChips(true);
  updateHint();
  if (ui.sheetOpen) { $('#sheetCoins').textContent = P.fmt(d.coins); updateTabDots(); }
  if (ui.detailId && !$('#detailModal').hidden) renderDetail();
}

function updateTabDots() {
  const d = S.state.data;
  const ready = S.activeMissions().some(m => !m.claimed && m.progress.done)
    || MILESTONES.some(m => !d.milestones.includes(m.count) && d.ownedObjects.length >= m.count)
    || S.dailyRewardAmount().canClaim;
  $$('#sheetTabs .tab').forEach(t => {
    if (t.dataset.tab !== 'missions') return;
    let dot = t.querySelector('.tab-dot');
    if (ready && !dot) { dot = document.createElement('i'); dot.className = 'tab-dot'; t.appendChild(dot); }
    else if (!ready && dot) dot.remove();
  });
}

// ───────────────────────────── hint ─────────────────────────────
function updateHint() {
  const d = S.state.data, h = $('#hint');
  const show = loaded && d.flags.tutorialSeen && !d.flags.hintDone && game.ragdoll.state === 'idle'
    && $('#tutorial').hidden && !ui.sheetOpen && !game.ko;
  if (h.hidden === !show) return;
  h.hidden = !show;
}
function markHintDone() {
  const d = S.state.data;
  if (!d.flags.hintDone) { d.flags.hintDone = true; S.saveNow(); }
  updateHint();
}

// ───────────────────────────── tutorial ─────────────────────────────
function showTutorial() { loaded = true; $('#tutorial').hidden = false; updateHint(); }
function startGameFromTutorial() {
  sfx.unlock();
  $('#tutorial').hidden = true;
  const d = S.state.data;
  d.flags.tutorialSeen = true; S.saveNow();
  refreshHud(true); updateHint();
  if (S.dailyRewardAmount().canClaim) setTimeout(() => { if (!ui.sheetOpen && $('#dailyModal').hidden) openDaily(); }, 450);
}

// ───────────────────────────── sheet ─────────────────────────────
const TAB_TITLES = { objects: 'Collection', ragdolls: 'Dummies', upgrades: 'Upgrades', arenas: 'Arenas', missions: 'Missions' };

function openSheet(tab = 'objects') {
  if (!$('#tutorial').hidden) return;
  sfx.unlock();
  ui.sheetOpen = true;
  $('#sheet').hidden = false; $('#scrim').hidden = false;
  if (tab) ui.tab = tab;
  renderSheet(false);
}
function closeSheet() {
  ui.sheetOpen = false;
  $('#sheet').hidden = true; $('#scrim').hidden = true;
  ui.previews = [];
  closeDetail(); closeCrate();
}

function renderSheet(preserve) {
  const body = $('#sheetBody');
  $('#sheetTitle').textContent = TAB_TITLES[ui.tab] || 'Collection';
  $('#sheetCoins').textContent = P.fmt(S.state.data.coins);
  $$('#sheetTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === ui.tab));
  const top = preserve ? body.scrollTop : 0;
  ui.previews = [];
  let html = '';
  if (ui.tab === 'objects') html = P.objectsTabHtml(ui.filter);
  else if (ui.tab === 'ragdolls') html = P.ragdollsTabHtml();
  else if (ui.tab === 'upgrades') html = P.upgradesTabHtml();
  else if (ui.tab === 'arenas') html = P.arenasTabHtml();
  else if (ui.tab === 'missions') html = P.missionsTabHtml();
  body.innerHTML = html;
  if (ui.tab === 'ragdolls') initRagdollPreviews();
  bindSheetBody();
  body.scrollTop = preserve ? top : 0;
  updateTabDots();
}

function bindSheetBody() {
  const body = $('#sheetBody');
  const on = (sel, ev, fn) => body.querySelectorAll(sel).forEach(el => el.addEventListener(ev, fn));
  on('[data-crate-open]', 'click', () => { sfx.play('click'); openCrate(); });
  on('[data-filter]', 'click', e => { ui.filter = e.currentTarget.dataset.filter; sfx.play('click'); renderSheet(false); });
  on('[data-obj]', 'click', e => { sfx.play('click'); openDetail(e.currentTarget.dataset.obj); });
  on('[data-ms]', 'click', e => claimMilestone(Number(e.currentTarget.dataset.ms)));
  on('[data-ms-claim]', 'click', e => claimMilestone(Number(e.currentTarget.dataset.msClaim)));
  on('[data-rag-equip]', 'click', e => {
    const id = e.currentTarget.dataset.ragEquip, res = S.equipRagdoll(id);
    if (res.ok) { sfx.play('buy'); toast(`${RAG_BY_ID[id].name} is up next!`, 'good', 'ui_crown'); }
    else { sfxErr(); toast(res.reason || 'Cannot equip', 'bad'); }
  });
  on('[data-rag-buy]', 'click', e => {
    const id = e.currentTarget.dataset.ragBuy, res = S.buyRagdoll(id);
    if (res.ok) { sfx.play('buy'); toast(`${RAG_BY_ID[id].name} unlocked!`, 'gold', 'ui_crown'); }
    else { sfxErr(); toast(res.reason || 'Cannot buy yet', 'bad'); }
  });
  on('[data-rag-stage]', 'click', e => {
    const stage = e.currentTarget;
    if (e.target.closest('canvas')) { /* click through to the button below */ }
    const btn = stage.parentElement.querySelector('.rc-btn');
    if (btn && !btn.disabled) btn.click();
  });
  on('[data-upgrade]', 'click', e => {
    const id = e.currentTarget.dataset.upgrade, res = S.buyUpgrade(id);
    if (res.ok) { sfx.play('buy'); toast(`${res.item.name} upgraded to LV ${res.level}!`, 'good', 'ui_rocket'); }
    else { sfxErr(); toast(res.reason || 'Cannot upgrade yet', 'bad'); }
  });
  on('[data-arena]', 'click', e => {
    const id = e.currentTarget.dataset.arena, res = S.selectArena(id);
    if (res.ok) { sfx.play('click'); toast(`Arena set: ${ARENAS.find(a => a.id === id).name}`, 'good', 'ui_flag'); }
    else { sfxErr(); toast(res.reason || 'Locked', 'bad'); }
  });
  on('[data-daily-claim]', 'click', () => claimDaily());
  on('[data-mission]', 'click', e => {
    const res = S.claimMission(Number(e.currentTarget.dataset.mission));
    if (res.ok) {
      sfx.play('mission'); popCoin();
      toast(`Mission complete! +${P.fmt(res.coins)} coins · +${res.xp} XP`, 'gold', 'ui_flag');
      if (res.levelUps && res.levelUps.length) showLevelUp(res.levelUps);
    } else { sfxErr(); toast(res.reason || 'Not ready', 'bad'); }
  });
}

function claimMilestone(count) {
  const res = S.claimMilestone(count);
  if (res.ok) {
    sfx.play('mission'); popCoin();
    toast(`Collection reward! +${P.fmt(res.coins)} coins · +${res.xp} XP`, 'gold', 'ui_trophy');
    if (res.levelUps && res.levelUps.length) showLevelUp(res.levelUps);
  } else { sfxErr(); toast(res.reason || 'Not yet', 'bad'); }
}

// ───────────────────────────── ragdoll previews ─────────────────────────────
function initRagdollPreviews() {
  ui.previews = [];
  $$('[data-rag-canvas]').forEach(cv => {
    const def = RAG_BY_ID[cv.dataset.ragCanvas];
    if (def) ui.previews.push({ cv, def });
  });
  ui.previewT = 1.2; ui.previewAcc = 0;
  drawPreviews();
}
function drawPreviews() {
  for (const p of ui.previews) { try { renderRagdollPreview(p.cv, p.def, { time: ui.previewT }); } catch (e) { /* ignore */ } }
}

// ───────────────────────────── object detail ─────────────────────────────
function openDetail(id) {
  if (!OBJ_BY_ID[id]) return;
  ui.detailId = id; renderDetail();
  $('#detailModal').hidden = false;
}
function closeDetail() { ui.detailId = null; $('#detailModal').hidden = true; }
function renderDetail() {
  const o = OBJ_BY_ID[ui.detailId]; if (!o) return;
  const card = $('#detailCard');
  card.innerHTML = P.detailHtml(o);
  const close = card.querySelector('[data-close-detail]'); if (close) close.onclick = () => { sfx.play('click'); closeDetail(); };
  card.querySelectorAll('[data-detail-slot]').forEach(b => b.addEventListener('click', () => {
    const slot = Number(b.dataset.detailSlot);
    const res = S.equipObject(o.id, slot);
    if (res.ok) { sfx.play('click'); toast(`${o.name} equipped in slot ${slot + 1}!`, 'good'); }
  }));
  const eq = card.querySelector('[data-detail-equip]');
  if (eq) eq.addEventListener('click', () => {
    const slot = S.state.data.selectedSlot, res = S.equipObject(o.id, slot);
    if (res.ok) { sfx.play('buy'); toast(`${o.name} ready to SMASH!`, 'good'); closeDetail(); }
  });
  const buy = card.querySelector('[data-detail-buy]');
  if (buy) buy.addEventListener('click', () => {
    const res = S.buyObject(o.id);
    if (res.ok) { sfx.play('buy'); toast(`${o.name} unlocked & equipped!`, 'gold', 'ui_star2'); closeDetail(); }
    else { sfxErr(); toast(res.reason || 'Cannot buy yet', 'bad'); }
  });
}

// ───────────────────────────── mystery crate ─────────────────────────────
function openCrate() { if (ui.crateBusy) return; ui.crate = { mode: 'idle', item: null }; renderCrate(); $('#crateModal').hidden = false; }
function closeCrate() { if (ui.crateBusy) return; $('#crateModal').hidden = true; }
function renderCrate() {
  const card = $('#crateCard'); card.innerHTML = P.crateHtml(ui.crate);
  card.querySelectorAll('[data-crate-open], [data-crate-again]').forEach(b => b.addEventListener('click', attemptCrate));
  card.querySelectorAll('[data-crate-close]').forEach(b => b.addEventListener('click', () => { sfx.play('click'); closeCrate(); }));
}
function attemptCrate() {
  if (ui.crateBusy) return;
  const d = S.state.data;
  if (d.coins < S.cratePrice()) { sfxErr(); toast(`Need ${P.fmt(S.cratePrice() - d.coins)} more coins for a crate!`, 'bad', 'ui_coin'); return; }
  ui.crateBusy = true;
  sfx.play('click');
  const box = $('#crateCard .crate-box'); if (box) box.classList.add('open');
  const card = $('#crateCard'); card.querySelectorAll('button').forEach(b => { b.disabled = true; });
  setTimeout(() => {
    const res = S.buyCrate();
    ui.crateBusy = false;
    if (res.ok) {
      ui.crate = { mode: 'result', item: res.item };
      sfx.play('crate'); vibrate(20); popCoin();
      if ($('#crateModal').hidden) toast(`Crate: ${res.item.name} unlocked!`, 'gold', 'ui_gift');
      else renderCrate();
    } else {
      sfxErr(); toast(res.reason || 'No crate available', 'bad');
      ui.crate = { mode: 'idle', item: null }; renderCrate();
    }
  }, 480);
}

// ───────────────────────────── daily bonus ─────────────────────────────
function openDaily() { if (!$('#tutorial').hidden) return; renderDaily(); $('#dailyModal').hidden = false; }
function closeDaily() { $('#dailyModal').hidden = true; }
function renderDaily() {
  const card = $('#dailyCard'); card.innerHTML = P.dailyHtml();
  const big = card.querySelector('[data-daily-claim-big]'); if (big) big.addEventListener('click', claimDaily);
  const close = card.querySelector('[data-daily-close]'); if (close) close.addEventListener('click', () => { sfx.play('click'); closeDaily(); });
}
function claimDaily() {
  const res = S.claimDailyBonus();
  if (res.ok) {
    sfx.play('mission'); popCoin(); vibrate(15);
    toast(`Daily bonus: +${P.fmt(res.coins)} coins! Day ${res.streak} streak`, 'gold', 'ui_calendar');
  } else { sfxErr(); toast(res.reason || 'Already claimed today', 'bad'); }
  if (!$('#dailyModal').hidden) renderDaily();
}

// ───────────────────────────── settings ─────────────────────────────
function setToggle(el, on) { el.setAttribute('aria-checked', on ? 'true' : 'false'); }
function applySettings() {
  const st = S.state.data.settings;
  setToggle($('#toggleSound'), st.sound !== false);
  setToggle($('#toggleHaptics'), st.haptics !== false);
  sfx.setEnabled(st.sound !== false);
}
function openSettings() {
  applySettings();
  $('#resetConfirm').hidden = true;
  $('#settingsModal').hidden = false;
}
function closeSettings() { $('#settingsModal').hidden = true; $('#resetConfirm').hidden = true; }

// ───────────────────────────── state reactions ─────────────────────────────
S.onState((type, detail) => {
  if (type === 'reset') {
    ui.sheetOpen = false; $('#sheet').hidden = true; $('#scrim').hidden = true; ui.previews = [];
    closeDetail(); $('#crateModal').hidden = true; closeDaily(); closeSettings();
    closeModalEl($('#settingsModal'));
    displayedCoins = S.state.data.coins;
    game.setRagdoll(S.ragdollDef());
    game.setArena(S.arenaDef());
    applySettings(); hideBanners(); updateCombo(0); ui.filter = 'all'; ui.tab = 'objects';
    refreshHud(true);
    showTutorial();
    toast('Progress reset — fresh start!', 'gold');
    return;
  }
  refreshHud(true);
  if (type === 'settings') applySettings();
  if (type === 'buy-ragdoll' || type === 'ragdoll') game.setRagdoll(S.ragdollDef());
  if (type === 'arena') game.setArena(S.arenaDef());
  if (ui.sheetOpen) renderSheet(true);
});

// ───────────────────────────── input: canvas drag ─────────────────────────────
let dragId = null;
canvas.addEventListener('pointerdown', e => {
  if (dragId !== null || !$('#tutorial').hidden) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  sfx.unlock();
  const p = renderer.toWorld(e.clientX, e.clientY);
  if (game.grabStart(p.x, p.y)) {
    dragId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    e.preventDefault();
  }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== dragId) return;
  const p = renderer.toWorld(e.clientX, e.clientY);
  game.grabMove(p.x, p.y);
  e.preventDefault();
});
function endDrag(e) {
  if (e.pointerId !== dragId) return;
  dragId = null;
  game.grabEnd();
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('lostpointercapture', e => { if (e.pointerId === dragId) { dragId = null; game.grabEnd(); } });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ───────────────────────────── button wiring ─────────────────────────────
function wireButtons() {
  $('#btnStart').addEventListener('click', startGameFromTutorial);

  $('#btnSmash').addEventListener('click', () => {
    sfx.unlock();
    if (dragId !== null) return;
    if (game.ko) return;
    const def = S.equippedObject();
    if (!game.useObject(def)) sfxErr();
  });
  $('#btnMega').addEventListener('click', () => {
    sfx.unlock();
    if (!game.megaFling()) { if (!game.ko) sfxErr(); }
  });
  $('#btnFresh').addEventListener('click', () => {
    sfx.unlock();
    // Always responsive: an explicit reset also ends a KO celebration early (bonus is already paid).
    game.doRespawn(true);
  });
  $$('.slot').forEach(el => el.addEventListener('click', () => {
    sfx.unlock();
    const i = Number(el.dataset.slot);
    const id = S.state.data.equipped[i];
    const res = S.equipObject(id, i);
    if (res.ok) sfx.play('click');
  }));

  $('#btnCollection').addEventListener('click', () => { sfx.unlock(); sfx.play('click'); openSheet('objects'); });
  $('#missionChip').addEventListener('click', () => { sfx.unlock(); sfx.play('click'); openSheet('missions'); });
  $('#btnSettings').addEventListener('click', () => { sfx.unlock(); sfx.play('click'); openSettings(); });
  $('#btnGift').addEventListener('click', () => { sfx.unlock(); sfx.play('click'); openDaily(); });

  $('#sheetClose').addEventListener('click', () => { sfx.play('click'); closeSheet(); });
  $('#scrim').addEventListener('click', () => { sfx.play('click'); closeSheet(); });
  $$('#sheetTabs .tab').forEach(t => t.addEventListener('click', () => {
    if (ui.tab === t.dataset.tab) return;
    ui.tab = t.dataset.tab; sfx.play('click'); renderSheet(false);
  }));

  // generic data-close buttons (settings)
  $$('[data-close]').forEach(b => b.addEventListener('click', () => {
    sfx.play('click'); const m = document.getElementById(b.dataset.close); if (m) m.hidden = true;
  }));

  // toggles
  $('#toggleSound').addEventListener('click', () => {
    const cur = S.state.data.settings.sound !== false;
    S.updateSettings({ sound: !cur });
    if (!cur) { sfx.unlock(); sfx.play('click'); }
  });
  $('#toggleHaptics').addEventListener('click', () => {
    const cur = S.state.data.settings.haptics !== false;
    S.updateSettings({ haptics: !cur });
    sfx.play('click'); if (!cur) vibrate(20);
  });
  $('#btnResetAsk').addEventListener('click', () => { sfx.play('click'); $('#resetConfirm').hidden = false; });
  $('#btnResetCancel').addEventListener('click', () => { sfx.play('click'); $('#resetConfirm').hidden = true; });
  $('#btnResetConfirm').addEventListener('click', () => { S.resetSave(); });

  // click outside modal cards closes the modal (except during crate opening)
  [['#detailModal', closeDetail], ['#crateModal', closeCrate], ['#dailyModal', closeDaily], ['#settingsModal', closeSettings]].forEach(([sel, fn]) => {
    const ov = $(sel);
    ov.addEventListener('click', e => { if (e.target === ov) { sfx.play('click'); fn(); } });
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = ['#settingsModal', '#dailyModal', '#crateModal', '#detailModal'].map($).find(m => !m.hidden);
    if (open) { if (open.id === 'settingsModal') closeSettings(); else if (open.id === 'dailyModal') closeDaily(); else if (open.id === 'crateModal') closeCrate(); else closeDetail(); }
    else if (ui.sheetOpen) closeSheet();
  });
  document.addEventListener('gesturestart', e => e.preventDefault());
  app.addEventListener('dblclick', e => e.preventDefault());
}
function closeModalEl(el) { if (el) el.hidden = true; }

// ───────────────────────────── live HUD (every frame) ─────────────────────────────
let liveAcc = 0, buffAcc = 0, hintAcc = 0, lastSmashPct = -1, lastMegaPct = -1;
function updateLiveHud(dt) {
  const d = S.state.data;
  // animated coin counter
  if (displayedCoins !== d.coins) {
    const diff = d.coins - displayedCoins;
    if (Math.abs(diff) < 1.5) displayedCoins = d.coins;
    else displayedCoins += diff * Math.min(1, dt * 11);
    $('#coinCount').textContent = P.fmt(displayedCoins);
  }
  // cooldown overlays
  const sp = Math.round(clamp(game.smashCd / S.smashCooldown(), 0, 1) * 100);
  if (sp !== lastSmashPct) { lastSmashPct = sp; $('#smashCd').style.height = sp + '%'; $('#btnSmash').classList.toggle('cooling', sp > 0); }
  const mp = Math.round(clamp(game.flingCd / 3.2, 0, 1) * 100);
  if (mp !== lastMegaPct) { lastMegaPct = mp; $('#megaCd').style.height = mp + '%'; $('#btnMega').classList.toggle('cooling', mp > 0); }
  const rib = $('#comboRibbon');
  if (!rib.hidden) rib.style.setProperty('--combo', Math.round(clamp(game.comboTimer / S.comboWindow(), 0, 1) * 100) + '%');
  buffAcc += dt; if (buffAcc > 0.1) { buffAcc = 0; updateBuffChips(false); }
  hintAcc += dt; liveAcc += dt;
  if (hintAcc > 0.25) { hintAcc = 0; updateHint(); }
  if (liveAcc > 0.3) {
    liveAcc = 0; refreshMissionChip();
    if (ui.sheetOpen && $('#sheet').hidden === false) $('#sheetCoins').textContent = P.fmt(d.coins);
  }
  if (ui.previews.length && ui.sheetOpen && ui.tab === 'ragdolls') {
    ui.previewAcc += dt;
    if (ui.previewAcc > 0.09) { ui.previewAcc = 0; ui.previewT += 0.09; drawPreviews(); }
  }
}

// ───────────────────────────── frame loop ─────────────────────────────
function isPaused() {
  return !$('#tutorial').hidden || ui.sheetOpen || !$('#settingsModal').hidden || !$('#dailyModal').hidden
    || !$('#detailModal').hidden || !$('#crateModal').hidden || document.hidden;
}
let lastT = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000; lastT = now;
  if (!(dt > 0)) return;
  if (dt > 0.1) dt = 0.1;
  const paused = isPaused();
  if (!paused) {
    const d = S.state.data;
    d.stats.playSeconds = (d.stats.playSeconds || 0) + dt;
    acc += dt * game.timeScale;
    let guard = 0;
    while (acc >= STEP && guard < 8) { game.step(STEP); acc -= STEP; guard++; }
    if (acc > STEP) acc = 0;
  } else acc = 0;
  game.updateReal(dt);
  renderer.draw(game, dt);
  updateLiveHud(dt);
}

// ───────────────────────────── init & boot ─────────────────────────────
function init() {
  wireButtons();
  applySettings();
  refreshHud(true);
  new ResizeObserver(queueLayout).observe(app);
  new ResizeObserver(queueLayout).observe($('#hudBottom'));
  window.addEventListener('resize', queueLayout);
  window.addEventListener('orientationchange', () => setTimeout(queueLayout, 120));
  window.addEventListener('pagehide', () => S.saveNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) S.saveNow(); lastT = performance.now(); acc = 0; });
  // unlock audio on the first tap anywhere
  const unlock = () => { sfx.unlock(); };
  document.addEventListener('pointerdown', unlock, { passive: true, capture: true });
  // service worker for offline play
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
  }
}

async function boot() {
  const fill = $('#loadFill'), txt = $('#loadText');
  const slow = setTimeout(() => { if (txt) txt.textContent = 'Still loading icons… almost there!'; }, 4000);
  const fonts = (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1600))]) : Promise.resolve();
  try {
    await renderer.load(p => { fill.style.width = Math.round(p * 100) + '%'; });
    await fonts;
  } catch (e) { console.error(e); }
  clearTimeout(slow);
  fill.style.width = '100%';
  init();
  layout();
  loaded = true;
  requestAnimationFrame(frame);
  const lo = $('#loading'); lo.classList.add('out');
  setTimeout(() => { lo.hidden = true; }, 430);
  const d = S.state.data;
  if (!d.flags.tutorialSeen) {
    setTimeout(showTutorial, 300);
  } else {
    updateHint();
    if (S.dailyRewardAmount().canClaim && !ui.dailyAutoShown) { ui.dailyAutoShown = true; setTimeout(() => { if ($('#settingsModal').hidden) openDaily(); }, 700); }
  }
}

boot();
