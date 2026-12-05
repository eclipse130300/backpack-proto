// =====================================================================
//  BACKPACK RPG — КОНФИГ ПРОТОТИПА
//  Здесь все числа, карты, оружие, герои, враги, бои и переключатели тестов.
//  Править можно прямо на github.com: открыть файл → карандаш → Save (Commit).
//  Правила: текст в "кавычках", числа без кавычек, true/false без кавычек,
//  после каждого поля запятая. Строки, начинающиеся с //, — комментарии.
//  Быстрые правки во время сессии — кнопка «Настройки» в игре (у хоста).
// =====================================================================
window.GAME_CONFIG = {
  // Версия конфига. Если поменялась, старые «Настройки» хоста из браузера не применяются (иначе в них нет новых полей).
  version: 29,   // wide-range, правки 05.12: «яркие билды» — Power Натиск/Наводчик/Терпение/Мастер ловушек/Мастер стрел, Вызов, Кровь одного героя; 04.12: правки с доски «Пулы карт» (эффекты мерджа, улучшения, Ловкач, Передача); 30.11: благословения над героем, ведро новых карт (до 2 копий), ×2 второй карты, Предвидение, Статусные билды (Кости)

  // ---------- Базовые правила боя ----------
  rules: {
    cols: 6, rows: 3,            // wide-range (24.11, тест): поле 6×3 — 6 колонок по 3 клетки строго друг за другом (было 6×2).
                                 // Передний прикрывает всех, кто стоит за ним в колонке
    drawPerTurn: 4,              // РЕШЕНО (17.10): в начале хода каждый герой берёт ровно N карт (не «до N»). Несгоревшая квестовая карта
                                 // остаётся сверху — тогда в руке 5. Предела руки пока нет (рука рассчитана на 4 карты, больше — накладываются)
    energy: 3,                   // энергия героя каждый ход
    // merge-6 (10.11): добивки до минимума больше нет — стартовая колода как в Slay the Spire (базовые удары по 4 копии).
    minDeck: 0,                  // минимум карт в колоде; недобор = слабые удары ОРУЖИЯ героя (weapons.*.weakCard). 0 — не добивать
    fillerCard: "weak_strike",   // запасная добивка: герою без weakCard у оружия; в общей колоде — «слабый удар», который подстраивается под вытянувшего героя
    endFightDelayMs: 2500,       // после конца боя экран ~2.5 с заблокирован (досмотреть цифры урона), потом окно итогов
    critMultiplier: 2,           // множитель крита
    // card-mechanics-1 (21.10): условного крита ×2 по оглушённому/толкнутому больше нет. Вместо него:
    // wide-range (24.11): столкновение — общее правило: толкнули врага в другого врага — ОБА получают стак Уязвимости
    // (край поля не считается). Уязвимость: +collisionBonus урона за стак до конца хода игроков (2 стака = +100%).
    // Складывается с критом (×2 + 50% = ×2.5). Уязвимость с карт — те же стаки.
    collisionBonus: 0.5,
    collisionDamage: 0,          // урон обоим при столкновении (wide-range: 0 — урона нет, только Уязвимость)
    partyHand: 15,               // wide-range (24.11): максимум карт в руках всей пати; добор сверх лимита сгорает (уходит в сброс)
    markBonus: 0.5,              // Метка: следующий удар по врагу +50%
    bloodEvery: 15,              // 04.12 (тест Крови): каждые 15 кровавого урона героя — он лечится на bloodHeal
    bloodHeal: 4,
    weakFactor: 0.5,             // Слабость врага: его ближайшая атака ×0.5
    // 27.11: урон врагов растёт с ходами — бой нельзя тянуть. С хода from каждый ход +per к урону ударов (складывается):
    //   ход 4 — +25%, ход 5 — +50%, ход 6 — +75%… Видно на враге значком «Ярость боя». per: 0 — выключено.
    enemyRamp: { from: 4, per: 0.25 },
    // РЕШЕНО: мили (и герои, и враги) бьют только ОТКРЫТЫХ — тех, кого никто не прикрывает спереди.
    // РЕШЕНО (17.10): хексы смотрят на героев ровной стороной, задний враг стоит прямо за передним в своей колонке
    // и закрыт, только если клетка прямо перед ним занята. Соседние колонки сдвинуты на полхекса (0, 2, 4 ближе к героям).
    // Героев никто не прикрывает: враги-дальники и открытые враги-мили бьют их свободно.
    // Враги не шагают: стоят на месте (шаг как часть скилла — на будущее).
    enemyStepDelayMs: 900,       // пауза между действиями врагов (мс), чтобы было видно, кто что сделал
    hpCarriesOver: true,         // ХП переносится между боями (лечения нет)
    reviveHp: 20                 // павший герой встаёт к следующему бою с таким ХП (заглушка: смерть героя ещё не решена)
  },

  // ---------- Переключатели тестов ----------
  tests: {

    // Цели врагов: "A" — коридоры: враг бьёт героя своего коридора (по 2 колонки на героя, подсвечены цветом),
    //              "B" — любой враг может выбрать любого героя (случайно).
    //              "C" — фокус (правки 26.11): как "A", но каждый ход у врагов есть «жертва» — один герой, по которому
    //                    часть врагов (focusChance) бьёт вместо своего коридора. Бывают ходы, когда всё летит в одного героя.
    enemyTargeting: "C", focusChance: 0.45,

    // Мердж (merge-7, 12.11): перетащить свою карту на карту в руке союзника. Подробно — js/gifts.js.
    //   Отданная карта передаёт часть своего урона (donorDamage) и свои дары. Дары без шкалы: сколько закинули, столько работает.
    //   Защита в защиту — передаётся часть блока. Атаку в защиту нельзя, поддержку мерджить нельзя,
    //   толчок в карту с притяжением нельзя. Немерджимая карта — поле noMerge: true у карты.
    // donorDamage — какая часть урона (и блока) отданной карты переходит: 0.5 = 50%, 1 = 100%
    // keepDamage — true: прибавка урона живёт до конца боя (переживает сброс); false — сгорает после розыгрыша (дары остаются)
    // lifetime — что происходит с картами после мерджа (13.11, «Lifetime after merge»):
    //   "all"   — как было: отданная карта уходит в сброс чистой, мерджнутая после розыгрыша уходит в сброс владельца
    //             вместе с бонусами и до конца боя возвращается в руку усиленной
    //   "fused" — сплав: отданная карта сгорает до конца боя (не в сброс), мерджнутая остаётся в руке и дальше ходит по колоде с бонусами
    //   "turn"  — на один ход: обе исходные карты уходят в сброс чистыми, мерджнутая живёт только этот ход —
    //             сыграли её или нет, в сброс она не попадает (вместо неё в сброс ложится исходная карта союзника)
    // aoeReceive — true: в массовку можно мерджить
    // payCost — платишь энергию своей карты за мердж (стоимость = стоимость карты)
    merge: { enabled: true, mode: "sum", payCost: true, donorDamage: 0.5, keepDamage: true, lifetime: "all", aoeReceive: false,
      // wide-range (24.11, РЕШЕНО 21.11): mode "sum" — мердж = сложение (js/wide.js). Перетащил свою карту на карту в руке союзника:
      //   урон + урон, все базовые эффекты и ключевые слова твоей карты переходят его карте и бьют по её цели. Позиционка (толчки) не переходит.
      //   Платишь стоимость своей карты. Доноров в карту — один или несколько (multiDonor ниже). После розыгрыша карты распадаются, каждая — в сброс своего владельца.
      //   Срабатывают эффекты мерджа (config.mergeFx) с цветных плашек карт.
      // unplayed — что с несыгранной смердженной картой в конце хода:
      //   "split" — распадается: обе карты уходят каждая в свой сброс | "lose" — отданная карта пропадает до конца боя
      unplayed: "split",
      // mfxFromRewards — true: карты приходят без эффектов мерджа, эффекты выпадают только наградами после боя
      //   (ограничения с fixed: true стоят всегда). false — карты сразу со своими эффектами (для теста).
      mfxFromRewards: false,
      // deliberate — «обдуманный мердж» (правки 25.11, тест против квотербека; из GDD «Режим обдуманного мерджа»):
      //   true — карты героев ДРУГИХ игроков скрыты (видно только число рубашек). Игрок кликает свою карту → «Выложить для мерджа»:
      //   карта выдвигается вперёд крупно и видна всем, любой союзник может в неё мерджнуть. Выложить можно одну карту за раз;
      //   повторный клик убирает её. Карта уходит со стола, когда её сыграли, или в конце хода. Один игрок за всех — видит всё.
      //   false — все карты союзников видны, мерджить можно прямо им в руку (как раньше).
      deliberate: true,
      // multiDonor — правки 26.11 (тест): true — в одну карту можно вмерджить несколько карт (урон и эффекты складываются);
      //   массовки и мультиудары тогда получают ровно +N урона за донора (плашки «+4» / «максимум +2»).
      //   false (правки 29.11, по умолчанию) — один хозяин и один донор. Больше доноров — только у карты с улучшением
      //   «Безлимитный мердж» (meta.upgrades.multimerge). В массовку и мультиудар урон донора идёт средним:
      //   удар = (удар хозяина + урон донора) / 2, вверх. Двойной выстрел 3×2 + карта на 10 → 7×2 = 14.
      multiDonor: false },

    // Debug (правки 29.11): enemyCycle — в подсказке врага список всех его действий по кругу (в финальной игре не будет,
    //   как в Slay the Spire видно только текущее намерение). Выключить — в «Настройках», группа Debug.
    debug: { enemyCycle: true },

    // Векторные массовки (merge-7, 12.11): у массовки своя фигура (fixedShape у карты); наводишься на клетку,
    // и фигура поворачивается в сторону курсора (6 направлений хекса). Клетки за краем поля пропадают.
    // false — фигура неподвижна.
    vectorAoe: { enabled: true },

    // Эволюция (merge-3, 20.10, эксперимент). Карта с полем evolve (эволюционная, золотая рамка) — это все карты за 2+ энергии.
    // Две эволюционные карты РАЗНЫХ героев, обе уже мерджнутые (★), светятся фиолетовым. Перетащил одну на другую —
    // та, НА КОТОРУЮ тащили, превращается в свою эволюцию (cards.<evolve>): урон обеих складывается, дары переходят.
    // Эволюция живёт до конца боя. Отданная карта уходит в сброс чистой. Подробно — js/evolve.js.
    evolution: { enabled: false },   // wide-range: эволюция как правило убрана (станет редким эффектом мерджа)

    // wide-range (24.11): стартовая броня героев (heroes.*.startBlock). false — выключена
    startBlock: { enabled: false },

    // Подкрепления (merge-3, 20.10, эксперимент): у боя есть резерв врагов (encounters.*.reserve).
    // Каждые every ходов выходят perWave врагов из резерва: сначала на свободные клетки заднего ряда, потом переднего.
    // За ход до выхода клетки помечены. Поле пустое, а резерв нет — следующая волна выходит сразу.
    // Бой выигран, когда пусто и на поле, и в резерве. Подробно — js/reinforce.js.
    // card-mechanics-1 (21.10): волна, вышедшая посреди хода игроков (поле зачистили), в этот ход не атакует
    // («осматривается»), зато получает lateArmor брони. Толкнул врага на клетку ⚠ — метка переезжает на ближайшую свободную.
    // beta-meta (11.11): every 1 — следующая волна выходит каждый ход (бои короче, ориентир по таблице времени)
    // merge-7 (12.11): every 2 — следующая волна выходит раз в 2 хода (бои длиннее, 4–8 ходов)
    reinforcements: { enabled: false, every: 2, perWave: 2, lateArmor: 5 }   // правки 25.11: бои без волн — выключено
  },

  // ---------- Дары (мердж, js/gifts.js) ----------
  // У карты поле gift — что она даст карте союзника, если её отдать (вместе с частью урона, tests.merge.donorDamage).
  // На карте каждый дар — иконка (icon) + одно число. merge-7 (12.11): сколько даров закинули, столько и работает
  // (Мощь ×2 → ×3 → ×4, Цепь 1 → 2 → 3 прыжка, Повтор +1 → +2 → +3 удара, Рикошет 100% → 200% → 300%).
  // РЕШЕНО 18.10: бусты — только простые числа. Дробное округляем вверх.
  gifts: {
    // color — цвет фона карты с этим даром и плашки дара; icon — значок на плашке
    power:  { name: "Мощь",       icon: "💪", color: "#d83a3a", text: "урон ×2 (2 дара — ×3, 3 — ×4)" },
    // merge-6 (10.11): дар «Зона» убран (массовки в мердже имбалансны), «Добивание» убрано (слабый эффект).
    // card-mechanics-1 (21.10): «Пробой» → «Рикошет» (id оставлен прежним)
    pierce: { name: "Рикошет",    icon: "↯", color: "#e0c040", text: "перед ударом выбираешь направление атаки: сосед цели в эту сторону получает 100% урона за каждый Рикошет; толчок идёт туда же" },
    repeat: { name: "Повтор",     icon: "🔁", color: "#4cb35a", text: "ещё удар по тем же целям, 100% (каждый Повтор — +1 удар)" },
    push:   { name: "Толчок",     icon: "⇧", color: "#9a6a3e", text: "толкнуть цель на 1 клетку (каждый Толчок — +1 клетка); у массовки — врага в клетке прицела" },
    armor:  { name: "Броня",      icon: "🛡", color: "#4a78d8", text: "блок себе = 100% урона карты за каждую Броню" },
    cover:  { name: "Прикрытие",  icon: "🤝", color: "#4a78d8", text: "блок отдавшему дар = 100% урона карты за каждое Прикрытие" },
    taunt:  { name: "Вызов",      icon: "📣", color: "#d4a94f", text: "цель атакует тебя (только один на карте)" },
    chain:  { name: "Цепь",       icon: "🌩", color: "#48b8e0", text: "молния прыгает на соседнего врага с наименьшим ХП, которого карта ещё не била: 100% урона (каждая Цепь — +1 прыжок)" },
    // merge-6 (10.11, эксперимент): новые дары. Открытый враг — перед ним в его колонке никого нет; закрытый — прикрыт спереди.
    open:   { name: "По открытым", icon: "👁", color: "#c0563a", text: "+100% урона по открытым врагам за каждый дар" },
    covered:{ name: "По закрытым", icon: "🎯", color: "#6a5ad8", text: "+100% урона по закрытым врагам — тем, кого прикрывают спереди (за каждый дар)" },
    sharpen:{ name: "Заточка",    icon: "🗡", color: "#8a8a9a", text: "крит оружия ближе: счётчик крита сдвигается на 1 за каждую Заточку" }
  },

  // ---------- Фигуры массовых атак ----------
  // Каждая фигура — список «шагов» от клетки прицела. [] — сама клетка, [0] — соседняя по направлению 0,
  // [0,0] — через одну, [1] — соседняя, повёрнутая на 60°. Направления: 0 ↗, 1 ↑ (назад), 2 ↖, 3 ↙, 4 ↓ (вперёд), 5 ↘.
  // merge-7: с tests.vectorAoe фигура поворачивается за курсором. Клетки фигуры за краем поля видны как хексы с красным ✕ и никого не бьют.
  shapes: {
    line2: { name: "линия из 2 клеток", steps: [[], [0]] },
    line3: { name: "линия из 3 клеток", steps: [[], [0], [0, 0]] },
    tri:   { name: "треугольник из 3 клеток", steps: [[], [0], [1]] },
    fan:   { name: "веер из 3 клеток", steps: [[], [5], [1]] },
    // Фигуры массовок (fixedShape у карт). Клетка прицела — передняя (ближняя к героям) клетка фигуры.
    // merge-2 (19.10): у каждой массовки своя фигура, 3 клетки (2 маны) или 4 клетки (3 маны).
    across2: { name: "2 клетки поперёк", steps: [[], [0]] },
    arc3:    { name: "уголок из 3 клеток", steps: [[], [2], [0]] },          // уголок вниз, к героям
    line3r:  { name: "косая линия ／ из 3 клеток", steps: [[], [0], [0, 0]] },
    line3l:  { name: "косая линия ＼ из 3 клеток", steps: [[], [2], [2, 2]] },
    tri3l:   { name: "треугольник из 3 клеток", steps: [[], [2], [1]] },
    // merge-6 (10.11): обычные массовки — 2 клетки (цель + клетка за ней); 3 клетки по умолчанию только у мага (галочки)
    back2:   { name: "цель + клетка за ней", steps: [[], [1]] },
    chevDown:{ name: "галочка вниз (к героям), 3 клетки", steps: [[], [2], [0]] },
    chevUp:  { name: "галочка вверх (от героев), 3 клетки", steps: [[], [3], [5]] },
    diamond4:{ name: "ромб из 4 клеток", steps: [[], [2], [0], [1]] },      // уголок + клетка за прицелом
    wave4:   { name: "волна из 4 клеток поперёк", steps: [[], [2], [0], [0, 5]] },
    // merge-3 (20.10): фигуры смотрят от героя вглубь. Каталог на будущее (копьё, вилы…) — в GDD «На будущее».
    strikeR: { name: "удар справа: 2 клетки вглубь + 1 справа", steps: [[], [1], [0]] },
    strikeL: { name: "удар слева: 2 клетки вглубь + 1 слева", steps: [[], [1], [2]] },
    arc5:    { name: "широкий уголок из 5 клеток", steps: [[], [2], [2, 2], [0], [0, 0]] },
    // wide-range (24.11): Огненный клин — 3 клетки вглубь от прицела
    deep3:   { name: "3 клетки вглубь", steps: [[], [1], [1, 1]] }
    // card-mechanics-1 (21.10): динамические массовки — не фигуры, а поле карты area:
    //   area: "rays", rays: [направления] — клетка прицела + лучи от неё до края поля (Диагональ: [0, 3] = ↗ и ↙)
    //   area: "level" — вся линия поперёк: клетки на той же высоте, что и прицел (поле делится на 4 линии по 3 клетки)
  },

  // ---------- Эффекты мерджа (wide-range, 24.11; РЕШЕНО 26.11 — кому достаётся бонус) ----------
  // Плашка «Мердж:» на карте. РЕШЕНО (26.11): эффект мерджа всегда работает на ТОГО, ЧЬЯ ЭТО КАРТА:
  //   бонус к карте (+урон, +броня, дешевле, Удержание…) идёт в общую смердженную карту — в ту, куда вмерджили;
  //   бонус герою (+энергия, добор, Сила…) получает владелец карты с плашкой. Отдал свою карту с «+1 энергии» —
  //   энергию получаешь ТЫ, а не союзник. Так играешь кооперативно и сам получаешь выгоду.
  // side: "both" (по умолчанию, обычная плашка) — срабатывает и когда карту отдаёшь, и когда в неё вмерджили;
  //   редкие: "in" (🟩) — только когда в эту карту вмерджили | "out" (🟥) — только когда эту карту отдают.
  // cond (необязательно) — условие про ДРУГУЮ карту мерджа: cost — стоит ровно N | costMin — стоит N и больше
  //   | kind — "attack" / "block" / "aoe" | otherClass — карта чужого героя | hpBelow — у героя с этой картой ХП ≤ доли
  //   | critReady — у героя с этой картой «Крит готов».
  // do — что делает. На карту: dmg (+урон), block (+броня), flat (мердж прибавляет РОВНО N урона, а не урон донора —
  //   только в режиме «несколько доноров»; при одном доноре удар массовки/мультиудара = среднее хозяина и донора),
  //   crit (эта атака критует), cheaper (−стоимость), retain (Удержание), ricoDmg, rico, chainDmg, barrier,
  //   durFight (Сила/Стойкость карты — на бой, а не на ход), blockFirst (броня до удара), buffUp (+N к Силе и Стойкости карты).
  //   Герою — владельцу карты с плашкой: energy (+энергия сейчас), draw, str {+dur}, tough {+dur}, sharpen;
  //   copy (копия этой карты тебе в руку, на 1 дешевле, сгорает после розыгрыша); critMove («Крит готов» переходит союзнику).
  // fixed: true — ограничение, стоит на карте всегда. pool: true — может выпасть наградой любой карте; w — веса по стоимости [0, 1, 2, 3+].
  mergeFx: {
    atk_dmg2:      { side: "both", cond: { kind: "attack" },  do: { dmg: 2 },               text: "Атака → +2 урона" },
    draw1:         { side: "both",                            do: { draw: 1 },              text: "→ Возьми карту", pool: true, w: [1, 1, 2, 4] },
    cheaper:       { side: "both",                            do: { cheaper: 1 },           text: "→ Карта стоит на 1 меньше", pool: true, w: [0, 1, 3, 3] }, // 04.12: на карты за 1 реже // 29.11 (2): чаще — маг с дешёвыми стрелами
    retain_both:   { side: "both",                            do: { retain: true },         text: "→ Удержание", pool: true, w: [2, 2, 2, 1] },
    copy_out:      { side: "out",                             do: { copy: true },           text: "Отдал → копия тебе в руку, −1⚡", pool: true, w: [0, 2, 1, 1] }, // 27.11: на карты за 0 не выпадает (бесполезно)
    // 26.11: эффекты мерджа на энергию (энергию получает владелец карты с плашкой)
    energy1:       { side: "both",                            do: { energy: 1 },            text: "→ +1 энергии", pool: true, w: [0, 1, 2, 3] },
    cost1_block3:  { side: "both", cond: { cost: 1 },         do: { block: 3 },             text: "Карта стоит 1 → +3 брони" },
    def_block3:    { side: "both", cond: { kind: "block" },   do: { block: 3 },             text: "Защита → +3 брони" },
    other_str1:    { side: "both", cond: { otherClass: true }, do: { str: 1, dur: "fight" }, text: "Карта другого класса → +1 Силы на бой" },
    // 26.11: массовки и мультиудары — мердж даёт ровно N урона (вместо «максимум +2»)
    flat4:         { side: "in",                              do: { flat: 4 },              text: "Мердж: карта получает только +4 урона", fixed: true, neg: true },
    // правки 29.11 (2): массовки — мердж в них стоит отдающему на 1⚡ дороже, зато урон отданной карты идёт целиком (без капа)
    aoe_tax:       { side: "in",                              do: { aoeTax: 1 },            text: "Мердж в эту карту стоит на 1⚡ дороже", fixed: true, neg: true }, // 05.12: neg — минус-эффект, снимается улучшением «Чистый мердж»
    flat2hit:      { side: "in",                              do: { flat: 2, total: true }, text: "Мердж: максимум +2 урона", fixed: true, neg: true }, // 27.11: +2 на все удары вместе (2 удара — по +1)
    cost1_rico2:   { side: "both", cond: { cost: 1 },         do: { ricoDmg: 2 },           text: "Карта стоит 1 → +2 урона рикошета" },
    atk_rico1:     { side: "both", cond: { kind: "attack" },  do: { rico: 1 },              text: "Атака → +1 рикошет" },
    atk_sharpen:   { side: "both", cond: { kind: "attack" },  do: { sharpen: 1 },           text: "Атака → твой крит на 1 удар раньше до конца боя" }, // 05.12: билд «Крит» (свой пул карт лука)
    crit_move:     { side: "out",  cond: { critReady: true }, do: { critMove: true },       text: "Отдал при «Крит готов» → он переходит союзнику" },
    cost1_crit:    { side: "both", cond: { cost: 1 },         do: { crit: true },           text: "Карта стоит 1 → эта атака критует" },
    cost2_barrier: { side: "both", cond: { costMin: 2 },      do: { barrier: 1 },           text: "Карта стоит 2+ → Барьер +1", pool: true, w: [0, 1, 1, 1] }, // 29.11 (2): сам Барьер не мерджится — эффект в общем пуле
    other_draw1:   { side: "both", cond: { otherClass: true }, do: { draw: 1 },             text: "Карта другого класса → возьми ещё 1" },
    // правки 30.11: «×2 второй карты» — работает в обе стороны: удваивается урон (броня) той карты, с которой смерджили эту.
    //   Плашка у принимаемой карты — ×2 то, что принесла отдаваемая; у отдаваемой — ×2 своё число принимаемой.
    //   В массовку и мультиудар принимаемая не удваивается (у них свои капы). Только общий пул наград
    dbl_dmg:       { side: "both",                            do: { dbl: "dmg" },           text: "→ Урон второй карты ×2", pool: true, w: [1, 1, 2, 2] },
    // 04.12 (доска «Пулы карт»): условия targeted — героя (владельца плашки) хотят атаковать в этот ход; blockMin — у героя N+ брони.
    //   lowMult — по врагу с ХП ниже 50% урон ×2; mergeTax — мердж с этой картой стоит на N⚡ дороже. Старые неиспользуемые эффекты удалены.
    hit_block2:    { side: "both", cond: { targeted: true },  do: { block: 2 },             text: "Героя хотят атаковать → +2 брони", pool: true },
    hit_str1:      { side: "both", cond: { targeted: true },  do: { str: 1, dur: "fight" }, text: "Героя хотят атаковать → +1 Силы на бой", pool: true },
    hit_dmg3:      { side: "both", cond: { targeted: true },  do: { dmg: 3 },               text: "Героя хотят атаковать → +3 урона" },
    block10_tempo: { side: "both", cond: { blockMin: 10 },    do: { energy: 1, draw: 1 },   text: "У героя 10+ брони → +1 энергии и возьми карту" },
    low_dbl:       { side: "both",                            do: { lowMult: 2 },           text: "Враг с ХП ниже 50% → урон ×2", pool: true },
    merge_tax:     { side: "both",                            do: { mergeTax: 1 },          text: "→ Мердж стоит на 1⚡ дороже", pool: true, neg: true }, // 05.12: neg
    dbl_block:     { side: "both",                            do: { dbl: "block" },         text: "→ Броня второй карты ×2", pool: true, w: [1, 1, 2, 2] }
  },

  // ---------- Карты ----------
  // wide-range (24.11): карты из артефакта «Backpack RPG — билды и карты» (этап 1: воин целиком, лучник — крит и клей, маг — массовки и клей).
  // target: "enemy" — враг | "cell" — клетка поля | "self" — себя | "hero" — себя или союзника | "ally" — союзника | "none" — без цели
  // attack: "melee" (только открытые враги) | "ranged" | "aoe"
  // area: "shape" + fixedShape (фигура из shapes, с tests.vectorAoe крутится за курсором) | "adjacent" (клетка + соседи) | "row" (весь ряд)
  // Свойства карты: power: true — Power (эффект на весь бой, после розыгрыша уходит из колоды до конца боя, не мерджится)
  //   ex: true — Exhaust (после розыгрыша уходит до конца боя) | retain: true — Удержание | innate: true — первая рука боя
  //   noMerge: true — не мерджится | strMult: 3 — Сила действует трижды | dmgFromBlock: true — урон = текущая броня героя (+ урон карты)
  //   critMult: 3 — крит ×3 вместо ×2 | ricochet: 1 — рикошет (направление выбираешь), ricoDmg — урон рикошета (без него = урону карты)
  //   chain: 1 — цепь (правки 29.11): после удара прыгает по соседям — каждый раз на ещё не битого соседа с наименьшим ХП,
  //     пока есть куда; каждый прыжок = половина урона по цели (с критом и всем, что усилило удар)
  //   mfx: ["id", …] — эффекты мерджа (из mergeFx выше) | rarity: "common" / "uncommon" / "rare" | build: билды (для страницы «Карты»)
  // effects: damage {amount, hits} | block {amount} (себе, или цели у карт на героя) | blockSelf {amount} | draw {amount} | energy {amount}
  //   push {dir?, far?} — толкнуть (dir — направление; без него выбираешь; far: true — до столкновения) | pushOut — растолкать соседей от клетки
  //   str {amount, dur: "turn"|"fight", party?} — Сила (+урон каждым ударом) | tough {amount, dur, party?} — Стойкость (+броня от карт)
  //   critReady — следующий удар героя критует | mark — Метка на цель (следующий удар по ней +50%)
  //   missEnemy — враг-цель промахивается всеми ударами в этот ход | barrier {amount} — Барьер N (блокирует N любых ударов)
  //   Power: thorns {amount} (Шипы) | keepBlock (броня не сгорает) | mergeStr {amount} (вмерджили в карту героя — +Сила на бой)
  //          critShift {amount} (счётчик крита −N на бой) | aoeBonus {amount} (массовки героя +урон) | necro (Некромантия: урон атаками — костяной)
  //   stun — оглушить
  //   Этап 2: trap {trap: snare|wire|smoke, amount} — ловушка на клетку | detonate — сработать все ловушки | loseHp {amount} — потерять ХП
  //     lifesteal — вернуть ХП = нанесённому урону (не больше Крови) | boneOnKill {amount} — убил этой картой → +Кости
  //     deathMark {amount} — цель умрёт в этот ход → +Кости | boneBlock {base, per} — броня = base + per × Кости | spendBones — Кости тратятся
  //     retainHand — карты в руке не сбрасываются в этот ход | costDownTurn {amount} — до конца хода все карты пати дешевле
  //     drawDiscard {draw, discard} — возьми N, потом сбрось 1 на выбор | giveEnergy — сбрось руку, вся энергия союзнику
  //     burnGive {amount} — сожги карту из руки на выбор, союзник берёт N | Power: quiver, bloodPact, necro (см. js/wide2.js)
  //   perHand: true — урон × число карт в руке героя | perBone: N — +N урона за каждую Кость
  // Все карты удобно смотреть на странице «Карты»: cards.html
  cards: {
    // Слабые удары (старые, в колоды wide-range не входят — нужны коду добивки)
    weak_strike:   { name: "Слабый удар",       cost: 1, icon: "fist",   target: "enemy", attack: "melee",  weak: true, effects: [{ type: "damage", amount: 3 }] },
    weak_shot:     { name: "Слабый выстрел",    cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", weak: true, effects: [{ type: "damage", amount: 2 }] },
    sparks:        { name: "Искры",             cost: 1, icon: "sparks", target: "enemy", attack: "ranged", weak: true, effects: [{ type: "sparks", count: 3, amount: 1, stray: 0.5 }] },

    // ===== Воин: Защитник / Сила / Берсерк =====
    w_strike:   { name: "Удар",             cost: 1, icon: "slash",  target: "enemy", attack: "melee", rarity: "common", effects: [{ type: "damage", amount: 5 }] },
    w_defend:   { name: "Защита",           cost: 1, icon: "shield", target: "self", rarity: "common", effects: [{ type: "block", amount: 5 }] },
    w_ram:      { name: "Таран",            cost: 2, icon: "bash",   target: "enemy", attack: "melee", rarity: "common", build: ["def", "str"], mfx: ["atk_dmg2"], effects: [{ type: "damage", amount: 8 }, { type: "push", dir: 1, far: true }] },
    w_cleave:   { name: "Рассечь",          cost: 1, icon: "slash",  target: "enemy", attack: "melee", rarity: "common", mfx: ["draw1"], effects: [{ type: "damage", amount: 7 }] },
    w_swordshield: { name: "Щит и меч",     cost: 1, icon: "bash",   target: "enemy", attack: "melee", rarity: "common", build: ["def"], mfx: ["cost1_block3"], effects: [{ type: "damage", amount: 5 }, { type: "blockSelf", amount: 3 }] }, // правки 30.11: броня 5 → 3 (было сильнее Защиты за ту же цену)
    // правки 29.11: Сила на ход — дешёвая и сильная (как в StS: 0⚡, +2), у карт за 0 эффект мерджа — Удержание
    w_warcry:   { name: "Боевой клич",      cost: 0, icon: "taunt",  target: "none", ex: true, rarity: "common", build: ["str", "ber"], mfx: ["retain_both"], effects: [{ type: "str", amount: 2, dur: "turn", party: true }] },
    w_wall:     { name: "Стена щитов",      cost: 2, icon: "shield", target: "self", rarity: "common", build: ["def"], mfx: ["def_block3"], effects: [{ type: "block", amount: 14 }] },
    // 26.11: защита для наград — кооперативная броня (себе и союзнику)
    w_guard:    { name: "Строй",            cost: 1, icon: "cover",  target: "none", rarity: "common", build: ["def"], isNew: true, added: "26.11", effects: [{ type: "blockParty", amount: 4 }] }, // 29.11 (2): без цели — карты на союзника не мерджатся, а этой мерджиться можно: вся пати +4 брони
    w_bash:     { name: "Удар щитом",       cost: 1, icon: "bash",   target: "enemy", attack: "melee", dmgFromBlock: true, ignoreCover: true, rarity: "uncommon", build: ["def"], effects: [{ type: "damage", amount: 0 }] },
    w_unbreak:  { name: "Несокрушимость",   cost: 3, icon: "barrier", target: "none", power: true, rarity: "rare", build: ["def"], effects: [{ type: "keepBlock" }] },
    w_spikes:   { name: "Шипастый доспех",  cost: 1, icon: "shield", target: "none", power: true, rarity: "common", build: ["def"], effects: [{ type: "thorns", amount: 3 }] },
    w_stance:   { name: "Стойка",           cost: 1, icon: "shield", target: "self", rarity: "common", build: ["def"], fxPool: ["hit_block2"], effects: [{ type: "block", amount: 4 }, { type: "tough", amount: 1, dur: "fight" }] },
    w_temper:   { name: "Закалка",          cost: 1, icon: "unity",  target: "none", ex: true, rarity: "common", build: ["str"], effects: [{ type: "str", amount: 2, dur: "fight" }] },
    w_comrades: { name: "Ярость товарищей", cost: 2, icon: "unity",  target: "none", power: true, rarity: "uncommon", build: ["str", "merge"], effects: [{ type: "mergeStr", amount: 2 }] }, // 05.12: +2 Силы НА ХОД за каждый мердж в карту героя (было +1 на бой), редкая → средняя
    w_taunt:    { name: "Вызов",            cost: 1, icon: "taunt",  target: "none", rarity: "common", build: ["def"], isNew: true, added: "05.12", effects: [{ type: "tauntAll" }, { type: "blockSelf", amount: 6 }] }, // 05.12: провокация для билда «Шипы»
    w_heavy:    { name: "Тяжёлый удар",     cost: 2, icon: "crush",  target: "enemy", attack: "melee", strMult: 3, rarity: "uncommon", build: ["str"], mfx: ["low_dbl"], effects: [{ type: "damage", amount: 12 }] },
    w_feed:     { name: "Подпитка",         cost: 1, icon: "slash",  target: "enemy", attack: "melee", fullMult: 2, rarity: "common", build: ["str"], mfx: ["other_str1"], effects: [{ type: "damage", amount: 6 }] },
    // правки 29.11: «Боевое безумие» и Угасание убраны из игры; у Рывка эффект мерджа — Удержание
    w_dash:     { name: "Рывок",            cost: 0, icon: "rush",   target: "enemy", attack: "melee", ex: true, rarity: "common", build: ["ber"], mfx: ["hit_dmg3"], effects: [{ type: "damage", amount: 6 }] },
    w_flurry:   { name: "Шквал ударов",     cost: 2, icon: "slash",  target: "enemy", attack: "melee", rarity: "uncommon", build: ["ber", "str"], mfx: ["flat2hit"], effects: [{ type: "damage", amount: 3, hits: 4 }] },
    w_second:   { name: "Второе дыхание",   cost: 0, icon: "unity",  target: "none", rarity: "common", build: ["ber", "str"], effects: [{ type: "str", amount: 3, dur: "turn" }] }, // 29.11: 1⚡ +4 → 0⚡ +3
    w_anger:    { name: "Злость",           cost: 1, icon: "unity",  target: "none", ex: true, rarity: "common", build: ["str"], mfx: ["merge_tax"], effects: [{ type: "str", amount: 2, dur: "fight" }] },

    // ===== Лучник: Крит (этап 1) + клей. Накопитель и Ловушки — этап 2 =====
    a_shot:     { name: "Выстрел",            cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", rarity: "common", effects: [{ type: "damage", amount: 4 }] },
    // 26.11: базовая защита лучника отличается от мага — «Уворот» с Удержанием при мердже
    a_defend:   { name: "Уворот",             cost: 1, icon: "cover",  target: "self", rarity: "common", effects: [{ type: "block", amount: 4 }] }, // 27.11: лучнику меньше брони (5 → 4)
    a_heavy:    { name: "Тяжёлая стрела",     cost: 2, icon: "arrow",  target: "enemy", attack: "ranged", coveredOnly: true, rarity: "common", isNew: true, added: "26.11", effects: [{ type: "damage", amount: 13 }] }, // 29.11 (2): только по закрытым, 11 → 13
    a_retreat:  { name: "Отходной выстрел",   cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", rarity: "common", build: ["crit"], mfx: ["def_block3"], isNew: true, added: "26.11", effects: [{ type: "damage", amount: 4 }, { type: "blockSelf", amount: 3 }] },
    a_cloak:    { name: "Плащ теней",         cost: 1, icon: "cover",  target: "self", rarity: "uncommon", mfx: ["energy1"], isNew: true, added: "26.11", effects: [{ type: "block", amount: 6 }, { type: "draw", amount: 1 }] }, // 29.11: добор дешевле — 2⚡ 8 → 1⚡ 6
    a_bounce:   { name: "Отскок",             cost: 1, icon: "knock",  target: "enemy", attack: "ranged", rarity: "common", build: ["trap"], mfx: ["draw1"], effects: [{ type: "damage", amount: 3 }, { type: "push" }] },
    a_aimed:    { name: "Прицельный выстрел", cost: 1, icon: "aim",    target: "enemy", attack: "ranged", rarity: "common", build: ["crit"], mfx: ["atk_dmg2"], fxPool: ["atk_sharpen"], effects: [{ type: "damage", amount: 6 }, { type: "mark" }] },
    a_quick:    { name: "Быстрый выстрел",    cost: 0, icon: "arrow",  target: "enemy", attack: "ranged", rarity: "common", build: ["acc"], mfx: ["retain_both"], effects: [{ type: "damage", amount: 3 }, { type: "draw", amount: 1 }] }, // 27.11: копия на −1⚡ у карты за 0 бесполезна
    a_rico:     { name: "Рикошетная стрела",  cost: 1, icon: "pierce", target: "enemy", attack: "ranged", ricochet: 1, rarity: "common", mfx: ["cost1_rico2", "atk_rico1"], effects: [{ type: "damage", amount: 4 }] },
    a_roll:     { name: "Перекат",            cost: 1, icon: "cover",  target: "self", rarity: "common", mfx: ["retain_both"], effects: [{ type: "block", amount: 7 }] },
    a_double:   { name: "Двойной выстрел",    cost: 1, icon: "arrows", target: "enemy", attack: "ranged", rarity: "common", build: ["crit"], mfx: ["flat2hit"], fxPool: ["atk_sharpen"], effects: [{ type: "damage", amount: 3, hits: 2 }] },
    a_hone:     { name: "Заточка стрел",      cost: 1, icon: "aim",    target: "none", power: true, rarity: "uncommon", build: ["crit"], effects: [{ type: "critShift", amount: 1 }] },
    a_cold:     { name: "Хладнокровие",       cost: 1, icon: "aim",    target: "none", rarity: "common", build: ["crit"], mfx: ["atk_dmg2"], effects: [{ type: "critReady" }] },
    // правки 29.11: Чистый урон (extraDmg, бывший «Доп. урон») — +N к каждому удару (массовка — каждой цели). Ничем не блокируется
    //   (мимо блока и брони врага) и ни на что не реагирует (ни Сила, ни крит, ни Слабость). В мердже переходит целиком,
    //   ограничений мерджа на него нет (Зазубренная стрела в Шквал ударов → каждый из 4 ударов +2 чистого). На карте: «3 + 💜2».
    a_barbed:   { name: "Зазубренная стрела", cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", extraDmg: 2, rarity: "uncommon", build: ["crit"], isNew: true, added: "28.11", effects: [{ type: "damage", amount: 3 }] },
    a_pass:     { name: "Передача прицела",   cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", rarity: "uncommon", build: ["crit"], mfx: ["crit_move"], effects: [{ type: "damage", amount: 4 }] },
    // 29.11 (2): coveredOnly — бьёт только закрытых врагов (кого прикрывают спереди) или врага, который один в своей колонке
    a_lob:      { name: "Навесной выстрел",   cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", coveredOnly: true, rarity: "common", build: ["crit"], mfx: ["cost1_crit"], isNew: true, added: "29.11", fxPool: ["atk_sharpen"], effects: [{ type: "damage", amount: 8 }] },
    a_over:     { name: "Через головы",       cost: 2, icon: "arrows", target: "enemy", attack: "ranged", coveredOnly: true, rarity: "uncommon", build: ["crit"], isNew: true, added: "29.11", effects: [{ type: "damage", amount: 15 }] },
    a_heart:    { name: "Выстрел в сердце",   cost: 3, icon: "aim",    target: "enemy", attack: "ranged", coveredOnly: true, critMult: 3, rarity: "rare", build: ["crit"], mfx: ["cost1_crit"], effects: [{ type: "damage", amount: 14 }] }, // 29.11 (2): только по закрытым
    a_rain:     { name: "Град стрел",         cost: 2, icon: "rain",   target: "cell", attack: "aoe", area: "row", rarity: "uncommon", build: ["crit", "trap"], mfx: ["aoe_tax"], effects: [{ type: "damage", amount: 4 }] },
    // этап 2: Накопитель — в лучника мерджат, он копит
    a_quiver:   { name: "Колчан накопителя",  cost: 2, icon: "arrows", target: "none", power: true, rarity: "uncommon", build: ["acc"], effects: [{ type: "quiver", amount: 2 }] }, // 05.12: +1 → +2
    a_patience: { name: "Терпение",           cost: 1, icon: "arrows", target: "none", power: true, rarity: "uncommon", build: ["acc"], isNew: true, added: "05.12", effects: [{ type: "holdAll", amount: 2 }] }, // 05.12: рука не сбрасывается, атаки в руке +2 за ход
    a_spotter:  { name: "Наводчик",           cost: 1, icon: "aim",    target: "none", power: true, rarity: "uncommon", build: ["crit"], isNew: true, added: "05.12", effects: [{ type: "critGive" }] }, // 05.12: Передача прицела навсегда
    a_string:   { name: "Тетива",             cost: 1, icon: "arrow",  target: "enemy", attack: "ranged", retain: true, rarity: "common", build: ["acc"], effects: [{ type: "damage", amount: 5 }] },
    // 04.12 (доска «Пулы карт»): Ловкач — +1 Силы на бой за каждую карту, взятую пати в этот ход сверх начального добора (js/wide4.js)
    a_nimble:   { name: "Ловкач",             cost: 1, icon: "arrow",  target: "none", noMerge: true, rarity: "uncommon", build: ["draw"], isNew: true, added: "04.12", effects: [{ type: "strPerDraw", amount: 1 }] },
    a_volley:   { name: "Разряд колчана",     cost: 2, icon: "rain",   target: "enemy", attack: "ranged", perHand: true, rarity: "rare", build: ["acc"], mfx: ["flat4"], effects: [{ type: "damage", amount: 3 }] },
    // этап 2: Ловушки — ставятся на любую клетку поля; срабатывают от выстрела лучника по клетке, когда врага туда толкнули или он там появился
    a_snare:    { name: "Капкан",             cost: 1, icon: "stun",   target: "cell", noMerge: true, rarity: "common", build: ["trap"], effects: [{ type: "trap", trap: "snare" }] },
    a_wire:     { name: "Растяжка",           cost: 1, icon: "nova",   target: "cell", noMerge: true, rarity: "common", build: ["trap"], effects: [{ type: "trap", trap: "wire", amount: 8 }] },
    a_pit:      { name: "Волчья яма",         cost: 1, icon: "nova",   target: "cell", noMerge: true, rarity: "common", build: ["trap"], isNew: true, added: "05.12", effects: [{ type: "trap", trap: "pit", amount: 14 }] }, // 05.12: ловушки на одну цель
    a_xbow:     { name: "Самострел",          cost: 1, icon: "nova",   target: "cell", noMerge: true, rarity: "common", build: ["trap"], isNew: true, added: "05.12", effects: [{ type: "trap", trap: "xbow", amount: 7 }] },
    a_trapper:  { name: "Мастер ловушек",     cost: 1, icon: "nova",   target: "none", power: true, rarity: "uncommon", build: ["trap"], isNew: true, added: "05.12", effects: [{ type: "trapStr", amount: 3 }] }, // 05.12: Сила ×3 на урон ловушек
    a_smoketrap:{ name: "Дымовая ловушка",    cost: 2, icon: "cover",  target: "cell", noMerge: true, rarity: "rare", build: ["trap"], effects: [{ type: "trap", trap: "smoke" }] },
    a_detonate: { name: "Детонация",          cost: 1, icon: "nova",   target: "enemy", attack: "ranged", rarity: "uncommon", build: ["trap"], mfx: ["draw1"], effects: [{ type: "damage", amount: 3 }, { type: "detonate" }] },
    a_smoke:    { name: "Дымовая завеса",     cost: 1, icon: "cover",  target: "enemy", ex: true, noMerge: true, rarity: "uncommon", effects: [{ type: "missEnemy" }] }, // 27.11: в стартовой колоде лучника — снять спайк врага

    // ===== Маг: Массовки (этап 1) + клей. Кровь и Кости — этап 2 =====
    // 26.11: базовые карты мага — поддержка: стрела вешает Метку, защита — на любого героя
    // 27.11: Магическая стрела — каждая следующая за ход бьёт на +1 (статус мага «Чародейство», сгорает в конце хода)
    m_bolt:     { name: "Магическая стрела",  cost: 1, icon: "bolt",    target: "enemy", attack: "ranged", bolt: true, rarity: "common", isNew: true, added: "27.11", effects: [{ type: "damage", amount: 3 }] }, // 29.11 (2): свой эффект убран — разгон даёт стартовое благословение мага (heroes.mage.arcane)
    // 27.11: Оберег, Эгида, Чародейский щит и Костяной щит убраны из колод и наград (магу без брони) — описания оставлены
    m_defend:   { name: "Оберег",             cost: 1, icon: "barrier", target: "self", rarity: "common", effects: [{ type: "block", amount: 5 }] },
    m_frost:    { name: "Ледяная стрела",     cost: 1, icon: "bolt",    target: "enemy", attack: "ranged", rarity: "common", mfx: ["cost1_block3"], isNew: true, added: "26.11", effects: [{ type: "damage", amount: 6 }] }, // 27.11: магу без брони (было 4 урона + 4 брони)
    m_aegis:    { name: "Эгида",              cost: 2, icon: "barrier", target: "none", rarity: "uncommon", build: ["def"], mfx: ["def_block3"], isNew: true, added: "26.11", effects: [{ type: "blockParty", amount: 6 }] },
    m_arc:      { name: "Огненное кольцо",    cost: 2, icon: "fire",    target: "cell", attack: "aoe", area: "shape", fixedShape: "tri", isNew: true, added: "27.11", rarity: "common", build: ["aoe"], mfx: ["aoe_tax"], effects: [{ type: "damage", amount: 5 }] },
    m_focus:    { name: "Сосредоточение",     cost: 0, icon: "purify",  target: "none", rarity: "common", effects: [{ type: "draw", amount: 2 }] }, // 29.11: добор дешевле — 1⚡ → 0⚡
    // 04.12 (доска «Пулы карт», там «Подготовка»): союзник берёт карту за каждую карту, отданную тобой мерджем в этот ход (js/wide4.js)
    m_relay:    { name: "Передача",           cost: 0, icon: "purify", target: "ally", noMerge: true, noUps: true, rarity: "uncommon", build: ["merge"], isNew: true, added: "04.12", effects: [{ type: "giveDraw", amount: 1 }] },
    m_spark:    { name: "Разряд",             cost: 1, icon: "bolt",    target: "enemy", attack: "ranged", chain: 1, rarity: "common", mfx: ["draw1"], effects: [{ type: "damage", amount: 7 }] }, // 27.11: 5 → 7; 29.11: прыжки по всем соседям по 50%
    // правки 30.11: «Предвидение» — скилл на любого героя: его следующая атака критует. Мерджится куда угодно (статус получает тот, кто сыграет)
    m_foresee:  { name: "Предвидение",        cost: 1, icon: "aim",     target: "hero", ex: true, rarity: "uncommon", isNew: true, added: "30.11", effects: [{ type: "critReady" }] },
    m_barrier:  { name: "Барьер",             cost: 1, icon: "barrier", target: "hero", rarity: "uncommon", noMerge: true, effects: [{ type: "barrier", amount: 1 }] }, // 29.11 (2): на союзника — не мерджится
    m_ward:     { name: "Чародейский щит",    cost: 1, icon: "barrier", target: "self", rarity: "common", mfx: ["draw1"], effects: [{ type: "block", amount: 6 }] },
    m_wedge:    { name: "Огненный клин",      cost: 2, icon: "flames",  target: "cell", attack: "aoe", area: "shape", fixedShape: "deep3", rarity: "common", build: ["aoe"], mfx: ["aoe_tax"], effects: [{ type: "damage", amount: 6 }] },
    m_blast:    { name: "Взрыв",              cost: 2, icon: "nova",    target: "cell", attack: "aoe", area: "adjacent", rarity: "uncommon", build: ["aoe", "trap"], mfx: ["aoe_tax"], effects: [{ type: "damage", amount: 5 }, { type: "pushOut" }] },
    m_elements: { name: "Сила стихий",        cost: 1, icon: "fire",    target: "none", power: true, rarity: "uncommon", build: ["aoe"], effects: [{ type: "aoeBonus", amount: 2 }] },
    // 05.12: билд «Чародейство» — bolt: true = Магическая стрела (Мастер стрел даёт им урон)
    m_boltmaster: { name: "Мастер стрел",     cost: 1, icon: "bolt",    target: "none", power: true, rarity: "uncommon", build: ["arcane"], isNew: true, added: "05.12", effects: [{ type: "boltBonus", amount: 2 }] },
    m_boltstorm:  { name: "Ливень стрел",     cost: 1, icon: "bolt",    target: "none", ex: true, noMerge: true, rarity: "uncommon", build: ["arcane"], isNew: true, added: "05.12", effects: [{ type: "boltHand" }] },
    m_triple:     { name: "Тройная стрела",   cost: 2, icon: "bolt",    target: "enemy", attack: "ranged", bolt: true, rarity: "common", build: ["arcane"], isNew: true, added: "05.12", effects: [{ type: "damage", amount: 3, hits: 3 }] },
    // правки 29.11: Фокус — 0⚡ +2 Силы на ход (Усиление → +4, как Flex в StS), эффект мерджа — Удержание (был «в массовку → +1 Силы»)
    m_power:    { name: "Фокус",              cost: 0, icon: "unity",   target: "none", rarity: "common", build: ["str"], mfx: ["retain_both"], effects: [{ type: "str", amount: 2, dur: "turn" }] },
    m_meteor:   { name: "Метеор",             cost: 3, icon: "fire",    target: "cell", attack: "aoe", area: "shape", fixedShape: "tri", ex: true, rarity: "rare", build: ["aoe"], mfx: ["aoe_tax"], effects: [{ type: "damage", amount: 12 }] }, // 27.11: без «галочек» — 3 клетки

    // ===== Общие карты (этап 2): Залп и Жертва — в пуле наград всех героев (meta.extraPool) =====
    n_order:    { name: "Приказ полководца",  cost: 2, icon: "taunt",   target: "none", ex: true, noMerge: true, rarity: "rare", build: ["volley"], effects: [{ type: "freeNext" }] }, // 29.11 (2): 3⚡ → 2⚡; каждому герою следующая сыгранная (или отданная) карта — за 0⚡
    n_prep:     { name: "Подготовка",         cost: 0, icon: "oath",    target: "none", rarity: "common", build: ["volley"], effects: [{ type: "drawDiscard", draw: 2, discard: 1 }] }, // 29.11: 1⚡ возьми 3 → 0⚡ возьми 2
    n_regroup:  { name: "Перегруппировка",    cost: 0, icon: "oath",    target: "none", ex: true, rarity: "common", build: ["volley"], mfx: ["retain_both"], effects: [{ type: "draw", amount: 2 }] },
    n_giveall:  { name: "Отдать всё",         cost: 0, icon: "unity",   target: "ally", ex: true, noMerge: true, rarity: "uncommon", build: ["sac"], effects: [{ type: "giveEnergy" }] },
    n_offer:    { name: "Подношение",         cost: 1, icon: "unity",   target: "ally", rarity: "common", build: ["sac"], mfx: ["other_draw1"], effects: [{ type: "burnGive", amount: 2 }] },
    // ===== Мусорные карты от врагов (правки 26.11): замешиваются в колоду героя, в награды не попадают =====
    // unplayable — сыграть нельзя | ethereal — если осталась в руке в конце хода, исчезает до конца боя
    // ===== 04.12, тест: Кровь (вместо старых Крови и Костей) — кровавый урон героя копится; каждые rules.bloodEvery (15) — герой лечится на rules.bloodHeal (4) =====
    n_bloodpact:{ name: "Кровавый пакт",      cost: 2, icon: "purify",  target: "none", power: true, rarity: "uncommon", build: ["blood"], isNew: true, added: "04.12", effects: [{ type: "bloodAll" }] },
    n_bloodhand:{ name: "Кровавая ладонь",    cost: 1, icon: "purify",  target: "none", ex: true, rarity: "uncommon", build: ["blood"], isNew: true, added: "04.12", effects: [{ type: "bloodHand" }] },
    // 05.12: Кровь — билд одного героя: кто первым взял карту Крови (build "blood"), тот владелец (run.bloodOwner); другим карты Крови не предлагаются.
    //   bloodOnly — только владельцу
    n_surge:    { name: "Натиск",             cost: 1, icon: "unity",   target: "none", power: true, rarity: "uncommon", build: ["draw"], isNew: true, added: "05.12", effects: [{ type: "drawStr", amount: 2 }] }, // 05.12: вместо улучшения «Натиск» — билд Вытягивателя
    n_bloodlet: { name: "Кровопускание",      cost: 1, icon: "purify",  target: "enemy", attack: "ranged", blood: true, bloodOnly: true, rarity: "uncommon", build: ["blood"], isNew: true, added: "05.12", effects: [{ type: "damage", amount: 5 }, { type: "bleed" }] },
    junk_daze:  { name: "Оглушение",          cost: 0, icon: "stun",    target: "none", unplayable: true, ethereal: true, noMerge: true, junk: true, rarity: "common", effects: [] },
    // правки 29.11: на бой (было на ход); смерджили с картой за 2+ → +2 на бой
  },

  // ---------- Оружие (wide-range: только счётчик крита и принадлежность карт герою) ----------
  // critEvery — крит раз в N ударов картами этого оружия; счётчик живёт весь бой. 0 — без крита.
  // cards — все карты героя (пул наград и колода). Стартовая колода — meta.start.
  weapons: {
    sword: { name: "Меч",   kind: "weapon", icon: "w_sword", critEvery: 4, cards: { w_strike: 1, w_defend: 1, w_ram: 1, w_cleave: 1, w_swordshield: 1, w_warcry: 1, w_wall: 1, w_guard: 1, w_bash: 1, w_unbreak: 1, w_spikes: 1, w_stance: 1, w_temper: 1, w_comrades: 1, w_heavy: 1, w_feed: 1, w_dash: 1, w_flurry: 1, w_second: 1, w_anger: 1, w_taunt: 1 } },
    bow:   { name: "Лук",   kind: "weapon", icon: "w_bow",   critEvery: 3, cards: { a_shot: 1, a_defend: 1, a_heavy: 1, a_retreat: 1, a_cloak: 1, a_bounce: 1, a_aimed: 1, a_quick: 1, a_rico: 1, a_double: 1, a_hone: 1, a_cold: 1, a_pass: 1, a_barbed: 1, a_heart: 1, a_lob: 1, a_over: 1, a_rain: 1, a_nimble: 1, a_smoke: 1, a_quiver: 1, a_string: 1, a_volley: 1, a_snare: 1, a_wire: 1, a_pit: 1, a_xbow: 1, a_trapper: 1, a_patience: 1, a_spotter: 1, a_smoketrap: 1, a_detonate: 1 } },
    staff: { name: "Посох", kind: "weapon", icon: "w_staff", critEvery: 4, cards: { m_bolt: 1, m_foresee: 1, m_frost: 1, m_arc: 1, m_focus: 1, m_spark: 1, m_barrier: 1, m_wedge: 1, m_blast: 1, m_elements: 1, m_power: 1, m_meteor: 1, m_relay: 1, m_boltmaster: 1, m_boltstorm: 1, m_triple: 1 } }
  },

  // ---------- Герои ----------
  // hp — макс. ХП (переносится между боями). arcane: N — стартовое благословение «Чародейство»: каждая атака, сыгранная героем, даёт его следующим атакам в этот ход +N урона. startBlock — стартовая броня (wide-range: выключена переключателем tests.startBlock).
  heroes: [
    { id: "melee",  name: "Воин",   icon: "helm", hp: 85, startBlock: 4, weapons: ["sword"], cards: {} },
    { id: "mage",   name: "Маг",    icon: "hat",  hp: 60, startBlock: 2, weapons: ["staff"], cards: {}, arcane: 1 }, // 29.11 (2): стартовое благословение «Чародейство» — каждая следующая атака мага в этот ход +1
    { id: "ranger", name: "Лучник", icon: "hood", hp: 68, startBlock: 2, weapons: ["bow"],   cards: {} }
  ],

  // ---------- Враги ----------
  // melee: true — враг-мили: бьёт, только если сам открыт (никто не стоит перед ним), иначе ждёт.
  // actions выполняются по кругу. attack {damage, hits, targets: 1–3 героя} | block {amount} | curse {amount, turns, targets}
  // targets: 2–3 — бьёт сразу нескольких героев (свой коридор + соседние), одним «Прикрыть» такое не закрыть.
  // block держится до следующего действия этого врага (то есть весь ваш следующий ход).
  // curse = «Проклятие»: −amount к урону героя на turns ходов (снимается «Очищением»).
  // Роли: Упырь — основной мили; Гончая — слабая, но их много (цель для массовых атак);
  //       Культист и Костяной лучник — дальники заднего ряда (мили до них не достать, пока их прикрывают);
  //       Громила — танк с блоком и ударом по всей пати; Падший жрец — минибосс, самый опасный.
  // Баланс прототипа (17.10, бот medium, цель 70% побед): ХП обычных врагов +10% (Упырь 50→55, Гончая 30→33, Культист 34→37, Лучник 28→31, Громила 80→88).
  enemies: {
    // 20.10 (ветка merge-3, бот medium): бои стали длиннее из-за подкреплений (8 врагов за бой) — урон врагов ×0.65
    // card-mechanics-1 (21.10, эксперимент): armor — стартовая броня (≈четверть прежнего ХП перешла в броню).
    //   Урон идёт: блок → броня → ХП. Броня не сгорает в конце хода. Карты с armorBreak бьют по броне ×2.
    //   attack {..., armor: N} — удар, после которого враг получает N брони. Раненый враг (≤50% ХП) выбирает действие
    //   с бронёй (не два раза подряд). Проклятие убрано (заменено ударом с бронёй).
    //   disable {targets} — вывести героя из игры на его следующий ход (только Жрец).
    // merge-4 (24.10, бот medium): мердж больше не передаёт урон — ХП врагов срезано: Упырь 40→36, Гончая 25→22,
    //   Культист 28→25, Лучник 24→22, Громила 58→52, Жрец 72→60 (medium 55% → ~67%)
    // merge-6 (10.11, боты medium ~70%): ХП врагов ×0.85 (Упырь 36→31, Гончая 22→19, Культист 25→21, Лучник 22→19, Громила 52→44),
    //   Жрец ХП 60→42 и удар 10→8 — без массовок и Зоны пати бьёт по площади слабее.
    // wide-range, правки 25.11 (бои без волн, враги как в Slay the Spire): в бою 1–2 «хитрых» врага, остальные простые.
    // правки 26.11: враги интереснее с первого боя — способности как у врагов Slay the Spire (под наш баланс).
    //   Простые только бьют и защищаются: Гончая, Упырь, Костяной лучник, Громила (замах — видно по намерению).
    //   Хитрые (role: "special", в расстановке 1–2): у них особые действия и/или пассивки (видно в статусах врага).
    //   Стартовая броня (armor) — больше не у всех: только у бронированных (Громила, Страж, Голем, Жрец).
    //   Числа ниже — база; в забеге их умножают meta.enemyHp / enemyDmg и рост за этаж.
    // Действия (js/foes.js):
    //   attack {damage, hits, targets, armor} | block {amount} | disable {targets} — как раньше
    //   buff {str}            — Сила всем живым врагам: +str к каждому их удару до конца боя
    //   grow {str}            — Сила только себе (растёт)
    //   ritual {str}          — Ритуал: с этого хода в конце каждого своего хода враг получает +str Силы (как Культист в StS)
    //   guard {armor}         — самому побитому союзнику (или себе) +armor брони
    //   heal {amount}         — лечит самого побитого союзника (или себя) на amount ХП
    //   summon {enemy, n}     — призывает n врагов на свободные клетки (в этот ход они не бьют)
    //   junk {card, n, targets} — замешивает n мусорных карт (cards.junk_*) в колоду героя
    //   charge                — замах: в этот ход ничего не делает, следующее действие (обычно сильный удар) идёт по плану
    //   debuff {status, amount, turns, targets} — статус герою на turns его ходов, виден в статусах героя:
    //       weak — Слабость (карты наносят на amount урона меньше) | hvuln — Уязвимость (удары врагов по герою +50%)
    //       frail — Хрупкость (броня с карт героя −25%) | entangle — Опутан (в этот ход нельзя играть атаки)
    //   once: true у действия — только один раз за бой (дальше пропускается)
    // Пассивки (passive, js/foes2.js; числа брони и шипов растут вместе с ХП и уроном врагов):
    //   curl N   — Панцирь: первый удар по врагу в бою даёт ему N блока
    //   thorns N — Шипы: герой, ударивший врага атакой, получает N урона
    //   split id — Деление: на ≤50% ХП враг делится на двух врагов id с его текущим ХП каждый
    //   spores {status, turns} — Споры: умирая, вешает статус всем героям
    //   sleep N, metal M — спит N своих ходов (просыпается раньше, если получил урон по ХП); пока спит — +M брони каждый ход
    //   enrage N — Злость: каждый раз, когда герой играет НЕ атаку, враг получает +N Силы
    //   steady: true — Стойкий (правки 29.11): Ослепление снимает только один его удар (29.11 (2): ни у кого не стоит — убивал Дымовую завесу)
    //   immovable: true — Неподвижный (29.11 (2), Громила): толчки и притяжение не двигают, бонус столкновения на него не действует
    //   stagger: true — одинаковые враги в бою начинают с разных действий (по очереди)
    ghoul:   { name: "Упырь",        hp: 38, armor: 0,  melee: true,  actions: [{ type: "attack", damage: 9 }, { type: "attack", damage: 6, armor: 6 }] },
    hound:   { name: "Гончая",       hp: 20, armor: 0,  melee: true,  actions: [{ type: "attack", damage: 5 }, { type: "attack", damage: 6 }] },
    archer:  { name: "Костяной лучник", hp: 24, armor: 0, melee: false, actions: [{ type: "attack", damage: 6 }, { type: "attack", damage: 3, hits: 2 }] },
    // 27.11 (спайки как в StS): одни враги бьют ровно (Гончая, Упырь, лучник), другие замахиваются и бьют очень больно.
    //   Числа — база, в забеге ×enemyDmg (0.75): замах Громилы 40 → ~30 по герою.
    // правки 29.11: толстые враги, которые остаются одни, — не чучело: бьют и одновременно бронируются, бьют по нескольким
    //   героям, выводят героя из игры, после замаха — серия ударов. passive steady («Стойкий») — Ослепление (Дымовая завеса)
    //   снимает только один удар, а не все.
    brute:   { name: "Громила",      hp: 56, armor: 10, melee: true,  passive: { immovable: true }, actions: [{ type: "attack", damage: 8, armor: 8 }, { type: "attack", damage: 7, targets: 2 }, { type: "charge" }, { type: "attack", damage: 11, hits: 4 }] },
    cultist: { name: "Культист",     hp: 32, armor: 0,  melee: false, role: "special", actions: [{ type: "ritual", str: 2, once: true }, { type: "attack", damage: 6 }] },
    hexer:   { name: "Ведьма",       hp: 28, armor: 0,  melee: false, role: "special", actions: [{ type: "debuff", status: "weak", amount: 3, turns: 2 }, { type: "attack", damage: 7 }, { type: "debuff", status: "entangle", turns: 1 }, { type: "attack", damage: 7 }, { type: "debuff", status: "frail", turns: 2, targets: 2 }] },
    warden:  { name: "Страж",        hp: 40, armor: 8,  melee: true,  role: "special", actions: [{ type: "guard", armor: 10 }, { type: "attack", damage: 7 }] },
    beetle:  { name: "Жук-панцирник", hp: 22, armor: 0, melee: true,  role: "special", passive: { curl: 7 }, actions: [{ type: "attack", damage: 6 }, { type: "grow", str: 2 }, { type: "attack", damage: 6 }] },
    spiker:  { name: "Колючник",     hp: 28, armor: 0,  melee: true,  role: "special", passive: { thorns: 3 }, actions: [{ type: "attack", damage: 7 }, { type: "block", amount: 8 }] },
    slime:   { name: "Большой слизень", hp: 64, armor: 0, melee: true, role: "special", passive: { split: "slime_s" }, actions: [{ type: "attack", damage: 9 }, { type: "charge" }, { type: "attack", damage: 10, hits: 3 }] },
    slime_s: { name: "Малый слизень", hp: 20, armor: 0, melee: true,  actions: [{ type: "attack", damage: 5 }, { type: "debuff", status: "weak", amount: 2, turns: 1 }] },
    fungus:  { name: "Споровик",     hp: 24, armor: 0,  melee: true,  role: "special", passive: { spores: { status: "hvuln", turns: 2 } }, actions: [{ type: "attack", damage: 6 }, { type: "grow", str: 3 }] },
    shaman:  { name: "Шаман",        hp: 28, armor: 0,  melee: false, role: "special", actions: [{ type: "heal", amount: 10 }, { type: "attack", damage: 5 }] },
    eye:     { name: "Око",          hp: 30, armor: 0,  melee: false, role: "special", passive: { stagger: true }, actions: [{ type: "junk", card: "junk_daze", n: 2, targets: 1 }, { type: "attack", damage: 9 }] },
    // элиты
    nob:     { name: "Бешеный гнолл", hp: 90, armor: 0, melee: true,  role: "special", passive: { enrage: 2 }, actions: [{ type: "attack", damage: 14 }, { type: "debuff", status: "hvuln", turns: 2, targets: 2 }, { type: "attack", damage: 8, hits: 4 }] },
    sleeper: { name: "Спящий страж", hp: 95, armor: 0,  melee: true,  role: "special", passive: { sleep: 3, metal: 8 }, actions: [{ type: "attack", damage: 16, armor: 8 }, { type: "disable", targets: 1 }, { type: "attack", damage: 9, hits: 2, targets: 2 }, { type: "debuff", status: "weak", amount: 2, turns: 2, targets: 3 }] },
    golem:   { name: "Каменный голем", hp: 130, armor: 12, melee: false, role: "special", actions: [{ type: "attack", damage: 6, targets: 3 }, { type: "attack", damage: 10, armor: 12 }, { type: "disable", targets: 1 }, { type: "charge" }, { type: "attack", damage: 11, hits: 4 }] },
    // Жрец (финальный босс): выводит героя из игры на ход, призывает гончих, бьёт по нескольким героям.
    priest:  { name: "Падший жрец",  hp: 66, armor: 10, melee: false, role: "special", actions: [{ type: "attack", damage: 12 }, { type: "disable", targets: 1 }, { type: "summon", enemy: "hound", n: 1 }, { type: "attack", damage: 7, targets: 3, armor: 10 }, { type: "buff", str: 2 }, { type: "charge" }, { type: "attack", damage: 22, targets: 2 }] }
  },


  // =====================================================================
  //  МЕТА ЗАБЕГА (ветка beta-meta, 11.11): карта похода, награды, костёр, кузница, сокровище.
  //  Код — js/meta.js (колоды забега, улучшения, награды) и js/runmap.js (карта, голосование, бои по волнам).
  // =====================================================================
  meta: {
    // ---------- Стартовые колоды (как в Slay the Spire, только меньше: 8–9 карт) ----------
    // Карта: сколько копий. Оружие карты определяется само (по оружию героя). Остальные карты героя — в пуле наград.
    start: {
      // правки 26.11: как в Slay the Spire, но разнообразнее — в основном карты за 1 и 1–2 за 2, защиты чуть меньше (3 базовых),
      //   у лучника мультиудар, у мага добор («Сосредоточение»), у каждого героя 2–3 карты с эффектами мерджа с первого боя
      // 27.11: у мага брони нет совсем (броню ему дают мерджем и «Прикрыть» союзники), у лучника меньше брони + Дымовая завеса
      melee:  { w_strike: 4, w_defend: 3, w_swordshield: 1, w_ram: 1 },
      mage:   { m_bolt: 4, m_spark: 1, m_focus: 1, m_arc: 1, m_frost: 1, m_barrier: 1 },
      ranger: { a_shot: 3, a_defend: 2, a_smoke: 1, a_double: 1, a_bounce: 1, a_heavy: 1 }
    },
    // Пул новых карт героя = карты его оружия + его доп. карты (heroes.*.cards) + extra ниже.
    // wide-range этап 2: общие карты (Залп, Жертва) — в пуле наград каждого героя
    extraPool: { melee: ["n_order", "n_prep", "n_regroup", "n_giveall", "n_offer", "n_bloodpact", "n_bloodhand", "n_bloodlet", "n_surge"], mage: ["n_order", "n_prep", "n_regroup", "n_giveall", "n_offer", "n_bloodpact", "n_bloodhand", "n_bloodlet", "n_surge"], ranger: ["n_order", "n_prep", "n_regroup", "n_giveall", "n_offer", "n_bloodpact", "n_bloodhand", "n_bloodlet", "n_surge"] },
    // 11.11: базовые карты стартовой колоды как «новая карта» не предлагаются (хлам). Копии (дубли) — можно, но см. dupeFrom.
    noReward: ["w_strike", "w_defend", "a_shot", "a_defend", "m_bolt", "m_defend"],
    dupeFrom: 4,              // дубли (копия карты из колоды) — только в наградах с 4-го боя забега (за первые 3 боя — нет)
    // Редкость карт: common (обычная) | uncommon (средняя) | rare (редкая).
    // Кого нет в списке: эволюционные и за 3 энергии — rare, за 2 — uncommon, остальные — common.
    cardRarity: {},           // wide-range: редкость берётся из cards.*.rarity

    // ---------- Улучшения ----------
    upgradeMode: "percent",   // как работает «+Урон/+Блок» (награда и кузница): "percent" — +50% | "flat" — +3
    upPercent: 0.5,           // прибавка в режиме percent (складывается: 2 улучшения = +100%). Дробное — вверх
    upFlat: 3,                // прибавка в режиме flat (2 улучшения = +6)
    // правки 29.11 (2), тест: третья награда — «Усиление» числом (как апгрейд в Slay the Spire). Включено — после боя у героя
    //   три варианта: новая карта / улучшение / Усиление случайной карты колоды; «Усиление» (и в кузнице) прибавляет число по
    //   стоимости карты (numUp, индекс = стоимость 0/1/2/3+), а +50% больше нет. Выключено — как раньше (upgradeMode).
    numericReward: true,
    numUp: { single: [2, 3, 4, 5], multi: [1, 1, 2, 2], aoe: [1, 2, 2, 3], block: [2, 3, 4, 5] }, // single — одиночный удар, multi — за каждый удар мультиудара, aoe — массовка, block — броня
    multiUpgrade: true,       // одну карту можно улучшать несколько раз. false — улучшенная карта больше не предлагается
    minDeck: 8,               // 11.11: в колоде героя не меньше 8 карт — в кузнице нельзя удалить карту, если их уже 8
    innateMax: 2,             // wide-range (24.11): не больше 2 Innate-карт в колоде героя
    campHeal: 0.3,            // костёр лечит каждому герою 30% макс. ХП
    // Мердж-кузня (11.11): мердж как в бою (дар уходит карте союзника, две готовые эволюционные — эволюция), но НАВСЕГДА.
    // Каждый герой может отдать одну карту за посещение. Результат получает владелец карты, НА которую мерджили.
    mforgeDestroy: true,      // true — обе исходные карты уничтожаются (колода −1); false — остаются, результат добавляется (колода +1)
    // Шансы наград. card — редкость карты в слоте 1: [обычная, средняя, редкая]. dupe — шанс, что слот 1 = копия карты из колоды.
    // up — слоты 2–3. После обычного боя оба обычные, но каждый с шансом uncommonChance становится средним.
    // После элиты и в сокровище — одно среднее + одно редкое.
    // правки 25.11: у каждого героя три варианта — новая карта / ups улучшений (по умолчанию 1: карты или героя) / пропустить.
    //   Элита — улучшение редкое. Экран наград: строка с названием и коротким описанием, «Развернуть» — карта целиком.
    // правки 30.11: «копии карты из колоды» (dupe) больше нет — новая карта всегда из пула; уже имеющаяся карта может выпасть снова,
    //   но не больше maxCopies в колоде, и только по «ведру» cardBag: на fresh новых карт — owned из уже имеющихся (не чаще)
    maxCopies: 2,
    // 02.12: свой пул карты приоритетнее общего: при выборе эффекта мерджа (и потом улучшения) в награду с этим шансом
    //   берём из своего пула карты, иначе — из общего. Пул пуст — берём из другого
    ownPoolChance: 0.7,
    // 02.12: «Эффект мерджа» в слоте улучшения — отдельным шансом по редкости слота, а не из ведра улучшений
    //   (common — после обычного боя, uncommon — тот же слот с шансом uncommonChance, rare — после элиты)
    mfxChance: { common: 0.5, uncommon: 0.5, rare: 0 },  // 04.12: слот улучшения — 50 на 50 улучшение или эффект мерджа (после элиты — только улучшение)
    cardBag: { fresh: 4, owned: 1 },
    rewards: {
      fight:    { card: [55, 35, 10], dupe: 0.25, uncommonChance: 0.15, ups: 1 },
      elite:    { card: [20, 50, 30], dupe: 0.2, ups: 1 },
      treasure: { card: [0, 40, 60],  dupe: 0 }   // сокровища на карте сейчас нет (11.11 → мердж-кузни), оставлено на будущее
    },
    // правки 28.11: улучшение «Размах» — до какого урона поднимается кап мерджа по типу боя (босс сейчас награды не даёт — конец забега)
    capByKind: { fight: 4, elite: 6, treasure: 6, boss: 8 },
    // id: tier (common | uncommon | rare), tiers: [...] — ещё в каких редкостях выпадает, on: card — на конкретную карту, hero — герою, party — всей пати.
    // Тексты — для экрана наград и окна «Улучшения». Поведение — js/meta.js (apply) и engine.js.
    // 27.11: тексты короткие (как на карте: «урон карты ×2, Экзост»), подробности — в подсказках
    upgrades: {
      // правки 29.11: у карт Силы/Стойкости без урона и брони Усиление удваивает Силу/Стойкость (Фокус +2 → +4, как Flex в StS)
      up:          { tier: "common",   on: "card",  icon: "⬆", name: "Усиление",      text: "+50% урона или брони — или +3, по переключателю upgradeMode; у карт Силы — Сила ×2. С numericReward — число по стоимости карты (numUp)" },
      draw:        { tier: "common",   on: "card",  icon: "🂠", name: "Добор",         text: "сыграл — возьми карту" },
      inspire:     { tier: "uncommon", on: "card",  icon: "📯", name: "Воодушевление", text: "следующая атака пати +50%", gen: false }, // 04.12: не в общем пуле — не выпадает // 29.11 (2): значок 📯 — ✨ теперь Чародейство мага; несколько подряд складываются (+50% +50% = +100%)
      // правки 26.11: Бронебой убран (слабый и падал постоянно). Вместо него — «Щиток» (слабее эффектов мерджа)
      guardup:     { tier: "common",   on: "card",  icon: "⛉", name: "Щиток",         text: "сыграл — +4 брони", wc: [1, 1, 0, 0] },
      // 04.12: wc — на карты какой базовой стоимости 0 / 1 / 2 / 3+ выпадает (0 — нет). «Мощный щит» — только на карты за 2+
      bigguard:    { tier: "uncommon", on: "card",  icon: "🛡", name: "Мощный щит",    text: "сыграл — +8 брони", wc: [0, 0, 1, 1] },
      maxhp:       { tier: "common",   on: "hero",  icon: "❤", name: "Здоровье",      text: "+8 макс. ХП" },
      startblock:  { tier: "uncommon", on: "hero",  icon: "⛨", name: "Закалка",       text: "8 брони в начале боя" },
      cheaper:     { tier: "uncommon", on: "card",  icon: "⚡", name: "Удешевление",   text: "−1⚡" },
      retain:      { tier: "common",   on: "card",  icon: "📌", name: "Удержание",     text: "Удержание" },
      // wide-range: w — вес в «ведре» (по умолчанию 2): Innate редкий, но за цикл ведра выпадет точно; чаще — на Power
      innate:      { tier: "rare",     on: "card",  icon: "☝", name: "Первая в руке", text: "всегда в первой руке", w: 1 },
      sharp:       { tier: "uncommon", on: "card",  icon: "🗡", name: "Острота",       text: "крит на 1 удар раньше" },
      killenergy:  { tier: "common",   on: "card",  icon: "💀", name: "Добивающая",    text: "убила врага — +1⚡" },
      // правки 26.11 (тест): самые сильные улучшения — с минусом (риск / награда), поле risk — текст минуса
      echo:        { tier: "uncommon", on: "card",  icon: "🔁", name: "Кровавое эхо",  text: "сыграл — возвращается в руку", risk: "−3 ХП каждый раз" },
      fury:        { tier: "rare",     on: "card",  icon: "🔥", name: "Вспышка",       text: "урон карты ×2", risk: "Экзост", wc: [1, 1, 0, 0] },
      strength:    { tier: "rare",     on: "hero",  icon: "💪", name: "Сила навсегда", text: "+2 урона всем атакам героя", risk: "−8 макс. ХП" },
      fortitude:   { tier: "rare",     on: "hero",  icon: "🛡", name: "Стойкость навсегда", text: "+2 брони всем картам героя", risk: "−8 макс. ХП" },
      ignorecover: { tier: "rare",     on: "card",  icon: "👻", name: "Сквозная",      text: "мили бьёт и закрытых" },
      partymerge:  { tier: "rare",     on: "party", icon: "🤝", name: "На всю пати",   text: "первый мердж хода бесплатный всем", eliteOnly: true },
      // правки 28.11: «Размах» — кап мерджа массовки / мультиудара (плашка «максимум +N») поднимается до +4 / +6 / +8
      //   по типу боя, в котором выпало (capByKind). Не складывается — остаётся лучшее
      capup:       { tier: "uncommon", tiers: ["rare"], on: "card",  icon: "📈", name: "Размах",        text: "мердж в эту карту даёт до +N урона" },
      // правки 28.11 → 29.11: «Чистый урон» (было «Доп. урон») — +2 к каждому удару мимо блока и брони, ни на что не реагирует,
      //   в мердже переходит целиком
      extra:       { tier: "common",   on: "card",  icon: "💜", name: "Чистый урон",   text: "+2 чистого урона каждым ударом" },
      // правки 29.11: синергии — урон атаки растёт от того, что пати сделала в этот ход (только атакам)
      permerge:    { tier: "uncommon", on: "card",  icon: "🤝", name: "Сплочённость",  text: "+2 урона за каждый мердж пати в этот ход" },
      perskill:    { tier: "uncommon", on: "card",  icon: "✦",  name: "Сноровка",      text: "сыграл — +2 Стойкости на ход за каждый скилл пати в этот ход" }, // 05.12: Стойкость вместо урона
      // 05.12: «Натиск» (улучшение) заменён картой-Power n_surge. «Чистый мердж» — снимает с карты минус-эффекты мерджа (mergeFx.*.neg)
      cleanmerge:  { tier: "rare",     on: "card",  icon: "✨", name: "Чистый мердж",  text: "мердж в эту карту без ограничений: снимает «+1⚡», «максимум +N», «только +4»" },
      // 05.12: только владельцу билда Крови (run.bloodOwner)
      bloodlust:   { tier: "uncommon", on: "hero",  icon: "🩸", name: "Жажда крови",   text: "порог Крови −5 (15 → 10)", needBlood: true },
      // правки 29.11: «Безлимитный мердж» — в эту карту можно вмерджить сколько угодно карт (только в режиме «один донор»)
      multimerge:  { tier: "uncommon", tiers: ["rare"], on: "card", icon: "♾", name: "Безлимитный мердж", text: "в эту карту можно вмерджить сколько угодно карт" },
      // правки 28.11: «Ловкость рук»; 04.12: «Очищение», «Пробуждение», «Дар», «Подпитка», «Лёгкая передача», «Щедрая» удалены (доска «Пулы карт»)
      drawfree:    { tier: "uncommon", on: "card",  icon: "🎴", name: "Ловкость рук",  text: "стоит 0⚡, если сыграна первой картой в ходу" },
      // wide-range (24.11): эффект мерджа на карту — из пула этой карты (её mfx) и общего пула (mergeFx.*.pool)
      mfx:         { tier: "common",   on: "card",  icon: "🟩", name: "Эффект мерджа", text: "эффект мерджа", service: true }, // 04.12: служебное — не улучшение, выпадает по meta.mfxChance (на доске не показывается)
      // правки 30.11 (тест «Статусные билды»): только герою, взявшему карту статусного билда; атака навсегда наносит костяной урон
    },

    // ---------- Карта похода (генерируется каждый забег) ----------
    // floors — этажей до босса, width — дорожек. Этажи 1–2 — только лёгкие бои; последний этаж перед боссом — костёр;
    // этаж campFloor — по краям костры, в центре бой (передышка в середине пути).
    // mforges — мердж-кузни (11.11, вместо сокровища): стоят сразу ЗА элитой, попасть в них можно только из элиты.
    // Остальные узлы — по весам weights. Элита — не раньше eliteFrom этажа. Кузниц на карте forges.
    map: { floors: 13, width: 3, campFloor: 7, eliteFrom: 4, forges: 2, mforges: 3,
      weights: { w2: 45, w3: 38, elite: 17 } },

    // ---------- Бои (до 25.11 — по волнам) ----------
    // Бой = несколько волн. Первая волна стоит на поле, следующие выходят подкреплением (tests.reinforcements:
    // каждые every ходов или сразу, когда поле зачищено). Ориентир (11.11): 2 волны ≈ 2–3 хода, 3 волны ≈ 4, элита ≈ 5–6, босс ≈ 6.
    // Волна — список врагов; мили встают вперёд, дальники — назад (за мили, если можно).
    // Баланс ботами (11.11, medium, цель ~70% побед за забег): врагов меньше по ХП, но бьют сильнее — бои короче, а ХП тает
    // merge-7 (12.11, боты medium 2×12 забегов, ~67% побед): враги толще, бои 4–8 ходов (стычка ~5, бой ~6, элита ~8, босс ~7),
    //   кривая сложности: в начале мягко, рост за этаж сильнее (этаж 12 — ХП +88%, урон +66%). Было: 0.4 / 0.04 / 2.4 / 0.025
    // wide-range (24.11, боты medium ~70–75%): пустые стартовые колоды и без стартовой брони — враги слабее (было 0.75 / 1.05)
    // этап 2 (24.11): пул карт шире (общие карты, ловушки, кровь, кости) — 0.47 → 0.45; боты medium ~50–58% (шумно, боссы трудные)
    // правки 25.11: бои без волн и новые враги — базовые числа врагов пересобраны, множители заново подобраны ботами.
    //   Боты medium (≈60 забегов): урон 0.7 → ~81% побед, 0.75 → ~63%; контроль 0.73 → 56% (шумно, 16 забегов); взято 0.71 (цель 65–70%). ХП/бой ~10% (как в StS: обычный бой
    //   −10%, неудачный до −30%). Ходы: стычка ~4, бой ~5.5, элита ~7.5, босс ~9. Рост за этаж: ХП +5%, урон +4% (было 8% / 6%).
    // правки 26.11 (враги как в StS, несколько доноров, новые стартовые колоды): ХП ×1.55, урон 0.71 → 0.75 — бои длиннее
    //   (стычка ~4 хода, бой ~5.5, элита ~6), ХП/бой ~10%; Жрец ХП 80 → 66, призыв 1 гончей (босс тянулся 13 ходов).
    enemyHp: 1.7,             // множитель ХП и брони всех врагов в забеге (29.11 (2): 1.55 → 1.7 — третья награда и Чародейство усилили пати)
    hpPerFloor: 0.05,         // + к ХП и броне врагов за каждый этаж
    // правки 27.11 (рост урона с ходами, спайки, меньше брони у героев): урон 0.75 → 0.72. Боты medium: 0.75 — ~62% побед (28 забегов,
    //   шумно: 50% / 83% / 33%), 0.71 — 83% (12), 0.67 — 100% (12). ХП/бой ~9–11%, ходов: стычка ~3.5, бой ~5, элита ~5.5–6, босс ~8.
    // правки 29.11 (плейтест до 8-го этажа: «ни одного опасного хода») — враги сильнее, см. tools/balance-log.md
    enemyDmg: 0.9,            // множитель урона всех врагов в забеге (29.11: 0.72 → 0.85; 29.11 (2): → 0.9)
    dmgPerFloor: 0.04,        // + к урону врагов за каждый этаж
    // wide-range, правки 25.11: волн больше нет — бой = одна расстановка врагов на ~5–7 ходов, сразу награда.
    // first — из какого списка ниже брать расстановку. В расстановке максимум 1–2 хитрых врага (role: "special").
    fights: {
      w2:    { name: "Стычка",             waves: 1, first: "small" },
      w3:    { name: "Бой",                waves: 1, first: "first" },
      elite: { name: "Элита",              waves: 1, first: "elite" },
      boss:  { name: "Босс: Падший жрец",  waves: 1, first: "boss" }
    },
    // merge-7 (12.11): виды обычных боёв — разнообразие встреч. on — к каким боям, weight — вес, first — список расстановок ниже,
    // hp / dmg — доп. множители ХП и урона врагов этого вида, name — приписка к названию боя.
    //   mixed — обычный; thick — Громила + 1 враг (окупается накачанная мерджем карта); swarm — 4–5 слабых (Цепь, Рикошет, массовки)
    flavors: {
      mixed: { on: ["w2", "w3"], weight: 60 },
      thick: { on: ["w3"],       weight: 20, first: "thick", name: "толстые" },
      swarm: { on: ["w2", "w3"], weight: 20, first: "swarm", hp: 0.8, name: "стая" }
    },
    // правки 29.11: толпа — раз в every боёв (случайно 3 или 4; элита и босс сдвигают её на следующий обычный бой)
    //   обычный бой — толпа из 6–9 тупых врагов (бьют, защищаются, чередуют), чтобы массовки и Разряд были нужны.
    //   hp / dmg — множители ХП и урона врагов толпы (их много — каждый слабее).
    crowd: { every: [3, 4], on: ["w2", "w3"], first: "crowd", hp: 0.6, dmg: 0.55, name: "толпа" },
    // Расстановки (одна на бой). Мили встают вперёд, дальники — за ними.
    // правки 26.11: хитрые враги с первых боёв; бывают бои с одним сильным врагом (Слизень, Голем, Гнолл), с «сильный + миньоны»,
    //   с 2–3 средними; хитрых в расстановке 1–2 (кроме «Трёх Очей» — они одинаковые и ходят по очереди).
    waves: {
      small: [["cultist", "ghoul"], ["beetle", "beetle", "hound"], ["fungus", "hound", "hound"], ["slime"], ["spiker", "archer"], ["ghoul", "hound", "shaman"]],
      first: [["ghoul", "hound", "archer", "cultist"], ["ghoul", "ghoul", "hexer"], ["warden", "ghoul", "archer", "hound"], ["slime", "archer"],
              ["beetle", "ghoul", "fungus"], ["spiker", "ghoul", "shaman"], ["hound", "hound", "ghoul", "hexer"], ["eye", "ghoul", "ghoul"], ["brute", "archer"]],
      thick: [["brute", "ghoul"], ["brute", "shaman"], ["brute", "hound", "hound"], ["slime", "slime"]],
      swarm: [["hound", "hound", "hound", "hound", "hound"], ["hound", "hound", "hound", "hound", "archer"], ["hound", "hound", "hound", "archer", "archer"], ["fungus", "hound", "hound", "hound", "hound"]],
      elite: [["nob"], ["nob", "hound"], ["sleeper", "archer"], ["golem"], ["eye", "eye", "eye"], ["brute", "warden", "cultist"], ["brute", "ghoul", "hexer"]],
      boss:  [["priest", "ghoul", "archer"]],
      // правки 29.11: толпы (meta.crowd) — почти одни тупые враги, 6–9 штук
      crowd: [["hound", "hound", "hound", "hound", "ghoul", "ghoul", "archer"], ["hound", "hound", "hound", "hound", "hound", "archer", "archer", "ghoul"],
              ["ghoul", "ghoul", "ghoul", "hound", "hound", "archer", "archer", "archer", "hound"], ["slime_s", "slime_s", "slime_s", "hound", "hound", "ghoul", "archer"],
              ["hound", "hound", "hound", "ghoul", "ghoul", "archer", "shaman"], ["hound", "hound", "hound", "hound", "hound", "hound", "archer", "archer"]]
    }
  }
};
