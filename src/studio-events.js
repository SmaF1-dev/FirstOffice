import { roundToTen } from './studio-projects.js';

const routineEvents = [
  ['open-day', 'День открытых дверей', 'Организаторы оплатили показ проекта для гостей.', 210],
  ['prototype-grant', 'Малый грант', 'Экспертный совет возместил часть затрат на первый прототип.', 340],
  ['repeat-order', 'Повторный заказ', 'Клиент внёс аванс за повторную работу по готовому заданию.', 320],
  ['early-payment', 'Досрочная оплата', 'Клиент перечислил платёж за закрытую работу раньше срока.', 260],
  ['rent-refund', 'Перерасчёт аренды', 'Арендодатель вернул деньги за дни, когда офис был закрыт.', 190],
  ['supplier-discount', 'Скидка поставщика', 'Поставщик вернул часть оплаты по счёту за оборудование.', 170],
  ['workshop', 'Платный мастер-класс', 'Организаторы оплатили выступление сотрудника о работе над проектом.', 280],
  ['partner-demo', 'Демонстрация для партнёров', 'Деловой клуб оплатил дополнительный показ продукта.', 310],
  ['local-award', 'Приз конкурса', 'Команда получила денежный приз за презентацию проекта.', 410],
  ['market-research', 'Исследование рынка', 'Ассоциация предпринимателей выкупила подготовленный командой обзор.', 240],
  ['mentor-session', 'Консультация', 'Другая команда оплатила разбор своего проекта со специалистом офиса.', 200],
  ['shared-delivery', 'Совместная доставка', 'Соседняя команда вернула свою долю оплаты за общий курьерский заказ.', 120],
  ['training-refund', 'Компенсация за обучение', 'Организаторы возместили оплату отменённого курса.', 160],
  ['equipment-return', 'Возврат залога за технику', 'Прокат принял оборудование без претензий и вернул залог.', 230],
  ['accelerator', 'Премия акселератора', 'Акселератор оплатил участие команды в выставке проектов.', 380],
  ['courier-urgent', 'Срочная доставка', 'Курьер выставил доплату за пересылку материалов к сроку.', -180],
  ['backup-network', 'Резервный интернет', 'После сбоя провайдер выставил счёт за временное подключение.', -220],
  ['power-repair', 'Ремонт питания', 'После скачка напряжения сервис заменил повреждённый блок питания.', -260],
  ['building-access', 'Новые пропуска', 'Арендодатель выставил счёт за замену пропусков команды.', -100],
  ['office-utilities', 'Перерасчёт коммунальных услуг', 'Вырос счёт за электричество по итогам месяца.', -185],
  ['booking-fee', 'Сбор за перенос брони', 'Площадка выставила сбор за согласованный перенос демонстрации.', -150],
  ['backup-storage', 'Восстановление копии', 'Хостинг выставил счёт за восстановление архивной копии после сбоя.', -275],
  ['license-renewal', 'Продление лицензии', 'Закончилась оплаченная лицензия на рабочую программу.', -210],
  ['bank-fee', 'Банковская комиссия', 'Банк удержал комиссию за срочный перевод подрядчику.', -130],
  ['print-reissue', 'Перепечатка материалов', 'Типография повторно напечатала материалы после поздней правки.', -140],
  ['office-lock', 'Замена замка', 'После поломки входного замка управляющая компания выставила счёт.', -165],
  ['invoice-correction', 'Исправление счёта', 'Подрядчик пересчитал стоимость работы по согласованному объёму.', -195],
  ['tax-check', 'Налоговая проверка', 'Бухгалтер выставил счёт за исправление отчётности по требованию налоговой.', -320, null, 1],
  ['cable-installation', 'Замена сетевого кабеля', 'Монтажник выставил счёт за замену повреждённой линии в офисе.', -235],
  ['cleaning', 'Уборка после протечки', 'Клининг выставил счёт за сушку и уборку рабочего помещения.', -270],
].map(([id, title, detail, amount]) => ({ id, title, detail, amount }));

const ordinary = (sign, group) => routineEvents.filter(event => Math.sign(event.amount) === sign).map(event => {
    const base = Math.abs(event.amount);
    const amount = base < 160 ? Math.max(50, Math.min(70, Math.round(base / 10) * 5))
      : Math.min(150, Math.round(base / 15) * 5 + 45);
    return { ...event, group, amount: sign * roundToTen(amount) };
  });

