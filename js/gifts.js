// merge-7 (12.11): простой мердж. Отданная карта передаёт карте союзника:
//   — часть своего урона: tests.merge.donorDamage (0.5 = 50%) → card.bonus (атака → атака);
//     у карт защиты — часть блока → card.blockBonus (защита → защита, блок складывается);
//   — свой родной дар и все полученные. Дары без шкалы 1 → 3 → 5: сколько закинули, столько и работает
//     (2 Цепи = 2 прыжка, 2 Мощи = ×3, 2 Повтора = +2 удара, Рикошет 2 = 200%, Толчок 2 = 2 клетки).
//   Бонус урона живёт до конца боя (tests.merge.keepDamage: true) или сгорает после розыгрыша (false), дары — до конца боя.
// Мерджимые карты — с уроном или блоком (поддержка и card.noMerge — нет). Исключения (mergeBlock):
//   атака не идёт в защиту; толчок не идёт в карту с притяжением; массовка принимает мердж только при tests.merge.aoeReceive.
//   Бесполезные пары не запрещены: урон всё равно переходит.
// Свойства удара (Мощь, по открытым/закрытым, бронебой, сквозь блок) действуют и на доп. удары (Повтор, Рикошет, Цепь).
// Отданная карта уходит в сброс ЧИСТОЙ (или сгорает — tests.merge.lifetime "fused"; режимы — см. config.js). Дробное округляем вверх.
window.BP = window.BP || {};

