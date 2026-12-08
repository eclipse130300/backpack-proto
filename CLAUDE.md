# CLAUDE.md — веб-прототип Backpack RPG

Отвечать по-русски, коротко и практично. Автор — Дмитрий, Unity-разработчик и геймдизайнер. Веб он знает слабо, поэтому объяснять простыми словами.

## Что это
Одностраничный прототип кооп-боя Backpack RPG для плейтестов с друзьями в Discord. Проверяем только механики, визуал не важен.
Целевой экран — горизонтальный монитор (1920×1080, есть компактный режим до 1366×768), вид сверху. Мобильные не поддерживаем.
Опубликован на GitHub Pages: сайт собирается из ВСЕХ веток (`.github/workflows/pages.yml` → `tools/build-pages.sh`). `main` — корень https://eclipse130300.github.io/backpack-proto/, любая ветка X — папка `/x/` (имя маленькими буквами, не a-z0-9- → «-»), список — `versions.html`. Пуш в другую ветку запускает `branch-push.yml`, тот — пересборку от `main` (окружение github-pages пускает только main).

## Версии (вариации игры)
- Каждая вариация механики («мердж», «больше оружия»…) — отдельная ветка от `main` со своей ссылкой. Дмитрий говорит «в merge сделай…» — правим и пушим только эту ветку. Если ветка не названа — спросить, в какую версию.
- Понравилось → влить в `main` (по его слову). Не понравилось → удалить ветку (по его слову). `v1-old` — замороженная игра до мерджа (18.10), не трогать.
- `js/version.js`: сборка вписывает `window.BP_BRANCH`; для не-main версий ключи `localStorage` `bprpg-…` получают приставку `bprpg@<ветка>-` (кроме `bprpg-name`), комнаты PeerJS — тоже. Новые ключи хранилища называть `bprpg-…`, тогда они изолируются сами.
- Имена веток `css`, `js`, `tools` нельзя (заняты папками).

Источник правды по геймдизайну — не этот репозиторий, а Google Doc «GDD AI», `Docs/GameContext.md` в Unity-проекте BackpackRPG и Miro.
Прототип реализует то, что там решено, плюс эксперименты под переключателями. Если правка в прототипе противоречит решённому — спросить.

