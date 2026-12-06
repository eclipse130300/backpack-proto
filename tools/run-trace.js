// Wide Range 2.0 (06.12): сводка по структуре забега для ботов — какие узлы карты встречаются и посещаются,
//   как часто миньоны сбегают и последний враг впадает в Ярость.
//   node tools/run-trace.js 20 medium --seed 1   (BP_SET='{json}' — временная правка конфига, как в balance-sim.js)
"use strict";
const path = require("path");
global.window = global;
const ROOT = path.join(__dirname, "..");
["config.js", "js/hex.js", "js/cards.js", "js/gifts.js", "js/evolve.js", "js/reinforce.js", "js/foes.js", "js/foes2.js", "js/minions.js", "js/offer.js", "js/weak.js", "js/deck.js", "js/mech.js", "js/wide.js", "js/wide2.js", "js/wide3.js", "js/wide4.js", "js/wide5.js", "js/engine.js", "js/meta.js", "js/mforge.js", "js/runmap.js", "js/nodes.js", "js/sim.js"].forEach((f) => require(path.join(ROOT, f)));
const BP = global.BP, CFG = global.GAME_CONFIG;
if (process.env.BP_SET) {
  const merge = (o, p) => Object.keys(p).forEach((k) => { if (p[k] && typeof p[k] === "object" && !Array.isArray(p[k]) && o[k]) merge(o[k], p[k]); else o[k] = p[k]; });
  merge(CFG, JSON.parse(process.env.BP_SET));
}
const argv = process.argv.slice(2);
let RUNS = 10, BOT = "medium", SEED = null;
for (let i = 0; i < argv.length; i++) { if (argv[i] === "--seed") SEED = Number(argv[++i]); else if (/^\d+$/.test(argv[i])) RUNS = Number(argv[i]); else BOT = argv[i]; }
if (SEED !== null) { let a = SEED >>> 0; Math.random = function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const visits = {}, mapCnt = {}; let fights = 0, fled = 0, fledFights = 0, rage = 0, multi = 0, leaders = 0;
const go0 = BP.RunMap.go;
BP.RunMap.go = (state) => { const v = state.run.vote; if (v && v.result) { const n = BP.RunMap.node(state, v.result.winner); visits[n.type] = (visits[n.type] || 0) + 1; } return go0(state); };
const gen0 = BP.RunMap.generate;
BP.RunMap.generate = (cfg) => { const m = gen0(cfg); BP.RunMap.nodes(m).forEach((n) => (mapCnt[n.type] = (mapCnt[n.type] || 0) + 1)); return m; };
const setup0 = BP.Minions.setup;
BP.Minions.setup = (state) => { setup0(state); fights++; if (state.enemies.length > 1) multi++; if (state.enemies.some((e) => e.leader)) leaders++; state._fledSeen = false; };
const death0 = BP.Minions.onDeath;
BP.Minions.onDeath = (state, e) => { const before = state.enemies.filter((x) => x.fled).length; const r0 = state.enemies.some((x) => x.rage); death0(state, e); const f = state.enemies.filter((x) => x.fled).length - before; fled += f; if (f && !state._fledSeen) { fledFights++; state._fledSeen = true; } if (!r0 && state.enemies.some((x) => x.rage)) rage++; };

let wins = 0; const t0 = Date.now();
for (let i = 0; i < RUNS; i++) if (BP.Sim.runOnce(CFG, BOT).win) wins++;
const per = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${BP.RunMap.label(k)} ${(v / RUNS).toFixed(1)}`).join(", ");
console.log(`${BOT}, ${RUNS} забегов, ${((Date.now() - t0) / 1000).toFixed(0)} с, побед ${Math.round((100 * wins) / RUNS)}%`);
console.log(`На карте (узлов за забег): ${per(mapCnt)}`);
console.log(`Посещено за забег: ${per(visits)}`);
console.log(`Боёв ${fights}: с 2+ врагами ${multi}, с вожаком ${leaders}; миньоны сбежали в ${fledFights} боях (${fled} врагов); Ярость в ${rage} боях (${Math.round((100 * rage) / Math.max(1, multi))}% боёв с 2+ врагами)`);
