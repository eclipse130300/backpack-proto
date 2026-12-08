// Карты: текст, проверка цели, расчёт урона (с превью), применение эффектов, мердж.
window.BP = window.BP || {};

BP.Cards = (function () {
  const TARGET_LABEL = { enemy: "враг", cell: "клетка", self: "себя", hero: "себя или союзника", ally: "союзник", none: "" };
  const ATTACK_LABEL = { melee: "Мили", ranged: "Дальний", aoe: "Массовая" };
  const AREA_LABEL = { adjacent: "по клетке и всем соседям", row: "по всему ряду", all: "по всем врагам", withCover: "по цели и тому, кто её прикрывает", line: "насквозь (цель и враг за ней; у края поля — рикошет в соседнюю колонку)" };
  // card.shapeName кладёт engine.makeCard из config.shapes
  function areaLabel(card) {
    if (card.area === "shape") return card.shapeName ? "по фигуре: " + card.shapeName : "";
    if (card.area === "rays" || card.area === "level") return BP.Mech.dynLabel(card); // динамические массовки (js/mech.js)
    return AREA_LABEL[card.area] || "";
  }

  // Человекочитаемый текст карты из её эффектов — чтобы правки конфига сразу меняли описание.
  function text(card) {
    const parts = [];
    (card.effects || []).forEach((e) => {
      switch (e.type) {
        case "damage": {
          parts.push(`${e.amount}${card.extraDmg ? ` + 💜${card.extraDmg}` : ""} урона${e.hits > 1 ? ` ×${e.hits}` : ""}${areaLabel(card) ? " " + areaLabel(card) : ""}`); // полишинг 06.12: «3 + 💜2 урона»
          break;
        }
        case "block": parts.push(`${e.amount} блока${card.target === "hero" || card.target === "ally" ? " цели" : ""}`); break;
        case "blockSelf": parts.push(`себе ${e.amount} блока`); break;
        case "blockHero": parts.push(`отдавшему дар ${e.amount} блока`); break;
        case "pull": parts.push("притянуть врага из заднего ряда вперёд (впереди кто-то есть — меняются местами)"); break;
        case "blockPartyPct": parts.push(`всем героям блок ${Math.round(e.pct * 100)}% урона`); break;
        case "push": if (e.far) { parts.push("толкнуть назад до столкновения"); break; } parts.push(`${card.target === "cell" ? "сначала толкнуть врага в клетке прицела" : "толкнуть"}${card.pushDist > 1 ? ` на ${card.pushDist} клетки` : ""} (выбор стороны)`); break;
        case "sparks": parts.push(`${e.count} выстрела по ${e.amount}: каждый с шансом ${Math.round((e.stray || 0) * 100)}% уходит в случайного соседа цели`); break;
        case "stun": parts.push(card.target === "cell" ? "оглушить всех задетых" : "оглушить (пропустит действие)"); break;
        case "buffDamage": parts.push(`до конца боя каждая карта цели +${e.amount} урона (складывается)`); break;
        case "buffBlock": parts.push(`до конца боя каждая карта блока цели +${e.amount} блока (складывается)`); break;
        case "miss": parts.push("следующая атака врага по цели промахнётся"); break;
        case "pick": parts.push(`выбрать 1 из ${e.count || 3} случайных карт колод всех героев — она уйдёт владельцу в руку`); break;
        case "tutor": parts.push(`выбрать 1 из ${e.count || 3} случайных карт колоды и сброса героя-цели — она уйдёт ему в руку`); break;
        case "taunt": parts.push("враг атакует тебя"); break;
        case "cleanse": parts.push("снять проклятия"); break;
        case "draw": parts.push(`взять ${e.amount} карт`); break;
        case "energy": parts.push(card.target === "ally" ? `союзнику +${e.amount} энергии` : card.target === "hero" ? `себе или союзнику +${e.amount} энергии` : `+${e.amount} энергии`); break;
        case "sharedPool": parts.push("общий пул энергии пати до конца хода"); break;
        case "blockParty": parts.push(`всем героям ${e.amount} блока`); break;
        case "damageAllEnemies": parts.push(`всем врагам ${e.amount} урона`); break;
        default: { const w = BP.Wide && BP.Wide.effText(card, e); if (w) parts.push(w); } // wide-range: новые эффекты (js/wide.js)
      }
    });
    if (card.alt) { const v = BP.Mech.altView(card); parts.push("или на фишку героя: " + text(v).toLowerCase()); }
    if (card.ricochet && !card.pierce && !card.wr) parts.push("рикошет: сосед цели по выбранному направлению получает 100%");
    if (card.armorBreak) parts.push("по броне ×2");
    if (card.skillTough) parts.push(`+${card.skillTough} Стойкости на бой за каждый скилл пати в этот ход`); // 05.12: Сноровка
    if (BP.Wide6) parts.push(...BP.Wide6.text(card)); // 06.12 (вечер): хлеб с условием, дешевле за убийства
    if (card.holdDmg) parts.push(`+${card.holdDmg} урона за ожидание в руке`); // 05.12: Терпение
    if (card.fullMult) parts.push(`по врагу с полным ХП ×${card.fullMult}`); // 04.12: Подпитка
    if (card.alwaysCrit) parts.push(card.wr ? "эта атака критует" : "всегда крит");
    if (BP.Evolve) parts.push(...BP.Evolve.textExtra(card)); // эволюции и Рывок (js/evolve.js)
    if (BP.Gifts) parts.push(...BP.Gifts.textExtra(card)); // взрыв / цепь / повтор / пробой от даров (js/gifts.js)
    let t = parts.join(", ");
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (card.note) t += (t ? ". " : "") + card.note;
    return t;
  }

  function tags(card) {
    const out = [];
    if (card.attack) out.push(ATTACK_LABEL[card.attack]);
    if (card.target && TARGET_LABEL[card.target] && card.target !== "enemy" && card.target !== "cell") out.push("→ " + TARGET_LABEL[card.target]);
    if (card.weapon) out.push(card.weaponName);
    if (card.merged) out.push(`усилена ×${card.merged}`);
    return out;
  }

  const has = (card, type) => (card.effects || []).some((e) => e.type === type);

  // ---------- Цели ----------
  function enemyAt(state, col, row) {
    return state.enemies.find((e) => e.alive && e.col === col && e.row === row) || null;
  }

  // РЕШЕНО: мили бьют только открытых. Враг закрыт, если прямо перед ним (в той же колонке) стоит другой враг.
  function isExposed(state, e) {
    return !BP.Hex.frontCells(e.col, e.row).some((c) => !!enemyAt(state, c.col, c.row));
  }

  // Можно ли сыграть карту с этой целью. target: {enemy, cell:{col,row}, hero, dir}
  function checkTarget(state, hero, card, target) {
    const t = target || {};
    if (card.unplayable) return "Эту карту нельзя сыграть"; // правки 26.11: мусор от врагов
    if (hero && BP.Foes && BP.Foes.has(hero, "entangle") && (card.effects || []).some((e) => e.type === "damage")) return "Герой опутан: атаки в этот ход нельзя";
    if (card.alt && t.hero && !t.enemy) return checkTarget(state, hero, BP.Mech.altView(card), t); // merge-6: второй режим карты (Искра → блок)
    switch (card.target) {
      case "none": case "self": return null;
      case "hero": case "ally": {
        const h = state.heroes.find((x) => x.id === t.hero);
        if (!h || !h.alive) return "Нужна цель-герой";
        if (card.target === "ally" && h.id === hero.id) return "Только на союзника";
        return null;
      }
      case "enemy": {
        const e = state.enemies.find((x) => x.uid === t.enemy && x.alive);
        if (!e) return "Нужна цель-враг";
        if (card.attack === "melee" && !card.ignoreCover && !isExposed(state, e)) return "Мили бьёт только открытых врагов: этого прикрывают спереди";
        // 29.11 (2): «По закрытым» (лучник) — только прикрытого спереди врага или врага, который один в своей колонке
        if (card.coveredOnly && isExposed(state, e) && state.enemies.some((x) => x.alive && x !== e && x.col === e.col)) return "Бьёт только закрытых врагов (или одного в колонке)";
        if (BP.Mech.needsDir(state, card, t)) return "NEED_DIR"; // толчок и рикошет — одно направление атаки
        return null;
      }
      case "cell": {
        const r = state.config.rules;
        if (!t.cell || t.cell.col < 0 || t.cell.col >= r.cols || t.cell.row < 0 || t.cell.row >= r.rows) return "Нужна клетка поля";
        // дар «Толчок» в массовку: враг в клетке прицела толкается — нужно направление
        if (BP.Mech.needsDir(state, card, t)) return "NEED_DIR";
        return null;
      }
    }
    return "Неизвестный тип цели";
  }

  function primaryCell(state, card, target) {
    if (card.target === "enemy") {
      const e = state.enemies.find((x) => x.uid === target.enemy);
      return e ? { col: e.col, row: e.row } : null;
    }
    if (card.target === "cell") return target.cell;
    return null;
  }

  // Все клетки, которые задевает карта: родная зона + клетки Взрыва (дар массовки, js/gifts.js). target.rot — поворот (ПКМ).
  function areaCells(state, hero, card, target) {
    return nativeCells(state, hero, card, target).concat(zoneCells(state, hero, card, target));
  }

  // Клетки, добавленные Взрывом (бьют card.zone от урона карты); без клеток родной зоны
  function zoneCells(state, hero, card, target) {
    const dyn = !!((card.zoneRays && card.zoneRays.length) || card.zoneLevel);
    if ((!card.zoneSteps || !card.zoneSteps.length) && !dyn) return [];
    const c = primaryCell(state, card, target || {});
    if (!c) return [];
    const r = state.config.rules, own = nativeCells(state, hero, card, target);
    const cells = BP.Hex.shapeCells(c.col, c.row, card.zoneSteps || [], card.fixed ? 0 : (target && target.rot) || 0, r.cols, r.rows)
      .concat(BP.Mech.zoneDynCells(state, card, c)); // Зона от динамических массовок (js/mech.js)
    const out = [];
    cells.forEach((z) => { if (!own.some((o) => o.col === z.col && o.row === z.row) && !out.some((o) => o.col === z.col && o.row === z.row)) out.push(z); });
    return out;
  }

  // Родная зона карты (без даров)
  function nativeCells(state, hero, card, target) {
    const c = primaryCell(state, card, target || {});
    if (!c) return [];
    const r = state.config.rules;
    let cells = [c];
    const dyn = BP.Mech.dynCells(state, card, c); // rays / level — до края поля
    if (dyn) return dyn;
    if (card.area === "shape") {
      const sh = (state.config.shapes || {})[card.shape];
      cells = BP.Hex.shapeCells(c.col, c.row, sh ? sh.steps : [[]], card.fixed ? 0 : (target && target.rot) || 0, r.cols, r.rows);
    }
    if (card.area === "adjacent") cells = cells.concat(BP.Hex.neighbors(c.col, c.row, r.cols, r.rows));
    if (card.area === "row") { cells = []; for (let i = 0; i < r.cols; i++) cells.push({ col: i, row: c.row }); }
    if (card.area === "all") { cells = []; for (let i = 0; i < r.cols; i++) for (let j = 0; j < r.rows; j++) cells.push({ col: i, row: j }); }
    if (card.area === "withCover") cells = cells.concat(BP.Hex.frontCells(c.col, c.row)); // Прорыв: цель и тот, кто её прикрывает
    if (card.area === "line") cells = cells.concat(lineCells(state, hero, c));
    return cells;
  }

  // Клетки зоны за краем поля — только для подсказки (хексы с красным ✕), никого не бьют
  const ALL_DIRS = [[0], [1], [2], [3], [4], [5]];
  function areaOffCells(state, card, target) {
    const c = primaryCell(state, card, target || {});
    if (!c) return [];
    const r = state.config.rules;
    const rot = card.fixed ? 0 : (target && target.rot) || 0;
    let steps = [];
    if (card.area === "shape") { const sh = (state.config.shapes || {})[card.shape]; steps = sh ? sh.steps : [[]]; }
    if (card.area === "adjacent") steps = ALL_DIRS;
    steps = steps.concat(card.zoneSteps || []);
    return steps.length ? BP.Hex.shapeCellsOff(c.col, c.row, steps, rot, r.cols, r.rows) : [];
  }

  // «Насквозь»: клетка за целью по линии от героя. Если за целью край поля — рикошет в тот же ряд соседней колонки:
  // герой справа от цели — влево, слева — вправо, ровно напротив — в обе стороны.
  function lineCells(state, hero, c) {
    const r = state.config.rules;
    const from = BP.Hex.heroPos(state.heroes.indexOf(hero), r.cols);
    const dir = BP.Hex.dirFromPoint(from, c.col, c.row);
    const n = BP.Hex.neighbor(c.col, c.row, dir, r.cols, r.rows);
    if (n) return [n];
    const dx = BP.Hex.center(c.col, c.row).x - from.x;
    const sides = Math.abs(dx) < 0.1 ? [-1, 1] : dx < 0 ? [-1] : [1];
    return sides.map((s) => ({ col: c.col + s, row: c.row })).filter((x) => x.col >= 0 && x.col < r.cols);
  }

  // Враги в зоне с долей урона: родная зона — 1, клетки Взрыва — card.zone
  function areaTargets(state, hero, card, target) {
    const out = [], seen = new Set();
    const add = (cells, f) => cells.forEach((cc) => { const e = enemyAt(state, cc.col, cc.row); if (e && !seen.has(e.uid)) { seen.add(e.uid); out.push({ e, f }); } });
    add(nativeCells(state, hero, card, target), 1);
    add(zoneCells(state, hero, card, target), card.zone || 0);
    return out;
  }

  // Все враги, которых задевает карта (по зоне)
  function areaEnemies(state, hero, card, target) {
    const out = [];
    areaCells(state, hero, card, target).forEach((cc) => { const e = enemyAt(state, cc.col, cc.row); if (e && !out.includes(e)) out.push(e); });
    return out;
  }

  // Улучшения-синергии (правки 29.11): урон атаки растёт от того, что пати сделала в этот ход
  function synergy(state, card, target) {
    const ts = state.turnStats || {};
    state._synT = target || null; // 08.12: цель — для «врагов рядом с целью» и «Пронзающего» (js/wide7.js)
    try { return (BP.Wide7 ? BP.Wide7.bonus(state, card) : 0) + (card.perMerge || 0) * (ts.mergesTotal || 0) + (card.perSkill || 0) * (ts.skills || 0) + (card.perDraw || 0) * (ts.extraDraw || 0) + (BP.Wide5 ? BP.Wide5.bonus(state, card) : 0) + (BP.Wide6 ? BP.Wide6.bonus(state, card) : 0); } finally { delete state._synT; } // 06.12 (вечер): хлеб с условием // 05.12: Терпение, Мастер стрел
  }

  function weakness(hero) {
    return (hero.debuffs || []).reduce((s, d) => s + (d.type === "weak" ? d.amount : 0), 0);
  }

  // Расчёт ударов. Не меняет состояние, кроме счётчика крита, если commit = true.
  function computeHits(state, hero, card, target, commit) {
    const dmgEff = (card.effects || []).find((e) => e.type === "damage");
    if (!dmgEff) return [];
    const rules = state.config.rules;
    const targets = areaTargets(state, hero, card, target);
    // + Сила (js/mech.js). wide-range: Сила ×strMult (Тяжёлый удар), урон = броня героя (Удар щитом), массовки + Сила стихий
    const per = card.perHand ? hero.hand.filter((c) => c.uid !== card.uid).length : 1; // Разряд колчана: × карт в руке
    const base = Math.max(0, dmgEff.amount * per + (card.perBone ? (hero.bones || 0) * card.perBone : 0) + (card.dmgFromBlock ? hero.block || 0 : 0) - weakness(hero) + (hero.dmgBuff || 0) * (card.strMult || 1) + (card.attack === "aoe" ? hero.aoeBonus || 0 : 0) + (hero.arcane || 0) + synergy(state, card, target)); // 29.11 (2): Чародейство — благословение мага (все его атаки); Сплочённость / Сноровка / Натиск
    const areaHits = targets.map((t) => ({ enemy: t.e.uid, amount: Math.ceil(base * t.f - 1e-9) })); // до крита — для Повтора
    const crit = card.weapon && !card.weak ? hero.crit[card.weapon] : null; // слабые удары не двигают крит и не критуют (18.10)
    const every = crit ? Math.max(1, crit.every - (card.sharpPerm || 0)) : 0; // beta-meta: «Острота» — крит этой картой на N ударов раньше
    let counter = crit ? Math.min(every - 1, crit.count + (card.sharpen || 0)) : 0; // merge-6: Заточка сдвигает счётчик (крит не дальше следующего удара)
    const insp = (state.inspire || 0) * 0.5; // beta-meta: «Воодушевление» — +50% следующей атаке пати (складывается)
    const hits = [];
    for (let i = 0; i < (dmgEff.hits || 1); i++) {
      let weaponCrit = false;
      if (card.alwaysCrit || (i === 0 && hero.critReady)) weaponCrit = true; // всегда крит / wide-range: «Крит готов» — первый удар
      else if (crit) { counter++; if (counter >= every) { weaponCrit = true; counter = 0; } }
      targets.forEach(({ e }, k) => {
        // card-mechanics-1: условного крита по оглушённому/толкнутому нет; столкнувшиеся враги получают +50% (складывается с критом)
        // wide-range: Уязвимость стаками (e.vuln — число), Метка +50%, крит ×critMult у карты
        const vs = e.vuln === true ? 1 : e.vuln || 0, cond = !!(rules.collisionBonus && vs);
        const mk = e.mark && i === 0 ? rules.markBonus || 0.5 : 0;
        const mult = 1 + (weaponCrit ? (card.critMult || rules.critMultiplier) - 1 : 0) + (cond ? rules.collisionBonus * vs : 0) + mk + insp;
        const exec = (BP.Gifts ? BP.Gifts.executeMult(card, e) * BP.Gifts.bonusMult(state, card, e) : 1) * (BP.Wide4 ? BP.Wide4.hitMult(card, e) : 1); // дары «Добивание», «По открытым/закрытым»
        const zone = targets[k].f !== 1; // клетка Взрыва
        let amount = areaHits[k].amount * mult * exec * (card.mult || 1); // mult — эволюции (Палач, Цепной крюк)
        if (card.finisher) amount = e.hp * 2 <= e.maxHp ? Math.max(amount, e.hp + e.block) : amount * 2; // Смертельный выстрел
        amount = Math.ceil(amount - 1e-9);
        hits.push({ enemy: e.uid, amount, nb: !!card.ignoreBlock, ab: !!card.armorBreak, crit: weaponCrit, critReason: weaponCrit ? "оружие" : cond ? "столкновение" : "",
          src: zone ? "blast" : "card", step: zone && BP.Gifts ? BP.Gifts.stepOf(card, "blast") : 0 });
      });
    }
    // правки 29.11: Чистый урон — отдельный удар к каждому удару по каждой цели: мимо блока и брони, без крита и множителей
    if (card.extraDmg > 0) hits.slice().forEach((h) => { if (h.src === "card") hits.push({ enemy: h.enemy, amount: card.extraDmg, nb: true, ab: false, crit: false, critReason: "", src: "pure", step: 0, pure: true }); });
    if (BP.Gifts && BP.Gifts.hasExtra(card)) BP.Gifts.extraHits(state, hero, card, target, areaHits, base, hits);
    // Показ по порядку (только для глаз, 19.10): сначала сама карта, потом дары в порядке первого мерджа (hit.step)
    hits.forEach((h, i) => { h.i = i; });
    hits.sort((a, b) => (a.step || 0) - (b.step || 0) || a.i - b.i);
    hits.forEach((h) => { delete h.i; });
    if (commit && crit) crit.count = Math.min(counter, crit.every - 1);
    if (commit && hero.critReady && hits.length) hero.critReady = false; // wide-range: «Крит готов» потрачен
    return hits;
  }

  // Сколько ударов этим оружием до крита (1 = следующий удар критует) и критует ли эта карта
  function critInfo(hero, card) {
    const dmg = (card.effects || []).find((e) => e.type === "damage");
    const c = card.weapon && !card.weak && hero.crit ? hero.crit[card.weapon] : null;
    if (dmg && (card.alwaysCrit || hero.critReady)) return { left: 1, every: 1, willCrit: true, always: !!card.alwaysCrit };
    if (!dmg || !c) return null;
    const every = Math.max(1, c.every - (card.sharpPerm || 0)); // beta-meta: «Острота»
    const left = Math.max(1, every - c.count - (card.sharpen || 0)); // merge-6: Заточка
    return { left, every, willCrit: left <= (dmg.hits || 1) };
  }

  const rotatable = (card) => card.area === "shape" && !card.fixed; // merge-7: tests.vectorAoe — фигура поворачивается за курсором

  // Превью для UI: суммарный урон по каждому врагу
  function preview(state, hero, card, target) {
    if (checkTarget(state, hero, card, target) && checkTarget(state, hero, card, target) !== "NEED_DIR") return null;
    const sum = {};
    computeHits(state, hero, card, target, false).forEach((h) => {
      sum[h.enemy] = sum[h.enemy] || { amount: 0, crit: false };
      sum[h.enemy].amount += h.amount;
      sum[h.enemy].crit = sum[h.enemy].crit || h.crit;
    });
    return sum;
  }

  // ---------- Мердж ----------
  // merge-7: один режим мерджа — js/gifts.js (часть урона + дары). Эволюция (js/evolve.js) — вместо обычного мерджа
  function canMerge(state, src, dst) {
    if (BP.Evolve && BP.Evolve.can(state, src, dst)) return true;
    return BP.Gifts.canMerge(state, src, dst);
  }

  function mergeInto(state, src, dst, giverId) {
    if (BP.Evolve && BP.Evolve.can(state, src, dst)) return BP.Evolve.apply(state, src, dst, giverId);
    return BP.Gifts.mergeInto(state, src, dst, giverId);
  }

  // Стоимость мерджа этой карты сейчас = её стоимость (tests.merge.payCost)
  // dst — карта, в которую мерджим (правки 29.11 (2): в массовку с плашкой aoe_tax — на 1⚡ дороже)
  function mergeCost(state, hero, card, dst) {
    const m = state.config.tests.merge;
    if (!m.payCost) return 0;
    const ts = state.turnStats || { merges: {}, mergesTotal: 0 };
    const tax = (dst ? (dst.mfx || []).reduce((s, f) => s + ((f.do || {}).aoeTax || 0), 0) : 0) + (BP.Wide4 ? BP.Wide4.mergeTax(card, dst) : 0); // 04.12: «Мердж стоит на 1⚡ дороже»
    // beta-meta: «Лёгкая передача» (карта) и «На всю пати» (первый мердж хода) — бесплатно (налог массовки остаётся)
    if (card.freeMerge || (state.run && state.run.relics.partymerge && !ts.mergesTotal)) return tax;
    return card.cost + tax + (m.simple ? m.tax || 0 : 0); // Wide Range 2.0: налог простого мерджа
  }

  // Тип карты для цвета картинки: melee | ranged | aoe | block | coop | special | filler
  function kind(card) {
    const t = (card.effects || []).map((e) => e.type);
    if (t.includes("sharedPool") || card.questCard || /^q_/.test(card.id || "")) return "special";
    if (card.weak || card.adaptive) return "filler";
    if (card.target === "hero" || card.target === "ally" || t.includes("taunt") || t.includes("cleanse") || t.includes("pick") || t.includes("tutor")) return "coop";
    if (card.attack === "aoe") return "aoe";
    if (card.attack) return card.attack;
    if (t.includes("block") || t.includes("blockSelf")) return "block";
    return "coop";
  }

  return { mergeCost, kind, text, tags, has, checkTarget, areaCells, nativeCells, zoneCells, areaOffCells, areaEnemies, areaTargets, computeHits, preview, synergy, mergeInto, canMerge, enemyAt, weakness, isExposed, critInfo, rotatable, areaLabel };
})();
