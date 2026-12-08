// Мета забега (ветка beta-meta, 11.11): колода забега героя, улучшения карт и героя, награды, кузница, костёр.
// Колода забега — список «описаний» карт: { uid, id, weapon, ups: {...} }. В начале каждого боя из них заново
// собираются карты (engine.makeCard + apply), поэтому мердж и эволюция живут только до конца боя, а улучшения — весь забег.
// Улучшения (config.meta.upgrades):
//   на карту: up (урон/блок +50% или +3), gift (постоянный дар), draw, inspire, feed, guardup (вместо armorbreak, 26.11), fury, cheaper, retain, innate,
//             sharp, freemerge, killenergy, echo, awaken, ignorecover, generous;
//   герою:    maxhp, startblock, strength, fortitude (h.perm; 26.11 — +2, но −8 макс. ХП);  пати: partymerge (state.run.relics).
// Где срабатывают: engine.playCard (draw, inspire, killenergy, echo), engine.mergeCard (feed), cards.mergeCost (freemerge,
//   partymerge), cards.computeHits (inspire, sharp), gifts.incoming (generous), deck.buildFight (innate), engine.startFight (герой).
window.BP = window.BP || {};

BP.Meta = (function () {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const up = (x) => Math.ceil(x - 1e-9);
  const M = (state) => state.config.meta;
  const isOn = (state) => !!(state.config.meta && state.run);
  const TIERS = ["common", "uncommon", "rare"];

  // ---------- Карты героя ----------
  function heroCfg(state, hid) { return state.config.heroes.find((h) => h.id === hid); }

  function weaponOf(cfg, hc, cardId) {
    return (hc.weapons || []).find((w) => cfg.weapons[w] && cfg.weapons[w].cards[cardId]) || null;
  }

  function newSpec(state, hid, cardId) {
    const cfg = state.config;
    return { uid: "d" + state.seq++, id: cardId, weapon: weaponOf(cfg, heroCfg(state, hid), cardId), ups: {} };
  }

  // Пул новых карт героя: карты оружия + доп. карты героя + meta.extraPool (без повторов)
  function pool(state, hid) {
    const cfg = state.config, hc = heroCfg(state, hid), set = new Set();
    (hc.weapons || []).forEach((w) => Object.keys((cfg.weapons[w] || {}).cards || {}).forEach((c) => set.add(c)));
    Object.keys(hc.cards || {}).forEach((c) => set.add(c));
    ((M(state).extraPool || {})[hid] || []).forEach((c) => set.add(c));
    const no = new Set(M(state).noReward || []); // базовые карты стартовой колоды — не награда
    const bo = state.run && state.run.bloodOwner; // 05.12: Кровь — билд одного героя
    // полишинг 06.12: cards.*.needs — карта нужна только при ловушках в колоде (Детонация без ловушек — бесполезная награда)
    const deck = (state.run && state.run.decks[hid]) || [], has = (t) => deck.some((sp) => (cfg.cards[sp.id].effects || []).some((e) => e.type === t));
    return [...set].filter((c) => cfg.cards[c] && !cfg.cards[c].weak && !no.has(c) && !sharedTaken(state, c, hid) && !(cfg.cards[c].bloodOnly && bo !== hid) && !(cfg.cards[c].needs && !has(cfg.cards[c].needs)) && !earlyBan(state, c));
  }
  // 06.12 (вечер): meta.early {until, banFx} — до этажа until (не включая) в наградах и магазинах нет Power-карт
  //   и скиллов на добор/энергию (карта без урона и брони, у которой есть эффект из banFx): сначала собирается «хлеб»
  function earlyBan(state, id) {
    const e = M(state).early, c = state.config.cards[id];
    if (!e || !state.run || (state.run.floor || 0) >= (e.until || 0)) return false;
    if (c.power) return true;
    if ((c.effects || []).some((x) => x.type === "str" || x.type === "tough")) return false; // 06.12 (ночь): Сила/Стойкость — с первых боёв (Твёрдая рука)
    const effs = c.effects || [], plain = effs.some((x) => x.type === "damage" || x.type === "block" || x.type === "blockSelf");
    return !plain && effs.some((x) => (e.banFx || []).includes(x.type));
  }

  // 06.12: общие билды (теги build у карт из meta.extraPool — Кровь, Натиск, жертва…) — билд одного героя.
  //   Кто первым взял общую карту, тот владелец всех её тегов (run.buildOwner[tag]); другим карты с этими тегами не предлагаются.
  //   В одной выдаче наград тег, ещё ничей, достаётся только одному герою (state._claim), чтобы двое не взяли его разом.
  function sharedTags(state, cardId) {
    const ex = M(state).extraPool || {}, gen = Object.values(ex).some((l) => (l || []).includes(cardId));
    return gen ? state.config.cards[cardId].build || [] : [];
  }
  function sharedTaken(state, cardId, hid) {
    const run = state.run || {}, own = run.buildOwner || {}, cl = state._claim || {};
    return sharedTags(state, cardId).some((t) => (own[t] && own[t] !== hid) || (!own[t] && cl[t] && cl[t] !== hid)); // карты оружия героя не режем
  }

  function rarityOf(state, cardId) {
    const c = state.config.cards[cardId], r = (M(state).cardRarity || {})[cardId] || c.rarity; // wide-range: cards.*.rarity
    if (r) return r;
    if (c.evolve || c.cost >= 3) return "rare";
    if (c.cost >= 2) return "uncommon";
    return "common";
  }

  // ---------- Забег ----------
  function createRun(state) {
    const m = M(state);
    state.run = { decks: {}, relics: {}, map: null, node: null, visited: [], vote: null, floor: 0, fights: 0 };
    state.heroes.forEach((h) => {
      h.perm = { maxHp: 0, startBlock: 0, dmg: 0, block: 0 };
      const start = (m.start || {})[h.id] || {};
      const deck = [];
      Object.entries(start).forEach(([cid, n]) => { for (let i = 0; i < n; i++) deck.push(newSpec(state, h.id, cid)); });
      state.run.decks[h.id] = deck;
    });
    refreshView(state);
  }

  // Применить улучшения к только что собранной карте
  function apply(state, card, ups) {
    const m = M(state), u = ups || {};
    const plus = (v, n) => (m.upgradeMode === "flat" ? v + (m.upFlat || 3) * n : up(v * (1 + (m.upPercent || 0.5) * n)));
    if (u.up) {
      const nd = m.numericReward ? numDelta(state, card) : null; // 29.11 (2): Усиление числом по стоимости карты
      const bump = (effs) => (effs || []).forEach((e) => {
        if (nd && e.type === "damage") e.amount += nd.dmg * u.up;
        else if (nd && BLK.includes(e.type)) e.amount += (e.type === "blockParty" ? nd.party : nd.block) * u.up;
        else if (!nd && (e.type === "damage" || e.type === "block" || e.type === "blockSelf")) e.amount = plus(e.amount, u.up);
      });
      bump(card.effects); if (card.alt) bump(card.alt.effects);
      // правки 29.11: карта Силы/Стойкости без урона и брони — Сила/Стойкость ×2 за каждое Усиление (Фокус +2 → +4)
      if (!hasDB(card)) (card.effects || []).forEach((e) => { if (e.type === "str" || e.type === "tough") e.amount *= Math.pow(2, u.up); });
    }
    if (u.cheaper) card.cost = Math.max(0, card.cost - u.cheaper);
    if (u.draw) card.upDraw = u.draw;
    if (u.inspire) card.upInspire = u.inspire;
    if (u.feed) card.upFeed = u.feed;
    if (u.armorbreak) card.armorBreak = true;
    if (u.retain) card.retain = true;
    if (u.innate) card.innate = true;
    if (u.sharp) card.sharpPerm = u.sharp;
    if (u.freemerge) card.freeMerge = true;
    if (u.killenergy) card.upKillEnergy = u.killenergy;
    if (u.echo) { card.echo = true; card.echoCost = 3; } // правки 26.11: «Кровавое эхо» — возврат стоит 3 ХП
    if (u.fury) { (card.effects || []).forEach((e) => { if (e.type === "damage") e.amount *= 2; }); card.ex = true; } // «Вспышка»: урон ×2, но Exhaust
    if (u.guardup) card.upBlock = 4 * u.guardup; // «Щиток» (04.12: +3 → +4)
    if (u.bigguard) card.upBlock = (card.upBlock || 0) + 8 * u.bigguard; // 04.12: «Мощный щит»
    if (u.awaken && state.config.cards[u.awaken]) card.evolve = u.awaken;
    if (u.ignorecover) card.ignoreCover = true;
    if (u.generous) card.generous = true;
    if (u.capup) card.capUp = u.capup; // 28.11: «Размах» — кап мерджа (число, не счётчик)
    if (u.extra) card.extraDmg = (card.extraDmg || 0) + 2 * u.extra; // 28.11 → 29.11: «Чистый урон»
    if (u.permerge) card.perMerge = 2 * u.permerge; // правки 29.11: +2 за мердж пати в этот ход
    if (u.perskill) card.skillTough = 2 * u.perskill; //   05.12: +2 Стойкости на ход за скилл пати в этот ход (js/wide5.js)
    if (u.perdraw) card.perDraw = 3 * u.perdraw;    //   +3 за карту, взятую сверх обычного добора (05.12: не выпадает)
    if (u.wipe) { card.mfx = []; card.fxPool = []; card.mfxPool = []; card.cleanMerge = true; } // 08.12: Часовня забвения — все эффекты мерджа сняты
    if (u.cleanmerge) { card.mfx = (card.mfx || []).filter((f) => !f.neg); card.cleanMerge = true; } // 05.12: «Чистый мердж»
    if (u.multimerge) card.multiMerge = true;       //   «Безлимитный мердж»
    if (u.cleanse) card.upCleanse = true;
    if (u.drawfree) card.drawFree = true;
    if (u.mfx && u.mfx.length && BP.Wide) BP.Wide.addFx(state, card, u.mfx); // wide-range: эффекты мерджа из наград
    card.ups = clone(u);
    card.upgraded = Object.keys(u).length > 0;
    card.text = BP.Cards.text(card);
    if (u.gift && u.gift.length) BP.Gifts.addPerm(card, u.gift); // пересобирает текст сам
    return card;
  }

  function build(state, hero, spec, makeCard) {
    const card = makeCard(state, spec.id, spec.weapon);
    card.spec = spec.uid;
    if (spec.evo) BP.MForge.buildEvo(card, spec.evo); // эволюция из мердж-кузни
    return apply(state, card, spec.ups);
  }

  // Готовые карты колоды забега — для окна «Колода» вне боя и экранов наград (считает хост)
  function refreshView(state) {
    const mk = BP.Engine && BP.Engine.makeCard;
    if (!mk) return;
    state.heroes.forEach((h) => {
      h.runCards = (state.run.decks[h.id] || []).map((sp) => Object.assign(build(state, h, sp, mk), { owner: h.id }));
    });
  }

  // ---------- Что можно улучшить ----------
  const BLK = ["block", "blockSelf", "blockParty"];
  const hasDB = (c) => (c.effects || []).concat(c.alt ? c.alt.effects : []).some((e) => ["damage", "block", "blockSelf", "blockParty"].includes(e.type));
  // правки 29.11 (2): сколько даёт одно «Усиление» числом (meta.numUp по стоимости карты из конфига, 3+ = последняя ячейка)
  function numDelta(state, c) {
    const T = M(state).numUp || {}, cd = state.config.cards[c.id] || c, i = Math.min(3, Math.max(0, cd.cost || 0));
    const d = (c.effects || []).find((e) => e.type === "damage"), at = (k) => ((T[k] || [])[i] || 0);
    const dmg = !d ? 0 : c.attack === "aoe" ? at("aoe") : (d.hits || 1) > 1 ? at("multi") : at("single");
    return { dmg, block: at("block"), party: Math.max(1, Math.floor(at("block") / 2)), hits: d ? d.hits || 1 : 1 };
  }
  function numText(state, c) {
    const n = numDelta(state, c), out = [];
    if ((c.effects || []).some((e) => e.type === "damage")) out.push(`+${n.dmg} урона${n.hits > 1 ? " каждым ударом" : ""}`);
    if ((c.effects || []).some((e) => e.type === "block" || e.type === "blockSelf")) out.push(`+${n.block} брони`);
    if ((c.effects || []).some((e) => e.type === "blockParty")) out.push(`+${n.party} брони всем`);
    return out.join(", ") || "Сила ×2";
  }
  const hasDmg = (c) => (c.effects || []).some((e) => e.type === "damage");

  // Кап мерджа карты (плашка mergeFx с do.flat): число или null
  function capFlat(c) { const f = (c.mfx || []).find((x) => x.do && x.do.flat !== undefined); return f ? Math.max(f.do.flat, c.capUp || 0) : null; }
  const capValue = (state, kind) => (M(state).capByKind || {})[kind] || 4;

  // Подходит ли улучшение id готовой карте c (spec — её описание)
  function fits(state, id, c, spec) {
    const m = M(state), u = spec.ups || {};
    if ((state.config.cards[c.id] || {}).noUps) return false; // 04.12: карта без улучшений (доска «Пулы карт»)
    if (!m.multiUpgrade && Object.keys(u).length) return false;
    switch (id) {
      case "up": return hasDB(c) || (c.effects || []).some((e) => e.type === "str" || e.type === "tough");
      case "gift": return !(BP.Wide && BP.Wide.on(state)) && giftOptions(state, c).length > 0; // wide-range: даров нет
      case "draw": case "inspire": case "killenergy": case "echo": return !u[id] && (id === "inspire" || id === "killenergy" ? hasDmg(c) : true);
      case "feed": case "freemerge": case "generous": return !u[id] && !!c.gift;
      case "armorbreak": return hasDmg(c) && !c.armorBreak;
      case "fury": return hasDmg(c) && !u.fury && !c.power && !c.ex; // правки 26.11
      case "guardup": return !u.guardup && !c.power;
      case "bigguard": return !u.bigguard && !c.power;
      case "cheaper": return c.cost > 0;
      case "retain": return !c.retain;
      case "innate": { // wide-range: не больше meta.innateMax Innate-карт в колоде героя
        const h = state.heroes.find((x) => x.id === c.owner), n = h ? (h.runCards || []).filter((x) => x.innate).length : 0;
        return !c.innate && n < (m.innateMax || 99);
      }
      case "sharp": return hasDmg(c) && !!c.weapon && !c.alwaysCrit && (state.config.weapons[c.weapon] || {}).critEvery > (c.sharpPerm || 0) + 1;
      case "awaken": return !c.evolve && hasDmg(c) && evolutions(state, c).length > 0;
      case "ignorecover": return c.attack === "melee" && !c.ignoreCover && hasDmg(c);
      case "capup": return !!(state.config.tests.merge || {}).multiDonor && !u.capup && capFlat(c) !== null && capFlat(c) < 4; // есть плашка «максимум +N» меньше +4 (29.11: только при нескольких донорах)
      case "permerge": case "perdraw": return !u[id] && hasDmg(c) && !c.power;
      case "perskill": return !u[id] && !c.power && !c.unplayable; // 05.12: Стойкость — любой карте
      case "cleanmerge": return !u[id] && (c.mfx || []).some((f) => f.neg);
      case "multimerge": return !(state.config.tests.merge || {}).multiDonor && !(state.config.tests.merge || {}).simple && !u.multimerge && !!BP.Wide && BP.Wide.mergeable(c);
      case "extra": return hasDmg(c) && !c.power;
      case "cleanse": return !u.cleanse && !hasDmg(c) && !c.power && !c.unplayable;
      case "drawfree": return !u.drawfree && c.cost > 0 && !c.innate;
      case "mfx": return !!BP.Wide && BP.Wide.rewardFx(state, c).length > 0;
      case "bone": return !u.bone && !c.bone && hasDmg(c) && !c.power;
    }
    return false;
  }

  // Дары, которые можно положить карте навсегда (без повторов уже имеющихся постоянных)
  function giftOptions(state, c) {
    const have = new Set((c.ups && c.ups.gift) || []);
    return Object.keys(state.config.gifts || {}).filter((g) => !have.has(g) && g !== "taunt" && BP.Gifts.applicable(g, c));
  }

  // Эволюции оружия карты (для «Пробуждения»)
  function evolutions(state, c) {
    const cfg = state.config, w = c.weapon && cfg.weapons[c.weapon];
    if (!w) return [];
    return [...new Set(Object.keys(w.cards).map((id) => (cfg.cards[id] || {}).evolve).filter((e) => e && cfg.cards[e]))];
  }

  // ---------- Награды ----------
  // Псевдорандом «ведром» (wide-range, 24.11): в ведре каждый вариант лежит w раз; вытянутое из ведра уходит.
  // Пока ведро полное — шансы как по весам; когда частое уже вытянуто, остаток тянется без процентов, поэтому
  // редкое гарантированно выпадет за один цикл ведра. Ведро пустое (или в нём нет подходящего) — наполняется заново.
  function bag(state, key, items) {
    if (!items.length) return null;
    const bags = state.run.bags || (state.run.bags = {}), ok = new Set(items.map((x) => x.id));
    let b = (bags[key] || []).filter((id) => ok.has(id));
    if (!b.length) { b = []; items.forEach((x) => { for (let i = 0; i < Math.max(1, Math.round(x.w)); i++) b.push(x.id); }); }
    const k = Math.floor(Math.random() * b.length), id = b[k];
    b.splice(k, 1);
    bags[key] = (bags[key] || []).filter((x) => !ok.has(x)).concat(b);
    return id;
  }

  // Случайный эффект мерджа по весам [{id, w}]
  function weighted(list) {
    const sum = list.reduce((a, x) => a + x.w, 0);
    let r = Math.random() * sum;
    for (const x of list) { r -= x.w; if (r < 0) return x.id; }
    return list.length ? list[list.length - 1].id : null;
  }

  function rollTier(weights) {
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < 3; i++) { r -= weights[i]; if (r < 0) return TIERS[i]; }
    return "common";
  }

  // правки 30.11: новая карта — всегда из пула героя (отдельной «копии со всеми улучшениями» больше нет).
  //   Карта, которая уже есть в колоде, может выпасть ещё раз, но не больше meta.maxCopies (2) штук в колоде.
  //   Новая или уже имеющаяся — решает «ведро» meta.cardBag { fresh: 4, owned: 1 }: на 4 новые карты одна может быть
  //   из тех, что уже есть (если такая подходит), и не чаще. Редкость и подкрутки (защита, карты с мерджем) — как раньше.
  function cardOffer(state, hid, kind) {
    const m = M(state), rw = m.rewards[kind] || m.rewards.fight, deck = state.run.decks[hid];
    const early = state.run.fights < (m.dupeFrom || 1); // в первых боях — без повторов
    const have = {}; deck.forEach((sp) => (have[sp.id] = (have[sp.id] || 0) + 1));
    const maxC = m.maxCopies || 2, cb = m.cardBag || { fresh: 4, owned: 1 };
    const all0 = pool(state, hid).filter((c) => (have[c] || 0) < maxC);
    const fresh = all0.filter((c) => !have[c]), owned = early ? [] : all0.filter((c) => have[c]);
    let want = owned.length && fresh.length ? bag(state, "cardslot:" + hid, [{ id: "fresh", w: cb.fresh }, { id: "owned", w: cb.owned }]) : owned.length ? "owned" : "fresh";
    const all = want === "owned" ? owned : fresh.length ? fresh : all0;
    if (!all.length) return null;
    let tier = rollTier(rw.card || [70, 25, 5]), list = [];
    for (let i = TIERS.indexOf(tier); i >= 0 && !list.length; i--) list = all.filter((c) => rarityOf(state, c) === TIERS[i]);
    if (list.length < 2) list = list.concat(all.filter((c) => rarityOf(state, c) === "uncommon")); // бедный пул (маг) — не крутить одну карту
    if (!list.length) list = all;
    // правки 26.11: хорошая защита в наградах — если в колоде нет небазовых карт с бронёй, иногда предлагаем защиту
    const cards = state.config.cards, no = new Set(m.noReward || []);
    const isDef = (id) => (cards[id].effects || []).some((e) => /^block/.test(e.type) || e.type === "barrier");
    const defs = deck.filter((sp) => !no.has(sp.id) && cards[sp.id] && isDef(sp.id)).length;
    if (defs < 1 && Math.random() < 0.3) { const d = list.filter(isDef); if (d.length) list = d; else { const d2 = all.filter((c) => isDef(c) && rarityOf(state, c) !== "rare"); if (d2.length) list = d2; } }
    // в первых боях — чаще карты с эффектами мерджа (мердж нужен с начала забега); 06.12 (вечер): числа — meta.mfxEarly
    else if (state.run.fights < ((m.mfxEarly || {}).fights ?? 4) && Math.random() < ((m.mfxEarly || {}).chance ?? 0.6)) { const mf = list.filter((id) => (cards[id].mfx || []).length); if (mf.length) list = mf; }
    // 08.12: Шипы «зафоршены» — есть карта Шипов → с шансом meta.forceThorns слот отдаётся буст-карте Шипов (needs: "thorns")
    const hasThorns = deck.some((sp) => (cards[sp.id].effects || []).some((e) => e.type === "thorns"));
    if (hasThorns && Math.random() < (m.forceThorns || 0)) { const th = all.filter((id) => cards[id].needs === "thorns"); if (th.length) list = th; }
    const cid = rand(list);
    return { type: "card", card: cid, rarity: rarityOf(state, cid), owned: !!have[cid] };
  }

  // Улучшение заданной редкости для героя hid. used — уже предложенные id (без повторов в одной награде)
  // 02.12: «Эффект мерджа» больше не тянется из ведра улучшений — отдельный шанс по редкости слота (meta.mfxChance):
  //   обычный слот 30%, средний 15%, редкий 0%. Выпал — случайная подходящая карта героя получает эффект мерджа
  function mfxOffer(state, hid, tier, used) {
    const m = M(state), h = state.heroes.find((x) => x.id === hid), ch = (m.mfxChance || {})[tier] || 0;
    if (used.has("mfx") || !(Math.random() < ch) || !BP.Wide) return null;
    const cand = shuffle(h.runCards.slice()).find((c) => fits(state, "mfx", c, specOf(state, hid, c.spec)));
    if (!cand) return null;
    used.add("mfx");
    return { type: "up", up: "mfx", spec: cand.spec, rarity: tier, mfx: pickFx(state, cand) };
  }
  // свой пул карты приоритетнее общего — с шансом meta.ownPoolChance тянем из своего, иначе из общего (у каждого пула своё ведро)
  function pickFx(state, cand) {
    const all = BP.Wide.rewardFx(state, cand), own = all.filter((x) => x.own), gen = all.filter((x) => !x.own);
    const useOwn = own.length && (!gen.length || Math.random() < (M(state).ownPoolChance ?? 0.7));
    return bag(state, "mfx:" + cand.id + (useOwn ? ":own" : ":gen"), useOwn ? own : gen);
  }

  // 04.12: upgrades.*.wc — на какие карты по БАЗОВОЙ стоимости 0 / 1 / 2 / 3+ выпадает (пусто или 0 — нет). Нет wc — на любые
  function wcOk(state, u, c) {
    if (!u.wc) return true;
    const v = u.wc[Math.min(3, (state.config.cards[c.id] || c).cost || 0)];
    return !!v;
  }

  function upOffer(state, hid, tier, used, kind) {
    const mo = mfxOffer(state, hid, tier, used); if (mo) return mo;
    const m = M(state), h = state.heroes.find((x) => x.id === hid);
    // улучшения герою — не больше одного в награде и реже карточных (иначе вытесняют интересные улучшения карт)
    const heroUsed = [...used].some((id) => (m.upgrades[id] || {}).on === "hero");
    const ids0 = shuffle(Object.keys(m.upgrades).filter((id) => {
      const u = m.upgrades[id];
      if ((u.tier !== tier && !(u.tiers || []).includes(tier)) || used.has(id)) return false; // 28.11: tiers — улучшение в нескольких редкостях
      if (id === "mfx" && M(state).mfxChance) return false; // 02.12: эффект мерджа — отдельным шансом (mfxOffer), не из ведра
      if (u.gen === false) return false; // 04.12: не в общем пуле (доска «Пулы карт»)
      if (u.needBlood && state.run.bloodOwner !== hid) return false; // 05.12: только владельцу Крови
      if (u.on === "hero" && (heroUsed || Math.random() < 0.5)) return false;
      if (u.needBuild && !(((state.run.sb || {})[hid] === u.needBuild) && sbOn(state))) return false; // 30.11: только взявшему статусный билд
      if (u.treasureOnly) return kind === "treasure" && !state.run.relics[id];
      if (u.eliteOnly) return (kind === "elite" || kind === "treasure") && !state.run.relics[id];
      return true;
    }));
    // wide-range: вид улучшения тянется из «ведра» (псевдорандом): редкое (w меньше) гарантированно выпадет за цикл ведра
    const okIds = ids0.filter((id) => { const u = m.upgrades[id]; return u.on !== "card" || h.runCards.some((c) => fits(state, id, c, specOf(state, hid, c.spec)) && wcOk(state, u, c)); });
    const first = okIds.length ? bag(state, "up:" + hid + ":" + tier, okIds.map((id) => ({ id, w: m.upgrades[id].w || 2 }))) : null;
    const ids = first ? [first].concat(ids0.filter((id) => id !== first)) : ids0;
    for (const id of ids) {
      const u = m.upgrades[id];
      if (u.on === "hero" || u.on === "party") { used.add(id); return { type: "up", up: id, rarity: tier }; }
      const fitting = shuffle(h.runCards.slice()).filter((c) => fits(state, id, c, specOf(state, hid, c.spec)) && wcOk(state, u, c) && (id !== "capup" || capFlat(c) < capValue(state, kind)));
      // Innate — чаще на Power (их хочется иметь с начала боя)
      const cand = id === "innate" && Math.random() < 0.7 ? fitting.find((c) => c.power) || fitting[0] : fitting[0];
      if (!cand) continue;
      const o = { type: "up", up: id, spec: cand.spec, rarity: tier };
      if (id === "gift") o.gift = rand(giftOptions(state, cand));
      if (id === "awaken") o.evo = rand(evolutions(state, cand));
      if (id === "capup") o.cap = capValue(state, kind);
      if (id === "mfx") o.mfx = pickFx(state, cand); // старый режим (без meta.mfxChance)
      used.add(id);
      return o;
    }
    return tier === "common" ? null : upOffer(state, hid, TIERS[TIERS.indexOf(tier) - 1], used, kind);
  }

  // ---------- Статусные билды (правки 30.11, tests.statusBuilds) ----------
  const sbOn = (state) => !!((state.config.tests || {}).statusBuilds || {}).enabled;
  // Кому после этого боя предложить карты статусного билда: один случайный герой, которому ещё не предлагали
  function sbHero(state) {
    if (!sbOn(state)) return null; // 04.12: тест удалён вместе с Костями — tests.statusBuilds в конфиге больше нет
    const t = state.config.tests.statusBuilds, i = (t.offerAfter || []).indexOf(state.run.fights);
    if (i < 0) return null;
    const got = state.run.sbOffered || (state.run.sbOffered = {}), left = state.heroes.filter((h) => h.alive !== false && !got[h.id]);
    if (!left.length) return null;
    const h = rand(left); got[h.id] = true;
    return h.id;
  }

  // Награда для всех героев. kind: fight | elite | treasure
  function makeReward(state, kind) {
    refreshView(state);
    const m = M(state), rw = m.rewards[kind] || m.rewards.fight, offers = {};
    // «На всю пати» — только в сокровище и только одному случайному герою
    const relicHero = kind === "treasure" || kind === "elite" ? rand(state.heroes).id : null;
    const sbH = sbHero(state), sbCards = (((state.config.tests || {}).statusBuilds || {}).cards || []).filter((c) => state.config.cards[c]);
    state._claim = {}; // 06.12: ничьи общие билды в этой выдаче — одному герою
    shuffle(state.heroes.slice()).forEach((h) => {
      const used = new Set(), co = cardOffer(state, h.id, kind), own = state.run.buildOwner || {};
      if (co) sharedTags(state, co.card).forEach((t) => { if (!own[t]) state._claim[t] = h.id; });
      // 30.11: статусный билд — вместо обычной новой карты две карты билда на выбор
      const list = h.id === sbH ? sbCards.map((c) => ({ type: "card", card: c, rarity: rarityOf(state, c), sb: "bone" })) : co ? [co] : [];
      // правки 25.11: три варианта — новая карта / ОДНО улучшение (карты или героя) / пропустить (rw.ups — сколько улучшений)
      let tiers = (kind === "fight" ? ["common", "common"].map((t) => (Math.random() < (rw.uncommonChance || 0) ? "uncommon" : t)) : ["rare", "uncommon"]).slice(0, rw.ups || 1);
      if (h.id !== relicHero) used.add("partymerge");
      if (m.numericReward) used.add("up"); // 29.11 (2): Усиление — отдельной третьей наградой
      tiers.forEach((t) => { const o = upOffer(state, h.id, t, used, kind); if (o) list.push(o); });
      if (m.numericReward) { const o = numOffer(state, h); if (o) list.push(o); }
      list.forEach((o) => (o.preview = preview(state, h, o)));
      offers[h.id] = list;
    });
    delete state._claim;
    state.reward = { id: state.seq++, kind, offers, picks: {} };
  }

  // Третья награда (29.11 (2)): «Усиление» числом случайной карты колоды с уроном или бронёй
  function numOffer(state, h) {
    const cand = (h.runCards || []).filter((c) => { const sp = specOf(state, h.id, c.spec); return sp && hasDB(c) && fits(state, "up", c, sp); });
    if (!cand.length) return null;
    const c = rand(cand);
    return { type: "up", up: "up", spec: c.spec, rarity: "common", num: true, numText: numText(state, c) };
  }

  function specOf(state, hid, uid) { return (state.run.decks[hid] || []).find((s) => s.uid === uid); }

  // Как будет выглядеть карта после выбора (для экрана наград): готовая карта JSON
  function preview(state, hero, o) {
    const mk = BP.Engine.makeCard;
    if (o.type === "card") return Object.assign(apply(state, mk(state, o.card, weaponOf(state.config, heroCfg(state, hero.id), o.card)), {}), { owner: hero.id });
    const sp = o.spec && specOf(state, hero.id, o.spec);
    if (!sp) return null;
    if (o.type === "dupe") return Object.assign(build(state, hero, sp, mk), { owner: hero.id });
    const after = clone(sp);
    addUp(after.ups, o);
    return Object.assign(build(state, hero, after, mk), { owner: hero.id, before: build(state, hero, sp, mk).text });
  }

  function addUp(ups, o) {
    if (o.up === "gift") ups.gift = (ups.gift || []).concat(o.gift);
    else if (o.up === "mfx") ups.mfx = (ups.mfx || []).concat(o.mfx);
    else if (o.up === "awaken") ups.awaken = o.evo;
    else if (o.up === "capup") ups.capup = Math.max(ups.capup || 0, o.cap || 4);
    else ups[o.up] = (ups[o.up] || 0) + 1;
  }

  // Выдать выбранное
  function grant(state, hero, o) {
    const deck = state.run.decks[hero.id];
    if (o.type === "card") {
      deck.push(newSpec(state, hero.id, o.card));
      const own = state.run.buildOwner || (state.run.buildOwner = {}); // 06.12: владелец общего билда
      sharedTags(state, o.card).forEach((t) => { if (!own[t]) own[t] = hero.id; });
      if (own.blood && !state.run.bloodOwner) state.run.bloodOwner = own.blood; // 05.12: владелец Крови (bloodOnly, Жажда крови)
      if (o.sb) (state.run.sb || (state.run.sb = {}))[hero.id] = o.sb; // 30.11: герой взял статусный билд — открываются его улучшения
      return `новая карта «${state.config.cards[o.card].name}»`;
    }
    if (o.type === "dupe") { const sp = specOf(state, hero.id, o.spec); if (!sp) return ""; const cp = clone(sp); cp.uid = "d" + state.seq++; deck.push(cp); return `копия «${state.config.cards[sp.id].name}»`; }
    const u = M(state).upgrades[o.up];
    if (u.on === "hero") {
      const p = hero.perm;
      if (o.up === "maxhp") { p.maxHp += 8; hero.maxHp += 8; hero.hp += 8; }
      if (o.up === "bloodlust") p.bloodLess = (p.bloodLess || 0) + 5; // 05.12: порог Крови −5
      if (o.up === "startblock") { p.startBlock += 8; hero.startBlockMax += 8; } // 04.12: 8 брони в начале боя
      // правки 26.11 (риск / награда): +2 навсегда, но −8 макс. ХП
      if (o.up === "strength" || o.up === "fortitude") { hero.maxHp = Math.max(10, hero.maxHp - 8); p.maxHp -= 8; hero.hp = Math.min(hero.hp, hero.maxHp); }
      if (o.up === "strength") p.dmg += 2;
      if (o.up === "fortitude") p.block += 2;
      return `${u.name}`;
    }
    if (u.on === "party") { state.run.relics[o.up] = true; return `${u.name} (всей пати)`; }
    const sp = specOf(state, hero.id, o.spec);
    if (!sp) return "";
    addUp(sp.ups, o);
    return `${u.name} → «${state.config.cards[sp.id].name}»`;
  }

  // Выбор награды героем: idx = номер варианта или -1 (пропуск)
  function pick(state, hero, idx) {
    const rw = state.reward;
    if (!rw) return "Нет награды";
    if (rw.picks[hero.id] !== undefined) return "Уже выбрано";
    const list = rw.offers[hero.id] || [];
    if (idx !== -1 && !list[idx]) return "Нет такого варианта";
    rw.picks[hero.id] = { idx, text: idx === -1 ? "пропустил" : grant(state, hero, list[idx]) };
    BP.Engine.log(state, hero.name, `награда: ${rw.picks[hero.id].text}`);
    refreshView(state);
    return null;
  }

  // ---------- Кузница: усилить одну карту или удалить одну (или пропустить) ----------
  function forge(state, hero, uid, op) {
    const fg = state.forge, deck = state.run.decks[hero.id];
    if (!fg) return "Не кузница";
    if (fg.done[hero.id]) return "Уже сделано";
    if (op === "skip") { fg.done[hero.id] = "пропустил"; return null; }
    const sp = specOf(state, hero.id, uid), c = sp && hero.runCards.find((x) => x.spec === uid);
    if (!sp || !c) return "Нет такой карты";
    if (op === "remove") {
      if (deck.length <= (M(state).minDeck || 0)) return `В колоде должно остаться не меньше ${M(state).minDeck} карт`;
      state.run.decks[hero.id] = deck.filter((s) => s !== sp);
      fg.done[hero.id] = `удалил «${c.name}»`;
    } else if (op === "up") {
      if (!fits(state, "up", c, sp)) return "Эту карту нельзя усилить";
      sp.ups.up = (sp.ups.up || 0) + 1;
      fg.done[hero.id] = `усилил «${c.name}»`;
    } else return "Неизвестно";
    BP.Engine.log(state, hero.name, `кузница: ${fg.done[hero.id]}`);
    refreshView(state);
    return null;
  }

  // Можно ли усилить карту в кузнице (для UI)
  const canForgeUp = (state, hero, c) => { const sp = specOf(state, hero.id, c.spec); return !!sp && fits(state, "up", c, sp); };

  // ---------- Костёр ----------
  function camp(state) {
    const k = M(state).campHeal || 0.3, out = [];
    state.heroes.forEach((h) => {
      const heal = up(h.maxHp * k);
      if (!h.alive) { h.alive = true; h.hp = 0; }
      const before = h.hp;
      h.hp = Math.min(h.maxHp, h.hp + heal);
      out.push({ hero: h.id, healed: h.hp - before });
    });
    state.campResult = out;
    BP.Engine.log(state, "Пати", "отдохнула у костра", { detail: out.map((o) => `${state.heroes.find((h) => h.id === o.hero).name} +${o.healed} ХП`).join(", ") });
  }

  // Подписи для UI
  function offerTitle(state, o) {
    if (o.type === "card") return "Новая карта";
    if (o.type === "dupe") return "Копия карты";
    const u = M(state).upgrades[o.up];
    if (o.up === "mfx") { const f = (state.config.mergeFx || {})[o.mfx] || {}; return `${BP.CardFx ? BP.CardFx.mfxItem(f).icon : "✦"} Эффект мерджа`; }
    return `${u.icon} ${u.name}${o.up === "gift" ? ": " + ((state.config.gifts[o.gift] || {}).name || o.gift) : ""}`;
  }
  function offerText(state, o) {
    if (o.type === "card") return "карта добавится в колоду";
    if (o.type === "dupe") return "ещё одна такая же карта (со всеми её улучшениями)";
    const u = M(state).upgrades[o.up];
    if (o.up === "up" && o.numText) return o.numText;
    if (o.up === "up") return M(state).upgradeMode === "flat" ? `+${M(state).upFlat} урона или брони` : `+${Math.round(M(state).upPercent * 100)}% урона или брони`;
    if (o.up === "gift") return `постоянный дар «${(state.config.gifts[o.gift] || {}).name}»: ${(state.config.gifts[o.gift] || {}).text}`;
    if (o.up === "capup") return `мердж в эту карту даёт до +${o.cap || 4} урона`;
    if (o.up === "awaken") return `эволюционирует в «${(state.config.cards[o.evo] || {}).name}»`;
    if (o.up === "mfx") { const f = (state.config.mergeFx || {})[o.mfx] || {}; return `Мердж: ${String(f.text || o.mfx).replace(/^Мердж:\s*/, "")}`; }
    return u.text + (u.risk ? `, ${u.risk}` : ""); // 27.11: коротко — «урон карты ×2, Экзост»
  }

  return { upOffer, grant, fits, numDelta, numText, isOn, createRun, build, apply, refreshView, makeReward, pick, forge, canForgeUp, camp, offerTitle, offerText, specOf, pool, rarityOf, TIERS };
})();
