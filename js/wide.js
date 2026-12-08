// wide-range (24.11, РЕШЕНО 21.11): мердж = сложение + эффекты мерджа + статусы героев и врагов.
// Включается tests.merge.mode = "sum". Подробно — config.js (tests.merge, mergeFx, описание полей карт).
//  Мердж: свою карту (донор) кладёшь на карту в руке союзника (хозяин). Хозяин сохраняет цель, тип и фигуру.
//    Урон донора прибавляется к урону хозяина (к каждому удару; у массовок и мультиударов — ровно flat за донора).
//    Остальные базовые эффекты донора и его ключевые слова (Exhaust, Удержание) переходят хозяину. Позиционка (толчки) — нет.
//    Атака в защиту: хозяин становится атакой с целью донора, его броня идёт своему герою.
//    Доноров: правки 26.11 — несколько (tests.merge.multiDonor, dst.donors[]), иначе один.
//    Правки 29.11: по умолчанию один донор (card.avgMerge): в массовку и мультиудар удар = среднее (хозяин + донор) / 2, вверх
//    (но не меньше удара хозяина). Улучшение «Безлимитный мердж» (card.multiMerge) снимает предел доноров у карты.
//  Эффекты мерджа (card.mfx — список описаний из config.mergeFx): both (обычные) — срабатывают и когда карту отдают, и когда
//    в неё вмерджили; редкие in (🟩) — только у хозяина, out (🟥) — только у донора.
//    РЕШЕНО 26.11: эффект работает на владельца карты с плашкой — бонус к карте идёт в смердженную карту,
//    бонус герою (энергия, добор, Сила…) — владельцу карты с плашкой (отдал свою карту с «+1 энергии» — энергия тебе).
//    flat (массовки, мультиудары) — мердж в эту карту прибавляет ровно N урона за каждого донора.
//    Эффекты «на карту» лежат в dst.wMods и учитываются в rebuild; «сразу» (добор, Сила…) — dst.wPending, их выполняет
//    engine.mergeCard через fire() (в расчётах ботов на копиях ничего не происходит).
//  После розыгрыша хозяин очищается (release), донор уже в сбросе владельца (или пропадает — tests.merge.unplayed "lose").
//  Статусы героя: dmgBuff (Сила на бой + на ход, strTurn), blockBuff (Стойкость, toughTurn), critReady, barrier, thorns,
//    keepBlock, mergeStr, aoeBonus, exhausted[] (ушедшие до конца боя карты). Угасание убрано 29.11.
//  Статусы врага: vuln (стаки Уязвимости), mark (Метка), weakNext (Слабость), missAll (промахивается в этот ход).
window.BP = window.BP || {};

