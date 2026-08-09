import type { ArmyPreset, CreatureDefinition, FactionId, SpellDefinition, SpellId } from "./types";

export const CONTENT_VERSION = "ironbound-2026.08-a";

const creatureList: CreatureDefinition[] = [
  { id: "dawn-warden", faction: "dawn", name: "Страж рассвета", plural: "Стражи рассвета", glyph: "⚔", tier: 1, attack: 5, defense: 7, minDamage: 2, maxDamage: 3, hp: 12, speed: 4, initiative: 8, traits: [], value: 50, ability: "Стойкий пехотинец" },
  { id: "dawn-crossbow", faction: "dawn", name: "Арбалетчик", plural: "Арбалетчики", glyph: "➶", tier: 2, attack: 8, defense: 5, minDamage: 4, maxDamage: 6, hp: 15, speed: 4, initiative: 9, shots: 10, traits: ["ranged"], value: 90, ability: "Дальняя атака" },
  { id: "dawn-griffin", faction: "dawn", name: "Грифон", plural: "Грифоны", glyph: "🦅", tier: 3, attack: 11, defense: 10, minDamage: 8, maxDamage: 11, hp: 38, speed: 7, initiative: 13, traits: ["flying", "unlimited-retaliation"], value: 220, ability: "Полёт · отвечает всегда" },
  { id: "dawn-paladin", faction: "dawn", name: "Солнечный паладин", plural: "Солнечные паладины", glyph: "♞", tier: 4, attack: 16, defense: 16, minDamage: 18, maxDamage: 24, hp: 92, speed: 7, initiative: 11, traits: [], value: 540, ability: "Закалённая броня" },

  { id: "grove-thorn", faction: "grove", name: "Терновый страж", plural: "Терновые стражи", glyph: "♠", tier: 1, attack: 6, defense: 6, minDamage: 2, maxDamage: 4, hp: 10, speed: 5, initiative: 10, traits: [], value: 45, ability: "Быстрая пехота" },
  { id: "grove-ranger", faction: "grove", name: "Лесной стрелок", plural: "Лесные стрелки", glyph: "🏹", tier: 2, attack: 9, defense: 4, minDamage: 4, maxDamage: 7, hp: 13, speed: 5, initiative: 12, shots: 12, traits: ["ranged"], value: 105, ability: "Меткий выстрел" },
  { id: "grove-stag", faction: "grove", name: "Лунный олень", plural: "Лунные олени", glyph: "♘", tier: 3, attack: 12, defense: 9, minDamage: 8, maxDamage: 12, hp: 34, speed: 8, initiative: 15, traits: ["no-retaliation"], value: 230, ability: "Атака без ответа" },
  { id: "grove-ancient", faction: "grove", name: "Древень", plural: "Древни", glyph: "♣", tier: 4, attack: 14, defense: 19, minDamage: 16, maxDamage: 22, hp: 118, speed: 4, initiative: 7, traits: [], value: 610, ability: "Живая крепость" },

  { id: "ember-imp", faction: "ember", name: "Искровик", plural: "Искровики", glyph: "✦", tier: 1, attack: 7, defense: 4, minDamage: 2, maxDamage: 4, hp: 9, speed: 6, initiative: 12, traits: [], value: 40, ability: "Высокая инициатива" },
  { id: "ember-hound", faction: "ember", name: "Пепельный гончий", plural: "Пепельные гончие", glyph: "◆", tier: 2, attack: 10, defense: 6, minDamage: 5, maxDamage: 8, hp: 22, speed: 8, initiative: 14, traits: ["no-retaliation"], value: 115, ability: "Атака без ответа" },
  { id: "ember-brute", faction: "ember", name: "Магмовый громила", plural: "Магмовые громилы", glyph: "●", tier: 3, attack: 13, defense: 12, minDamage: 10, maxDamage: 14, hp: 48, speed: 5, initiative: 9, traits: [], value: 270, ability: "Тяжёлый удар" },
  { id: "ember-djinn", faction: "ember", name: "Огненный джинн", plural: "Огненные джинны", glyph: "☄", tier: 4, attack: 18, defense: 13, minDamage: 18, maxDamage: 28, hp: 84, speed: 8, initiative: 14, traits: ["flying"], value: 610, ability: "Полёт" },

  { id: "grave-bone", faction: "grave", name: "Костяной легионер", plural: "Костяные легионеры", glyph: "☠", tier: 1, attack: 5, defense: 7, minDamage: 2, maxDamage: 3, hp: 11, speed: 4, initiative: 8, traits: [], value: 45, ability: "Неумолимый строй" },
  { id: "grave-wraith", faction: "grave", name: "Сумрачный призрак", plural: "Сумрачные призраки", glyph: "◒", tier: 2, attack: 9, defense: 9, minDamage: 5, maxDamage: 7, hp: 21, speed: 7, initiative: 13, traits: ["flying", "no-retaliation"], value: 120, ability: "Полёт · атака без ответа" },
  { id: "grave-cantor", faction: "grave", name: "Певец праха", plural: "Певцы праха", glyph: "☾", tier: 3, attack: 12, defense: 9, minDamage: 9, maxDamage: 13, hp: 40, speed: 5, initiative: 10, shots: 8, traits: ["ranged"], value: 250, ability: "Дальняя атака" },
  { id: "grave-drake", faction: "grave", name: "Костяной змей", plural: "Костяные змеи", glyph: "♜", tier: 4, attack: 17, defense: 17, minDamage: 17, maxDamage: 25, hp: 100, speed: 7, initiative: 12, traits: ["flying"], value: 620, ability: "Полёт" },

  { id: "forge-shield", faction: "forge", name: "Рунный щитоносец", plural: "Рунные щитоносцы", glyph: "⬟", tier: 1, attack: 5, defense: 9, minDamage: 2, maxDamage: 3, hp: 14, speed: 4, initiative: 7, traits: [], value: 55, ability: "Крепкая броня" },
  { id: "forge-bolter", faction: "forge", name: "Болтомётчик", plural: "Болтомётчики", glyph: "⌁", tier: 2, attack: 9, defense: 7, minDamage: 5, maxDamage: 7, hp: 19, speed: 4, initiative: 9, shots: 9, traits: ["ranged"], value: 115, ability: "Дальняя атака" },
  { id: "forge-boar", faction: "forge", name: "Латунный вепрь", plural: "Латунные вепри", glyph: "♟", tier: 3, attack: 12, defense: 13, minDamage: 9, maxDamage: 13, hp: 50, speed: 7, initiative: 11, traits: [], value: 255, ability: "Механический натиск" },
  { id: "forge-colossus", faction: "forge", name: "Бронзовый колосс", plural: "Бронзовые колоссы", glyph: "♖", tier: 4, attack: 15, defense: 20, minDamage: 16, maxDamage: 22, hp: 124, speed: 4, initiative: 6, traits: [], value: 620, ability: "Неподвижная мощь" },

  { id: "tide-coral", faction: "tide", name: "Коралловый страж", plural: "Коралловые стражи", glyph: "♆", tier: 1, attack: 6, defense: 7, minDamage: 2, maxDamage: 4, hp: 12, speed: 5, initiative: 9, traits: [], value: 50, ability: "Слаженный строй" },
  { id: "tide-harpoon", faction: "tide", name: "Гарпунщик", plural: "Гарпунщики", glyph: "↟", tier: 2, attack: 9, defense: 6, minDamage: 4, maxDamage: 7, hp: 17, speed: 5, initiative: 10, shots: 10, traits: ["ranged"], value: 110, ability: "Дальняя атака" },
  { id: "tide-siren", faction: "tide", name: "Штормовая сирена", plural: "Штормовые сирены", glyph: "≈", tier: 3, attack: 13, defense: 9, minDamage: 9, maxDamage: 14, hp: 38, speed: 7, initiative: 14, traits: ["flying"], value: 250, ability: "Полёт" },
  { id: "tide-giant", faction: "tide", name: "Грозовой исполин", plural: "Грозовые исполины", glyph: "ϟ", tier: 4, attack: 17, defense: 16, minDamage: 18, maxDamage: 25, hp: 102, speed: 6, initiative: 10, shots: 6, traits: ["ranged"], value: 620, ability: "Дальняя атака" },
];

