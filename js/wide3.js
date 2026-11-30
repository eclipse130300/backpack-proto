// wide-range, правки 29.11: Кровь и Кости через порог, счётчики хода для улучшений-синергий, толпы раз в 3–4 боя.
//  Порог (rules.threshold, 10): атака с blood / bone (или любая атака героя с Некромантией — h.necro) копит нанесённый урон
//    в счётчике на враге (e.blood / e.bone). Дошёл до порога — срабатывает и сбрасывается в 0:
//      Кровь — тот, кто добил счётчик, лечится на половину порога (без потолка, до макс. ХП);
//      Кости — враг «лопается»: каждый соседний враг получает половину порога костяного урона (копится и в его счётчик —
//        цепочка, «гирлянда»). Глубина цепочки ограничена (MAX_DEPTH), каждый враг лопается не больше 3 раз за розыгрыш.
//  Надрез (bloodMark) — сразу +N в счётчик Крови цели (карта удалена 29.11 (2), эффект остался в коде).
//  Счётчики хода (state.turnStats): skills — сыграно скиллов пати (не атака и не защита, js/wide.js typeOf),
//    extraDraw — карт взято сверх обычного добора начала хода. Их читает Cards.synergy (улучшения Сноровка / Натиск).
//  Толпа (meta.crowd): раз в every боёв (случайно из [min, max]) обычный бой — толпа из тупых врагов (meta.waves.crowd).
window.BP = window.BP || {};

