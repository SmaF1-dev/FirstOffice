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
  { title: 'Гараж', seats: 2, room: 1, desks: 2, rent: 0, price: 0, qa: 6 },
  { title: 'Мастерская', seats: 5, room: 3, desks: 5, rent: 40, price: 560, qa: 8 },
  { title: 'Студия', seats: 10, room: 4, desks: 4, rent: 80, price: 1080, qa: 10 },
  { title: 'Продюсерский центр', seats: 25, room: 5, desks: 5, rent: 210, price: 3600, qa: 36 },
  { title: 'Штаб-квартира Ruby Games', seats: 50, room: 6, desks: 5, rent: 510, price: 9600, qa: 75 },
];

export const bench = { title: 'Стенд для тестирования', price: 480, qa: 4 };
export const extraDesk = { title: 'Дополнительный стол на первом этаже', price: 720 };
export const officeCapacity = studio => offices[studio?.office ?? 0].seats +
  (studio?.office === 4 ? studio.extraDeskRooms?.length ?? 0 : 0);
export const officeDesks = (studio, room = 0) => offices[studio?.office ?? 0].desks +
  Number(studio?.office === 2 && room === 0 && studio.extraDesk === true ||
    studio?.office === 4 && !!studio.extraDeskRooms?.includes(room));
export function officeRooms(studio) {
  const { seats: capacity, desks: base } = offices[studio?.office ?? 0];
  const firstRoom = officeDesks(studio);
  const rooms = studio?.office === 2 ? [firstRoom, 3, capacity - firstRoom - 3]
    : Array.from({ length: Math.ceil(capacity / base) }, (_, index) => officeDesks(studio, index));
  let start = 0;
  return rooms.map(desks => {
    const room = { start, desks };
    start += desks;
    return room;
  });
}

export const supportWork = [
  { id: 'design', title: 'Геймдизайн' },
  { id: 'infra', title: 'Настройка серверов' },
];
export const workTitle = { dev: 'Разработка', qa: 'Тестирование', shared: 'Универсалы',
  analysis: 'Аналитика', ...Object.fromEntries(supportWork.map(({ id, title }) => [id, title])) };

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
  { id: 'coop-servers', title: 'Серверы для кооператива', type: 'Заказ', client: 'Студия «Клевер»', scope: [5, 6, 7],
    deadline: 3, maxDeadline: 4, hours: 6, feature: 'Сценарии подключения', dev: 2, qa: 1.5, infra: 10,
    acceptance: 1, price: 390, optionalBlocks: 2, bonus: 400, minOffice: 1,
    brief: 'Настройте игровые серверы и проверьте, как игроки входят в лобби и возвращаются после обрыва связи. Дополнительно можно проверить смену хоста.' },
  { id: 'night-museum', title: 'Ночная экспозиция', type: 'Заказ', client: 'Городской музей', scope: [4, 5, 6],
    deadline: 3, maxDeadline: 4, hours: 6, feature: 'Интерактивные залы', dev: 4, qa: 1, design: 12,
    acceptance: 1, price: 420, optionalBlocks: 3, bonus: 400, minOffice: 1,
    brief: 'Спроектируйте маршрут вечерней экскурсии и соберите интерактивные залы. Если останется время, добавьте задания для повторных посещений.' },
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

