// Простые картинки для карт и портреты героев (SVG, рисуются цветом currentColor).
// Ключ = поле icon у карты/героя в config.js. Новая иконка: добавить сюда путь в квадрате 64×64.
window.BP = window.BP || {};

BP.Icons = (function () {
  const F = 'fill="currentColor"';
  const S = 'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
  const arrow = (x1, y1, x2, y2) => {
    const a = Math.atan2(y2 - y1, x2 - x1), l = 9;
    const p1 = `${x2 - l * Math.cos(a - 0.5)},${y2 - l * Math.sin(a - 0.5)}`, p2 = `${x2 - l * Math.cos(a + 0.5)},${y2 - l * Math.sin(a + 0.5)}`;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${S}/><polygon points="${x2},${y2} ${p1} ${p2}" ${F}/>`;
  };
  const sword = `<path d="M46 8 L56 8 L56 18 L26 48 L16 38 Z" ${F}/><path d="M12 34 L30 52" ${S}/><path d="M18 46 L8 56" ${S}/>`;
  const shield = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M32 6 L54 14 L54 30 C54 44 44 54 32 60 C20 54 10 44 10 30 L10 14 Z" ${F}/>`;
  const flame = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M32 4 C36 16 48 22 48 38 C48 50 40 58 32 58 C24 58 16 50 16 38 C16 30 22 26 24 18 C28 24 28 28 30 30 C32 22 30 12 32 4 Z" ${F}/>`;

  const I = {
    fist: `<g fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><rect x="15" y="12" width="9" height="15" rx="4.5"/><rect x="24" y="10" width="9" height="16" rx="4.5"/><rect x="33" y="10" width="9" height="16" rx="4.5"/><rect x="42" y="13" width="8" height="14" rx="4"/><path d="M15 23 V40 C15 46 20 50 26 50 H40 C46 50 50 46 50 40 V24"/><rect x="11" y="28" width="27" height="10" rx="5"/><path d="M23 50 V58 M43 50 V58"/></g><path d="M55 8 L60 3 M57 16 H63 M47 5 L49 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
    slash: `${sword}<path d="M6 30 C18 10 40 4 58 10" ${S} stroke-dasharray="2 6"/>`,
    bash: `${shield(6, 6, 0.8)}<path d="M50 20 H60 M48 32 H62 M50 44 H60" ${S}/>`,
    shield: `${shield(0, 0, 1)}<path d="M32 16 V48 M20 28 H44" stroke="#2a0d0a" stroke-width="4"/>`,
    sweep: `<path d="M6 46 C12 16 52 16 58 46" ${S}/><polygon points="58,48 49,38 62,36" ${F}/><path d="M29 10 H35 V38 H29 Z" ${F}/><path d="M23 40 H41 M32 42 V56" ${S}/>`,
    rush: `${sword}<path d="M4 20 H18 M2 30 H14 M6 40 H16" ${S}/>`,
    pull: `<path d="M44 8 V30 C44 44 24 44 24 32" ${S}/><path d="M24 32 L18 26 M24 32 L30 26" ${S}/>` + arrow(56, 54, 12, 54),
    crush: `<path d="M27 4 H37 V36 H27 Z" ${F}/><path d="M18 36 H46 M32 38 V50" ${S}/><path d="M10 58 H54 M14 52 L6 46 M50 52 L58 46" ${S}/>`,
    bolt: `<path d="M36 4 L14 36 H30 L24 60 L50 24 H34 Z" ${F}/>`,
    sparks: `<path d="M34 10 L20 34 H31 L26 54 L44 28 H33 Z" ${F}/><path d="M10 14 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" ${F}/><path d="M54 40 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" ${F}/>`,
    arrow: arrow(8, 44, 56, 20),
    fire: flame(0, 0, 1),
    stun: `<path d="M32 32 m-4 0 a4 4 0 1 1 8 0 a9 9 0 1 1 -18 0 a14 14 0 1 1 28 0 a19 19 0 1 1 -38 0" ${S}/><path d="M50 8 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" ${F}/>`,
    flames: `${flame(-2, 14, 0.55)}${flame(17, 8, 0.6)}${flame(36, 14, 0.55)}<path d="M4 60 H60" ${S}/>`,
    nova: `<circle cx="32" cy="32" r="9" ${F}/>` + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${32 + 15 * Math.cos(r)}" y1="${32 + 15 * Math.sin(r)}" x2="${32 + 27 * Math.cos(r)}" y2="${32 + 27 * Math.sin(r)}" ${S}/>`; }).join(""),
    arrows: arrow(8, 26, 56, 18) + arrow(8, 46, 56, 38),
    pierce: `<circle cx="28" cy="32" r="7" ${S}/><circle cx="44" cy="32" r="7" ${S}/>` + arrow(4, 32, 60, 32),
    knock: arrow(4, 32, 38, 32) + `<path d="M46 14 C54 24 54 40 46 50 M54 18 C60 26 60 38 54 46" ${S}/>`,
    rain: [10, 24, 38, 52].map((x, i) => arrow(x, 6 + (i % 2) * 8, x, 40 + (i % 2) * 8)).join("") + `<path d="M4 58 H60" ${S}/>`,
    aim: `<circle cx="32" cy="32" r="20" ${S}/><circle cx="32" cy="32" r="5" ${F}/><path d="M32 2 V16 M32 48 V62 M2 32 H16 M48 32 H62" ${S}/>`,
    cover: `${shield(14, 10, 0.75)}<path d="M6 54 C12 40 18 36 24 40" ${S}/><circle cx="12" cy="20" r="6" ${F}/>`,
    taunt: `<path d="M8 22 L30 22 L50 8 V56 L30 42 L8 42 Z" ${F}/><path d="M56 22 L62 18 M56 32 H63 M56 42 L62 46" ${S}/>`,
    purify: `<path d="M32 6 C40 20 48 28 48 40 C48 50 40 58 32 58 C24 58 16 50 16 40 C16 28 24 20 32 6 Z" ${S}/><path d="M32 30 V48 M23 39 H41" ${S}/>`,
    barrier: `<path d="M6 54 C6 24 58 24 58 54" ${S}/><path d="M16 54 C16 34 48 34 48 54" ${S} stroke-dasharray="4 5"/><path d="M2 56 H62" ${S}/>`,
    unity: `<circle cx="22" cy="24" r="12" ${S}/><circle cx="42" cy="24" r="12" ${S}/><circle cx="32" cy="42" r="12" ${S}/>`,
    oath: `<path d="M14 8 H46 C52 8 52 18 46 18 H44 V56 H16 C10 56 10 46 16 46 H18 V18" ${S}/><path d="M24 26 H38 M24 34 H38" ${S}/>`,
    // Оружие и щиты (значки у героя)
    w_sword: `<path d="M50 6 L58 6 L58 14 L24 48 L16 40 Z" ${F}/><path d="M10 38 L26 54" ${S}/><path d="M16 48 L6 58" ${S}/>`,
    w_shield: `${shield(0, 0, 1)}<path d="M32 14 V50" stroke="#2a0d0a" stroke-width="4"/>`,
    w_staff: `<path d="M20 60 L42 18" ${S} stroke-width="6"/><circle cx="45" cy="13" r="9" ${F}/><path d="M45 0 V4 M58 13 H54 M36 13 H32" ${S}/>`,
    w_bow: `<path d="M18 6 C50 14 50 50 18 58" ${S} stroke-width="5"/><path d="M18 6 V58" stroke="currentColor" stroke-width="2"/>` + arrow(10, 32, 58, 32),
    // Портреты героев
    helm: `<path d="M12 56 V28 C12 12 52 12 52 28 V56 L40 56 V40 H24 V56 Z" ${F}/><path d="M18 32 H46" stroke="#2a0d0a" stroke-width="5"/><path d="M32 6 V14" ${S}/>`,
    hat: `<path d="M32 2 L44 40 H20 Z" ${F}/><path d="M6 42 H58" ${S}/><circle cx="32" cy="52" r="8" ${F}/>`,
    hood: `<path d="M32 4 C14 8 10 30 12 58 H52 C54 30 50 8 32 4 Z" ${F}/><path d="M22 36 C24 26 40 26 42 36 C40 46 24 46 22 36 Z" fill="#2a0d0a"/>`,
    enemy: `<circle cx="32" cy="26" r="16" ${F}/><path d="M16 60 C16 44 48 44 48 60" ${F}/><circle cx="26" cy="24" r="3" fill="#2a0d0a"/><circle cx="38" cy="24" r="3" fill="#2a0d0a"/>`,
  };

  // Цвета по типу карты (см. BP.Cards.kind)
  const KIND_COLOR = { melee: "#ff6a4d", ranged: "#7fd65a", aoe: "#ffa53a", block: "#5cb4ff", coop: "#f2cf4a", special: "#c08cff", filler: "#b8aa98" };
  const KIND_LABEL = { melee: "мили", ranged: "дальний", aoe: "массовка", block: "блок", coop: "кооп", special: "особая", filler: "слабый удар" };

  function svg(name, cls, color) {
    const body = I[name] || I.fist;
    return `<svg class="${cls || "icon"}" viewBox="0 0 64 64" aria-hidden="true"${color ? ` style="color:${color}"` : ""}>${body}</svg>`;
  }

  // Мини-схема фигуры массовки: шестиугольники в клетках фигуры (первая — клетка прицела)
  // zone — клетки, добавленные даром «Взрыв» (рисуются жёлтыми)
  function shapeSvg(steps, rot, zone) {
    const all = (steps || [[]]).concat(zone || []), own = (steps || [[]]).length;
    const pts = all.map((path) => {
      let x = 0, y = 0;
      path.forEach((s) => { const a = ((30 + (((rot || 0) + s) % 6) * 60) * Math.PI) / 180; x += Math.cos(a); y -= Math.sin(a); });
      return { x, y };
    });
    const minX = Math.min(...pts.map((p) => p.x)) - 0.6, maxX = Math.max(...pts.map((p) => p.x)) + 0.6;
    const minY = Math.min(...pts.map((p) => p.y)) - 0.6, maxY = Math.max(...pts.map((p) => p.y)) + 0.6;
    const hex = (cx, cy, i) => {
      const p = [0, 1, 2, 3, 4, 5].map((k) => { const a = ((60 * k) * Math.PI) / 180; return `${(cx + 0.55 * Math.cos(a)).toFixed(3)},${(cy + 0.55 * Math.sin(a)).toFixed(3)}`; }).join(" ");
      return `<polygon points="${p}" fill="${i === 0 ? "#ff5a3c" : i < own ? "#b5372f" : "#f2c14a"}" stroke="#1d0b09" stroke-width="0.06"/>`;
    };
    return `<svg class="shape-mini" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}">${pts.map((p, i) => hex(p.x, p.y, i)).join("")}</svg>`;
  }

  // Левый верхний угол карты (19.10): стоимость со значком энергии ⚡ и под ней столбик ⚔ урон / 🛡 блок
  function costHtml(c) {
    return `<div class="cost" title="Стоимость в энергии"><i>⚡</i>${c.cost}</div>`;
  }
  // 27.11: с state и hero урон показывается «как сейчас» (Сила, мердж, улучшения): больше базового — красным, меньше — серым
  function statsHtml(c, state, hero) {
    const ef = c.effects || [], d = ef.find((e) => e.type === "damage");
    const blk = ef.filter((e) => e.type === "block" || e.type === "blockSelf" || e.type === "blockHero").reduce((a, e) => a + e.amount, 0);
    const rows = [];
    const dn = d && state && BP.CardFx ? BP.CardFx.damageNow(state, hero, c) : null;
    const dv = dn ? dn.v : d && d.amount, dc = dn ? (dn.v > dn.base ? " up" : dn.v < dn.base ? " down" : "") : "";
    // правки 29.11 (2): чистый урон — уже в числе (3 + 2 чистого → «5×4»), что из него чистое — значок 💜 в эффектах карты
    const pure = dn ? dn.pure : c.extraDmg || 0;
    // полишинг 06.12: «⚔️3 +💜2» — чистый урон отдельным слагаемым
    if (d) rows.push(`<div class="st atk${dc}" title="Урон${pure ? ` + ${pure} чистого 💜 (мимо блока и брони)` : ""}">⚔️<b>${dv}${pure ? `<small>+💜${pure}</small>` : ""}${d.hits > 1 ? `<small>×${d.hits}</small>` : ""}</b></div>`);
    if (blk) rows.push(`<div class="st blk" title="Блок">🛡️<b>${blk}</b></div>`);
    return rows.length ? `<div class="cstats">${rows.join("")}</div>` : "";
  }

  return { costHtml, statsHtml, svg, shapeSvg, KIND_COLOR, KIND_LABEL, list: () => Object.keys(I) };
})();
