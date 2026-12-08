// Wide Range 2.0 (06.12): экраны узлов вне боя — костёр, магазин героя, ивент (логика — js/nodes.js).
// Колонка на каждого героя. Вариант с выбором карты: клик → под ним карты колоды с кнопкой «Выбрать».
window.BP = window.BP || {};

BP.UINodes = (function () {
  const esc = (s) => BP.UIGame.esc(s);
  const RAR = { common: "обычная", uncommon: "средняя", rare: "редкая" };
  const heroIdx = (s, id) => s.heroes.findIndex((h) => h.id === id);
  const portrait = (s, h) => `<div class="portrait sm hc${heroIdx(s, h.id)}">${BP.Icons.svg((s.config.heroes[heroIdx(s, h.id)] || {}).icon || "helm")}</div>`;
  const pname = (s, pid) => (s.players[pid] || {}).name || "?";

  function title(s) {
    const n = s.node || {};
    if (n.kind === "shop") return "🛒 Магазин";
    if (n.kind === "camp") return "🔥 Костёр";
    if (BP.Shrines && BP.Shrines.isShrine(n)) return BP.Shrines.title(s); // 08.12
    return "❓ " + ((s.config.meta.events[n.event] || {}).name || "Ивент");
  }

  function cardHtml(s, h, id) {
    const c = BP.Engine.makeCard(s, id, ((s.config.heroes.find((x) => x.id === h.id) || {}).weapons || []).find((w) => s.config.weapons[w] && s.config.weapons[w].cards[id]) || null);
    c.owner = h.id;
    return BP.UIDeck.miniCard({ c, n: 1 });
  }

  function column(s, me, ui, h) {
    const n = s.node, done = n.done[h.id], mine = h.owner === me, offers = n.offers[h.id] || [], picks = n.picks[h.id] || [];
    const deck = h.runCards || [];
    let body;
    if (done) body = `<div class="rdone">✔ ${esc(done)}</div>`;
    else if (!mine) body = `<div class="muted rwait">${esc(pname(s, h.owner))} выбирает…</div>`;
    else {
      const sel = ui.nodeSel && ui.nodeSel.hero === h.id ? ui.nodeSel.idx : null;
      // 06.12: выбор карты своей колоды для варианта с need (Усилить / Удалить / …), и в ивенте, и у услуги магазина
      const pickCards = () => {
        if (sel === null || !offers[sel] || !offers[sel].need) return "";
        const need = offers[sel].need, verb = { up: "Усилить", remove: "Удалить", dupe: "Копировать", transform: "Заменить", wipe: "Очистить" }[need] || "Выбрать";
        return `<div class="muted small">Выбери карту: ${verb.toLowerCase()}</div><div class="fcards">${deck.map((c) => BP.Nodes.cardOk(s, h, c, need)
          ? `<div class="fcard">${BP.UIDeck.miniCard({ c, n: 1 })}<div class="fbtns"><button class="small primary" data-act="node-card" data-hero="${h.id}" data-idx="${sel}" data-card="${c.spec}">${verb}</button></div></div>` : "").join("")}</div>
          <button class="small" data-act="node-cancel">Отмена</button>`;
      };
      const optHtml = (o, i) => {
        const extra = o.card && n.kind !== "shop" ? `<div class="ncard">${cardHtml(s, h, o.card)}</div>` : "";
        if (BP.Shrines && BP.Shrines.toggle(n)) { // 08.12: Храм — отметить «хочу» (повторный клик снимает)
          const on = picks.includes(i);
          return `<div class="nopt ${on ? "on" : ""}">${o.off ? `<button class="small" disabled>${esc(o.label)}</button>` : `<button class="small ${on ? "primary" : ""}" data-act="node-pick" data-hero="${h.id}" data-idx="${i}">${on ? "✔ " : "☐ "}${esc(o.label)}</button>`}<span class="muted small">${esc(o.text || "")}</span>${o.card ? `<div class="ncard">${cardHtml(s, h, o.card)}</div>` : ""}</div>`;
        }
        const btn = picks.includes(i) ? `<button class="small" disabled>✔ ${esc(o.label)}</button>`
          : o.off ? `<button class="small" disabled title="${esc(o.off)}">${esc(o.label)}</button>` : `<button class="small ${o.need ? "" : "primary"}" data-act="node-pick" data-hero="${h.id}" data-idx="${i}" ${o.need ? 'data-need="1"' : ""}>${esc(o.label)}</button>`;
        return `<div class="nopt ${sel === i ? "on" : ""}">${btn}<span class="muted small">${esc(o.text || "")}${o.off ? " · " + esc(o.off) : ""}</span>${extra}</div>`;
      };
      if (n.kind === "shop") {
        const max = BP.Nodes.maxPicks(s, n), got = picks.filter((i) => !(offers[i] || {}).service).length;
        const svc = offers.map((o, i) => (o.service ? optHtml(o, i) : "")).join("");
        body = `<div class="muted small">Бесплатно: возьми до ${max} карт (взято ${got}/${max})</div><div class="fcards">${offers.map((o, i) => o.service ? "" : `<div class="fcard ${picks.includes(i) ? "picked" : ""}">
          <div class="muted small">${RAR[o.rarity] || ""}</div>${cardHtml(s, h, o.card)}<div class="fbtns">${picks.includes(i) ? "✔ взята" : got >= max ? "" : `<button class="small primary" data-act="node-pick" data-hero="${h.id}" data-idx="${i}">Взять</button>`}</div></div>`).join("")}</div>
          ${svc ? `<div class="nopts">${svc}</div>${pickCards()}` : ""}
          <button data-act="node-pick" data-hero="${h.id}" data-idx="-1">${picks.length ? "Готово" : "Ничего не брать"}</button>`;
      } else {
        body = `<div class="nopts">${offers.map(optHtml).join("")}</div>${pickCards()}`;
        if (BP.Shrines && BP.Shrines.toggle(n)) body += `<button data-act="node-pick" data-hero="${h.id}" data-idx="-1">Готово</button>`;
        else if (BP.Shrines && BP.Shrines.isShrine(n) && n.stage7 && (n.stage7[h.id] === "blood" || n.stage7[h.id] === "wipe")) body += `<button data-act="node-pick" data-hero="${h.id}" data-idx="-1">Отказаться</button>`;
      }
    }
    return `<div class="rcol lane${heroIdx(s, h.id)}"><div class="rcol-head">${portrait(s, h)}<b>${esc(h.name)}</b><span class="muted small">❤ ${h.hp}/${h.maxHp} · 🂠 ${deck.length}</span></div>${body}</div>`;
  }

  function render(s, me, ui, readyBar, party) {
    const n = s.node, ev = n.kind === "event" ? s.config.meta.events[n.event] : null;
    const intro = n.kind === "shop" ? "Магазин героя: у каждого свои карты его класса. Пока бесплатно." + ((s.config.meta.shop || {}).remove ? " Можно и сжечь одну карту колоды." : "")
      : n.kind === "camp" ? `Каждый герой выбирает: отдохнуть (+${Math.round((s.config.meta.campHeal || 0.3) * 100)}% макс. ХП) или усилить одну карту.`
      : BP.Shrines && BP.Shrines.isShrine(n) ? esc(BP.Shrines.intro(s)) : esc(ev ? ev.text : "");
    return `<div class="mscreen"><div class="mstatus">${intro}</div><div class="rcols">${s.heroes.map((h) => column(s, me, ui, h)).join("")}</div>${readyBar(s, me)}${party(s, me)}</div>`;
  }

  return { render, title };
})();
