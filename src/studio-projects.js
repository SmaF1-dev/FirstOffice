const candidates = [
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
    help: 'Открывает графики симплекса и деревья Беллмана в текущем ТЗ и в отчётах. Не участвует в разработке и тестировании.' },
];

export const offices = [
  { title: 'Гараж', seats: 2, rent: 0, price: 0, qa: 6 },
  { title: 'Мастерская', seats: 3, rent: 40, price: 560, qa: 8 },
  { title: 'Студия', seats: 4, rent: 80, price: 1080, qa: 10 },
];

export const bench = { title: 'Стенд для тестирования', price: 480, qa: 4 };
export const extraDesk = { title: 'Дополнительное рабочее место', price: 720 };
export const officeCapacity = studio => offices[studio?.office ?? 0].seats + Number(studio?.extraDesk === true);

export const projects = [
  { id: 'fair', title: 'Игра для ярмарки', type: 'Учебный заказ', client: 'Оргкомитет ярмарки', scope: [3, 4, 5, 6], deadline: 2, maxDeadline: 4, hours: 6,
    feature: 'Игровые блоки', extra: 'Экран результатов', dev: 2, qa: 1, acceptance: 1, price: 180,
    brief: 'На стенде ярмарки посетители будут собирать посылки. Оргкомитет платит после приёмки общей сборки.' },
  { id: 'museum', title: 'Квест для музея', type: 'Заказ', client: 'Городской музей', scope: [4, 5, 6], deadline: 3, maxDeadline: 4, hours: 6,
    feature: 'Станции квеста', extra: 'Секретная станция', dev: 2.5, qa: 1, acceptance: 1, price: 260,
    brief: 'Музей заказал квест по экспозиции. Выберите, сколько станций войдёт в сборку.' },
  { id: 'festival', title: 'Симулятор для фестиваля', type: 'Заказ', client: 'Команда фестиваля', scope: [5, 6, 7, 8], deadline: 3, maxDeadline: 5, hours: 6,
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
  { id: 'rail', title: 'Тренажёр для вокзала', type: 'Заказ', client: 'Служба пассажиров', scope: [5, 6, 7],
    deadline: 2, hours: 5, feature: 'Маршруты', dev: 0, qa: 2, acceptance: 1, price: 270, urgentRate: 75, clientBuild: true,
    brief: 'Клиент уже собрал тренажёр. Испытайте все выбранные маршруты и проведите общую приёмку.' },
  { id: 'garden', title: 'Игра для ботанического сада', type: 'Заказ', client: 'Ботанический сад', scope: [3, 4, 5],
    deadline: 3, maxDeadline: 3, hours: 5, feature: 'Экспонаты', dev: 1.5, qa: 1.5, acceptance: 1, price: 260,
    brief: 'Соберите короткий маршрут по оранжерее с заданиями для посетителей.' },
  { id: 'harbor', title: 'Симулятор пристани', type: 'Заказ', client: 'Речное пароходство', scope: [6, 7, 8],
    deadline: 4, maxDeadline: 5, hours: 6, feature: 'Рейсы', dev: 4, qa: .5, acceptance: 1, price: 320,
    brief: 'Смоделируйте серию однотипных рейсов. На разработку каждого уходит 4 часа, на проверку достаточно получаса.' },
  { id: 'radio', title: 'Викторина для радио', type: 'Заказ', client: 'Радио «Маяк»', scope: [4, 5, 6],
    deadline: 2, hours: 6, feature: 'Раунды', dev: 3.5, qa: 0, acceptance: 1, price: 260, urgentRate: 240,
    brief: 'К ближайшему эфиру нужно добавить модуль раундов. После разработки достаточно проверить модуль на общей приёмке.' },
  { id: 'guide-qa', title: 'Тестирование мобильного гида', type: 'Заказ', client: 'Выставочный центр', scope: [4, 5, 6],
    deadline: 3, maxDeadline: 4, hours: 5, feature: 'Маршруты гида', dev: 0, qa: 2.5, acceptance: 1, price: 260, clientBuild: true,
    brief: 'Гид уже собран. Проверьте маршруты на телефонах, в том числе при слабой связи и без интернета.' },
  { id: 'save-patch', title: 'Патч сохранений', type: 'Заказ', client: 'Студия «Берег»', scope: [5, 6],
    deadline: 2, hours: 6, feature: 'Сценарии сохранения', dev: 5, qa: 0, acceptance: 1, price: 290, urgentRate: 220,
    brief: 'Восстановите перенос прогресса между версиями игры. Клиент проверит готовый патч на общей приёмке.' },
  { id: 'shop-qa', title: 'Тестирование магазина в игре', type: 'Заказ', client: 'Студия «Мозаика»', scope: [3, 4, 5],
    deadline: 3, maxDeadline: 4, hours: 5, feature: 'Сценарии покупки', dev: 0, qa: 3, acceptance: 1, price: 280, clientBuild: true,
    brief: 'Клиент прислал обновление магазина. Проверьте покупку, отмену и повторное получение предметов.' },
  { id: 'matchmaking-module', title: 'Модуль подбора соперников', type: 'Заказ', client: 'Студия «Матч»', scope: [4, 5],
    deadline: 2, hours: 7, feature: 'Режимы подбора', dev: 6.25, qa: .2, acceptance: 1, price: 370, urgentRate: 280,
    brief: 'К старту сезона настройте правила подбора игроков. Затем быстро проверьте соединение и сдайте модуль.' },
  { id: 'tournament-qa', title: 'Тестирование турнирной сборки', type: 'Заказ', client: 'Команда турнира', scope: [5, 6, 7],
    deadline: 2, hours: 5, feature: 'Турнирные сценарии', dev: 0, qa: 2.2, acceptance: 1, price: 300, urgentRate: 150, clientBuild: true,
    brief: 'Сборка готова к проверке. До начала турнира испытайте вход в матч, переподключение и запись результатов.' },
  { id: 'map-converter', title: 'Конвертер игровых карт', type: 'Заказ', client: 'Студия «Атлас»', scope: [4, 5, 6],
    deadline: 2, hours: 6, feature: 'Форматы карт', dev: 6, qa: .15, acceptance: 1, price: 330, urgentRate: 230,
    brief: 'Перенесите карты из старого редактора в новый. Проверьте импорт на контрольных картах и проведите приёмку.' },
];

export const expressJob = { title: 'Срочная клиентская правка', dev: 2, qa: 1, payment: 190 };
export const maxShiftLength = 8;
export const projectById = Object.fromEntries([...projects, ...clientOffers].map(project => [project.id, project]));

export const adjustedWage = wage => Math.round(wage * 13 / 10);
export const roundToTen = amount => Math.round(amount / 10) * 10;
export const analystShiftPay = 100;
export const workerShiftPay = (worker, hours) => worker.skill === 'analysis' ? analystShiftPay : Math.min(worker.hours, hours) * worker.wage;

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
      wage: adjustedWage(worker.wage + (worker.unlock === 1 ? variant % 3 : 0)),
      look: { skin: skin[(variant + index) % 4], shirt: shirts[(variant + index) % 4], hair: hair[variant % 4] } };
  });
}