## Устройство (без сборки, без фреймворков)
- `index.html` подключает обычные `<script>` (не ES-модули), чтобы игра открывалась и двойным кликом через `file://`. Всё лежит в глобальном `window.BP`.
- `config.js` (`window.GAME_CONFIG`) — все данные: rules, tests (переключатели), shapes, cards, weapons, heroes, enemies, questConditions/questRewards, encounters. Дмитрий правит его сам на github.com, поэтому комментарии в нём обязательны и должны быть актуальны.
- `js/hex.js` — геометрия поля 6×2, хексы ровной стороной к героям (flat-top): row 0 передний (внизу), row 1 задний строго за ним в той же колонке; колонки 0, 2, 4 ближе к героям, 1, 3, 5 сдвинуты на полхекса назад. 6 направлений: ↗ ↑ ↖ ↙ ↓ ↘.
- `js/cards.js` — текст карты (генерируется из effects), проверка цели, расчёт урона и крита (с превью), мердж и его стоимость (`mergeCost`), тип карты для цвета (`kind`).
- `js/gifts.js` — мердж в режиме «дар» (`tests.merge.mode: "gift"`), версия merge-2 (19.10): каждый дар = иконка + одно число (`badges`, `gifts.*.icon`), повтор дара +50%. Родной дар карты (`cards.*.gift`), пересборка из `giftBase` + даров (`rebuild`). Взрыв несёт фигуру своей массовки (`gift.steps`) → `card.zoneSteps` (клетки сверх родной фигуры) бьют `card.zone` (50% за Взрыв), `Cards.nativeCells`/`zoneCells`/`areaTargets`. Цепь: `card.chain` = N прыжков по соседям с наименьшим ХП, не битым картой, N×50% → 50%. Пробой: враг за каждой целью (`card.pierce`). Прибавка 50% урона (атака→атака) — в `damage.amount`, у массовки на всю родную фигуру. Отданная карта уходит в сброс чистой. Порядок даров = порядок первого мерджа (`stepOf`): плашки и показ урона по шагам (`hit.src/step` → `fx.src/step/play`, в `ui-fx.js` шаг × 200 мс, иконка источника у числа). Угол карты — `BP.Icons.costHtml/statsHtml` (⚡ стоимость, ⚔️ урон, 🛡️ блок).
- merge-4 (24.10, вариант D): в `js/gifts.js` прибавки урона нет (`bonus` не ставится), дары в полную силу, повтор по шкале `esc(n) = 2n − 1` (1, 3, 5): `card.repeat`/`card.chain` = число доп. ударов/прыжков по 100%, `card.execute` = esc (×1+esc), Броня/Прикрытие = esc×100% урона, Толчок = esc клеток, Мощь — `powerMult` ×(1+n), Зона `card.zone = 1`. `Mech.rico` = 2N − 1. Атака→атака без подходящего дара мерджить нельзя.
- merge-6 (10.11): дары Зона и Добивание убраны из `config.gifts` (код Зоны остался, карт с ним нет). Новые: `open`/`covered` → `card.openBonus`/`coveredBonus` = esc, множитель `Gifts.bonusMult` (по `Cards.isExposed` на момент расчёта, рядом с `executeMult` в `computeHits`); `sharpen` → `card.sharpen` = N (подходит только картам оружия с критом по счётчику): в `computeHits` счётчик стартует с `count + sharpen` (не дальше `every − 1`), `critInfo` учитывает. Второй режим карты `cards.*.alt` {target, effects} (Искра): `Mech.altView(card)` — та же карта с целью/эффектами из alt; `checkTarget`, `engine.playCard` (в сброс уходит настоящая карта), `ui-drag.isValid`, `sim.targetsFor` понимают цель `{hero}` у карты с alt. Фигуры `back2`, `chevDown`, `chevUp`. `rules.minDeck: 0` — без добивки слабыми ударами.
- merge-7 (12.11, от beta-meta): простой мердж в `js/gifts.js` — `mergeable` (урон или блок, не `noMerge`), `mergeBlock` (почему нельзя: атака→защита, толчок→притяжение, массовка без `tests.merge.aoeReceive`), прибавка `card.bonus` = `tests.merge.donorDamage` × урон отданной (защита→защита — `card.blockBonus`), дары линейно (`esc(n) = n`, `Mech.rico` = N), свойства удара на доп. ударах (`extraHits` → `bonusMult`, `mult`, `ab`, `nb`). `Gifts.afterPlay` — одноразовая прибавка при `tests.merge.keepDamage: false`; `tests.merge.exhaust` — отданная карта не в сброс. Режимы add/flat, `costGrowth`, `sharedDeck`, `fixedShapes` из настроек убраны. Векторные массовки `tests.vectorAoe` (`Engine.vectorAoe`, `ui-drag.aim` — поворот за курсором от центра клетки). Полоска врага `enemyBar` (ХП + броня, `e.maxArmor`). Виды боёв `meta.flavors` (`runmap.pickFlavor`: mixed / thick / swarm, свои волны и множители hp/dmg). `tools/balance-sim.js` понимает `BP_SET='{json}'` — временная правка конфига.
- 13.11 (merge-7): `tests.merge.lifetime` all | fused | turn (`Gifts.lifetime`, старый `exhaust` = fused); «на один ход» — `card.preMerge` (чистая копия, `Gifts.cleanCopy`), `Gifts.expire` в `engine.playCard` и `endPlayerTurn`. Полоска героя `hpBar` = `.bar.hpar.hero-bar` (ХП / стартовый блок / блок). Маг: Искра убрана, Разряд базовый, Огненная стрела → Испепеление.
- wide-range (24.11, от merge-7): `js/wide.js` — мердж-сложение (`tests.merge.mode: "sum"`, Gifts делегирует сюда по `card.wr`), эффекты мерджа `config.mergeFx` (side in/out/both, cond, do; на карту — `wMods` → `rebuild`, «сразу» — `wPending` → `afterMerge` из `engine.mergeCard`), распад после розыгрыша (`release`), Power/Exhaust (`exhaustPlayed`, `h.exhausted`), статусы героя (`dmgBuff`+`strTurn`, `blockBuff`+`toughTurn`, `critReady`, `barrier`, `thorns`, `keepBlock`, `mergeStr`, `aoeBonus`, `fade`) и врага (`vuln` стаки, `mark`, `weakNext`, `missAll`), лимит руки пати (`rules.partyHand`, `deck.draw`), поле 6×3 (`hex.frontCells` — все клетки впереди), награда `mfx` (`Meta.weighted`, `Wide.rewardFx`). Карты w_* / a_* / m_*.
- wide-range этап 2: `js/wide2.js` — ловушки (`state.traps`, `trigger`, `onMove` из `engine.push`/`arrive`, `afterHits` — карты лука), Кровь (`h.blood`, `lostHp` из `hurtHero`, `heal`), Кости (`h.bones`, `onKill` из `hurtEnemy`, `e.deathMark`), Накопитель (`h.quiver`, `turnEndHero`, `h.retainAll`), общие n_* (`state.costDown` + `costDown` в `deck.draw`, `partyTurnEnd`), выбор из руки (`state.choice.kind` discard/burn → `Mech.choose` → `chooseHand`). Награды: `Meta.bag` (ведро) для вида улучшения и эффекта мерджа, `meta.innateMax`, `upgrades.*.w`.
- wide-range, правки 25.11: бои без волн (`meta.fights.*.waves: 1`, `first` — список расстановок в `meta.waves`, `tests.reinforcements` off).
  `js/foes.js` — новые действия врагов (`buff` → `e.str`, `guard`, `charge`, `debuff` → `h.debuffs` weak/hvuln, `heroDmg`), тексты намерений
  (`badge/long/short`, ui-game/ui-fx падают туда для незнакомых типов); `engine.computeIntent` → `Foes.prepare`, `actEnemy` → `Foes.act`.
  `mech.pickAction`: после `charge` — удар по плану. `config.enemies.*.role: "special"` — хитрый враг (в расстановке 1–2).
  `js/status.js` — все статусы героя/врага списком {icon, name, text, bad}, значки `.st-chip` с подсказкой (`data-tip="status"`).
  `js/ui-bigcard.js` — крупная карта (`BigCard.html`, `body` — текст словами); ui-cardtip показывает её вместо столбика иконок.
  Награда: `meta.rewards.*.ups` (1) — карта + одно улучшение; экран — строки с «Развернуть» (`UIMeta.toggleOpen`).
  `js/offer.js` — обдуманный мердж (`tests.merge.deliberate`): `state.offers[heroId] = uid`, действие `offer`, `Offer.mergeBlock` в `merge`,
  `Offer.hidden` — рука чужого игрока рубашками (ui-game). Боты: `sim.statusValue/turnBuffValue` (долгие статусы), угроза новых врагов,
  добор/энергия от эффектов мерджа; отчёт «Механики за бой» по `cards.*.build`.
