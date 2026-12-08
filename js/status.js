// Статусы героев и врагов в одном месте (wide-range, правки 25.11): значок, название и что делает — как в Slay the Spire.
// Используется фишками героев и клетками врагов (js/ui-game.js): каждый статус — отдельный значок, наведи — подсказка.
// Каждый элемент: { icon, name, text, bad } — bad: true для дебаффов (красная рамка).
window.BP = window.BP || {};

BP.Status = (function () {
  // Благословения (правки 29.11): перманентные бонусы забега — награды элиток герою (h.perm) и всей пати (state.run.relics).
  //   Как тринкеты: золотые значки на фишке героя, наведи — что дают.
  function blessings(state, h) {
    const out = [], U = (state.config.meta || {}).upgrades || {}, pm = h.perm || {};
    const add = (icon, name, text) => out.push({ icon, name, text, bless: true });
    if (pm.dmg) add("💪", `Благословение: Сила +${pm.dmg}`, `Навсегда: каждая атака героя наносит на ${pm.dmg} урона больше (с начала каждого боя).`);
    if (pm.block) add("🛡", `Благословение: Стойкость +${pm.block}`, `Навсегда: каждая карта защиты героя даёт на ${pm.block} брони больше.`);
    if (pm.maxHp > 0) add("❤", `Благословение: ХП +${pm.maxHp}`, `Навсегда: +${pm.maxHp} к макс. ХП героя.`);
    // правки 29.11 (2): стартовое благословение героя (heroes.*.arcane — Чародейство мага)
    const ar = BP.Wide ? BP.Wide.arcaneOf(state, h) : 0;
    if (ar) add("✨", "Благословение: Чародейство", `С начала забега: каждая атака героя делает его следующие атаки в этот ход сильнее на ${ar}. Сгорает в конце хода.`);
    if (pm.startBlock) add("⛨", `Благословение: Закалка +${pm.startBlock}`, `Навсегда: +${pm.startBlock} брони в начале каждого боя.`);
    if (BP.Wide7) BP.Wide7.blessList(state, h).forEach((b) => add(b.icon, b.name, b.text)); // 08.12: вечные благословения из Храма и часовен
    Object.keys((state.run && state.run.relics) || {}).forEach((id) => { const u = U[id]; if (u) add(u.icon, `Благословение пати: ${u.name}`, `Всей пати навсегда: ${u.text}.`); });
    return out;
  }

  // правки 30.11: у каждого статуса героя срок — dur: "run" (благословение, над фишкой), "fight" (на бой) или "turn" (на ход / до следующего удара).
  //   Фишка героя (ui-game) рисует благословения строкой НАД героем, ниже — сначала статусы на бой, потом на ход (пунктирная рамка).
  function hero(state, h) {
    const out = blessings(state, h).map((x) => Object.assign(x, { dur: "run" }));
    const TURN = /^(Выведен$|Чародейство|Приказ|Крит готов|Завеса|Прицел)/;
    const add = (icon, name, text, bad) => out.push({ icon, name, text, bad: !!bad, dur: TURN.test(name) ? "turn" : "fight" });
    if (h.out) add("⛓", "Выведен", "Выведен из игры на этот ход: не берёт карт и не ходит.", true);
    if (h.disableNext) add("⛓", "Выведен в след. ход", "В следующий ход герой не берёт карт и не ходит.", true);
    (h.debuffs || []).forEach((d) => {
      const D = BP.Foes.DEBUFF[d.type];
      if (!D || d.turns <= 0) return;
      const left = Math.max(1, d.turns - (state.phase === "enemies" ? 1 : 0)); // хода героя, включая текущий
      add(D.icon, `${D.name}${d.amount ? " " + d.amount : ""}`, `${D.text(d)} Осталось ходов: ${left}.${d.from ? ` Наложил: ${d.from}.` : ""}`, true);
    });
    if (h.dmgBuff && h.strTurn && h.strTurn === h.dmgBuff) { add("💪", `Сила +${h.dmgBuff}`, `Каждая карта героя наносит на ${h.dmgBuff} урона больше — только в этот ход.`); out[out.length - 1].dur = "turn"; }
    else if (h.dmgBuff) add("💪", `Сила ${h.dmgBuff > 0 ? "+" : ""}${h.dmgBuff}`, `Каждая карта героя наносит на ${Math.abs(h.dmgBuff)} урона ${h.dmgBuff > 0 ? "больше" : "меньше"}.${h.strTurn ? ` Из них ${h.strTurn} — только на этот ход.` : ""}`, h.dmgBuff < 0);
    if (h.blockBuff) add("🛡️", `Стойкость +${h.blockBuff}`, `Каждая карта защиты героя даёт на ${h.blockBuff} блока больше.${h.toughTurn ? ` Из них ${h.toughTurn} — только на этот ход.` : ""}`);
    if (h.miss) add("🌫", `Завеса${h.miss > 1 ? " " + h.miss : ""}`, `Следующ${h.miss > 1 ? "ие " + h.miss + " удара" : "ий удар"} врага по герою промахнётся.`);
    if (h.arcane) add("✨", `Чародейство +${h.arcane}`, `Следующая атака героя в этот ход бьёт на ${h.arcane} сильнее. Сгорает в конце хода.`);
    if (h.freeNext) add("⚡", "Приказ", "Следующая карта героя в этот ход — за 0⚡ (сыграть или отдать мерджем).");
    if (h.critReady) add("💥", "Крит готов", "Следующий удар героя — крит.");
    if (h.barrier) add("🔰", `Барьер ${h.barrier}`, `Блокирует ${h.barrier === 1 ? "1 удар" : h.barrier + " удара"} любого врага целиком.`);
    if (h.thorns) add("🌵", `Шипы ${h.thorns}`, `Враг, ударивший героя, получает ${h.thorns} урона.`);
    if (h.keepBlock) add("🧱", "Несокрушимость", "Блок героя не сгорает в конце хода.");
    if (h.mergeStr) add("🤝", `Ярость товарищей ${h.mergeStr}`, `Каждый мердж в карту героя даёт +${h.mergeStr} Силы на бой.`);
    if (h.aoeBonus) add("🔥", `Стихии +${h.aoeBonus}`, `Все массовки героя наносят на ${h.aoeBonus} урона больше.`);
    if (BP.Wide3) BP.Wide3.heroStatus(state, h, add);
    if (BP.Wide7) BP.Wide7.heroStatus(state, h, add); // 08.12: запреты часовен
    if (BP.Wide5) BP.Wide5.heroStatus(state, h, add); // 05.12 // 04.12: Кровь (тест)
    if (h.quiver) add("🏹", `Колчан +${h.quiver}`, `В конце хода каждая удержанная карта в руке — +${h.quiver} Силы на бой.`);
    return out;
  }

  function enemy(state, e) {
    const out = [], add = (icon, name, text, bad) => out.push({ icon, name, text, bad: !!bad });
    const vs = e.vuln === true ? 1 : e.vuln || 0;
    // 28.11: рост урона врагов с ходами (rules.enemyRamp) работает, но статусом не показывается — видно по намерениям
    if (e.str) add("💪", `Сила ${e.str > 0 ? "+" : ""}${e.str}`, `Каждый удар врага ${e.str > 0 ? "сильнее" : "слабее"} на ${Math.abs(e.str)} до конца боя.`, e.str > 0);
    if (e.stunned) add("💫", "Оглушён", "Пропустит своё действие.");
    if (vs) add("💥", `Уязвимость +${vs * 50}%`, `Получает на ${vs * 50}% больше урона до конца хода.`);
    if (e.mark) add("🎯", "Метка", "Следующий удар по нему +50%.");
    if (e.missAll) add("🌫", "Ослеплён", "В этот ход промахивается всеми ударами.");
    if (e.weakNext) add("🥀", "Слабость", "Его следующий удар вдвое слабее.");
    if (e.deathMark) add("☠", "Метка смерти", "Умрёт в этот ход — герой получит Кости.");
    if (BP.Wide3) BP.Wide3.statuses(state, e, add); // правки 29.11: счётчики Крови и Костей
    if (BP.Minions) BP.Minions.statuses(state, e, add); // Wide Range 2.0: Вожак, Миньон, Ярость
    if (BP.Foes2) BP.Foes2.statuses(state, e, add); // правки 26.11: пассивки (Сон, Ритуал, Панцирь, Шипы, Деление, Споры, Злость)
    const tr = BP.Wide2 && BP.Wide2.trapAt(state, e.col, e.row);
    if (tr) add(BP.Wide2.TRAP[tr.kind].icon, BP.Wide2.TRAP[tr.kind].name, "Ловушка лучника на этой клетке.");
    if (!BP.Cards.isExposed(state, e)) add("⛨", "Прикрыт", "Его прикрывают спереди: мили-герои его не достанут.");
    return out;
  }

  // Значки статусов. who: "hero" | "enemy", id — uid врага или id героя (для подсказки)
  // only — показать только статусы с этими сроками (индексы для подсказки остаются по полному списку)
  function chips(list, who, id, only) {
    const esc = BP.UIGame.esc;
    return list.map((x, i) => (only && !only.includes(x.dur || "fight") ? "" : `<span class="st-chip ${x.bad ? "bad" : ""} ${x.bless ? "bless" : ""} ${x.dur === "turn" ? "turn" : ""}" data-tip="status" data-who="${who}" data-sid="${esc(id)}" data-idx="${i}">${x.icon}${shortName(x) ? `<b>${esc(shortName(x))}</b>` : ""}</span>`)).join("");
  }
  // На значке — число статуса (Сила +2 → «+2»), без числа — ничего (только иконка)
  function shortName(x) { const m = x.name.match(/[+−-]?\d+%?(\/\d+)?/); return m ? m[0] : ""; }

  function tip(state, el) {
    const h = el.dataset.who === "hero" && state.heroes.find((x) => x.id === el.dataset.sid);
    const e = el.dataset.who !== "hero" && state.enemies.find((x) => x.uid === el.dataset.sid);
    const list = h ? hero(state, h) : e ? enemy(state, e) : [];
    const x = list[Number(el.dataset.idx)];
    return x ? `<div class="tip-title">${x.icon} ${BP.UIGame.esc(x.name)}</div><div>${BP.UIGame.esc(x.text)}</div>` : null;
  }

  return { hero, enemy, chips, tip, blessings };
})();
