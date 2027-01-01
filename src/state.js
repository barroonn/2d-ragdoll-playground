// Persistent progression, economy, daily missions and shop logic.
import {
  OBJECTS, OBJ_BY_ID, RAGDOLLS, RAG_BY_ID, ARENAS, ARENA_BY_ID, UPGRADES, UPGRADE_BY_ID,
  MILESTONES, LEVEL_TITLES, xpNeeded, upgradeCost,
} from './catalog.js';

const SAVE_KEY = '2d-ragdoll-playground-save-v1';

export const DEFAULT_STATS = {
  coinsEarned: 0, coinsSpent: 0, damageDealt: 0, kos: 0, maxCombo: 0, objectsUsed: 0,
  flings: 0, bestFling: 0, bestCombo: 0, playSeconds: 0, cratesOpened: 0, sessions: 0,
};

export function todayStr(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function dayBefore(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return todayStr(dt);
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const MISSION_TYPES = {
  earnCoins:  { stat: 'coinsEarned', label: 'Earn {t} coins', short: 'Earn coins', tint: '#ffb21c' },
  dealDamage: { stat: 'damageDealt', label: 'Deal {t} total damage', short: 'Deal damage', tint: '#ff6b2c' },
  kos:        { stat: 'kos', label: 'Knock out {t} dummies', short: 'Get KOs', tint: '#ff4d6d' },
  maxCombo:   { stat: 'maxCombo', label: 'Reach a {t}-hit combo', short: 'Hit combos', tint: '#bd6bff' },
  useObjects: { stat: 'objectsUsed', label: 'Use objects {t} times', short: 'Use objects', tint: '#3fa9ff' },
  flings:     { stat: 'flings', label: 'Fling the dummy {t} times', short: 'Fling dummy', tint: '#2de2a6' },
};

function makeMissions(level, dateStr, stats) {
  const rng = mulberry32(hashStr(dateStr));
  const types = Object.keys(MISSION_TYPES);
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [types[i], types[j]] = [types[j], types[i]]; }
  const chosen = types.slice(0, 3);
  return chosen.map((type, i) => {
    const L = level;
    let target, rewardCoins, rewardXp;
    switch (type) {
      case 'earnCoins': target = Math.round((350 + L * 95) / 10) * 10; rewardCoins = Math.round((220 + L * 36) / 10) * 10; rewardXp = 70 + L * 8; break;
      case 'dealDamage': target = Math.round((260 + L * 70) / 10) * 10; rewardCoins = Math.round((180 + L * 28) / 10) * 10; rewardXp = 60 + L * 7; break;
      case 'kos': target = 3 + Math.floor(L / 3); rewardCoins = Math.round((260 + L * 38) / 10) * 10; rewardXp = 80 + L * 9; break;
      case 'maxCombo': target = 5 + Math.min(16, Math.floor(L / 2)); rewardCoins = Math.round((240 + L * 34) / 10) * 10; rewardXp = 80 + L * 8; break;
      case 'useObjects': target = 10 + L * 2; rewardCoins = Math.round((170 + L * 24) / 10) * 10; rewardXp = 55 + L * 6; break;
      default: target = 5 + Math.floor(L / 2); rewardCoins = Math.round((170 + L * 24) / 10) * 10; rewardXp = 55 + L * 6; break;
    }
    return { id: `${dateStr}-${i}-${type}`, type, target, rewardCoins, rewardXp, claimed: false };
  });
}

function baselineFrom(stats) {
  const b = {}; for (const k of Object.keys(MISSION_TYPES)) b[MISSION_TYPES[k].stat] = stats[MISSION_TYPES[k].stat] || 0; return b;
}

function defaultState() {
  const now = todayStr();
  const stats = { ...DEFAULT_STATS };
  const upgrades = Object.fromEntries(UPGRADES.map(u => [u.id, 0]));
  return {
    version: 1, coins: 500, xp: 0, level: 1,
    ownedObjects: ['bowling_ball', 'anvil', 'tnt'],
    equipped: ['bowling_ball', 'anvil', 'tnt'],
    selectedSlot: 0,
    ownedRagdolls: ['rusty'], ragdoll: 'rusty',
    arena: 'warehouse',
    upgrades, stats,
    missions: { date: now, list: [], baseline: baselineFrom(stats) },
    milestones: [],
    dailyBonus: { lastClaim: '', streak: 0 },
    settings: { sound: true, haptics: true },
    flags: { tutorialSeen: false },
    createdAt: Date.now(),
  };
}

export const state = {
  data: defaultState(),
  listeners: new Set(),
};

export function onState(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }
function emit(type = 'change', detail = {}) { for (const fn of state.listeners) { try { fn(type, detail); } catch (e) { console.error(e); } } }

let saveTimer = null;
export function saveNow() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.data)); } catch (e) { /* storage unavailable */ }
}
function queueSave() { if (saveTimer) clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 180); }
function changed(type = 'change', detail = {}) { refreshDailies(); queueSave(); emit(type, detail); }