- wide-range, правки 26.11: `js/foes2.js` — пассивки врагов (`config.enemies.*.passive` → `e.pass`: curl, thorns, split, spores, sleep+metal,
  enrage, stagger) и действия ritual / grow / heal / summon / junk (через `Foes.act` → `Foes2.act`). Хуки в engine: `makeEnemy` → `Foes2.init`,
  `hurtEnemy` → `onHurt`/`onDeath` (Деление снимает врага без «убийства»), `actEnemy` → `afterAct` (сон не двигает цикл, `once`-действия —
  `e.used`, пропуск в `mech.pickAction`), `playCard` → `onCardPlayed` (Злость), `computeIntent` → `intent` (сон). Дебаффы `frail`
  (`Mech.blockOf`) и `entangle` (`Cards.checkTarget`, `ui-game.grey`). Мусор `junk_daze`: `unplayable`, `ethereal` (в `endPlayerTurn` → `h.exhausted`).
  Цели врагов `tests.enemyTargeting: "C"` — коридоры + фокус (`state.focusHero` на ход, `tests.focusChance`).
  Мердж: РЕШЕНО — эффект мерджа работает на владельца карты с плашкой (`Wide.mergeInto` → `fire(fx, side, owner)`, бонус герою → `to = owner`),
  side по умолчанию "both"; `do.energy`; `do.flat` (массовки/мультиудары, только у хозяина, за каждого донора). Несколько доноров —
  `tests.merge.multiDonor` (`card.donors[]`, `donorUids`, `donorOwners`, `donorCards` в режиме "lose"; `card.donor` = первый — для совместимости),
  `Wide.firedText` сворачивает одинаковые эффекты. Награда: экран вкладками героев (`UIMeta.renderReward`, действие `reward-tab`),
  улучшения `guardup` (`card.upBlock`), `fury`, риск `upgrades.*.risk` (echo → `echoCost`, strength/fortitude −8 макс. ХП); защита и карты с mfx
  чаще в `Meta.cardOffer`. Ловушки — зона клетка + 6 соседей (`wide2.ZONE`).
- wide-range, правки 27.11: `js/ui-cardfx.js` — эффекты карты значками в двух рамках (зелёная `active` — активные + сработавшие
  эффекты мерджа по `card.fired[].id`, синяя `potential` — ещё не сработавшие `card.mfx`), `damageNow` (урон с Силой/Чародейством, красный
  если больше базового — `Icons.statsHtml(c, state, hero)`). `ui-cardtip.faceHtml` → `CardFx.frames`; крупная карта (`ui-bigcard.js`) —
  рамки + короткий текст + поле «Мердж»; через 1 с — `showDetails` (боковые подсказки по `CardFx.details`). Мердж: урон мультиудара донора
  = один удар; `mergeFx.*.do.total` — flat на все удары вместе. `rules.enemyRamp` {from, per} → `Foes.ramp`/`prepare` (рост урона врагов
  с ходами, статус ⏫ в `Status.enemy`). Эффект `arcane` (Магическая стрела, `card.arcane`, `h.arcane` до конца хода, в `computeHits`).
  `tools/tension-sim.js` — напряжение боя по ходам (намерения врагов vs блок в руке, доля спайков).
