// HTML builders for the collection sheet, detail modals, crate and daily bonus.
import {
  OBJECTS, CATEGORIES, RARITY, RAGDOLLS, ARENAS, UPGRADES, MILESTONES,
  OBJ_BY_ID, categoryById,
} from './catalog.js';
import * as S from './state.js';
import { MISSION_TYPES } from './state.js';

export const ARENA_ICONS = { warehouse: 'ui_arena_factory', rooftop: 'ui_arena_city', frozen: 'ui_arena_ice', lava: 'ui_arena_lava', space: 'ui_arena_space', toy: 'ui_arena_toy' };
export const UPGRADE_STYLES = {
  fling: ['#ff9a3d', '#8a3208'], damage: ['#ff5d6e', '#8a1226'], coins: ['#f2c230', '#8a6208'],
  combo: ['#38bdf8', '#0e5a8a'], crit: ['#b388ff', '#4c1d95'], cooldown: ['#4fe07a', '#14612f'],
};
const MISSION_ICONS = { earnCoins: 'ui_coin', dealDamage: 'ui_burst', kos: 'ui_crown', maxCombo: 'ui_fire', useObjects: 'ui_smash', flings: 'ui_rocket' };
const KIND_LABEL = { projectile: 'Projectile', drop: 'Drop', explosive: 'Explosive', vehicle: 'Vehicle', creature: 'Creature', hazard: 'Hazard' };