BP.Gifts = (function () {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const up = (x) => Math.ceil(x - 1e-9);
  const isBlock = (e) => e.type === "block" || e.type === "blockSelf";

  const isOn = (state) => state.config.tests.merge.mode === "gift";
  const list = (card) => card.gifts || [];
  const count = (card, id) => list(card).filter((g) => g.id === id).length;
  const info = (state, id) => (state.config.gifts || {})[id] || null;
  // merge-7: сила дара = число даров (без шкалы 1 → 3 → 5)
  const esc = (n) => (n > 0 ? n : 0);
  const M = (state) => state.config.tests.merge;
  const powerMult = (n) => (n > 0 ? 1 + n : 1); // Мощь: ×2, ×3, ×4

  // Исходный вид карты (до даров)
  function baseOf(card) {
    return card.giftBase || { effects: card.effects || [], attack: card.attack, area: card.area };
  }
  const hasDmg = (card) => baseOf(card).effects.some((e) => e.type === "damage");

  // Родная фигура карты: шаги от клетки прицела (у одиночной атаки — только сама клетка цели)
  const nativeSteps = (card) => (card.area === "shape" && card.shapeSteps ? card.shapeSteps : [[]]);

  // Ключ клетки фигуры = геометрический сдвиг от клетки прицела (разные пути в одну клетку совпадают)
  function stepKey(path) {
    let x = 0, y = 0;
    (path || []).forEach((s) => { const a = ((30 + s * 60) * Math.PI) / 180; x += Math.cos(a); y += Math.sin(a); });
    return Math.round(x * 10) + ":" + Math.round(y * 10);
  }

  // Подходит ли дар карте (неподходящие дары при передаче просто не ложатся)
  function applicable(giftId, dst) {
    const b = baseOf(dst), has = (t) => b.effects.some((e) => e.type === t);
    const dmg = has("damage"), blk = b.effects.some(isBlock), single = dst.target === "enemy", cell = dst.target === "cell";
    switch (giftId) {
      case "power": case "repeat": case "execute": case "pierce": case "open": case "covered": return dmg;
      case "sharpen": return dmg && !!dst.weapon && !dst.alwaysCrit && !dst.weak; // крит по счётчику есть только у карт оружия
      case "blast": case "chain": return dmg && (single || cell);
      case "push": return single || cell;
      case "taunt": return single && !has("taunt") && !count(dst, "taunt");
      case "armor": case "cover": return dmg; // merge-7: у защиты блок складывается сам (blockBonus), дары брони не нужны
    }
    return false;
  }

  // Что отданная карта передаёт: родной дар (Взрыв — с фигурой карты) + все полученные
  function incoming(state, src) {
    if (!src.gift || !info(state, src.gift)) return []; // нет родного дара (слабые карты) — отдать нельзя
    const own = { id: src.gift, from: null };
    if (src.gift === "blast") {
      own.steps = clone(nativeSteps(src));
      if (src.area === "rays") { own.steps = [[]]; own.rays = clone(src.rays); } // динамическая массовка (js/mech.js)
      if (src.area === "level") { own.steps = [[]]; own.level = true; }
    }
    const out = [own].concat(list(src).map((g) => Object.assign({}, g, { perm: false })));
    // beta-meta: улучшение «Щедрая» — карта передаёт все свои дары дважды (сразу как два одинаковых дара)
    return src.generous ? out.concat(out.map((g) => Object.assign({}, g))) : out;
  }

  // Текущий урон карты за розыгрыш по одной цели: урон (с Мощью) × удары
  function currentDamage(card) {
    const d = (card.effects || []).find((e) => e.type === "damage");
    return d ? d.amount * (d.hits || 1) : 0;
  }

  const effOf = (card) => baseOf(card).effects;
  const blockOf = (card) => { const b = effOf(card).find(isBlock); return b ? b.amount : 0; };
  // Мерджимая карта: есть урон или блок (поддержку отдать и усилить нельзя). card.noMerge — немерджимая по конфигу
  function mergeable(card) {
    if (card && card.wr) return BP.Wide.mergeable(card); // wide-range: мердж-сложение (js/wide.js)
    if (!card || card.noMerge) return false;
    return effOf(card).some((e) => e.type === "damage" || isBlock(e));
  }
  const isAoe = (card) => baseOf(card).attack === "aoe";
  // Почему нельзя (null — можно)
  function mergeBlock(state, src, dst) {
    if (BP.Wide && BP.Wide.on(state)) return BP.Wide.mergeBlock(state, src, dst);
    if (!src || !dst || src.uid === dst.uid) return "та же карта";
    if (!mergeable(src)) return "эту карту нельзя отдать";
    if (!mergeable(dst)) return "в эту карту нельзя мерджить";
    const sAtk = hasDmg(src), dAtk = hasDmg(dst);
    if (sAtk && !dAtk) return "атаку нельзя мерджить в защиту";
    if (isAoe(dst) && !M(state).aoeReceive) return "массовка не принимает мердж";
    const inc = incoming(state, src);
    if (inc.some((g) => g.id === "push") && effOf(dst).some((e) => e.type === "pull")) return "толчок и притяжение не совмещаются";
    if (!sAtk && dAtk && !inc.some((g) => applicable(g.id, dst))) return "дар этой карты не подходит";
    return null;
  }
  const canMerge = (state, src, dst) => !mergeBlock(state, src, dst);

  function mergeInto(state, src, dst, giverId) {
    if (BP.Wide && BP.Wide.on(state)) return BP.Wide.mergeInto(state, src, dst, giverId);
    if (!canMerge(state, src, dst)) return false;
    if (!dst.giftBase) dst.giftBase = { effects: clone(dst.effects), attack: dst.attack, area: dst.area };
    const pct = M(state).donorDamage == null ? 0.5 : M(state).donorDamage;
    if (hasDmg(src) && hasDmg(dst)) dst.bonus = (dst.bonus || 0) + up(currentDamage(src) * pct);
    else if (!hasDmg(src) && !hasDmg(dst)) dst.blockBonus = (dst.blockBonus || 0) + up(currentBlock(src) * pct);
    const add = [];
    incoming(state, src).forEach((g) => {
      const gift = Object.assign({}, g, { from: g.from || giverId || null });
      if (applicable(g.id, { target: dst.target, giftBase: dst.giftBase, gifts: list(dst).concat(add), weapon: dst.weapon, alwaysCrit: dst.alwaysCrit, weak: dst.weak })) add.push(gift);
    });
    dst.gifts = list(dst).concat(add);
    rebuild(dst);
    dst.merged = (dst.merged || 0) + 1;
    dst.text = BP.Cards.text(dst);
    clean(src); // отданная карта уходит в сброс чистой (постоянные дары забега остаются)
    return true;
  }
  // 13.11: «Lifetime after merge» (tests.merge.lifetime): all | fused | turn. Старый флаг exhaust = fused
  const lifetime = (state) => M(state).lifetime || (M(state).exhaust ? "fused" : "all");
  // Чистая копия карты союзника до мерджа (для режима «на один ход»)
  function cleanCopy(card) {
    const c = clone(card); delete c.preMerge; clean(c); return c;
  }
  // Мердж «на один ход» истёк: вместо мерджнутой карты — исходная
  const expire = (card) => card.preMerge || card;
  const currentBlock = (card) => { const b = (card.effects || []).find(isBlock); return b ? b.amount : 0; };

  // merge-7: «урон от мерджа одноразовый» (tests.merge.keepDamage: false) — после розыгрыша прибавка сгорает, дары остаются
  function afterPlay(state, card) {
    if (M(state).keepDamage !== false || !card.giftBase || !(card.bonus || card.blockBonus)) return;
    delete card.bonus; delete card.blockBonus;
    rebuild(card);
    card.text = BP.Cards.text(card);
  }

  const DERIVED = ["zone", "zoneSteps", "zoneRays", "zoneLevel", "repeat", "execute", "chain", "pierce", "pushDist", "openBonus", "coveredBonus", "sharpen"];

  // Снять с карты все дары и прибавку. beta-meta: постоянные дары забега (card.permGifts) возвращаются на место
  function clean(card) {
    if (card.wBase) { BP.Wide.release0(card); return; }
    if (!card.giftBase) return;
    card.effects = clone(card.giftBase.effects); card.attack = card.giftBase.attack; card.area = card.giftBase.area;
    ["giftBase", "gifts", "bonus", "blockBonus", "merged"].concat(DERIVED).forEach((k) => delete card[k]);
    card.text = BP.Cards.text(card);
    if (card.permGifts && card.permGifts.length) addPerm(card, card.permGifts);
  }

  // ★ на карте — только дары от мерджа (постоянные дары забега не делают карту «мерджнутой» для эволюции)
  const mergedCount = (card) => list(card).filter((g) => !g.perm).length || 1;

  // beta-meta: постоянные дары карты на весь забег (награда «Дар»). Лежат в gifts с пометкой perm.
  function addPerm(card, ids) {
    card.permGifts = ids.slice();
    if (!card.giftBase) card.giftBase = { effects: clone(card.effects), attack: card.attack, area: card.area };
    card.gifts = ids.map((id) => ({ id, from: null, perm: true }));
    rebuild(card);
    card.text = BP.Cards.text(card);
  }

  // Копия карты без даров (для ботов: «что теряет отданная карта»)
  function stripped(card) {
    const c = clone(card);
    clean(c);
    return c;
  }

  // Пересобрать эффекты карты из исходника + всех даров
  function rebuild(card) {
    const b = card.giftBase, n = (id) => count(card, id);
    card.effects = clone(b.effects); card.attack = b.attack; card.area = b.area;
    DERIVED.forEach((k) => delete card[k]);
    const dmg = card.effects.find((e) => e.type === "damage"), blk = card.effects.find(isBlock);
    if (dmg && card.bonus) dmg.amount += card.bonus; // merge-7: часть урона отданных карт
    if (blk && card.blockBonus) blk.amount += card.blockBonus; // merge-7: часть блока отданных карт защиты
    if (dmg && n("power")) dmg.amount = up(dmg.amount * powerMult(n("power")));
    if (n("repeat")) card.repeat = esc(n("repeat")); // число доп. ударов по 100%
    if (n("execute")) card.execute = esc(n("execute")); // урон ×(1 + esc)
    if (n("open")) card.openBonus = esc(n("open")); // merge-6: +100/300/500% по открытым
    if (n("covered")) card.coveredBonus = esc(n("covered")); // merge-6: +100/300/500% по закрытым
    if (n("sharpen")) card.sharpen = n("sharpen"); // merge-6: сдвиг счётчика крита на 1/2/3
    if (n("chain")) card.chain = esc(n("chain")); // прыжков по 100%
    if (n("pierce")) card.pierce = n("pierce"); // Рикошет: число даров (сила — BP.Mech.rico)
    // Зона: фигуры даров складываются с родной; новые клетки всегда бьют 100%
    if (n("blast")) {
      card.zone = 1;
      const seen = new Set(nativeSteps(card).map(stepKey)), steps = [];
      list(card).filter((g) => g.id === "blast").forEach((g) => (g.steps || [[]]).forEach((p) => {
        const k = stepKey(p);
        if (!seen.has(k)) { seen.add(k); steps.push(p); }
      }));
      card.zoneSteps = steps;
      const rays = [];
      list(card).filter((g) => g.id === "blast").forEach((g) => (g.rays || []).forEach((d) => { if (!rays.includes(d)) rays.push(d); }));
      if (rays.length) card.zoneRays = rays;
      if (list(card).some((g) => g.id === "blast" && g.level)) card.zoneLevel = true;
    }
    // Толчок: свой + дары = N толчков → N клеток. У массовки — враг в клетке прицела, ДО удара.
    if (n("push")) {
      const total = esc((b.effects.some((e) => e.type === "push") ? 1 : 0) + n("push"));
      if (!card.effects.some((e) => e.type === "push")) card.effects.push({ type: "push" });
      if (total > 1) card.pushDist = total;
    }
    if (n("taunt") && !card.effects.some((e) => e.type === "taunt")) card.effects.push({ type: "taunt" });
    if (dmg) {
      const half = (k) => up(dmg.amount * esc(k));
      if (n("armor")) card.effects.push({ type: "blockSelf", amount: half(n("armor")) });
      // Прикрытие: каждому отдавшему — 100% урона за каждое его Прикрытие
      const by = {};
      list(card).filter((g) => g.id === "cover").forEach((g) => { by[g.from] = (by[g.from] || 0) + 1; });
      Object.keys(by).forEach((h) => card.effects.push({ type: "blockHero", hero: h === "null" ? null : h, amount: half(by[h]) }));
    }
  }

  // «Добивание»: ×(1 + esc(N)) = ×2, ×4, ×6 по врагу с ≤50% ХП (по ХП до удара). Только собственный урон карты.
  function executeMult(card, e) {
    return card.execute && e.hp * 2 <= e.maxHp ? 1 + card.execute : 1;
  }
  // merge-6: По открытым / По закрытым — множитель урона по этой цели (открытость — на момент расчёта, до толчков)
  function bonusMult(state, card, e) {
    if (!card.openBonus && !card.coveredBonus) return 1;
    const open = BP.Cards.isExposed(state, e);
    return 1 + (open ? card.openBonus || 0 : card.coveredBonus || 0);
  }

  // Доп. удары (без крита). areaHits — [{enemy, amount}] основные удары карты (до крита), amount — урон карты.
  //   Повтор — card.repeat доп. ударов по тем же целям, каждый 100% того, что получила цель;
  //   Рикошет — сосед каждой цели по направлению атаки, сила BP.Mech.rico;
  //   Цепь — card.chain прыжков от цели по соседям с наименьшим ХП, которых карта ещё не била, каждый 100%.
  function extraHits(state, hero, card, target, areaHits, amount, hits) {
    const r = state.config.rules;
    let src = "";
    // merge-7: свойства удара — и на доп. удары: по открытым/закрытым, бронебой, сквозь блок
    const push = (e, a) => {
      a = Math.ceil(a * bonusMult(state, card, e) * (card.mult || 1) - 1e-9);
      if (a > 0) hits.push({ enemy: e.uid, amount: a, nb: !!card.ignoreBlock, ab: !!card.armorBreak, crit: false, critReason: "", src, step: stepOf(card, src) });
    };
    const byUid = (uid) => state.enemies.find((e) => e.uid === uid);
    src = "repeat";
    if (card.repeat) for (let k = 0; k < card.repeat; k++) areaHits.forEach((h) => { const e = byUid(h.enemy); if (e) push(e, h.amount); });
    src = "pierce";
    const rico = BP.Mech.rico(card), dir = target && target.dir;
    if (rico && dir !== undefined && dir !== null) { // Рикошет: сосед каждой цели в выбранном направлении
      const done = new Set(areaHits.map((h) => h.enemy));
      areaHits.forEach((h) => {
        const e = byUid(h.enemy), n = e && BP.Hex.neighbor(e.col, e.row, dir, r.cols, r.rows);
        const nb = n && BP.Cards.enemyAt(state, n.col, n.row);
        const cm = card.wr && hits.some((x) => x.crit && x.enemy === h.enemy) ? (card.critMult || r.critMultiplier || 2) : 1; // 29.11: рикошет с критом
        if (nb && !done.has(nb.uid)) { done.add(nb.uid); push(nb, card.wr ? ((card.ricoDmg || amount) + (card.ricoBonus || 0)) * rico * cm : up(amount * rico)); }
      });
    }
    src = "chain";
    if (card.chain && card.wr) { // правки 29.11: Разряд прыгает по соседям, пока есть куда; каждый прыжок — половина урона по цели (с критом)
      const t = target || {}, first = card.target === "enemy" ? byUid(t.enemy) : t.cell ? BP.Cards.enemyAt(state, t.cell.col, t.cell.row) : null;
      const main = first ? hits.filter((h) => h.enemy === first.uid && h.src !== "chain").reduce((a, h) => a + h.amount, 0) : 0;
      const jump = Math.ceil(main * 0.5 - 1e-9) + (card.chainBonus || 0), crit = hits.some((h) => h.crit && first && h.enemy === first.uid);
      const hit = new Set(hits.map((h) => h.enemy));
      let cur = first;
      while (cur && jump > 0) {
        const next = BP.Hex.neighbors(cur.col, cur.row, r.cols, r.rows).map((nb) => BP.Cards.enemyAt(state, nb.col, nb.row))
          .filter((e) => e && e.alive && !hit.has(e.uid)).sort((a, b) => a.hp - b.hp)[0];
        if (!next) break;
        hit.add(next.uid);
        hits.push({ enemy: next.uid, amount: jump, nb: !!card.ignoreBlock, ab: !!card.armorBreak, crit, critReason: crit ? "оружие" : "", src, step: stepOf(card, src) });
        cur = next;
      }
    } else if (card.chain) {
      const hit = new Set(areaHits.map((h) => h.enemy));
      const t = target || {};
      let cur = card.target === "enemy" ? (byUid(t.enemy) || null) : t.cell || null;
      for (let k = card.chain; k >= 1 && cur; k--) {
        const next = BP.Hex.neighbors(cur.col, cur.row, r.cols, r.rows)
          .map((nb) => BP.Cards.enemyAt(state, nb.col, nb.row))
          .filter((e) => e && !hit.has(e.uid))
          .sort((a, b) => a.hp - b.hp)[0];
        if (!next) break;
        hit.add(next.uid);
        push(next, card.wr ? (card.chainDmg || amount) + (card.chainBonus || 0) : amount); // wide-range: свой урон прыжка
        cur = next;
      }
    }
  }
  // Порядок дара на карте: 1, 2, 3… по первому мерджу (повторный дар не сдвигает); 0 — сама карта
  function order(card) {
    const out = [];
    list(card).forEach((g) => { if (!out.includes(g.id)) out.push(g.id); });
    return out;
  }
  function stepOf(card, id) {
    const k = order(card).indexOf(id);
    return k < 0 ? 0 : k + 1;
  }

  const hasExtra = (card) => !!(card.repeat || card.chain || card.pierce || card.ricochet);

  // Плашки даров на карте: иконка + одно число (в порядке первого мерджа — в том же порядке идёт урон)
  function badges(state, card) {
    const out = [], dmg = (card.effects || []).find((e) => e.type === "damage");
    const pct = (x) => Math.round(x * 100) + "%";
    order(card).forEach((id) => { // в порядке первого мерджа
      const n = count(card, id);
      if (!n || !info(state, id)) return;
      const g = info(state, id);
      let v = "";
      switch (id) {
        case "power": v = "×" + powerMult(n); break;
        case "execute": v = "×" + (1 + esc(n)); break;
        case "open": case "covered": v = "+" + n * 100 + "%"; break;
        case "sharpen": v = "−" + n; break; // счётчик крита
        case "push": v = String(card.pushDist || 1); break;
        case "taunt": v = ""; break;
        case "armor": case "cover": v = dmg ? pct(esc(n)) : "×" + (1 + esc(n)); break;
        case "pierce": v = pct(BP.Mech.rico(card)); break;
        case "chain": v = "×" + esc(n); break; // прыжков
        case "repeat": v = "+" + esc(n); break; // доп. ударов
        default: v = "100%"; // Зона
      }
      out.push({ id, icon: g.icon || "★", color: g.color, value: v, name: g.name });
    });
    return out;
  }

  // Доп. текст карты (того, чего нет в effects)
  function textExtra(card) {
    if (card.wr) return BP.Wide.textExtra(card);
    const dmg = (card.effects || []).find((e) => e.type === "damage");
    const out = [];
    if (!dmg) return out;
    if (card.zone) out.push(`зона: добавленные клетки по ${up(dmg.amount * card.zone)}${card.zoneRays || card.zoneLevel ? " (линии до края поля)" : ""}`);
    const pl = (n, a, b, c) => (n === 1 ? a : n < 5 ? b : c);
    if (card.chain) out.push(`цепь: ${card.chain} ${pl(card.chain, "прыжок", "прыжка", "прыжков")} по ${dmg.amount}`);
    if (card.repeat) out.push(`повтор: ещё ${card.repeat === 1 ? "удар" : card.repeat + " " + pl(card.repeat, "", "удара", "ударов")} по 100%`);
    if (card.pierce) out.push(`рикошет: соседу цели по направлению атаки ${up(dmg.amount * BP.Mech.rico(card))}`);
    if (card.execute) out.push(`добивание: ×${1 + card.execute} по врагу с ≤50% ХП`);
    if (card.openBonus) out.push(`по открытым +${card.openBonus * 100}%`);
    if (card.coveredBonus) out.push(`по закрытым +${card.coveredBonus * 100}%`);
    if (card.sharpen) out.push(`заточка: крит ближе на ${card.sharpen}`);
    return out;
  }

  // Имена даров для карты: родной (что отдаст) и полученные
  function labels(state, card) {
    const own = card.gift && info(state, card.gift);
    return {
      own: own ? own.name : "",
      ownIcon: own ? own.icon || "" : "",
      ownText: own ? own.text : "",
      got: list(card).map((g) => (info(state, g.id) || { name: g.id }).name),
      bonus: 0,
    };
  }

  return { mergeable, mergeBlock, afterPlay, addPerm, bonusMult, esc, powerMult, isOn, canMerge, mergeInto, extraHits, hasExtra, executeMult, textExtra, labels, badges, applicable, currentDamage, stripped, stepKey, nativeSteps, rebuild, stepOf, incoming, clean, lifetime, cleanCopy, expire };
})();