export const studioEvents = [
  ...ordinary(1, 'income'),
  ...ordinary(-1, 'loss'),
  ...[
    ['sound-license', 'Лицензия на саундтрек', 'Другая студия заплатила за право использовать музыку из прототипа.', 350, 1],
    ['festival-stand', 'Стенд на выставке', 'Организаторы выставили счёт за дополнительное место для показа игры.', -350, 1],
    ['regional-showcase', 'Показ на региональном фестивале', 'Организаторы оплатили серию публичных показов сборки.', 700, 2],
    ['compatibility-audit', 'Проверка совместимости', 'Пришлось оплатить внеплановую проверку сборки на новых устройствах.', -650, 2],
  ].map(([id, title, detail, amount, minTier]) => ({ id, title, detail, amount, minTier, group: amount > 0 ? 'income' : 'loss' })),
  ...[
    ['jam', 'Победа на джеме', 'Жюри присудило студии денежную премию.', 5000],
    ['grant', 'Грант на прототип', 'Фонд выделил деньги на следующий этап игры.', 8000],
    ['museum-prize', 'Приз музея', 'Комиссия наградила студию за интерактивную работу.', 2000],
    ['bundle', 'Предзаказ сборника', 'Площадка оплатила участие игры в сборнике.', 2250],
    ['sponsor', 'Спонсор показа', 'Спонсор перевёл аванс за показ демо.', 2500],
  ].map(([id, title, detail, amount]) => ({ id, title, detail, amount, group: 'jackpot' })),
  ...[
    ['meteor', 'Метеорит', 'Метеорит пробил крышу. Работать в помещении больше нельзя.', 'end'],
    ['balloon', 'Воздушный шар', 'Сотрудник отправился спасать улетевший презентационный шар и остался в другой команде.', 'leave'],
    ['pirate', 'Курьер из будущего', 'Сотрудник согласился на работу у курьера из будущего.', 'leave'],
    ['flood', 'Гараж стал бассейном', 'Из-под пола забил фонтан. Помещение закрыли до конца сезона.', 'end'],
    ['goose', 'Гусь-продюсер', 'Сотрудник ушёл снимать документальную игру про гуся-продюсера.', 'leave'],
  ].map(([id, title, detail, effect]) => ({ id, title, detail, effect, amount: 0, group: 'absurd' })),
  ...[
    ['used-rig', 'Подержанный стенд', 'Соседи продают рабочий стенд. Он даст ещё 4 ч оборудования.', -300, 'bench'],
    ['tea', 'Чай от соседей', 'Соседи оставили коробку чая и записку с пожеланиями удачи.', 0],
    ['postcards', 'Открытки игроков', 'Участники выставки прислали в студию открытки.', 0],
    ['playtest', 'Совместный плейтест', 'Соседи предлагают обменяться комментариями к сборкам.', 0],
    ['talk', 'Звонок школы', 'Школа попросила рассказать ученикам о первой игре студии.', 0],
    ['shelf', 'Свободная полка', 'Арендодатель разрешил оставить коробки на общей полке.', 0],
    ['window', 'Свет в окне', 'Соседи открыли ставни и теперь в комнате светлее.', 0],
    ['poster', 'Афиша фестиваля', 'Организаторы прислали макет афиши с названием студии.', 0],
    ['test-notes', 'Заметки тестировщика', 'Бывший коллега прислал список идей для тестов.', 0],
    ['coffee', 'Знакомство в коридоре', 'Команды договорились встретиться после релиза.', 0],
  ].map(([id, title, detail, amount, effect]) => ({ id, title, detail, amount, effect, group: 'choice' })),
];

export const eventById = Object.fromEntries(studioEvents.map(event => [event.id, event]));
export function eventFromSignal(signal) {
  const event = eventById[signal.id];
  return { ...event, amount: signal.amount ?? (event.effect === 'bench' ? -150 : event.amount) };
}

const weights = { absurd: 15, jackpot: 35, income: 375, loss: 375, choice: 200 };

export function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ state >>> 15, state | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export function pickStudioEvent(random, used = [], { staff = [], bench = false, office = 0, contracts = [] } = {}) {
  const fulfilled = contracts.filter(contract => contract.result?.requiredMet);
  const tier = fulfilled.length >= 7 || fulfilled.some(contract => contract.id === 'demo') ? 2
    : Math.min(2, Math.max(office, Number(fulfilled.length >= 4)));
  const eligible = studioEvents.filter(event => (event.minTier ?? 0) <= tier &&
    (event.effect !== 'leave' || staff.length) && (event.effect !== 'bench' || !bench));
  const fresh = eligible.filter(event => !used.includes(event.id));
  const pool = fresh.length ? fresh : eligible;
  const groups = Object.entries(weights).map(([group, weight]) => ({
    weight, events: pool.filter(event => event.group === group),
  })).filter(group => group.events.length);
  let roll = random() * groups.reduce((sum, group) => sum + group.weight, 0);
  const group = groups.find(entry => (roll -= entry.weight) < 0) ?? groups.at(-1);
  const event = group.events[Math.floor(random() * group.events.length)];
  return (event.group === 'income' || event.group === 'loss') && !event.minTier
    ? { ...event, amount: event.amount * 2 ** tier } : event;
}
