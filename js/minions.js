// Wide Range 2.0 (06.12): конец боя как в Slay the Spire и рост давления врагов.
//   Вожак и миньоны (meta.minions): в бою из 2+ врагов самый толстый (по базовому ХП) — Вожак, если хоть один враг
//     «мелкий» рядом с ним: не хитрый (role special) и с базовым ХП не больше ratio × ХП вожака. Такие — Миньоны.
//     Вожак погиб — миньоны сбегают, бой кончается досрочно (если больше никого нет). Призванные вожаком — тоже миньоны.
//   Последний бой (rules.lastStand): когда в бою из 2+ врагов остался один, с шансом chance он впадает в Ярость:
//     сразу +str Силы и ещё +perTurn Силы после каждого своего хода. Бросается один раз за бой — бывает не в каждом бою.
//   Эскалация (rules.escalate): с хода from все враги в конце своего хода получают +str Силы (на весь бой). 0 — выключено.
window.BP = window.BP || {};

BP.Minions = (function () {
  const alive = (state) => state.enemies.filter((e) => e.alive);
  const base = (state, e) => (state.config.enemies[e.type] || {}).hp || 0;

  // Начало боя (engine.startFight): кто вожак, кто миньоны
  function setup(state) {
    state.lastStand = { rolled: false, start: state.enemies.length };
    const mc = (state.config.meta || {}).minions;
    if (!mc || !mc.enabled || state.enemies.length < 2) return;
    const list = state.enemies.slice().sort((a, b) => base(state, b) - base(state, a)), lead = list[0];
    // special: true — хитрые враги тоже могут быть миньонами (как Шаман/Ведьма у вожака в StS)
    const mins = list.slice(1).filter((e) => (mc.special || (state.config.enemies[e.type] || {}).role !== "special") && base(state, e) <= base(state, lead) * (mc.ratio || 0.6));
    if (!mins.length || base(state, list[1]) === base(state, lead)) return;
    lead.leader = true;
    const k = mc.leaderHp || 1; // вожак толще: бой кончается на нём, а не на добивании свиты
    if (k !== 1) { lead.hp = lead.maxHp = Math.round(lead.maxHp * k); lead.armor = lead.maxArmor = Math.round((lead.armor || 0) * k); }
    mins.forEach((e) => (e.minion = lead.uid));
  }

  // Призыв (foes2 summon): призванные вожаком — его миньоны
  function onSummon(state, by, list) { if (by && by.leader) list.forEach((e) => (e.minion = by.uid)); }

  // Враг погиб (engine.hurtEnemy)
  function onDeath(state, e) {
    if (e.leader) {
      const fled = alive(state).filter((x) => x.minion === e.uid);
      fled.forEach((x) => { x.alive = false; x.fled = true; x.hp = Math.max(0, x.hp); BP.Engine.fxPublic(state, { k: "foe", uid: x.uid, text: "сбегает!" }); });
      if (fled.length) BP.Engine.log(state, "—", `Вожак пал — миньоны сбегают: ${fled.map((x) => x.name).join(", ")}`);
    }
    lastStand(state);
  }

  function lastStand(state) {
    const ls = state.lastStand, r = state.config.rules.lastStand, left = alive(state);
    if (!ls || ls.rolled || !r || !r.chance || ls.start < 2 || left.length !== 1) return;
    ls.rolled = true;
    const e = left[0];
    if (e.leader && r.notLeader) return; // вожак и так опасен — Ярость только «мелкому» последнему
    if (!(Math.random() < r.chance)) return;
    e.str = (e.str || 0) + (r.str || 0); e.rage = r.perTurn || 0;
    BP.Engine.fxPublic(state, { k: "foe", uid: e.uid, text: "ЯРОСТЬ!" });
    BP.Engine.log(state, e.name, `остался один и впадает в Ярость: Сила +${r.str || 0}${e.rage ? `, +${e.rage} после каждого своего хода` : ""}`);
    if (state.phase === "players") BP.Engine.computeIntent(state, e);
  }

  // Конец действия врага (engine.actEnemy): Ярость и эскалация
  function afterAct(state, e) {
    if (!e.alive) return;
    if (e.rage) e.str = (e.str || 0) + e.rage;
    const es = state.config.rules.escalate;
    if (es && es.str && state.turn >= (es.from || 1)) e.str = (e.str || 0) + es.str;
  }

  function statuses(state, e, add) {
    if (e.leader) add("👑", "Вожак", "Убей его — его миньоны сбегут.");
    if (e.minion) add("🐾", "Миньон", "Сбежит, если погибнет вожак.");
    if (e.rage) add("😡", "Ярость", `Остался один: после каждого своего хода +${e.rage} Силы.`, true);
  }

  return { setup, onSummon, onDeath, afterAct, statuses };
})();