export const CREATURES = Object.fromEntries(creatureList.map((unit) => [unit.id, unit])) as Record<string, CreatureDefinition>;

export const SPELLS: Record<SpellId, SpellDefinition> = {
  "fire-lance": { id: "fire-lance", name: "Огненное копьё", school: "Пламя", glyph: "✦", cost: 8, target: "enemy", description: "Наносит прямой урон одному вражескому отряду.", formula: "65 + 30 × сила магии" },
  haste: { id: "haste", name: "Порыв ветра", school: "Воздух", glyph: "➳", cost: 6, target: "ally", description: "Увеличивает скорость союзного отряда на 2 на два раунда.", formula: "+2 к скорости" },
  "stone-skin": { id: "stone-skin", name: "Каменная кожа", school: "Земля", glyph: "⬢", cost: 7, target: "ally", description: "Повышает защиту союзного отряда на два раунда.", formula: "+4 к защите" },
  renewal: { id: "renewal", name: "Обновление", school: "Жизнь", glyph: "❈", cost: 9, target: "ally", description: "Восстанавливает здоровье живому союзному отряду.", formula: "55 + 25 × сила магии" },
  "frost-ring": { id: "frost-ring", name: "Кольцо инея", school: "Вода", glyph: "❄", cost: 10, target: "hex", description: "Поражает врагов на выбранной клетке и шести соседних.", formula: "34 + 18 × сила магии" },
};

