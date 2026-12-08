// Wide Range 2.0, правки 06.12 (вечер): «хлеб с условием» и крит-карты дешевле за убийства.
//  cards.*.bread {k, n} — простая атака или защита с прибавкой по условию (урон — через Cards.synergy, броня — engine.playCard):
//    killsTurn  — +n за каждого врага, убитого в этот ход (turnStats.kills)
//    killsFight — +n за каждого врага, убитого в этом бою (fightStats.kills6)
//    crits      — +n за каждый крит этого героя в этом бою (fightStats.crits6[hero])
//    grow       — после розыгрыша карта до конца боя +n (fightStats.grow[uid])
//    played     — +n за каждую карту, сыгранную этим героем в этот ход до неё
//    alone      — +n, если враг остался один
//    crowd      — +n за каждого живого врага
//    targeted   — +n, если на героя целится враг (Wide4.targeted)
//    hurt       — +n, если у героя половина ХП или меньше
//  cards.*.killFree — 0⚡, если в этот ход пати кого-то убила (Предвидение)
//  cards.*.killCheap — стоит на 1⚡ меньше за каждого врага, убитого в этот ход (до 0); скидка — tmpDown, Wide2.partyTurnEnd вернёт
window.BP = window.BP || {};

BP.Wide6 = (function () {
  const fs = (state) => state.fightStats || (state.fightStats = {});
  const heroOf = (state, card) => (state.heroes || []).find((h) => h.id === card.owner);
  const alive = (state) => (state.enemies || []).filter((e) => e.alive).length;

  function value(state, card, hero) {
    const b = card.bread; if (!b || !state.heroes) return 0;
    const h = hero || heroOf(state, card), f = fs(state), ts = state.turnStats || {};
    switch (b.k) {
      case "killsTurn": return b.n * (ts.kills || 0);
      case "killsFight": return b.n * (f.kills6 || 0);
      case "crits": return b.n * ((f.crits6 || {})[card.owner] || 0);
      case "grow": return (f.grow || {})[card.uid] || 0;
      case "played": return b.n * (ts.played || []).filter((p) => p.hero === card.owner && !p.merge).length;
      case "alone": return state.phase === "players" && alive(state) === 1 ? b.n : 0;
      case "crowd": return b.n * alive(state);
      case "targeted": return h && BP.Wide4 && BP.Wide4.targeted(state, h) ? b.n : 0;
      case "hurt": return h && h.hp <= h.maxHp / 2 ? b.n : 0;
    }
    if (BP.Wide7) return BP.Wide7.breadValue(state, card, h, b); // 08.12: attackers / near / front / elite / thorns
    return 0;
  }
  const isBlockCard = (card) => !(card.effects || []).some((e) => e.type === "damage");
  // Урон (Cards.synergy) — только атакам; броня — защитам
  const bonus = (state, card) => (card.bread && !isBlockCard(card) ? value(state, card) : 0);
  const blockBonus = (state, hero, card) => (card.bread && isBlockCard(card) ? value(state, card, hero) : 0);

  // ---------- счётчики ----------
  function onKill(state) {
    const f = fs(state); f.kills6 = (f.kills6 || 0) + 1;
    (state.heroes || []).forEach((h) => (h.hand || []).forEach((c) => { cheap(c, 1); if (c.killFree) free(c); }));
  }
  function cheap(c, n) {
    if (!c.killCheap || c.cost <= 0) return;
    const d = Math.min(c.cost, n); c.cost -= d; c.tmpDown = (c.tmpDown || 0) + d;
  }
  function onDraw(state, hero, c) { if (c && c.killCheap) cheap(c, (state.turnStats || {}).kills || 0); if (c && c.killFree && ((state.turnStats || {}).kills || 0)) free(c); }
  // killFree (06.12, ночь: Предвидение) — 0⚡, если в этот ход пати кого-то убила
  function free(c) { if (c.cost > 0) { c.tmpDown = (c.tmpDown || 0) + c.cost; c.cost = 0; } }
  function afterHits(state, hero, card, hits) {
    if (BP.Wide7) BP.Wide7.afterHits(state, hero, card, hits); // 08.12: урон для «Удара сквозь строй»
    const n = (hits || []).filter((h) => h.crit).length; if (!n) return;
    const f = fs(state); f.crits6 = f.crits6 || {}; f.crits6[hero.id] = (f.crits6[hero.id] || 0) + n;
  }
  function afterPlay(state, hero, card) {
    if (BP.Wide7) BP.Wide7.afterPlay(state, hero, card); // 08.12: Отголосок (копия), благословение «Отголосок»
    if (!card.bread || card.bread.k !== "grow") return;
    const f = fs(state); f.grow = f.grow || {}; f.grow[card.uid] = (f.grow[card.uid] || 0) + card.bread.n;
  }

  // ---------- текст ----------
  const WORD = {
    killsTurn: (n, u) => `+${n} ${u} за каждого врага, убитого в этот ход`,
    killsFight: (n, u) => `+${n} ${u} за каждого врага, убитого в этом бою`,
    crits: (n, u) => `+${n} ${u} за каждый твой крит в этом бою`,
    grow: (n, u) => `после розыгрыша +${n} ${u} до конца боя`,
    played: (n, u) => `+${n} ${u} за каждую карту, сыгранную тобой в этот ход до неё`,
    alone: (n, u) => `+${n} ${u}, если враг остался один`,
    crowd: (n, u) => `+${n} ${u} за каждого живого врага`,
    targeted: (n, u) => `+${n} ${u}, если на тебя целится враг`,
    hurt: (n, u) => `+${n} ${u}, если у тебя половина ХП или меньше`
  };
  const ICON = { killsTurn: "☠", killsFight: "☠", crits: "💥", grow: "📈", played: "🂠", alone: "1️⃣", crowd: "👥", targeted: "🎯", hurt: "❤" };
  function say(card) {
    const b = card.bread, W = Object.assign({}, WORD, BP.Wide7 ? BP.Wide7.WORD : {}); if (!b || !W[b.k]) return "";
    return W[b.k](b.n, isBlockCard(card) ? "блока" : "урона");
  }
  function text(card) {
    const out = [];
    if (card.bread) out.push(say(card));
    if (card.killCheap) out.push("−1⚡ за каждого врага, убитого в этот ход");
    if (card.killFree) out.push("0⚡, если в этот ход кого-то убили");
    if (BP.Wide7) out.push(...BP.Wide7.text(card)); // 08.12
    return out;
  }
  // Значки для CardFx.own: [icon, val, word, long, say]
  function parts(card) {
    const out = [];
    const I = Object.assign({}, ICON, BP.Wide7 ? BP.Wide7.ICON : {});
    if (card.bread && I[card.bread.k]) { const s = say(card); out.push([I[card.bread.k], "+" + card.bread.n, s, s.charAt(0).toUpperCase() + s.slice(1) + ".", s]); }
    if (card.killFree) out.push(["⚡", "0", "даром после убийства", "Стоит 0⚡, если в этот ход пати уже кого-то убила.", "0⚡, если в этот ход кого-то убили"]);
    if (card.killCheap) out.push(["⚡", "−1", "дешевле за убийства", "Стоит на 1⚡ меньше за каждого врага, убитого в этот ход (до 0).", "−1⚡ за каждое убийство в этот ход"]);
    if (BP.Wide7) out.push(...BP.Wide7.parts(card)); // 08.12
    return out;
  }

  return { value, bonus, blockBonus, onKill, onDraw, afterHits, afterPlay, text, parts, say };
})();
