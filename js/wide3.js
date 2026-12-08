// wide-range, правки 29.11: счётчики хода для улучшений-синергий, толпы раз в 3–4 боя, Таран.
//  04.12 (тест): старые Кровь и Кости удалены. Новая Кровь: урон «кровавой» карты (card.blood) или любой урон атаками героя
//    с «Кровавым пактом» (h.bloodAll) копится у героя (h.bloodCnt). Каждые rules.bloodEvery (15) — счётчик сбрасывается
//    на 15, герой лечится на rules.bloodHeal (4) ХП. «Кровавая ладонь» делает кровавыми остальные атаки в руке до конца боя.
//  Счётчики хода (state.turnStats): skills — сыграно скиллов пати (не атака и не защита, js/wide.js typeOf),
//    extraDraw — карт взято сверх обычного добора начала хода. Их читает Cards.synergy (улучшения Сноровка / Натиск).
//  Толпа (meta.crowd): раз в every боёв (случайно из [min, max]) обычный бой — толпа из тупых врагов (meta.waves.crowd).
window.BP = window.BP || {};

BP.Wide3 = (function () {
  const every = (state, h) => Math.max(5, (state.config.rules.bloodEvery || 15) - ((h && h.perm && h.perm.bloodLess) || 0)); // 05.12: «Жажда крови» −5
  const healOf = (state) => state.config.rules.bloodHeal || 4;
  const state0 = () => ({ config: window.GAME_CONFIG || {} });
  const bloodTxt = (state) => { const r = state.config.rules || {}; return `каждые ${r.bloodEvery || 15} урона — +${r.bloodHeal || 4} ХП${r.bloodStr ? ` и +${r.bloodStr} Силы на бой` : ""}`; }; // 08.12
  const isBlood = (hero, card) => !!card.blood || (!!hero.bloodAll && !!card.attack);

  // Удар картой прошёл (engine.playCard, после hurtEnemy)
  function onHit(state, hero, card, e, amount) {
    if (amount <= 0 || !card || !isBlood(hero, card)) return;
    hero.bloodCnt = (hero.bloodCnt || 0) + amount * (e && e.bleed ? 2 : 1); // 05.12: Кровопускание ×2
    while (hero.bloodCnt >= every(state, hero)) {
      hero.bloodCnt -= every(state, hero);
      const a = Math.max(0, Math.min(healOf(state), hero.maxHp - hero.hp));
      if (hero.alive) hero.hp += a;
      const st = state.config.rules.bloodStr || 0; if (st && hero.alive) BP.Wide.addStr(hero, st, "fight"); // 08.12: Сила на бой за срабатывание
      BP.Engine.fxPublic(state, { k: "hero", hero: hero.id, amount: 0, blocked: 0, status: `🩸 +${a} ХП${st ? `, +${st} 💪` : ""}` });
      BP.Engine.log(state, hero.name, `🩸 Кровь: ${every(state, hero)} урона — +${a} ХП${st ? ` и +${st} Силы на бой` : ""}`);
    }
  }

  // Эффекты карт (из Wide2.applyEffect). null — не наш
  function applyEffect(state, h, card, ef, primary, tHero) {
    switch (ef.type) {
      case "bloodAll": h.bloodAll = true; return `${h.name}: весь урон атаками — кровавый`;
      case "bloodHand": { let n = 0; (h.hand || []).forEach((c) => { if (c !== card && (c.effects || []).some((x) => x.type === "damage") && !c.blood) { c.blood = true; if (c.wBase) c.wBase.blood = true; n++; } });
        return `${h.name}: ${n} атак${n === 1 ? "а" : ""} в руке — кровавые до конца боя`; }
    }
    state._primary = primary; const r4 = BP.Wide4 ? BP.Wide4.applyEffect(state, h, card, ef, tHero) : null; delete state._primary; return r4; // 04.12; 05.12 — цель для Wide5
  }
  function effText(card, e) {
    switch (e.type) {
      case "bloodAll": return `до конца боя весь урон атаками героя — кровавый: ${bloodTxt(state0())}`;
      case "bloodHand": return `все атаки в руке до конца боя — кровавые: ${bloodTxt(state0())}`;
    }
    return BP.Wide4 ? BP.Wide4.effText(card, e) : null; // 04.12
  }

  function beforePlay() {}

  // Розыгрыш карты: считаем скиллы пати
  function onPlayed(state, hero, card) {
    if (!BP.Wide || !state.turnStats) return;
    if (BP.Wide.typeOf(card).id === "skill") state.turnStats.skills = (state.turnStats.skills || 0) + 1;
    if (BP.Wide5) BP.Wide5.onPlayed(state, hero, card); // 05.12: Сноровка
  }
  // Добор посреди хода (deck.draw): карта сверх обычного добора
  function onDraw(state) {
    if (state.startDraw || state.phase !== "players" || !state.turnStats) return;
    state.turnStats.extraDraw = (state.turnStats.extraDraw || 0) + 1;
    if (BP.Wide5) BP.Wide5.onExtraDraw(state); // 05.12: Натиск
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

  // Статусы врага (Status.enemy): после 04.12 у врагов счётчиков нет
  function statuses(state, e, add) { if (e.bleed) add("🩸", "Кровопускание", "Кровавый урон по этому врагу копится ×2.", true); } // 05.12
  // Статус героя (Status.hero)
  function heroStatus(state, h, add) {
    if (h.bloodAll || h.bloodCnt) add("🩸", `Кровь ${h.bloodCnt || 0}/${every(state, h)}`, `Кровавый урон героя копится. Каждые ${every(state, h)} — +${healOf(state)} ХП.${h.bloodAll ? " Кровавый пакт: все атаки героя кровавые." : ""}`);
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

  return { ram, onHit, beforePlay, applyEffect, effText, onPlayed, onDraw, crowdFlavor, statuses, heroStatus, isBlood };
})();
