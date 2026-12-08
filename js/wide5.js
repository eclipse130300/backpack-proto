// wide-range, правки 05.12 («яркие билды», Дмитрий): Power и карты, которые сразу включают билд.
//  drawStr  — Натиск (Power): каждая карта, взятая пати сверх стартового добора, даёт герою +N Силы на ход (h.drawStr).
//  critGive — Наводчик (Power лучника): отдал карту мерджем, пока крит готов (статус «Крит готов» или счётчик на последнем ударе) —
//             крит уходит союзнику (h.critGive, из Wide.afterMerge).
//  holdAll  — Терпение (Power лучника): рука героя не сбрасывается; каждая атака, пролежавшая ход в руке, +N урона (card.holdDmg,
//             сгорает после розыгрыша в Wide.release0).
//  trapStr  — Мастер ловушек (Power): Сила героя действует на урон его ловушек ×N (h.trapStr, из Wide2.trigger).
//  boltBonus — Мастер стрел (Power мага): Магические стрелы (cards.*.bolt) героя +N урона. boltHand — сбросить руку, взять столько же стрел.
//  bleed    — Кровопускание: кровавый урон по врагу копится ×2 (e.bleed, Wide3.onHit).
//  tauntAll — Вызов: все враги бьют этого героя в этот ход.
//  skillTough — улучшение «Сноровка»: сыграл — +N Стойкости на ход за каждый скилл пати в этот ход (card.skillTough, onPlayed).
window.BP = window.BP || {};