export function refreshDailies() {
  const d = state.data; const today = todayStr();
  if (!d.missions || d.missions.date !== today) {
    d.missions = { date: today, list: makeMissions(d.level, today, d.stats), baseline: baselineFrom(d.stats) };
  }
  if (!d.missions.list || d.missions.list.length === 0) {
    d.missions = { date: today, list: makeMissions(d.level, today, d.stats), baseline: baselineFrom(d.stats) };
  }
  // Daily bonus streak check (does not reset reward already claimed today)
  if (d.dailyBonus.lastClaim && d.dailyBonus.lastClaim !== today && d.dailyBonus.lastClaim !== dayBefore(today)) {
    d.dailyBonus.streak = 0;
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const base = defaultState();
      const merged = { ...base, ...parsed, stats: { ...base.stats, ...(parsed.stats || {}) }, settings: { ...base.settings, ...(parsed.settings || {}) }, flags: { ...base.flags, ...(parsed.flags || {}) }, upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) }, dailyBonus: { ...base.dailyBonus, ...(parsed.dailyBonus || {}) } };
      // sanitize arrays
      merged.ownedObjects = (merged.ownedObjects || []).filter(id => OBJ_BY_ID[id]);
      merged.equipped = (merged.equipped || []).filter(id => merged.ownedObjects.includes(id));
      while (merged.equipped.length < 3) merged.equipped.push(merged.ownedObjects[merged.equipped.length] || 'bowling_ball');
      merged.ownedRagdolls = (merged.ownedRagdolls || ['rusty']).filter(id => RAG_BY_ID[id]);
      if (!merged.ownedRagdolls.includes('rusty')) merged.ownedRagdolls.unshift('rusty');
      if (!merged.ownedRagdolls.includes(merged.ragdoll)) merged.ragdoll = 'rusty';
      if (!ARENA_BY_ID[merged.arena]) merged.arena = 'warehouse';
      merged.milestones = (merged.milestones || []).filter(n => MILESTONES.some(m => m.count === n));
      state.data = merged;
    }
  } catch (e) { state.data = defaultState(); }
  refreshDailies();
  state.data.stats.sessions = (state.data.stats.sessions || 0) + 1;
  queueSave();
  return state.data;
}

export function resetSave() {
  state.data = defaultState();
  refreshDailies();
  saveNow();
  emit('reset');
}

// ── progression helpers ──
export function levelTitle(level) { return LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)] || 'Ragdoll Legend'; }
export function upg(id) { return state.data.upgrades[id] || 0; }
export function flingMult() { return 1 + 0.10 * upg('fling'); }
export function damageMult() { return 1 + 0.10 * upg('damage'); }
export function coinMult() { return 1 + 0.12 * upg('coins'); }
export function comboWindow() { return 2.5 + 0.25 * upg('combo'); }
export function critChance() { return 0.05 * upg('crit'); }
export function smashCooldown() { return Math.max(0.42, 0.95 - 0.07 * upg('cooldown')); }
export function arenaDef() { return ARENA_BY_ID[state.data.arena] || ARENAS[0]; }
export function ragdollDef() { return RAG_BY_ID[state.data.ragdoll] || RAGDOLLS[0]; }
export function equippedObject(slot = state.data.selectedSlot) { return OBJ_BY_ID[state.data.equipped[slot]] || OBJECTS[0]; }
export function currentUpgradeCost(u) { const lvl = upg(u.id); return lvl >= u.max ? null : upgradeCost(u, lvl); }

