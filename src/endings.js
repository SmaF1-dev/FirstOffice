import { fadeThrough } from './scene-transition.js';
import { eventById } from './studio-events.js';

const studioScenes = {
  'home-success': ['island-independent-release',
    'Команда проверяет игру в магазине.',
    '«Островная почта» вышла. Первая посылка доставлена!',
    'Команда запускает опубликованную игру'],
  'home-partial': ['island-release-delayed',
    'Команда доходит до конца маршрута в демоверсии. Директор переносит карточку «Релиз» на следующую дату.',
    'На одном экране остаётся рабочее демо. На другом уже открыт список сцен, которые предстоит закончить.',
    'Рабочая демоверсия и список сцен для следующей сборки'],
  'world-success': ['island-publisher-contract',
    'Команда читает первые отзывы.',
    'Издатель выпустил «Островную почту». Игроки уже ищут секретный остров.',
    'Команда у страницы игры и подписанного договора с издателем'],
  'world-partial': ['island-publisher-awaits-build',
    'Издатель присылает замечания. Команда перематывает запись показа до проблемного момента.',
    'На доске уже висит список правок «Следующая сборка». В открытом проекте курсор стоит на первом пункте.',
    'Демонстрация игры и список правок издателя'],
  bankrupt: ['island-bankruptcy', 'У погасшего монитора осталась коробка со сборкой игры и исходниками.',
    'Пустая студия с сохранённой сборкой игры'],
};

function sceneData(entry, bankrupt, payment) {
  const [id, first, last, description] = entry;
  return { id, url: new URL('../assets/ending-scenes/' + id + '.webp', import.meta.url).href,
    description: bankrupt ? last : description,
    beats: bankrupt ? [payment, 'Команда выключает мониторы и забирает вещи. За окном сменяются сезоны.', first] : [first, last],
    bankrupt };
}

const releaseLines = {
  independent: [
    ['dev', 'Нажимаю «Опубликовать». Видишь игру?'],
    ['qa', 'Секунду… Есть! Скачиваю из магазина.'],
    ['dev', 'Ну как там первая посылка?'],
    ['qa', 'Доставлена! Теперь уже в релизе!'],
  ],
  publisher: [
    ['qa', 'Издатель пишет, что игра уже вышла. Ты где?'],
    ['dev', 'На странице магазина. Читаю первый отзыв.'],
    ['qa', 'Ну и что там пишут?'],
    ['dev', '«Как попасть на секретный остров?» Уже нашли!'],
  ],
};

export function studioEnding(ending, money) {
  const { id, report } = ending;
  if (id === 'ruby-games') return {
    title: 'Ruby Games открыт',
    summary: '«Островная почта» появилась в собственном магазине. Из гаража команда выросла до компании из 50 человек.',
  };
  if (id === 'disaster') {
    const event = eventById[ending.event];
    return { ...sceneData(studioScenes.bankrupt, true, event.detail), title: 'Работа студии остановлена', summary: event.detail };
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
  return { ...sceneData(studioScenes[outcome], id === 'bankrupt', payment), title, summary,
    dialogue: releaseLines[id],
    cue: { kind: 'studio', confirmed: !!releaseLines[id], external: report.id === 'publisher' } };
}

export function makeEndingPlayer(office, { variant, onStart, onIllustration } = {}) {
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
    if (current.scene.dialogue) office.say(null);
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
      current.replay?.();
    }, 1000);
  }

  function updateArt(current) {
    if (current !== session || current.finishing || current.step !== current.lastStep) return;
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
    const illustrated = step === current.lastStep;
    if (illustrated) onIllustration?.(scene);
    const line = scene.dialogue?.[step];
    screen.classList.toggle('office-conversation', !!line);
    if (scene.dialogue) office.say(line);
    updateArt(current);
    caption.textContent = line ? line[1] : illustrated ? scene.beats.at(-1) : scene.beats[step];
    if (current.motion) caption.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, easing: 'ease-out' });
    next.textContent = illustrated ? 'К итогам' : 'Дальше';
    if (scene.bankrupt && step === 1) office.closingShot(true, current.motion);
    if (scene.bankrupt && illustrated) office.closingShot(true, false);
    const release = scene.cue?.kind === 'studio' && scene.cue.confirmed;
    const duration = line ? 4100 : release ? 8500 : illustrated ? 5600 : step === 0 ? 4200 : 5100;
    if (current.motion) current.timer = setTimeout(advance, duration);
  }

  function advance() {
    if (!session || session.finishing) return;
    if (session.step === session.lastStep) finish();
    else { session.step += 1; show(); }
  }

  skip.addEventListener('click', finish);
  next.addEventListener('click', event => { if (event.detail < 2) advance(); });
  screen.addEventListener('cancel', event => { event.preventDefault(); finish(); });

  function play(scene, animated, openSummary) {
    // The summary is already interactive during the second half of the fade.
    if (session?.finishing) {
      session.replay = () => play(scene, animated, openSummary);
      return;
    }
    if (session) return;
    const motion = animated && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const asset = preload(scene);
    const current = { scene, motion, step: 0, lastStep: scene.dialogue?.length ?? scene.beats.length - 1, asset, done: openSummary };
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
    onStart?.();
    show();
    screen.showModal();
    next.focus({ preventScroll: true });
  }
  play.preload = preload;
  return play;
}