BP.Wide = (function () {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const on = (state) => !!(state && state.config.tests.merge && state.config.tests.merge.mode === "sum");
  const isBlk = (e) => e.type === "block" || e.type === "blockSelf";
  const dmgOf = (card) => (card.effects || []).find((e) => e.type === "damage");
  const POSITIONAL = ["push", "pull", "pushOut"];
  const SNAP = ["effects", "target", "attack", "area", "shape", "fixedShape", "fixed", "shapeSteps", "shapeName", "rays",
    "chain", "chainDmg", "ricochet", "ricoDmg", "cost", "retain", "ex", "alwaysCrit", "strMult", "dmgFromBlock", "critMult", "extraDmg", "blood", "bone"];

  // ---------- карты ----------
  // Описания эффектов мерджа по id (из конфига). fromRewards — на карту ставятся только ограничения (fixed)
  function resolveFx(state, ids, onlyFixed) {
    const lib = state.config.mergeFx || {};
    return (ids || []).filter((id) => lib[id] && (!onlyFixed || lib[id].fixed)).map((id) => Object.assign({ id }, clone(lib[id])));
  }
  // Вызывается из engine.makeCard
  function initCard(state, card) {
    if (!on(state)) return;
    card.wr = true;
    if (card.power) card.noMerge = true;
    if (simple(state)) { card.mfx = remap(state, card.mfx); card.fxPool = remap(state, card.fxPool); } // Wide Range 2.0: мердж без условий
    const pool = (card.mfx || []).concat(card.fxPool || []); // 04.12: fxPool — свой пул эффектов мерджа карты (выпадают наградой), mfx — вшитые
    card.mfxPool = pool;
    card.mfx = resolveFx(state, card.mfx, !!state.config.tests.merge.mfxFromRewards);
    if (card.ricochet === true) card.ricochet = 1;
    card.avgMerge = !multi(state) && !simple(state); // правки 29.11: один донор — урон массовок/мультиударов средним (простой мердж — нет)
    if (simple(state)) simpleFixed(state, card);
  }
  // Wide Range 2.0 (06.12): простой мердж (tests.merge.simple) — эффекты с условиями заменяются ключевыми словами (config.mergeSimple.remap)
  const simple = (state) => !!(state && state.config.tests.merge && state.config.tests.merge.simple);
  function remap(state, ids) {
    const rm = (state.config.mergeSimple || {}).remap || {}, out = [];
    (ids || []).forEach((id) => { const x = id in rm ? rm[id] : id; if (x && !out.includes(x)) out.push(x); });
    return out;
  }
  // Полишинг 06.12: простой мердж — у массовок ограничений нет.
  // 08.12: мультиудары — без «половины урона»: остаётся только их плашка-кап «Мердж: максимум +2 урона» (flat2hit, минус-эффект).
  //   Сняли её (Чистый мердж, Часовня очищения) — урон отданной карты идёт целиком в каждый удар.
  const LIMITS = ["aoe_tax", "flat4"];
  function simpleFixed(state, card) {
    const d = dmgOf(card), multiHit = d && (d.hits || 1) > 1 && card.attack !== "aoe";
    card.mfx = (card.mfx || []).filter((f) => !LIMITS.includes(f.id) || (f.id === "flat4" && !multiHit && card.attack !== "aoe"));
  }
  function addFx(state, card, ids) {
    const have = new Set((card.mfx || []).map((f) => f.id));
    card.mfx = (card.mfx || []).concat(resolveFx(state, ids.filter((id) => !have.has(id))));
  }

  const multi = (state) => !!(state && state.config.tests.merge && state.config.tests.merge.multiDonor);
  const mergeable = (card) => !!card && !card.noMerge && !card.power && !card.weak && !card.questCard;
  function kindOf(card) {
    const b = card.wBase || card, effs = b.effects || [];
    if (b.attack === "aoe") return "aoe";
    if (effs.some((e) => e.type === "damage")) return "attack";
    if (effs.some(isBlk)) return "block"; // правки 29.11: Барьер, Дымовая завеса — скиллы (защита = броня от щита)
    return "skill";
  }
  // Тип карты для игрока (правки 29.11): Атака (удар оружием) | Защита (броня от щита) | Скилл (всё остальное); Power — скилл на бой
  function typeOf(card) {
    const k = kindOf(card);
    if (k === "aoe" || k === "attack") return { id: "attack", name: "Атака" };
    if (k === "block") return { id: "defense", name: "Защита" };
    return { id: "skill", name: card.power ? "Скилл · на весь бой" : "Скилл" };
  }
  function mergeBlock(state, src, dst) {
    if (!src || !dst || src.uid === dst.uid) return "та же карта";
    if (!mergeable(src)) return "эту карту нельзя отдать";
    if (src.donor) return "в эту карту уже вмерджили — отдать её нельзя";
    if (!mergeable(dst)) return "в эту карту нельзя мерджить";
    if (dst.donor && !multi(state) && !dst.multiMerge && !simple(state)) return "в карту уже вмерджили (один донор на карту)";
    if (src.owner && dst.owner && src.owner === dst.owner) return "только в карту союзника";
    return null;
  }

  function condOk(fx, other, holder, state) {
    const c = fx.cond || {}, oc = (other.wBase || other).cost;
    if (BP.Wide4 && state && !BP.Wide4.cond(state, c, holder)) return false; // 04.12: «Героя хотят атаковать», «У героя N+ брони»
    if (c.cost !== undefined && oc !== c.cost) return false;
    if (c.costMin !== undefined && oc < c.costMin) return false;
    if (c.kind) { const k = kindOf(other); if (!(k === c.kind || (c.kind === "attack" && k === "aoe"))) return false; }
    if (c.otherClass && holder && other.owner === holder.id) return false;
    if (c.hpBelow && (!holder || holder.hp > holder.maxHp * c.hpBelow)) return false;
    if (c.critReady && (!holder || !holder.critReady)) return false;
    return true;
  }
  const CARD_MODS = ["dmg", "block", "flat", "crit", "cheaper", "retain", "ricoDmg", "rico", "chainDmg", "barrier", "durFight", "blockFirst", "healPlus", "boneKill", "buffUp", "lowMult"];

  // Мердж src → dst. state.heroes нужны только для условий (ХП, «Крит готов»). Ничего, кроме dst и src, не меняет.
  // Эффекты мерджа: у плашки хозяина (in/both) — бонус герою получает хозяин, у плашки донора (out/both) — отдавший.
  function mergeInto(state, src, dst, giverId) {
    if (mergeBlock(state, src, dst)) return false;
    const giver = state.heroes.find((h) => h.id === giverId), holder = state.heroes.find((h) => h.id === dst.owner);
    if (!dst.wBase) { dst.wBase = {}; SNAP.forEach((k) => { if (dst[k] !== undefined) dst.wBase[k] = clone(dst[k]); }); }
    const d = clone(src); release0(d);
    // правки 29.11 (2): отданная карта передаёт урон, который на ней виден, — с Силой и Чародейством отдавшего героя
    d.giftDmg = giverBonus(state, giver, src);
    dst.donors = (dst.donors || []).concat(d); dst.donor = dst.donors[0];
    dst.donorUids = (dst.donorUids || []).concat(src.uid); dst.donorOwners = (dst.donorOwners || []).concat(giverId);
    dst.wMods = dst.wMods || []; dst.wPending = []; dst.fired = dst.fired || [];
    const fire = (fx, side, owner) => {
      dst.fired.push({ side, text: fx.text, id: fx.id });
      const mod = {}, now = {};
      Object.keys(fx.do || {}).forEach((k) => {
        if (k === "flat" || k === "half" || k === "aoeTax" || k === "mergeTax") return;
        // правки 30.11: «×2 второй карты» — плашка удваивает урон/броню ДРУГОЙ карты пары (в обе стороны):
        //   плашка у принимающей (in) — удваивается то, что принесла отдаваемая; у отдаваемой (out) — своё число принимающей
        if (k === "dbl") { mod[side === "in" ? "dblGiven" : "dblHost"] = fx.do.dbl; return; }
        let v = fx.do[k];
        // Wide Range 2.0: scale — число растёт от статуса владельца плашки (Мощь + Сила, Щит + Стойкость)
        if (fx.scale && typeof v === "number" && owner) v += fx.scale === "str" ? owner.dmgBuff || 0 : fx.scale === "tough" ? owner.blockBuff || 0 : 0;
        if (CARD_MODS.includes(k)) mod[k] = v; else now[k] = v; });
      if (Object.keys(mod).length) dst.wMods.push(mod);
      if (Object.keys(now).length) {
        const to = now.critMove ? holder && holder.id : owner && owner.id; // бонус герою — владельцу карты с плашкой
        dst.wPending.push(Object.assign({ to, from: giverId, side, text: fx.text }, now));
      }
    };
    (dst.mfx || []).forEach((fx) => { if (fx.side !== "out" && !fx.fixed && condOk(fx, src, holder, state)) fire(fx, "in", holder); });
    (src.mfx || []).forEach((fx) => { if (fx.side !== "in" && condOk(fx, dst, giver, state)) fire(fx, "out", giver); });
    rebuild(dst);
    dst.merged = dst.donors.length;
    dst.text = BP.Cards.text(dst);
    return true;
  }

  // Сработавшие эффекты мерджа одной строкой: одинаковые сворачиваются («+2 урона ×3»)
  function firedText(card) {
    const n = {};
    (card.fired || []).forEach((f) => (n[f.text] = (n[f.text] || 0) + 1));
    return Object.entries(n).map(([t, k]) => (k > 1 ? `${t} ×${k}` : t)).join("; ");
  }
  const donorNames = (card) => (card.donors || (card.donor ? [card.donor] : [])).map((d) => `«${d.name}»`).join(", ");

  // Пересобрать хозяина: исходник + доноры (по очереди) + эффекты мерджа «на карту»
  function rebuild(dst) {
    const b = dst.wBase, donors = dst.donors || (dst.donor ? [dst.donor] : []);
    if (!b) return;
    SNAP.forEach((k) => { if (b[k] !== undefined) dst[k] = clone(b[k]); else delete dst[k]; });
    if (!donors.length) return;
    const mods = {};
    (dst.wMods || []).forEach((m) => Object.keys(m).forEach((k) => {
      if (typeof m[k] === "number") mods[k] = (mods[k] || 0) + m[k];
      else mods[k] = m[k];
    }));
    // массовка / мультиудар: мердж прибавляет ровно flat урона за донора (плашка самой карты, fixed)
    // правки 30.11: «×2 второй карты» на своё число принимающей (не массовка и не мультиудар — там капы)
    const hd0 = dmgOf(dst), bl0 = dst.effects.find(isBlk);
    if (mods.dblHost === "dmg" && hd0 && dst.attack !== "aoe" && (hd0.hits || 1) === 1) hd0.amount *= 2;
    if (mods.dblHost === "block" && bl0) bl0.amount *= 2;
    const hostFx = ((dst.mfx || []).find((f) => f.do && f.do.flat) || { do: {} }).do, hostFlat = hostFx.flat !== undefined ? Math.max(hostFx.flat, dst.capUp || 0) : undefined, hostFlatTotal = !!hostFx.total;
    const hostHalf = (dst.mfx || []).some((f) => f.do && f.do.half); // правки 06.12 (вечер): мультиудар — половина урона донора на каждый удар
    donors.forEach((d) => {
      const db = d.wBase || d, dd = (db.effects || []).find((e) => e.type === "damage");
      let hd = dmgOf(dst);
      if (dd) {
        // 27.11: множители не передаются — мультиудар донора отдаёт урон одного удара (Двойной выстрел 3×2 → +3)
        const add = (dd.amount + (d.giftDmg || 0)) * (mods.dblGiven === "dmg" ? 2 : 1); // 30.11: ×2 отданной карты
        // flat у хозяина: «total» — на все удары вместе (2 удара и +2 → по +1 на удар), иначе на каждый удар
        const ft = hostFlatTotal && (hd && hd.hits > 1) ? Math.max(1, Math.round(hostFlat / hd.hits)) : hostFlat;
        if (hd && hostFlat !== undefined && dst.avgMerge) hd.amount = Math.max(hd.amount, Math.ceil((hd.amount + add) / 2)); // 29.11: среднее
        else if (hd && hostHalf) hd.amount += Math.floor(add / 2);
        else if (hd) hd.amount += hostFlat !== undefined ? ft : add;
        else { // атака в защиту/навык: хозяин бьёт цель донора, своя броня — своему герою
          ["target", "attack", "area", "shape", "fixedShape", "fixed", "shapeSteps", "shapeName", "rays"].forEach((k) => { if (db[k] !== undefined) dst[k] = clone(db[k]); else delete dst[k]; });
          dst.effects.forEach((e) => { if (e.type === "block") e.type = "blockSelf"; });
          dst.effects.unshift(clone(dd));
          ["dmgFromBlock", "chain", "chainDmg", "ricochet", "ricoDmg"].forEach((k) => { if (db[k] !== undefined && dst[k] === undefined) dst[k] = db[k]; });
        }
      }
      (db.effects || []).forEach((e) => {
        if (e.type === "damage" || POSITIONAL.includes(e.type)) return;
        const ee = clone(e);
        if (mods.dblGiven === "block" && isBlk(e) && ee.amount !== undefined) ee.amount *= 2; // 30.11: броня отданной ×2
        if (e.type === "block") ee.type = dst.target === "hero" || dst.target === "ally" || dst.target === "self" ? "block" : "blockSelf";
        const same = dst.effects.find((x) => x.type === ee.type && x.dur === ee.dur && !!x.party === !!ee.party && x.amount !== undefined);
        if (same && ee.amount !== undefined) same.amount += ee.amount; else if (!same || ee.amount !== undefined) dst.effects.push(ee);
      });
      if (db.extraDmg) dst.extraDmg = (dst.extraDmg || 0) + db.extraDmg; // 28.11: Доп. урон переходит целиком, кап на него не действует
      if (db.ex) dst.ex = true;
      if (db.retain) dst.retain = true;
      if (db.blood) dst.blood = true; if (db.bone) dst.bone = true; // 29.11: Кровь / Кости переходят хозяину
      if (db.chain) { dst.chain = (dst.chain || 0) + db.chain; if (!dst.chainDmg && db.chainDmg) dst.chainDmg = db.chainDmg; }
      if (db.ricochet && dst.ricochet !== undefined && b.ricochet) dst.ricochet += db.ricochet; else if (db.ricochet && !dst.ricochet) { dst.ricochet = db.ricochet; if (db.ricoDmg) dst.ricoDmg = db.ricoDmg; }
    });
    const hd = dmgOf(dst);
    // эффекты мерджа на карту
    if (mods.dmg && hd) hd.amount += mods.dmg;
    if (mods.block) { const bl = dst.effects.find(isBlk); if (bl) bl.amount += mods.block; else dst.effects.push({ type: dst.target === "self" ? "block" : "blockSelf", amount: mods.block }); }
    if (mods.cheaper) dst.cost = Math.max(0, dst.cost - mods.cheaper);
    if (mods.retain) dst.retain = true;
    if (mods.crit) dst.alwaysCrit = true;
    if (mods.ricoDmg) dst.ricoBonus = mods.ricoDmg;
    if (mods.rico && dst.ricochet) dst.ricochet += mods.rico;
    if (mods.chainDmg) dst.chainBonus = mods.chainDmg;
    if (mods.barrier) { const br = dst.effects.find((e) => e.type === "barrier"); if (br) br.amount += mods.barrier; else dst.effects.push({ type: "barrier", amount: mods.barrier }); } // 29.11 (2): эффект из общего пула
    if (mods.buffUp) dst.effects.forEach((e) => { if (e.type === "str" || e.type === "tough") e.amount += mods.buffUp; }); // 29.11: Общий порыв
    if (mods.durFight) dst.effects.forEach((e) => { if ((e.type === "str" || e.type === "tough") && e.dur === "turn") e.dur = "fight"; });
    if (mods.blockFirst) dst.blockFirst = true;
    if (mods.healPlus) dst.healPlus = mods.healPlus;
    if (mods.boneKill) dst.boneKill = mods.boneKill;
    if (mods.lowMult) dst.lowMult = 2; // 04.12: «У врага <50% ХП → урон ×2» (не складывается)
  }

  // Убрать мердж с карты (вернуть исходник)
  function release0(card) {
    if (card.holdDmg && !card.wBase) { delete card.holdDmg; card.text = BP.Cards.text(card); } // 05.12: Терпение
    if (!card.wBase) return card;
    SNAP.forEach((k) => { if (card.wBase[k] !== undefined) card[k] = clone(card.wBase[k]); else delete card[k]; });
    ["wBase", "donor", "donors", "donorUids", "donorOwners", "donorCards", "donorUid", "donorOwner", "wMods", "wPending", "fired", "merged", "ricoBonus", "chainBonus", "blockFirst", "donorCard", "healPlus", "boneKill", "lowMult", "holdDmg"].forEach((k) => delete card[k]);
    card.text = BP.Cards.text(card);
    return card;
  }

  // ---------- в бою (вызывает engine.js) ----------
  // Мердж случился: выполнить эффекты «сразу», «Ярость товарищей». lose — отданную карту держим внутри (пропадёт, если не сыграли)
  function afterMerge(state, hero, card, ally, allyCard) {
    const notes = [];
    (allyCard.wPending || []).forEach((p) => {
      const to = state.heroes.find((h) => h.id === p.to) || ally;
      if (p.draw) { BP.Deck.draw(state, to, p.draw); notes.push(`${to.name} +${p.draw} карт`); }
      if (p.energy) { to.energy += p.energy; notes.push(`${to.name} +${p.energy} энергии`); } // правки 26.11
      if (p.str) { addStr(to, p.str, p.dur); notes.push(`${to.name} +${p.str} Силы ${p.dur === "fight" ? "на бой" : "на ход"}`); }
      if (p.tough) { addTough(to, p.tough, p.dur); notes.push(`${to.name} +${p.tough} Стойкости ${p.dur === "fight" ? "на бой" : "на ход"}`); }
      if (p.sharpen) { Object.values(to.crit || {}).forEach((c) => { c.every = Math.max(1, c.every - p.sharpen); c.count = Math.min(c.count, c.every - 1); }); notes.push(`${to.name}: крит на ${p.sharpen} удар раньше до конца боя`); }
      if (BP.Wide7) BP.Wide7.pending(state, to, p, notes); // 08.12: Разгон, Передача
      if (p.critMove && hero.critReady) { hero.critReady = false; ally.critReady = true; notes.push(`«Крит готов» → ${ally.name}`); }
      if (p.copy) {
        const cp = release0(clone(card)); cp.uid = "c" + state.seq++; cp.ex = true; cp.exhaust = true; cp.copyOf = card.name; cp.owner = hero.id;
        cp.cost = Math.max(0, cp.cost - 1); cp.text = BP.Cards.text(cp); // правки 26.11: копия на 1 дешевле
        hero.hand.push(cp); notes.push(`копия «${card.name}» в руку ${hero.name}`);
      }
    });
    allyCard.wPending = [];
    if (ally.mergeStr) { addStr(ally, ally.mergeStr, "turn"); notes.push(`Ярость товарищей: ${ally.name} +${ally.mergeStr} Силы на ход`); } // 05.12: на ход, +2
    if (BP.Wide5) BP.Wide5.onGive(state, hero, ally, notes); // 05.12: Наводчик
    if (state.config.tests.merge.unplayed === "lose") allyCard.donorCards = (allyCard.donorCards || []).concat({ card, owner: hero.id }); // отданные — внутри, в сброс после розыгрыша
    else BP.Deck.discard(state, hero, release0(card));
    return notes;
  }

  // Сыграна или сброшена смердженная карта: донор — в сброс владельца (или пропадает), хозяин — чистый
  function release(state, card, played) {
    (card.donorCards || []).forEach((dc) => {
      const owner = state.heroes.find((h) => h.id === dc.owner);
      if (played && owner) BP.Deck.discard(state, owner, release0(dc.card));
      else if (owner) { owner.exhausted = (owner.exhausted || []).concat(release0(dc.card)); }
    });
    return release0(card);
  }

  // После розыгрыша: Power и Exhaust уходят до конца боя (true), иначе карта идёт в сброс как обычно (false)
  function exhaustPlayed(state, hero, card) {
    if (!on(state) || !(card.power || card.ex)) return false;
    if (!card.copyOf) hero.exhausted = (hero.exhausted || []).concat(card);
    return true;
  }

  // ---------- благословение «Чародейство» (правки 29.11 (2), heroes.*.arcane) ----------
  const arcaneOf = (state, h) => ((state.config.heroes || []).find((x) => x.id === h.id) || {}).arcane || 0;
  // Герой сыграл атаку: его следующие атаки в этот ход +N (h.arcane копится, сгорает в конце хода)
  function onAttack(state, hero) { const n = arcaneOf(state, hero); if (n) hero.arcane = (hero.arcane || 0) + n; }
  // Сколько урона сверх карты видно на отданной карте (Сила, Слабость, Чародейство отдавшего) — уходит в мердж
  function giverBonus(state, h, c) {
    const dd = (c.effects || []).find((e) => e.type === "damage");
    if (!h || !dd || c.dmgFromBlock || c.perHand) return 0;
    return (h.dmgBuff || 0) * (c.strMult || 1) - BP.Cards.weakness(h) + (h.arcane || 0) + (c.attack === "aoe" ? h.aoeBonus || 0 : 0);
  }

  function addStr(h, n, dur) { h.dmgBuff = (h.dmgBuff || 0) + n; if (dur !== "fight") h.strTurn = (h.strTurn || 0) + n; }
  function addTough(h, n, dur) { h.blockBuff = (h.blockBuff || 0) + n; if (dur !== "fight") h.toughTurn = (h.toughTurn || 0) + n; }

  // Эффекты карт wide-range. Возвращает заметку или null (эффект не наш)
  function applyEffect(state, hero, card, ef, tHero, primary, t, hits) {
    const to = tHero || hero, alive = state.heroes.filter((h) => h.alive);
    const who = ef.party ? alive : [to];
    switch (ef.type) {
      case "block": case "blockSelf": return card._bf ? "" : null; // броня уже дана до удара (blockFirst)
      case "str": who.forEach((h) => addStr(h, ef.amount, ef.dur)); return `${ef.party ? "всем" : to.name} +${ef.amount} Силы ${ef.dur === "fight" ? "на бой" : "на ход"}`;
      case "tough": who.forEach((h) => addTough(h, ef.amount, ef.dur)); return `${ef.party ? "всем" : to.name} +${ef.amount} Стойкости ${ef.dur === "fight" ? "на бой" : "на ход"}`;
      case "critReady": to.critReady = true; return `${to.name}: следующий удар — крит`; // 30.11: на цель-героя (Предвидение)
      case "mark": if (primary && primary.alive) { primary.mark = true; return `${primary.name}: Метка (следующий удар +50%)`; } return "";
      case "missEnemy": if (primary && primary.alive) { primary.missAll = true; return `${primary.name} промахивается всеми ударами в этот ход`; } return "";
      case "barrier": to.barrier = (to.barrier || 0) + ef.amount; return `${to.name}: Барьер ${to.barrier}`;
      case "thorns": hero.thorns = (hero.thorns || 0) + ef.amount; return `${hero.name}: Шипы ${hero.thorns}`;
      case "keepBlock": (ef.party ? alive : [hero]).forEach((h) => (h.keepBlock = true)); if (ef.amount) hero.keepGain = (hero.keepGain || 0) + ef.amount; return (ef.party ? "броня пати больше не сгорает" : `${hero.name}: броня больше не сгорает`) + (ef.amount ? `, ${hero.name} +${ef.amount} брони в начале хода` : ""); // 06.12 (ночь): party — у всей пати
      case "mergeStr": hero.mergeStr = (hero.mergeStr || 0) + ef.amount; return `${hero.name}: каждый мердж в его карту +${hero.mergeStr} Силы на ход`;
      case "aoeBonus": hero.aoeBonus = (hero.aoeBonus || 0) + ef.amount; return `${hero.name}: массовки +${hero.aoeBonus} урона`;
      case "critShift": Object.values(hero.crit || {}).forEach((c) => { c.every = Math.max(1, c.every - ef.amount); c.count = Math.min(c.count, c.every - 1); }); return `${hero.name}: крит на ${ef.amount} удар раньше до конца боя`;
      case "pushOut": {
        if (!t || !t.cell) return "";
        const r = state.config.rules, out = [];
        for (let d = 0; d < 6; d++) {
          const n = BP.Hex.neighbor(t.cell.col, t.cell.row, d, r.cols, r.rows), e = n && BP.Cards.enemyAt(state, n.col, n.row);
          if (e && e.alive) out.push(BP.Engine.pushN(state, e, d, hero.id, 1));
        }
        return out.join("; ");
      }
    }
    return BP.Wide2 ? BP.Wide2.applyEffect(state, hero, card, ef, tHero, primary, t, hits) : null; // этап 2 (js/wide2.js)
  }

  // Броня до удара (эффект мерджа «Защита → её броня даётся до удара»)
  function blockFirst(state, hero, card, tHero, notes) {
    if (!card.blockFirst) return;
    card._bf = true;
    card.effects.forEach((e) => { if (isBlk(e)) { const to = e.type === "block" && tHero ? tHero : hero, a = BP.Mech.blockOf(hero, e.amount); to.block += a; notes.push(`${to.name} +${a} брони до удара`); } });
  }

  // Начало хода игроков (Угасание убрано 29.11 — пока пусто)
  // Полишинг 06.12: «Передачи» — сколько карт герой может отдать в мердж за ход (tests.merge.gives), сбрасываются каждый ход
  function turnStart(state, h) { if (simple(state)) h.gives = (state.config.tests.merge.gives ?? 1) + (h.givesBonus || 0); if (h.keepGain && h.alive) { h.block = (h.block || 0) + h.keepGain; return `Несокрушимость: +${h.keepGain} брони`; } return ""; } // 08.12: keepGain
  // Конец хода игроков: Сила и Стойкость «на ход» сгорают
  function turnEnd(state, h) {
    if (h.strTurn) { h.dmgBuff -= h.strTurn; h.strTurn = 0; }
    if (h.toughTurn) { h.blockBuff -= h.toughTurn; h.toughTurn = 0; }
    h.arcane = 0;
  }
  // Начало боя: сброс статусов
  function fightStart(state, h) {
    if (BP.Wide2) BP.Wide2.fightStart(state, h);
    state.traps = []; state.costDown = 0;
    Object.assign(h, { arcane: 0, strTurn: 0, toughTurn: 0, critReady: false, barrier: 0, thorns: 0, keepBlock: false, keepGain: 0, mergeStr: 0, aoeBonus: 0, exhausted: [] });
    if (state.config.tests.startBlock && state.config.tests.startBlock.enabled === false) { h.startBlock = (h.perm && h.perm.startBlock) || 0; } // 04.12: «Закалка» даёт стартовую броню и без tests.startBlock
  }

  // Лимит руки пати (rules.partyHand): можно ли сейчас взять карту
  function handRoom(state) {
    const lim = state.config.rules.partyHand;
    if (!on(state) || !lim) return true;
    return state.heroes.reduce((s, h) => s + (h.hand || []).length, 0) < lim;
  }

  // ---------- текст ----------
  function effText(card, e) {
    const d = e.dur === "fight" ? "на бой" : "на ход";
    switch (e.type) {
      case "str": return `${e.party ? "всем героям " : ""}+${e.amount} Силы ${d}`;
      case "tough": return `${e.party ? "всем героям " : ""}+${e.amount} Стойкости ${d}`;
      case "critReady": return "следующий удар героя — крит";
      case "mark": return "Метка на цель: следующий удар по ней +50%";
      case "missEnemy": return "враг-цель промахивается всеми ударами в этот ход";
      case "barrier": return `Барьер ${e.amount}: блокирует ${e.amount === 1 ? "1 удар" : e.amount + " удара"} любого врага`;
      case "thorns": return `Шипы ${e.amount}: враг, ударивший героя, получает ${e.amount} урона`;
      case "keepBlock": return (e.party ? "броня всех героев больше не сгорает в конце хода" : "броня героя больше не сгорает в конце хода") + (e.amount ? `; в начале каждого хода +${e.amount} брони` : "");
      case "mergeStr": return `каждый раз, когда в карту героя вмерджили, +${e.amount} Силы на ход`;
      case "aoeBonus": return `все массовки героя +${e.amount} урона`;
      case "critShift": return `счётчик крита героя −${e.amount} до конца боя`;
      case "pushOut": return "растолкать врагов вокруг клетки от неё";
      case "push": return e.far ? "толкнуть назад до столкновения" : null;
    }
    return BP.Wide2 ? BP.Wide2.effText(card, e) : null;
  }
  function textExtra(card) {
    const out = [];
    if (card.dmgFromBlock) out.push("урон = текущая броня героя");
    if (card.strMult > 1) out.push(`Сила действует ×${card.strMult}`);
    if (card.critMult) out.push(`крит ×${card.critMult}`);
    if (card.perHand) out.push("урон × число карт в руке");
    if (card.perBone) out.push(`+${card.perBone} урона за каждую Кость`);
    if (card.chain) out.push(`цепь: прыгает по соседям (каждый раз на соседа с наименьшим ХП, пока есть куда), каждый прыжок — половина урона по цели${card.chainBonus ? ` +${card.chainBonus}` : ""}`);
    if (card.ricochet) out.push(`рикошет${card.ricochet > 1 ? " ×" + card.ricochet : ""}: сосед цели по выбранному направлению ${(card.ricoDmg || (dmgOf(card) || {}).amount || 0) + (card.ricoBonus || 0)}`);
    if (card.donor) out.push(`вмерджены ${donorNames(card)}`);
    const kw = [];
    if (card.power) kw.push("Power"); if (card.ex) kw.push("Exhaust"); if (card.innate) kw.push("Innate"); if (card.retain) kw.push("Удержание");
    if (kw.length) out.push(kw.join(", "));
    (card.mfx || []).forEach((f) => { if (f && f.text) out.push(`${SIDE[f.side] || ""} ${f.do && f.do.flat !== undefined && card.avgMerge ? "Мердж: удар = среднее с отданной картой" : f.text}`); }); // эффекты мерджа (видно на странице «Карты»)
    return out;
  }
  const SIDE = { in: "🟩", out: "🟥", both: "🟪" };
  const SIDE_LONG = { in: "только когда в эту карту вмерджили", out: "только когда эту карту отдаёшь союзнику", both: "и когда отдаёшь карту, и когда в неё вмерджили; бонус герою — владельцу этой карты" };

  // Подсказки карты (js/ui-cardtip.js)
  function tipParts(state, hero, c, add) {
    if (!on(state)) return;
    (c.effects || []).forEach((e) => {
      const t = effText(c, e);
      const ic = Object.assign({}, BP.Wide2 ? BP.Wide2.ICON : {}, { str: "💪", tough: "🛡️", critReady: "💥", mark: "🎯", missEnemy: "🌫", barrier: "🔰", thorns: "🌵", keepBlock: "🧱", mergeStr: "🤝", aoeBonus: "🔥", critShift: "🗡", pushOut: "💨" })[e.type];
      if (ic && t) add({ icon: ic, value: e.amount ? "+" + e.amount : e.now ? "+" + e.now : "", face: true, short: t, long: t.charAt(0).toUpperCase() + t.slice(1) + "." });
    });
    if (c.dmgFromBlock) add({ icon: "🧱", face: true, short: "урон = броня", long: "Урон карты = текущая броня героя (плюс урон карты, если он есть)." });
    if (c.strMult > 1) add({ icon: "💪", value: "×" + c.strMult, face: true, short: `Сила ×${c.strMult}`, long: `Сила героя действует на эту карту ${c.strMult} раза.` });
    if (c.critMult) add({ icon: "💥", value: "×" + c.critMult, face: true, short: `крит ×${c.critMult}`, long: `Крит этой картой ×${c.critMult} вместо ×2.` });
    if (c.perHand) add({ icon: "🂠", value: "×", face: true, short: "урон × карт в руке", long: "Урон карты умножается на число карт в руке героя (без неё самой)." });
    if (c.perBone) add({ icon: "🦴", value: "+" + c.perBone, face: true, short: `+${c.perBone} за Кость`, long: `+${c.perBone} урона за каждую Кость героя.` });
    if (c.chain) add({ icon: "🌩", value: "½", face: true, short: "цепь", long: "После удара прыгает по соседям: каждый раз на соседа с наименьшим ХП, пока есть куда. Каждый прыжок — половина урона по цели (с критом)." });
    if (c.power) add({ icon: "◆", face: true, short: "Power", long: "Эффект на весь бой. После розыгрыша карта уходит до конца боя. Не мерджится." });
    if (c.ex && !c.power) add({ icon: "🔥", face: true, short: "Exhaust", long: "После розыгрыша карта уходит до конца боя." });
    if (c.retain) add({ icon: "📌", face: true, short: "Удержание", long: "Не сбрасывается в конце хода." });
    if (c.innate) add({ icon: "☝", face: true, short: "Innate", long: "Всегда в первой руке боя." });
    if (c.noMerge && !c.power) add({ icon: "⛔", face: true, short: "не мерджится", long: "Эту карту нельзя отдать и в неё нельзя вмерджить." });
    (c.mfx || []).forEach((fx) => { const t = fx.do && fx.do.flat !== undefined && c.avgMerge ? "Мердж: удар = среднее с отданной картой" : fx.text; add({ icon: SIDE[fx.side] || "🟩", face: true, cls: "mfx-" + fx.side, short: t, long: `Эффект мерджа (${SIDE[fx.side]} ${SIDE_LONG[fx.side]}): ${t}.` }); });
    if (c.donor) add({ icon: "★", value: c.merged > 1 ? "×" + c.merged : "", short: `вмерджены ${donorNames(c)}`, long: `В карту вмерджили ${donorNames(c)}: урон и эффекты уже прибавлены. После розыгрыша карты распадутся.${(c.fired || []).length ? " Сработало: " + firedText(c) + "." : ""}` });
  }

  // Эффекты мерджа, которые можно предложить карте наградой: её пул + общий пул (с весами по стоимости)
  function rewardFx(state, card) {
    const lib = state.config.mergeFx || {}, have = new Set((card.mfx || []).map((f) => f.id)), out = [];
    (card.mfxPool || []).forEach((id) => { if (lib[id] && !have.has(id) && !lib[id].fixed && !(simple(state) && lib[id].cond)) out.push({ id, w: 3, own: true }); });
    Object.entries(lib).forEach(([id, fx]) => {
      if (!fx.pool || have.has(id) || out.some((o) => o.id === id)) return;
      if (simple(state) && (fx.cond || id in ((state.config.mergeSimple || {}).remap || {}))) return; // Wide Range 2.0: без условий, только ключевые слова
      // 02.12: вес — по БАЗОВОЙ стоимости карты из config (без «Удешевления» и прочих правок), игрок предложений не видит заранее
      const base = (state.config.cards[card.id] || card).cost || 0;
      const w = (fx.w || [1, 1, 1, 1])[Math.min(3, base)];
      if (w > 0) out.push({ id, w });
    });
    return mergeable(card) ? out : [];
  }

  return { simple, SNAP, on, initCard, addFx, mergeable, mergeBlock, mergeInto, rebuild, release, release0, afterMerge, exhaustPlayed, applyEffect, blockFirst,
    turnStart, turnEnd, fightStart, onAttack, arcaneOf, giverBonus, handRoom, effText, textExtra, tipParts, rewardFx, kindOf, typeOf, addStr, addTough, SIDE, multi, firedText, donorNames };
})();
