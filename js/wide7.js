// Wide Range 2.0, пакет 08.12: новые условия клей-карт, новые карты, эффекты мерджа Разгон/Передача, вечные благословения,
// дебаффы часовен и «решающий ход» врагов. Грузится ПОСЛЕ engine.js и nodes.js: часть хуков — обёртки над методами модулей.
//  Карты: cheap "kill" | "armor" — −1⚡ по условию (пересчёт после каждого действия, скидка — tmpDown, вернёт Wide2.partyTurnEnd);
//    bread.k attackers / near / front / elite / thorns (значения — breadValue, зовёт Wide6.value);
//    эффекты disorient, backHit {n}, trapCheap {amount}, burnPick, convertHit, strPerMerge {amount}, feast; echoCopy (после розыгрыша копия).
//  Эффекты мерджа (Wide.afterMerge → pending): freeFirst — первая карта героя в следующем ходу 0⚡ (h.freeFirst7), gives — +1 Передача.
//  Благословения h.perm.bless (config.meta.blessings) и запреты часовен h.perm.ban {merge, str} — номер боя, до которого действуют.
//  Решающий ход (rules.decisive): state.ds7, e.ds7 {mode smash|fort, ...}.
window.BP = window.BP || {};

BP.Wide7 = (function () {
  const E = () => BP.Engine;
  const has = (h, id) => !!(h && h.perm && (h.perm.bless || []).includes(id));
  const heroOf = (state, id) => (state.heroes || []).find((h) => h.id === id);
  const aliveE = (state) => (state.enemies || []).filter((e) => e.alive);
  const aliveH = (state) => (state.heroes || []).filter((h) => h.alive);
  const isElite = (state) => !!(state.enc && (state.enc.kind === "elite" || state.enc.kind === "boss"));
  const fightNo = (state) => (state.run ? (state.run.fights || 0) + 1 : (state.fightIndex || 0) + 1);
  const cfg = (state) => state.config;
  const fx = (state, o) => E().fxPublic(state, o);

  // ---------- запреты часовен ----------
  // h.perm.ban = { merge: N, str: N } — действует, пока run.fights < N (то есть следующие 3 боя после часовни)
  function banned(state, h, k) { const b = h && h.perm && h.perm.ban; return !!(b && b[k] && state.run && (state.run.fights || 0) < b[k]); }
  function mergeBan(state, giver, holder) {
    if (banned(state, giver, "merge")) return `${giver.name} не участвует в мердже (Часовня молнии)`;
    if (banned(state, holder, "merge")) return `${holder.name} не участвует в мердже (Часовня молнии)`;
    return null;
  }
  function noStr(state) { aliveH(state).forEach((h) => { if (banned(state, h, "str")) { if ((h.dmgBuff || 0) > 0) h.dmgBuff = 0; h.strTurn = 0; } }); }

  // ---------- стоимость по условию ----------
  const partyBlock = (state) => aliveH(state).reduce((s, h) => s + (h.block || 0), 0);
  function want(state, c) {
    if (!c.cheap || state.phase !== "players") return 0;
    if (c.cheap === "kill") return ((state.turnStats || {}).kills || 0) > 0 ? 1 : 0;
    if (c.cheap === "armor") return partyBlock(state) >= 10 ? 1 : 0;
    return 0;
  }
  function refresh(state) {
    if (!state || !state.heroes || state.phase !== "players") return;
    noStr(state);
    state.heroes.forEach((h) => (h.hand || []).forEach((c) => {
      if (!c.cheap) return;
      const w = Math.min(want(state, c), c.cost + (c.dyn || 0)), d = w - (c.dyn || 0);
      if (!d) return;
      c.cost -= d; c.tmpDown = (c.tmpDown || 0) + d; if (!c.tmpDown) delete c.tmpDown;
      if (w) c.dyn = w; else delete c.dyn;
    }));
  }

  // ---------- клей: прибавки по условию (Wide6.value) ----------
  const NB = [[0], [1], [2], [3], [4], [5]];
  function around(state, col, row, steps) {
    const r = cfg(state).rules;
    return BP.Hex.shapeCells(col, row, steps, 0, r.cols, r.rows).filter((c) => !(c.col === col && c.row === row)).map((c) => BP.Cards.enemyAt(state, c.col, c.row)).filter((e) => e && e.alive);
  }
  function breadValue(state, card, h, b) {
    switch (b.k) {
      case "attackers": return b.n * aliveE(state).filter((e) => e.intent && e.intent.type === "attack").length;
      case "near": {
        const t = state._synT, e = t && t.enemy && (state.enemies || []).find((x) => x.uid === t.enemy);
        return e ? b.n * around(state, e.col, e.row, NB).length : 0;
      }
      case "front": return b.n * aliveE(state).filter((e) => e.row === 0).length;
      case "elite": return isElite(state) ? b.n : 0;
      case "thorns": return b.n * ((h && h.thorns) || 0);
    }
    return 0;
  }
  const WORD = {
    attackers: (n, u) => `+${n} ${u} за каждого врага, который атакует в этот ход`,
    near: (n, u) => `+${n} ${u} за каждого врага рядом с целью`,
    front: (n, u) => `+${n} ${u} за каждого врага в первом ряду`,
    elite: (n, u) => `+${n} ${u} в бою с элитой или боссом`,
    thorns: (n, u) => `+${n} ${u} за каждую единицу твоих Шипов`
  };
  const ICON = { attackers: "⚔", near: "👥", front: "🛡", elite: "🐉", thorns: "🌵" };

  // Благословения, которые добавляют урон атакам (Cards.synergy): Охотник на чудовищ, Пронзающий
  function bonus(state, card) {
    const h = heroOf(state, card.owner);
    if (!h || !h.perm || !(h.perm.bless || []).length) return 0;
    let v = 0;
    if (has(h, "hunter") && isElite(state)) v += 3;
    const t = state._synT, e = t && t.enemy && (state.enemies || []).find((x) => x.uid === t.enemy);
    if (has(h, "pierce") && e && (e.armor || 0) > 0) v += 3;
    return v;
  }

  // ---------- эффекты карт ----------
  function copyToHand(state, hero, card, why) {
    const cp = JSON.parse(JSON.stringify(card));
    ["donors", "donor", "donorUids", "donorOwners", "donorCards", "wBase", "wMods", "wPending", "echoCopy", "tmpDown", "dyn", "orderFree", "firstFree", "freeNow"].forEach((k) => delete cp[k]);
    cp.uid = "c" + state.seq++; cp.ethereal = true; cp.ex = true; cp.copyOf = card.name; cp.owner = hero.id;
    if (card.tmpDown) cp.cost = card.cost + card.tmpDown;
    cp.text = BP.Cards.text(cp);
    hero.hand.push(cp);
    return `${why}: копия «${card.name}» в руку`;
  }
  function afterPlay(state, hero, card) {
    if (card.echoCopy) E().log(state, hero.name, copyToHand(state, hero, card, "Отголосок"));
    else if (has(hero, "echo") && (card.donors || []).length && !hero.echo7) { hero.echo7 = true; E().log(state, hero.name, copyToHand(state, hero, card, "благословение «Отголосок»")); }
  }
  function afterHits(state, hero, card, hits) { state._hits7 = hits || []; }

  function applyEffect(state, h, card, ef, tHero, primary) {
    switch (ef.type) {
      case "disorient": {
        if (!primary || !primary.alive || !primary.intent || !primary.intent.targets) return `${primary ? primary.name : "Враг"} никого не бьёт — Дезориентация без толку`;
        const t = aliveH(state).sort((a, b) => b.hp - a.hp)[0];
        if (!t) return "";
        const it = primary.intent;
        it.targets = it.targets.includes(t.id) ? [t.id].concat(it.targets.filter((x) => x !== t.id)) : [t.id].concat(it.targets.slice(1));
        it.taunted = t.id;
        return `Дезориентация: ${primary.name} теперь бьёт ${t.name} (больше всех ХП)`;
      }
      case "backHit": {
        if (!primary) return "";
        const steps = [[1], [0], [2]];
        const back = around(state, primary.col, primary.row, steps).sort((a, b) => (a.col === primary.col ? -1 : 0) - (b.col === primary.col ? -1 : 0) || a.hp - b.hp).slice(0, ef.n || 2);
        const first = (state._hits7 || []).find((x) => x.enemy === primary.uid);
        const dmg = first ? first.amount : (card.effects.find((x) => x.type === "damage") || { amount: 0 }).amount;
        back.forEach((e) => E().hurtEnemy(state, e, dmg, h.id, false, "back", 1));
        return back.length ? `сквозь строй: ${back.map((e) => e.name).join(", ")} −${dmg}` : "за целью никого";
      }
      case "trapCheap": {
        let n = 0;
        [h.hand, h.draw, h.discard].forEach((pile) => (pile || []).forEach((c) => { if ((c.effects || []).some((e) => e.type === "trap") && c.cost > 0) { c.cost = Math.max(0, c.cost - (ef.amount || 1)); c.text = BP.Cards.text(c); n++; } }));
        h.trapCheap7 = (h.trapCheap7 || 0) + (ef.amount || 1);
        return `ловушки героя дешевле на ${ef.amount || 1}⚡ до конца боя (${n} карт)`;
      }
      case "burnPick": {
        if (!h.hand.length) return deckPick(state, h);
        state.choice = { hero: h.id, kind: "burn", options: h.hand.map((c) => ({ uid: c.uid, owner: h.id })), target: null, n: 0, then: "deckPick" };
        return "сжигает карту из руки";
      }
      case "convertHit": {
        const it = primary && primary.alive && primary.intent;
        if (!it || it.type !== "attack" || !it.damage) return `${primary ? primary.name : "Враг"} не атакует — брони нет`;
        const a = BP.Mech.blockOf(h, it.damage); h.block += a;
        return `удар ${primary.name} (${it.damage}) → +${a} брони`;
      }
      case "strPerMerge": {
        const n = ((state.turnStats || {}).mergesTotal || 0) * (ef.amount || 1);
        if (n) BP.Wide.addStr(h, n, "turn");
        return n ? `${h.name}: +${n} Силы на ход (мерджей в этот ход: ${(state.turnStats || {}).mergesTotal})` : "мерджей в этот ход ещё не было";
      }
      case "feast": {
        let cards = 0, en = 0;
        aliveH(state).forEach((a) => {
          if (a === h) return;
          if (a.hand.length) { const c = a.hand.splice(Math.floor(Math.random() * a.hand.length), 1)[0]; a.exhausted = (a.exhausted || []).concat(BP.Wide.release(state, c, false)); cards++; } // 08.12: 1 случайная карта, не вся рука
          en += a.energy || 0; a.energy = 0;
          if (state.offers) delete state.offers[a.id];
        });
        h.energy += en;
        if (cards) BP.Deck.draw(state, h, cards);
        return `Пир: сжёг ${cards} карт союзников, +${en}⚡ и ${cards} карт`;
      }
    }
    return null;
  }
  function deckPick(state, h) {
    const src = h.draw.length ? h.draw : h.discard;
    if (!src.length) return "в колоде пусто — выбирать нечего";
    state.choice = { hero: h.id, kind: "pick", options: src.map((c) => ({ uid: c.uid, owner: h.id })), target: null };
    return `выбирает любую карту из ${h.draw.length ? "колоды" : "сброса"}`;
  }
  function effText(card, e) {
    switch (e.type) {
      case "disorient": return "Дезориентация: в этот ход враг бьёт героя с наибольшим ХП";
      case "backHit": return `и до ${e.n || 2} врагов за целью (тот же урон)`;
      case "trapCheap": return `все ловушки в колоде стоят на ${e.amount || 1}⚡ меньше до конца боя`;
      case "burnPick": return "сожги карту из руки, затем возьми в руку любую карту из колоды";
      case "convertHit": return "урон одного удара этого врага в этот ход → твоя броня";
      case "strPerMerge": return `+${e.amount || 1} Силы на ход за каждый мердж пати в этот ход`;
      case "feast": return "каждый союзник сжигает 1 случайную карту из руки; забери всю их энергию и возьми столько же карт";
    }
    return null;
  }
  function text(card) {
    const out = [];
    if (card.cheap === "kill") out.push("−1⚡, если в этот ход умер враг");
    if (card.cheap === "armor") out.push("−1⚡, если у пати 10+ брони");
    if (card.echoCopy) out.push("Эхо: после розыгрыша копия в руку (сгорает в конце хода)");
    return out;
  }
  function parts(card) {
    const out = [];
    if (card.cheap === "kill") out.push(["⚡", "−1", "дешевле после убийства", "Стоит на 1⚡ меньше, если в этот ход умер враг.", "−1⚡, если в этот ход умер враг"]);
    if (card.cheap === "armor") out.push(["⚡", "−1", "дешевле при броне", "Стоит на 1⚡ меньше, если у пати вместе 10+ брони.", "−1⚡, если у пати 10+ брони"]);
    if (card.echoCopy) out.push(["🔁", "", "Эхо", "После розыгрыша в руку приходит копия этой карты со всем вмердженным. Копия сгорает в конце хода.", "Эхо: копия в руку"]);
    return out;
  }

  // ---------- эффекты мерджа «сразу» (Wide.afterMerge) ----------
  function pending(state, to, p, notes) {
    if (p.gives) { to.gives = (to.gives || 0) + p.gives; notes.push(`${to.name} +${p.gives} Передача`); }
    if (p.freeFirst) { to.freeFirst7 = true; notes.push(`${to.name}: первая карта в следующем ходу 0⚡`); }
  }

  // ---------- начало хода игроков (engine.startPlayerTurn, после добора и намерений) ----------
  function makeFree(h) { h.freeNext = true; h.hand.forEach((c) => { if (c.cost > 0 && !c.orderFree) { c.orderFree = c.cost; c.tmpDown = (c.tmpDown || 0) + c.cost; c.cost = 0; } }); }
  function turnStart(state) {
    const first = state.turn === 1;
    if (first) state.ds7 = { rolled: false, start: (state.enemies || []).length };
    aliveH(state).forEach((h) => {
      if (h.out) return;
      const notes = [];
      if (first) {
        h.echo7 = false;
        if (has(h, "stone")) { h.block += 8; notes.push("Каменная кожа +8 брони"); }
        if (has(h, "thorns")) { h.thorns = (h.thorns || 0) + 3; notes.push("Терновый венец: Шипы +3"); }
        if (has(h, "bone")) { h.bones = (h.bones || 0) + 2; notes.push("Костяной венец: +2 Кости"); }
        if (has(h, "eye")) Object.values(h.crit || {}).forEach((c) => { if (c.every > 1) c.every -= 1; });
        if (has(h, "first")) { makeFree(h); notes.push("Первый удар: карты 0⚡ до первой сыгранной"); }
      }
      if (has(h, "gener")) h.gives = (h.gives || 0) + 1;
      if (has(h, "last") && h.hp * 2 <= h.maxHp) { BP.Wide.addStr(h, 2, "turn"); notes.push("Последний довод: +2 Силы"); }
      if (has(h, "stock")) BP.Deck.draw(state, h, 1);
      if (h.freeFirst7) { h.freeFirst7 = false; makeFree(h); notes.push("Разгон: первая карта 0⚡"); }
      if (notes.length) E().log(state, h.name, notes.join("; "));
    });
    decisive(state);
    refresh(state);
  }

  // ---------- благословения в бою: Палач, Ловчий, Кровное братство ----------
  function onKill(state, e, heroId) {
    const h = heroOf(state, heroId);
    if (h && has(h, "exec") && h.exec7 !== state.turn && state.phase === "players") { h.exec7 = state.turn; h.energy += 1; E().log(state, h.name, "Палач: +1⚡"); }
  }
  function trapBonus(state, by) { return has(heroOf(state, by), "trapper") ? 5 : 0; }
  function onGive(state, giver, holder, notes) {
    if (holder && holder !== giver && has(holder, "brother")) { giver.block += 3; notes.push(`Кровное братство: ${giver.name} +3 брони`); }
  }

  // ---------- решающий ход ----------
  function decisive(state) {
    const r = cfg(state).rules.decisive, ds = state.ds7;
    if (!r || !ds || ds.rolled || state.turn < 2 || ds.start < 2 || (state.enc && state.enc.kind === "boss")) return;
    const left = aliveE(state);
    if (!left.length || left.length > (r.maxLeft || 1)) return;
    const n = fightNo(state);
    if (n < (r.fromFight || 3)) return;
    ds.rolled = true;
    const chance = Math.min(r.max || 1, (r.chance || 0) + (r.perFight || 0) * (n - (r.fromFight || 3)));
    if (!(Math.random() < chance)) return;
    const cand = left.filter((e) => !e.stunned && e.intent && !["stunned", "sleep", "arriving"].includes(e.intent.type)).sort((a, b) => b.hp - a.hp);
    const e = cand[0];
    if (!e) return;
    const heroes = aliveH(state);
    const mode = heroes.length >= 2 && Math.random() < 0.5 ? "fort" : "smash";
    if (mode === "fort") {
      const a = Math.round(e.maxHp * (r.fortPct || 0.5));
      e.armor += a; e.maxArmor = Math.max(e.maxArmor || 0, e.armor);
      e.ds7 = { mode, need: Math.min(3, heroes.length), hit: {}, turn: state.turn };
      fx(state, { k: "foe", uid: e.uid, text: `КРЕПОСТЬ! ⬢+${a}` });
      E().log(state, e.name, `Крепость: +${a} брони. Ударьте его ${e.ds7.need} разными героями за один ход — броня рассыпется`);
      return;
    }
    const top = Math.max(0, ...e.actions.filter((x) => x.damage).map((x) => x.damage)) + (e.str || 0);
    const dmg = Math.min(r.maxHit || 40, Math.round(top * (r.mult || 2)));
    const need = Math.max(r.staggerMin || 10, Math.round(e.maxHp * (r.staggerPct || 0.3)));
    const tgt = (heroes.find((h) => h.id === state.focusHero) || heroes[Math.floor(Math.random() * heroes.length)]).id;
    e.ds7 = { mode, dmg, need, got: 0, target: tgt, turn: state.turn };
    e.intent = { type: "attack", damage: dmg, hits: 1, targets: [tgt], decisive: true };
    fx(state, { k: "foe", uid: e.uid, text: "СОКРУШИТЕЛЬНЫЙ УДАР!" });
    E().log(state, e.name, `готовит Сокрушительный удар: ${dmg} по ${heroOf(state, tgt).name}. Нанесите ему ${need} урона за этот ход — удар собьётся`);
  }
  const live = (state, e) => e.ds7 && !e.ds7.broken && (e.ds7.mode === "fort" || e.ds7.turn === state.turn);
  // Пересчёт намерения (толчок, провокация): Сокрушительный удар остаётся
  function prepare(state, e, a, it) {
    if (!live(state, e) || e.ds7.mode !== "smash") return;
    Object.assign(it, { type: "attack", damage: e.ds7.dmg, hits: 1, decisive: true });
    if (!it.targets || !it.targets.length) it.targets = [e.ds7.target];
  }
  function onHurt(state, e, amount, toHp, heroId) {
    if (!live(state, e) || state.phase !== "players") return;
    const d = e.ds7;
    if (d.mode === "smash") {
      d.got += amount;
      if (d.got >= d.need && e.alive) {
        d.broken = true; e.stunned = true; e.intent = { type: "stunned" };
        fx(state, { k: "foe", uid: e.uid, text: "СБИТ!" });
        E().log(state, e.name, "Сокрушительный удар сбит — враг оглушён");
      }
    } else if (heroId) {
      if (d.hitTurn !== state.turn) { d.hit = {}; d.hitTurn = state.turn; }
      d.hit[heroId] = 1;
      if (Object.keys(d.hit).length >= d.need && e.alive) {
        d.broken = true; e.armor = 0;
        fx(state, { k: "foe", uid: e.uid, text: "КРЕПОСТЬ ПАЛА!" });
        E().log(state, e.name, "Крепость пала — броня рассыпалась");
      }
    }
  }
  function statuses(state, e, add) {
    if (!live(state, e)) return;
    const d = e.ds7;
    if (d.mode === "smash") add("💢", "Сокрушительный удар", `В этот ход бьёт на ${d.dmg}. Нанесите ему ещё ${Math.max(0, d.need - d.got)} урона за этот ход — удар собьётся, враг оглушён.`, true);
    else add("🏰", "Крепость", `Ударьте его ${d.need} разными героями за один ход — вся броня рассыпется. В этот ход: ${d.hitTurn === state.turn ? Object.keys(d.hit).length : 0}/${d.need}.`, true);
  }

  // ---------- благословения и дебаффы на фишке героя ----------
  function blessList(state, h) {
    const B = cfg(state).meta.blessings || {};
    return ((h.perm && h.perm.bless) || []).filter((id) => B[id]).map((id) => ({ icon: B[id].icon, name: "Благословение: " + B[id].name, text: "Навсегда: " + B[id].text + "." }));
  }
  function heroStatus(state, h, add) {
    const b = h.perm && h.perm.ban, f = (state.run && state.run.fights) || 0;
    if (banned(state, h, "merge")) add("⚡", "Часовня молнии", `Не участвует в мердже ещё ${b.merge - f} бой(я).`, true);
    if (banned(state, h, "str")) add("☣", "Часовня скверны", `Не получает Силу ещё ${b.str - f} бой(я).`, true);
  }

  // ---------- обёртки ----------
  function wrap(obj, name, fn) { if (!obj || !obj[name]) return; const orig = obj[name]; obj[name] = function () { return fn(orig, arguments); }; }
  wrap(BP.Engine, "applyAction", (orig, a) => { const r = orig.apply(null, a); refresh(a[0]); return r; });
  wrap(BP.Wide5, "applyEffect", (orig, a) => { const r = applyEffect(a[0], a[1], a[2], a[3], a[4], a[5]); return r !== null ? r : orig.apply(null, a); });
  wrap(BP.Wide5, "effText", (orig, a) => { const r = effText(a[0], a[1]); return r !== null ? r : orig.apply(null, a); });
  wrap(BP.Wide5, "trapDmg", (orig, a) => orig.apply(null, a) + trapBonus(a[0], a[1]));
  wrap(BP.Wide5, "onGive", (orig, a) => { orig.apply(null, a); onGive(a[0], a[1], a[2], a[3]); });
  wrap(BP.Wide2, "onKill", (orig, a) => { orig.apply(null, a); onKill(a[0], a[1], a[2]); });
  wrap(BP.Wide2, "partyTurnEnd", (orig, a) => { const r = orig.apply(null, a); (a[0].heroes || []).forEach((h) => [h.hand, h.draw, h.discard, h.exhausted || []].forEach((p) => p.forEach((c) => delete c.dyn))); return r; });
  wrap(BP.Wide2, "chooseHand", (orig, a) => {
    const state = a[0], ch = state.choice;
    if (!ch || ch.then !== "deckPick") return orig.apply(null, a);
    const h = heroOf(state, ch.hero), c = h && h.hand.find((x) => x.uid === a[1]);
    if (!c) return "Этой карты нет в руке";
    state.choice = null;
    h.hand = h.hand.filter((x) => x !== c);
    h.exhausted = (h.exhausted || []).concat(BP.Wide.release(state, c, false));
    E().log(state, h.name, `сжёг «${c.name}» — ${deckPick(state, h)}`);
    return null;
  });
  wrap(BP.Foes, "prepare", (orig, a) => { orig.apply(null, a); prepare(a[0], a[1], a[2], a[3]); });
  wrap(BP.Foes2, "onHurt", (orig, a) => { orig.apply(null, a); onHurt(a[0], a[1], a[2], a[3], a[4]); });
  wrap(BP.Foes2, "statuses", (orig, a) => { orig.apply(null, a); statuses(a[0], a[1], a[2]); });

  return { breadValue, WORD, ICON, bonus, afterPlay, afterHits, text, parts, pending, turnStart, mergeBan, blessList, heroStatus, has, refresh };
})();
