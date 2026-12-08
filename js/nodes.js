// Wide Range 2.0 (06.12): узлы карты вне боя — костёр, магазин героя, ивенты (как в Slay the Spire).
// Состояние — state.node = { id, kind: "camp" | "shop" | "event", event, offers: {hid: [вариант…]}, picks: {hid: [номер…]}, done: {hid: текст} }.
// Каждый герой выбирает сам за себя (как награду). Вариант: { label, text, eff, need?, card? }.
//   need — после клика нужно выбрать карту своей колоды: "up" (Усилить) | "remove" (удалить) | "dupe" (копия) | "transform" (заменить случайной).
// Действие игрока — engine.applyAction { a: "nodePick", hero, idx, card? } (idx −1 — уйти / закончить).
// Магазин (meta.shop): у каждого героя свои карты его класса, бесплатно, взять до meta.shop.picks; 06.12: услуга «Сжечь карту»
//   (meta.shop.remove, вариант service: true — вне лимита picks).
// Ивенты — config.meta.events. Эффекты варианта (eff): hp (±ХП, не ниже 1), heal (доля макс. ХП), maxHp, card (редкость случайной
//   новой карты — видна заранее), up (Усилить на выбор), upRandom N, remove, dupe, transform, curse (id мусорной карты в колоду),
//   str / tough (Сила / Стойкость навсегда, h.perm). needHp — вариант доступен, только если ХП больше N.
window.BP = window.BP || {};