- wide-range, правки 28.11: миниатюра — у эффекта мерджа с условием красный «!» (`CardFx.hasCond`, fixed-плашки без «!»). Крупная карта
  (`ui-bigcard.js`) без значков: описание `desc` из `CardFx.active(...).say`, у каждого эффекта `gain` base / up / merge (`CardFx.pristine` —
  чистая карта через `Engine.makeCard`, до мерджа — поля `Wide.SNAP` из `wBase`), полученное зелёным `.bc-gain`; мердж — `CardFx.fxSay`
  (слова + мини-иконки `.mi`). Награды: боковые подсказки при наведении (`ui-cardtip.rewardTip`). Статус ⏫ убран (рост урона остался).
  Улучшения: `capup` (`ups.capup` = число из `meta.capByKind[kind]`, `card.capUp` → `Wide.rebuild` hostFlat; `upgrades.*.tiers` — доп. редкости),
  `extra` (`card.extraDmg` +2 — в `computeHits` к base, в `SNAP`, донор передаёт целиком), `cleanse` (`card.upCleanse` → `engine.playCard`
  снимает `h.debuffs`, `disableNext`), `drawfree` (`card.drawFree`: `deck.draw` вне `state.startDraw` → `tmpDown`/`freeNow`, возврат в
  `Wide2.partyTurnEnd`). Карта `a_barbed` (поле `extraDmg`).
- wide-range, правки 29.11: `js/wide3.js` — Кровь/Кости через порог (`rules.threshold`; `card.blood/bone`, `h.necro`; счётчики `e.blood/e.bone`,
  `onHit` из `engine.playCard` после `hurtEnemy`; Кости — осколки соседям `hurtEnemy(..., "bone")`, гирлянда с ограничением), эффекты
  `bloodMark`, `necro`; счётчики хода `turnStats.skills` (`Wide.typeOf` = Атака/Защита/Скилл) и `turnStats.extraDraw` (`deck.draw` вне
  `state.startDraw`) → `Cards.synergy` (улучшения permerge/perskill/perdraw → `card.perMerge/perSkill/perDraw`); толпа `meta.crowd` →
  `Wide3.crowdFlavor` из `runmap.makeEncounter` (`state.run.crowdIn`). Мердж: `tests.merge.multiDonor: false` по умолчанию, `card.avgMerge`
  (среднее в массовку/мультиудар в `Wide.rebuild`), улучшение `multimerge` → `card.multiMerge`. Цепь (`gifts.extraHits`, `card.wr`): прыжки по
  всем соседям, ½ урона по цели (с критом), `chainDmg` больше не нужен; рикошет с критом. Чистый урон `card.extraDmg` — отдельные удары
  `src: "pure"`, `nb: true` в `computeHits`; показ «5 +💜2» (`Icons.statsHtml`, `CardFx.damageNow().pure`). `mergeFx.do.buffUp`.
  Угасание удалено. Враг `passive.steady` (`engine.actEnemy`: `missAll` снимает один удар). Благословения — `Status.blessings` (h.perm,
  run.relics) на фишке героя. `tests.debug.enemyCycle` — список действий врага по кругу в подсказке. Жирный меч `.sw` — `CardFx.sword`.
- wide-range, правки 29.11 (2): благословение «Чародейство» — `heroes.*.arcane` (`Wide.arcaneOf/onAttack` из `engine.playCard`, `h.arcane`
  в `computeHits` и `CardFx.damageNow` для всех атак героя, значок — `Status.blessings`). Мердж: донор несёт `d.giftDmg` (`Wide.giverBonus` —
  Сила/Чародейство отдавшего). Массовки — плашка `aoe_tax` (`do.aoeTax`, `Cards.mergeCost(state, hero, card, dst)` +1, урон донора целиком).
  `cards.*.coveredOnly` — `Cards.checkTarget`, `sim.targetsBase`. Таран: `engine.push` ставит `e._bump`, `Wide3.ram` — оглушение +50%.
  `passive.immovable` (Громила) — `engine.push/pull`. Приказ полководца — эффект `freeNext` (`Wide2.makeFree/spendFree`, `h.freeNext`,
  `spendFree` из `playCard`/`mergeCard`). Награды: `meta.numericReward` + `meta.numUp` (`Meta.numDelta/numText/numOffer`, «Усиление» числом
  в `apply`, третья награда), копии только небазовых карт. Сгоревшая карта — `fxPublic` над героем (`deck.draw`).
- wide-range, правки 30.11: `Status.hero` — у статусов `dur` run / fight / turn, `Status.chips(list, who, id, only)`; фишка героя — `.bless-row`
  (над фишкой) и `.hst-row`. Награды: `Meta.cardOffer` — ведро `cardslot:<hid>` (`meta.cardBag`, `meta.maxCopies`), «копии» (dupe) нет;
  экран — `UIMeta.upKind`, `BigCard.html(..., {newFx, newUp})` (новое зелёным, `CardFx.active` → `upId`). Эффект мерджа `do.dbl`
  ("dmg"/"block") → `wMods` `dblGiven`/`dblHost` в `Wide.rebuild`. Эффект `critReady` — на цель-героя (`to`). Статусные билды:
  `tests.statusBuilds` → `Meta.sbHero`, `state.run.sbOffered/sb`, улучшение `upgrades.bone` (`needBuild`), эффект `boneHand` (wide3).
  02.12: эффект мерджа в слоте улучшения — `Meta.mfxOffer` по `meta.mfxChance[tier]` (не из ведра), `pickFx` — свой пул с шансом
  `meta.ownPoolChance`, вес по базовой стоимости карты (`Wide.rewardFx`).
