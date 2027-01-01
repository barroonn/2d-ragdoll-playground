// Store screenshot generator for 2D Ragdoll Playground.
// Usage:  node tools/serve.js  (terminal 1, default http://localhost:8080)
//         node tools/store-shots.mjs  (terminal 2; needs Playwright + Chromium)
// Optional env: URL=http://localhost:8080/  PLAYWRIGHT_MODULE=/abs/path/to/playwright/index.mjs
// Rewrites store/screenshots/shots/{play-1080x1920,appstore-1290x2796,appstore-1320x2868}/
// and store/screenshots/feature-graphic-1024x500.png deterministically.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let chromium;
for (const spec of [process.env.PLAYWRIGHT_MODULE, 'playwright', '/tmp/opencode/node_modules/playwright/index.mjs'].filter(Boolean)) {
  try { ({ chromium } = await import(spec)); break; } catch (e) { /* try next */ }
}
if (!chromium) {
  console.error('Playwright is not installed. Run:  npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
const URL = process.env.URL || 'http://localhost:8080/';
const OUT = path.join(ROOT, 'store', 'screenshots');
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const PROFILE = {
  version: 1, coins: 18950, xp: 260, level: 10,
  ownedObjects: ['bowling_ball', 'anvil', 'tnt', 'beach_ball', 'soccer_ball', 'frying_pan', 'skateboard', 'firecracker', 'boulder', 'sledgehammer', 'rubber_chicken', 'basketball', 'boxing_glove', 'go_kart', 'bumper_car', 'bomb', 'rocket', 'tornado', 'angry_goose', 'flying_disc', 'tv', 'meteor', 'golden_trophy'],
  equipped: ['tnt', 'anvil', 'bowling_ball'], selectedSlot: 0,
  ownedRagdolls: ['rusty', 'noobster', 'bacon', 'guest', 'cupcake', 'ninja', 'hacker', 'captain', 'robo'],
  ragdoll: 'ninja', arena: 'warehouse',
  upgrades: { fling: 4, damage: 4, coins: 3, combo: 2, crit: 2, cooldown: 3 },
  stats: { coinsEarned: 126400, coinsSpent: 107450, damageDealt: 48450, kos: 128, maxCombo: 34, objectsUsed: 812, flings: 396, bestFling: 3380, bestCombo: 34, playSeconds: 9800, cratesOpened: 21, sessions: 38 },
  milestones: [10],
  dailyBonus: { lastClaim: today, streak: 4 },
  settings: { sound: true, haptics: true },
  flags: { tutorialSeen: true, hintDone: true },
  createdAt: Date.now() - 86400000 * 12,
};

const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

async function installHooks(page) {
  await page.evaluate(() => {
    const g = RR.game;
    if (g.__hooked) return;
    g.__hooked = true; g.__origStep = g.step.bind(g);
    if (!g.__origExplode) {
      g.__origExplode = g.explode.bind(g);
      g.explode = (x, y, opts = {}) => { g.__origExplode(x, y, opts); if (!opts.small) window.__explodedAt = g.time; };
    }
    g.step = (dt) => {
      if (window.__freezeNow) return;
      g.__origStep(dt);
      if (window.__freezeAfter && window.__freezeAfter(g)) {
        if (--window.__freezeCount <= 0) window.__freezeNow = true;
      }
    };
  });
}
async function arm(page, src, skip = 0) {
  await page.evaluate(({ src, skip }) => {
    window.__freezeNow = false; window.__freezeCount = skip + 1; window.__latch = false;
    // eslint-disable-next-line no-new-func
    window.__freezeAfter = new Function('g', 'return (' + src + ')(g)');
  }, { src, skip });
}
async function frozen(page) {
  try { await page.waitForFunction(() => window.__freezeNow === true, null, { timeout: 9000 }); }
  catch (e) {
    const st = await page.evaluate(() => ({ ko: RR.game.ko, flingCd: RR.game.flingCd, cnt: window.__freezeCount, state: RR.game.ragdoll.state, time: RR.game.time, paused: document.querySelector('#sheet').hidden, modal: ['detailModal', 'crateModal', 'dailyModal', 'settingsModal'].map(id => document.getElementById(id).hidden), nowFreeze: window.__freezeNow }));
    console.log('FROZEN TIMEOUT state:', st);
    throw e;
  }
}
async function thaw(page) { await page.evaluate(() => { window.__freezeAfter = null; window.__freezeNow = false; }); }

async function session(name, viewport, dpr, order) {
  const dir = path.join(SHOTS, name);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(({ prof, key }) => { try { localStorage.setItem(key, JSON.stringify(prof)); } catch (e) { /* ignore */ } }, { prof: PROFILE, key: '2d-ragdoll-playground-save-v1' });
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.RR && document.querySelector('#loading')?.hidden === true, null, { timeout: 30000 });
  await page.waitForTimeout(700);
  await installHooks(page);
  let n = 0;
  const save = async slug => {
    n += 1;
    const file = path.join(dir, `${String(n).padStart(2, '0')}-${slug}.png`);
    await page.screenshot({ path: file });
    console.log('  saved', name + '/' + path.basename(file));
  };
  const want = new Set(order);

  // 1 · Knockout hero shot (warehouse, ninja)
  if (want.has('knockout')) {
    await arm(page, 'g => g.ko === true', 14);
    await page.evaluate(() => { const g = RR.game, c = g.ragdoll.parts[1]; const hit = () => g.addDamageHit(45, c.x, c.y - 30, { noCrit: true }); hit(); if (!g.ko) hit(); if (!g.ko) g.addDamageHit(80, c.x, c.y - 30, { noCrit: true }); });
    await frozen(page);
    await page.waitForTimeout(520);
    await save('knockout');
    await thaw(page);
    await page.waitForTimeout(260);
    await page.evaluate(() => RR.game.doRespawn(true));
    await page.waitForTimeout(600);
  }

  // 2 · TNT explosion in the Rooftop arena with Bacon
  if (want.has('tnt-rooftop')) {
    await page.evaluate(() => { RR.S.selectArena('rooftop'); RR.S.equipRagdoll('bacon'); });
    await page.waitForTimeout(650);
    await page.evaluate(() => { window.__explodedAt = null; });
    await arm(page, 'g => window.__explodedAt !== null', 5);
    await page.click('#btnSmash');
    await frozen(page);
    await page.waitForTimeout(120);
    await save('tnt-rooftop');
    await thaw(page);
    await page.waitForTimeout(300);
    await page.evaluate(() => RR.game.doRespawn(true));
    await page.waitForTimeout(650);
  }

  // 3 · Mega Fling in the Frozen Peak arena with Cupcake
  if (want.has('mega-frozen')) {
    await page.evaluate(() => { RR.S.selectArena('frozen'); RR.S.equipRagdoll('cupcake'); });
    await page.waitForTimeout(700);
    const megaCad = viewport.height < 800 ? 1.10 : 1.17; // shorter screens have proportionally taller HUD: catch the dummy lower in the arc
    await arm(page, `g => (window.__latch = window.__latch || (g.flingCd < ${megaCad} && g.flingCd > 0.5))`, 2);
    await page.click('#btnMega');
    await frozen(page);
    await page.waitForTimeout(80);
    await save('mega-frozen');
    await thaw(page);
    await page.waitForTimeout(300);
    await page.evaluate(() => RR.game.doRespawn(true));
    await page.waitForTimeout(400);
  }

  // 4 · Collection grid (always needed for the later flows)
  await page.evaluate(() => { RR.S.selectArena('warehouse'); RR.S.equipRagdoll('ninja'); });
  await page.waitForTimeout(450);
  await page.click('#btnCollection');
  await page.waitForTimeout(700);
  if (want.has('collection')) { await save('collection'); }

  // 5 · Legendary object detail
  if (want.has('detail-trex')) {
    await page.locator('[data-obj="t_rex"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('[data-obj="t_rex"]').click();
    await page.waitForTimeout(520);
    await save('detail-trex');
    await page.click('[data-close-detail]');
    await page.waitForTimeout(300);
  }

  // 6 · Mystery Crate: guaranteed legendary reveal
  if (want.has('crate-legendary')) {
    await page.locator('.sheet-body').evaluate(el => { el.scrollTop = 0; });
    await page.waitForTimeout(200);
    await page.locator('[data-crate-open]').first().click();
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.__origRandom = Math.random; const seq = [0.95, 0.5]; let i = 0; Math.random = () => seq[Math.min(i++, seq.length - 1)]; });
    await page.locator('#crateCard [data-crate-open]').click();
    await page.waitForSelector('#crateCard .crate-item', { timeout: 6000 });
    await page.evaluate(() => { Math.random = window.__origRandom; });
    await page.waitForTimeout(950);
    await save('crate-legendary');
    await page.locator('[data-crate-close]').first().click();
    await page.waitForTimeout(350);
  }

  // 7 · Blocky dummies tab
  if (want.has('dummies')) {
    await page.click('#sheetTabs .tab[data-tab="ragdolls"]');
    await page.waitForTimeout(900);
    await page.evaluate(() => { const el = document.querySelector('.rag-card.selected'); const body = document.querySelector('.sheet-body'); if (el && body) body.scrollTop = el.offsetTop - body.offsetTop - 6; });
    await page.waitForTimeout(350);
    await save('dummies');
  }

  // 8 · Missions tab with progress + one claimable
  if (want.has('missions')) {
    await page.click('#sheetTabs .tab[data-tab="missions"]');
    await page.waitForTimeout(450);
    await page.evaluate(() => {
      const d = RR.S.state.data;
      const statOf = { earnCoins: 'coinsEarned', dealDamage: 'damageDealt', kos: 'kos', maxCombo: 'maxCombo', useObjects: 'objectsUsed', flings: 'flings' };
      d.missions.list.forEach((m, i) => {
        const st = statOf[m.type]; const want = i === 0 ? m.target : Math.round(m.target * (i === 1 ? 0.62 : 0.3));
        d.stats[st] = Math.max(d.stats[st] || 0, (d.missions.baseline[st] || 0) + want);
      });
      RR.S.notify('shots');
    });
    await page.waitForTimeout(550);
    await page.evaluate(() => { const b = document.querySelector('.sheet-body'); if (b) b.scrollTop = 0; });
    await page.waitForTimeout(150);
    await save('missions');
  }

  // 9 · Arenas tab
  if (want.has('arenas')) {
    await page.click('#sheetTabs .tab[data-tab="arenas"]');
    await page.waitForTimeout(500);
    await page.evaluate(() => { const el = document.querySelector('.arena-card.selected'); const body = document.querySelector('.sheet-body'); if (el && body) body.scrollTop = el.offsetTop - body.offsetTop - 8; });
    await page.waitForTimeout(300);
    await save('arenas');
    await page.click('#sheetClose'); await page.waitForTimeout(350);
  }

  console.log(name, 'errors:', errors.length, errors.slice(0, 4));
  await ctx.close();
  return errors;
}