export function addXp(amount) {
  const d = state.data; if (amount <= 0) return [];
  d.xp += Math.round(amount);
  const ups = [];
  let guard = 0;
  while (d.xp >= xpNeeded(d.level) && d.level < 60 && guard++ < 20) {
    d.xp -= xpNeeded(d.level); d.level += 1;
    const reward = 80 + d.level * 20;
    d.coins += reward; d.stats.coinsEarned += reward;
    const unlocks = [];
    for (const a of ARENAS) if (a.lv === d.level) unlocks.push(`Arena: ${a.name}`);
    for (const o of OBJECTS) if (o.lv === d.level && o.rarity !== 'common' && o.lv >= 3) { /* availability only */ }
    ups.push({ level: d.level, reward, unlocks });
  }
  if (ups.length) queueSave();
  return ups;
}

export function grantCoins(amount, countsForMission = true) {
  const n = Math.max(0, Math.round(amount)); if (!n) return 0;
  state.data.coins += n; if (countsForMission) state.data.stats.coinsEarned += n;
  queueSave(); return n;
}

export function updateSettings(patch) { Object.assign(state.data.settings, patch); changed('settings'); }

export function buyObject(id) {
  const d = state.data, o = OBJ_BY_ID[id]; if (!o) return { ok: false, reason: 'Unknown object' };
  if (d.ownedObjects.includes(id)) return { ok: false, reason: 'Already owned' };
  if (d.level < o.lv) return { ok: false, reason: `Reach level ${o.lv} first` };
  if (d.coins < o.price) return { ok: false, reason: 'Not enough coins' };
  d.coins -= o.price; d.stats.coinsSpent += o.price; d.ownedObjects.push(id);
  d.equipped[d.selectedSlot] = id;
  changed('buy-object', { id }); return { ok: true, item: o };
}

export function equipObject(id, slot = state.data.selectedSlot) {
  const d = state.data, o = OBJ_BY_ID[id]; if (!o || !d.ownedObjects.includes(id)) return { ok: false, reason: 'Not owned' };
  if (d.level < o.lv) return { ok: false, reason: `Unlocks at level ${o.lv}` };
  slot = Math.max(0, Math.min(2, slot)); d.selectedSlot = slot; d.equipped[slot] = id;
  changed('equip', { id, slot }); return { ok: true };
}

export function buyRagdoll(id) {
  const d = state.data, r = RAG_BY_ID[id]; if (!r) return { ok: false, reason: 'Unknown ragdoll' };
  if (d.ownedRagdolls.includes(id)) return { ok: false, reason: 'Already owned' };
  if (d.level < r.lv) return { ok: false, reason: `Reach level ${r.lv} first` };
  if (d.coins < r.price) return { ok: false, reason: 'Not enough coins' };
  d.coins -= r.price; d.stats.coinsSpent += r.price; d.ownedRagdolls.push(id); d.ragdoll = id;
  changed('buy-ragdoll', { id }); return { ok: true, item: r };
}
export function equipRagdoll(id) {
  const d = state.data; if (!d.ownedRagdolls.includes(id)) return { ok: false, reason: 'Not owned' };
  d.ragdoll = id; changed('ragdoll', { id }); return { ok: true };
}

export function arenaUnlocked(a) { return state.data.level >= a.lv; }
export function selectArena(id) {
  const d = state.data, a = ARENA_BY_ID[id]; if (!a) return { ok: false, reason: 'Unknown arena' };
  if (d.level < a.lv) return { ok: false, reason: `Reach level ${a.lv} to unlock` };
  d.arena = id; changed('arena', { id }); return { ok: true };
}

export function buyUpgrade(id) {
  const d = state.data, u = UPGRADE_BY_ID[id]; if (!u) return { ok: false, reason: 'Unknown upgrade' };
  const lvl = upg(id); if (lvl >= u.max) return { ok: false, reason: 'Already maxed' };
  const cost = upgradeCost(u, lvl); if (d.coins < cost) return { ok: false, reason: 'Not enough coins' };
  d.coins -= cost; d.stats.coinsSpent += cost; d.upgrades[id] = lvl + 1;
  changed('upgrade', { id, level: lvl + 1 }); return { ok: true, item: u, cost, level: lvl + 1 };
}