export function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
export function hexA(hex, a) {
  const h = (hex || '#9fb2cc').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function rarStyle(rarity) {
  const r = RARITY[rarity] || RARITY.common;
  return `--rc:${r.color};--rc-b:${hexA(r.color, 0.62)};--rc-g:${r.glow}`;
}
export const icon = id => `assets/emoji/${id}.svg`;

// ───────────────────────────── OBJECTS TAB ─────────────────────────────
export function objectsTabHtml(filter = 'all') {
  const d = S.state.data;
  const ownedCount = d.ownedObjects.length;
  const list = filter === 'all' ? OBJECTS : OBJECTS.filter(o => o.cat === filter);
  const chips = [
    `<button class="fchip ${filter === 'all' ? 'active' : ''}" data-filter="all">All · ${ownedCount}/${OBJECTS.length}</button>`,
    ...CATEGORIES.map(c => `<button class="fchip ${filter === c.id ? 'active' : ''}" data-filter="${c.id}"><img src="${icon(c.icon)}" alt="">${c.name}</button>`),
  ].join('');
  const cards = list.map(o => {
    const owned = d.ownedObjects.includes(o.id), locked = d.level < o.lv, eq = d.equipped.includes(o.id);
    return `<button class="obj-card ${owned ? 'owned' : ''} ${locked && !owned ? 'locked' : ''} ${eq ? 'equipped' : ''}" data-obj="${o.id}" style="${rarStyle(o.rarity)}">
      <span class="oc-rar"${eq ? ' style="visibility:hidden"' : ''}>${RARITY[o.rarity].name}</span>
      ${locked && !owned ? `<span class="oc-lock"><img src="${icon('ui_lock')}" alt="">Lv ${o.lv}</span>` : eq ? `<span class="oc-eq">EQUIPPED</span>` : ''}
      <img class="oc-ico" src="${icon(o.id)}" alt="" draggable="false">
      <span class="oc-name">${o.name}</span>
      ${owned ? `<span class="oc-foot owned"><img src="${icon('ui_check')}" alt="">OWNED</span>` : `<span class="oc-foot"><img src="${icon('ui_coin')}" alt="">${fmt(o.price)}</span>`}
    </button>`;
  }).join('');
  const milestones = MILESTONES.map(m => {
    const claimed = d.milestones.includes(m.count), ready = !claimed && ownedCount >= m.count;
    return `<button class="ms-item ${claimed ? 'claimed' : ready ? 'ready' : ''}" data-ms="${m.count}">
      <span class="ms-n">${m.count}</span><span class="ms-c"><img src="${icon('ui_coin')}" alt="">${fmt(m.coins)}</span>
      ${ready ? '<span class="tag">CLAIM</span>' : ''}
    </button>`;
  }).join('');
  return `
    <div class="crate-promo">
      <div class="cp-ico"><img src="${icon('ui_gift')}" alt=""></div>
      <div class="cp-text"><b>Mystery Crate</b><span>One guaranteed new object — any rarity!</span></div>
      <button class="btn-buy" data-crate-open><img src="${icon('ui_coin')}" alt="">${fmt(S.cratePrice())}</button>
    </div>
    <div class="filter-row">${chips}</div>
    <div class="progress-line"><span>Showing <b>${list.length}</b> ${filter === 'all' ? 'objects' : 'in ' + categoryById(filter).name}</span><span>Owned <b>${ownedCount} / ${OBJECTS.length}</b></span></div>
    <div class="obj-grid">${cards}</div>
    <div class="ms-strip">
      <div class="ms-head"><b>Collection Rewards</b><span>Own more, earn big!</span></div>
      <div class="ms-row">${milestones}</div>
    </div>`;
}

// ───────────────────────────── RAGDOLLS TAB ─────────────────────────────
export function ragdollsTabHtml() {
  const d = S.state.data;
  const cards = RAGDOLLS.map(r => {
    const owned = d.ownedRagdolls.includes(r.id), selected = d.ragdoll === r.id, locked = d.level < r.lv;
    let btn;
    if (selected) btn = `<button class="btn-buy selected rc-btn" disabled>EQUIPPED</button>`;
    else if (owned) btn = `<button class="btn-buy owned rc-btn" data-rag-equip="${r.id}">EQUIP</button>`;
    else if (locked) btn = `<button class="btn-buy locked rc-btn" disabled><img src="${icon('ui_lock')}" alt="">LV ${r.lv}</button>`;
    else btn = `<button class="btn-buy rc-btn" data-rag-buy="${r.id}"><img src="${icon('ui_coin')}" alt="">${fmt(r.price)}</button>`;
    const stateBadge = selected ? `<span class="rc-state ok"><img src="${icon('ui_check')}" alt="">ACTIVE</span>` : owned ? `<span class="rc-state ok">OWNED</span>` : locked ? `<span class="rc-state"><img src="${icon('ui_lock')}" alt="">LV ${r.lv}</span>` : '';
    return `<div class="rag-card ${owned ? 'owned' : ''} ${selected ? 'selected' : ''} ${locked && !owned ? 'locked' : ''}" style="${rarStyle(r.rarity)}">
      <div class="rc-stage" data-rag-stage="${r.id}"><canvas data-rag-canvas="${r.id}"></canvas><span class="rc-rar">${RARITY[r.rarity].name}</span>${stateBadge}</div>
      <div class="rc-info">
        <span class="rc-name">${r.name}</span>
        <span class="rc-tag">${r.tag}</span>
        <span class="rc-desc">${r.desc}</span>
        ${btn}
      </div>
    </div>`;
  }).join('');
  return `<div class="progress-line"><span>Pick your crash-test legend</span><span>Owned <b>${d.ownedRagdolls.length} / ${RAGDOLLS.length}</b></span></div><div class="rag-grid">${cards}</div>`;
}

// ───────────────────────────── UPGRADES TAB ─────────────────────────────
export function upgradesTabHtml() {
  const d = S.state.data;
  const list = UPGRADES.map(u => {
    const lvl = S.upg(u.id), maxed = lvl >= u.max, cost = maxed ? null : S.currentUpgradeCost(u);
    const afford = cost !== null && d.coins >= cost;
    const [c1, c2] = UPGRADE_STYLES[u.id] || ['#38bdf8', '#0e5a8a'];
    const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    const btn = maxed
      ? `<button class="btn-buy selected" disabled>MAXED</button>`
      : `<button class="btn-buy ${afford ? '' : 'locked'}" data-upgrade="${u.id}"><img src="${icon('ui_coin')}" alt="">${fmt(cost)}</button>`;
    return `<div class="upg-card">
      <div class="upg-ico" style="--uc-l:${c1};--uc-d:${c2}"><img src="${icon('ui_' + u.icon)}" alt=""></div>
      <div class="upg-info">
        <div class="upg-top"><span class="upg-name">${u.name}</span><span class="upg-lv">LV ${lvl} / ${u.max}</span></div>
        <div class="upg-pips">${pips}</div>
        <div class="upg-desc">${u.desc}</div>
        <span class="upg-eff">${u.effect} per level</span>
      </div>
      <div class="upg-buy">${btn}</div>
    </div>`;
  }).join('');
  return `<div class="progress-line"><span>Permanent power-ups</span><span>Spend coins wisely!</span></div><div class="upg-list">${list}</div>`;
}

// ───────────────────────────── ARENAS TAB ─────────────────────────────
export function arenasTabHtml() {
  const d = S.state.data;
  const list = ARENAS.map(a => {
    const unlocked = d.level >= a.lv, selected = d.arena === a.id;
    const mods = [];
    if (a.mods.gravity !== 1) mods.push(`Gravity ×${a.mods.gravity}`);
    if (a.mods.wind) mods.push(`Wind ${a.mods.wind}`);
    if (a.mods.friction < 0.2) mods.push('Ice floor');
    else if (a.mods.friction < 0.72) mods.push('Slippery');
    if (a.mods.bounce >= 0.5) mods.push('Super bouncy');
    else if (a.mods.bounce >= 0.36) mods.push('Bouncy');
    if (!mods.length) mods.push('Balanced');
    const modHtml = mods.map(m => `<span>${m}</span>`).join('');
    const btn = selected
      ? `<button class="btn-buy selected" disabled>SELECTED</button>`
      : unlocked ? `<button class="btn-buy owned" data-arena="${a.id}">SELECT</button>` : `<button class="btn-buy locked" disabled><img src="${icon('ui_lock')}" alt="">LV ${a.lv}</button>`;
    const foot = selected
      ? `<span class="arena-lv"><img src="${icon('ui_check')}" alt="">Now playing</span>`
      : unlocked ? `<span class="arena-lv">Unlocked</span>` : `<span class="arena-lv"><img src="${icon('ui_lock')}" alt="">Unlocks at level ${a.lv}</span>`;
    return `<div class="arena-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}">
      <div class="arena-thumb" style="background:linear-gradient(180deg, ${a.theme[0]} 0%, ${a.theme[1]} 62%, ${a.theme[2]} 100%)">
        <img src="${icon(ARENA_ICONS[a.id])}" alt="">
        <span class="at-coin">+${Math.round(a.coinBonus * 100)}% coins</span>
      </div>
      <div class="arena-info">
        <span class="arena-name">${a.name}</span>
        <div class="arena-mods">${modHtml}</div>
        <span class="arena-desc">${a.desc}</span>
        <div class="arena-foot">${foot}${btn}</div>
      </div>
    </div>`;
  }).join('');
  return `<div class="progress-line"><span>Arenas change physics &amp; payouts</span><span>${ARENAS.filter(a => d.level >= a.lv).length} / ${ARENAS.length} unlocked</span></div><div class="arena-list">${list}</div>`;
}

// ───────────────────────────── MISSIONS TAB ─────────────────────────────
export function missionsTabHtml() {
  const d = S.state.data;
  const daily = S.dailyRewardAmount();
  const dailyMini = `<div class="daily-card-mini">
    <div class="dm-ico"><img src="${icon('ui_calendar')}" alt=""></div>
    <div class="dm-info"><b>Daily Bonus · Day ${daily.streak}</b><span>${daily.canClaim ? `Claim ${fmt(daily.coins)} coins — keep that streak alive!` : `Claimed today! Come back tomorrow for Day ${Math.min(7, daily.streak + 1)}.`}</span></div>
    ${daily.canClaim ? `<button class="btn-buy" data-daily-claim><img src="${icon('ui_coin')}" alt="">${fmt(daily.coins)}</button>` : `<button class="btn-buy selected" disabled>DONE</button>`}
  </div>`;

  const missions = S.activeMissions().map(m => {
    const def = MISSION_TYPES[m.type]; const p = m.progress;
    const pct = Math.min(100, Math.round(p.value / p.target * 100));
    let btn;
    if (m.claimed) btn = `<button class="btn-buy selected" disabled>DONE</button>`;
    else if (p.done) btn = `<button class="btn-buy done" data-mission="${m.index}">CLAIM</button>`;
    else btn = `<button class="btn-buy locked" disabled>${pct}%</button>`;
    return `<div class="mission-card ${p.done && !m.claimed ? 'done' : ''} ${m.claimed ? 'claimed' : ''}">
      <div class="m-ico" style="background:linear-gradient(180deg, ${hexA(def.tint, 0.5)}, rgba(0,0,0,.3))"><img src="${icon(MISSION_ICONS[m.type] || 'ui_flag')}" alt=""></div>
      <div class="m-info">
        <div class="m-title">${def.label.replace('{t}', m.target)}</div>
        <div class="m-rewards"><span><img src="${icon('ui_coin')}" alt="">+${fmt(m.rewardCoins)}</span><span class="xp">+${m.rewardXp} XP</span></div>
        <div class="m-track"><div class="m-fill" style="width:${pct}%;--mc:${def.tint}"></div></div>
        <div class="m-prog">${fmt(p.value)} / ${fmt(p.target)}</div>
      </div>
      <div class="m-btn">${btn}</div>
    </div>`;
  }).join('');

  const ownedCount = d.ownedObjects.length;
  const mss = MILESTONES.map(m => {
    const claimed = d.milestones.includes(m.count), done = ownedCount >= m.count;
    let btn;
    if (claimed) btn = `<button class="btn-buy selected" disabled>DONE</button>`;
    else if (done) btn = `<button class="btn-buy done" data-ms-claim="${m.count}">CLAIM</button>`;
    else btn = `<button class="btn-buy locked" disabled>${ownedCount}/${m.count}</button>`;
    return `<div class="mission-card ${done && !claimed ? 'done' : ''} ${claimed ? 'claimed' : ''}">
      <div class="m-ico" style="background:linear-gradient(180deg, rgba(255,196,70,.45), rgba(0,0,0,.3))"><img src="${icon('ui_medal')}" alt=""></div>
      <div class="m-info">
        <div class="m-title">Collect ${m.count} objects</div>
        <div class="m-rewards"><span><img src="${icon('ui_coin')}" alt="">+${fmt(m.coins)}</span><span class="xp">+${m.xp} XP</span></div>
        <div class="m-track"><div class="m-fill" style="width:${Math.min(100, ownedCount / m.count * 100)}%;--mc:#ffd34d"></div></div>
        <div class="m-prog">${ownedCount} / ${m.count} owned</div>
      </div>
      <div class="m-btn">${btn}</div>
    </div>`;
  }).join('');

  const st = d.stats;
  const cells = [
    [fmt(st.kos || 0), 'Knockouts'], [fmt(st.maxCombo || 0), 'Best combo'], [fmt(st.damageDealt || 0), 'Damage dealt'],
    [fmt(st.objectsUsed || 0), 'Objects used'], [fmt(st.flings || 0), 'Flings'], [fmt(st.bestFling || 0), 'Best fling'],
    [fmt(st.cratesOpened || 0), 'Crates opened'], [fmt(st.coinsEarned || 0), 'Coins earned'], [fmt(st.sessions || 0), 'Play sessions'],
  ];
  const stats = cells.map(([v, l]) => `<div class="stat-cell"><b>${v}</b><span>${l}</span></div>`).join('');
  return `${dailyMini}
    <div class="sec-label"><b>Daily Missions</b><span>Resets at midnight</span></div>
    ${missions}
    <div class="sec-label"><b>Collection Milestones</b><span>Owned ${ownedCount} / ${OBJECTS.length}</span></div>
    ${mss}
    <div class="sec-label"><b>Lifetime Stats</b><span>Bragging rights</span></div>
    <div class="stats-grid">${stats}</div>`;
}

// ───────────────────────────── DETAIL MODAL ─────────────────────────────
export function detailHtml(o) {
  const d = S.state.data, owned = d.ownedObjects.includes(o.id), locked = d.level < o.lv;
  const rar = RARITY[o.rarity], cat = categoryById(o.cat), slot = d.selectedSlot, inSlot = d.equipped[slot] === o.id;

  // stat rows
  const dmg = o.exD ?? o.dmg ?? 0;
  const blast = o.exR || 0;
  const knock = Math.round(o.knock ?? (o.force ? o.force * 0.45 : 0));
  const spd = o.speed || 0;
  const dur = o.dur || 0;
  const rows = [];
  if (dmg) rows.push(['Damage', dmg, Math.min(1, dmg / 75), String(Math.round(dmg))]);
  if (o.kind === 'hazard' && dur) rows.push(['Duration', dur, Math.min(1, dur / 8), dur + 's']);
  if (knock) rows.push(['Knockback', knock, Math.min(1, knock / 1500), String(knock)]);
  if (o.force && !knock) rows.push(['Force', o.force, Math.min(1, o.force / 2800), String(Math.round(o.force))]);
  if (spd) rows.push(['Speed', spd, Math.min(1, spd / 1500), String(spd)]);
  if (blast) rows.push(['Blast Radius', blast, Math.min(1, blast / 345), String(blast)]);
  if (o.mass && rows.length < 5) rows.push(['Mass', o.mass, Math.min(1, o.mass / 20), String(o.mass)]);
  const stats = rows.slice(0, 4).map(([l, v, f, txt]) => `<div class="dstat"><span class="ds-l">${l}</span><span class="ds-t"><i class="ds-f" style="width:${Math.max(6, Math.round(f * 100))}%;--dc:${rar.color}"></i></span><span class="ds-v">${txt}</span></div>`).join('');

  const tags = [`<span>${KIND_LABEL[o.kind] || o.kind}</span>`, `<span>${cat.name}</span>`];
  if (o.homing) tags.push('<span>Homing</span>');
  if (o.cluster) tags.push(`<span>${o.cluster + 1}× Chain Blasts</span>`);
  if (o.exR) tags.push('<span>Burst</span>');
  if (o.dur >= 5) tags.push('<span>Long Lasting</span>');

  let actions;
  if (owned) {
    const pick = [0, 1, 2].map(i => `<button class="slot-pick-btn ${d.equipped[i] === o.id ? 'on' : ''}" data-detail-slot="${i}">${d.equipped[i] === o.id ? `<img src="${icon('ui_check')}" alt="">` : ''}SLOT ${i + 1}</button>`).join('');
    actions = `<div class="slot-pick">${pick}</div>` + (inSlot
      ? `<button class="btn-buy selected" disabled>EQUIPPED IN SLOT ${slot + 1}</button>`
      : `<button class="btn-buy" data-detail-equip><img src="${icon('ui_check')}" alt="">EQUIP IN SLOT ${slot + 1}</button>`);
  } else if (locked) {
    actions = `<button class="btn-buy locked" disabled><img src="${icon('ui_lock')}" alt="">UNLOCKS AT LEVEL ${o.lv}</button><div class="detail-note">Keep smashing to level up!</div>`;
  } else {
    const afford = d.coins >= o.price;
    actions = `<button class="btn-buy ${afford ? '' : 'locked'}" data-detail-buy><img src="${icon('ui_coin')}" alt="">BUY · ${fmt(o.price)}</button><div class="detail-note">${afford ? `Buys &amp; equips into slot ${slot + 1}` : `You need ${fmt(o.price - d.coins)} more coins`}</div>`;
  }

  return `<div class="detail-top" style="${rarStyle(o.rarity)}">
      <button class="icon-btn close-btn detail-close" data-close-detail aria-label="Close"><svg class="ico-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <img class="detail-ico" src="${icon(o.id)}" alt="">
      <span class="detail-rar">${rar.name} · ${o.kind === 'hazard' ? 'Special' : KIND_LABEL[o.kind] || ''}</span>
      <h3 class="detail-name">${o.name}</h3>
      <span class="detail-cat">${cat.name}</span>
    </div>
    <p class="detail-desc">${o.desc}</p>
    <div class="detail-stats">${stats}</div>
    <div class="detail-tags">${tags.join('')}</div>
    <div class="detail-actions">${actions}</div>`;
}

// ───────────────────────────── CRATE MODAL ─────────────────────────────
export function crateHtml(st) {
  const price = S.cratePrice();
  const odds = [['Common', 44, '#9fb2cc'], ['Rare', 30, '#3fa9ff'], ['Epic', 17, '#bd6bff'], ['Legendary', 8, '#ffb21c'], ['Mythic', 1.5, '#ff4d6d']]
    .map(([n, w, c]) => `<span style="color:${c}">${n}</span>`).join('');
  if (st.mode === 'result' && st.item) {
    const o = st.item, r = RARITY[o.rarity];
    return `<span class="crate-kicker">CRATE OPENED!</span>
      <h3 class="crate-title" style="color:${r.color}">${r.name}!</h3>
      <div class="crate-stage" style="${rarStyle(o.rarity)}">
        <div class="rays"></div>
        <div class="crate-item"><img src="${icon(o.id)}" alt=""><b>${o.name}</b><span>${r.name} · ${KIND_LABEL[o.kind] || ''}</span></div>
      </div>
      <p class="crate-desc"><b>${o.name}</b> is now yours! ${o.lv > S.state.data.level ? `It unlocks for use at level ${o.lv}.` : 'Equip it from your collection.'}</p>
      <div class="crate-actions">
        <button class="btn-primary" data-crate-close>AWESOME!</button>
        <button class="btn-ghost" data-crate-again><img src="${icon('ui_gift')}" alt="" style="width:18px;height:18px;vertical-align:-3px"> Open another · ${fmt(price)}</button>
      </div>`;
  }
  return `<span class="crate-kicker">MYSTERY CRATE</span>
    <h3 class="crate-title">Lucky Box!</h3>
    <div class="crate-stage">
      <div class="rays"></div>
      <div class="crate-box"><img src="${icon('ui_gift')}" alt=""></div>
    </div>
    <p class="crate-desc">One <b>guaranteed object you don't own yet</b>! Every crate is a surprise from your remaining collection.</p>
    <div class="crate-odds">${odds}</div>
    <div class="crate-actions">
      <button class="btn-primary" data-crate-open><img src="${icon('ui_coin')}" alt="">OPEN · ${fmt(price)}</button>
      <button class="btn-ghost" data-crate-close>Maybe later</button>
    </div>`;
}

// ───────────────────────────── DAILY MODAL ─────────────────────────────
export function dailyHtml() {
  const info = S.dailyRewardAmount();
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = i + 1, amt = 150 + day * 50;
    const done = info.canClaim ? day < info.streak : day <= info.streak;
    const today = info.canClaim && day === info.streak;
    return `<div class="streak-day ${done ? 'done' : ''} ${today ? 'today' : ''}"><b>D${day}</b><span>${amt}</span></div>`;
  }).join('');
  return `<span class="crate-kicker">WELCOME BACK!</span>
    <h3 class="daily-title">Daily Bonus</h3>
    <p class="daily-sub">${info.canClaim ? `Day ${info.streak} streak — claim your coins!` : `You're on a ${info.streak}-day streak. See you tomorrow!`}</p>
    <div class="streak-row">${days}</div>
    <div class="daily-amount"><img src="${icon('ui_coin')}" alt="">${fmt(info.coins)}</div>
    <div class="crate-actions">
      ${info.canClaim ? `<button class="btn-primary" data-daily-claim-big>CLAIM BONUS</button>` : `<button class="btn-primary" disabled>COME BACK TOMORROW</button>`}
      <button class="btn-ghost" data-daily-close>Close</button>
    </div>`;
}
