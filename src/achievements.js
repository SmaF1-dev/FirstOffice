import { eventById } from './studio-events.js';
import { flowerGrowth } from './studio-campaign.js';
import { clientOffers } from './studio-projects.js';

const clientOrderIds = ['fair', ...clientOffers.filter(project => !project.urgentRate).map(project => project.id)];

const groups = [
  ['Развитие студии', [
    ['first', 'Первый офис', 'Впервые завершить прохождение игры.'],
    ['analyst', 'Человек с графиками', 'Нанять аналитика в команду.'],
    ['workshop', 'В тесноте, да не в обиде', 'Переехать из гаража в мастерскую.'],
    ['studio', 'Теперь мы компания', 'Переехать из мастерской в студию.'],
    ['all-orders', 'Все заказы выполнены', 'Сдать все несрочные клиентские заказы до начала работы над демо «Островной почты».'],
    ['postal', 'Рабочее время', 'Сделать первый ход в игре на стенде.'],
  ]],
  ['Жизнь в офисе', [
    ['prop-arcade', 'Фотографическая память', 'Собрать все шесть пар в игровом автомате.'],
    ['prop-music', 'Автор саундтрека', 'Сыграть мелодию на синтезаторе.'],
    ['prop-coffee', 'До первой чашки', 'Приготовить кофе и сделать глоток.'],
    ['prop-garden', 'Зимний сад', 'Полить растения в зимнем саду.'],
    ['prop-plant', 'Зелёный уголок', 'Полить напольное растение.'],
    ['prop-cabinet', 'Пара капель', 'Полить растение на тумбе.'],
    ['prop-box0', 'Запаска', 'Проверить колесо в гараже.'],
    ['prop-box1', 'Бюро находок', 'Заглянуть в коробку в гараже.'],
    ['prop-book', 'Ещё одну страницу', 'Взять книгу со стеллажа и почитать.'],
    ['prop-workshop', 'Своими руками', 'Собрать макет на верстаке.'],
    ['prop-prototype', 'Пробный полёт', 'Запустить прототип в студии.'],
    ['prop-conference', 'Всем всё видно?', 'Показать план за столом для совещаний.'],
    ['prop-reception', 'Есть кто дома?', 'Позвонить в звонок на стойке администратора.'],
    ['prop-server', 'Всё зелёное', 'Проверить сервер в офисе.'],
    ['prop-sofa', 'Пять минут', 'Отдохнуть на диване.'],
    ['prop-studioRug', 'Физкультминутка', 'Сделать разминку на большом ковре.'],
  ]],
  ['Концовки', [
    ['independent', 'Сам себе издатель', 'Выпустить игру самостоятельно.'],
    ['publisher', 'Большая сделка', 'Выпустить игру вместе с издателем.'],
    ['ruby-games', 'Офис как во сне', 'Открыть свой магазин игр Ruby Games.'],
    ['delayed', 'Когда будет готово', 'Перенести самостоятельный релиз игры.'],
    ['awaits-build', 'Ещё одна правка', 'Получить от издателя дополнительное время на доработку.'],
    ['bankrupt', 'Отрицательный рост', 'Обанкротиться.'],
  ], 'hint'],
  ['Секретные достижения', [
    ['water', 'Не забыть полить', 'Впервые полить цветок в офисе.'],
    ['bloom', 'Офисный ботаник', 'Вырастить цветок до последней стадии.'],
    ['window', 'А что там на улице?', 'Выглянуть в окно 10 раз.'],
    ['ousted-from-chair', 'Это мой стул!', 'Дождаться, пока сотрудник сгонит героя со своего стула.'],
    ['jam', '48 часов без сна', 'Победить на игровом джеме.'],
    ['grant', 'Деньги на мечту', 'Получить грант на прототип.'],
    ['museum-prize', 'Это искусство', 'Получить приз музея.'],
    ['bundle', 'Купили воздух', 'Получить предзаказ сборника.'],
    ['sponsor', 'За чужой счёт', 'Найти спонсора показа.'],
    ['meteor', 'Форс-мажор', 'Завершить работу студии из-за падения метеорита.'],
    ['balloon', 'Унесённый ветром', 'Потерять сотрудника из-за воздушного шара.'],
    ['pirate', 'Назад в будущее', 'Потерять сотрудника из-за курьера из будущего.'],
    ['flood', 'Мокрое дело', 'Превратить гараж в бассейн.'],
    ['goose', 'Гусь переманил', 'Потерять сотрудника из-за гуся-продюсера.'],
  ], 'secret'],
];

export const catalog = new Map(groups.flatMap(([, items]) => items.map(item => [item[0], item])));