BP.Wide3 = (function () {
  const MAX_DEPTH = 12;
  const thr = (state) => state.config.rules.threshold || 10;
  const half = (state) => Math.ceil(thr(state) / 2);

  // Карта копит Кровь / Кости?
  const kinds = (hero, card) => ({ blood: !!card.blood, bone: !!card.bone || (!!hero.necro && !!card.attack) });

  // Удар картой прошёл (engine.playCard, после hurtEnemy)
  function onHit(state, hero, card, e, amount) {
    if (amount <= 0 || !card) return;
    const k = kinds(hero, card);
    if (k.blood) addBlood(state, hero, e, amount);
    if (k.bone) addBone(state, hero, e, amount, 0);
  }

  function addBlood(state, hero, e, n) {
    e.blood = (e.blood || 0) + n;
    if (e.blood < thr(state)) return;
    e.blood = 0;
    const a = Math.max(0, Math.min(half(state), hero.maxHp - hero.hp));
    if (hero.alive) hero.hp += a;
    BP.Engine.fxPublic(state, { k: "hero", hero: hero.id, amount: 0, blocked: 0, status: `🩸 +${a} ХП` });
    BP.Engine.log(state, hero.name, `🩸 порог Крови на ${e.name}: +${a} ХП`);
  }

  function addBone(state, hero, e, n, depth) {
    e.bone = (e.bone || 0) + n;
    if (e.bone < thr(state) || depth > MAX_DEPTH) return;
    e.bone = 0;
    e.bonePops = (e.bonePops || 0) + 1;
    if (e.bonePops > 3) return;
    const r = state.config.rules, dmg = half(state);
    const near = BP.Hex.neighbors(e.col, e.row, r.cols, r.rows).map((c) => BP.Cards.enemyAt(state, c.col, c.row)).filter((x) => x && x.alive && x !== e);
    BP.Engine.log(state, hero.name, `🦴 ${e.name} лопается: ${near.length ? near.map((x) => x.name).join(", ") + ` −${dmg}` : "соседей нет"}`);
    near.forEach((x) => {
      BP.Engine.hurtEnemy(state, x, dmg, hero.id, false, "bone", 2);
      addBone(state, hero, x, dmg, depth + 1);
    });
  }

  // Эффекты карт (из Wide2.applyEffect). null — не наш
  function applyEffect(state, h, card, ef, primary) {
    switch (ef.type) {
      case "bloodMark": if (primary && primary.alive) { primary.blood = Math.min(thr(state) - 1, (primary.blood || 0) + ef.amount); return `${primary.name}: Кровь ${primary.blood}/${thr(state)}`; } return "";
      case "necro": h.necro = true; return `${h.name}: весь урон его атак — костяной`;
      // правки 30.11 (Статусные билды): все атаки в руке героя — костяные до конца боя
      case "boneHand": { let n = 0; (h.hand || []).forEach((c) => { if (c !== card && (c.effects || []).some((x) => x.type === "damage") && !c.bone) { c.bone = true; if (c.wBase) c.wBase.bone = true; n++; } });
        return `${h.name}: ${n} атак${n === 1 ? "а" : ""} в руке — костяные до конца боя`; }
    }
    return null;
  }
  function effText(card, e) {
    switch (e.type) {
      case "bloodMark": return `+${e.amount} в счётчик Крови цели`;
      case "necro": return "до конца боя весь урон атаками героя — костяной";
      case "boneHand": return "все атаки в руке до конца боя — костяные";
    }
    return null;
  }

  // Начало розыгрыша: сбросить «сколько раз лопнул»
  function beforePlay(state) { (state.enemies || []).forEach((e) => { e.bonePops = 0; }); }

  // Розыгрыш карты: считаем скиллы пати
  function onPlayed(state, hero, card) {
    if (!BP.Wide || !state.turnStats) return;
    if (BP.Wide.typeOf(card).id === "skill") state.turnStats.skills = (state.turnStats.skills || 0) + 1;
  }
  // Добор посреди хода (deck.draw): карта сверх обычного добора
  function onDraw(state) {
    if (state.startDraw || state.phase !== "players" || !state.turnStats) return;
    state.turnStats.extraDraw = (state.turnStats.extraDraw || 0) + 1;
  }

  // ---------- толпа ----------
  // runmap.makeEncounter: пора ли толпе. Возвращает вид боя (как flavors.*) или null
  function crowdFlavor(state, type) {
    const c = state.config.meta.crowd, run = state.run;
    if (!c || !run || !c.every) return null;
    if (run.crowdIn === undefined) run.crowdIn = roll(c.every);
    run.crowdIn--;
    if (run.crowdIn > 0 || !(c.on || ["w2", "w3"]).includes(type)) { if (run.crowdIn < 0) run.crowdIn = 0; return null; }
    run.crowdIn = roll(c.every);
    return { id: "crowd", first: c.first || "crowd", hp: c.hp, dmg: c.dmg, name: c.name || "толпа" };
  }
  const roll = (ev) => (Array.isArray(ev) ? ev[0] + Math.floor(Math.random() * (ev[1] - ev[0] + 1)) : ev);

  // Статусы врага (Status.enemy)
  function statuses(state, e, add) {
    if (e.blood) add("🩸", `Кровь ${e.blood}/${thr(state)}`, `Урон картами Крови копится. На ${thr(state)} — тот, кто добил, лечится на ${half(state)} ХП, счётчик сбрасывается.`);
    if (e.bone) add("🦴", `Кости ${e.bone}/${thr(state)}`, `Урон картами Костей копится. На ${thr(state)} — враг лопается: каждый сосед получает ${half(state)} костяного урона.`);
  }

  // Таран (правки 29.11 (2)): враг, которого дотолкали до другого врага или до края поля, оглушён и получает ещё 50%
  //   урона Тарана по нему. Неподвижного (Громила) не сдвинуть — бонуса нет; врезался в Громилу — бонус толкнутому.
  function ram(state, e, hits, heroId) {
    if (!e || !e.alive || !e._bump) return "";
    e._bump = false;
    const dealt = (hits || []).filter((h) => h.enemy === e.uid && h.src === "card").reduce((s, h) => s + h.amount, 0);
    const bonus = Math.ceil(dealt * 0.5);
    e.stunned = true; e.intent = { type: "stunned" };
    if (bonus > 0) BP.Engine.hurtEnemy(state, e, bonus, heroId, false, "card", 1);
    return `${e.name}: удар о преграду — оглушён${bonus > 0 ? `, ещё −${bonus}` : ""}`;
  }

  return { ram, onHit, beforePlay, applyEffect, effText, onPlayed, onDraw, crowdFlavor, statuses, kinds };
})();
