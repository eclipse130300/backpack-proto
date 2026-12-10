// Wide Range 2.0 (06.12): сводка по структуре забега для ботов — какие узлы карты встречаются и посещаются,
//   как часто миньоны сбегают и последний враг впадает в Ярость.
//   node tools/run-trace.js 20 medium --seed 1   (BP_SET='{json}' — временная правка конфига, как в balance-sim.js)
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
let RUNS = 10, BOT = "medium", SEED = null;
for (let i = 0; i < argv.length; i++) { if (argv[i] === "--seed") SEED = Number(argv[++i]); else if (/^\d+$/.test(argv[i])) RUNS = Number(argv[i]); else BOT = argv[i]; }
if (SEED !== null) { let a = SEED >>> 0; Math.random = function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const visits = {}, mapCnt = {}, fullVis = {}; let runVis = {}, fullRuns = 0; let fights = 0, fled = 0, fledFights = 0, rage = 0, multi = 0, leaders = 0;
const go0 = BP.RunMap.go;
BP.RunMap.go = (state) => { const v = state.run.vote; if (v && v.result) { const n = BP.RunMap.node(state, v.result.winner); visits[n.type] = (visits[n.type] || 0) + 1; runVis[n.type] = (runVis[n.type] || 0) + 1; } return go0(state); };
const gen0 = BP.RunMap.generate;
BP.RunMap.generate = (cfg) => { const m = gen0(cfg); BP.RunMap.nodes(m).forEach((n) => (mapCnt[n.type] = (mapCnt[n.type] || 0) + 1)); return m; };
const setup0 = BP.Minions.setup;
let REAL = null; // боты считают ходы на копиях состояния — считаем только настоящий бой
BP.Minions.setup = (state) => { setup0(state); REAL = state; fights++; if (state.enemies.length > 1) multi++; if (state.enemies.some((e) => e.leader)) leaders++; state._fledSeen = false; eligSeen = false; };
const death0 = BP.Minions.onDeath;
BP.Minions.onDeath = (state, e) => { if (state !== REAL) return death0(state, e); const before = state.enemies.filter((x) => x.fled).length; const r0 = state.enemies.some((x) => x.rage); death0(state, e); const f = state.enemies.filter((x) => x.fled).length - before; fled += f; if (f && !state._fledSeen) { fledFights++; state._fledSeen = true; } if (!r0 && state.enemies.some((x) => x.rage)) rage++; if (!eligSeen && state.lastStand && state.lastStand.rolled) { elig++; eligSeen = true; } };
let elig = 0, eligSeen = false;

// Добивание: ход игроков, когда в бою из 2+ врагов жив ровно один. «Скучный» — если его намерение не опасно:
//   не удар (и не замах на сильный удар) или суммарный урон удара < 15% макс. ХП живых героев.
let turnsAll = 0, lone = 0, boring = 0, loneRage = 0, lastTurn = -1, lastFight = null;
const weakIntent = (s, e) => {
  const it = e.intent || {}, hp = s.heroes.filter((h) => h.alive).reduce((a, h) => a + h.maxHp, 0);
  const dmg = it.type === "attack" ? (it.damage || 0) * (it.hits || 1) * Math.max(1, (it.targets || []).length)
    : it.type === "charge" ? (it.next || 0) * (it.nextHits || 1) : 0;
  return dmg < 0.15 * hp;
};
const step0 = BP.Engine.enemyStep;
BP.Engine.enemyStep = (s) => {
  const r = step0(s);
  if (s === REAL && s.phase === "players" && (s.turn !== lastTurn || s.enc !== lastFight)) {
    lastTurn = s.turn; lastFight = s.enc; turnsAll++;
    const al = s.enemies.filter((e) => e.alive);
    if (s.lastStand && s.lastStand.start >= 2 && al.length === 1) { lone++; if (al[0].rage) loneRage++; else if (weakIntent(s, al[0])) boring++; }
  }
  return r;
};

// «Колода собралась» (06.12): состав колоды перед боссом (не стартовые карты, улучшения) и доля розыгрышей базовых Ударов/Защит
const START = CFG.meta.start, BASIC = CFG.meta.noReward || [];
const atBoss = []; let playsAll = 0, playsBasic = 0, playsFirst = [0, 0], playsBoss = [0, 0];
const setup1 = BP.Minions.setup;
BP.Minions.setup = (state) => {
  setup1(state);
  state._fightNo = (state._fightNo || 0) + 1;
  if (state.enc && state.enc.kind === "boss") state.heroes.forEach((h) => {
    const d = state.run.decks[h.id] || [];
    const ups = d.reduce((a, sp) => a + Object.values(sp.ups || {}).reduce((b, v) => b + (Array.isArray(v) ? v.length : typeof v === "number" ? v : 1), 0), 0);
    atBoss.push({ size: d.length, fresh: d.filter((sp) => !(START[h.id] || {})[sp.id]).length, basic: d.filter((sp) => BASIC.includes(sp.id)).length, ups });
  });
};
const stepB = BP.Engine.enemyStep;
BP.Engine.enemyStep = (state) => {
  (state.log || []).forEach((l) => {
    if (!l.card || l.merge || l._cnt) return; l._cnt = 1;
    const b = BASIC.includes(l.card) ? 1 : 0; playsAll++; playsBasic += b;
    if (state._fightNo === 1) { playsFirst[0]++; playsFirst[1] += b; }
    if (state.enc && state.enc.kind === "boss") { playsBoss[0]++; playsBoss[1] += b; }
  });
  return stepB(state);
};

let wins = 0; const t0 = Date.now();
for (let i = 0; i < RUNS; i++) {
  runVis = {};
  if (BP.Sim.runOnce(CFG, BOT).win) wins++;
  if (runVis.boss) { fullRuns++; Object.entries(runVis).forEach(([k, v]) => (fullVis[k] = (fullVis[k] || 0) + v)); }
}
const per = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${BP.RunMap.label(k)} ${(v / RUNS).toFixed(1)}`).join(", ");
console.log(`${BOT}, ${RUNS} забегов, ${((Date.now() - t0) / 1000).toFixed(0)} с, побед ${Math.round((100 * wins) / RUNS)}%`);
console.log(`На карте (узлов за забег): ${per(mapCnt)}`);
console.log(`Посещено за забег: ${per(visits)}`);
console.log(`Путь дошедших до босса (${fullRuns}): ${Object.entries(fullVis).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${BP.RunMap.label(k)} ${(v / Math.max(1, fullRuns)).toFixed(1)}`).join(", ")}`);
const av = (k) => (atBoss.reduce((a, x) => a + x[k], 0) / Math.max(1, atBoss.length)).toFixed(1);
console.log(`Боёв за забег ${(fights / RUNS).toFixed(1)}; перед боссом (дошли ${atBoss.length / 3} из ${RUNS}) у героя: колода ${av("size")}, не стартовых ${av("fresh")}, базовых ${av("basic")}, улучшений ${av("ups")}`);
const sh = (p) => Math.round((100 * p[1]) / Math.max(1, p[0])) + "%";
console.log(`Доля базовых Ударов/Защит в розыгрышах: 1-й бой ${sh(playsFirst)}, всего ${sh([playsAll, playsBasic])}, босс ${sh(playsBoss)}`);
console.log(`Боёв ${fights}: с 2+ врагами ${multi}, с вожаком ${leaders}; миньоны сбежали в ${fledFights} боях (${fled} врагов); Ярость в ${rage} боях (${Math.round((100 * rage) / Math.max(1, multi))}% боёв с 2+ врагами; ${Math.round((100 * rage) / Math.max(1, elig))}% из ${elig}, где остался один)`);
console.log(`Ходов ${turnsAll + fights} (${((turnsAll + fights) / Math.max(1, fights)).toFixed(2)} на бой): один враг остался — ${lone} ходов (${(lone / Math.max(1, fights)).toFixed(2)} на бой, из них в Ярости ${loneRage}); СКУЧНОЕ ДОБИВАНИЕ ${boring} ходов (${(boring / Math.max(1, fights)).toFixed(2)} на бой, ${Math.round((100 * boring) / Math.max(1, turnsAll + fights))}% всех ходов)`);
