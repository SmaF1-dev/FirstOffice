import { campaignEvents } from './campaign-events.js';
import { roundToTen } from './studio-projects.js';

const ordinary = (sign, group) => campaignEvents.filter(event => !event.company && Math.sign(event.amount) === sign)
  .slice(0, 15).map(event => {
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
    : Math.max(office, Number(fulfilled.length >= 4));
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