- wide-range, правки 04.12 (доска «Пулы карт»): `js/wide4.js` — условия мерджа `cond.targeted` (на владельца плашки целится враг) и
  `cond.blockMin` (в `Wide.condOk`), результаты `do.lowMult` (`card.lowMult`) / `cards.*.fullMult` (Подпитка) → `Wide4.hitMult` в `computeHits`,
  `do.mergeTax` → `Cards.mergeCost`; эффекты `strPerDraw` (Ловкач), `giveDraw` (Передача, `turnStats.merges`); Ловкость рук (`drawFree`) —
  0⚡ только первой картой героя в ходу (`Wide4.onDraw/afterPlay`). `cards.*.fxPool` — свой пул эффектов карты (к `mfx` в `mfxPool`).
  Кровь/Кости через порог удалены; новая Кровь в `js/wide3.js`: `card.blood` / `h.bloodAll` (Кровавый пакт), `h.bloodCnt`, каждые
  `rules.bloodEvery` — +`rules.bloodHeal` ХП, `bloodHand` (Кровавая ладонь). `tests.statusBuilds` убран. Улучшения: `upgrades.*.wc` —
  веса по базовой стоимости карты 0/1/2/3+ (0 = не выпадает), `gen: false` — не в общем пуле, `service: true` у `mfx` (только для показа
  награды); слот 2 награды — эффект мерджа с шансом `meta.mfxChance` (50%). Эхо без лимита. `cards.*.noUps` — улучшения не выпадают.
- wide-range, правки 05.12 («яркие билды»): `js/wide5.js` — эффекты `drawStr` (Натиск, из `Wide3.onDraw`), `critGive` (Наводчик,
  `Wide.afterMerge` → `onGive`), `holdAll` (Терпение: `engine.endPlayerTurn` → `turnEndHero`, `card.holdDmg` в `Cards.synergy`, снимается
  в `release0`), `trapStr` (`Wide2.trigger` → `trapDmg`; новые ловушки `pit`/`xbow`), `boltBonus` (`cards.*.bolt`), `boltHand`, `bleed`
  (`e.bleed` ×2 в `Wide3.onHit`), `tauntAll`; улучшение Сноровка → `card.skillTough` (`Wide3.onPlayed` → `Wide5.onPlayed`), `cleanmerge`
  снимает `mergeFx.*.neg`. Кровь одного героя: `state.run.bloodOwner` (первый взявший карту `build: ["blood"]`, `Meta.grant`), `Meta.pool`
  режет карты Крови другим, `cards.*.bloodOnly`, `upgrades.*.needBlood` (`bloodlust` → `h.perm.bloodLess`, `Wide3.every(state, h)`).
  Цепочка эффектов: Wide → Wide2 → Wide3 → Wide4 → Wide5 (`state._primary` — цель для Wide5).
- wide-range, правки 06.12: Колчан (`Wide2.turnEndHero`) считает удержанные карты (тот же фильтр, что `keep` в `engine.endPlayerTurn`;
  Wide5.turnEndHero теперь вызывается раньше). Общие билды: теги `build` карт из `meta.extraPool` — владелец `state.run.buildOwner[tag]`
  (`Meta.grant`), `Meta.pool` → `sharedTaken`; в одной выдаче `state._claim` (ничейный тег — одному герою, герои в случайном порядке).
  `run.bloodOwner` = `buildOwner.blood` (для `bloodOnly`/`needBlood`). Удалены w_anger, a_over, m_wedge, m_meteor, n_order, n_regroup.
- wide-range-2.0 (06.12, от wide-range): `js/nodes.js` — узлы вне боя (фаза `node`, `state.node` {kind camp|shop|event, offers, picks, done},
  действие `nodePick` {hero, idx, card}; `meta.events`, `meta.shop`, `meta.campChoice`), `js/ui-nodes.js` — их экраны; `runmap.generateSts`
  (`meta.map.layout: "sts"`, shopFloors / campFloors / weights). `js/minions.js` — Вожак/Миньоны (`meta.minions`, бегство в `onDeath`
  из `engine.hurtEnemy`, `leaderHp`), Ярость последнего (`rules.lastStand`), эскалация (`rules.escalate`, `afterAct` из `actEnemy`);
  `rules.soloMult` в `engine.makeEnemy0`. Простой мердж: `tests.merge.simple` (`Wide.initCard` → `mergeSimple.remap`, `mergeFx.k_*`,
  поле `scale` — число от Силы/Стойкости владельца), лимиты `perTurn` / `partyPerTurn` в `engine.mergeCard`. `tools/run-trace.js` —
  структура забега, бегство/Ярость, «скучное добивание», колода перед боссом.
  Полишинг 06.12: ресурс «Передачи» `h.gives` (`tests.merge.gives`, `Wide.turnStart`, трата в `engine.mergeCard`, кружки `UIGame.gives`),
  доноров без лимита; `Wide.simpleFixed` — мультиударам плашка `multi_merge` (flat по стоимости `multiFlat`, `aoeTax` = `multiTax`), у массовок
  ограничений нет. `rules.hitCap` в `Foes.prepare` (не в бою с боссом). Ловушки: `trap.turn`, `Wide2.turnTraps` из `startPlayerTurn`.
  `cards.*.needs: "trap"` → `Meta.pool`. `boltHand.bonus`.