export function cratePrice() { return 750; }
export function buyCrate() {
  const d = state.data, price = cratePrice();
  if (d.coins < price) return { ok: false, reason: 'Not enough coins' };
  const owned = new Set(d.ownedObjects);
  const pool = OBJECTS.filter(o => !owned.has(o.id) && o.price > 0 && o.lv <= Math.max(2, d.level + 1));
  if (!pool.length) return { ok: false, reason: 'Collection complete!' };
  const weights = { common: 44, rare: 30, epic: 17, legendary: 8, mythic: 1.5 };
  const buckets = {}; let total = 0;
  for (const o of pool) { const w = weights[o.rarity] || 1; (buckets[o.rarity] ||= []).push(o); total += w; }
  // bucket weights only for non-empty buckets
  let roll = Math.random() * Object.keys(buckets).reduce((s, k) => s + weights[k], 0);
  let picked = null;
  for (const [rar, list] of Object.entries(buckets)) { roll -= weights[rar]; if (roll <= 0) { picked = list[Math.floor(Math.random() * list.length)]; break; } }
  if (!picked) picked = pool[Math.floor(Math.random() * pool.length)];
  d.coins -= price; d.stats.coinsSpent += price; d.stats.cratesOpened += 1; d.ownedObjects.push(picked.id);
  if (d.level >= picked.lv) d.equipped[d.selectedSlot] = picked.id;
  changed('crate', { id: picked.id }); return { ok: true, item: picked };
}

// ── missions ──
export function missionProgress(m) {
  const d = state.data; const def = MISSION_TYPES[m.type]; if (!def) return { value: 0, target: m.target, done: false };
  const base = d.missions.baseline[def.stat] ?? 0; const cur = d.stats[def.stat] ?? 0;
  const value = Math.max(0, Math.min(m.target, cur - base));
  return { value, target: m.target, done: value >= m.target };
}
export function claimMission(index) {
  const d = state.data; const m = d.missions.list[index]; if (!m || m.claimed) return { ok: false, reason: 'Nothing to claim' };
  const p = missionProgress(m); if (!p.done) return { ok: false, reason: 'Mission not complete yet' };
  m.claimed = true; d.coins += m.rewardCoins; d.stats.coinsEarned += m.rewardCoins;
  const ups = addXp(m.rewardXp);
  changed('mission', { index, mission: m, levelUps: ups }); return { ok: true, coins: m.rewardCoins, xp: m.rewardXp, levelUps: ups };
}
export function activeMissions() {
  return state.data.missions.list.map((m, i) => ({ ...m, index: i, progress: missionProgress(m) }));
}
export function claimMilestone(count) {
  const d = state.data, ms = MILESTONES.find(m => m.count === count); if (!ms) return { ok: false, reason: 'Unknown milestone' };
  if (d.milestones.includes(count)) return { ok: false, reason: 'Already claimed' };
  if (d.ownedObjects.length < count) return { ok: false, reason: `Own ${count} objects first` };
  d.milestones.push(count); d.coins += ms.coins; d.stats.coinsEarned += ms.coins;
  const ups = addXp(ms.xp);
  changed('milestone', { count, levelUps: ups }); return { ok: true, coins: ms.coins, xp: ms.xp, levelUps: ups };
}

export function dailyRewardAmount() {
  const d = state.data; const today = todayStr();
  let streak = d.dailyBonus.streak || 0;
  if (d.dailyBonus.lastClaim !== today) {
    const continues = d.dailyBonus.lastClaim === dayBefore(today);
    streak = continues ? Math.min(7, streak + 1) : 1;
  }
  return { canClaim: d.dailyBonus.lastClaim !== today, streak: Math.max(1, streak), coins: 150 + Math.min(7, Math.max(1, streak)) * 50 };
}
export function claimDailyBonus() {
  const d = state.data, today = todayStr(); if (d.dailyBonus.lastClaim === today) return { ok: false, reason: 'Already claimed today' };
  const info = dailyRewardAmount();
  d.dailyBonus.lastClaim = today; d.dailyBonus.streak = info.streak; d.coins += info.coins; d.stats.coinsEarned += info.coins;
  changed('daily', { coins: info.coins, streak: info.streak }); return { ok: true, coins: info.coins, streak: info.streak };
}

// Engine-facing stat bump: saves lazily, missions read stats on render.
export function bumpStat(key, amount) {
  const d = state.data; d.stats[key] = (d.stats[key] || 0) + amount;
  if (key === 'maxCombo' && d.stats.maxCombo > (d.stats.bestCombo || 0)) d.stats.bestCombo = d.stats.maxCombo;
  if (key === 'flings' && amount > 0 && d.stats.bestFling === 0) { /* noop */ }
  queueSave();
}
export function recordFling(power) {
  const d = state.data; d.stats.flings += 1; if (power > (d.stats.bestFling || 0)) d.stats.bestFling = Math.round(power);
  queueSave();
}
export function notify(kind = 'change', detail = {}) { emit(kind, detail); queueSave(); }