const defaultCandidates = makeCandidates(0);
export const crewCandidates = studio => studio.candidates ?? defaultCandidates;
export const studioWorker = (studio, id) => crewCandidates(studio).find(worker => worker.id === id);

export const minProjectDeadline = project => project.type === 'Заказ' && !project.urgentRate ? 3 : 1;

export function maxProjectDeadline(project, availableShifts = Infinity) {
  const limit = project.urgentRate ? 2 : project.type === 'Заказ' ? 5 : Infinity;
  return Math.min(project.maxDeadline ?? project.deadline, availableShifts, limit);
}

export const clientOfferWindow = project => maxProjectDeadline(project) + Number(!!project.urgentRate);

export function makeBrief(id, changes = {}, availableShifts = Infinity) {
  const project = projectById[id];
  if (!project) return null;
  const { required = project.scope[0], hours = project.hours } = changes;
  const clientDeadline = project.type === 'Заказ' || project.type === 'Учебный заказ';
  const minDeadline = minProjectDeadline(project);
  const maxDeadline = maxProjectDeadline(project, availableShifts);
  const fixedDeadline = !!project.urgentRate && maxDeadline === 1;
  const defaultDeadline = Math.max(minDeadline, Math.min(project.deadline, maxDeadline));
  const deadline = changes.deadline ?? defaultDeadline;
  if (!project.scope.includes(required) || !Number.isInteger(deadline) || deadline < minDeadline || deadline > maxDeadline ||
    !Number.isInteger(hours) || hours < 1 || hours > maxShiftLength) return null;
  const payment = project.urgentRate
    ? roundToTen((project.price + project.urgentRate) * required / 1.5)
    : project.price * required;
  const urgencyBonus = project.urgentRate ? payment - roundToTen(project.price * required / 1.5) : 0;
  return {
    id, required, extra: false, deadline, clientDeadline, fixedDeadline, clientBuild: !!project.clientBuild,
    hours, acceptance: project.acceptance, dev: project.dev, qa: project.qa,
    payment, urgencyBonus, bonus: 0, launchFee: project.launchFee ?? 0, advance: 0,
    express: project.express ?? 0, expressPayment: expressJob.payment,
  };
}