- Пакет 08.12 (wide-range-2.0): `js/wide7.js` (грузится после engine/nodes, часть хуков — обёртки над методами модулей: `Engine.applyAction` → `refresh`, `Wide5.applyEffect/effText/trapDmg/onGive`, `Wide2.onKill/partyTurnEnd/chooseHand`, `Foes.prepare`, `Foes2.onHurt/statuses`) — `cards.*.cheap` kill|armor (`c.dyn` + tmpDown), новые `bread.k` (attackers/near/front/elite/thorns, `Cards.synergy(state, card, target)` → `state._synT`), эффекты disorient/backHit/trapCheap/burnPick/convertHit/strPerMerge/feast, `echoCopy`, мердж `do.freeFirst/gives` (`Wide7.pending` из `Wide.afterMerge`), благословения `h.perm.bless` (`meta.blessings`), запреты часовен `h.perm.ban`, решающий ход `rules.decisive` (`state.ds7`, `e.ds7`); хук `Wide7.turnStart` в `startPlayerTurn`, `mergeBan` в `mergeCard`. `js/shrines.js` — узлы `temple`/`chapel` (через `Nodes.enter/pick/bot`, экран в `ui-nodes`), `meta.temple`, `meta.chapels`, `map.temples`. Предложение карт (`tests.merge.deliberate`) — без рубашек, и в соло (`Offer.mergeBlock` по герою, боты `sim.offerFor`). Условный мердж удалён, мультиудар — только кап `flat2hit`, `ups.wipe` — Часовня забвения.
- `js/evolve.js` — эволюция (merge-3, `tests.evolution`): карта с `evolve` (все за 2+ энергии, класс `evo` — золотая рамка); две мерджнутые эволюционные карты разных героев (`Evolve.ready` → класс `evo-ready`, фиолетовое свечение). `Cards.canMerge/mergeInto` сначала спрашивают `Evolve.can/apply`: целевая карта становится `cards[evolve]` (`evolved: true`), урон = база обеих + прибавки, дары переходят (`Gifts.incoming`), `evolvedFrom`. Свойства эволюций: `mult`, `finisher`, `ignoreBlock` (`hit.nb` → `hurtEnemy(..., noBlock)`), `returnOnKill`, `ignoreCover`; area `row`/`all`/`withCover`; эффекты `pull`, `blockPartyPct` (в `engine.js`). fx `evolve` → надпись по центру поля (`ui-fx.js`). Боты эволюционируют через обычный `bestMerge`.
- `js/mech.js` — card-mechanics-1 (21.10): броня врагов (`e.armor`, `absorb`: блок → броня → ХП, `armorBreak` ×2, `ignoreBlock` мимо обоих), рикошет (`rico`, дар `pierce`, `needsDir` — одно направление атаки на толчок и рикошет), столкновение → `e.vuln` (+`rules.collisionBonus`), динамические массовки (`area: "rays"`/`"level"`, `dynCells`, дар Зона несёт `rays`/`level`), поддержка (`buffDamage`/`buffBlock`/`miss`, `h.dmgBuff/blockBuff/miss`), выбор карты (`state.choice`, действие `choose`, `autoPick` для ботов и конца хода), враги (`pickAction`: раненый берёт действие с бронёй; `disable` Жреца → `h.disableNext/out`), `botBonus` для ботов. Эволюции `retain`.
- `js/reinforce.js` — подкрепления (merge-3, `tests.reinforcements`): `encounters.*.reserve`, `state.reinf = {left, next, marks}`; `onTurnStart` в `startPlayerTurn`, `spawnNow` в `checkFightEnd` (поле пустое — волна сразу), `engine.makeEnemy/arrive`. Метки клеток — класс `hex.incoming`, счётчик `.reinf` над полем.
- `js/ui-cardtip.js` — карта в руке иконками и подсказки (merge-3, 20.10): `parts(state, hero, card)` — список {icon, value, short, long, face, cls}; `faceHtml` — иконки на лице карты (описания на карте нет); подсказка 1-го уровня через 0.5 с над картой (`.ctip`), 2-го — через 1 с на строке (`.ctip2`). Особое свойство эволюции — `cards.*.special`. Каталог и подсказки врагов/героев — по-старому (`ui-fx.js`).
- Розыгрыш (18.10): карты на героя — только на фишку героя на поле; «на себя»/«без цели» — только над полем боя; над панелью руки — тихая отмена.
- `js/deck.js` — колоды: сборка на бой (обычный режим и общая колода `tests.sharedDeck`), добор, сброс. У карты `owner` (id героя) или `shared: true`.
- `js/weak.js` — слабые удары оружия (`weapons.*.weakCard`, добивка до `minDeck`), заготовка «Слабый удар (любой)» в общей колоде, которая при доборе становится слабым ударом героя (`adapt`), эффект `sparks` (искры мага).
- `js/engine.js` — правила: забег, бой, ход игроков, фаза врагов (`enemyStep` по одному врагу), толчок с пересчётом целей (`reintent`), лог, итоги. Состояние — чистый JSON.
- beta-meta (11.11): квест боя удалён. `config.meta` — стартовые колоды, пул и редкость карт, улучшения, награды, карта, волны.
  `js/meta.js` — `state.run` (decks[hid] = описания карт {uid, id, weapon, ups}, relics, map, node, vote), `h.perm` (maxHp/startBlock/dmg/block); `Meta.build` собирает карту боя из описания + `apply(ups)`; `refreshView` кладёт готовые карты в `h.runCards` (окно «Колода» вне боя, награды, кузница); `makeReward` (state.reward {offers, picks}), `pick`, `forge` (state.forge.done), `camp`. Постоянные дары — `Gifts.addPerm` (`card.permGifts`, переживают `clean`, не дают ★).
  `js/mforge.js` (11.11) — мердж-кузня (узел `mforge` сразу за элитой, `placeMforges`): `MForge.result` считает мердж на копиях готовых карт (`Cards.canMerge/mergeInto`, постоянные дары = «★» для эволюции), новая карта = описание с `ups.gift` или `evo {dmg, cost, from}` (`buildEvo` в `Meta.build`); `meta.mforgeDestroy` — исходные уничтожаются / остаются. Действие `mforge` {hero, card, ally, allyCard | skip}, `state.mforge.done`. Сокровища на карте нет, «На всю пати» — `eliteOnly`. Награды: `meta.noReward` (базовые карты не предлагаются), `meta.dupeFrom` (дубли с 4-го боя), `meta.minDeck` 8.
  `js/runmap.js` — генерация карты, голосование (`mapVote`, хост через `vote.result.ms` шлёт `mapGo`, `session.maybeGoOnMap`), бой из волн (`enc.waves` → `Reinforce` выпускает волну целиком, `enc.hpMult/dmgMult` — `meta.enemyHp/enemyDmg` и рост за этаж), `afterWin` → награда или `victory`.
  Фазы вне боя: `map | reward | camp | forge | mforge | victory` (экраны — `js/ui-meta.js`), «Готово» — действие `metaReady` (владельцы всех героев, `Engine.metaPlayers`). `startFight(state, enc)` принимает объект боя (номер — старый режим). Хуки улучшений: `engine.playCard` (draw, inspire → `state.inspire`, killenergy, echo), `engine.mergeCard` (feed), `cards.mergeCost` (freemerge, relic partymerge), `cards.computeHits` (inspire, sharpPerm), `gifts.incoming` (generous), `deck.buildFight` (innate). Боты проходят весь забег (`sim.botNode/botMeta`), сводка по видам боя.
