// Отрисовка боя: поле врагов, фишки героев, руки всех героев внизу, верхняя панель, лог.
window.BP = window.BP || {};

BP.UIGame = (function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const icon = (n, cls) => BP.Icons.svg(n, cls);
  const corridors = (state) => ["A", "C"].includes(state.config.tests.enemyTargeting); // C — коридоры + фокус (правки 26.11)

  function sizes() {
    const compact = window.innerHeight <= 860, big = window.innerHeight >= 1000;
    return { compact, handH: big ? 280 : compact ? 224 : 248, tokensH: compact ? 84 : 104, cardW: big ? 126 : compact ? 92 : 112, logW: BP.UI.ui.showLog ? 330 : 0 };
  }

  function geometry(state) {
    const r = state.config.rules, z = sizes();
    const availW = Math.min(window.innerWidth - z.logW - 2 * 190, 1300);
    const availH = window.innerHeight - 54 - z.handH - z.tokensH - 76;
    // Хексы ровной стороной к героям: ширина hw (угол–угол), высота hh = hw·0.866, шаг колонок 0.75·hw,
    // нечётные колонки (1, 3, 5) сдвинуты на полхекса назад (вверх).
    const wUnits = 0.75 * (r.cols - 1) + 1, hUnits = 0.866 * (r.rows + 0.5);
    const hw = Math.max(80, Math.min(230, availW / wUnits, availH / hUnits));
    const hh = hw * 0.866;
    return { hw, hh, width: hw * wUnits, height: hh * (r.rows + 0.5), cols: r.cols, rows: r.rows };
  }

  function cellPos(g, col, row) {
    // row 1 (задний) сверху, row 0 (передний) снизу; нечётные колонки выше на полхекса
    const top = (g.rows - 1 - row) * g.hh + (Math.abs(col) % 2 === 1 ? 0 : g.hh / 2);
    const left = col * 0.75 * g.hw;
    return { left, top };
  }

  function heroName(state, id) { const h = state.heroes.find((x) => x.id === id); return h ? h.name : "?"; }
  function heroIcon(state, h) { const hc = state.config.heroes.find((x) => x.id === h.id); return (hc && hc.icon) || "helm"; }
  // Цвет героя = цвет его коридора (lane0..2) — им же подсвечены его карты в режиме общей колоды
  const heroIdx = (state, id) => state.heroes.findIndex((x) => x.id === id);
  function portrait(state, h, sm) {
    return `<div class="portrait hc${heroIdx(state, h.id)} ${sm ? "sm" : ""}">${icon(heroIcon(state, h))}</div>`;
  }
  // Значки оружия и щита героя
  function weaponsHtml(state, h) {
    const hc = state.config.heroes[heroIdx(state, h.id)] || {};
    return `<span class="wicons">${(hc.weapons || []).map((wid) => { const w = state.config.weapons[wid] || {}; return `<span class="wicon ${w.kind || ""}" title="${esc((w.kind === "shield" ? "Щит: " : "Оружие: ") + (w.name || wid))}">${icon(w.icon || "w_sword")}</span>`; }).join("")}</span>`;
  }

  function intentHtml(state, e) {
    const it = e.intent;
    if (!it) return "";
    const tgt = it.targets ? " → " + it.targets.map((id) => heroName(state, id)).join(", ") : "";
    const taunt = it.taunted ? " (вызов)" : "";
    switch (it.type) {
      case "stunned": return `<div class="intent stun">💫 оглушён</div>`;
      case "covered": return `<div class="intent covered">🚫 закрыт, ждёт</div>`;
      case "attack": return `<div class="intent atk">⚔ ${it.damage}${it.hits > 1 ? "×" + it.hits : ""}${it.armor ? ` ⬢+${it.armor}` : ""}${esc(tgt)}${taunt}</div>`;
      case "disable": return `<div class="intent curse">⛓ выведет${esc(tgt)}</div>`;
      case "arriving": return `<div class="intent covered">👀 осматривается</div>`;
      case "block": return `<div class="intent def">🛡 +${it.amount}</div>`;
    }
    return BP.Foes.badge(state, e, it) || "";
  }

  // merge-7: одна полоска врага — ХП красным, броня синим. 13.11: число — общий запас (ХП + броня), рядом ⬢ броня. Блок — отдельно 🛡
  function enemyBar(e) {
    const total = Math.max(1, e.maxHp + Math.max(e.armor, e.maxArmor || 0));
    const hp = (100 * e.hp) / total, ar = (100 * e.armor) / total;
    return `<div class="bar hpar" title="ХП ${e.hp}/${e.maxHp}${e.armor ? `, броня ${e.armor} (не сгорает, урон сначала идёт в неё)` : ""}"><i class="hp" style="width:${hp}%"></i><i class="ar" style="left:${hp}%;width:${ar}%"></i>
      <span>${e.hp + e.armor}${e.armor ? ` <b>⬢${e.armor}</b>` : ""}</span></div>${e.block ? `<div class="ehp"><span class="eblock">🛡${e.block}</span></div>` : ""}`;
  }

  function renderField(state) {
    const g = geometry(state), lanes = corridors(state), rf = BP.Reinforce.info(state);
    let html = `<div class="field" style="width:${g.width}px;height:${g.height}px;--hw:${g.hw}px">`;
    for (let row = g.rows - 1; row >= 0; row--) {
      for (let col = 0; col < g.cols; col++) {
        const p = cellPos(g, col, row);
        const lane = lanes ? ` lane${BP.Hex.laneOf(col, g.cols)}` : "";
        const e = state.enemies.find((x) => x.alive && x.col === col && x.row === row);
        if (e) {
          const ed = state.config.enemies[e.type] || {};
          const badges = BP.Status.chips(BP.Status.enemy(state, e), "enemy", e.uid); // правки 25.11: статусы значками с подсказкой (js/status.js)
          html += `<div class="hex enemy row${row}${lane} ${state.actingEnemy === e.uid ? "acting" : ""}" data-drop="enemy" data-tip="enemy" data-enemy="${e.uid}" data-col="${col}" data-row="${row}" style="left:${p.left}px;top:${p.top}px">
            <div class="inner"><div class="etype">${ed.melee ? "мили" : "дальн."}</div><div class="ename">${esc(e.name)}</div>
            ${enemyBar(e)}${intentHtml(state, e)}<div class="badges">${badges}</div></div>
            <div class="preview"></div></div>`;
        } else {
          // подкрепление (js/reinforce.js): клетка, куда выйдет враг в начале следующего хода
          const mk = rf && rf.marks.find((m) => m.col === col && m.row === row);
          const tr = BP.Wide2 && BP.Wide2.trapAt(state, col, row); // ловушка лучника (js/wide2.js)
          const label = (tr ? `<span class="incoming-mark" title="${esc(BP.Wide2.TRAP[tr.kind].name)}">${BP.Wide2.TRAP[tr.kind].icon} ${esc(BP.Wide2.TRAP[tr.kind].name)}</span>` : "") + (mk ? `<span class="incoming-mark">⚠ ${esc((state.config.enemies[mk.type] || {}).name || mk.type)}</span>` : tr ? "" : `<span class="rowlabel">${row === 0 ? "передний" : row === g.rows - 1 ? "задний" : "средний"}</span>`);
          html += `<div class="hex row${row}${lane}${mk ? " incoming" : ""}" data-drop="cell" data-col="${col}" data-row="${row}" style="left:${p.left}px;top:${p.top}px">
            <div class="inner">${label}</div><div class="preview"></div></div>`;
        }
      }
    }
    if (rf) html += `<div class="reinf" title="Подкрепление врагов: выходят на помеченные ⚠ клетки — через несколько ходов или сразу, как только поле зачищено">👹 ${rf.waves ? `Волна ${rf.wave}/${rf.waves} · следующая` : `Подкрепление: ${rf.left} ·`} ${rf.inTurns === 1 ? "в начале след. хода" : `через ${rf.inTurns} хода`}</div>`;
    return html + `</div>`;
  }

  function incomingFor(state, hero) {
    let dmg = 0;
    state.enemies.forEach((e) => {
      if (e.alive && e.intent && e.intent.type === "attack" && (e.intent.targets || []).includes(hero.id)) dmg += BP.Foes.heroDmg(hero, e.intent.damage) * (e.intent.hits || 1);
    });
    return dmg;
  }

  // 13.11: полоска героя как у врагов — ХП красным, стартовый блок фиолетовым, блок синим (урон съедает справа налево:
  // блок → стартовый блок → ХП). Число — общий запас, рядом иконки стартового блока и блока.
  // Полишинг 06.12: «Передачи» — синие кружки слева от ХП: сколько карт герой ещё может отдать в мердж в этот ход
  function gives(state, h) {
    if (!(state.config.tests.merge || {}).simple || !h.alive) return "";
    const max = Math.max((state.config.tests.merge.gives ?? 1) + (h.givesBonus || 0), h.gives || 0);
    return `<span class="pips gives" title="Передачи: сколько карт ещё можно отдать в мердж в этот ход">${Array.from({ length: max }, (_, k) => `<i class="${k < (h.gives || 0) ? "on" : ""}"></i>`).join("")}</span>`;
  }
  function hpBar(h) {
    const sb = h.startBlock || 0, b = h.block || 0;
    const total = Math.max(1, h.maxHp + Math.max(sb, h.startBlockMax || 0) + b);
    const w = (x) => (100 * x) / total, hp = w(h.hp), sw = w(sb);
    const title = `ХП ${h.hp}/${h.maxHp}${sb ? `, стартовый блок ${sb} (сгорает последним)` : ""}${b ? `, блок ${b} (сгорает первым)` : ""}`;
    return `<div class="bar hpar hero-bar" title="${title}"><i class="hp" style="width:${hp}%"></i><i class="sb" style="left:${hp}%;width:${sw}%"></i><i class="ar" style="left:${hp + sw}%;width:${w(b)}%"></i>
      <span>${h.hp + sb + b}${sb ? ` <b class="sbn">⛨${sb}</b>` : ""}${b ? ` <b>🛡${b}</b>` : ""}</span></div>`;
  }

  // Фишки героев под полем: каждая стоит под своим коридором
  function renderTokens(state, myPid, ui) {
    const g = geometry(state), lanes = corridors(state);
    let html = `<div class="heroes" style="width:${g.width}px">`;
    state.heroes.forEach((h, i) => {
      const owner = state.players[h.owner];
      const inc = incomingFor(state, h);
      // card-mechanics-1: выведен Жрецом, промах (Дымовая завеса), бафы Силы и Стойкости
      // статусы героя значками (правки 25.11, js/status.js): наведи — что делает, сколько ходов осталось
      // правки 30.11: благословения (на весь забег) — строкой НАД фишкой; внизу фишки — статусы на бой, за чертой — на ход
      const sts = BP.Status.hero(state, h), C = (only) => BP.Status.chips(sts, "hero", h.id, only);
      const bless = C(["run"]), stF = C(["fight"]), stT = C(["turn"]);
      const tgt = state.actingTargets && state.actingTargets.includes(h.id) ? "targeted" : "";
      html += `<div class="hero token ${lanes ? "lane" + i : ""} ${h.owner === myPid ? "mine" : ""} ${ui.activeHero === h.id ? "active" : ""} ${h.alive ? "" : "dead"} ${tgt}" data-drop="hero" data-tip="hero" data-hero="${h.id}" style="width:${g.width / 3 - 14}px">
        ${portrait(state, h)}
        <div class="tinfo">
          <div class="hname">${esc(h.name)} ${weaponsHtml(state, h)} ${state.phase === "players" && owner ? `<span class="readytag">${owner.ready ? "✅" : "⏳"}</span>` : ""}</div>
          ${hpBar(h)}
          <div class="stats"><span title="Блок (сгорает после хода врагов)">🛡 ${h.block}</span>${h.startBlock ? `<span title="Стартовый блок — как доп. ХП на бой">⛨ ${h.startBlock}</span>` : ""}${inc ? `<span class="incoming">⚔ ${inc}</span>` : ""}</div>
        </div>
        ${bless ? `<div class="bless-row">${bless}</div>` : ""}
        ${stF || stT ? `<div class="hst-row">${stF}${stF && stT ? `<i class="sep"></i>` : ""}${stT}</div>` : ""}
      </div>`;
    });
    return html + `</div>`;
  }

  function shortText(state, c) {
    return c.text;
  }

  // Мини-схема фигуры: родные клетки красные, добавленные Взрывом — жёлтые
  function shapeMini(c) {
    const zone = c.zoneSteps && c.zoneSteps.length ? c.zoneSteps : null;
    if (c.area !== "shape" && !zone) return "";
    return BP.Icons.shapeSvg(c.area === "shape" ? c.shapeSteps : [[]], 0, zone);
  }


  // Серая карта — герой не может сыграть её сейчас (не хватает энергии / выведен из игры / пал / не ход игроков).
  // Считается одинаково для своих рук и для рук союзников — в мультиплеере все видят одно и то же.
  function grey(state, hero, c, avail) {
    if (state.phase !== "players") return false;
    return !hero.alive || hero.out || c.cost > avail || !!c.unplayable || (BP.Foes.has(hero, "entangle") && (c.effects || []).some((e) => e.type === "damage"));
  }

  function cardHtml(state, hero, c, ui, readonly, ml) {
    const avail = state.pool ? state.pool.amount : hero.energy;
    const kind = BP.Cards.kind(c), kc = BP.Icons.KIND_COLOR[kind];
    // Режим общей колоды: полоса сверху — чья карта (цвет героя) или «общая»
    let owner = "";
    if (state.shared) {
      const oi = c.shared ? -1 : heroIdx(state, c.owner || hero.id);
      owner = c.shared ? `<div class="cowner shared">общая</div>` : `<div class="cowner hc${oi}">${esc((state.heroes[oi] || hero).name)}</div>`;
    }
    const mergeOk = !readonly && BP.Gifts.mergeable(c) && BP.Cards.mergeCost(state, hero, c) <= avail;
    // обдуманный мердж (js/offer.js): выбранную свою карту можно выложить для мерджа, если в игре есть другие игроки
    const off = BP.Offer.offered(state, hero), isOff = !!off && off.uid === c.uid;
    const others = BP.Offer.on(state) && state.heroes.some((x) => x.alive && x.id !== hero.id); // 08.12: и в соло
    const offerBtn = !readonly && others && ui.selected === c.uid && (isOff || BP.Wide.mergeable(c)) && (!c.donor || c.multiMerge || BP.Wide.multi(state) || BP.Wide.simple(state))
      ? `<button class="offer-btn ${isOff ? "" : "primary"}" data-act="offer" data-hero="${hero.id}" data-card="${isOff ? "" : c.uid}">${isOff ? "✕ Убрать со стола" : "⇪ Выложить для мерджа"}</button>` : "";
    const cls = ["card", "k-" + kind, state.shared ? (c.shared ? "is-shared" : "is-own") : "", readonly ? "readonly" : "", grey(state, hero, c, avail) ? "unaffordable" : "", mergeOk ? "can-merge" : "", ui.selected === c.uid ? "selected" : "", c.id && /^unity/.test(c.id) ? "test" : "", c.questCard ? "quest-card" : "",
      // эволюция (js/evolve.js): золотая рамка — эволюционная, фиолетовое свечение — можно эволюционировать сейчас
      BP.Evolve.evolvable(state, c) ? "evo" : "", hero.alive && BP.Evolve.ready(state, hero, c) ? "evo-ready" : "", c.evolvedFrom ? "evolved" : "",
      isOff ? "offered" : ""].join(" ");
    const needsBtn = !readonly && ui.selected === c.uid && (c.target === "none" || c.target === "self");
    const ci = BP.Cards.critInfo(hero, c);
    const crit = ci ? `<div class="crit ${ci.willCrit ? "on" : ""}">${ci.willCrit ? "💥 КРИТ" : `💥 через ${ci.left}`}</div>` : "";
    // merge-7: мерджимые карты цветные (цвет дара; без дара — общий фиолетовый), немерджимые — обычные
    const gc = BP.Gifts.mergeable(c) ? (c.gift && (state.config.gifts[c.gift] || {}).color) || "#7a6aa8" : "";
    return `<div class="${cls}${gc ? " gifted" : ""}" data-card="${c.uid}" data-hero="${hero.id}" data-drop="merge" data-tip="card" style="--kc:${kc};${gc ? `--gc:${gc};` : ""}${ml ? `margin-left:${ml}px` : ""}">
      ${BP.Icons.costHtml(c)}${BP.Icons.statsHtml(c, state, hero)}${owner}${c.questCard ? `<div class="qbadge" title="Квестовая: одноразовая, не сгорает в конце хода">?</div>` : ""}
      <div class="cart" title="${esc(BP.Icons.KIND_LABEL[kind])}">${icon(c.icon)}${shapeMini(c)}${crit}</div>
      <div class="cname">${esc(c.name)}</div>
      ${BP.CardTip.faceHtml(state, hero, c)}
      ${c.merged ? `<div class="cmerged"${c.preMerge ? ' title="Мердж на один ход: в конце хода карта станет прежней"' : ""}>★${c.merged > 1 ? c.merged : ""}${c.preMerge ? "⏳" : ""}</div>` : ""}
      ${BP.Gifts.isOn(state) && c.gift ? `<div class="cgift">🎁${esc(BP.Gifts.labels(state, c).ownIcon)}</div>` : ""}
      ${needsBtn ? `<button class="play-btn primary" data-act="play-self">▶ Сыграть</button>` : ""}${offerBtn}
      ${isOff ? `<div class="offer-tag">выложена для мерджа</div>` : ""}
    </div>`;
  }

  // Руки всех трёх героев внизу экрана — переключаться не нужно
  function renderHands(state, myPid, ui) {
    const z = sizes(), lanes = corridors(state);
    const secW = (window.innerWidth - z.logW) / 3 - 22;
    const html = state.heroes.map((h, i) => {
      const owner = state.players[h.owner];
      const readonly = h.owner !== myPid || state.phase !== "players" || !h.alive;
      // Рука рассчитана на drawPerTurn карт. Больше — карты накладываются (как в Hearthstone), ширина не растёт.
      const n = h.hand.length, gap = 8, hs = state.config.rules.drawPerTurn || 4;
      const handW = Math.min(secW, Math.max(hs, 1) * z.cardW + (hs - 1) * gap);
      const over = n > 1 ? Math.min(gap, (handW - n * z.cardW) / (n - 1)) : gap;
      let cards = h.alive ? (h.hand.map((c, k) => cardHtml(state, h, c, ui, readonly, k ? over : 0)).join("") || `<span class="muted small">Рука пуста</span>`) : `<span class="muted">пал в бою</span>`;
      // обдуманный мердж (js/offer.js): рука другого игрока скрыта — рубашки и выложенная карта
      const hidden = h.alive && BP.Offer.hidden(state, h, myPid);
      if (hidden) {
        const off = BP.Offer.offered(state, h), backs = h.hand.length - (off ? 1 : 0);
        cards = `<div class="cbacks" title="Карты союзника скрыты (обдуманный мердж). Попроси его выложить карту для мерджа.">${Array.from({ length: Math.min(backs, 8) }, () => "<i></i>").join("")}<span>${backs} ${backs === 1 ? "карта" : backs < 5 ? "карты" : "карт"}</span></div>`
          + (off ? cardHtml(state, h, off, ui, true, 0) : `<span class="muted small offer-none">ничего не выложено</span>`);
      }
      const maxE = state.config.rules.energy;
      const en = state.pool ? `<span class="pool">⚡ пул ${state.pool.amount}</span>` : `<span class="pips">${Array.from({ length: Math.max(maxE, h.energy) }, (_, k) => `<i class="${k < h.energy ? "on" : ""}"></i>`).join("")}</span>`;
      return `<div class="hsec ${lanes ? "lane" + i : ""} ${h.owner === myPid ? "mine" : ""} ${ui.activeHero === h.id ? "active" : ""} ${h.alive ? "" : "dead"}" data-drop="hero" data-hero="${h.id}">
        <div class="hsec-head">
          ${portrait(state, h, true)}
          <div class="hs-name"><b>${esc(h.name)} ${weaponsHtml(state, h)}</b><span class="muted small">${owner ? esc(owner.name) : "без игрока"}${h.away && state.players[h.away] ? ` за ${esc(state.players[h.away].name)} (нет связи)` : ""}${h.owner !== myPid ? " · смотреть" : ""}</span></div>
          ${gives(state, h)}${hpBar(h)}${en}
          <span class="pile" title="${state.shared ? "Своя колода (оружие и щит) / свой сброс" : "Колода / сброс"}">🂠 ${h.draw.length} · ♻ ${h.discard.length}</span>
        </div>
        <div class="hand ${over < 0 && !hidden ? "overlap" : ""} ${hidden ? "hidden-hand" : ""}">${cards}</div>
      </div>`;
    }).join("");
    return `<div class="handbar">${html}</div>`;
  }

  function renderSide(state, myPid) {
    const me = state.players[myPid];
    const iNeedReady = state.heroes.some((h) => h.owner === myPid && h.alive);
    const readyBtn = iNeedReady && state.phase === "players"
      ? `<button class="readybtn ${me && me.ready ? "" : "primary"}" data-act="ready">${me && me.ready ? "Отменить готовность" : "Готов ✔"}</button>`
      : `<div class="muted">${state.phase === "enemies" ? "Ходят враги…" : ""}</div>`;
    const lost = BP.Session.reconnecting ? `<div class="chip reconnecting">📡 Нет связи с хостом — переподключаюсь…</div>` : "";
    return `<div class="board-side">${lost}${readyBtn}${BP.Session.isHost() && state.phase === "players" && BP.Session.role !== "local" ? `<button class="small" data-act="force-end">Завершить ход за всех</button>` : ""}</div>`;
  }

  function lastEnemyLine(state) {
    const l = state.log[state.log.length - 1];
    return l && state.actingEnemy ? `${l.who} ${l.what}${l.detail ? " — " + l.detail : ""}` : "Ход врагов";
  }

  function renderTop(state) {
    const enc = state.enc || {};
    const insp = state.inspire ? `<span class="chip inspire" title="Воодушевление: следующая атака любого героя пати бьёт сильнее">📯 +${state.inspire * 50}% следующей атаке</span>` : "";
    const pool = state.pool ? `<span class="chip pool">⚡ Общий пул: ${state.pool.amount}</span>` : "";
    const shared = state.shared ? `<span class="chip shared" title="Общая колода / общий сброс">🂠 Общая колода ${state.shared.draw.length} · ♻ ${state.shared.discard.length}</span>` : "";
    const req = BP.Engine.requiredPlayers(state);
    const ready = state.phase === "players" ? `<span class="ready-list row">${req.map((pid) => { const p = state.players[pid]; return p ? `<span class="chip ${p.ready ? "ok" : ""}">${p.ready ? "✅" : "⏳"} ${esc(p.name)}</span>` : ""; }).join("")}</span>` : (state.phase === "enemies" ? `<span class="chip enemy-line">👹 ${esc(lastEnemyLine(state))}</span>` : "");
    const roomInfo = BP.Session.code ? `<span class="chip" title="Код комнаты">🔑 ${esc(BP.Session.code)}</span>` : `<span class="chip">локально</span>`;
    return `<div class="topbar">
      <span class="title">${state.run ? `Этаж ${state.run.floor}/${state.config.meta.map.floors + 1} · ${esc(enc.name || "")}` : `Бой ${state.fightIndex + 1}/${state.config.encounters.length}: ${esc(enc.name || "")}`}</span>
      <span class="chip">Ход ${state.turn}</span>${pool}${shared}${insp}
      <span class="grow"></span>${ready}${roomInfo}
      <span class="chip" data-tip="targeting">Цели врагов: ${state.config.tests.enemyTargeting === "C" ? "коридоры + фокус" : corridors(state) ? "коридоры" : "любой"}</span>
      ${BP.Session.isHost() ? `<button data-act="settings">⚙</button>` : ""}
      <button data-act="deck-view" title="Что лежит в колодах (порядок скрыт)">🂠 Колода</button>
      <button data-act="discard-view" title="Что лежит в сбросах">♻ Сброс</button>
      ${state.run ? `<button data-act="upgrades-view" title="Улучшения героев и список всех возможных">⬆ Улучшения</button>` : ""}
      ${state.summary ? `<button data-act="show-summary">Итоги боя</button>` : ""}
      <button data-act="toggle-log">📜 Лог</button>
    </div>`;
  }

  function renderLog(state) {
    const items = state.log.slice(-150).map((l) => `<div class="entry"><span class="muted">[${l.fight}/${l.turn}]</span> <span class="who">${esc(l.who)}</span> ${esc(l.what)}${l.detail ? ` <span class="det">— ${esc(l.detail)}</span>` : ""}</div>`).join("");
    return `<div class="logpanel"><div class="head"><b class="grow">Лог</b><button class="small" data-act="log-csv">CSV</button><button class="small" data-act="log-json">JSON</button></div>
      <div class="entries" id="log-entries">${items}</div></div>`;
  }

  function render(state, myPid, ui) {
    return `<div class="game ${ui.showLog ? "with-log" : ""}">
      ${renderTop(state)}
      <div class="board" id="board"><div class="board-hint" id="board-hint"></div>${renderField(state)}${renderTokens(state, myPid, ui)}${renderSide(state, myPid)}</div>
      ${ui.showLog ? renderLog(state) : ""}
      ${renderHands(state, myPid, ui)}
    </div>`;
  }

  return { render, renderLog, geometry, cellPos, esc, heroName, intentHtml, shortText };
})();
