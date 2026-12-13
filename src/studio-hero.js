import { directors } from './scenarios.js';

export const heroOptions = {
  gender: { female: 'Женский', male: 'Мужской' },
  hairstyle: { short: 'Короткие', bob: 'Каре', ponytail: 'Хвост', bun: 'Пучок' },
  hair: { '#442a29': 'Тёмно-каштановый', '#543932': 'Каштановый', '#a35437': 'Рыжий', '#d2ad71': 'Золотистый', '#322a2d': 'Чёрный' },
  skin: { '#e5a377': 'Персиковый', '#e9b18b': 'Светлый', '#c68661': 'Смуглый', '#915e46': 'Тёмный' },
  shirt: { '#e8a047': 'Горчичный', '#5d8a85': 'Бирюзовый', '#56749d': 'Синий', '#9c627c': 'Сливовый', '#548365': 'Зелёный' },
};

export const heroNameLimit = 20;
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
  const defaults = { ...base, gender: base.id === 'misha' ? 'male' : 'female', hairstyle: base.id === 'lera' ? 'bun' : 'short' };
  const hero = { ...defaults, custom: profile != null };
  for (const [field, values] of Object.entries(heroOptions)) {
    if (typeof profile?.[field] === 'string' && Object.hasOwn(values, profile[field])) hero[field] = profile[field];
  }
  if (!heroNameError(profile?.name)) hero.name = profile.name.trim();
  return hero;
}

export function heroProfile(director, profile) {
  const { name, gender, hairstyle, hair, skin, shirt } = resolveHero(director, profile);
  return { name, gender, hairstyle, hair, skin, shirt };
}
