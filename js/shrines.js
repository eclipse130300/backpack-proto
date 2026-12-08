// Wide Range 2.0, 08.12: Храм и часовни — узлы карты (state.node.kind "temple" | "chapel"), экран — js/ui-nodes.js.
//  Храм (meta.temple): три дара — вечное благословение, редкая карта, редкое улучшение. Стадия want: каждый отмечает, что хочет
//    (хоть всё), «Готово». Потом жребий: каждый дар — случайному из желающих, сначала тем, кому ещё ничего не досталось.
//    Благословение — выбор из blessChoice. Соло: один игрок отмечает за всех героев.
//  Часовня (meta.chapels): стадия vote — каждый герой голосует за героя (ничья — жребий). Выбранный получает дебафф часовни
//    и вечное благословение на выбор (из 2). Кровь: герой сам выбирает, сколько ХП отдать (tiers), — больше ХП, шире выбор.
//    Забвение: выбери карту — с неё снимаются все эффекты мерджа (ups.wipe → Meta.apply).
//  Благословения — h.perm.bless (их эффекты — js/wide7.js).
window.BP = window.BP || {};

BP.Shrines = (function () {
  const M = (state) => state.config.meta;
  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const heroOf = (state, id) => state.heroes.find((h) => h.id === id);
  const log = (state, who, t) => BP.Engine.log(state, who, t);
  const isShrine = (node) => !!node && (node.kind === "temple" || node.kind === "chapel");

  // ---------- благословения ----------
  function blessRoll(state, h, n) {
    const B = M(state).blessings || {}, own = (h.perm && h.perm.bless) || [], deck = state.run.decks[h.id] || [], cards = state.config.cards;
    const hasEff = (t) => deck.some((sp) => (cards[sp.id].effects || []).some((e) => e.type === t));
    const ok = (id) => !own.includes(id) && (id !== "trapper" || hasEff("trap")) && (id !== "bone" || deck.some((sp) => /bone/i.test(sp.id)));
    return shuffle(Object.keys(B).filter(ok)).slice(0, n);
  }
  const blessOpts = (state, ids) => ids.map((id) => { const b = M(state).blessings[id]; return { label: `${b.icon} ${b.name}`, text: b.text, bless: id }; });
  function grantBless(state, h, id) {
    h.perm.bless = (h.perm.bless || []).concat(id);
    return `вечное благословение «${M(state).blessings[id].name}»`;
  }
  // Дальше герою нужно выбрать благословение из n (n = 1 — сразу)
  function toBless(state, node, h, n, pre) {
    const ids = blessRoll(state, h, n);
    if (!ids.length) { node.done[h.id] = (pre ? pre + ", " : "") + "благословений не осталось"; return; }
    if (ids.length === 1) { node.done[h.id] = (pre ? pre + ", " : "") + grantBless(state, h, ids[0]); return; }
    node.offers[h.id] = blessOpts(state, ids); node.picks[h.id] = []; node.stage7[h.id] = "bless"; node.pre[h.id] = pre || "";
    delete node.done[h.id];
  }

  // ---------- вход ----------
  function enter(state, node) {
    node.stage7 = {}; node.pre = {};
    if (node.kind === "temple") {
      node.stage = "want"; node.wants = {};
      state.heroes.forEach((h) => {
        const card = BP.Nodes.rollCard(state, h.id, "rare");
        const up = BP.Meta.upOffer(state, h.id, "rare", new Set());
        const upSpec = up && up.spec && (h.runCards || []).find((c) => c.spec === up.spec);
        node.offers[h.id] = [
          { label: "✨ Вечное благословение", text: `выбор из ${M(state).temple.blessChoice || 2}`, key: "bless" },
          card ? { label: "🃏 Редкая карта", text: (state.config.cards[card] || {}).name, card, key: "card", rarity: "rare" } : { label: "🃏 Редкая карта", text: "нет подходящих карт", key: "card", off: "нет карт" },
          up ? { label: "⬆ " + BP.Meta.offerTitle(state, up).replace(/^\S+\s/, ""), text: BP.Meta.offerText(state, up) + (upSpec ? ` → «${upSpec.name}»` : ""), up, key: "up" } : { label: "⬆ Редкое улучшение", text: "Усилить 2 случайные карты", key: "up", eff: { upRandom: 2 } }
        ];
        node.picks[h.id] = [];
      });
      log(state, "Пати", "Храм");
      return;
    }
    const all = Object.keys(M(state).chapels || {}), seen = state.run.seenChapels || (state.run.seenChapels = []);
    let ids = all.filter((id) => !seen.includes(id)); if (!ids.length) ids = all;
    node.chapel = rand(ids); seen.push(node.chapel);
    node.stage = "vote"; node.votes = {};
    state.heroes.forEach((h) => { node.offers[h.id] = state.heroes.map((x) => ({ label: `Выбрать: ${x.name}`, text: `❤ ${x.hp}/${x.maxHp}`, vote: x.id })); node.picks[h.id] = []; });
    log(state, "Пати", `${M(state).chapels[node.chapel].name}`);
  }

  // ---------- выбор ----------
  function pick(state, h, idx, cardUid) {
    const node = state.node;
    if (node.done[h.id]) return "Уже сделано";
    const offers = node.offers[h.id] || [], o = offers[idx];
    if (node.stage7[h.id] === "bless") {
      if (!o || !o.bless) return "Выберите благословение";
      node.done[h.id] = (node.pre[h.id] ? node.pre[h.id] + ", " : "") + grantBless(state, h, o.bless);
      delete node.stage7[h.id];
      log(state, h.name, node.done[h.id]);
      return null;
    }
    if (node.kind === "temple" && node.stage === "want") {
      const w = node.wants[h.id] || (node.wants[h.id] = []);
      if (idx === -1) { node.done[h.id] = w.length ? `хочет: ${w.map((k) => offers.find((x) => x.key === k).label).join(", ")}` : "ничего не хочет"; if (allDone(state, node)) resolveTemple(state, node); return null; }
      if (!o) return "Нет такого варианта";
      if (o.off) return "Недоступно: " + o.off;
      const i = w.indexOf(o.key);
      if (i >= 0) w.splice(i, 1); else w.push(o.key);
      node.picks[h.id] = offers.map((x, j) => (w.includes(x.key) ? j : -1)).filter((j) => j >= 0);
      return null;
    }
    if (node.kind === "chapel" && node.stage === "vote") {
      if (!o || !o.vote) return "Выберите героя";
      node.votes[h.id] = o.vote; node.picks[h.id] = [idx];
      node.done[h.id] = `голос: ${heroOf(state, o.vote).name}`;
      if (allDone(state, node)) resolveChapel(state, node);
      return null;
    }
    if (node.kind === "chapel" && node.stage7[h.id] === "blood") {
      if (idx === -1) { node.done[h.id] = "отказался от крови"; delete node.stage7[h.id]; return null; }
      if (!o || o.off) return o && o.off ? "Недоступно: " + o.off : "Нет такого варианта";
      h.hp = Math.max(1, h.hp - o.hp);
      log(state, h.name, `Часовня крови: −${o.hp} ХП`);
      delete node.stage7[h.id];
      toBless(state, node, h, o.choice, `−${o.hp} ХП`);
      return null;
    }
    if (node.kind === "chapel" && node.stage7[h.id] === "wipe") {
      if (idx === -1) { node.done[h.id] = "отказался"; delete node.stage7[h.id]; return null; }
      const c = (h.runCards || []).find((x) => x.spec === cardUid), sp = c && BP.Meta.specOf(state, h.id, c.spec);
      if (!sp) return "Выберите карту";
      sp.ups.wipe = 1;
      delete node.stage7[h.id];
      BP.Meta.refreshView(state);
      toBless(state, node, h, 2, `с «${c.name}» сняты эффекты мерджа`);
      return null;
    }
    return "Нечего выбирать";
  }
  const allDone = (state, node) => state.heroes.every((h) => node.done[h.id]);

  function resolveTemple(state, node) {
    node.stage = "done";
    const got = {}, texts = {};
    shuffle(["bless", "card", "up"]).forEach((k) => {
      const want = state.heroes.filter((h) => (node.wants[h.id] || []).includes(k));
      if (!want.length) return;
      const fresh = want.filter((h) => !got[h.id]);
      const h = rand(fresh.length ? fresh : want);
      got[h.id] = (got[h.id] || []).concat(k);
      const o = node.offers[h.id].find((x) => x.key === k);
      let t = "";
      if (k === "card") t = BP.Meta.grant(state, h, { type: "card", card: o.card });
      if (k === "up") t = o.up ? BP.Meta.grant(state, h, o.up) : BP.Nodes.applyEff(state, h, o.eff || {});
      if (k === "bless") t = "BLESS";
      texts[h.id] = (texts[h.id] || []).concat(t);
      log(state, h.name, `Храм: ${k === "bless" ? "вечное благословение (на выбор)" : t}${want.length > 1 ? " — по жребию" : ""}`);
    });
    BP.Meta.refreshView(state);
    state.heroes.forEach((h) => {
      const tx = (texts[h.id] || []).filter((t) => t !== "BLESS").join(", ");
      node.done[h.id] = tx || "ничего не досталось";
      if ((texts[h.id] || []).includes("BLESS")) toBless(state, node, h, M(state).temple.blessChoice || 2, tx);
    });
  }

  function resolveChapel(state, node) {
    node.stage = "done";
    const n = {}; Object.values(node.votes).forEach((id) => (n[id] = (n[id] || 0) + 1));
    const top = Math.max(...Object.values(n)), tied = Object.keys(n).filter((id) => n[id] === top);
    const h = heroOf(state, rand(tied)), ch = M(state).chapels[node.chapel];
    node.chosen = h.id;
    log(state, "Пати", `${ch.name}: выбран ${h.name}${tied.length > 1 ? " (ничья — жребий)" : ""}`);
    state.heroes.forEach((x) => { if (x !== h) node.done[x.id] = `выбран ${h.name}`; });
    const run = state.run, f = run.fights || 0;
    h.perm.ban = h.perm.ban || {};
    if (node.chapel === "bones") { for (let i = 0; i < (ch.n || 2); i++) BP.Nodes.applyEff(state, h, { curse: ch.curse || "junk_bone" }); toBless(state, node, h, 2, `${ch.n || 2} «Кость» в колоду`); }
    else if (node.chapel === "lightning") { h.perm.ban.merge = f + (ch.fights || 3); toBless(state, node, h, 2, `${ch.fights || 3} боя без мерджа`); }
    else if (node.chapel === "defile") { h.perm.ban.str = f + (ch.fights || 3); toBless(state, node, h, 2, `${ch.fights || 3} боя без Силы`); }
    else if (node.chapel === "blood") {
      node.offers[h.id] = (ch.tiers || []).map((t) => ({ label: `🩸 −${t.hp} ХП`, text: t.choice > 1 ? `благословение: выбор из ${t.choice}` : "случайное благословение", hp: t.hp, choice: t.choice, off: h.hp <= t.hp ? `нужно больше ${t.hp} ХП` : undefined }));
      node.picks[h.id] = []; node.stage7[h.id] = "blood"; delete node.done[h.id];
    } else if (node.chapel === "oblivion") {
      node.offers[h.id] = [{ label: "🌫 Выбрать карту", text: "с неё навсегда снимутся все эффекты мерджа", need: "wipe" }];
      node.picks[h.id] = []; node.stage7[h.id] = "wipe"; delete node.done[h.id];
    }
    BP.Meta.refreshView(state);
  }

  // ---------- бот ----------
  function bot(state, act) {
    const node = state.node;
    let guard = 0;
    while (state.node === node && guard++ < 20) {
      const h = state.heroes.find((x) => !node.done[x.id]);
      if (!h) return;
      const offers = node.offers[h.id] || [], st = node.stage7[h.id];
      if (st === "bless") act(state, { a: "nodePick", hero: h.id, idx: 0 });
      else if (st === "blood") { const ok = offers.map((o, i) => (o.off ? -1 : i)).filter((i) => i >= 0 && h.hp - offers[i].hp > h.maxHp * 0.45); act(state, { a: "nodePick", hero: h.id, idx: ok.length ? ok[ok.length - 1] : -1 }); }
      else if (st === "wipe") { const c = (h.runCards || []).find((x) => (x.mfx || []).some((f) => f.neg)) || (h.runCards || []).find((x) => (x.mfx || []).length) || (h.runCards || [])[0]; act(state, { a: "nodePick", hero: h.id, idx: 0, card: c && c.spec }); }
      else if (node.kind === "temple") { offers.forEach((o, i) => { if (!o.off && Math.random() < 0.5) act(state, { a: "nodePick", hero: h.id, idx: i }); }); act(state, { a: "nodePick", hero: h.id, idx: -1 }); }
      else if (node.kind === "chapel") { const ch = node.chapel === "blood" ? state.heroes.slice().sort((a, b) => b.hp - a.hp)[0] : rand(state.heroes); act(state, { a: "nodePick", hero: h.id, idx: offers.findIndex((o) => o.vote === ch.id) }); }
      if (!node.done[h.id] && guard > 15) node.done[h.id] = "—";
    }
  }

  // ---------- тексты экрана ----------
  function title(state) {
    const n = state.node;
    if (n.kind === "temple") return "⛪ " + (M(state).temple.name || "Храм");
    const ch = M(state).chapels[n.chapel] || {};
    return `${ch.icon || "⛩"} ${ch.name || "Часовня"}`;
  }
  function intro(state) {
    const n = state.node;
    if (n.kind === "temple") return n.stage === "want" ? M(state).temple.text : "Жребий брошен. Победитель благословения выбирает его.";
    const ch = M(state).chapels[n.chapel] || {};
    if (n.stage === "vote") return `Пати выбирает героя (ничья — жребий). Он получит вечное благословение на выбор, но и дебафф: ${ch.debuff}.`;
    return `${ch.name}: ${heroOf(state, n.chosen).name} — ${ch.debuff}.`;
  }
  const toggle = (node) => node.kind === "temple" && node.stage === "want";

  return { isShrine, enter, pick, bot, title, intro, toggle, blessRoll, grantBless };
})();
