// Wide Range 2.0, 06.12 (вечер): декбилдинг первых боёв глазами ботов.
//   По каждому из первых 5 боёв: состав колоды героя (базовые / хлеб / хлеб с условием / атаки и защиты с доп. эффектом /
//   скиллы / Power), что предлагали и что взяли в наградах, магазинах и ивентах (до 5-го боя), «пустая» энергия в конце хода,
//   ходы боя, доля розыгрышей по видам, «билд» (сколько карт с самым частым тегом build).
//   node tools/deck-trace.js 20 medium --seed 1   (BP_SET='{json}' — временная правка конфига)   --json — сводка одной строкой JSON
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
let RUNS = 10, BOT = "medium", SEED = null, JSONOUT = false;
for (let i = 0; i < argv.length; i++) { if (argv[i] === "--seed") SEED = Number(argv[++i]); else if (argv[i] === "--json") JSONOUT = true; else if (/^\d+$/.test(argv[i])) RUNS = Number(argv[i]); else BOT = argv[i]; }
if (SEED !== null) { let a = SEED >>> 0; Math.random = function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Виды карт ----------
const BASIC = new Set(CFG.meta.noReward || []);
const PLAIN = new Set(["damage", "block", "blockSelf"]);
const CATS = ["basic", "bread", "breadC", "atkX", "defX", "skill", "power", "junk"];
const CAT_RU = { basic: "базовые", bread: "хлеб", breadC: "хлеб+усл", atkX: "атака+эфф", defX: "защита+эфф", skill: "скилл", power: "Power", junk: "мусор" };
function cat(id) {
  const c = CFG.cards[id]; if (!c) return "junk";
  if (c.unplayable || /^junk/.test(id)) return "junk";
  if (BASIC.has(id)) return "basic";
  if (c.power) return "power";
  const ef = c.effects || [], dmg = ef.some((e) => e.type === "damage"), blk = ef.some((e) => /^block/.test(e.type));
  if (c.bread) return "breadC";
  if ((dmg || blk) && ef.every((e) => PLAIN.has(e.type)) && !c.coveredOnly && !c.dmgFromBlock && !c.perHand) return "bread";
  if (dmg) return "atkX";
  if (blk) return "defX";
  return "skill";
}
const isDef = (id) => { const c = CFG.cards[id]; const ef = (c && c.effects) || []; return ef.some((e) => /^block/.test(e.type)); };
const isAtk = (id) => { const c = CFG.cards[id]; const ef = (c && c.effects) || []; return ef.some((e) => e.type === "damage"); };

// ---------- Сбор ----------
const NF = 5;
const F = []; for (let i = 0; i <= NF; i++) F.push({ n: 0, deck: {}, size: 0, atk: 0, def: 0, top: 0, heroTurns: 0, waste: 0, wasteTurns: 0, deadHand: 0, plays: {}, playsN: 0, turns: 0, won: 0, ended: 0 });
const OFF = {}; // источник → {offered: {cat}, picked: {cat}, n, pickedN}
const off = (src) => (OFF[src] = OFF[src] || { offered: {}, picked: {}, n: 0, pickedN: 0, choice: {} });
const PICKS = {}; // id карты → сколько раз взяли до 5-го боя
let REAL = null, fightNo = 0, wins = 0, curF = null, turnStart = 0;
const create0 = BP.Engine.createRun;
BP.Engine.createRun = function () { const s = create0.apply(this, arguments); REAL = s; fightNo = 0; return s; };
const setup0 = BP.Minions.setup;
BP.Minions.setup = (state) => {
  setup0(state);
  if (state !== REAL) return;
  fightNo++; curF = fightNo <= NF ? F[fightNo] : null; turnStart = state.turn || 1;
  if (!curF) return;
  curF.n++;
  state.heroes.forEach((h) => {
    const d = state.run.decks[h.id] || [], tags = {};
    curF.size += d.length;
    d.forEach((sp) => { const k = cat(sp.id); curF.deck[k] = (curF.deck[k] || 0) + 1; if (isAtk(sp.id) && !BASIC.has(sp.id)) curF.atk++; if (isDef(sp.id) && !isAtk(sp.id) && !BASIC.has(sp.id)) curF.def++; (CFG.cards[sp.id].build || []).forEach((t) => (tags[t] = (tags[t] || 0) + 1)); });
    curF.top += Math.max(0, ...Object.values(tags));
    const ph = (curF.hero = curF.hero || {})[h.id] = curF.hero[h.id] || { atk: 0, def: 0, skill: 0, power: 0 };
    d.forEach((sp) => { const k = cat(sp.id); if (k === "skill") ph.skill++; else if (k === "power") ph.power++; else if (isAtk(sp.id)) ph.atk++; else if (isDef(sp.id)) ph.def++; });
  });
};
const apply0 = BP.Engine.applyAction;
BP.Engine.applyAction = function (s, pid, a) {
  if (s !== REAL) return apply0.apply(this, arguments);
  const early = fightNo < NF; // до начала 5-го боя
  if (a.a === "rewardPick" && s.phase === "reward" && early) {
    const o = (s.reward.offers[a.hero] || []), src = off("награда");
    o.forEach((x) => { if (x.type === "card") { const k = cat(x.card); src.offered[k] = (src.offered[k] || 0) + 1; src.n++; } });
    const ch = a.idx >= 0 ? o[a.idx] : null, key = !ch ? "пропуск" : ch.type === "card" ? "карта" : ch.num ? "Усиление" : ch.up === "mfx" ? "эффект мерджа" : "улучшение";
    src.choice[key] = (src.choice[key] || 0) + 1;
    if (ch && ch.type === "card") { const k = cat(ch.card); src.picked[k] = (src.picked[k] || 0) + 1; src.pickedN++; PICKS[ch.card] = (PICKS[ch.card] || 0) + 1; }
  }
  if (a.a === "nodePick" && s.phase === "node" && s.node && early && (s.node.kind === "shop" || s.node.kind === "event")) {
    const o = s.node.offers[a.hero] || [], src = off(s.node.kind === "shop" ? "магазин" : "ивент");
    if (!s.node._seen) s.node._seen = {};
    if (!s.node._seen[a.hero]) { s.node._seen[a.hero] = 1; o.forEach((x) => { const id = x.card || (x.eff && x.eff.cardId); if (id) { const k = cat(id); src.offered[k] = (src.offered[k] || 0) + 1; src.n++; } }); }
    const ch = a.idx >= 0 ? o[a.idx] : null, id = ch && (ch.card || (ch.eff && ch.eff.cardId));
    if (id) { const k = cat(id); src.picked[k] = (src.picked[k] || 0) + 1; src.pickedN++; PICKS[id] = (PICKS[id] || 0) + 1; }
  }
  if (a.a === "play" && s.phase === "players" && curF) {
    const h = s.heroes.find((x) => x.id === a.hero), c = h && h.hand.find((x) => x.uid === a.card);
    const r = apply0.apply(this, arguments);
    if (c && !r) { const k = cat(c.id); curF.plays[k] = (curF.plays[k] || 0) + 1; curF.playsN++; }
    return r;
  }
  if (a.a === "ready" && s.phase === "players" && curF) {
    s.heroes.forEach((h) => {
      if (!h.alive || h.out) return;
      curF.heroTurns++;
      const e = h.energy || 0; curF.waste += e; if (e >= 1) curF.wasteTurns++;
      // «мёртвая рука»: энергия есть, а играбельных карт по карману нет
      if (e >= 1 && !h.hand.some((c) => !c.unplayable && (c.cost || 0) <= e)) curF.deadHand++;
    });
  }
  return apply0.apply(this, arguments);
};

const t0 = Date.now();
for (let i = 0; i < RUNS; i++) {
  const r = BP.Sim.runOnce(CFG, BOT); if (r.win) wins++;
  (r.fights || []).slice(0, NF).forEach((f, j) => { F[j + 1].turns += f.turns || 0; F[j + 1].ended++; });
}

// ---------- Вывод ----------
const pc = (a, b) => (b ? Math.round((100 * a) / b) : 0) + "%";
const fx = (a, b, d = 1) => (b ? (a / b).toFixed(d) : "-");
const res = { runs: RUNS, win: Math.round((100 * wins) / RUNS), fights: [], offers: {} };
if (!JSONOUT) console.log(`${BOT}, ${RUNS} забегов, ${((Date.now() - t0) / 1000).toFixed(0)} с, побед ${res.win}%`);
for (let i = 1; i <= NF; i++) {
  const f = F[i], hn = f.n * 3;
  if (!f.n) continue;
  const deck = CATS.map((k) => `${CAT_RU[k]} ${fx(f.deck[k] || 0, hn)}`).join(", ");
  const plays = CATS.filter((k) => f.plays[k]).map((k) => `${CAT_RU[k]} ${pc(f.plays[k], f.playsN)}`).join(", ");
  const o = { i, n: f.n, size: +fx(f.size, hn), deck: Object.fromEntries(CATS.map((k) => [k, +fx(f.deck[k] || 0, hn, 2)])), atk: +fx(f.atk, hn, 2), def: +fx(f.def, hn, 2), top: +fx(f.top, hn, 2), turns: +fx(f.turns, f.ended, 2), waste: +fx(f.waste, f.heroTurns, 2), wasteTurns: Math.round((100 * f.wasteTurns) / Math.max(1, f.heroTurns)), deadHand: Math.round((100 * f.deadHand) / Math.max(1, f.heroTurns)), plays: Object.fromEntries(CATS.map((k) => [k, Math.round((100 * (f.plays[k] || 0)) / Math.max(1, f.playsN))])), hero: Object.fromEntries(Object.entries(f.hero || {}).map(([id, x]) => [id, Object.fromEntries(Object.entries(x).map(([k, v]) => [k, +(v / f.n).toFixed(2)]))])) };
  res.fights.push(o);
  if (!JSONOUT) {
    console.log(`\nБой ${i} (${f.n} раз): колода героя ${o.size}: ${deck}`);
    console.log(`  небазовых атак ${o.atk}, защит ${o.def}; билд (карт с самым частым тегом) ${o.top}; ходов ${o.turns}`);
    console.log(`  по героям (атаки/защиты/скиллы/Power, с базовыми): ${Object.entries(o.hero).map(([id, x]) => `${id} ${x.atk}/${x.def}/${x.skill}/${x.power}`).join(", ")}`);
    console.log(`  энергия в конце хода ${o.waste}⚡, ходов с остатком ${o.wasteTurns}%, «мёртвая рука» ${o.deadHand}%; розыгрыши: ${plays}`);
  }
}
Object.entries(OFF).forEach(([src, o]) => {
  res.offers[src] = { n: o.n, offered: Object.fromEntries(CATS.map((k) => [k, Math.round((100 * (o.offered[k] || 0)) / Math.max(1, o.n))])), picked: Object.fromEntries(CATS.map((k) => [k, Math.round((100 * (o.picked[k] || 0)) / Math.max(1, o.pickedN))])), choice: o.choice };
  if (!JSONOUT) {
    console.log(`\n${src} до 5-го боя: предложено карт ${o.n}: ${CATS.filter((k) => o.offered[k]).map((k) => `${CAT_RU[k]} ${pc(o.offered[k], o.n)}`).join(", ")}`);
    console.log(`  взято ${o.pickedN}: ${CATS.filter((k) => o.picked[k]).map((k) => `${CAT_RU[k]} ${pc(o.picked[k], o.pickedN)}`).join(", ")}${Object.keys(o.choice).length ? `; выбор: ${Object.entries(o.choice).map(([k, v]) => `${k} ${v}`).join(", ")}` : ""}`);
  }
});
const top = Object.entries(PICKS).sort((a, b) => b[1] - a[1]).slice(0, 15);
res.topPicks = top;
if (JSONOUT) console.log(JSON.stringify(res));
else console.log(`\nЧаще всего брали до 5-го боя: ${top.map(([id, v]) => `${(CFG.cards[id] || {}).name || id} (${cat(id)}) ${v}`).join(", ")}`);