export const ARMIES: ArmyPreset[] = [
  { id: "dawn-vanguard", faction: "dawn", name: "Авангард Рассвета", epithet: "Честь и порядок", description: "Надёжный строй, сильная защита и грифоны для быстрых перехватов.", color: "#315d88", accent: "#f3cf78", emblem: "☀", hero: { name: "Аделард", title: "Маршал Рассвета", spellPower: 3, mana: 26, spells: ["haste", "stone-skin", "renewal"] }, stacks: [{ creatureId: "dawn-warden", count: 35 }, { creatureId: "dawn-crossbow", count: 22 }, { creatureId: "dawn-griffin", count: 12 }, { creatureId: "dawn-paladin", count: 7 }] },
  { id: "grove-covenant", faction: "grove", name: "Зелёный Договор", epithet: "Скорость и натиск", description: "Самая подвижная армия: стрелки давят издали, древни держат центр.", color: "#315f47", accent: "#b9d978", emblem: "❦", hero: { name: "Лиора", title: "Хранительница чащи", spellPower: 3, mana: 27, spells: ["haste", "renewal", "frost-ring"] }, stacks: [{ creatureId: "grove-thorn", count: 42 }, { creatureId: "grove-ranger", count: 20 }, { creatureId: "grove-stag", count: 11 }, { creatureId: "grove-ancient", count: 6 }] },
  { id: "ember-host", faction: "ember", name: "Пепельный Легион", epithet: "Риск и ярость", description: "Агрессивный состав с высоким уроном и быстрыми атаками без ответа.", color: "#7b3026", accent: "#ffb55f", emblem: "♨", hero: { name: "Сарек", title: "Владыка углей", spellPower: 4, mana: 24, spells: ["fire-lance", "haste", "frost-ring"] }, stacks: [{ creatureId: "ember-imp", count: 44 }, { creatureId: "ember-hound", count: 18 }, { creatureId: "ember-brute", count: 10 }, { creatureId: "ember-djinn", count: 6 }] },
  { id: "grave-procession", faction: "grave", name: "Сумрачный Ковенант", epithet: "Холодный расчёт", description: "Сбалансированная мёртвая рать с мобильными призраками и дальней атакой.", color: "#4d4165", accent: "#b9aacd", emblem: "☾", hero: { name: "Морвен", title: "Смотрительница праха", spellPower: 4, mana: 25, spells: ["fire-lance", "stone-skin", "renewal"] }, stacks: [{ creatureId: "grave-bone", count: 40 }, { creatureId: "grave-wraith", count: 18 }, { creatureId: "grave-cantor", count: 10 }, { creatureId: "grave-drake", count: 6 }] },
  { id: "forge-column", faction: "forge", name: "Рунная Колонна", epithet: "Сталь и терпение", description: "Медленная, но чрезвычайно стойкая армия с отличной линией огня.", color: "#66503c", accent: "#d7b56d", emblem: "⚒", hero: { name: "Бранна", title: "Рунная зодчая", spellPower: 2, mana: 29, spells: ["stone-skin", "renewal", "fire-lance"] }, stacks: [{ creatureId: "forge-shield", count: 34 }, { creatureId: "forge-bolter", count: 18 }, { creatureId: "forge-boar", count: 10 }, { creatureId: "forge-colossus", count: 6 }] },
  { id: "tide-court", faction: "tide", name: "Двор Прилива", epithet: "Гроза и течение", description: "Гибкая армия с двумя стрелковыми отрядами и сильной магией области.", color: "#285c68", accent: "#7ed4d0", emblem: "≋", hero: { name: "Нерея", title: "Голос шторма", spellPower: 4, mana: 25, spells: ["frost-ring", "haste", "stone-skin"] }, stacks: [{ creatureId: "tide-coral", count: 38 }, { creatureId: "tide-harpoon", count: 19 }, { creatureId: "tide-siren", count: 10 }, { creatureId: "tide-giant", count: 6 }] },
];

export const ARMY_BY_ID = Object.fromEntries(ARMIES.map((army) => [army.id, army])) as Record<string, ArmyPreset>;

export const FACTION_NAMES: Record<FactionId, string> = {
  dawn: "Цитадель Рассвета",
  grove: "Изумрудная Чаща",
  ember: "Пепельные Земли",
  grave: "Сумрачный Ковенант",
  forge: "Рунные Чертоги",
  tide: "Двор Прилива",
};

export function armyPower(army: ArmyPreset): number {
  return army.stacks.reduce((sum, stack) => sum + CREATURES[stack.creatureId]!.value * stack.count, 0);
}