- `js/net.js` — транспорт: PeerJS (WebRTC P2P через публичный сервер PeerJS, библиотека с jsDelivr) или BroadcastChannel (`?net=bc`, вкладки одного браузера, для отладки).
- `js/session.js` — роли local / host / client. Хост авторитетен: применяет действия через `BP.Engine.applyAction`, крутит фазу врагов и рассылает `publicState`. Клиент только шлёт действия.
- Переподключение (merge-5, 03.11): клиент шлёт в `hello` ключ `rid` (`sessionStorage` `bprpg-rejoin-id`, свой на вкладку); хост помнит `S.rids` → pid. Обрыв: `Engine.playerLeft` вне лобби оставляет игрока с `away: true`, героев отдаёт хосту с `h.away = pid`; возврат — `Engine.playerBack`. Клиент пингует хоста (`ping/pong`), 10 с тишины или закрытие связи → `S.reconnecting`, повтор входа каждые 3 с. Хост PeerJS переподключается к серверу каждые 3 с после `disconnected`. Для проверки — `BP.Session.debugDrop()` во вкладке клиента (`?net=bc`).
- Серые карты (`.unaffordable`) — `grey()` в `ui-game.js`, одинаково для своих и чужих рук.
- `js/ui-game.js` (отрисовка боя: поле, фишки героев, руки всех трёх героев внизу), `js/ui-drag.js` (перетаскивание и клик-выбор целей, мердж на карты союзника, поворот массовок ПКМ, призрачные хексы ✕ за краем, панель подсказок `#board-hint`, ромб мерджа на месте стоимости карт союзников, их обычная стоимость скрыта), `js/ui-fx.js` (цифры урона, тряска, стрелки намерений, мерцание целей врага, тултипы с обходом стрелок — по `state.fx`), `js/icons.js` (SVG-картинки карт и портреты), `js/ui-quest.js` (выбор квеста на месте рук, рулетка), `js/ui-deck.js` (окно «Колода»/«Сброс»), `js/ui-settings.js` (модалка настроек: цветные группы, пояснения по клику на «i», без ховер-подсказок), `js/ui.js` (меню, лобби, итоги, кнопки).
- `cards.html` — страница «Карты» (каталог + симулятор), те же скрипты, что игра: `js/catalog.js` (каталог, группировки, фильтры, панель карты; `BOARD_URL` — ссылка на доску заявок), `js/catalog-sim.js` (вкладка симулятора, результаты в `localStorage` `bprpg-sim-results`), `js/sim-worker.js` (фоновый поток на http/https; на `file://` считает в основном потоке).
- `js/sim.js` — боты smart / medium / sloppy и сводка (`BP.Sim.runOnce`, `summarize`, `verdict`): общий код для страницы и `tools/balance-sim.js` (консоль, Node). По картам считает «была в руке → сыграна» (`playRate`).
- Карты по заявкам Дмитрия помечаются `isNew: true` и `added: "дата"` — значок 🆕 в каталоге. Снимать `isNew`, когда Дмитрий скажет, что карта больше не новая.
- Настройки хоста (⚙) сохраняются в `localStorage` (`bprpg-config-override`) и перекрывают `config.js`. Об этом в лобби висит предупреждение. При смене `version` в `config.js` старые настройки сбрасываются — повышать `version`, когда меняется структура конфига.

