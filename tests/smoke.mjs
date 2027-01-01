// 2D Ragdoll Playground — end-to-end smoke test (Playwright + bundled static server).
// Run: npm test      (needs: npm i -D playwright && npx playwright install chromium)
// Optional env: PLAYWRIGHT_MODULE=/abs/path/to/playwright/index.mjs, SMOKE_HEADFUL=1
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ART = path.join(ROOT, 'tests', '.artifacts');
fs.mkdirSync(ART, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}
async function loadPlaywright() {
  const tried = [];
  for (const spec of [process.env.PLAYWRIGHT_MODULE, 'playwright', '/tmp/opencode/node_modules/playwright/index.mjs'].filter(Boolean)) {
    try { return await import(spec); } catch (e) { tried.push(spec); }
  }
  console.error('Playwright is not available (tried: ' + tried.join(', ') + ').');
  console.error('Install it with:  npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

// ── assertions ──
let passed = 0; const failures = [];
function check(cond, msg, extra) {
  if (cond) { passed++; console.log('  \x1b[32mok\x1b[0m  ' + msg); }
  else { failures.push(msg + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); console.log('  \x1b[31mFAIL\x1b[0m ' + msg + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n\x1b[1m' + t + '\x1b[0m'); }

// ── server + browser ──
const PORT = await freePort();
const server = spawn(process.execPath, ['tools/serve.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', d => { serverLog += d; });
server.stderr.on('data', d => { serverLog += d; });
const BASE = `http://localhost:${PORT}/`;
for (let i = 0; i < 50; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* starting */ } await sleep(100); }

const pw = await loadPlaywright();
const browser = await pw.chromium.launch({ headless: !process.env.SMOKE_HEADFUL, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const runtimeErrors = [], failedRequests = [];
let offlinePhase = false;
page.on('pageerror', e => runtimeErrors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') runtimeErrors.push('console: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`); });
page.on('requestfailed', r => { if (!offlinePhase) failedRequests.push(`failed ${r.url()} ${r.failure()?.errorText || ''}`); });

const shot = async name => { await page.screenshot({ path: path.join(ART, name + '.png') }); };
const S = fn => page.evaluate(fn);
async function waitLoaded() {
  await page.waitForFunction(() => window.RR && document.querySelector('#loading')?.hidden === true, null, { timeout: 30000 });
  await page.waitForTimeout(250);
}
const totalErrors = () => runtimeErrors.length + failedRequests.length;
const errSnapshot = () => ({ rt: runtimeErrors.length, rq: failedRequests.length });

try {
  // ═════════════ 1. boot & tutorial ═════════════
  section('1 · Boot & tutorial');
  await page.goto(BASE, { waitUntil: 'load' });
  await waitLoaded();
  await page.waitForFunction(() => document.querySelector('#tutorial') && !document.querySelector('#tutorial').hidden, null, { timeout: 5000 });
  check(await page.locator('#tutorial').isVisible(), 'tutorial overlay appears on a fresh install');
  check((await page.locator('#coinCount').textContent()) === '500', 'fresh save starts with 500 coins');
  await shot('01-tutorial');
  await page.click('#btnStart');
  await page.waitForTimeout(900);
  check(await page.locator('#dailyModal').isVisible(), 'daily bonus modal opens automatically after the tutorial');
  await page.click('[data-daily-claim-big]');
  await page.waitForTimeout(450);
  let st = await S(() => ({ coins: RR.S.state.data.coins, canClaim: RR.S.dailyRewardAmount().canClaim, streak: RR.S.state.data.dailyBonus.streak }));
  check(st.coins === 700 && !st.canClaim && st.streak === 1, 'Day 1 bonus adds 200 coins and is marked claimed', st);
  await shot('02-daily');
  await page.click('[data-daily-close]');
  await page.waitForTimeout(500);
  check(await page.locator('#dailyModal').isHidden(), 'daily modal closes');
  check(await page.locator('#hint').isVisible(), 'drag hint is visible on the idle arena');
  const canvasBlank = await S(() => { const c = document.querySelector('#game'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) n++; return n < 50; });
  check(!canvasBlank, 'canvas is rendering the arena');

  // ═════════════ 2. drag & fling ═════════════
  section('2 · Grab, drag & fling');
  const rect = await S(() => { const r = document.querySelector('#game').getBoundingClientRect(); const c = RR.game.ragdoll.parts[1]; return { left: r.left, top: r.top, w: r.width, x: c.x, y: c.y }; });
  const tc = (x, y) => ({ x: rect.left + x * rect.w / 480, y: rect.top + y * rect.w / 480 });
  const grab = tc(rect.x, rect.y);
  await page.mouse.move(grab.x, grab.y); await page.mouse.down();
  await page.mouse.move(grab.x + 55, grab.y - 55, { steps: 8 }); await page.waitForTimeout(110);
  await page.mouse.move(grab.x + 120, grab.y - 120, { steps: 8 }); await page.waitForTimeout(110);
  check((await S(() => RR.game.ragdoll.grabIndex)) >= 0, 'pointer grabs the ragdoll while dragging');
  await page.mouse.move(grab.x - 120, grab.y + 80, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  st = await S(() => ({ flings: RR.S.state.data.stats.flings, best: RR.S.state.data.stats.bestFling, state: RR.game.ragdoll.state, grab: RR.game.ragdoll.grabIndex, hint: document.querySelector('#hint').hidden }));
  check(st.flings >= 1 && st.best > 430, 'whipping and releasing registers a fling with real power', st);
  check(st.state === 'active' && st.grab === -1, 'ragdoll wakes up and is released cleanly', st);
  check(st.hint === true, 'drag hint hides after the first interaction');
  await shot('03-fling');
  await page.waitForTimeout(1600);
  st = await S(() => ({ dmg: RR.S.state.data.stats.damageDealt, coins: RR.S.state.data.coins }));
  check(st.dmg > 0, 'body slams from the fling deal damage', st);
  await page.click('#btnFresh'); await page.waitForTimeout(600);
  check((await S(() => RR.game.ragdoll.state)) === 'idle', 'Fresh Dummy resets the ragdoll to idle');

  // ═════════════ 3. smash each starter object ═════════════
  section('3 · Smashing with the three starter objects');
  for (const [slot, name, waitMs] of [[1, 'anvil', 1500], [2, 'tnt', 2000], [0, 'bowling_ball', 1500]]) {
    await page.click(`.slot[data-slot="${slot}"]`); await page.waitForTimeout(180);
    const before = await S(() => ({ coins: RR.S.state.data.coins, used: RR.S.state.data.stats.objectsUsed, dmg: RR.S.state.data.stats.damageDealt, sel: RR.S.state.data.selectedSlot, id: RR.S.state.data.equipped[RR.S.state.data.selectedSlot] }));
    check(before.sel === slot && before.id === name, `slot ${slot + 1} selects ${name}`, before);
    await page.click('#btnSmash'); await page.waitForTimeout(180);
    const cooling = await S(() => RR.game.smashCd > 0);
    check(cooling, `${name}: SMASH triggers the cooldown`);
    if (name === 'anvil') await shot('04-anvil-drop');
    if (name === 'tnt') await shot('05-tnt');
    await page.waitForTimeout(waitMs);
    const after = await S(() => ({ coins: RR.S.state.data.coins, used: RR.S.state.data.stats.objectsUsed, dmg: RR.S.state.data.stats.damageDealt, ko: RR.game.ko, hp: RR.game.ragdoll.hp }));
    check(after.used === before.used + 1, `${name}: objectsUsed increments`, after);
    check(after.dmg > before.dmg, `${name}: deals damage to the dummy`, { before: before.dmg, after: after.dmg });
    check(after.coins > before.coins, `${name}: earns coins`, { before: before.coins, after: after.coins });
    if (after.ko) { await page.waitForFunction(() => !RR.game.ko, null, { timeout: 9000 }); await page.waitForTimeout(350); }
    await page.click('#btnFresh'); await page.waitForTimeout(550);
  }

  // ═════════════ 4. KO & respawn ═════════════
  section('4 · Knockout, bonus & respawn');
  const koBefore = await S(() => ({ kos: RR.S.state.data.stats.kos, coins: RR.S.state.data.coins, floorY: RR.game.floorY }));
  const koInfo = await S(() => {
    const g = RR.game, c = g.ragdoll.parts[1];
    const hit = () => g.addDamageHit(45, c.x, c.y - 30, { noCrit: true });
    hit(); if (!g.ko) hit(); if (!g.ko) g.addDamageHit(80, c.x, c.y - 30, { noCrit: true });
    return { ko: g.ko, kos: RR.S.state.data.stats.kos, banner: !document.querySelector('#koBanner').hidden, bonusText: document.querySelector('#koBonus').textContent, coins: RR.S.state.data.coins, floorY: g.floorY };
  });
  check(koInfo.ko && koInfo.kos === koBefore.kos + 1, 'taking the last hit knocks the dummy out', koInfo);
  check(koInfo.banner, 'KO banner is shown', koInfo);
  check(koInfo.coins > koBefore.coins + 20, 'KO pays a coin bonus', { before: koBefore.coins, after: koInfo.coins, bonus: koInfo.bonusText });
  // the slow-mo buff chip pops up during KO — it must not shift the playfield or silently reset the KO
  await page.waitForTimeout(350);
  st = await S(() => ({ floorY: RR.game.floorY, state: RR.game.ragdoll.state, ko: RR.game.ko, chips: document.querySelector('#buffChips').children.length, banner: !document.querySelector('#koBanner').hidden }));
  check(st.floorY === koBefore.floorY && st.ko === true && st.state !== 'idle' && st.banner === true, 'slow-mo buff chip does not shift the floor or cancel the KO', st);
  check(st.chips >= 1, 'active buff chip is visible during KO slow-mo', st);
  await shot('06-ko');
  await page.waitForFunction(() => !RR.game.ko, null, { timeout: 9000 });
  await page.waitForTimeout(350);
  st = await S(() => ({ state: RR.game.ragdoll.state, hp: RR.game.ragdoll.hp, banner: document.querySelector('#koBanner').hidden }));
  check(st.state === 'idle' && st.hp === 100 && st.banner === true, 'dummy respawns refreshed after the KO timer', st);
  await page.waitForTimeout(300);

  // ═════════════ 5. Mega Fling ═════════════
  section('5 · Mega Fling');
  const fl = await S(() => RR.S.state.data.stats.flings);
  await page.click('#btnMega'); await page.waitForTimeout(380);
  st = await S(() => ({ cd: RR.game.flingCd, state: RR.game.ragdoll.state, flings: RR.S.state.data.stats.flings, y: RR.game.ragdoll.center().y, fl: RR.game.floorY }));
  check(st.cd > 2 && st.state === 'active' && st.flings === fl + 1, 'Mega Fling launches the dummy and starts its cooldown', st);
  check(st.y < st.fl - 50, 'dummy is airborne after Mega Fling', st);
  await shot('07-mega-fling');
  await page.waitForTimeout(2400);
  await page.click('#btnFresh'); await page.waitForTimeout(550);

  // ═════════════ 6. Collection sheet ═════════════
  section('6 · Collection, detail modal, buying & equipping');
  await page.click('#btnCollection'); await page.waitForTimeout(500);
  check(await page.locator('#sheet').isVisible(), 'collection sheet opens');
  check((await page.locator('.obj-card').count()) === 100, 'all 100 objects are listed');
  await shot('08-collection');
  await page.click('[data-filter="boom"]'); await page.waitForTimeout(300);
  check((await page.locator('.obj-card').count()) === 10, 'category filter narrows the grid to 10 objects');
  await page.click('[data-filter="all"]'); await page.waitForTimeout(250);
  const coins0 = await S(() => RR.S.state.data.coins);
  await page.click('[data-obj="beach_ball"]'); await page.waitForTimeout(400);
  check(await page.locator('#detailModal').isVisible(), 'object detail modal opens');
  check((await page.locator('.detail-name').textContent()) === 'Beach Ball', 'detail modal shows the right object');
  await shot('09-detail-buy');
  await page.click('[data-detail-buy]'); await page.waitForTimeout(500);
  st = await S(() => ({ owned: RR.S.state.data.ownedObjects.includes('beach_ball'), eq0: RR.S.state.data.equipped[0], coins: RR.S.state.data.coins, detail: document.querySelector('#detailModal').hidden }));
  check(st.owned && st.eq0 === 'beach_ball' && st.detail === true, 'buying equips the object into the selected slot and closes the modal', st);
  check(st.coins === coins0 - 250, 'buying deducts the object price', { before: coins0, after: st.coins });
  check((await page.locator('#coinCount').textContent()).replace(/,/g, '') === String(st.coins), 'HUD coin counter matches the wallet after purchase');
  await page.click('[data-obj="beach_ball"]'); await page.waitForTimeout(400);
  check((await page.locator('.slot-pick-btn').count()) === 3, 'owned object detail shows 3 slot pickers');
  check((await page.locator('.slot-pick-btn.on').textContent()).includes('SLOT 1'), 'current slot is highlighted');
  await page.click('[data-detail-slot="1"]'); await page.waitForTimeout(400);
  st = await S(() => ({ eq1: RR.S.state.data.equipped[1], sel: RR.S.state.data.selectedSlot, on: [...document.querySelectorAll('.slot-pick-btn')].map(b => (b.classList.contains('on') ? '*' : '') + b.textContent.trim()) }));
  check(st.eq1 === 'beach_ball' && st.sel === 1 && st.on[1] === '*SLOT 2', 'slot picker moves the object into slot 2 and selects it', st);
  await shot('10-detail-owned');
  await page.click('[data-close-detail]'); await page.waitForTimeout(250);
  check(await page.locator('#detailModal').isHidden(), 'detail modal closes');

  // ═════════════ 7. Dummies, upgrades, arenas ═════════════
  section('7 · Dummies, upgrades & arenas');
  await page.click('#sheetTabs .tab[data-tab="ragdolls"]'); await page.waitForTimeout(850);
  check((await page.locator('.rag-card').count()) === 12, '12 blocky dummies are listed');
  const previewInk = await S(() => Array.from(document.querySelectorAll('[data-rag-canvas]')).filter(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 31) if (d[i] > 0) return true; return false; }).length);
  check(previewInk === 12, 'all 12 dummy previews are drawn on their canvases', previewInk);
  await shot('11-dummies');
  await page.click('[data-rag-buy="noobster"]'); await page.waitForTimeout(550);
  st = await S(() => ({ rag: RR.S.state.data.ragdoll, def: RR.game.ragdollDef.id, owned: RR.S.state.data.ownedRagdolls.includes('noobster'), state: RR.game.ragdoll.state }));
  check(st.rag === 'noobster' && st.def === 'noobster' && st.owned && st.state === 'idle', 'buying Noobster equips it and respawns the game with it', st);

  // seed extra coins + XP so every shop flow can be exercised (test-only helper)
  await S(() => { RR.S.grantCoins(5000); RR.S.addXp(900); RR.S.notify('test'); });
  await page.waitForTimeout(450);
  st = await S(() => ({ lv: RR.S.state.data.level, coins: RR.S.state.data.coins }));
  check(st.lv >= 3 && st.coins > 5000, 'level & wallet seeded for the remaining shop checks', st);

  await page.click('#sheetTabs .tab[data-tab="upgrades"]'); await page.waitForTimeout(400);
  check((await page.locator('.upg-card').count()) === 6, '6 upgrades are listed');
  await shot('12-upgrades');
  const upBefore = await S(() => ({ coins: RR.S.state.data.coins, lvl: RR.S.state.data.upgrades.fling }));
  await page.click('[data-upgrade="fling"]'); await page.waitForTimeout(450);
  st = await S(() => ({ coins: RR.S.state.data.coins, lvl: RR.S.state.data.upgrades.fling }));
  check(st.lvl === upBefore.lvl + 1 && st.coins === upBefore.coins - 180, 'buying Fling Power Lv 1 charges 180 coins', { before: upBefore, after: st });

  await page.click('#sheetTabs .tab[data-tab="arenas"]'); await page.waitForTimeout(400);
  check((await page.locator('.arena-card').count()) === 6, '6 arenas are listed');
  await shot('13-arenas');
  await page.click('[data-arena="rooftop"]'); await page.waitForTimeout(650);
  st = await S(() => ({ arena: RR.S.state.data.arena, engine: RR.game.arena.id, state: RR.game.ragdoll.state }));
  check(st.arena === 'rooftop' && st.engine === 'rooftop' && st.state === 'idle', 'selecting Rooftop Rush switches the live arena', st);

  // ═════════════ 8. Missions ═════════════
  section('8 · Daily missions');
  await page.click('#sheetTabs .tab[data-tab="missions"]'); await page.waitForTimeout(450);
  check((await page.locator('.mission-card').count()) === 8, 'missions tab lists 3 daily missions + 5 milestones');
  await shot('14-missions');
  // Complete the active daily missions through real engine actions (hits, KOs, flings, object uses).
  await S(async () => {
    const { OBJ_BY_ID } = await import('./src/catalog.js');
    const g = RR.game, S = RR.S;
    const obj = OBJ_BY_ID.bowling_ball;
    const missions = S.activeMissions();
    for (const m of missions) {
      if (m.claimed || m.progress.done) continue;
      let guard = 0;
      const remaining = () => { const x = S.activeMissions().find(v => v.index === m.index); return x.target - x.progress.value; };
      while (remaining() > 0 && guard++ < 400) {
        if (g.ko) { g.doRespawn(false, true); }
        if (m.type === 'useObjects') {
          g.smashCd = 0; g.useObject(obj);
          for (let i = 0; i < 66; i++) g.step(1 / 60);
        } else if (m.type === 'flings') {
          g.flingCd = 0; g.megaFling();
          for (let i = 0; i < 10; i++) g.step(1 / 60);
        } else if (m.type === 'kos') {
          g.addDamageHit(500, g.W * 0.5, g.floorY - 120, { noCrit: true }); g.step(1 / 60);
        } else if (m.type === 'maxCombo') {
          g.addDamageHit(1, g.W * 0.5, g.floorY - 120, { noCrit: true });
        } else {
          g.addDamageHit(m.type === 'earnCoins' ? 30 : 20, g.W * 0.5, g.floorY - 120, { noCrit: true });
        }
      }
      if (g.ko) g.doRespawn(false, true);
    }
    g.doRespawn(false, true);
    S.notify('test');
  });
  await page.waitForTimeout(450);
  const ready = await page.locator('[data-mission]').count();
  check(ready === 3, 'all 3 daily missions reach 100% through gameplay', ready);
  await shot('15-missions-ready');
  const mBefore = await S(() => ({ coins: RR.S.state.data.coins, claimed: RR.S.state.data.missions.list.filter(m => m.claimed).length, xp: RR.S.state.data.xp, lv: RR.S.state.data.level }));
  const firstReward = await S(() => { const m = RR.S.state.data.missions.list[0]; return { coins: m.rewardCoins, xp: m.rewardXp }; });
  await page.locator('[data-mission]').first().click(); await page.waitForTimeout(500);
  st = await S(() => ({ coins: RR.S.state.data.coins, claimed: RR.S.state.data.missions.list.filter(m => m.claimed).length, done: document.querySelectorAll('[data-mission]').length }));
  check(st.claimed === mBefore.claimed + 1 && st.done === ready - 1, 'CLAIM marks one mission as claimed', st);
  check(st.coins >= mBefore.coins + firstReward.coins, 'claiming a mission pays its coin reward', { before: mBefore.coins, after: st.coins, reward: firstReward.coins });
  check((await S(() => document.querySelector('#missionChipCount').textContent)).startsWith('1/'), 'HUD mission chip updates after claiming');

  // ═════════════ 9. Mystery Crate ═════════════
  section('9 · Mystery Crate');
  await page.click('#sheetTabs .tab[data-tab="objects"]'); await page.waitForTimeout(400);
  await page.locator('[data-crate-open]').first().click(); await page.waitForTimeout(400);
  check(await page.locator('#crateModal').isVisible(), 'crate modal opens from the collection tab');
  await shot('16-crate');
  const cr = await S(() => ({ coins: RR.S.state.data.coins, owned: RR.S.state.data.ownedObjects.slice() }));
  await page.locator('#crateCard [data-crate-open]').click();
  await page.waitForTimeout(300);
  check(await page.locator('#crateCard .crate-box').count() === 1, 'crate animation plays before the reveal');
  await page.waitForTimeout(800);
  st = await S(() => ({ coins: RR.S.state.data.coins, owned: RR.S.state.data.ownedObjects.slice(), result: document.querySelector('#crateCard .crate-title')?.textContent || '', item: document.querySelector('#crateCard .crate-item b')?.textContent || '' }));
  const newItems = st.owned.filter(id => !cr.owned.includes(id));
  check(st.result.endsWith('!') && newItems.length === 1 && st.item.length > 0, 'crate reveals exactly one new object', { result: st.result, item: st.item, newItems });
  check(st.coins === cr.coins - 750 && st.owned.length === cr.owned.length + 1, 'crate costs 750 coins and adds the item to the collection', { before: cr.coins, after: st.coins });
  await shot('17-crate-result');
  await page.locator('[data-crate-close]').first().click(); await page.waitForTimeout(300);
  check(await page.locator('#crateModal').isHidden(), 'crate modal closes');

  // ═════════════ 9b. Collection milestone ═════════════
  section('9b · Collection milestone (10 objects)');
  await S(async () => {
    const { OBJECTS } = await import('./src/catalog.js');
    const St = RR.S;
    St.grantCoins(50000);
    const pool = OBJECTS.filter(o => !St.state.data.ownedObjects.includes(o.id) && o.lv <= St.state.data.level).sort((a, b) => a.price - b.price);
    let guard = 0;
    while (St.state.data.ownedObjects.length < 10 && pool.length && guard++ < 20) St.buyObject(pool.shift().id);
    St.notify('test');
  });
  await page.waitForTimeout(450);
  st = await S(() => ({ owned: RR.S.state.data.ownedObjects.length, ready: document.querySelector('.ms-item[data-ms="10"]')?.classList.contains('ready'), strip: document.querySelector('.ms-strip')?.textContent.replace(/\s+/g, ' ').slice(0, 80) }));
  check(st.owned === 10 && st.ready === true, 'owning 10 objects makes the 10-object milestone claimable', st);
  await page.locator('.ms-strip').scrollIntoViewIfNeeded();
  await shot('17b-milestone-ready');
  const msBefore = await S(() => ({ coins: RR.S.state.data.coins, completed: RR.S.state.data.milestones.length }));
  await page.locator('.ms-item[data-ms="10"]').click(); await page.waitForTimeout(500);
  st = await S(() => ({ coins: RR.S.state.data.coins, claimed: RR.S.state.data.milestones.includes(10), completed: RR.S.state.data.milestones.length }));
  check(st.claimed && st.completed === msBefore.completed + 1 && st.coins >= msBefore.coins + 1500, 'claiming the 10-object milestone pays 1500 coins', { before: msBefore.coins, after: st.coins });
  await page.click('#sheetClose'); await page.waitForTimeout(350);
  check(await page.locator('#sheet').isHidden(), 'collection sheet closes');

  // ═════════════ 10. Settings & persistence ═════════════
  section('10 · Settings');
  await page.click('#btnSettings'); await page.waitForTimeout(400);
  check(await page.locator('#settingsModal').isVisible(), 'settings modal opens');
  await shot('18-settings');
  await page.click('#toggleSound'); await page.waitForTimeout(180);
  await page.click('#toggleHaptics'); await page.waitForTimeout(180);
  st = await S(() => RR.S.state.data.settings);
  check(st.sound === false && st.haptics === false, 'sound and vibration toggles persist to settings', st);
  await page.click('#btnResetAsk'); await page.waitForTimeout(250);
  check(await page.locator('#resetConfirm').isVisible(), 'reset asks for confirmation first');
  await page.click('#btnResetCancel'); await page.waitForTimeout(200);
  check(await page.locator('#resetConfirm').isHidden(), 'reset can be cancelled');
  await page.click('#settingsModal [data-close]'); await page.waitForTimeout(300);
  check(await page.locator('#settingsModal').isHidden(), 'settings modal closes');

  section('11 · Save persistence & reload');
  const saved = await S(() => { RR.S.saveNow(); const d = RR.S.state.data; return { coins: d.coins, level: d.level, owned: d.ownedObjects.length, rag: d.ragdoll, arena: d.arena, upg: d.upgrades.fling, sound: d.settings.sound, haptics: d.settings.haptics, claimed: d.missions.list.filter(m => m.claimed).length, used: d.stats.objectsUsed }; });
  await S(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(600);
  await page.reload({ waitUntil: 'load' });
  await waitLoaded();
  await page.waitForTimeout(900);
  const after = await S(() => { const d = RR.S.state.data; return { coins: d.coins, level: d.level, owned: d.ownedObjects.length, rag: d.ragdoll, arena: d.arena, upg: d.upgrades.fling, sound: d.settings.sound, haptics: d.settings.haptics, claimed: d.missions.list.filter(m => m.claimed).length, used: d.stats.objectsUsed, tutorial: document.querySelector('#tutorial').hidden, daily: document.querySelector('#dailyModal').hidden, gone: document.querySelector('#hint').hidden, sw: !!navigator.serviceWorker.controller }; });
  check(JSON.stringify(saved) === JSON.stringify({ ...after, sw: undefined, tutorial: undefined, daily: undefined, gone: undefined }), 'wallet, level, collection, dummy, arena, upgrades, settings & missions survive a reload', { saved, after });
  check(after.tutorial === true && after.daily === true && after.gone === true, 'tutorial, daily popup and hint stay dismissed after reload', after);
  check(after.sw === true, 'service worker is controlling the page');
  await shot('19-after-reload');

  // ═════════════ 12. Offline ═════════════
  section('12 · Offline play (service worker cache)');
  offlinePhase = true;
  await context.setOffline(true);
  let offlineOk = true;
  try {
    await page.reload({ waitUntil: 'load', timeout: 25000 });
    await waitLoaded();
    await page.waitForTimeout(900);
  } catch (e) { offlineOk = false; console.log('    offline reload error: ' + e.message.split('\n')[0]); }
  st = offlineOk
    ? await S(() => ({ title: document.title, hasRR: !!window.RR, coins: window.RR?.S.state.data.coins, imgs: [...document.images].every(i => i.complete && i.naturalWidth > 0), audio: !!window.RR?.sfx }))
    : {};
  check(offlineOk && st.hasRR && st.coins === saved.coins, 'game boots from cache with no network and keeps the save', st);
  check(st.imgs === true, 'all icons are served offline by the service worker', st);
  await shot('20-offline');
  await context.setOffline(false);
  offlinePhase = false;
  await page.waitForTimeout(300);

  // ═════════════ 13. Reset progress ═════════════
  section('13 · Reset progress');
  await page.click('#btnSettings'); await page.waitForTimeout(400);
  await page.click('#btnResetAsk'); await page.waitForTimeout(250);
  await page.click('#btnResetConfirm'); await page.waitForTimeout(700);
  await page.waitForFunction(() => document.querySelector('#tutorial') && !document.querySelector('#tutorial').hidden, null, { timeout: 5000 });
  st = await S(() => { const d = RR.S.state.data; return { coins: d.coins, owned: d.ownedObjects.length, rag: d.ragdoll, arena: d.arena, upg: d.upgrades.fling, used: d.stats.objectsUsed, tutorial: !document.querySelector('#tutorial').hidden, settings: document.querySelector('#settingsModal').hidden, sound: d.settings.sound, lvl: d.level }; });
  check(st.tutorial && st.settings && st.coins === 500 && st.owned === 3 && st.rag === 'rusty' && st.arena === 'warehouse' && st.upg === 0 && st.used === 0 && st.lvl === 1, 'reset wipes progress, restores starters and reopens the tutorial', st);
  check(st.sound === true, 'reset restores default sound setting', st);
  await shot('21-after-reset');
  await S(() => RR.S.saveNow());
  await page.reload({ waitUntil: 'load' });
  await waitLoaded();
  await page.waitForTimeout(900);
  check(await page.locator('#tutorial').isVisible(), 'reset state survives a reload (tutorial shows again)');
  check((await page.locator('#coinCount').textContent()) === '500', 'wallet is back to 500 after reset + reload');

  // ═════════════ wrap-up ═════════════
  section('Error log');
  check(runtimeErrors.length === 0, 'no uncaught exceptions or console errors during the whole run', runtimeErrors.slice(0, 6));
  check(failedRequests.length === 0, 'no failed / 4xx requests during the whole run', failedRequests.slice(0, 6));
} catch (e) {
  failures.push('TEST CRASHED: ' + (e && e.stack || e));
  console.error('\n\x1b[31mTest crashed:\x1b[0m', e);
  try { await shot('99-crash'); } catch { /* ignore */ }
} finally {
  await browser.close().catch(() => {});
  server.kill();
}

console.log('\n' + '─'.repeat(56));
if (runtimeErrors.length) { console.log('Runtime errors:'); runtimeErrors.slice(0, 12).forEach(e => console.log('  - ' + e)); }
if (failures.length) { console.log(`\x1b[31m${failures.length} check(s) FAILED\x1b[0m · ${passed} passed`); failures.forEach(f => console.log('  ✗ ' + f)); process.exitCode = 1; }
else { console.log(`\x1b[32mALL ${passed} CHECKS PASSED\x1b[0m`); }
console.log('Screenshots: ' + path.relative(ROOT, ART));