export function studioAwards(state) {
  const ids = [];
  if (state.flowerWaterings > 0) ids.push('water');
  if (flowerGrowth(state).remaining === 0) ids.push('bloom');
  if (state.analyzedProjects?.length || state.staff.includes('analyst')) ids.push('analyst');
  if (state.office >= 1) ids.push('workshop');
  if (state.office >= 2) ids.push('studio');
  const demo = state.contracts.findIndex(contract => contract.id === 'demo');
  const beforeDemo = demo === -1 ? state.contracts : state.contracts.slice(0, demo);
  const fulfilled = new Set(beforeDemo.filter(contract => contract.result?.requiredMet).map(contract => contract.id));
  if (clientOrderIds.every(id => fulfilled.has(id))) {
    ids.push('all-orders');
  }
  const event = eventById[state.eventReceipt?.id];
  if (event && !state.eventReceipt.missed && ['jackpot', 'absurd'].includes(event.group)) ids.push(event.id);
  if (state.ending) {
    ids.push(state.ending.event ?? state.ending.id, 'first');
  }
  return [...new Set(ids)].filter(id => catalog.has(id));
}

export const cup = `<svg class="award-icon" aria-hidden="true" viewBox="0 0 24 24" shape-rendering="crispEdges">
  <path fill="#915523" fill-rule="evenodd" d="M5 3h14v2h4v6h-2v2h-4v2h-3v3h4v4H6v-4h4v-3H7v-2H3v-2H1V5h4zm0 4H3v3h2zm14 0v3h2V7z"/>
  <path fill="#ffc544" d="M6 4h12v7h-2v2h-2v1h-1v5h4v2H7v-2h4v-5H9v-1H8v-2H6z"/>
  <path fill="#fff4b1" d="M7 5h9v2H9v4H7z"/></svg>`;
const lock = `<svg class="award-icon" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
  <path fill-rule="evenodd" d="M6 10V5h2V3h8v2h2v5h2v11H4V10zm3 0h6V6H9zm2 4v4h2v-4z"/></svg>`;

export function collection(earned) {
  const count = [...catalog.keys()].filter(id => earned[id]).length;
  return `<div class="award-progress"><strong>Получено ${count} из ${catalog.size}</strong>
    <progress aria-label="Получено достижений" value="${count}" max="${catalog.size}"></progress>
    ${Math.round(count / catalog.size * 100)}%</div>` + groups.map(([name, items, mask]) =>
    `<section class="award-section"><h3>${name}</h3><div class="award-grid">${items.map(([id, title, detail]) => {
      const unlocked = !!earned[id];
      return `<article class="award-card ${unlocked ? 'earned' : 'locked'}">${unlocked ? cup : lock}
        <div><span class="visually-hidden">${unlocked ? 'Получено' : 'Не получено'}. </span>
        <strong>${!unlocked && mask === 'secret' ? '???' : title}</strong>
        <p>${unlocked || !mask ? detail : mask === 'secret' ? 'Секретное достижение' : 'Откройте концовку'}</p></div></article>`;
    }).join('')}</div></section>`).join('');
}

export function makeAwards(earned, persist, motion, playSound) {
  const queue = [];
  let deferred = false;
  const toast = document.createElement('aside');
  toast.className = 'award-toast';
  toast.setAttribute('role', 'status');
  let active = false;
  function show() {
    if (active || deferred || !queue.length) return;
    active = true;
    const [, title, detail] = catalog.get(queue.shift());
    toast.innerHTML = `${cup}<div><small>Достижение получено</small><strong>${title}</strong>${detail}</div>`;
    (document.querySelector('dialog[open]') ?? document.body).append(toast);
    playSound();
    const fade = motion() ? 300 : 0;
    const frames = [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }];
    if (fade) toast.animate(frames, fade);
    if (fade) setTimeout(() => toast.animate(frames, { duration: fade, direction: 'reverse' }), 4000 + fade);
    setTimeout(() => {
      toast.remove();
      active = false;
      show();
    }, 4000 + 2 * fade);
  }
  return {
    recordWindowView() {
      if (earned.window) return;
      earned.windowViews = (Number.isInteger(earned.windowViews) ? earned.windowViews : 0) + 1;
      if (earned.windowViews >= 10) this.award(['window']);
      else persist(earned);
    },
    award(ids, defer = false) {
      for (const id of ids) {
        if (earned[id]) continue;
        earned[id] = Date.now();
        persist(earned);
        queue.push(id);
      }
      deferred = defer;
      show();
    },
    show() {
      deferred = false;
      show();
    },
    attach(parent) {
      if (active) parent.append(toast);
    },
    html: () => collection(earned),
  };
}
