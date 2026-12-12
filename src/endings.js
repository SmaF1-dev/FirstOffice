import { storyEnding, storyGoal } from './story.js';
import { eventById } from './studio-events.js';

const endings = {
  studio: {
    'home-success': ['island-independent-release',
      'У первого компьютера нажимают «Опубликовать». На соседнем обновляют страницу магазина.',
      'Появляется кнопка «Играть». Команда смотрит вступление, а на доску рядом со скриншотом демо крепят страницу релиза.',
      'Команда запускает опубликованную игру'],
    'home-partial': ['island-release-delayed',
      'Команда доходит до конца маршрута в демоверсии. Директор переносит карточку «Релиз» на следующую дату.',
      'На одном экране остаётся рабочее демо. На другом уже открыт список сцен, которые предстоит закончить.',
      'Рабочая демоверсия и список сцен для следующей сборки'],
    'world-success': ['island-publisher-contract',
      'На звонке издатель подтверждает сделку. Сотрудник зачитывает письмо, и команда аплодирует.',
      'На общем экране открывают страницу игры на разных языках, затем фотографируются у первого эскиза острова и подписанного договора.',
      'Команда у страницы игры и подписанного договора с издателем'],
    'world-partial': ['island-publisher-awaits-build',
      'Издатель присылает замечания. Команда перематывает запись показа до проблемного момента.',
      'На доске уже висит список правок «Следующая сборка». В открытом проекте курсор стоит на первом пункте.',
      'Демонстрация игры и список правок издателя'],
    bankrupt: ['island-bankruptcy', 'У погасшего монитора осталась коробка со сборкой игры и исходниками.',
      'Пустая студия с сохранённой сборкой игры'],
  },
  social: {
    'home-success': ['ryad-citywide-launch',
      'Команда открывает доступ новым районам. На карте одно за другим появляются объявления.',
      'Приходит первое событие от нового организатора. Кто-то узнаёт свою улицу и зовёт коллегу к карте.',
      'Организаторы и объявления на карте всего города'],
    'home-partial': ['ryad-district-service',
      'Директор переносит городское открытие. Первые районы остаются активными на карте.',
      'Команда помогает организатору опубликовать расписание встречи и возвращается к функциям, которых ждут новые районы.',
      'Команда помогает организаторам первых районов'],
    'world-success': ['ryad-second-city-launch',
      'Организаторы из двух городов на связи. Партнёры подтверждают запуск.',
      'На второй карте появляется первое опубликованное мероприятие. На звонке организатор показывает площадку встречи.',
      'Две карты с мероприятиями и звонок с организаторами'],
    'world-partial': ['ryad-second-city-pilot',
      'Первый город работает в обычном режиме. На карте второго отмечены площадки пилота.',
      'Организатор присылает отчёт о встрече. Команда отмечает выполненный заказ и оставляет рядом задачи до полного запуска.',
      'Действующий сервис и площадки пилота на второй карте'],
    bankrupt: ['ryad-bankruptcy', 'На стене осталась карта первых районов. Материалы сообществ сохранены.',
      'Пустой офис сервиса с картой первых районов'],
  },
  lab: {
    'home-success': ['kontur-factory-accepted',
      'На мониторе заводская линия. Камера выделяет дефект, оператор снимает изделие с ленты и подтверждает результат.',
      'Лаборатория получает подписанный акт. Учебный образец снимают со стенда, а заводская линия продолжает работать.',
      'Приёмка камеры на заводской линии'],
    'home-partial': ['kontur-repeat-acceptance',
      'Оператор откладывает спорное изделие. Инженер пересматривает кадр и отмечает образец для повторной проверки.',
      'Акт остаётся на столе без подписи. На стенд ставят следующую серию изделий.',
      'Повторный просмотр образца у испытательного стенда'],
    'world-success': ['kontur-foreign-pilot-accepted',
      'Зарубежный партнёр проводит финальный прогон. Команда сверяет показания по каждому образцу.',
      'Партнёр утверждает результаты. На доске появляется письмо с приглашением к следующему внедрению.',
      'Подтверждённый прогон и видеосвязь с зарубежным партнёром'],
    'world-partial': ['kontur-pilot-extended',
      'Партнёр присылает снимки новых изделий, на которых камера ещё ошибается.',
      'Инженер включает лампу на стенде. Рядом с проверенными образцами лежат новые снимки и согласованная дата проверки.',
      'Новая серия образцов для продолжения испытаний'],
    bankrupt: ['kontur-bankruptcy', 'На стенде остался контрольный образец. Модель и результаты испытаний сохранены.',
      'Пустая лаборатория с контрольным образцом на стенде'],
  },
};

const classic = {
  stable: ['classic-stable-company',
    'Команда подтверждает следующий заказ и расставляет задачи на доске.',
    'Внутренние поставки продолжаются. Офис открывает расписание на следующую смену.',
    'Работающий офис компании на внутреннем рынке'],
  world: ['classic-international-company',
    'На связи команда филиала. В офис приходит подтверждение первой зарубежной оплаты.',
    'Головной офис и филиал сверяют следующие поставки.',
    'Головной офис на видеосвязи с зарубежным филиалом'],
  bankrupt: ['classic-bankruptcy', 'Рабочие места опустели. На стене осталось расписание закрытой компании.',
    'Пустой офис классической кампании'],
};

