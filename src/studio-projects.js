export const candidates = [
  { id: 'dev', name: 'Паша', role: 'Программист', grade: 'Младший', skill: 'dev', hours: 6, rate: 1, wage: 18,
    help: 'Собирает блоки. Для тестирования сборки нужен коллега.' },
  { id: 'qa', name: 'Соня', role: 'Тестировщик', grade: 'Младший', skill: 'qa', hours: 2, rate: 1, wage: 22,
    help: 'Тестирует блоки и проводит приёмку. Работает до двух часов за смену.' },
  { id: 'qa-extra', name: 'Рома', role: 'Тестировщик', grade: 'Средний', skill: 'qa', hours: 2, rate: 1, wage: 23, unlock: 1,
    help: 'Разгружает очередь перед сдачей большого заказа.' },
  { id: 'generalist', name: 'Ника', role: 'Универсал', grade: 'Средний', skill: 'shared', hours: 5, rate: 1, wage: 26,
    help: 'Делит одни и те же часы между разработкой и тестированием.' },
  { id: 'senior', name: 'Тимур', role: 'Программист', grade: 'Старший', skill: 'dev', hours: 8, rate: 1.5, wage: 36, unlock: 1,
    help: 'Собирает блоки в полтора раза быстрее. Его смена дороже.' },
  { id: 'analyst', name: 'Аня', role: 'Аналитик', grade: 'Средний', skill: 'analysis', hours: 2, rate: 1, wage: 18, unlock: 2,
    help: 'Открывает сравнение загрузки, график симплекса и дерево Беллмана.' },
];

export const offices = [
  { title: 'Гараж', seats: 2, rent: 0, price: 0, qa: 6 },
  { title: 'Мастерская', seats: 3, rent: 38, price: 280, qa: 8 },
  { title: 'Студия', seats: 4, rent: 80, price: 540, qa: 10 },
];

export const bench = { title: 'Стенд для тестирования', price: 240, qa: 4 };

export const projects = [
  { id: 'fair', title: 'Игра для ярмарки', type: 'Заказ', client: 'Оргкомитет ярмарки', scope: [3, 4, 5, 6], deadline: 2, maxDeadline: 4, hours: 6,
    feature: 'Игровые блоки', extra: 'Экран результатов', dev: 2, qa: 1, acceptance: 1, price: 180,
    brief: 'На стенде ярмарки посетители будут собирать посылки. Оргкомитет платит после приёмки общей сборки.' },
  { id: 'museum', title: 'Квест для музея', type: 'Заказ', client: 'Городской музей', scope: [4, 5, 6], deadline: 3, maxDeadline: 4, hours: 6,
    feature: 'Станции квеста', extra: 'Секретная станция', dev: 2.5, qa: 1, acceptance: 1, price: 260,
    brief: 'Музей заказал квест по экспозиции. Выберите, сколько станций войдёт в сборку.' },
  { id: 'festival', title: 'Симулятор для фестиваля', type: 'Заказ', client: 'Команда фестиваля', scope: [5, 6, 7, 8], deadline: 3, maxDeadline: 4, hours: 6,
    feature: 'Сценарии доставки', extra: 'Режим на время', dev: 2, qa: 1.5, acceptance: 1, price: 250,
    brief: 'Фестиваль ждёт короткий симулятор курьера. Каждый сценарий требует больше времени на тестирование.' },
  { id: 'demo', title: 'Демо «Островной почты»', type: 'Своя игра', client: 'Студия', scope: [5], deadline: 4, maxDeadline: 5, hours: 6,
    feature: 'Маршруты курьера', extra: 'Ночная доставка', dev: 2.5, qa: 1, acceptance: 1, price: 0, express: 3,
    brief: 'Соберите и протестируйте рабочее демо. Срочные клиентские правки оплачиваются в конце смены и занимают часы команды.' },
  { id: 'independent', title: 'Самостоятельный релиз', type: 'Своя игра', client: 'Студия', scope: [6, 7], deadline: 4, maxDeadline: 5, hours: 6,
    feature: 'Новые острова', extra: 'Сезонный маршрут', dev: 2.5, qa: 1, acceptance: 1, price: 0, express: 3, launchFee: 240,
    brief: 'Доведите демо до релиза. После приёмки сборки студия оплатит размещение игры.' },
  { id: 'publisher', title: 'Выпуск с издателем', type: 'Переговоры', client: 'Издатель «Попутный ветер»', scope: [7, 8], deadline: 4, maxDeadline: 5, hours: 6,
    feature: 'Локализованные маршруты', extra: 'Маршрут для показа', dev: 2.5, qa: 1.5, acceptance: 1, price: 170, express: 3,
    brief: 'Издатель заплатит после приёмки локализованной сборки. До приёмки студия сама оплачивает смены.' },
];

