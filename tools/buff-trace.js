// Wide Range 2.0, 06.12 (ночь): как часто героям предлагают Силу и Стойкость («вторая половина синергий»).
//   Вариант Силы/Стойкости: карта с эффектом str / tough; улучшение героя strength / fortitude; вариант ивента с eff.str / eff.tough
//   (или карта Силы из ивента). Отдельно (не входит в основную долю): эффект мерджа с do.str / do.tough (k_str, hit_str1…).
//   По каждому герою: доля экранов выбора (награда после боя, магазин, ивент) с таким вариантом; шанс увидеть его хотя бы раз
//   к началу 3-го и 5-го боя; сколько таких карт/улучшений в колоде к 5-му бою и к боссу; как часто разыгрываются (в руке → сыграна).
//   node tools/buff-trace.js 200 sloppy --seed 1   (BP_SET='{json}' — временная правка конфига)   --json — сводка одной строкой JSON
"use strict";
const path = require("path");
global.window = global;
const ROOT = path.join(__dirname, "..");
["config.js", "js/hex.js", "js/cards.js", "js/gifts.js", "js/evolve.js", "js/reinforce.js", "js/foes.js", "js/foes2.js", "js/minions.js", "js/offer.js", "js/weak.js", "js/deck.js", "js/mech.js", "js/wide.js", "js/wide2.js", "js/wide3.js", "js/wide4.js", "js/wide5.js", "js/wide6.js", "js/engine.js", "js/meta.js", "js/mforge.js", "js/runmap.js", "js/nodes.js", "js/wide7.js", "js/shrines.js", "js/foes3.js", "js/sim.js"].forEach((f) => require(path.join(ROOT, f)));
const BP = global.BP, CFG = global.GAME_CONFIG;
if (process.env.BP_SET) {
  const merge = (o, p) => Object.keys(p).forEach((k) => { if (p[k] && typeof p[k] === "object" && !Array.isArray(p[k]) && o[k]) merge(o[k], p[k]); else o[k] = p[k]; });
  merge(CFG, JSON.parse(process.env.BP_SET));
}
const argv = process.argv.slice(2);
let RUNS = 50, BOT = "sloppy", SEED = null, JSONOUT = false;
for (let i = 0; i < argv.length; i++) { if (argv[i] === "--seed") SEED = Number(argv[++i]); else if (argv[i] === "--json") JSONOUT = true; else if (/^\d+$/.test(argv[i])) RUNS = Number(argv[i]); else BOT = argv[i]; }
if (SEED !== null) { let a = SEED >>> 0; Math.random = function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Что считается Силой/Стойкостью ----------
const isBuffCard = (id) => !!id && ((CFG.cards[id] || {}).effects || []).some((e) => e.type === "str" || e.type === "tough");
const BUFF_UPS = new Set(["strength", "fortitude"]);
const isBuffFx = (fx) => { const f = (CFG.mergeFx || {})[fx]; return !!(f && f.do && (f.do.str || f.do.tough)); };
// вариант → "card" | "up" | "event" | "fx" | null
function buffKind(o) {
  if (!o) return null;
  const id = o.card || (o.eff && o.eff.cardId);
  if (o.type === "card" || (o.type !== "up" && id)) return isBuffCard(id) ? "card" : null;
  if (o.type === "up" && BUFF_UPS.has(o.up)) return "up";
  if (o.type === "up" && o.up === "mfx" && isBuffFx(o.mfx)) return "fx";
  if (o.eff && (o.eff.str || o.eff.tough)) return "event";
  return null;
}

// ---------- Сбор ----------
const HEROES = Object.keys(CFG.meta.start);
const H = {}; HEROES.forEach((id) => (H[id] = {
  scr: { награда: [0, 0], магазин: [0, 0], ивент: [0, 0] }, fxScr: 0, allScr: 0, // экранов [всего, с Силой/Стойкостью]
  kinds: {}, seen3: 0, seen5: 0, n3: 0, n5: 0, deck5: 0, deckBoss: 0, nBoss: 0, dist5: {}, picked: 0,
  inHand: 0, played: 0, ids: {},
}));
let REAL = null, fightNo = 0, wins = 0, seen = {}, perm = {};
const create0 = BP.Engine.createRun;
BP.Engine.createRun = function () { const s = create0.apply(this, arguments); REAL = s; fightNo = 0; seen = {}; perm = {}; return s; };

function screen(state, src, offers) {
  if (state !== REAL) return;
  Object.entries(offers).forEach(([hid, list]) => {
    const x = H[hid]; if (!x) return;
    const ks = (list || []).map(buffKind), main = ks.filter((k) => k && k !== "fx");
    x.scr[src][0]++; x.allScr++;
    if (main.length) { x.scr[src][1]++; seen[hid] = true; }
    if (ks.includes("fx")) x.fxScr++;
    ks.forEach((k) => k && (x.kinds[k] = (x.kinds[k] || 0) + 1));
  });
}
const mr0 = BP.Meta.makeReward;
BP.Meta.makeReward = function (state) { const r = mr0.apply(this, arguments); if (state.reward) screen(state, "награда", state.reward.offers); return r; };
const en0 = BP.Nodes.enter;
BP.Nodes.enter = function (state) { const r = en0.apply(this, arguments); const n = state.node; if (n && n.kind !== "camp") screen(state, n.kind === "shop" ? "магазин" : "ивент", n.offers); return r; };

// счёт колоды: карты Силы/Стойкости + взятые улучшения/ивенты на Силу/Стойкость навсегда
const deckBuff = (s, hid) => (s.run.decks[hid] || []).filter((sp) => isBuffCard(sp.id)).length + (perm[hid] || 0);
const sf0 = BP.Engine.startFight;
BP.Engine.startFight = function (state, enc) {
  const r = sf0.apply(this, arguments);
  if (state !== REAL || !state.run) return r;
  fightNo++;
  const boss = enc && typeof enc === "object" && enc.kind === "boss";
  HEROES.forEach((hid) => {
    const x = H[hid];
    if (fightNo === 3) { x.n3++; if (seen[hid]) x.seen3++; }
    if (fightNo === 5) { x.n5++; if (seen[hid]) x.seen5++; const d = deckBuff(state, hid); x.deck5 += d; x.dist5[d] = (x.dist5[d] || 0) + 1; }
    if (boss) { x.nBoss++; x.deckBoss += deckBuff(state, hid); }
  });
  return r;
};
const apply0 = BP.Engine.applyAction;
BP.Engine.applyAction = function (s, pid, a) {
  if (s !== REAL) return apply0.apply(this, arguments);
  // взятое улучшение / вариант ивента на Силу/Стойкость навсегда
  let o = null;
  if (a.a === "rewardPick" && s.phase === "reward" && a.idx >= 0 && !(s.reward.picks || {})[a.hero]) o = (s.reward.offers[a.hero] || [])[a.idx];
  if (a.a === "nodePick" && s.phase === "node" && s.node && a.idx >= 0 && !(s.node.picks[a.hero] || []).includes(a.idx)) o = (s.node.offers[a.hero] || [])[a.idx];
  const k = buffKind(o);
  if (k && H[a.hero]) { H[a.hero].picked++; if (k === "up" || k === "event") perm[a.hero] = (perm[a.hero] || 0) + 1; }
  if (a.a === "play" && s.phase === "players") {
    const h = s.heroes.find((x) => x.id === a.hero), c = h && h.hand.find((x) => x.uid === a.card);
    const r = apply0.apply(this, arguments);
    if (c && !r && isBuffCard(c.id) && H[h.id]) { H[h.id].played++; H[h.id].inHand++; H[h.id].ids[c.id] = (H[h.id].ids[c.id] || 0) + 1; }
    return r;
  }
  if (a.a === "ready" && s.phase === "players") s.heroes.forEach((h) => { if (H[h.id] && h.alive) H[h.id].inHand += h.hand.filter((c) => isBuffCard(c.id)).length; });
  return apply0.apply(this, arguments);
};

const t0 = Date.now();
for (let i = 0; i < RUNS; i++) { const r = BP.Sim.runOnce(CFG, BOT); if (r.win) wins++; }

// ---------- Вывод ----------
const pc = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const res = { runs: RUNS, bot: BOT, win: pc(wins, RUNS), heroes: {} };
HEROES.forEach((hid) => {
  const x = H[hid], tot = Object.values(x.scr).reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
  res.heroes[hid] = {
    screens: pc(tot[1], tot[0]), bySrc: Object.fromEntries(Object.entries(x.scr).map(([k, v]) => [k, pc(v[1], v[0]) + "% из " + v[0]])),
    fxScreens: pc(x.fxScr, x.allScr), seen3: pc(x.seen3, x.n3), seen5: pc(x.seen5, x.n5),
    deck5: +(x.deck5 / Math.max(1, x.n5)).toFixed(2), dist5: x.dist5, deckBoss: +(x.deckBoss / Math.max(1, x.nBoss)).toFixed(2), nBoss: x.nBoss,
    playRate: pc(x.played, x.inHand), playsPerRun: +(x.played / RUNS).toFixed(1), kinds: x.kinds,
  };
});
if (JSONOUT) console.log(JSON.stringify(res));
else {
  console.log(`${BOT}, ${RUNS} забегов, ${((Date.now() - t0) / 1000).toFixed(0)} с, побед ${res.win}%`);
  Object.entries(res.heroes).forEach(([hid, r]) => {
    console.log(`\n${hid}: экранов с Силой/Стойкостью ${r.screens}% (${Object.entries(r.bySrc).map(([k, v]) => `${k} ${v}`).join(", ")}); +эффект мерджа Силы ${r.fxScreens}%`);
    console.log(`  видел к 3-му бою ${r.seen3}%, к 5-му ${r.seen5}%; в колоде к 5-му бою ${r.deck5} (${Object.entries(r.dist5).sort().map(([k, v]) => `${k}: ${v}`).join(", ")}), к боссу ${r.deckBoss} (${r.nBoss} раз)`);
    console.log(`  в руке → сыграна ${r.playRate}%, розыгрышей за забег ${r.playsPerRun}; виды вариантов: ${JSON.stringify(r.kinds)}`);
  });
}