## Правила работы
1. Не тащить сборщики, npm-зависимости, фреймворки и ES-модули: проект должен оставаться «залил файлы — работает».
2. Новые механики — данными в `config.js` и, где это эксперимент, под переключателем в `tests`. Новый тип эффекта: обработать в `engine.js`, описать в `cards.js` → `text()` и в комментарии конфига.
3. Менять одно правило за раз, минимально. Файлы держать небольшими (ориентир до ~300 строк, `engine.js` уже на пределе — новое выносить в отдельный файл).
4. Действия игрока проходят только через `applyAction` на хосте, UI состояние напрямую не меняет.
5. Если меняется то, что видит или делает игрок, — обновить `README.md`.
6. Работать только в этом репозитории, другие репозитории Дмитрия не трогать. Пушить после проверки (любой пуш — сразу выкладка своей версии).

## Как проверять
- Локально: `python3 -m http.server` в корне репозитория и Playwright (Chromium предустановлен). CDN PeerJS из облачного контейнера обычно недоступен — его запросы блокировать (`route('**/cdn.jsdelivr.net/**', abort)`), локальная игра работает и без него.
- Сеть: две-три вкладки в одном контексте браузера с `?net=bc` (хост создаёт комнату, остальные входят по коду) — проверяется вся логика хоста и клиента. Настоящий PeerJS проверяет Дмитрий у себя.
- Баланс: движок запускается в Node без DOM (`global.window = global; require` файлов `config.js`, `hex.js`, `cards.js`, `weak.js`, `deck.js`, `engine.js`, `quests.js`, `sim.js`) — удобно гонять бота на сотни забегов (`node tools/balance-sim.js 100 smart --seed 1`).
- Страница «Карты»: открыть `cards.html` и `cards.html#sim`, прогнать 30 забегов sloppy — без ошибок в консоли.
- После правок смотреть скриншоты 1920×1080 и 1366×768 и проверять, что в консоли нет ошибок.

## Заглушки (не решения по игре — не выдавать за решённое)
Смерть героя (встаёт к след. бою с `reviveHp`), единственный дебафф «Проклятие» (статусы отложены), 
крит по счётчику только у карт оружия, враги сверху / герои снизу, условные герои Милишник / Маг / Стрелок.
Решено и учтено: толчок меняет цель врага по новому коридору (провокация сильнее), прикрытие пересчитывается; щит — отдельный тип снаряжения (`weapons.*.kind: "shield"`), пока только у милишника; мердж решён, бонус живёт до конца боя (переживает сброс); бусты только в простых числах — 50%, ×1.5, ×2, +1 (18.10); мили (герои и враги) бьют только открытых — задний закрыт, если занята клетка прямо перед ним; враги не шагают; задачи пати убраны (17.10) — их место занял квест боя; добор ровно `rules.drawPerTurn` (4) карт за ход, не «до N» (несгоревшая квестовая — пятая); классов нет — колода героя = карты оружия + кооп-карты + слабые удары до минимума.
Эксперименты (не решено): слабые удары от оружия (меч 3 мили / лук 2 дальний / посох «Искры»); beta-meta (11.11) — РЕШЕНО, вектор основной игры (карта похода, награды, улучшения, кузницы, мердж-кузни, костёр); мердж и эволюция — решено. Тесты: `meta.upgradeMode`, `meta.mforgeDestroy`.
