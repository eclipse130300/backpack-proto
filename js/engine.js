// Правила боя. Всё состояние — простой JSON (его хост рассылает игрокам).
// Хост — единственный, кто меняет состояние: applyAction / enemyStep.
window.BP = window.BP || {};

BP.Engine = (function () {
  const C = () => BP.Cards;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---------- Создание забега ----------
  function createRun(config, players) {
    const state = {
      config: clone(config), phase: "lobby", seq: 1, turn: 0, fightIndex: 0,
      players: players || {}, heroes: [], enemies: [], log: [], fightLog: [],
      pool: null, shared: null, turnStats: null, fightStats: null,
      actingEnemy: null, actingTargets: [], enemyQueue: [], banner: null, summary: null, fx: [], fxSeq: 0,
    };
    state.config.heroes.forEach((hc) => {
      state.heroes.push({
        id: hc.id, name: hc.name, owner: null, alive: true,
        hp: hc.hp, maxHp: hc.hp, startBlockMax: hc.startBlock || 0, startBlock: 0, block: 0,
        energy: 0, bonusEnergy: 0, debuffs: [], hand: [], draw: [], discard: [], crit: {},
        weapons: (hc.weapons || []).map((w) => (state.config.weapons[w] || {}).name || w),
        stats: null,
      });
    });
    // beta-meta: колоды забега, улучшения и карта похода (js/meta.js, js/runmap.js)
    if (state.config.meta) { BP.Meta.createRun(state); state.run.map = BP.RunMap.generate(state.config); }
    return state;
  }

  const vectorAoe = (state) => !!(state.config.tests.vectorAoe && state.config.tests.vectorAoe.enabled);
  function makeCard(state, cardId, weapon) {
    const src = state.config.cards[cardId];
    if (!src) throw new Error("Нет карты в конфиге: " + cardId);
    const card = clone(src);
    card.uid = "c" + state.seq++;
    card.id = cardId;
    card.effects = card.effects || [];
    if (weapon) { card.weapon = weapon; card.weaponName = state.config.weapons[weapon].name; }
    if (card.area === "shape") {
      // У массовки своя фигура (fixedShape). merge-7: tests.vectorAoe — фигура поворачивается за курсором, иначе неподвижна
      if (card.fixedShape) { card.shape = card.fixedShape; card.fixed = !vectorAoe(state); }
      const sh = (state.config.shapes || {})[card.shape]; card.shapeName = sh ? sh.name : card.shape; card.shapeSteps = sh ? sh.steps : [[]];
    }
    if (BP.Wide) BP.Wide.initCard(state, card); // wide-range: эффекты мерджа, Power (js/wide.js)
    card.text = C().text(card);
    return card;
  }

  // ---------- События для анимаций (цифры урона, шейк) ----------
  function fx(state, ev) {
    ev.id = ++state.fxSeq;
    state.fx.push(ev);
    if (state.fx.length > 40) state.fx.shift();
  }

  // ---------- Лог ----------
  function log(state, who, what, extra) {
    const entry = Object.assign({ fight: state.fightIndex + 1, turn: state.turn, who, what, time: new Date().toISOString().slice(11, 19) }, extra || {});
    state.log.push(entry);
    if (state.log.length > 2000) state.log.shift();
  }

  // ---------- Бой ----------
  // enc — бой: объект (beta-meta, js/runmap.js) или номер в config.encounters (старый режим)
  function startFight(state, encOrIndex) {
    const cfg = state.config, enc = typeof encOrIndex === "number" ? cfg.encounters[encOrIndex] : encOrIndex;
    state.fightIndex = typeof encOrIndex === "number" ? encOrIndex : (state.enc ? state.fightIndex + 1 : 0);
    state.enc = enc; state.turn = 0; state.phase = "players"; state.inspire = 0;
    state.enemies = []; state.stagCount = {}; state.focusHero = null;
    state.enemies = enc.enemies.map((ec) => { const e = makeEnemy(state, ec.type, ec.col, ec.row); return e; });
    if (BP.Minions) BP.Minions.setup(state); // Wide Range 2.0: вожак и миньоны, Ярость последнего (js/minions.js)
    BP.Reinforce.setup(state, enc); // подкрепления (tests.reinforcements) — js/reinforce.js
    state.heroes.forEach((h, i) => {
      const hc = cfg.heroes[i];
      if (!h.alive) { h.alive = true; h.hp = Math.max(1, cfg.rules.reviveHp || 10); }
      if (!cfg.rules.hpCarriesOver) h.hp = h.maxHp;
      h.startBlock = h.startBlockMax; h.block = 0; h.debuffs = []; h.bonusEnergy = 0;
      const pm = h.perm || {}; // beta-meta: Сила / Стойкость навсегда
      h.crit = {}; h.dmgBuff = pm.dmg || 0; h.blockBuff = pm.block || 0; h.miss = 0; h.out = false; h.disableNext = false; // card-mechanics-1 (js/mech.js)
      (hc.weapons || []).forEach((w) => { if (cfg.weapons[w] && cfg.weapons[w].critEvery > 0) h.crit[w] = { every: cfg.weapons[w].critEvery, count: 0 }; });
      h.stats = { cards: 0, energy: 0, damage: 0, blockGiven: 0, merges: 0, taken: 0 };
      if (BP.Wide && BP.Wide.on(state)) BP.Wide.fightStart(state, h); // статусы wide-range, стартовая броня (tests.startBlock)
    });
    BP.Deck.buildFight(state, makeCard); // колоды героев (и общая) — js/deck.js
    state.fightStats = { collisions: 0, turns: 0, crits: 0, aoeBest: 0 };
    state.summary = null; state.choice = null; state.offers = {};
    log(state, "—", `Бой ${state.fightIndex + 1}: ${enc.name}`);
    startPlayerTurn(state);
  }

  function makeEnemy0(state, type, col, row) {
    const ed = state.config.enemies[type], k = (state.enc && state.enc.hpMult) || 1; // beta-meta: ХП и броня растут по этажам
    const hp = Math.max(1, Math.round(ed.hp * k)), dk = (state.enc && state.enc.dmgMult) || 1;
    const actions = clone(ed.actions);
    // Wide Range 2.0: rules.soloMult — удары по ОДНОМУ герою (без targets > 1) сильнее (угроза по одной цели)
    const sk = state.config.rules.soloMult || 1;
    actions.forEach((a) => { if (a.damage) a.damage = Math.max(1, Math.round(a.damage * dk * ((a.targets || 1) > 1 ? 1 : sk))); });
    const armor = Math.round((ed.armor || 0) * k);
    return { uid: "e" + state.seq++, type, name: ed.name, hp, maxHp: hp, block: 0, armor, maxArmor: armor, // броня — js/mech.js
      col, row, actions, actionIndex: 0, intent: null, lastAct: -1,
      stunned: false, pushedThisTurn: false, vuln: false, skip: false, alive: true, str: 0 };
  }
  // правки 26.11: пассивки врагов (js/foes2.js)
  const makeEnemy = (state, type, col, row) => { const e = makeEnemy0(state, type, col, row); if (BP.Foes2) BP.Foes2.init(state, e, state.config.enemies[type]); return e; };

  // Подкрепления вышли на поле: враги + намерения + лог
  function arrive(state, list, silent) {
    list.forEach((e) => { state.enemies.push(e); computeIntent(state, e); if (BP.Wide2) BP.Wide2.onMove(state, e); }); // ловушка на клетке (js/wide2.js)
    if (list.length && !silent) log(state, "—", `Подкрепление: ${list.map((e) => e.name).join(", ")}`);
  }
  const maker = (state) => (type, col, row) => makeEnemy(state, type, col, row);

  function drawCards(state, hero, n) { BP.Deck.draw(state, hero, n); }

  function aliveHeroes(state) { return state.heroes.filter((h) => h.alive); }

  function pickTargets(state, enemy, count) {
    const alive = aliveHeroes(state);
    if (!alive.length) return [];
    const idx = (h) => state.heroes.indexOf(h);
    let primary;
    const mode = state.config.tests.enemyTargeting, focus = mode === "C" && alive.find((h) => h.id === state.focusHero);
    if (mode === "B") {
      primary = alive[Math.floor(Math.random() * alive.length)];
    } else if (focus && Math.random() < (state.config.tests.focusChance || 0.45)) {
      primary = focus; // правки 26.11: фокус — часть врагов бьёт «жертву» хода
    } else {
      const want = Math.min(2, Math.floor(enemy.col / (state.config.rules.cols / 3)));
      primary = alive.slice().sort((a, b) => Math.abs(idx(a) - want) - Math.abs(idx(b) - want))[0];
    }
    const rest = alive.filter((h) => h !== primary).sort((a, b) => Math.abs(idx(a) - idx(primary)) - Math.abs(idx(b) - idx(primary)));
    return [primary].concat(rest).slice(0, count).map((h) => h.id);
  }

  function isMeleeEnemy(state, e) { return !!(state.config.enemies[e.type] || {}).melee; }

  function computeIntent(state, e) {
    if (e.stunned) { e.intent = { type: "stunned" }; return; }
    if (e.skip) { e.intent = { type: "arriving" }; return; } // вышел посреди хода игроков — осматривается (js/mech.js)
    if (BP.Foes2 && BP.Foes2.intent(state, e)) return; // спит (js/foes2.js)
    e.intentIdx = BP.Mech.pickAction(state, e); // раненый выбирает действие с бронёй
    const a = e.actions[e.intentIdx];
    // враг-мили за чужой спиной не дотягивается до героев и ждёт
    if (a.type === "attack" && isMeleeEnemy(state, e) && !C().isExposed(state, e)) { e.intent = { type: "covered", damage: a.damage, hits: a.hits }; return; }
    const it = Object.assign({}, a);
    if (a.type === "attack" || a.type === "disable" || BP.Foes.needsTargets(a)) it.targets = pickTargets(state, e, a.targets || 1);
    BP.Foes.prepare(state, e, a, it); // Сила врага, цель защиты, удар после замаха (js/foes.js)
    e.intent = it;
  }

  function startPlayerTurn(state) {
    state.turn++;
    state.fightStats.turns = state.turn;
    state.phase = "players"; state.pool = null; state.actingEnemy = null;
    state.turnStats = { played: [], damageBy: {}, kills: 0, merges: {}, mergesTotal: 0, skills: 0, extraDraw: 0 }; // 29.11: skills / extraDraw — js/wide3.js
    { const al = aliveHeroes(state); state.focusHero = al.length ? al[Math.floor(Math.random() * al.length)].id : null; } // фокус врагов (tests.enemyTargeting "C")
    aliveHeroes(state).forEach((h) => {
      if (BP.Mech.heroTurnStart(h)) { h.energy = 0; h.bonusEnergy = 0; log(state, h.name, "выведен из игры на этот ход"); return; } // Жрец
      h.energy = state.config.rules.energy + h.bonusEnergy; h.bonusEnergy = 0;
      if (BP.Wide && BP.Wide.on(state)) { const n = BP.Wide.turnStart(state, h); if (n) log(state, h.name, n); } // Угасание
      state.startDraw = true; drawCards(state, h, state.config.rules.drawPerTurn); state.startDraw = false; // фиксированный добор, не «до N»; startDraw — для «Ловкости рук»
    });
    arrive(state, BP.Reinforce.onTurnStart(state, maker(state)));
    state.enemies.forEach((e) => { if (e.alive) { e.pushedThisTurn = false; e.vuln = false; e.deathMark = null; computeIntent(state, e); } });
    if (BP.Wide7) BP.Wide7.turnStart(state); // 08.12: благословения, Разгон, решающий ход врагов (js/wide7.js)
    if (BP.Wide2 && (state.traps || []).length) { BP.Wide2.turnTraps(state); checkFightEnd(state); } // полишинг 06.12: ловушки под врагами срабатывают в начале хода
    Object.values(state.players).forEach((p) => (p.ready = false));
  }

  // ---------- Урон ----------
  function hurtEnemy(state, e, amount, heroId, crit, src, step, noBlock, armorBreak) {
    if (!e.alive || amount <= 0) return 0;
    // блок → броня → ХП (js/mech.js). noBlock — сквозь блок и броню (эволюции), armorBreak — по броне ×2
    const ab = BP.Mech.absorb(e, amount, noBlock, armorBreak), toHp = ab.toHp, absorbed = amount - toHp;
    e.hp -= toHp;
    if (BP.Foes2) BP.Foes2.onHurt(state, e, amount, toHp, heroId); // Панцирь, Шипы, Сон, Деление (js/foes2.js)
    fx(state, { k: "enemy", uid: e.uid, col: e.col, row: e.row, amount: Math.min(toHp, e.hp + toHp), blocked: ab.blocked, armor: ab.armorHit, ab: !!armorBreak, crit: !!crit, src: src || "", step: step || 0, play: state.playSeq || 0 });
    if (heroId) {
      const h = state.heroes.find((x) => x.id === heroId);
      if (h) h.stats.damage += amount - absorbed;
      (state.turnStats.damageBy[e.uid] = state.turnStats.damageBy[e.uid] || []).includes(heroId) || state.turnStats.damageBy[e.uid].push(heroId);
    }
    if (e.alive && e.hp <= 0) {
      e.hp = 0; e.alive = false; state.turnStats.kills++;
      if (state.playKills) state.playKills.push(e.uid); // для квестов: кого убила текущая карта
      log(state, e.name, "погиб");
      if (BP.Wide2) BP.Wide2.onKill(state, e, heroId); // Кости: Метка смерти, Некромантия
      if (BP.Foes2) BP.Foes2.onDeath(state, e); // Споры
      if (BP.Wide6) BP.Wide6.onKill(state); // 06.12 (вечер): счётчик убийств боя, крит-карты дешевле
      if (BP.Minions) BP.Minions.onDeath(state, e); // Wide Range 2.0: миньоны сбегают, Ярость последнего
    }
    return amount;
  }

  function hurtHero(state, h, amount) {
    if (!h.alive || amount <= 0) return;
    let left = amount;
    const b = Math.min(h.block, left); h.block -= b; left -= b;
    const sb = Math.min(h.startBlock, left); h.startBlock -= sb; left -= sb;
    h.hp -= left; h.stats.taken += left;
    if (BP.Wide2 && left > 0) BP.Wide2.lostHp(state, h, Math.min(left, h.hp + left)); // Кровь, Пакт крови
    fx(state, { k: "hero", hero: h.id, amount: Math.min(left, h.hp + left), blocked: amount - left });
    if (h.hp <= 0) {
      h.hp = 0; h.alive = false;
      BP.Deck.discardAll(state, h, h.hand); h.hand = [];
      log(state, h.name, "пал в бою");
    }
  }

  function retarget(state, e, heroId) {
    if (!e.intent || !e.intent.targets) return false;
    if (!e.intent.targets.includes(heroId)) {
      e.intent.targets[0] = heroId;
    } else {
      e.intent.targets = [heroId].concat(e.intent.targets.filter((t) => t !== heroId));
    }
    e.intent.taunted = heroId;
    return true;
  }

  function push(state, e, dir, heroId) {
    const r = state.config.rules;
    if (e.pass && e.pass.immovable) return `${e.name} не сдвигается`; // 29.11 (2): Громила неподвижен
    const n = BP.Hex.neighbor(e.col, e.row, dir, r.cols, r.rows);
    e.pushedThisTurn = true;
    if (!n) {
      e._bump = true; // упёрся — для Тарана (js/wide3.js ram)
      if (r.collisionDamage) hurtEnemy(state, e, r.collisionDamage, heroId);
      state.fightStats.collisions++;
      return `${e.name} упёрся в край поля${r.collisionDamage ? ` (−${r.collisionDamage})` : ""}`;
    }
    const other = C().enemyAt(state, n.col, n.row);
    if (other) {
      e._bump = true;
      if (r.collisionDamage) { hurtEnemy(state, e, r.collisionDamage, heroId); hurtEnemy(state, other, r.collisionDamage, heroId); }
      state.fightStats.collisions++;
      // столкновение: оба получают стак Уязвимости до конца хода (+rules.collisionBonus урона за стак). wide-range: стаки складываются
      const vs = (x) => (x.vuln === true ? 1 : x.vuln || 0);
      if (r.collisionBonus) { e.vuln = vs(e) + 1; if (!(other.pass && other.pass.immovable)) other.vuln = vs(other) + 1; } // неподвижному бонус не идёт
      return `${e.name} столкнулся с ${other.name} (${r.collisionDamage ? `оба −${r.collisionDamage}, ` : ""}оба: Уязвимость)`;
    }
    e.col = n.col; e.row = n.row;
    BP.Reinforce.fixMarks(state); // встал на клетку подкрепления — метка сдвигается
    if (BP.Wide2) BP.Wide2.onMove(state, e); // ловушка (js/wide2.js)
    // РЕШЕНО (17.10): толчок меняет цель — враг пересчитывает её по новому коридору (провокация «Вызов» сильнее).
    // Прикрытие тоже пересчитывается у всех: вытолкнули переднего — задний мили открылся и будет бить, и наоборот.
    const before = (e.intent && e.intent.targets || []).join(",");
    state.enemies.forEach((x) => { if (x.alive) reintent(state, x, x === e); });
    const after = (e.intent && e.intent.targets || []).join(",");
    const now = after && after !== before ? `, теперь целит в ${e.intent.targets.map((id) => (state.heroes.find((h) => h.id === id) || {}).name).join(", ")}` : "";
    return `${e.name} отброшен ${BP.Hex.DIRS[dir].label}${now}`;
  }

  // Притяжение: враг заднего ряда встаёт вперёд; впереди кто-то есть — меняются местами. Цели и прикрытие пересчитываются.
  function pull(state, e) {
    if (e.row === 0) return `${e.name} уже в переднем ряду`;
    if (e.pass && e.pass.immovable) return `${e.name} не сдвигается`;
    const f = C().enemyAt(state, e.col, 0);
    if (f) f.row = 1;
    e.row = 0;
    BP.Reinforce.fixMarks(state);
    state.enemies.forEach((x) => { if (x.alive) reintent(state, x, x === e || x === f); });
    return `${e.name} притянут вперёд${f ? `, ${f.name} отступил назад` : ""}`;
  }

  // Толчок на n клеток (дар «Толчок» в карту с толчком = 2). Упёрся (край/враг) — урон столкновения и стоп, без рикошета.
  function pushN(state, e, dir, heroId, n) {
    const out = [];
    for (let i = 0; i < (n || 1) && e.alive; i++) {
      const c = e.col, r = e.row;
      out.push(push(state, e, dir, heroId));
      if (e.col === c && e.row === r) break;
    }
    return out.join("; ");
  }

  // Пересчёт намерения после того, как поле изменилось (толчок). Действие то же, меняются цели и «закрыт/открыт».
  // moved — враг сдвинулся: в режиме коридоров берёт цель по новому коридору. Провокация сохраняется.
  function reintent(state, e, moved) {
    if (e.stunned) return;
    const old = e.intent || {};
    computeIntent(state, e);
    const it = e.intent;
    if (!it.targets) return;
    if (old.taunted) { it.targets = old.targets ? old.targets.slice() : it.targets; it.taunted = old.taunted; return; }
    // режим B (случайные цели) и не сдвинутые враги — цели прежние, если были
    if (old.targets && (!moved || state.config.tests.enemyTargeting === "B")) it.targets = old.targets.slice();
  }

  // ---------- Розыгрыш карты ----------
  function payCost(state, hero, cost) {
    if (state.pool) {
      if (state.pool.amount < cost) return false;
      state.pool.amount -= cost;
    } else {
      if (hero.energy < cost) return false;
      hero.energy -= cost;
    }
    hero.stats.energy += cost;
    return true;
  }

  function canPay(state, hero, cost) {
    return (state.pool ? state.pool.amount : hero.energy) >= cost;
  }

  function playCard(state, hero, realCard, target) {
    const t = target || {};
    // merge-6: второй режим карты (Искра на фишку героя → блок), js/mech.js altView
    const card = realCard.alt && t.hero && !t.enemy ? BP.Mech.altView(realCard) : realCard;
    const err = C().checkTarget(state, hero, card, t);
    if (err) return err === "NEED_DIR" ? "Выберите направление атаки" : err;
    if (!payCost(state, hero, card.cost)) return "Не хватает энергии";
    if (BP.Wide2) BP.Wide2.spendFree(state, hero, realCard); // «Приказ полководца» (29.11 (2)): бесплатная карта потрачена
    if (BP.Wide4) BP.Wide4.afterPlay(state, hero, realCard); // 04.12: «Ловкость рук» — бесплатна только первой картой хода

    hero.hand = hero.hand.filter((c) => c.uid !== card.uid);
    state.playKills = [];
    log(state, hero.name, `сыграл «${card.name}»`, { card: card.id, cost: card.cost });
    const entry = state.log[state.log.length - 1];
    const notes = [];
    const primary = card.target === "enemy" ? state.enemies.find((e) => e.uid === t.enemy) : null;
    const tHero = (card.target === "hero" || card.target === "ally") ? state.heroes.find((x) => x.id === t.hero) : card.target === "self" ? hero : null;
    if (BP.Wide) BP.Wide.blockFirst(state, hero, card, tHero, notes); // эффект мерджа «броня до удара»

    // дар «Толчок» в массовку: сначала толкаем врага в клетке прицела, потом бьёт массовка (по исходной зоне)
    if (card.target === "cell" && C().has(card, "push") && t.dir !== undefined && t.dir !== null) {
      const pe = C().enemyAt(state, t.cell.col, t.cell.row);
      if (pe) notes.push(pushN(state, pe, t.dir, hero.id, card.pushDist));
    }
    // урон считаем до остальных эффектов (чтобы толчок не менял цели)
    state.playSeq = (state.playSeq || 0) + 1; // номер розыгрыша — для показа урона по шагам (js/ui-fx.js)
    const hits = C().computeHits(state, hero, card, t, true);
    if (BP.Wide3) BP.Wide3.beforePlay(state);
    if (hits.length && BP.Wide) BP.Wide.onAttack(state, hero); // 29.11 (2): Чародейство мага — следующая атака +1
    if (hits.length && state.inspire) { notes.push(`воодушевление +${state.inspire * 50}%`); state.inspire = 0; } // beta-meta: потрачено этой атакой
    if (hits.length) {
      const per = {};
      hits.forEach((h) => {
        const e = state.enemies.find((x) => x.uid === h.enemy);
        hurtEnemy(state, e, h.amount, hero.id, h.crit, h.src, h.step, h.nb, h.ab);
        if (BP.Wide3) BP.Wide3.onHit(state, hero, card, e, h.amount); // 29.11: Кровь / Кости через порог
        per[e.name] = (per[e.name] || []).concat(h.amount + (h.crit ? "!" : ""));
      });
      hits.forEach((h) => { const e = state.enemies.find((x) => x.uid === h.enemy); if (e) e.mark = false; }); // Метка потрачена
      if (BP.Wide2) BP.Wide2.afterHits(state, hero, card, t, hits); // лучник бьёт по ловушкам
      if (BP.Wide6) BP.Wide6.afterHits(state, hero, card, hits); // 06.12 (вечер): криты героя за бой
      notes.push(Object.entries(per).map(([n, a]) => `${n}: ${a.join("+")}`).join(", "));
    }

    let bb = BP.Wide6 ? BP.Wide6.blockBonus(state, hero, card) : 0; // 06.12 (вечер): хлеб-защита с условием — к первой броне карты
    const BO = (a) => { const v = BP.Mech.blockOf(hero, a + bb); bb = 0; return v; }; // + Стойкость героя (js/mech.js)
    card.effects.forEach((ef) => {
      const wr = BP.Wide && BP.Wide.on(state) ? BP.Wide.applyEffect(state, hero, card, ef, tHero, primary, t, hits) : null; // wide-range (js/wide.js, js/wide2.js)
      if (wr !== null) { if (wr) notes.push(wr); return; }
      const mine = BP.Mech.applyEffect(state, hero, card, ef, tHero, primary, hits); // Сила, Стойкость, промах, выбор карты, оглушение
      if (mine !== null) { if (mine) notes.push(mine); return; }
      switch (ef.type) {
        case "block": { const to = tHero || hero, a = BO(ef.amount); to.block += a; hero.stats.blockGiven += a; notes.push(`${to.name} +${a} блока`); break; }
        case "blockSelf": { const a = BO(ef.amount); hero.block += a; notes.push(`+${a} блока себе`); break; }
        case "blockHero": { const to = state.heroes.find((x) => x.id === ef.hero && x.alive) || hero, a = BO(ef.amount); to.block += a; hero.stats.blockGiven += a; notes.push(`${to.name} +${a} блока`); break; } // дар «Прикрытие»
        case "push": if (primary && primary.alive) { primary._bump = false; notes.push(pushN(state, primary, ef.dir !== undefined ? ef.dir : t.dir, hero.id, ef.far ? 9 : card.pushDist)); if (ef.far && BP.Wide3) notes.push(BP.Wide3.ram(state, primary, hits, hero.id)); } break; // far — до столкновения (Таран)
        case "pull": if (primary && primary.alive) notes.push(pull(state, primary)); break;
        case "blockPartyPct": { const d = card.effects.find((x) => x.type === "damage"), a = BO(Math.ceil((d ? d.amount : 0) * ef.pct - 1e-9)); aliveHeroes(state).forEach((h) => (h.block += a)); hero.stats.blockGiven += a * aliveHeroes(state).length; notes.push(`всем +${a} блока`); break; }
        case "sparks": notes.push(BP.Weak.sparks(state, card, primary, (e, a) => hurtEnemy(state, e, a + (hero.dmgBuff || 0), hero.id, false, "sparks", 1))); break;
        case "taunt": if (primary && primary.alive && retarget(state, primary, hero.id)) notes.push(`${primary.name} теперь целит в ${hero.name}`); break;
        case "cleanse": if (tHero) { tHero.debuffs = []; notes.push(`${tHero.name} очищен`); } break;
        case "draw": drawCards(state, hero, ef.amount); break;
        case "energy": {
          const to = tHero || hero;
          if (state.pool && to === hero) state.pool.amount += ef.amount; else to.energy += ef.amount;
          notes.push(`${to.name} +${ef.amount} энергии`); break;
        }
        case "blockParty": { const a = BO(ef.amount); aliveHeroes(state).forEach((h) => (h.block += a)); hero.stats.blockGiven += a * aliveHeroes(state).length; notes.push(`всем +${a} блока`); break; }
        case "damageAllEnemies": state.enemies.filter((e) => e.alive).forEach((e) => hurtEnemy(state, e, ef.amount, hero.id)); notes.push(`всем врагам ${ef.amount} урона`); break;
        case "sharedPool": {
          if (!state.pool) {
            const sum = aliveHeroes(state).reduce((s, h) => s + h.energy, 0);
            aliveHeroes(state).forEach((h) => (h.energy = 0));
            state.pool = { amount: sum, by: hero.name };
            notes.push(`общий пул: ${sum} энергии`);
          }
          break;
        }
      }
    });

    // beta-meta: улучшения карты забега (js/meta.js)
    if (BP.Wide6) BP.Wide6.afterPlay(state, hero, card); // 06.12 (вечер): «растёт до конца боя»
    if (card.upInspire) { state.inspire = (state.inspire || 0) + card.upInspire; notes.push(`следующая атака пати +${state.inspire * 50}%`); }
    if (card.upKillEnergy && (state.playKills || []).length) { hero.energy += card.upKillEnergy; notes.push(`добивание: +${card.upKillEnergy} энергии`); }
    if (card.upDraw) { drawCards(state, hero, card.upDraw); notes.push(`добор +${card.upDraw}`); }
    if (card.upCleanse && ((hero.debuffs || []).length || hero.disableNext)) { hero.debuffs = []; hero.disableNext = false; notes.push(`${hero.name} очищен от дебаффов`); } // 28.11
    if (card.upBlock) { const a = BO(card.upBlock); hero.block += a; notes.push(`щиток: +${a} брони`); } // правки 26.11
    // Палач (эволюция): убил цель — карта возвращается в руку; Эхо — раз за бой; иначе в сброс (квестовая — пропадает)
    if (card.returnOnKill && primary && !primary.alive) { hero.hand.push(realCard); notes.push(`«${card.name}» вернулась в руку`); }
    else if (realCard.echo) { // правки 26.11: «Кровавое эхо» — возврат стоит 3 ХП; 04.12: возвращается каждый раз (без лимита за бой)
      hero.hand.push(realCard); notes.push(`эхо: «${card.name}» вернулась в руку`);
      if (realCard.echoCost) { hurtHero(state, hero, realCard.echoCost); notes.push(`эхо бьёт ${hero.name}: ${realCard.echoCost} урона`); } // 06.12 (вечер): настоящий урон — сначала по броне
    }
    else if (BP.Wide && BP.Wide.on(state)) { delete realCard._bf; const rc = BP.Wide.release(state, realCard, true); if (!BP.Wide.exhaustPlayed(state, hero, rc)) BP.Deck.discard(state, hero, rc); } // распад мерджа, Power/Exhaust
    else BP.Deck.discard(state, hero, BP.Gifts.expire(realCard)); // 13.11: режим «на один ход» — в сброс уходит исходная карта
    BP.Gifts.afterPlay(state, realCard); // merge-7: одноразовый урон от мерджа сгорает (tests.merge.keepDamage: false)
    hero.stats.cards++;
    state.turnStats.played.push({ hero: hero.id, cost: card.cost, card: card.id });
    if (BP.Wide3) BP.Wide3.onPlayed(state, hero, card); // 29.11: счётчик скиллов пати (Сноровка)
    state.playKills = null;
    if (BP.Foes2) BP.Foes2.onCardPlayed(state, hero, card); // Злость врагов (js/foes2.js)
    entry.detail = notes.filter(Boolean).join("; ");
    afterChange(state, false);
    return null;
  }

  function mergeCard(state, hero, card, ally, allyCard) {
    const m = state.config.tests.merge;
    if (!m.enabled) return "Мердж выключен";
    if (ally.id === hero.id) return "Мердж — только в карту союзника";
    if (!ally.alive) return "Союзник пал";
    if (BP.Wide7) { const ban = BP.Wide7.mergeBan(state, hero, ally); if (ban) return ban; } // 08.12: Часовня молнии
    if (m.simple && (hero.gives || 0) <= 0) return "Передачи на этот ход кончились"; // полишинг 06.12: ресурс «Передачи»
    if (m.perTurn && (state.turnStats.merges[hero.id] || 0) >= m.perTurn) return `Мердж — не больше ${m.perTurn} за ход у героя`; // Wide Range 2.0
    if (m.partyPerTurn && (state.turnStats.mergesTotal || 0) >= m.partyPerTurn) return `Мердж — не больше ${m.partyPerTurn} за ход на всю пати`;
    const cost = C().mergeCost(state, hero, card, allyCard); // + налог массовки (29.11 (2))
    if (!canPay(state, hero, cost)) return `Мердж стоит ${cost} энергии — не хватает`;
    const before = clone(allyCard);
    const why = BP.Gifts.mergeBlock(state, card, allyCard);
    if (!C().mergeInto(state, card, allyCard, hero.id)) return "Мердж нельзя: " + (why || "карты не совмещаются");
    payCost(state, hero, cost);
    if (m.simple) hero.gives = (hero.gives || 0) - 1;
    if (BP.Wide2) BP.Wide2.spendFree(state, hero, card); // «Приказ полководца» (29.11 (2))
    const ts = state.turnStats;
    ts.merges[hero.id] = (ts.merges[hero.id] || 0) + 1; ts.mergesTotal++;
    hero.hand = hero.hand.filter((c) => c.uid !== card.uid);
    const wnotes = BP.Wide && BP.Wide.on(state) ? BP.Wide.afterMerge(state, hero, card, ally, allyCard) : null; // wide-range: эффекты мерджа «сразу», донор в сброс
    if (!wnotes && BP.Gifts.lifetime(state) !== "fused") BP.Deck.discard(state, hero, card); // 13.11: «сплав» — отданная карта сгорает до конца боя
    if (!wnotes && BP.Gifts.lifetime(state) === "turn") allyCard.preMerge = before.preMerge || BP.Gifts.cleanCopy(before); // «на один ход»
    if (card.upFeed) ally.energy += card.upFeed; // beta-meta: «Подпитка» — союзнику +1 энергии
    hero.stats.merges++; hero.stats.cards++;
    state.turnStats.played.push({ hero: hero.id, cost: card.cost, card: card.id, merge: true });
    const evo = allyCard.evolvedFrom && !before.evolvedFrom; // эволюция (js/evolve.js)
    if (evo) fx(state, { k: "evolve", hero: ally.id, card: allyCard.uid, name: allyCard.name });
    log(state, hero.name, evo ? `ЭВОЛЮЦИЯ «${before.name}» + «${card.name}» → «${allyCard.name}» (${ally.name})` : `мердж «${card.name}» → «${allyCard.name}» (${ally.name})`, { card: card.id, cost, merge: true, evolve: !!evo, detail: `${before.text} ⇒ ${allyCard.text}${wnotes && (allyCard.fired || []).length ? "; сработало: " + BP.Wide.firedText(allyCard) : ""}${wnotes && wnotes.length ? "; " + wnotes.join("; ") : ""}` });
    afterChange(state, false);
    return null;
  }

  function afterChange(state, endOfTurn) { // endOfTurn пока не используется
    checkFightEnd(state);
  }

  function checkFightEnd(state) {
    if (state.phase !== "players" && state.phase !== "enemies") return true; // бой уже закончен (награда, карта, итоги)
    if (!state.enemies.some((e) => e.alive) && BP.Reinforce.pending(state)) {
      // поле пустое, а резерв нет — волна выходит сразу. card-mechanics-1: такие враги в этот ход не атакуют, зато получают броню
      const late = BP.Reinforce.spawnNow(state, maker(state)), la = (state.config.tests.reinforcements || {}).lateArmor || 0;
      if (state.phase === "players") late.forEach((e) => { e.skip = true; e.armor += la; });
      arrive(state, late);
      if (state.enemies.some((e) => e.alive)) return false;
    }
    if (!state.enemies.some((e) => e.alive)) {
      const last = !state.run && state.fightIndex >= state.config.encounters.length - 1;
      // beta-meta: после победы — награда (или конец забега после босса), js/runmap.js
      state.phase = state.run ? BP.RunMap.afterWin(state) : last ? "victory" : "won";
      Object.values(state.players).forEach((p) => (p.ready = false));
      state.enemyQueue = []; state.actingEnemy = null;
      state.summary = makeSummary(state, true);
      log(state, "Пати", `победа в бою ${state.fightIndex + 1}`, { detail: `ходов: ${state.turn}` });
      return true;
    }
    if (!aliveHeroes(state).length) {
      state.phase = "lost"; state.enemyQueue = []; state.actingEnemy = null;
      state.summary = makeSummary(state, false);
      log(state, "Пати", `поражение в бою ${state.fightIndex + 1}`);
      return true;
    }
    return false;
  }

  function makeSummary(state, win) {
    return {
      id: state.seq++, win, fight: state.fightIndex + 1, name: (state.enc || {}).name || "",
      turns: state.turn, collisions: state.fightStats.collisions,
      heroes: state.heroes.map((h) => Object.assign({ name: h.name, hp: h.hp, maxHp: h.maxHp }, h.stats)),
    };
  }

  // ---------- Конец хода и фаза врагов ----------
  function requiredPlayers(state) {
    const set = new Set();
    aliveHeroes(state).forEach((h) => h.owner && set.add(h.owner));
    return [...set];
  }

  function allReady(state) {
    const req = requiredPlayers(state);
    return req.length > 0 && req.every((pid) => state.players[pid] && state.players[pid].ready);
  }

  function endPlayerTurn(state) {
    if (state.choice) { const u = BP.Mech.autoPick(state); BP.Mech.choose(state, u); } // выбор карты не сделан — берём сами
    aliveHeroes(state).forEach((h) => {
      h.out = false;
      const wr = BP.Wide && BP.Wide.on(state);
      if (wr && BP.Wide5) BP.Wide5.turnEndHero(state, h); // 05.12: Терпение (до Колчана — он считает удержанные)
      if (wr && BP.Wide2) BP.Wide2.turnEndHero(state, h); // Колчан накопителя
      const keep = h.hand.filter((c) => (c.retain || h.retainAll) && !c.preMerge && !c.ethereal); // 13.11: мердж «на один ход» исчезает в конце хода; Терпение
      const eth = h.hand.filter((c) => c.ethereal); // правки 26.11: мусор («Оглушение») исчезает из руки до конца боя
      if (eth.length) h.exhausted = (h.exhausted || []).concat(eth);
      BP.Deck.discardAll(state, h, h.hand.filter((c) => !keep.includes(c) && !c.ethereal).map((c) => (wr ? BP.Wide.release(state, c, false) : BP.Gifts.expire(c))));
      if (wr) { BP.Wide.turnEnd(state, h); h.retainAll = false; } // Сила/Стойкость «на ход» сгорают
      h.hand = keep;
    });
    if (BP.Wide2) BP.Wide2.partyTurnEnd(state); // «Приказ полководца» закончился
    BP.Offer.clear(state); // выложенные для мерджа карты уходят со стола
    afterChange(state, true);
    if (checkFightEnd(state)) return;
    state.phase = "enemies";
    state.enemyQueue = state.enemies.filter((e) => e.alive).sort((a, b) => a.col - b.col || a.row - b.row).map((e) => e.uid);
    log(state, "—", "Ход врагов");
  }

  // Один шаг фазы врагов. Возвращает true, пока шаги есть.
  function enemyStep(state) {
    if (state.phase !== "enemies") return false;
    const uid = state.enemyQueue.shift();
    if (uid) {
      const e = state.enemies.find((x) => x.uid === uid);
      state.actingEnemy = uid; state.actingTargets = [];
      if (e && e.alive) actEnemy(state, e);
      if (checkFightEnd(state)) return false;
      return true;
    }
    endEnemyPhase(state);
    return false;
  }

  function actEnemy(state, e) {
    if (e.stunned) { e.stunned = false; log(state, e.name, "оглушён — пропускает действие"); return; }
    if (e.skip) { e.skip = false; log(state, e.name, "только вышел — осматривается"); return; }
    e.block = 0;
    const it = e.intent || {};
    if (it.type === "covered" || (it.type === "attack" && isMeleeEnemy(state, e) && !C().isExposed(state, e))) {
      log(state, e.name, "закрыт своими — не дотягивается до героев");
      return; // действие не тратится: попробует в следующий ход
    }
    const targets = (it.targets || []).map((id) => state.heroes.find((h) => h.id === id)).filter((h) => h && h.alive);
    const actual = targets.length || !it.targets ? targets : pickTargets(state, e, it.targets.length).map((id) => state.heroes.find((h) => h.id === id));
    if (it.type === "attack" || it.type === "disable" || it.type === "debuff") state.actingTargets = actual.map((h) => h.id);
    if (it.type === "attack") {
      const missed = [], dmg = e.weakNext ? Math.ceil(it.damage * (state.config.rules.weakFactor || 0.5)) : it.damage; // Слабость
      // правки 29.11: «Стойкий» враг (passive steady — элиты, толстые) от Ослепления промахивается только одним ударом
      let steady = !!(e.missAll && e.pass && e.pass.steady);
      actual.forEach((h) => {
        if (h.miss > 0 || (e.missAll && !steady)) { if (h.miss > 0) h.miss--; missed.push(h.name); fx(state, { k: "hero", hero: h.id, amount: 0, blocked: 0, miss: true }); return; } // Дымовая завеса
        for (let i = 0; i < (it.hits || 1); i++) {
          if (steady) { steady = false; missed.push(h.name + " (1 удар)"); fx(state, { k: "hero", hero: h.id, amount: 0, blocked: 0, miss: true }); continue; }
          if (h.barrier > 0) { h.barrier--; fx(state, { k: "hero", hero: h.id, amount: 0, blocked: dmg, miss: true }); continue; } // Барьер
          hurtHero(state, h, BP.Foes.heroDmg(h, dmg)); // Уязвимость героя (js/foes.js)
          if (h.thorns && e.alive) hurtEnemy(state, e, h.thorns, h.id); // Шипы
        }
      });
      e.missAll = false; e.weakNext = false;
      if (it.armor) e.armor += it.armor; // удар с бронёй
      log(state, e.name, `атакует ${actual.map((h) => h.name).join(", ")}`, { detail: `${it.damage}${it.hits > 1 ? "×" + it.hits : ""} урона${missed.length ? ` (промах по ${missed.join(", ")})` : ""}${it.armor ? `, себе +${it.armor} брони` : ""}` });
    } else if (BP.Foes.act(state, e, it, actual, log, fx)) {
      // buff / guard / charge / debuff — js/foes.js
    } else if (it.type === "disable") {
      actual.forEach((h) => (h.disableNext = true));
      log(state, e.name, `выводит из игры ${actual.map((h) => h.name).join(", ")} на следующий ход`);
    } else if (it.type === "block") {
      e.block += it.amount;
      log(state, e.name, `защищается (+${it.amount} блока)`);
    }
    if (it.type !== "sleep") { // сон не двигает цикл действий (js/foes2.js)
      e.lastAct = e.intentIdx !== undefined ? e.intentIdx : e.actionIndex % e.actions.length;
      e.actionIndex = e.lastAct + 1;
      const la = e.actions[e.lastAct]; if (la && la.once) (e.used = e.used || {})[e.lastAct] = true; // действие «один раз за бой»
    }
    if (BP.Foes2) BP.Foes2.afterAct(state, e); // Ритуал, броня во сне
    if (BP.Minions) BP.Minions.afterAct(state, e); // Wide Range 2.0: Ярость, эскалация
  }

  function endEnemyPhase(state) {
    state.actingEnemy = null; state.actingTargets = [];
    aliveHeroes(state).forEach((h) => {
      if (!h.keepBlock) h.block = 0; // wide-range: Несокрушимость — броня не сгорает
      h.debuffs.forEach((d) => d.turns--);
      h.debuffs = h.debuffs.filter((d) => d.turns > 0);
    });
    if (!checkFightEnd(state)) startPlayerTurn(state);
  }

  // ---------- Действия игроков ----------
  // action: {a:'claim'|'release'|'assign'|'start'|'play'|'merge'|'ready'|'next'|'restart'|'forceEnd', ...}
  function applyAction(state, pid, act, isHost) {
    const hero = act.hero ? state.heroes.find((h) => h.id === act.hero) : null;
    const owns = hero && hero.owner === pid;
    switch (act.a) {
      case "claim":
        if (!hero || state.phase !== "lobby") return "Нельзя";
        if (hero.owner && hero.owner !== pid && !isHost) return "Герой занят";
        hero.owner = pid; return null;
      case "release":
        if (!hero || (!owns && !isHost)) return "Нельзя";
        hero.owner = null; return null;
      case "assign":
        if (!isHost || !hero) return "Только хост";
        hero.owner = act.player || null; return null;
      case "start":
        if (!isHost) return "Только хост";
        state.heroes.forEach((h) => { if (!h.owner || !state.players[h.owner]) h.owner = pid; });
        if (state.run) { BP.Meta.refreshView(state); BP.RunMap.openVote(state); } else startFight(state, 0);
        return null;
      // ---------- beta-meta: карта, награды, кузница, костёр (js/runmap.js, js/meta.js) ----------
      case "mapVote":
        if (state.phase !== "map") return "Сейчас не выбор пути";
        if (!metaPlayers(state).includes(pid)) return "Вы не управляете героями";
        return BP.RunMap.vote(state, pid, act.node);
      case "mapGo":
        if (!isHost || state.phase !== "map") return "Нельзя";
        return BP.RunMap.go(state);
      case "rewardPick":
        if (state.phase !== "reward") return "Сейчас не награда";
        if (!hero || (!owns && !isHost)) return "Это не ваш герой";
        return BP.Meta.pick(state, hero, act.idx);
      case "forge":
        if (state.phase !== "forge") return "Сейчас не кузница";
        if (!hero || (!owns && !isHost)) return "Это не ваш герой";
        return BP.Meta.forge(state, hero, act.card, act.op);
      case "mforge": // мердж-кузня (js/mforge.js): hero отдаёт свою карту card на карту allyCard героя ally
        if (state.phase !== "mforge") return "Сейчас не мердж-кузня";
        if (!hero || (!owns && !isHost)) return "Это не ваш герой";
        return act.skip ? BP.MForge.skip(state, hero) : BP.MForge.apply(state, hero, act.card, state.heroes.find((h) => h.id === act.ally), act.allyCard);
      case "nodePick": // Wide Range 2.0: костёр / магазин / ивент (js/nodes.js)
        if (state.phase !== "node") return "Сейчас не узел карты";
        if (!hero || (!owns && !isHost)) return "Это не ваш герой";
        return BP.Nodes.pick(state, hero, act.idx, act.card);
      case "metaReady": {
        if (!["reward", "forge", "mforge", "camp", "node"].includes(state.phase)) return "Нечего подтверждать";
        if (!state.players[pid]) return "Нет игрока";
        const mineLeft = state.heroes.filter((h) => h.owner === pid && !metaDone(state, h));
        if (act.value !== false && mineLeft.length) return "Сначала сделайте выбор за всех своих героев";
        state.players[pid].ready = act.value !== false;
        if (metaPlayers(state).every((p) => state.players[p] && state.players[p].ready)) BP.RunMap.openVote(state);
        return null;
      }
      case "play": {
        if (state.phase !== "players") return "Сейчас не ход игроков";
        if (!owns) return "Это не ваш герой";
        if (!hero.alive) return "Герой пал";
        if (hero.out) return "Герой выведен из игры на этот ход";
        if (state.choice) return "Сначала выберите карту";
        const card = hero.hand.find((c) => c.uid === act.card);
        if (!card) return "Карты нет в руке";
        return playCard(state, hero, card, act.target);
      }
      case "choose": { // выбор карты после Прозрения / Поиска (js/mech.js)
        if (state.phase !== "players" || !state.choice) return "Нечего выбирать";
        const ch = state.choice.hero && state.heroes.find((h) => h.id === state.choice.hero);
        if (!ch || (ch.owner !== pid && !isHost)) return "Выбирает другой игрок";
        return BP.Mech.choose(state, act.card);
      }
      case "merge": {
        if (state.phase !== "players") return "Сейчас не ход игроков";
        if (!owns || !hero.alive) return "Это не ваш герой";
        if (hero.out) return "Герой выведен из игры на этот ход";
        if (state.choice) return "Сначала выберите карту";
        const card = hero.hand.find((c) => c.uid === act.card);
        const ally = state.heroes.find((h) => h.id === act.ally);
        const allyCard = ally && ally.hand.find((c) => c.uid === act.allyCard);
        if (!card || !allyCard) return "Карта не найдена";
        const ob = BP.Offer.mergeBlock(state, pid, ally, allyCard); // обдуманный мердж: только в выложенную карту (js/offer.js)
        if (ob) return ob;
        return mergeCard(state, hero, card, ally, allyCard);
      }
      case "offer": { // обдуманный мердж: выложить свою карту для мерджа / убрать (js/offer.js)
        if (state.phase !== "players") return "Сейчас не ход игроков";
        if (!owns || !hero.alive) return "Это не ваш герой";
        return BP.Offer.toggle(state, hero, act.card);
      }
      case "ready": {
        if (state.phase !== "players") return "Сейчас не ход игроков";
        if (!state.players[pid]) return "Нет игрока";
        state.players[pid].ready = act.value !== false;
        if (allReady(state)) endPlayerTurn(state);
        return null;
      }
      case "forceEnd":
        if (!isHost || state.phase !== "players") return "Только хост";
        endPlayerTurn(state); return null;
      case "next":
        if (!isHost || state.phase !== "won") return "Нельзя";
        startFight(state, state.fightIndex + 1); return null;
      case "retry":
        if (!isHost) return "Только хост";
        return "RESTART";
    }
    return "Неизвестное действие";
  }

  // beta-meta: вне боя решают владельцы всех героев (и павших тоже)
  function metaPlayers(state) { return [...new Set(state.heroes.map((h) => h.owner).filter(Boolean))]; }
  function metaDone(state, h) {
    if (state.phase === "reward") return !!(state.reward && state.reward.picks[h.id]);
    if (state.phase === "forge") return !!(state.forge && state.forge.done[h.id]);
    if (state.phase === "mforge") return !!(state.mforge && state.mforge.done[h.id]);
    if (state.phase === "node") return BP.Nodes.isDone(state, h);
    return true;
  }

  // Игрок отключился. Вне лобби его герои временно переходят хосту (h.away помнит хозяина),
  // а сам игрок остаётся в списке с пометкой away — при переподключении всё вернётся (playerBack).
  function playerLeft(state, pid, hostPid) {
    if (state.phase === "lobby") delete state.players[pid];
    else if (state.players[pid]) { state.players[pid].away = true; state.players[pid].ready = false; }
    state.heroes.forEach((h) => {
      if (h.owner !== pid) return;
      if (state.phase === "lobby") h.owner = null;
      else { h.owner = hostPid; h.away = pid; }
    });
    if (state.phase === "players" && allReady(state)) endPlayerTurn(state);
  }

  function playerBack(state, pid, name) {
    const p = state.players[pid] || (state.players[pid] = { name, ready: false });
    p.name = name || p.name; p.away = false; p.ready = false;
    state.heroes.forEach((h) => { if (h.away === pid) { h.owner = pid; delete h.away; } });
  }

  // Состояние для рассылки: без полного лога
  function publicState(state) {
    const s = Object.assign({}, state);
    s.log = state.log.slice(-80);
    return s;
  }

  return { computeIntent, createRun, startFight, applyAction, enemyStep, playerLeft, playerBack, publicState, requiredPlayers, metaPlayers, metaDone, canPay, log, makeCard, vectorAoe, push, pushN, hurtEnemy, hurtHero, makeEnemy, arrive, fxPublic: fx };
})();
