import { fadeThrough } from './scene-transition.js';
import { storyEnding, storyGoal } from './story.js';
import { eventById } from './studio-events.js';

const endings = {
  studio: {
    'home-success': ['island-independent-release',
      'Разработчик: Всё, нажимаю «Опубликовать». Видишь игру?\nТестировщик: Секунду… Есть! Скачиваю из магазина.',
      'Тестировщик: Первая посылка доставлена. Теперь уже в релизе!\nРазработчик: А я всё жду, когда ты скажешь, что сломалось.',
      'Команда запускает опубликованную игру'],
    'home-partial': ['island-release-delayed',
      'Команда доходит до конца маршрута в демоверсии. Директор переносит карточку «Релиз» на следующую дату.',
      'На одном экране остаётся рабочее демо. На другом уже открыт список сцен, которые предстоит закончить.',
      'Рабочая демоверсия и список сцен для следующей сборки'],
    'world-success': ['island-publisher-contract',
      'Тестировщик: Издатель пишет, что игра уже вышла. Ты где?\nРазработчик: На странице магазина. Читаю первый отзыв.',
      'Тестировщик: Ну и что там пишут?\nРазработчик: «Как попасть на секретный остров?» Уже нашли!',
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

export function makeEndingPlayer(office, { variant } = {}) {
  const screen = document.createElement('dialog');
  screen.className = 'ending-screen';
  screen.classList.toggle('studio-ending', variant === 'studio');
  screen.setAttribute('aria-label', 'Финальная сцена');
  screen.innerHTML = `<div class="ending-caption"><p role="status"></p><div class="ending-actions">
      <button type="button" class="secondary" data-ending-skip>Пропустить сцену</button>
      <button type="button" class="primary" data-ending-next>Дальше</button></div></div>
    <div class="ending-fill" hidden></div><div class="ending-cover" hidden></div>`;
  document.body.append(screen);

  const cover = screen.querySelector('.ending-cover');
  const fill = screen.querySelector('.ending-fill');
  const caption = screen.querySelector('p');
  const next = screen.querySelector('[data-ending-next]');
  const skip = screen.querySelector('[data-ending-skip]');
  let session;
  let prepared;

  function preload(scene) {
    if (prepared?.url === scene.url) return prepared;
    const image = new Image();
    image.className = 'ending-art';
    image.alt = scene.description;
    image.hidden = true;
    const asset = { url: scene.url, image, ready: false };
    image.src = scene.url;
    asset.decoded = image.decode().then(() => { asset.ready = true; }, () => {});
    prepared = asset;
    return asset;
  }

  function finish() {
    if (!session || session.finishing) return;
    const current = session;
    current.finishing = true;
    clearTimeout(current.timer);
    next.disabled = skip.disabled = true;
    fadeThrough(cover, current.motion, () => {
      if (current.motion) document.body.dataset.endingHandoff = '';
      current.done();
    }, () => {
      document.body.removeAttribute('data-ending');
      office.closingShot(false);
      // Close after the summary is in the top layer so focus stays in the summary.
      screen.close();
      fill.hidden = true;
      fill.style.backgroundImage = '';
      delete document.body.dataset.endingHandoff;
      current.asset.image.remove();
      current.asset.image.removeAttribute('src');
      if (prepared === current.asset) prepared = undefined;
      session = undefined;
    }, 1000);
  }

  function updateArt(current) {
    if (current !== session || current.finishing || current.step !== current.scene.beats.length - 1) return;
    if (current.asset.ready) {
      screen.dataset.shot = 'illustration';
      fill.style.backgroundImage = `url("${current.asset.image.src}")`;
      fill.hidden = false;
      current.asset.image.hidden = false;
    }
  }

  function show() {
    const current = session;
    clearTimeout(current.timer);
    const { step, scene } = current;
    const illustrated = step === scene.beats.length - 1;
    updateArt(current);
    caption.textContent = scene.beats[step];
    if (current.motion) caption.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, easing: 'ease-out' });
    next.textContent = illustrated ? 'К итогам' : 'Дальше';
    if (scene.bankrupt && step === 1) office.closingShot(true, current.motion);
    if (scene.bankrupt && illustrated) office.closingShot(true, false);
    const release = scene.cue?.kind === 'studio' && scene.cue.confirmed;
    const duration = release ? (illustrated ? 8500 : 7200) : illustrated ? 5600 : step === 0 ? 4200 : 5100;
    if (current.motion) current.timer = setTimeout(advance, duration);
  }

  function advance() {
    if (!session || session.finishing) return;
    if (session.step + 1 === session.scene.beats.length) finish();
    else { session.step += 1; show(); }
  }

  skip.addEventListener('click', finish);
  next.addEventListener('click', event => { if (event.detail < 2) advance(); });
  screen.addEventListener('cancel', event => { event.preventDefault(); finish(); });

  function play(scene, animated, openSummary) {
    if (session) return;
    const motion = animated && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const asset = preload(scene);
    const current = { scene, motion, step: 0, asset, done: openSummary };
    session = current;
    next.disabled = skip.disabled = false;
    screen.dataset.endingId = scene.id;
    screen.dataset.shot = 'office';
    screen.classList.toggle('ending-static', !motion);
    asset.image.hidden = true;
    screen.prepend(asset.image);
    void asset.decoded.then(() => updateArt(current));
    document.body.dataset.ending = scene.bankrupt ? 'closed' : 'open';
    if (!scene.bankrupt) office.outcomeShot(scene.cue, motion);
    show();
    screen.showModal();
    next.focus({ preventScroll: true });
  }
  play.preload = preload;
  return play;
}