export const platformProjects = [
  { id: 'ruby-catalog', title: 'Ruby Games: каталог', feature: 'Карточки и поиск', scope: [6, 7, 8], dev: 3, qa: 1,
    design: 8, deadline: 3, price: 660, minStaff: 3, minOffice: 1, optionalBlocks: 3,
    brief: 'После релиза «Островной почты» партнёры предлагают вместе запустить игровой магазин. Подготовьте каталог и поиск.' },
  { id: 'ruby-accounts', title: 'Ruby Games: аккаунты', feature: 'Пользовательские сценарии', scope: [8, 9, 10], dev: 4, qa: 1.5,
    infra: 10, deadline: 3, price: 660, minStaff: 4, minOffice: 1, optionalBlocks: 4,
    brief: 'Разверните тестовое окружение. Проверьте регистрацию, восстановление доступа и перенос сохранений между устройствами.' },
  { id: 'ruby-library', title: 'Ruby Games: библиотека', feature: 'Игры и обновления', scope: [11, 12, 13], dev: 4, qa: 2,
    design: 14, infra: 14, deadline: 4, price: 660, minStaff: 6, minOffice: 2, optionalBlocks: 4,
    brief: 'Соберите библиотеку игр с загрузкой и откатом обновлений. Настройте хранилище сборок и отдачу файлов.' },
  { id: 'ruby-partners', title: 'Ruby Games: кабинет студии', feature: 'Инструменты издателя', scope: [14, 15, 16], dev: 5, qa: 2,
    design: 24, infra: 18, deadline: 4, price: 690, minStaff: 8, minOffice: 2, optionalBlocks: 5,
    brief: 'Дайте другим студиям возможность загружать сборки, управлять страницами игр и видеть замечания модерации.' },
  { id: 'ruby-checkout', title: 'Ruby Games: оплата', feature: 'Сценарии покупки', scope: [19, 20, 21], dev: 4, qa: 3,
    design: 18, infra: 22, deadline: 3, price: 690, minStaff: 11, minOffice: 3, optionalBlocks: 6,
    brief: 'Подключите оплату и возвраты. Проверьте, что при задержке связи деньги не списываются повторно.' },
  { id: 'ruby-regions', title: 'Ruby Games: региональные серверы', feature: 'Регионы и зеркала', scope: [24, 25, 26], dev: 4, qa: 2,
    infra: 58, deadline: 4, price: 700, minStaff: 14, minOffice: 3, optionalBlocks: 7,
    brief: 'Распределите скачивания между регионами. Проверьте, что при недоступности одного сервера клиенты загружают игры с зеркала.' },
  { id: 'ruby-beta', title: 'Ruby Games: закрытая бета', feature: 'Сценарии бета-теста', scope: [32, 33, 34], dev: 5, qa: 3,
    design: 36, infra: 48, deadline: 4, price: 750, minStaff: 19, minOffice: 3, optionalBlocks: 8,
    brief: 'Пригласите игроков из разных регионов. Испытайте путь от открытия магазина до установки и запуска игры.' },
  { id: 'ruby-festival', title: 'Ruby Games: фестиваль демоверсий', feature: 'Кампании и эфиры', scope: [42, 43, 44], dev: 5, qa: 2.5,
    design: 60, infra: 64, deadline: 4, price: 760, minStaff: 27, minOffice: 4, optionalBlocks: 9,
    brief: 'Откройте подборки демоверсий, страницы эфиров и расписание фестиваля. Рассчитайте нагрузку на загрузки в первый вечер.' },
  { id: 'ruby-load', title: 'Ruby Games: нагрузочные испытания', feature: 'Нагрузочные сценарии', scope: [52, 53, 54], dev: 4, qa: 3.5,
    infra: 125, deadline: 4, price: 790, minStaff: 36, minOffice: 4, optionalBlocks: 10,
    brief: 'Воспроизведите наплыв игроков в день релиза. Договоритесь, чем занять стенд: испытаниями сборки или настройкой дополнительных серверов.' },
  { id: 'ruby-launch', title: 'Ruby Games: открытие магазина', feature: 'Функции публичного запуска', scope: [68, 69, 70], dev: 5, qa: 3.5,
    design: 96, infra: 135, deadline: 4, price: 800, minStaff: 50, minOffice: 4, optionalBlocks: 16,
    brief: 'Откройте Ruby Games для всех игроков. Для запуска нужны рабочие покупки, загрузки и «Островная почта» в каталоге. Дополнительные подборки можно выпустить позже.' },
].map((project, index) => {
  const workload = index >= 3 ? .75 : 1;
  return {
    ...project, type: 'Платформа', client: 'Ruby Games', hours: 6,
    dev: project.dev * workload, qa: project.qa * workload, acceptance: 2 * workload,
    ...(project.design && { design: project.design * workload }),
    ...(project.infra && { infra: project.infra * workload }),
    price: Math.round(project.price * .94), bonus: Math.round(project.price * project.optionalBlocks * .61),
  };
});