function sceneData(entry, bankrupt, payment) {
  const [id, first, last, description] = entry;
  return { id, url: new URL('../assets/ending-scenes/' + id + '.webp', import.meta.url).href,
    description: bankrupt ? last : description,
    beats: bankrupt ? [payment, 'Команда выключает мониторы и забирает вещи. За окном сменяются сезоны.', first] : [first, last],
    bankrupt };
}

export function campaignEnding(game, money) {
  const [title, summary] = storyEnding(game);
  const goal = storyGoal(game);
  const outcome = game.bankrupt ? 'bankrupt' : game.location + (goal.met ? '-success' : '-partial');
  const shortfall = Math.max(0, (game.due ?? game.cash) - game.cash);
  const payment = game.due != null
    ? `${game.obligation ?? 'Обязательный платёж'}: ${money(game.due)}. В кассе ${money(game.cash)}. Не хватает ${money(shortfall)}.`
    : `Обязательный платёж сорвался. В кассе ${money(game.cash)}.`;
  return { ...sceneData(endings[game.company][outcome], !!game.bankrupt, payment), title, summary, goal, shortfall,
    cue: { kind: game.company, confirmed: goal?.met, external: game.location === 'world' } };
}

export function classicEnding(result, money) {
  const payment = `Платёж «${result.obligation}» не проведён. В кассе ${money(result.cash)}. Не хватает ${money(result.shortfall)}.`;
  return { ...sceneData(classic[result.id], result.id === 'bankrupt', payment),
    cue: { kind: 'classic', confirmed: result.id !== 'bankrupt', external: result.id === 'world' } };
}

export function studioEnding(ending, money) {
  const { id, report } = ending;
  if (id === 'disaster') {
    const event = eventById[ending.event];
    return { ...sceneData(endings.studio.bankrupt, true, event.detail), title: 'Работа студии остановлена', summary: event.detail };
  }
  const [outcome, title, summary] = {
    independent: ['home-success', 'Игра вышла', 'Студия опубликовала игру самостоятельно.'],
    publisher: ['world-success', 'Релиз с издателем', 'Издатель принял сборку, оплатил работу и выпустил игру.'],
    delayed: ['home-partial', 'Релиз отложен', 'Команда сверила сборку с планом и перенесла дату выпуска.'],
    'awaits-build': ['world-partial', 'Издатель ждёт сборку', 'Студия сохранила сборку и получила время на следующий показ.'],
    bankrupt: ['bankrupt', 'Студия закрылась', 'Кассы не хватило на обязательный платёж.'],
  }[id];
  const payment = id === 'bankrupt'
    ? `Платёж «${report.obligation}» требует ${money(report.due)}. В кассе ${money(report.cash)}. Не хватает ${money(report.due - report.cash)}.` : '';
  return { ...sceneData(endings.studio[outcome], id === 'bankrupt', payment), title, summary,
    cue: { kind: 'studio', confirmed: !!report.result?.requiredMet, external: report.id === 'publisher' } };
}

export function makeEndingPlayer(office) {
  const screen = document.createElement('dialog');
  screen.className = 'ending-screen';
  screen.setAttribute('aria-label', 'Финальная сцена');
  screen.innerHTML = `<img class="ending-art" alt="" hidden>
    <div class="ending-caption"><p role="status"></p><div class="ending-actions">
      <button type="button" class="secondary" data-ending-skip>Пропустить сцену</button>
      <button type="button" class="primary" data-ending-next>Дальше</button></div></div>`;
  document.body.append(screen);

  const img = screen.querySelector('img');
  const caption = screen.querySelector('p');
  const next = screen.querySelector('[data-ending-next]');
  const skip = screen.querySelector('[data-ending-skip]');
  let scene, done, timer, motion, step, ready;

  function finish() {
    clearTimeout(timer);
    office.closingShot(false);
    screen.close();
    delete document.body.dataset.ending;
    img.removeAttribute('src');
    done();
  }

  function show() {
    clearTimeout(timer);
    const illustrated = step === scene.beats.length - 1;
    screen.dataset.shot = illustrated && ready ? 'illustration' : 'office';
    img.hidden = !illustrated || !ready;
    caption.textContent = scene.beats[step];
    next.textContent = illustrated ? 'К итогам' : 'Дальше';
    if (scene.bankrupt && step === 1) office.closingShot(true, motion);
    if (scene.bankrupt && illustrated) office.closingShot(true, false);
    if (motion) timer = setTimeout(advance, illustrated ? 5600 : step === 0 ? 4200 : 5100);
  }

  function advance() {
    if (step + 1 === scene.beats.length) finish();
    else { step += 1; show(); }
  }

  skip.addEventListener('click', finish);
  next.addEventListener('click', advance);
  screen.addEventListener('cancel', event => { event.preventDefault(); finish(); });

  return (ending, animated, openSummary) => {
    if (screen.open) return;
    scene = ending;
    done = openSummary;
    motion = animated && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    step = 0;
    ready = false;
    screen.dataset.endingId = scene.id;
    screen.classList.toggle('ending-static', !motion);
    img.alt = scene.description;
    img.onload = () => {
      ready = true;
      if (screen.open && step === scene.beats.length - 1) {
        screen.dataset.shot = 'illustration';
        img.hidden = false;
      }
    };
    img.src = scene.url;
    document.body.dataset.ending = scene.bankrupt ? 'closed' : 'open';
    show();
    if (!scene.bankrupt) office.outcomeShot(scene.cue, motion);
    screen.showModal();
    next.focus({ preventScroll: true });
  };
}
