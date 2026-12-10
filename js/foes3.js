// Ветка hard-enemies (10.12): жёсткие враги — мешают игроку механиками, а не Силой и замахами.
// Подключается ПОСЛЕ всех модулей (оборачивает Foes2, Wide, Wide2, Deck). Числа — в config.enemies.
// Новые дебаффы героя (action debuff, status):
//   taxed  — Гнёт: все карты героя стоят на amount⚡ дороже (на turns его ходов)
// Новые действия врага:
//   hex {n, targets} — Порча: в следующий ход вместо руки герой берёт n карт «Порча» (1⚡, исчезают). Сыграл все —
//                      берёт обычную руку. Не сыграл — рука потеряна. Союзники выручают энергией и защитой.
// Новые пассивки (passive):
//   skillTax N — Кара: герой, сыгравший НЕ атаку, теряет N ХП (мимо брони)
//   mergeTax N — Разрыв уз: каждый мердж — отдавший карту теряет N ХП (мимо брони)
//   choke N    — Удушье: пока враг жив, все герои берут на N карт меньше в начале хода
window.BP = window.BP || {};

BP.Foes3 = (function () {
  const E = () => BP.Engine;
  const alive = (s) => (s.enemies || []).filter((e) => e.alive);
  const sumPass = (s, k) => alive(s).reduce((a, e) => a + ((e.pass && e.pass[k]) || 0), 0);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  BP.Foes.DEBUFF.taxed = { icon: "⛓", name: "Гнёт", text: (d) => `Все карты героя стоят на ${d.amount || 1}⚡ дороже.` };

  // Потеря ХП мимо брони
  function pierce(state, h, n) {
    if (!h.alive || n <= 0) return;
    const b = h.block, sb = h.startBlock; h.block = 0; h.startBlock = 0;
    E().hurtHero(state, h, n);
    if (h.alive) { h.block = b; h.startBlock = sb; }
  }

  // ---------- пассивки: масштаб как у шипов ----------
  const F2 = BP.Foes2;
  const init0 = F2.init;
  F2.init = function (state, e, ed) {
    init0(state, e, ed);
    const p = ed.passive; if (!p) return;
    const dk = (state.enc && state.enc.dmgMult) || 1;
    ["skillTax", "mergeTax"].forEach((k) => { if (p[k]) e.pass[k] = Math.max(1, Math.round(p[k] * dk)); });
  };

  const played0 = F2.onCardPlayed;
  F2.onCardPlayed = function (state, hero, card) {
    played0(state, hero, card);
    if (card.junk || (card.effects || []).some((x) => x.type === "damage")) return;
    alive(state).forEach((e) => {
      const n = e.pass && e.pass.skillTax;
      if (n && hero.alive) { pierce(state, hero, n); E().log(state, e.name, `Кара: ${hero.name} −${n} ХП за «${card.name}»`); }
    });
  };

  const st0 = F2.statuses;
  F2.statuses = function (state, e, add) {
    st0(state, e, add);
    const p = e.pass || {};
    if (p.skillTax) add("⚖", `Кара ${p.skillTax}`, `Герой, сыгравший НЕ атаку (защиту, скилл, силу), теряет ${p.skillTax} ХП мимо брони.`, true);
    if (p.mergeTax) add("🩸", `Разрыв уз ${p.mergeTax}`, `Каждый мердж: герой, отдавший карту, теряет ${p.mergeTax} ХП мимо брони.`, true);
    if (p.choke) add("🫁", `Удушье ${p.choke}`, `Пока он жив, все герои берут в начале хода на ${p.choke} карт меньше.`, true);
  };

  // ---------- мердж: Разрыв уз ----------
  const am0 = BP.Wide.afterMerge;
  BP.Wide.afterMerge = function (state, hero, card, ally, allyCard) {
    const r = am0.apply(this, arguments);
    const n = sumPass(state, "mergeTax");
    if (n && hero.alive) { pierce(state, hero, n); E().log(state, hero.name, `Разрыв уз: −${n} ХП за мердж`); }
    return r;
  };

  // ---------- Гнёт: карты дороже ----------
  const taxOf = (state, h) => { const d = (h && h.debuffs || []).find((x) => x.type === "taxed" && x.turns > 0); return d ? d.amount || 1 : 0; };
  function tax(state, c) {
    if (!c || c.junk || c.unplayable || c.taxed) return;
    const h = state.heroes.find((x) => x.id === c.owner), t = taxOf(state, h);
    if (!t) return;
    c.cost += t; c.tmpDown = (c.tmpDown || 0) - t; c.taxed = true;
  }
  const cd0 = BP.Wide2.costDown;
  BP.Wide2.costDown = function (state, c) { cd0(state, c); tax(state, c); };
  const pte0 = BP.Wide2.partyTurnEnd;
  BP.Wide2.partyTurnEnd = function (state) {
    pte0(state);
    state.heroes.forEach((h) => [h.hand, h.draw, h.discard, h.exhausted || []].forEach((p) => p.forEach((c) => delete c.taxed)));
  };

  // ---------- добор: Порча и Удушье ----------
  const draw0 = BP.Deck.draw;
  BP.Deck.draw = function (state, hero, n) {
    if (state.startDraw && hero.hexN > 0) {
      const k = hero.hexN; hero.hexN = 0; hero.hexHeld = k;
      for (let i = 0; i < k; i++) hero.hand.push(Object.assign(E().makeCard(state, "junk_hex"), { owner: hero.id }));
      E().log(state, hero.name, `Порча: вместо руки ${k} × «Порча» — сыграй все, чтобы взять руку`);
      return;
    }
    if (state.startDraw) { const c = sumPass(state, "choke"); if (c) n = Math.max(1, n - c); }
    return draw0(state, hero, n);
  };

  const ae0 = BP.Wide.applyEffect;
  BP.Wide.applyEffect = function (state, h, card, ef) {
    if (ef.type !== "hexClear") return ae0.apply(this, arguments);
    h.hexHeld = Math.max(0, (h.hexHeld || 1) - 1);
    if (h.hexHeld > 0) return `Порча: осталось ${h.hexHeld}`;
    draw0(state, h, state.config.rules.drawPerTurn);
    return `Порча снята — ${h.name} берёт руку`;
  };
  const et0 = BP.Wide.effText;
  BP.Wide.effText = function (card, e) { return e.type === "hexClear" ? "сыграй все «Порчи» — возьмёшь обычную руку" : et0(card, e); };

  // ---------- действие hex ----------
  const nt0 = F2.needsTargets;
  F2.needsTargets = (a) => a.type === "hex" || nt0(a);
  const act0 = F2.act;
  F2.act = function (state, e, it, heroes, log, fx) {
    if (it.type !== "hex") return act0(state, e, it, heroes, log, fx);
    heroes.forEach((h) => { h.hexN = Math.max(h.hexN || 0, it.n || 2); fx(state, { k: "hero", hero: h.id, amount: 0, blocked: 0, status: "🕸 Порча" }); });
    log(state, e.name, `Порча: ${heroes.map((h) => h.name).join(", ")}`, { detail: `В следующий ход вместо руки ${it.n || 2} × «Порча» (1⚡). Сыграл все — берёшь руку.` });
    return true;
  };
  const names = (s, it) => (it.targets || []).map((id) => (s.heroes.find((h) => h.id === id) || {}).name || "?").join(", ");
  const b0 = F2.badge;
  F2.badge = (s, e, it) => it.type === "hex" ? `<div class="intent curse">🕸 Порча → ${esc(names(s, it))}</div>` : b0(s, e, it);
  const l0 = F2.long;
  F2.long = (s, e, it) => it.type === "hex" ? `Порча на <b>${esc(names(s, it))}</b>: в следующий ход вместо руки ${it.n || 2} карт «Порча» (каждая 1⚡). Сыграл все — берёшь обычную руку. Помогите ему энергией.` : l0(s, e, it);
  const s0 = F2.short;
  F2.short = (a) => a.type === "hex" ? `🕸 Порча ×${a.n || 2} вместо руки` : s0(a);

  return { pierce, taxOf };
})();