export const clientOffers = [...projects.slice(1, 3),
  { id: 'rail', title: 'Тренажёр для вокзала', type: 'Заказ', client: 'Служба пассажиров', scope: [4, 5, 6],
    deadline: 3, maxDeadline: 4, hours: 5, feature: 'Маршруты', dev: 2, qa: 1.5, acceptance: 1, price: 270,
    brief: 'Пассажиры учатся ориентироваться на вокзале. Сценарии нужно испытать на разных маршрутах.' },
  { id: 'garden', title: 'Игра для ботанического сада', type: 'Заказ', client: 'Ботанический сад', scope: [3, 4, 5],
    deadline: 2, maxDeadline: 3, hours: 5, feature: 'Экспонаты', dev: 2, qa: 1, acceptance: 1, price: 260,
    brief: 'Соберите короткий маршрут по оранжерее с заданиями для посетителей.' },
  { id: 'harbor', title: 'Симулятор пристани', type: 'Заказ', client: 'Речное пароходство', scope: [5, 6, 7],
    deadline: 4, maxDeadline: 5, hours: 6, feature: 'Рейсы', dev: 3, qa: 1, acceptance: 1, price: 320,
    brief: 'Каждый рейс нужно смоделировать отдельно. Тестирование короче, чем разработка.' },
  { id: 'radio', title: 'Викторина для радио', type: 'Заказ', client: 'Радио «Маяк»', scope: [3, 4, 5],
    deadline: 2, maxDeadline: 3, hours: 4, feature: 'Раунды', dev: 1.5, qa: 1.5, acceptance: 1, price: 260,
    brief: 'Заказчик ждёт небольшую викторину к эфиру. Ответы и развилки нужно проверить.' },
];

export const expressJob = { title: 'Срочная клиентская правка', dev: 2, qa: 1, payment: 185 };
export const maxShiftLength = 8;
export const workerById = Object.fromEntries(candidates.map(worker => [worker.id, worker]));
export const projectById = Object.fromEntries([...projects, ...clientOffers].map(project => [project.id, project]));

export function makeCandidates(seed) {
  const names = [['Паша', 'Денис', 'Илья'], ['Соня', 'Катя', 'Оля'], ['Рома', 'Артур', 'Борис'],
    ['Ника', 'Женя', 'Алёна'], ['Тимур', 'Марат', 'Стас'], ['Аня', 'Мила', 'Яна']];
  const skin = ['#e4a77b', '#a96f58', '#dca48b', '#bd815e'];
  const shirts = ['#678f88', '#bd7864', '#b79364', '#7792a5'];
  const hair = ['#392e29', '#764e36', '#362d2b', '#574431'];
  return candidates.map((worker, index) => {
    const variant = seed ? ((seed >>> (index * 4)) & 15) : 0;
    return { ...worker, name: names[index][variant % 3],
      hours: worker.unlock === 1 && worker.skill === 'qa' ? worker.hours + variant % 2 : worker.hours,
      wage: worker.wage + (worker.unlock === 1 ? variant % 3 : 0),
      look: { skin: skin[(variant + index) % 4], shirt: shirts[(variant + index) % 4], hair: hair[variant % 4] } };
  });
}

export const crewCandidates = studio => studio.candidates ?? candidates;
export const studioWorker = (studio, id) => crewCandidates(studio).find(worker => worker.id === id);

export function makeBrief(id, changes = {}) {
  const project = projectById[id];
  if (!project) return null;
  const { required = project.scope[0], deadline = project.deadline, hours = project.hours } = changes;
  if (!project.scope.includes(required) || !Number.isInteger(deadline) || deadline < 1 || deadline > project.maxDeadline ||
    !Number.isInteger(hours) || hours < 1 || hours > maxShiftLength) return null;
  return {
    id, required, extra: false, deadline, hours, acceptance: project.acceptance, dev: project.dev, qa: project.qa,
    payment: project.price * required, bonus: 0, launchFee: project.launchFee ?? 0, advance: 0,
    express: project.express ?? 0, expressPayment: expressJob.payment,
  };
}