const ALL = ['knockout', 'tnt-rooftop', 'mega-frozen', 'collection', 'detail-trex', 'crate-legendary', 'dummies', 'missions', 'arenas'];
const PLAY = ['knockout', 'tnt-rooftop', 'mega-frozen', 'collection', 'crate-legendary', 'dummies', 'missions', 'arenas'];
const errs = [];
errs.push(...await session('play-1080x1920', { width: 360, height: 640 }, 3, PLAY));
errs.push(...await session('appstore-1290x2796', { width: 430, height: 932 }, 3, ALL));
errs.push(...await session('appstore-1320x2868', { width: 440, height: 956 }, 3, ALL));

// ── feature graphic 1024×500 ──
const font = f => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'assets/fonts', f)).toString('base64');
const img = rel => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, rel)).toString('base64');
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'assets/icons/icon-512.png')).toString('base64');
const fgPage = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
await fgPage.setContent(`<!doctype html><html><head><style>
@font-face{font-family:'Lilita One';src:url(${font('lilita-one.woff2')}) format('woff2');}
@font-face{font-family:'Nunito';src:url(${font('nunito.woff2')}) format('woff2');font-weight:200 1000;}
*{box-sizing:border-box;margin:0}
body{width:1024px;height:500px;overflow:hidden;font-family:'Nunito';color:#fff}
.fg{position:relative;width:1024px;height:500px;background:radial-gradient(90% 120% at 78% 30%, #33489f 0%, #18235a 42%, #090e26 82%);overflow:hidden}
.fg:before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(115deg, rgba(255,255,255,.035) 0 26px, transparent 26px 70px)}
.rays{position:absolute;right:-140px;top:-180px;width:760px;height:760px;background:repeating-conic-gradient(from 0deg, rgba(255,196,61,.20) 0deg 9deg, transparent 9deg 18deg);-webkit-mask-image:radial-gradient(circle, #000 0%, rgba(0,0,0,.5) 40%, transparent 68%);transform:rotate(8deg)}
.floor{position:absolute;left:0;right:0;bottom:0;height:86px;background:linear-gradient(180deg, rgba(6,10,26,0) 0%, #070b1c 60%)}
.floor:after{content:'';position:absolute;left:0;right:0;bottom:54px;height:16px;background:repeating-linear-gradient(-45deg, #ffc43d 0 22px, #1c2342 22px 44px);opacity:.92}
.copy{position:absolute;left:58px;top:64px;width:600px}
.kicker{display:inline-block;font-weight:900;font-size:17px;letter-spacing:5px;color:#7fe0ff;margin-bottom:12px}
h1{font-family:'Lilita One';font-weight:400;font-size:90px;line-height:.86;letter-spacing:1px;color:#fff;text-shadow:0 6px 0 rgba(0,0,0,.35), 0 14px 30px rgba(0,0,0,.45)}
h1 em{font-style:normal;display:block;color:#ffc43d;text-shadow:0 6px 0 #8a4a06, 0 14px 30px rgba(0,0,0,.45)}
.tag{margin-top:18px;font-weight:900;font-size:23px;color:#e7eeff;letter-spacing:.3px}
.tag b{color:#ffe066}
.chips{display:flex;gap:9px;margin-top:20px}
.chip{display:inline-flex;align-items:center;gap:7px;padding:7px 14px 7px 9px;border-radius:14px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.16);font-weight:900;font-size:15px;color:#dfe8ff}
.chip img{width:24px;height:24px}
.hero{position:absolute;right:58px;top:50%;width:330px;height:330px;margin-top:-178px;border-radius:64px;overflow:hidden;box-shadow:0 26px 60px rgba(0,0,0,.6), 0 0 0 7px rgba(255,255,255,.1);transform:rotate(7deg)}
.hero img{width:100%;height:100%;display:block}
.burst{position:absolute;width:92px;height:92px;filter:drop-shadow(0 8px 10px rgba(0,0,0,.45))}
.b1{right:352px;top:34px;transform:rotate(-14deg)}
.b2{right:26px;top:56px;width:74px;height:74px;transform:rotate(12deg)}
.b3{right:40px;bottom:24px;width:84px;height:84px;transform:rotate(-8deg)}
.b4{right:366px;bottom:16px;width:70px;height:70px;transform:rotate(9deg)}
.spark{position:absolute;font-size:26px;color:#fff}
</style></head><body><div class="fg">
  <div class="rays"></div>
  <div class="floor"></div>
  <div class="copy">
    <span class="kicker">SLAPSTICK PHYSICS ARCADE</span>
    <h1>2D RAGDOLL<em>PLAYGROUND</em></h1>
    <div class="tag">Fling it. Smash it. <b>Collect all 100!</b></div>
    <div class="chips"><span class="chip"><img src="${img('assets/emoji/tnt.svg')}">100 wild objects</span><span class="chip"><img src="${img('assets/emoji/ui_crown.svg')}">12 blocky legends</span><span class="chip"><img src="${img('assets/emoji/ui_fire.svg')}">6 wild arenas</span></div>
  </div>
  <img class="hero" src="${icon}">
  <img class="burst b1" src="${img('assets/emoji/tnt.svg')}">
  <img class="burst b2" src="${img('assets/emoji/ui_star.svg')}">
  <img class="burst b3" src="${img('assets/emoji/bowling_ball.svg')}">
  <img class="burst b4" src="${img('assets/emoji/meteor.svg')}">
</div></body></html>`);
await fgPage.waitForTimeout(400);
await fgPage.screenshot({ path: path.join(OUT, 'feature-graphic-1024x500.png') });
console.log('  saved feature-graphic-1024x500.png');
await fgPage.close();
await browser.close();
console.log('DONE errors:', errs.length, errs.slice(0, 6));
