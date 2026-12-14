const directors = [
  { id: 'lera', name: 'Лера', description: 'Директор студии', skin: '#e5a377', hair: '#442a29', shirt: '#e8a047' },
  { id: 'misha', name: 'Миша', description: 'Директор студии', skin: '#e9b18b', hair: '#543932', shirt: '#5d8a85' },
];

export const heroOptions = {
  gender: { female: 'Женский', male: 'Мужской' },
  hairstyle: { long: 'Очень длинные', ponytail: 'Хвост', bun: 'Пучок', bob: 'Каре', short: 'Короткие', bald: 'Без волос' },
  hair: {
    '#442a29': 'Тёмно-каштановый', '#543932': 'Каштановый', '#a35437': 'Рыжий', '#d2ad71': 'Золотисто-русый',
    '#322a2d': 'Чёрный', '#f7f4ed': 'Молочно-белый', '#75caff': 'Голубой', '#62ef2c': 'Ярко-зелёный',
    '#ff3030': 'Ярко-красный',
  },
  skin: { '#e5a377': 'Персиковый', '#e9b18b': 'Светло-персиковый', '#c68661': 'Светло-коричневый', '#915e46': 'Коричневый' },
  shirt: { '#e8a047': 'Оранжевый', '#5d8a85': 'Серо-бирюзовый', '#56749d': 'Синий', '#9c627c': 'Розово-лиловый', '#548365': 'Зелёный' },
  trousers: { '#414d53': 'Тёмно-серый', '#273d61': 'Тёмно-синий', '#776449': 'Коричневый', '#5b6544': 'Оливковый', '#754054': 'Бордовый' },
};

export const defaultTrousers = '#414d53';

const heroNameLimit = 20;
const graphemes = new Intl.Segmenter('ru', { granularity: 'grapheme' });

export function heroNameError(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) return 'Введите имя героя.';
  if (name.length > 200 || [...graphemes.segment(name)].length > heroNameLimit) return `Имя должно быть не длиннее ${heroNameLimit} символов.`;
  if (/[\p{Cc}\p{Bidi_Control}]/u.test(name)) return 'Уберите непечатаемые символы из имени.';
  return '';
}

export function resolveHero(director, profile) {
  const base = directors.find(item => item.id === director) ?? directors[0];
  const defaults = {
    ...base, gender: base.id === 'misha' ? 'male' : 'female',
    hairstyle: base.id === 'lera' ? 'bun' : 'short', trousers: defaultTrousers,
  };
  const hero = { ...defaults, custom: profile != null };
  for (const [field, values] of Object.entries(heroOptions)) {
    if (typeof profile?.[field] === 'string' && Object.hasOwn(values, profile[field])) hero[field] = profile[field];
  }
  if (!heroNameError(profile?.name)) hero.name = profile.name.trim();
  return hero;
}

export function heroProfile(director, profile) {
  const { name, gender, hairstyle, hair, skin, shirt, trousers } = resolveHero(director, profile);
  return { name, gender, hairstyle, hair, skin, shirt, trousers };
}