BP.Nodes = (function () {
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const M = (state) => state.config.meta;
  const hero = (state, hid) => state.heroes.find((h) => h.id === hid);

  // ---------- Случайная новая карта класса героя заданной редкости ----------
  // полишинг 06.12: kind — "attack" (есть урон) | "block" (броня без урона) | "any"
  function kindOk(state, id, kind) {
    const c = state.config.cards[id], ef = c.effects || [], dmg = ef.some((e) => e.type === "damage"), blk = ef.some((e) => /^block/.test(e.type));
    if (!kind || kind === "any") return true;
    if (c.unplayable) return false;
    if (kind === "buff") return ef.some((e) => e.type === "str" || e.type === "tough"); // 06.12 (ночь): слот Силы/Стойкости
    if (c.power) return false;
    return kind === "attack" ? dmg : blk && !dmg;
  }
  function rollCard(state, hid, rarity, except, kind) {
    const have = {}; (state.run.decks[hid] || []).forEach((sp) => (have[sp.id] = (have[sp.id] || 0) + 1));
    let all = BP.Meta.pool(state, hid).filter((c) => (have[c] || 0) < (M(state).maxCopies || 2) && !(except || []).includes(c));
    if (kind && kind !== "any") { const k = all.filter((c) => kindOk(state, c, kind)); if (k.length) all = k; }
    const T = BP.Meta.TIERS;
    for (let i = T.indexOf(rarity || "common"); i >= 0; i--) { const l = all.filter((c) => BP.Meta.rarityOf(state, c) === T[i]); if (l.length) return rand(l); }
    return all.length ? rand(all) : null;
  }
  const cardName = (state, id) => (state.config.cards[id] || {}).name || id;
  const pct = (x) => Math.round(x * 100) + "%";

  // ---------- Вход в узел ----------
  function enter(state, n) {
    const kind = n.type;
    const node = { id: state.seq++, kind, offers: {}, picks: {}, done: {} };
    BP.Meta.refreshView(state);
    if (kind === "event") node.event = pickEvent(state);
    if (BP.Shrines && BP.Shrines.isShrine(node)) { state.node = node; state.phase = "node"; BP.Shrines.enter(state, node); return; } // 08.12: Храм, часовни (js/shrines.js)
    state.heroes.forEach((h) => (node.offers[h.id] = offersFor(state, node, h)));
    state.node = node; state.phase = "node";
    BP.Engine.log(state, "Пати", kind === "event" ? `ивент «${M(state).events[node.event].name}»` : kind === "shop" ? "магазин" : "костёр");
  }

  // Ивент: случайный из ещё не встреченных в забеге (все встречены — любой)
  function pickEvent(state) {
    const ev = M(state).events || {}, seen = state.run.seenEvents || (state.run.seenEvents = []);
    let ids = Object.keys(ev).filter((id) => !seen.includes(id));
    if (!ids.length) ids = Object.keys(ev);
    const id = rand(ids); seen.push(id);
    return id;
  }

  function offersFor(state, node, h) {
    const m = M(state);
    if (node.kind === "camp") {
      const heal = Math.ceil(h.maxHp * (m.campHeal || 0.3));
      return [{ label: "🔥 Отдых", text: `+${Math.min(heal, h.maxHp - h.hp)} ХП (${pct(m.campHeal || 0.3)} макс.)`, eff: { heal: m.campHeal || 0.3 } },
              { label: "⚒ Ковка", text: "Усилить одну карту на выбор", eff: { up: true }, need: "up" }];
    }
    if (node.kind === "shop") {
      const sh = m.shop || {}, out = [], taken = [];
      (sh.rarities || ["common", "common", "uncommon", "uncommon", "rare"]).forEach((r, i) => {
        const c = rollCard(state, h.id, r, taken, (sh.kinds || [])[i]); if (!c) return; taken.push(c);
        out.push({ label: "Новая карта", text: cardName(state, c), card: c, rarity: BP.Meta.rarityOf(state, c), eff: { cardId: c } });
      });
      // 06.12: услуга «Сжечь карту» (как удаление карты у торговца в StS) — не входит в лимит picks
      if (sh.remove) out.push({ label: "🔥 Сжечь карту", text: "удалить карту из колоды (не входит в лимит)", eff: { remove: true }, need: "remove", service: true,
        off: (state.run.decks[h.id] || []).length > (m.minDeck || 0) ? undefined : `в колоде не меньше ${m.minDeck} карт` });
      return out;
    }
    const ev = m.events[node.event];
    return ev.options.map((o) => {
      const x = JSON.parse(JSON.stringify(o));
      if (x.eff && x.eff.card) { x.eff.cardId = rollCard(state, h.id, x.eff.card); x.card = x.eff.cardId; x.rarity = x.eff.card; }
      if (x.eff && x.eff.card && !x.eff.cardId) x.off = "нет подходящих карт";
      if (x.needHp && h.hp <= x.needHp) x.off = `нужно больше ${x.needHp} ХП`;
      x.need = x.eff && (x.eff.up ? "up" : x.eff.remove ? "remove" : x.eff.dupe ? "dupe" : x.eff.transform ? "transform" : null);
      return x;
    });
  }

  // Подходит ли карта колоды для выбора need
  function cardOk(state, h, c, need) {
    const sp = BP.Meta.specOf(state, h.id, c.spec);
    if (!sp) return false;
    if (need === "up") return BP.Meta.canForgeUp(state, h, c);
    if (need === "remove" || need === "transform") return (state.run.decks[h.id] || []).length > (M(state).minDeck || 0) || need === "transform";
    if (need === "dupe") return !c.junk;
    if (need === "wipe") return (c.mfx || []).length > 0; // 08.12: Часовня забвения — у карты есть эффекты мерджа
    return true;
  }
  const maxPicks = (state, node) => (node.kind === "shop" ? (M(state).shop || {}).picks || 2 : 1);
  // Сколько взято «по лимиту» (услуги магазина не считаются) и всё ли уже взято
  const used = (node, hid) => (node.picks[hid] || []).filter((i) => !((node.offers[hid] || [])[i] || {}).service).length;
  const allUsed = (state, node, hid) => used(node, hid) >= maxPicks(state, node) && (node.offers[hid] || []).every((o, i) => !o.service || o.off || (node.picks[hid] || []).includes(i));

  // ---------- Выбор героя ----------
  function pick(state, h, idx, cardUid) {
    const node = state.node;
    if (!node) return "Не узел";
    if (node.done[h.id]) return "Уже сделано";
    if (BP.Shrines && BP.Shrines.isShrine(node)) return BP.Shrines.pick(state, h, idx, cardUid); // 08.12
    const picks = node.picks[h.id] || (node.picks[h.id] = []);
    if (idx === -1) { node.done[h.id] = picks.length ? doneText(state, node, h) : "ушёл"; return null; }
    const o = (node.offers[h.id] || [])[idx];
    if (!o) return "Нет такого варианта";
    if (o.off) return "Недоступно: " + o.off;
    if (picks.includes(idx)) return "Уже взято";
    if (!o.service && used(node, h.id) >= maxPicks(state, node)) return "Больше брать нельзя";
    let c = null;
    if (o.need) {
      c = (h.runCards || []).find((x) => x.spec === cardUid);
      if (!c || !cardOk(state, h, c, o.need)) return "Выберите подходящую карту";
    }
    const txt = apply(state, h, o.eff || {}, c);
    picks.push(idx); (node.texts || (node.texts = {}))[h.id] = ((node.texts || {})[h.id] || []).concat(txt);
    BP.Engine.log(state, h.name, `${node.kind === "shop" ? "магазин" : node.kind === "camp" ? "костёр" : "ивент"}: ${txt}`);
    if (allUsed(state, node, h.id)) node.done[h.id] = doneText(state, node, h);
    BP.Meta.refreshView(state);
    return null;
  }
  const doneText = (state, node, h) => ((node.texts || {})[h.id] || []).join(", ") || "ушёл";

  function apply(state, h, eff, c) {
    const deck = state.run.decks[h.id], out = [], sp = c && BP.Meta.specOf(state, h.id, c.spec);
    const addCard = (id) => { deck.push({ uid: "d" + state.seq++, id, weapon: (state.config.heroes.find((x) => x.id === h.id).weapons || []).find((w) => state.config.weapons[w] && state.config.weapons[w].cards[id]) || null, ups: {} }); };
    if (eff.hp) { const before = h.hp; h.hp = Math.max(1, Math.min(h.maxHp, h.hp + eff.hp)); out.push(`${h.hp - before >= 0 ? "+" : ""}${h.hp - before} ХП`); }
    if (eff.heal) { if (!h.alive) { h.alive = true; h.hp = 0; } const before = h.hp; h.hp = Math.min(h.maxHp, h.hp + Math.ceil(h.maxHp * eff.heal)); out.push(`+${h.hp - before} ХП`); }
    if (eff.maxHp) { h.perm.maxHp += eff.maxHp; h.maxHp = Math.max(10, h.maxHp + eff.maxHp); h.hp = Math.max(1, Math.min(h.maxHp, h.hp + Math.max(0, eff.maxHp))); out.push(`${eff.maxHp > 0 ? "+" : ""}${eff.maxHp} макс. ХП`); }
    if (eff.str) { h.perm.dmg += eff.str; out.push(`Сила навсегда +${eff.str}`); }
    if (eff.tough) { h.perm.block += eff.tough; out.push(`Стойкость навсегда +${eff.tough}`); }
    if (eff.cardId) { BP.Meta.grant(state, h, { type: "card", card: eff.cardId }); out.push(`новая карта «${cardName(state, eff.cardId)}»`); }
    if (eff.up && sp) { sp.ups.up = (sp.ups.up || 0) + 1; out.push(`усилил «${c.name}»`); }
    if (eff.upRandom) {
      const cand = shuffle((h.runCards || []).filter((x) => BP.Meta.canForgeUp(state, h, x))).slice(0, eff.upRandom);
      cand.forEach((x) => { const s2 = BP.Meta.specOf(state, h.id, x.spec); if (s2) s2.ups.up = (s2.ups.up || 0) + 1; });
      if (cand.length) out.push(`усилил ${cand.map((x) => "«" + x.name + "»").join(", ")}`);
    }
    if (eff.remove && sp) { state.run.decks[h.id] = deck.filter((s) => s !== sp); out.push(`удалил «${c.name}»`); }
    if (eff.transform && sp) {
      state.run.decks[h.id] = deck.filter((s) => s !== sp);
      const nc = rollCard(state, h.id, eff.transform === true ? "uncommon" : eff.transform, [sp.id]);
      if (nc) { state.run.decks[h.id].push({ uid: "d" + state.seq++, id: nc, weapon: sp.weapon, ups: {} }); fixWeapon(state, h, state.run.decks[h.id][state.run.decks[h.id].length - 1]); }
      out.push(`«${c.name}» → «${nc ? cardName(state, nc) : "ничего"}»`);
    }
    if (eff.dupe && sp) { const cp = JSON.parse(JSON.stringify(sp)); cp.uid = "d" + state.seq++; state.run.decks[h.id].push(cp); out.push(`копия «${c.name}»`); }
    if (eff.curse) { addCard(eff.curse); out.push(`проклятие «${cardName(state, eff.curse)}» в колоду`); }
    return out.join(", ") || "ничего";
  }
  function fixWeapon(state, h, sp) {
    const hc = state.config.heroes.find((x) => x.id === h.id);
    sp.weapon = (hc.weapons || []).find((w) => state.config.weapons[w] && state.config.weapons[w].cards[sp.id]) || null;
  }

  // Бот: грубая ценность варианта ивента
  function botScore(state, h, o) {
    const e = o.eff || {}, low = h.hp < h.maxHp * 0.5, R = { common: 1, uncommon: 2, rare: 3 };
    let v = 0;
    if (e.card) v += R[e.card] || 1;
    if (e.up) v += 2; if (e.upRandom) v += e.upRandom; if (e.remove) v += 2.5; if (e.dupe) v += 1; if (e.transform) v += e.transform === "rare" ? 2.5 : 1.5;
    if (e.heal) v += e.heal * (low ? 10 : 3); if (e.maxHp) v += e.maxHp * 0.25; if (e.str) v += 3 * e.str; if (e.tough) v += 2.5 * e.tough;
    if (e.hp < 0) v += e.hp * (low ? 0.4 : 0.15); if (e.curse) v -= 2;
    return v;
  }

  const isDone = (state, h) => !!(state.node && state.node.done[h.id]);

  // ---------- Бот ----------
  function bot(state, act) {
    const node = state.node;
    if (BP.Shrines && BP.Shrines.isShrine(node)) return BP.Shrines.bot(state, act); // 08.12
    state.heroes.forEach((h) => {
      let guard = 0;
      while (!node.done[h.id] && guard++ < 6) {
        const offers = node.offers[h.id] || [], picks = node.picks[h.id] || [];
        let idx = -1;
        const free = offers.map((o, i) => i).filter((i) => !picks.includes(i) && !offers[i].off);
        if (node.kind === "camp") idx = h.hp < h.maxHp * 0.6 ? 0 : 1;
        else if (node.kind === "shop") { // 06.12: сначала сжечь базовую карту, потом карты — редкие, средние (среди равных — наугад)
          const R = { rare: 2, uncommon: 1 }, svc = (h.runCards || []).some((c) => (c.junk || (M(state).start[h.id] || {})[c.id] >= 2) && cardOk(state, h, c, "remove")) ? free.find((i) => offers[i].service) : undefined, cards = shuffle(free.filter((i) => !offers[i].service));
          cards.sort((a, b) => (R[offers[b].rarity] || 0) - (R[offers[a].rarity] || 0));
          idx = svc !== undefined ? svc : used(node, h.id) < maxPicks(state, node) && cards.length ? cards[0] : -1;
        } else { // ивент: оценка варианта (как средний игрок — иногда наугад)
          const ok = free.filter((i) => !(h.hp < h.maxHp * 0.45 && (offers[i].eff || {}).hp < 0));
          ok.sort((a, b) => botScore(state, h, offers[b]) - botScore(state, h, offers[a]));
          idx = !ok.length ? -1 : Math.random() < 0.25 ? rand(ok) : ok[0];
          if (idx >= 0 && botScore(state, h, offers[idx]) <= 0 && Math.random() < 0.7) idx = -1;
        }
        const o = offers[idx];
        let card;
        if (o && o.need) { const l = (h.runCards || []).filter((c) => cardOk(state, h, c, o.need)); const basic = l.filter((c) => c.junk || ((M(state).start[h.id] || {})[c.id] >= 2)); card = o.need === "remove" || o.need === "transform" ? (rand(basic) || (o.service ? null : l[0]) || {}).spec : (rand(l) || {}).spec; if (!card) idx = -1; }
        if (act(state, { a: "nodePick", hero: h.id, idx, card })) act(state, { a: "nodePick", hero: h.id, idx: -1 });
      }
    });
  }

  return { enter, pick, isDone, cardOk, maxPicks, bot, rollCard, applyEff: apply };
})();
