// Wide Range 2.0, 06.12 (ночь): риск-реворд в боях глазами ботов.
//   Принцип Дмитрия: игрок рискнул, не ушёл в глухую оборону, добил опасного врага — а не добил бы, его бы сильно пробили.
//   Опасный враг: в начале хода игроков его удар по одному герою ≥ DANGER его макс. ХП (с Уязвимостью).
//   В конце хода игроков (перед ходом врагов) для каждого опасного врага:
//     «рискнул и добил»  — враг убит, а брони у цели меньше, чем удар минус PUNISH макс. ХП (не добил бы — сильно пробили бы);
//     «добил в броне»    — враг убит, но броня и так закрывала удар;
//     «ушёл в броню»     — враг жив, броня закрывает удар (почти целиком);
//     «пробили»          — враг жив, броня не закрыла: цель получит ≥ PUNISH макс. ХП.
//   node tools/risk-sim.js 20 medium --seed 1   (BP_SET='{json}' — временная правка конфига)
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
const DANGER = 0.25, PUNISH = 0.15;

let REAL = null, fightNo = 0;
const fights = []; // {kind, no, turns, danger, riskKill, safeKill, turtle, hit}
let cur = null, snap = null, lastKey = "";
const setup0 = BP.Minions.setup;
BP.Minions.setup = (state) => { setup0(state); REAL = state; fightNo++; cur = { kind: (state.enc || {}).flavor || (state.enc || {}).kind || "?", no: fightNo, danger: 0, riskKill: 0, safeKill: 0, turtle: 0, hit: 0, turns: 0 }; fights.push(cur); snap = null; lastKey = ""; };
const vuln = (h) => (BP.Foes && BP.Foes.has(h, "hvuln") ? 1.5 : 1);
function takeSnap(s) {
  const out = [];
  s.enemies.filter((e) => e.alive && e.intent).forEach((e) => {
    const it = e.intent, dmg = it.type === "attack" ? (it.damage || 0) * (it.hits || 1) : 0;
    if (!dmg) return;
    (it.targets || []).forEach((hid) => {
      const h = s.heroes.find((x) => x.id === hid && x.alive); if (!h) return;
      const hit = Math.ceil(dmg * vuln(h));
      if (hit >= DANGER * h.maxHp) out.push({ uid: e.uid, hid, hit, maxHp: h.maxHp });
    });
  });
  return out;
}
const step0 = BP.Engine.enemyStep;
BP.Engine.enemyStep = (s) => {
  if (s === REAL && cur) {
    const key = s.turn + "|" + fightNo;
    if (s.phase !== "players" && snap && snap.key === key && !snap.done) { // первый шаг врагов — конец хода игроков
      snap.done = true;
      snap.list.forEach((d) => {
        const e = s.enemies.find((x) => x.uid === d.uid), h = s.heroes.find((x) => x.id === d.hid);
        if (!h) return;
        const block = (h.block || 0) + (h.startBlock || 0), left = d.hit - block, big = left >= PUNISH * d.maxHp;
        cur.danger++;
        if (!e || !e.alive) { if (big) cur.riskKill++; else cur.safeKill++; } else if (big) cur.hit++; else cur.turtle++;
      });
    }
  }
  const r = step0(s);
  if (s === REAL && cur && s.phase === "players") {
    const key = s.turn + "|" + fightNo;
    if (key !== lastKey) { lastKey = key; cur.turns = s.turn; snap = { key, list: takeSnap(s), done: false }; }
  }
  return r;
};
// первый ход боя: намерения есть сразу после startFight — снимок при первом enemyStep не успеет, поэтому ловим startFight
const sf0 = BP.Engine.startFight;
BP.Engine.startFight = function (state) { const r = sf0.apply(this, arguments); if (state === REAL && cur) { lastKey = state.turn + "|" + fightNo; snap = { key: lastKey, list: takeSnap(state), done: false }; } return r; };

let wins = 0; const t0 = Date.now();
for (let i = 0; i < RUNS; i++) { fightNo = 0; if (BP.Sim.runOnce(CFG, BOT).win) wins++; }

const by = {}; fights.forEach((f) => { const k = f.kind; (by[k] = by[k] || []).push(f); });
const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "—");
console.log(`\n=== риск-реворд, ${BOT}, ${RUNS} забегов, побед ${pct(wins, RUNS)} (опасно: удар ≥${DANGER * 100}% ХП, сильно пробили: ≥${PUNISH * 100}% ХП) ===`);
console.log("Вид боя   боёв  ходов  опасн./бой  рискнул и добил  добил в броне  ушёл в броню  пробили   боёв с «рискнул и добил»");
Object.entries(by).forEach(([k, l]) => {
  const s = (f) => l.reduce((a, x) => a + x[f], 0), d = s("danger");
  console.log(`${k.padEnd(9)} ${String(l.length).padStart(4)}  ${(s("turns") / l.length).toFixed(1).padStart(5)}  ${(d / l.length).toFixed(1).padStart(10)}  ${pct(s("riskKill"), d).padStart(15)}  ${pct(s("safeKill"), d).padStart(13)}  ${pct(s("turtle"), d).padStart(12)}  ${pct(s("hit"), d).padStart(7)}   ${pct(l.filter((f) => f.riskKill > 0).length, l.length).padStart(10)}`);
});
const all = fights, d = all.reduce((a, x) => a + x.danger, 0);
console.log(`Всего: боёв ${all.length}, опасных моментов ${d}, «рискнул и добил» ${pct(all.reduce((a, x) => a + x.riskKill, 0), d)}, боёв с таким моментом ${pct(all.filter((f) => f.riskKill > 0).length, all.length)}`);
console.log(`(${((Date.now() - t0) / 1000).toFixed(1)} с)`);
