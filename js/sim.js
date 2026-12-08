// Боты-игроки и подсчёт статистики. Общий код для браузерного симулятора (cards.html)
// и для консольного tools/balance-sim.js. Боты играют по тем же правилам (js/engine.js), что и люди.
//   smart  — «аккуратный игрок»: перебирает каждую карту × цель (и повороты фигур), проигрывает ход
//            врагов на копии состояния и выбирает лучшее;
//   medium — тот же smart, но ~35% решений наугад;
//   sloppy — случайные карты на случайные цели.
window.BP = window.BP || {};

BP.Sim = (function () {
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ---------- служебное ----------
  // Копия состояния: config общий (во время боя он не меняется), лог не копируем.
  function cloneState(s) {
    const { config, log, fightLog, fx, ...rest } = s;
    const c = JSON.parse(JSON.stringify(rest));
    c.config = config; c.log = []; c.fightLog = []; c.fx = [];
    return c;
  }
  // После каждого действия бот сразу делает выбор карты (Прозрение / Поиск): самую дорогую (js/mech.js)
  const act = (s, a) => {
    const err = BP.Engine.applyAction(s, "host", a, true);
    if (!err && s.choice) BP.Engine.applyAction(s, "host", { a: "choose", card: BP.Mech.autoPick(s) }, true);
    return err;
  };
  const energyOf = (s, h) => (s.pool ? s.pool.amount : h.energy);
  // 08.12: предложение карт (js/offer.js) — выложить карту союзника, если она ещё не выложена
  const offerFor = (s, hid, uid) => {
    const h = s.heroes.find((x) => x.id === hid), off = h && BP.Offer.offered(s, h);
    if (h && BP.Offer.on(s) && (!off || off.uid !== uid)) act(s, { a: "offer", hero: hid, card: uid });
  };

  // Угроза врага = средний урон по героям за ход (для бонуса за убийство)
  function threat(s, e) {
    const acts = s.config.enemies[e.type].actions;
    let sum = 0;
    const allies = s.enemies.filter((x) => x.alive).length;
    acts.forEach((a) => {
      if (a.type === "attack") sum += (a.damage + (e.str || 0)) * (a.hits || 1) * (a.targets || 1);
      if (a.type === "disable") sum += 8;
      // правки 25.11 (js/foes.js): хитрые враги — Сила всем, дебаффы, броня союзникам
      if (a.type === "buff") sum += a.str * allies * 2.5;
      if (a.type === "debuff") sum += a.status === "hvuln" ? 8 : (a.amount || 2) * 3;
      if (a.type === "guard") sum += a.armor * 0.6;
      // правки 26.11 (js/foes2.js): ритуал и рост копят Силу, лечение, призыв, мусор
      if (a.type === "ritual") sum += a.str * 6;
      if (a.type === "grow") sum += a.str * 2;
      if (a.type === "heal") sum += a.amount * 0.6;
      if (a.type === "summon") sum += 10 * (a.n || 1);
      if (a.type === "junk") sum += 3 * (a.n || 1);
    });
    const p = e.pass || {};
    let extra = (e.ritual || 0) * 3 + (p.enrage || 0) * 3;
    if (e.asleep > 0) extra -= 4;
    return sum / acts.length + extra;
  }

  // Все допустимые цели карты. smart: все повороты, дубли фигур (одинаковый набор врагов) убираются.
  function targetsFor(s, hero, card, allRots) {
    if (card.alt) return targetsBase(s, hero, card, allRots).concat(targetsBase(s, hero, BP.Mech.altView(card), allRots)); // merge-6: Искра — урон или блок
    return targetsBase(s, hero, card, allRots);
  }
  function targetsBase(s, hero, card, allRots) {
    const C = BP.Cards, r = s.config.rules;
    switch (card.target) {
      case "none": case "self": return [{}];
      case "hero": case "ally":
        return s.heroes.filter((h) => h.alive && (card.target === "hero" || h.id !== hero.id)).map((h) => ({ hero: h.id }));
      case "enemy": {
        const out = [];
        s.enemies.filter((e) => e.alive).forEach((e) => {
          if (card.attack === "melee" && !card.ignoreCover && !C.isExposed(s, e)) return;
          if (card.coveredOnly && C.checkTarget(s, hero, card, { enemy: e.uid })) return; // 29.11 (2): лучник по закрытым
          if (C.has(card, "push") || BP.Mech.rico(card)) for (let d = 0; d < 6; d++) out.push({ enemy: e.uid, dir: d }); // толчок / рикошет
          else out.push({ enemy: e.uid });
        });
        return out;
      }
      case "cell": {
        const out = [], seen = new Set();
        for (let row = 0; row < r.rows; row++) for (let col = 0; col < r.cols; col++) {
          const rots = allRots && C.rotatable(card) ? [0, 1, 2, 3, 4, 5] : [0];
          rots.forEach((rot) => {
            const t = { cell: { col, row }, rot };
            const key = C.areaEnemies(s, hero, card, t).map((e) => e.uid).sort().join(",");
            if (!key || seen.has(key)) return;
            seen.add(key);
            if (C.checkTarget(s, hero, card, t) === "NEED_DIR") for (let d = 0; d < 6; d++) out.push(Object.assign({ dir: d }, t));
            else out.push(t);
          });
        }
        return out;
      }
    }
    return [];
  }

  function playable(s, h) {
    return h.alive && !h.out ? h.hand.filter((c) => BP.Engine.canPay(s, h, c.cost)) : [];
  }

  // ---------- оценка позиции для smart ----------
  // правки 25.11: ценность долгих статусов героев (Сила на бой, ловушки, Кости, Колчан…) — иначе бот их не видит за один ход
  const WS = { str: 4, tough: 2.5, thorns: 1.5, keepBlock: 6, barrier: 3, mergeStr: 3, aoeBonus: 2, critReady: 4, bones: 1.5, blood: 0.3, quiver: 2.5, trap: 5,
    strTurn: 1.2, toughTurn: 0.8, hand: 3 };
  function statusValue(c) {
    let v = 0;
    c.heroes.forEach((h) => {
      if (!h.alive) return;
      v += (h.dmgBuff || 0) * WS.str + (h.blockBuff || 0) * WS.tough + (h.thorns || 0) * WS.thorns + (h.keepBlock ? WS.keepBlock : 0)
        + (h.barrier || 0) * WS.barrier + (h.mergeStr || 0) * WS.mergeStr + (h.aoeBonus || 0) * WS.aoeBonus + (h.critReady ? WS.critReady : 0)
        + (h.bones || 0) * WS.bones + (h.blood || 0) * WS.blood + (h.quiver || 0) * WS.quiver
        + (h.drawStr || 0) * 3 + (h.critGive ? 4 : 0) + (h.holdAll || 0) * 4 + (h.trapStr || 0) * 2 + (h.boltBonus || 0) * 3 + (h.bloodAll ? 6 : 0); // 05.12: Power «ярких билдов»
      if (h.fade && h.fade.left) v -= h.fade.per * h.fade.left * 1.5;
    });
    v += (c.traps || []).length * WS.trap;
    return v;
  }
  // Сила / Стойкость «на ход» окупаются только картами, которые ещё сыграют в этот ход
  function turnBuffValue(c) {
    let v = 0;
    c.heroes.forEach((h) => {
      if (!h.alive) return;
      const left = playable(c, h);
      if (h.strTurn) v += h.strTurn * WS.strTurn * Math.min(3, left.filter((x) => BP.Cards.has(x, "damage")).length + 0.5);
      if (h.toughTurn) v += h.toughTurn * WS.toughTurn * Math.min(3, left.filter((x) => (x.effects || []).some((e) => /^block/.test(e.type))).length + 0.5);
    });
    return v;
  }

  const W = { dmg: 1, killBase: 4, killThreat: 1.0, hp: 1.4, startBlock: 0.6, death: 25, weakNow: 2, weakNext: 1.5, win: 40, wastedBlock: 0.05,
    // мердж: прирост «ценности» карты союзника × (1, если он сыграет её в этот ход) + mergeFuture (ожидаемые розыгрыши до конца боя)
    mergeFuture: 0.5, mergeCands: 2, mergeBlock: 0.6, mergePush: 2, mergeTaunt: 3 };

  // Проигрываем конец хода и ход врагов на копии и считаем «насколько хорошо»
  function evaluate(s) {
    const c = cloneState(s);
    let v = 0;
    c.heroes.forEach((h) => { if (h.alive) v -= BP.Cards.weakness(h) * W.weakNow * Math.min(2, playable(c, h).length); });
    const blockBefore = c.heroes.reduce((a, h) => a + (h.alive ? h.block : 0), 0);
    v += turnBuffValue(c);
    act(c, { a: "forceEnd" });
    let guard = 0;
    while (c.phase === "enemies" && c.enemyQueue.length && guard++ < 50) BP.Engine.enemyStep(c);
    if (c.phase === "won" || c.phase === "victory") v += W.win;
    c.enemies.forEach((e) => { if (e.alive) v -= e.hp * W.dmg + W.killBase + W.killThreat * threat(c, e); });
    let blockLeft = 0;
    c.heroes.forEach((h, i) => {
      const h0 = s.heroes[i];
      if (!h0.alive) return;
      v -= (h0.hp - h.hp) * W.hp + (h0.startBlock - h.startBlock) * W.startBlock;
      if (!h.alive) v -= W.death;
      else { v -= BP.Cards.weakness(h) * W.weakNext; blockLeft += h.block; }
    });
    v -= Math.min(blockLeft, blockBefore + 99) * W.wastedBlock;
    v += statusValue(c);
    return v;
  }

  // ---------- мердж для ботов ----------
  // Ценность карты без хода врагов: лучший суммарный урон по одной цели/зоне + блок, толчок, вызов
  function cardValue(s, hero, card) {
    let best = 0;
    if (BP.Cards.has(card, "damage")) targetsFor(s, hero, card, false).forEach((t) => {
      const v = BP.Cards.computeHits(s, hero, card, Object.assign({ dir: 0 }, t), false).reduce((a, h) => a + h.amount, 0);
      if (v > best) best = v;
    });
    (card.effects || []).forEach((e) => {
      if (e.type === "block" || e.type === "blockSelf" || e.type === "blockHero") best += e.amount * W.mergeBlock;
      if (e.type === "push") best += W.mergePush * (card.pushDist || 1);
      if (e.type === "taunt") best += W.mergeTaunt;
    });
    return best;
  }

  // Лучший мердж карты card героя hero. Сначала дешёвый отбор (прирост ценности карты союзника), потом для 3 лучших —
  // честная проверка: «мердж → союзник сразу играет усиленную карту» против «союзник играет её без мерджа» (с ходом врагов),
  // плюс прирост × mergeFuture (карта с бонусом ещё вернётся в руку до конца боя).
  function bestMerge(s, hero, card, base) {
    const m = s.config.tests.merge;
    if (!m || !m.enabled) return null;
    const cost = BP.Cards.mergeCost(s, hero, card);
    if (cost > energyOf(s, hero)) return null; // налог массовки (+1⚡) — проверит сам мердж (act вернёт ошибку)
    const cands = [];
    s.heroes.forEach((a) => {
      if (a === hero || !a.alive) return;
      a.hand.forEach((d) => {
        if (!BP.Cards.canMerge(s, card, d)) return;
        const src2 = JSON.parse(JSON.stringify(card)), dst2 = JSON.parse(JSON.stringify(d));
        if (!BP.Cards.mergeInto(s, src2, dst2, hero.id)) return;
        const gain = cardValue(s, a, dst2) - cardValue(s, a, d);
        if (gain > 0) cands.push({ a, d, gain });
      });
    });
    let best = null;
    cands.sort((x, y) => y.gain - x.gain).slice(0, W.mergeCands).forEach(({ a, d, gain }) => {
      const after = cloneState(s);
      offerFor(after, a.id, d.uid); // 08.12: предложение карт — бот-хозяин сначала выкладывает карту
      if (act(after, { a: "merge", hero: hero.id, card: card.uid, ally: a.id, allyCard: d.uid })) return;
      const a2 = after.heroes.find((h) => h.id === a.id), d2 = a2.hand.find((c) => c.uid === d.uid);
      const bestPlay = (st, h, c) => {
        let v = null;
        if (!c || !BP.Engine.canPay(st, h, c.cost)) return null;
        targetsFor(st, h, c, false).forEach((t) => { const x = tryPlay(st, h, c, t); if (x) { const e = evaluate(x); if (v === null || e > v) v = e; } });
        return v;
      };
      const withM = bestPlay(after, a2, d2), without = bestPlay(s, a, d);
      // эффекты мерджа «сразу» (добор, энергия) видны по руке и энергии пати после мерджа
      const handN = (st) => st.heroes.reduce((x, h) => x + (h.alive ? h.hand.length : 0), 0), enN = (st) => st.heroes.reduce((x, h) => x + (h.alive ? h.energy : 0), 0);
      const extra = (handN(after) - handN(s) + 1) * WS.hand + (enN(after) - enN(s) + Math.min(cost, card.cost)) * 3; // налог мерджа (сверх стоимости карты) — настоящая цена
      const now = (withM !== null && without !== null ? withM - without : evaluate(after) - base) + extra;
      // отданная карта уходит чистой: её собственные усиления теряются
      const lost = card.giftBase ? cardValue(s, hero, card) - cardValue(s, hero, BP.Gifts.stripped(card)) : 0;
      const score = now + (gain - lost) * W.mergeFuture;
      if (!best || score > best.score) best = { hero, card, merge: { ally: a.id, allyCard: d.uid }, score, cost };
    });
    return best;
  }

  function tryPlay(s, hero, card, target) {
    const c = cloneState(s);
    const err = act(c, { a: "play", hero: hero.id, card: card.uid, target });
    return err ? null : c;
  }

  // Лучшее подмножество карт героя по энергии (перебор, рука маленькая)
  function bestSubset(items, cap) {
    let best = { val: 0, set: [] };
    const n = items.length;
    for (let m = 1; m < 1 << n; m++) {
      let cost = 0, val = 0;
      const set = [];
      for (let i = 0; i < n; i++) if (m & (1 << i)) { cost += items[i].cost; val += items[i].score; set.push(items[i]); }
      if (cost <= cap && val > best.val) best = { val, set };
    }
    return best;
  }

  function smartStep(s) {
    const base = evaluate(s);
    let pick = null;
    for (const h of s.heroes) {
      const items = [];
      (h.alive && !h.out ? h.hand : []).forEach((card) => {
        if (BP.Cards.has(card, "sharedPool")) return;
        let best = bestMerge(s, h, card, base); // мердж и розыгрыш одной карты — взаимоисключающие, берём лучшее
        if (!BP.Engine.canPay(s, h, card.cost)) { if (best && best.score > 0.01) items.push(best); return; }
        targetsFor(s, h, card, true).forEach((t) => {
          const after = tryPlay(s, h, card, t);
          if (!after) return;
          const sc = evaluate(after) - base + BP.Mech.botBonus(s, h, card, t); // энергия, добор, бафы, промах (js/mech.js)
          if (!best || sc > best.score) best = { hero: h, card, target: t, score: sc, cost: card.cost };
        });
        if (best && best.score > 0.01) items.push(best);
      });
      const sub = bestSubset(items, energyOf(s, h));
      sub.set.forEach((it) => { if (!pick || it.score > pick.score) pick = it; });
    }
    if (pick && pick.merge) { offerFor(s, pick.merge.ally, pick.merge.allyCard); const err = act(s, { a: "merge", hero: pick.hero.id, card: pick.card.uid, ally: pick.merge.ally, allyCard: pick.merge.allyCard }); return !err; }
    if (pick) { act(s, { a: "play", hero: pick.hero.id, card: pick.card.uid, target: pick.target }); return true; }
    // в конце хода: «Единение», если у кого-то осталась энергия, а у другого — неоплатные карты
    if (!s.pool) {
      const holder = s.heroes.find((h) => h.alive && h.hand.some((c) => BP.Cards.has(c, "sharedPool")));
      const left = s.heroes.reduce((a, h) => a + (h.alive ? h.energy : 0), 0);
      const want = s.heroes.some((h) => h.alive && h.hand.some((c) => c.cost > h.energy && c.cost <= left && !BP.Cards.has(c, "sharedPool")));
      if (holder && want) {
        const card = holder.hand.find((c) => BP.Cards.has(c, "sharedPool"));
        act(s, { a: "play", hero: holder.id, card: card.uid, target: {} });
        return true;
      }
    }
    return false;
  }

  function randomStep(s, allRots) {
    const opts = [];
    s.heroes.forEach((h) => playable(s, h).forEach((card) => opts.push({ h, card })));
    if (!opts.length) return false;
    const o = rand(opts);
    let t;
    if (o.card.target === "cell") {
      // небрежный игрок всё-таки целится во врага, но фигуру не крутит
      const e = rand(s.enemies.filter((x) => x.alive));
      t = { cell: { col: e.col, row: e.row }, rot: allRots ? Math.floor(Math.random() * 6) : 0 };
    } else {
      const ts = targetsFor(s, o.h, o.card, false);
      if (!ts.length) { o.h.hand = o.h.hand.filter((c) => c !== o.card).concat([o.card]); return opts.length > 1; }
      t = rand(ts);
    }
    const err = act(s, { a: "play", hero: o.h.id, card: o.card.uid, target: t });
    if (err) return opts.length > 1 && !playable(s, o.h).every((c) => c === o.card);
    return true;
  }

  const BOT_TURN = {
    smart: (s) => { for (let g = 0; g < 30 && s.phase === "players" && smartStep(s); g++); },
    medium: (s) => {
      for (let g = 0; g < 30 && s.phase === "players"; g++) {
        const ok = Math.random() < 0.35 ? randomStep(s, false) : smartStep(s);
        if (!ok) break;
      }
    },
    sloppy: (s) => {
      for (let g = 0; g < 30 && s.phase === "players"; g++) {
        if (!randomStep(s, false)) break;
      }
    },
  };


  // ---------- один забег ----------
  // Кроме итогов боёв считает по картам: seen — сколько раз карта лежала в руке в начале хода,
  // played — сколько раз сыграна, merged — сколько раз отдана в мердж.
  // beta-meta: бот на карте похода — костёр, когда ХП мало; элита, когда ХП много; сокровище — всегда
  function botNode(s, opts) {
    const hp = s.heroes.reduce((a, h) => a + (h.alive ? h.hp : 0), 0) / s.heroes.reduce((a, h) => a + h.maxHp, 0);
    const by = (t) => opts.filter((id) => BP.RunMap.node(s, id).type === t);
    // 06.12: как игрок в StS — магазин и ивенты охотно, элита при хорошем ХП (до 2 за забег), костёр при плохом
    const elites = s.run.elites || 0, wantElite = hp > 0.7 && elites < 2;
    const pref = hp < 0.5 ? ["mforge", "camp", "shop", "treasure", "temple", "event", "chapel", "w2", "forge", "w3", "elite"]
      : wantElite ? ["mforge", "treasure", "temple", "shop", "elite", "event", "chapel", "w3", "forge", "w2", "camp"]
      : ["mforge", "treasure", "temple", "shop", "event", "chapel", "w2", "forge", "w3", hp < 0.65 ? "camp" : "elite", hp < 0.65 ? "elite" : "camp"];
    for (const t of pref) { const l = by(t); if (l.length && (t !== "forge" || Math.random() < 0.6)) { if (t === "elite") s.run.elites = elites + 1; return rand(l); } }
    return rand(opts);
  }
  // Награда: случайный вариант (как средний игрок). Кузница: колода больше 7 — удалить базовую карту, иначе усилить
  function botMeta(s) {
    if (s.phase === "reward") s.heroes.forEach((h) => { const n = (s.reward.offers[h.id] || []).length; if (!s.reward.picks[h.id]) act(s, { a: "rewardPick", hero: h.id, idx: n ? Math.floor(Math.random() * n) : -1 }); });
    if (s.phase === "forge") s.heroes.forEach((h) => {
      if (s.forge.done[h.id]) return;
      const cards = h.runCards || [], basic = cards.filter((c) => c.cost <= 1 && !c.upgraded && (s.config.meta.start[h.id] || {})[c.id] >= 3);
      if (cards.length > 7 && basic.length) act(s, { a: "forge", hero: h.id, card: rand(basic).spec, op: "remove" });
      else { const up = cards.filter((c) => BP.Meta.canForgeUp(s, h, c)); act(s, up.length ? { a: "forge", hero: h.id, card: rand(up).spec, op: "up" } : { a: "forge", hero: h.id, op: "skip" }); }
    });
    if (s.phase === "mforge") s.heroes.forEach((h) => { // мердж-кузня: случайный допустимый мердж (70%), иначе пропуск
      if (s.mforge.done[h.id]) return;
      const p = Math.random() < 0.7 ? BP.MForge.randomMerge(s, h.id) : null;
      if (!p || act(s, { a: "mforge", hero: h.id, card: p[0], ally: p[1], allyCard: p[2] })) act(s, { a: "mforge", hero: h.id, skip: true });
    });
    if (s.phase === "node") BP.Nodes.bot(s, act); // Wide Range 2.0: костёр / магазин / ивент
    act(s, { a: "metaReady" });
  }

  function runOnce(cfg, bot) {
    const s = BP.Engine.createRun(cfg, { host: { name: "bot" } });
    s.heroes.forEach((h) => (h.owner = "host"));
    act(s, { a: "start" });
    const maxTotal = () => s.heroes.reduce((a, h) => a + h.maxHp, 0);
    const fights = [], cards = {}, mech = {}; // правки 25.11: mech — розыгрыши и мерджи по механикам (build карт), mfx — сработавшие эффекты мерджа
    const mc = (t) => (mech[t] = mech[t] || { played: 0, merged: 0 });
    const cc = (id) => (cards[id] = cards[id] || { seen: 0, played: 0, merged: 0 });
    let cur = null;
    const turnFn = BOT_TURN[bot];
    const hpNow = () => s.heroes.reduce((a, h) => a + (h.alive ? h.hp : 0), 0);
    const end = () => {
      cur.lost = (cur.hpStart - hpNow()) / maxTotal();
      cur.turns = s.turn;
      cur.deaths = s.heroes.filter((h) => !h.alive).length;
      fights.push(cur); cur = null;
    };
    for (let guard = 0; guard < 3000; guard++) {
      if (s.phase === "players" || s.phase === "enemies") {
        if (!cur) cur = { hpStart: hpNow(), kind: s.enc && s.enc.kind, name: s.enc && s.enc.name };
        if (s.turn > 30) { s.phase = "lost"; continue; }
        if (s.phase === "players") {
          s.heroes.forEach((h) => { if (h.alive) h.hand.forEach((c) => cc(c.id).seen++); });
          turnFn(s);
        }
        if (s.phase === "players") {
          s.players.host.ready = false;
          act(s, { a: "ready" });
        }
        while (BP.Engine.enemyStep(s)) {}
        s.log.forEach((l) => {
          if (!l.card || !cur) return;
          const tags = ((s.config.cards[l.card] || {}).build || []).concat((s.config.cards[l.card] || {}).power ? ["power"] : []);
          if (l.merge) { cc(l.card).merged++; cur.merges = (cur.merges || 0) + 1; if (l.evolve) cur.evolves = (cur.evolves || 0) + 1; tags.forEach((t) => mc(t).merged++); if (/сработало/.test(l.detail || "")) mc("эффект мерджа").merged++; }
          else { cc(l.card).played++; tags.forEach((t) => mc(t).played++); }
        });
        s.log = []; s.fx = [];
        continue;
      }
      if (cur) end();
      if (s.phase === "map") { act(s, { a: "mapVote", node: botNode(s, BP.RunMap.options(s)) }); act(s, { a: "mapGo" }); continue; }
      if (["reward", "forge", "mforge", "camp", "node"].includes(s.phase)) { botMeta(s); continue; }
      if (s.phase === "won") { act(s, { a: "next" }); continue; } // старый режим без меты
      break;
    }
    const win = s.phase === "victory";
    const finalHp = hpNow();
    return { win, fights, cards, mech, runLost: win ? 1 - finalHp / maxTotal() : null, deck: s.run ? s.heroes.map((h) => s.run.decks[h.id].length) : null };
  }

  // ---------- сводка по многим забегам ----------
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

  function summarize(cfg, runs) {
    const wins = runs.filter((r) => r.win).length;
    const allF = [].concat(...runs.map((r) => r.fights));
    // beta-meta: разбивка по видам боя (Стычка, Бой, Элита, Босс); старый режим — по номеру боя
    const kinds = cfg.meta ? Object.keys(cfg.meta.fights) : (cfg.encounters || []).map((e, i) => i);
    const kindOf = (f, i) => (cfg.meta ? f.kind : i);
    const per = [];
    kinds.forEach((k) => {
      const fs = [].concat(...runs.map((r) => r.fights.filter((f, i) => kindOf(f, i) === k)));
      const wipes = runs.filter((r) => !r.win && r.fights.length && kindOf(r.fights[r.fights.length - 1], r.fights.length - 1) === k).length;
      per.push({ name: cfg.meta ? cfg.meta.fights[k].name : cfg.encounters[k].name, reach: runs.filter((r) => r.fights.some((f, i) => kindOf(f, i) === k)).length / runs.length,
        wipe: wipes / runs.length, lost: avg(fs.map((f) => f.lost)), turns: avg(fs.map((f) => f.turns)), deaths: avg(fs.map((f) => f.deaths)), count: fs.length / runs.length });
    });
    const worst = per.slice().sort((a, b) => b.wipe - a.wipe)[0];
    const wl = runs.filter((r) => r.win).map((r) => r.runLost).sort((a, b) => a - b);
    // По картам: perFight — сыграна за бой в среднем; playRate — доля «лежала в руке → сыграна» (главная метка)
    const cards = {};
    runs.forEach((r) => Object.entries(r.cards).forEach(([id, c]) => {
      const t = (cards[id] = cards[id] || { seen: 0, played: 0, merged: 0 });
      t.seen += c.seen; t.played += c.played; t.merged += c.merged;
    }));
    Object.values(cards).forEach((c) => {
      c.perFight = allF.length ? c.played / allF.length : 0;
      c.playRate = c.seen ? Math.min(1, c.played / c.seen) : null;
      c.mergeRate = c.seen ? Math.min(1, c.merged / c.seen) : null;
    });
    return {
      runs: runs.length, winRate: runs.length ? wins / runs.length : 0,
      worstFight: worst && worst.wipe > 0 ? worst.name : null,
      hpPerFight: avg(allF.map((f) => f.lost)),
      runLost: wl.length ? { avg: avg(wl), p10: wl[Math.floor(wl.length * 0.1)], p90: wl[Math.floor(wl.length * 0.9)] } : null,
      turnsPerFight: avg(allF.map((f) => f.turns)),
      mergesPerFight: avg(allF.map((f) => f.merges || 0)),
      evolvesPerFight: avg(allF.map((f) => f.evolves || 0)),
      deathsPerRun: avg(runs.map((r) => r.fights.reduce((a, f) => a + f.deaths, 0))),
      fightsPerRun: avg(runs.map((r) => r.fights.length)),
      deckSize: runs[0] && runs[0].deck ? avg([].concat(...runs.map((r) => r.deck))) : null,
      fights: per, cards,
      mech: (() => { const m = {}; runs.forEach((r) => Object.entries(r.mech || {}).forEach(([k, v]) => { const t = (m[k] = m[k] || { played: 0, merged: 0 }); t.played += v.played; t.merged += v.merged; }));
        Object.values(m).forEach((t) => { t.played /= allF.length || 1; t.merged /= allF.length || 1; }); return m; })(),
    };
  }

  // Метка карты по доле «была в руке → сыграна»: почти всегда / норм / почти не берут
  function verdict(c) {
    if (!c || c.playRate === null) return null;
    if (c.playRate >= 0.6) return "good";
    if (c.playRate >= 0.3) return "ok";
    return "bad";
  }

  return { BOTS: Object.keys(BOT_TURN), runOnce, summarize, verdict };
})();
