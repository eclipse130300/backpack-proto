// «Предложение карт» (контролируемый обмен; Wide Range 2.0, 08.12 — по умолчанию в соло и мультиплеере) — tests.merge.deliberate.
// Руки союзников видны полностью (рубашек больше нет), но мерджить можно ТОЛЬКО в карту, которую герой-хозяин выложил:
// клик по своей карте → «Выложить для мерджа», она выдвигается вперёд. В соло так же: сначала выкладываешь карту
// другого героя, потом мерджишь в неё. У героя выложена максимум одна карта; повторное нажатие убирает её.
// Карта уходит со стола, когда её сыграли или закончился ход (в неё можно вмерджить несколько карт).
// Состояние: state.offers = { heroId: uid карты }. Действие: {a: "offer", hero, card} (card пустой — убрать).
window.BP = window.BP || {};

BP.Offer = (function () {
  const on = (state) => !!(state && state.config.tests.merge && state.config.tests.merge.deliberate);

  // Выложенная карта героя (или null). Ссылка устаревает сама: карты нет в руке или в неё уже вмерджили
  function offered(state, h) {
    const uid = on(state) && state.offers && state.offers[h.id];
    const c = uid && h.hand.find((x) => x.uid === uid);
    return c && (!c.donor || c.multiMerge || (BP.Wide && (BP.Wide.multi(state) || BP.Wide.simple(state)))) ? c : null; // правки 26.11: несколько доноров — карта остаётся на столе
  }

  // 08.12: руки больше не скрываются — контролируемый обмен без рубашек
  function hidden() { return false; }

  // Выложить / убрать карту. Ошибка — текст, иначе null
  function toggle(state, hero, uid) {
    if (!on(state)) return "Обдуманный мердж выключен";
    state.offers = state.offers || {};
    if (!uid || state.offers[hero.id] === uid) { delete state.offers[hero.id]; return null; }
    const c = hero.hand.find((x) => x.uid === uid);
    if (!c) return "Карты нет в руке";
    const ok = BP.Wide && BP.Wide.on(state) ? BP.Wide.mergeable(c) && (!c.donor || c.multiMerge || BP.Wide.multi(state) || BP.Wide.simple(state)) : BP.Gifts.mergeable(c);
    if (!ok) return "В эту карту нельзя вмерджить";
    state.offers[hero.id] = uid;
    BP.Engine.log(state, hero.name, `выкладывает для мерджа «${c.name}»`);
    return null;
  }

  // Можно ли игроку pid мерджить в карту allyCard героя ally
  function mergeBlock(state, pid, ally, allyCard) {
    if (!on(state)) return null; // 08.12: и в соло — мерджить можно только в выложенную карту
    const c = offered(state, ally);
    return c && c.uid === allyCard.uid ? null : "Карта союзника не выложена для мерджа — попроси его выложить карту";
  }

  function clear(state) { state.offers = {}; }

  return { on, offered, hidden, toggle, mergeBlock, clear };
})();
