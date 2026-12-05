// wide-range, правки 04.12 (доска «Пулы карт», первые правки Дмитрия): новые условия и результаты эффектов мерджа,
// новые карты и улучшения. Хуки: Wide.condOk → cond, Wide.rebuild (lowMult), Cards.computeHits → hitMult,
// Cards.mergeCost → mergeTax, Wide3.applyEffect/effText → applyEffect/effText, Deck.draw → onDraw, Wide2.spendFree → afterPlay.
window.BP = window.BP || {};

BP.Wide4 = (function () {
  // ---------- условия эффектов мерджа ----------
  // targeted: true — героя (владельца плашки) хотят атаковать: хоть один живой враг целится в него в этот ход
  // blockMin: N — у героя N+ брони
  function targeted(state, hero) {
    return (state.enemies || []).some((e) => e.alive && e.intent && (e.intent.targets || []).includes(hero.id) && (e.intent.damage || e.intent.type === "attack"));
  }
  function cond(state, c, holder) {
    if (c.targeted && (!holder || !targeted(state, holder))) return false;
    if (c.blockMin !== undefined && (!holder || (holder.block || 0) < c.blockMin)) return false;
    return true;
  }

  // ---------- множители по цели ----------
  // card.lowMult — эффект мерджа «У врага <50% ХП → урон ×2»; card.fullMult — Подпитка: по цели с полным ХП ×2
  function hitMult(card, e) {
    let m = 1;
    if (card.lowMult && e.hp * 2 < e.maxHp) m *= card.lowMult;
    if (card.fullMult && e.hp >= e.maxHp) m *= card.fullMult;
    return m;
  }

  // ---------- «Мердж стоит на 1⚡ дороже» — плашка на любой из двух карт ----------
  function mergeTax(src, dst) {
    const t = (c) => ((c && c.mfx) || []).reduce((s, f) => s + ((f.do || {}).mergeTax || 0), 0);
    return t(src) + t(dst);
  }

  // ---------- эффекты карт ----------
  // strPerDraw — Ловкач: +amount Силы на бой за каждую карту, взятую пати в этот ход сверх начального добора
  // giveDraw — Передача: союзник-цель берёт amount карт за каждую карту, отданную этим героем мерджем в этот ход
  function applyEffect(state, h, card, ef, tHero) {
    const ts = state.turnStats || {};
    switch (ef.type) {
      case "strPerDraw": {
        const n = (ts.extraDraw || 0) * ef.amount;
        if (n > 0 && BP.Wide) BP.Wide.addStr(h, n, "fight");
        return `${h.name}: +${n} Силы на бой (взято карт: ${ts.extraDraw || 0})`;
      }
      case "giveDraw": {
        const to = tHero || h, n = ((ts.merges || {})[h.id] || 0) * ef.amount;
        if (n > 0) BP.Deck.draw(state, to, n);
        return `${to.name} берёт ${n} карт${n === 1 ? "у" : n > 1 && n < 5 ? "ы" : ""}`;
      }
    }
    return BP.Wide5 ? BP.Wide5.applyEffect(state, h, card, ef, tHero, state._primary) : null; // 05.12
  }
  function effText(card, e) {
    switch (e.type) {
      case "strPerDraw": return `+${e.amount} Силы на бой за каждую карту, взятую пати в этот ход`;
      case "giveDraw": return `союзник берёт ${e.amount} карту за каждую карту, отданную тобой мерджем в этот ход`;
    }
    return BP.Wide5 ? BP.Wide5.effText(card, e) : null; // 05.12
  }

  // ---------- «Ловкость рук» (04.12): стоит 0⚡, если сыграна первой картой героя в ходу ----------
  const playedYet = (state, h) => ((state.turnStats || {}).played || []).some((p) => p.hero === h.id && !p.merge);
  function free(c) { if (c.drawFree && c.cost > 0 && !c.firstFree) { c.firstFree = c.cost; c.tmpDown = (c.tmpDown || 0) + c.cost; c.cost = 0; c.freeNow = true; } }
  function unfree(c) { if (c.firstFree) { c.cost += c.firstFree; c.tmpDown -= c.firstFree; if (!c.tmpDown) delete c.tmpDown; delete c.firstFree; delete c.freeNow; } }
  function onDraw(state, h, c) { if (c.drawFree && state.turnStats && !playedYet(state, h)) free(c); }
  function afterPlay(state, h, card) { (h.hand || []).forEach((c) => { if (c !== card) unfree(c); }); }

  return { cond, targeted, hitMult, mergeTax, applyEffect, effText, onDraw, afterPlay };
})();