BP.Wide5 = (function () {
  const E = () => BP.Engine;

  // Прибавка урона карте (Cards.synergy): пролежала в руке, Магическая стрела
  function bonus(state, card) {
    const h = state.heroes && state.heroes.find((x) => x.id === card.owner);
    return (card.holdDmg || 0) + (card.bolt && h ? h.boltBonus || 0 : 0);
  }

  // Карта взята сверх стартового добора (Wide3.onDraw)
  function onExtraDraw(state) {
    state.heroes.forEach((h) => { if (h.alive && h.drawStr) BP.Wide.addStr(h, h.drawStr, "turn"); });
  }

  // Отдал карту мерджем (Wide.afterMerge): Наводчик передаёт крит
  function onGive(state, giver, ally, notes) {
    if (!giver.critGive || !ally || ally === giver) return;
    if (giver.critReady) { giver.critReady = false; ally.critReady = true; notes.push(`Наводчик: «Крит готов» → ${ally.name}`); return; }
    const c = Object.values(giver.crit || {}).find((x) => x.every > 0 && x.count >= x.every - 1);
    if (c) { c.count = 0; ally.critReady = true; notes.push(`Наводчик: крит ${giver.name} → ${ally.name}`); }
  }

  // Конец хода героя (до сброса руки): Терпение
  function turnEndHero(state, h) {
    if (!h.holdAll) return;
    h.retainAll = true;
    h.hand.forEach((c) => { if ((c.effects || []).some((e) => e.type === "damage")) { c.holdDmg = (c.holdDmg || 0) + h.holdAll; c.text = BP.Cards.text(c); } });
  }

  // Урон ловушки с Мастером ловушек
  function trapDmg(state, by, amount) {
    const h = state.heroes.find((x) => x.id === by);
    return amount + (h && h.trapStr ? Math.max(0, h.dmgBuff || 0) * h.trapStr : 0);
  }

  // Сыграна карта: Сноровка
  function onPlayed(state, hero, card) {
    if (!card.skillTough) return;
    const n = ((state.turnStats || {}).skills || 0) * card.skillTough;
    if (n > 0) { BP.Wide.addTough(hero, n, "fight"); E().log(state, hero.name, `Сноровка: +${n} Стойкости на бой`); } // 08.12: на бой (копится), было на ход
  }

  function applyEffect(state, h, card, ef, tHero, primary) {
    switch (ef.type) {
      case "drawStr": h.drawStr = (h.drawStr || 0) + ef.amount; return `${h.name}: каждая лишняя карта пати — +${h.drawStr} Силы на ход`;
      case "critGive": h.critGive = true; return `${h.name}: отданная карта уносит готовый крит`;
      case "holdAll": h.holdAll = (h.holdAll || 0) + ef.amount; return `${h.name}: рука не сбрасывается, атаки в руке растут`;
      case "trapStr": h.trapStr = Math.max(h.trapStr || 0, ef.amount); return `${h.name}: Сила ×${h.trapStr} на урон ловушек`;
      case "boltBonus": h.boltBonus = (h.boltBonus || 0) + ef.amount; return `${h.name}: Магические стрелы +${h.boltBonus} урона`;
      case "bleed": if (primary && primary.alive) { primary.bleed = true; return `${primary.name}: кровавый урон по нему копится ×2`; } return "";
      case "tauntAll": {
        const n = state.enemies.filter((e) => e.alive && e.intent && e.intent.targets && e.intent.targets.length).map((e) => {
          if (!e.intent.targets.includes(h.id)) e.intent.targets[0] = h.id; else e.intent.targets = [h.id].concat(e.intent.targets.filter((t) => t !== h.id));
          e.intent.taunted = h.id; return e; }).length;
        return `${n} враг${n === 1 ? "" : n > 1 && n < 5 ? "а" : "ов"} бьют ${h.name}`;
      }
      case "boltHand": {
        const others = h.hand.filter((c) => c !== card), n = others.length;
        h.hand = h.hand.filter((c) => c === card);
        BP.Deck.discardAll(state, h, others.map((c) => BP.Wide.release(state, c, false)));
        for (let i = 0; i < n; i++) {
          const b = E().makeCard(state, ef.card || "m_bolt"); b.uid = "c" + state.seq++; b.owner = h.id; b.ex = true; b.exhaust = true; b.temp = true;
          if (ef.bonus) (b.effects || []).forEach((x) => { if (x.type === "damage") x.amount += ef.bonus; }); // полишинг 06.12: стрелы сильнее
          b.text = BP.Cards.text(b); h.hand.push(b);
        }
        return `${h.name}: ${n} карт → Магические стрелы`;
      }
    }
    return null;
  }
  function effText(card, e) {
    switch (e.type) {
      case "drawStr": return `каждая карта, взятая пати сверх стартового добора, — +${e.amount} Силы на ход`;
      case "critGive": return "отдал карту мерджем, пока крит готов (или следующий удар критует) — крит уходит союзнику";
      case "holdAll": return `рука не сбрасывается в конце хода; каждая атака в руке за ход +${e.amount} урона (до розыгрыша)`;
      case "trapStr": return `Сила героя действует на урон его ловушек ×${e.amount}`;
      case "boltBonus": return `Магические стрелы героя +${e.amount} урона`;
      case "bleed": return "кровавый урон по цели копится ×2 до конца боя";
      case "tauntAll": return "все враги бьют этого героя в этот ход";
      case "boltHand": return `сбрось остальную руку — возьми столько же Магических стрел${e.bonus ? ` +${e.bonus} урона` : ""} (сгорают после розыгрыша)`;
    }
    return null;
  }

  function fightStart(state, h) { Object.assign(h, { drawStr: 0, critGive: false, holdAll: 0, trapStr: 0, boltBonus: 0 }); }

  function heroStatus(state, h, add) {
    if (h.drawStr) add("🂠", `Натиск +${h.drawStr}`, `Каждая карта, взятая пати сверх стартового добора, даёт +${h.drawStr} Силы на ход.`);
    if (h.critGive) add("🎯", "Наводчик", "Отданная мерджем карта уносит готовый крит союзнику.");
    if (h.holdAll) add("📌", `Терпение +${h.holdAll}`, `Рука не сбрасывается. Каждая атака в руке за ход +${h.holdAll} урона.`);
    if (h.trapStr) add("🪤", `Мастер ловушек ×${h.trapStr}`, `Сила героя действует на урон его ловушек ×${h.trapStr}.`);
    if (h.boltBonus) add("✨", `Мастер стрел +${h.boltBonus}`, `Магические стрелы героя +${h.boltBonus} урона.`);
  }

  const ICON = { drawStr: "🂠", critGive: "🎯", holdAll: "📌", trapStr: "🪤", boltBonus: "✨", bleed: "🩸", tauntAll: "📣", boltHand: "✨",
    strPerDraw: "💪", giveDraw: "🂠", bloodAll: "🩸", bloodHand: "🩸" };
  return { ICON, bonus, onExtraDraw, onGive, turnEndHero, trapDmg, onPlayed, applyEffect, effText, fightStart, heroStatus };
})();