export const expressJob = { title: 'Срочная клиентская правка', dev: 2, qa: 1, payment: 190 };
export const platformFunding = 2400;
export const maxShiftLength = 8;
export const projectById = Object.fromEntries([...projects, ...clientOffers, ...platformProjects].map(project => [project.id, project]));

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
const specialists = [
  { skill: 'design', role: 'Геймдизайнер', names: 'Вера Кирилл Лина Ренат Ася Матвей Юля Влад Зоя Ян Лиза Тимофей Люба Филипп Агата Вадим Дина Гоша Алиса Макс Рита Алексей Влада Давид Кира Митя Ульяна'.split(' '), hours: 6, wage: 23,
    help: 'Готовит материалы и сценарии по ТЗ.' },
  { skill: 'infra', role: 'Инженер инфраструктуры', names: 'Тая Лев Мирослав Нина Инга Фёдор Оксана Павел Лилия Захар Лера Степан Ирина Антон Алина Даниил Саша Елисей Ия Пётр Надя Олег Мира Георгий Маша Константин Майя'.split(' '), hours: 6, wage: 27,
    help: 'Настраивает серверы. Час настройки занимает полчаса общего стенда.' },
  { skill: 'dev', role: 'Программист', names: 'Артём Полина Иван Диана Андрей Рая Никита Варя Мирон Элина Руслан Катерина Витя Арина Савва Инна Демид Регина Игорь Тома Ваня Эля Эмиль Василиса Гриша Лана Юрий'.split(' '), hours: 7, wage: 24,
    help: candidates[0].help },
  { skill: 'qa', role: 'Тестировщик', names: 'Вика Егор Лада Семён Марина Арсений Вита Лёша Ева Валера Люся Виталий Злата Рустам Клара Лёня Ксюша Вова Яся Дима Римма Слава Роза Даня Альбина Дамир Ада'.split(' '), hours: 6, wage: 20,
    help: 'Проверяет блоки и проводит приёмку.' },
  { skill: 'shared', role: 'Универсал', names: 'Даша Глеб Лена Марк Юна Родион Лариса Сергей Настя Лука Зина Богдан Тамара Вадик Света Абель Жанна Валентин Луиза Виктор Олеся Марсель Алла Боря Карина Роман Эмма'.split(' '), hours: 6, wage: 28,
    help: candidates[3].help },
];
const uniforms = ['#336760', '#af6354', '#84709d', '#40698b', '#a57339', '#587a48', '#a04d70', '#487d89'];
const haircuts = ['short', 'bob', 'bun', 'ponytail', 'long'];
const departments = [1, 2, 4, 8, 12].flatMap((count, minOffice) => specialists.flatMap((spec, role) => {
  if (!minOffice && !['design', 'infra'].includes(spec.skill)) return [];
  return Array.from({ length: count }, (_, index) => {
    const serial = minOffice * 12 + index + 1;
    const ordinal = [0, 1, 3, 7, 15][minOffice] + index;
    const style = ordinal * 7 + role * 11;
    const tier = minOffice < 2 ? 0 : [0, 1, -1, 0][(index + role) % 4];
    return {
      id: `${spec.skill}-${serial}`, name: spec.names[ordinal],
      role: spec.role, skill: spec.skill, grade: ['Младший', 'Специалист', 'Старший'][tier + 1],
      hours: spec.hours + tier, wage: spec.wage + tier * 3 + (minOffice >= 2 ? index % 3 - 1 : 0),
      look: {
        skin: ['#e5af85', '#bc805c', '#d99976', '#955d49', '#f1bf99'][style % 5],
        shirt: uniforms[style % uniforms.length], hairstyle: haircuts[(style + minOffice) % haircuts.length],
        hair: ['#342826', '#b86b38', '#56392d', '#d3a655', '#272638', '#774739'][style % 6],
      },
      rate: 1, help: spec.help, minOffice, unlock: 1,
    };
  });
}));
export const crewCandidates = studio => [...(studio.candidates ?? defaultCandidates), ...departments];
const departmentById = Object.fromEntries(departments.map(worker => [worker.id, worker]));
export const studioWorker = (studio, id) => (studio.candidates ?? defaultCandidates).find(worker => worker.id === id) ?? departmentById[id];
export const workerDisplayName = name => name.replace(/ \(\d+\)$/, '');

export function maxProjectDeadline(project, availableShifts = Infinity) {
  const limit = project.urgentRate ? 2 : project.type === 'Заказ' ? 5 : Infinity;
  return Math.min(project.maxDeadline ?? project.deadline, availableShifts, limit);
}

export function makeBrief(id, changes = {}, availableShifts = Infinity) {
  const project = projectById[id];
  if (!project) return null;
  const { required = project.scope[0], hours = project.hours } = changes;
  const clientDeadline = project.type === 'Заказ' || project.type === 'Учебный заказ' || project.type === 'Платформа';
  const maxDeadline = maxProjectDeadline(project, availableShifts);
  const fixedDeadline = !!project.urgentRate && maxDeadline === 1;
  const defaultDeadline = Math.min(project.deadline, maxDeadline);
  const deadline = changes.deadline ?? defaultDeadline;
  if (!project.scope.includes(required) || !Number.isInteger(deadline) || deadline < 1 || deadline > maxDeadline ||
    !Number.isInteger(hours) || hours < 1 || hours > maxShiftLength) return null;
  const payment = project.urgentRate
    ? roundToTen((project.price + project.urgentRate) * required / 1.5)
    : project.price * required;
  const urgencyBonus = project.urgentRate ? payment - roundToTen(project.price * required / 1.5) : 0;
  const support = Object.fromEntries(supportWork.filter(({ id }) => project[id]).map(({ id }) => [id, project[id]]));
  return {
    id, required, extra: false, deadline, clientDeadline, fixedDeadline, clientBuild: !!project.clientBuild,
    hours, acceptance: project.acceptance, dev: project.dev, qa: project.qa,
    ...(Object.keys(support).length ? { support } : {}),
    ...(project.optionalBlocks ? { optionalBlocks: project.optionalBlocks } : {}),
    payment, urgencyBonus, bonus: project.bonus ?? 0, launchFee: project.launchFee ?? 0, advance: 0,
    express: project.express ?? 0, expressPayment: expressJob.payment,
  };
}
