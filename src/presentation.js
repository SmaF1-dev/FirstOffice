import { controlExample } from './studio-campaign.js';
import { icon } from './icons.js';
import { controlView, mountPlot } from './studio-analysis.js';

const steps = [
  [0, 'Условия заказа', 'Объём, срок и оплата'],
  [3, 'План смены', 'Часы команды и стенда'],
  [6, 'Симплекс-метод', 'Допустимые планы'],
  [10, 'Метод Беллмана', 'Прогноз до дедлайна'],
  [14, 'Работа команды', 'Выполнение плана'],
  [22, 'Релиз', 'Итог работы студии'],
];

const team = [
  ['Преподаватели', [
    ['savenok', 'Савенок Илья', 'Куратор игры', 'Курирование проекта и консультации по разработке игры.'],
    ['smetanin', 'Сметанин Артём Алексеевич', 'Преподаватель практики', 'Разбор теории алгоритмов и её применение на практических занятиях.'],
  ]],
  ['Студенты', [
    ['lyutyy', 'Лютый Никита Артёмович', 'Разработчик, K3340',
      'Разработка концепции и визуального оформления игры. Интеграция метода Беллмана в механику планирования.'],
    ['trikula', 'Трикула Артём Константинович', 'Разработчик, K3341',
      'Интеграция симплекс-метода в механику планирования смен. Разработка анимаций и дополнительных действий игрока.'],
  ]],
];

export function present(animated, onClose) {
  const deck = document.createElement('dialog');
  deck.id = 'defense';
  deck.setAttribute('aria-label', 'Презентация игры Первый офис');
  const strategies = [['base', 'Без найма'], ['late', 'Найм после первой смены'], ['early', 'Найм сразу']];
  const results = strategies.map(([id, label]) => {
    const { result } = controlExample(id);
    return `<div class="branch"><span>${label}</span><b>${result.ready} из 6</b><span>$${result.cash}</span></div>`;
  }).join('');
  deck.innerHTML = `
    <main>
      <article class="cover">
        <h1>Первый<br>офис</h1>
        <p>От заказа в гараже до выпуска<br>своей игры «Островная почта»</p>
        <div class="mission">
          <h3>Задача оптимизации</h3>
          Распределить часы команды между разработкой и тестированием, чтобы сдать заказ в срок и избежать кассового разрыва.
          <h3>Задача разработки</h3>
          Создать 3D-игру, где игрок нанимает сотрудников, выбирает план смены и сравнивает свой результат с расчётом алгоритмов.
        </div>
      </article>
      <article class="project-team" hidden>
        <h2>Команда проекта</h2>
        <div class="team-groups">
          ${team.map(([group, members]) => `<section>
            <h3>${group}</h3>
            <div class="team-members">${members.map(([image, name, role, duties]) => `
              <div class="team-member">
                <img src="./assets/team-${image}.webp" width="320" height="320" alt="">
                <h4>${name}</h4>
                <span>${role}</span>
                <p>${duties}</p>
              </div>`).join('')}</div>
          </section>`).join('')}
        </div>
      </article>
      <article hidden>
        <small>${icon('board')} Математическая модель заказа «Игра для ярмарки»</small>
        <h2>Как сдать шесть блоков за две смены?</h2>
        <div class="columns">
          <section>
            <h3>Симплекс-метод для одной смены</h3>
            <div class="math">max (c₁x + c₂y) &nbsp; при &nbsp; A(x, y)ᵀ ≤ b</div>
            <p>За смену разрабатываем x блоков и проверяем y. Веса c₁ и c₂ задают приоритет работ. Выпуск ограничен часами команды, стендом и объёмом заказа.</p>
            <div class="plot"></div>
            <p>Первая смена с новым тестировщиком<br>0 ≤ x ≤ 3,  0 ≤ y ≤ x. На блок нужно 2 ч разработки и 1 ч проверки. За 6 ч разработки получаем 3 блока.</p>
          </section>
          <section>
            <h3>Метод Беллмана для заказа</h3>
            <div class="math">Vₖ(s) = max<sub>a ∈ A(s)</sub> Vₖ₊₁(f(s, a))</div>
            <p>План a переводит студию из состояния s в состояние f(s, a). От срока сдачи идём назад и выбираем лучший исход для каждой смены.</p>
            <p>Сначала проверяем, хватит ли денег до срока, затем сравниваем выполнение ТЗ и остаток в кассе.</p>
            <div class="branch"><span>Состав команды</span><span>Готово</span><span>Касса</span></div>
            ${results}
            <p>На шесть проверок и приёмку нужно 7 ч. Поздний найм даёт лишь 6 ч, ранний — 8 ч.</p>
          </section>
        </div>
      </article>
      <article hidden>
        <small>${icon('history')} Игровой процесс</small>
        <h2>От выбора плана до релиза</h2>
        <div class="demo">
          <div class="recording">
            <video controls playsinline muted preload="metadata" poster="./assets/studio-cover.webp" aria-label="Запись игрового процесса">
              <source src="./assets/gameplay.webm" type='video/webm; codecs="vp9"'>
              <source src="./assets/gameplay.mp4" type="video/mp4">
            </video>
            <button data-play hidden>${icon('play')} Смотреть видео</button>
          </div>
          <aside>${steps.map(([, title, caption], i) => `<button data-step="${i}">${icon(['book', 'board', 'chart', 'history', 'team', 'flag'][i])}<span>${title}<em>${caption}</em></span></button>`).join('')}</aside>
        </div>
        <p>Игрок выбирает план. После смены он сравнивает результат с прогнозом и корректирует следующую смену.</p>
      </article>
      <article hidden>
        <small>${icon('office')} Архитектура приложения на JavaScript, HTML и CSS</small>
        <h2>Как устроен «Первый офис»</h2>
        <div class="architecture">
          <section>
            <div>Игрок выбирает план в 3D-офисе<em>studio-game.js, scene.js</em></div>
            ${icon('arrow')}
            <div>Кампания обновляет заказ, команду и кассу<em>studio-campaign.js, studio-events.js</em></div>
            ${icon('arrow')}
            <div>Планировщик формирует ограничения<em>studio-planning.js</em></div>
            <div class="solvers"><span>${icon('chart')} Симплекс-метод</span><span>Метод Беллмана ${icon('board')}</span></div>
            <div>Отчёт возвращает игроку график и дерево решений<em>optimization.js, studio-analysis.js</em></div>
          </section>
          <aside>
            <h3>Всё работает в браузере</h3>
            <p>Игра считает планы на устройстве игрока и сохраняет прогресс локально.</p>
            <p>График показывает пределы одной смены. Дерево решений помогает оценить, хватит ли времени до сдачи.</p>
            <a href="https://github.com/SmaF1-dev/FirstOffice" target="_blank" rel="noopener">
              <img src="./assets/repo.png" alt="QR-код репозитория">
              <span>GitHub ${icon('diagonal')}</span>
            </a>
          </aside>
        </div>
      </article>
      <nav aria-label="Управление презентацией">
        <button data-prev aria-label="Предыдущий слайд">${icon('arrow')}</button>
        <output aria-live="polite"></output>
        <button data-next aria-label="Следующий слайд">${icon('arrow')}</button>
        <span></span><button data-full>На весь экран (F)</button><button data-exit>${icon('home')} В меню (Esc)</button>
      </nav>
    </main>`;
  document.body.append(deck);
  const find = selector => deck.querySelector(selector);
  const slides = [...deck.querySelectorAll('article')];
  const video = find('video');
  const videoSlide = video.closest('article');
  const plotContainer = find('.plot');
  const plotSlide = plotContainer.closest('article');
  const cues = [...deck.querySelectorAll('[data-step]')];
  let index = 0, plot;
  const start = find('[data-play]');
  start.onclick = play;
  video.onplaying = () => { start.hidden = true; };
  video.onended = () => {
    start.innerHTML = `${icon('reset')} Смотреть ещё раз`;
    start.hidden = false;
  };
  function play() {
    if (video.ended) video.currentTime = 0;
    video.play().catch(error => {
      if (error.name === 'AbortError') return;
      start.hidden = false;
      start.innerHTML = `${icon('play')} Смотреть видео`;
    });
  }
  function highlight() {
    const current = steps.findLastIndex(([time]) => time <= video.currentTime);
    cues.forEach((cue, i) => cue.setAttribute('aria-pressed', String(i === current)));
  }
  video.ontimeupdate = highlight;
  cues.forEach((cue, i) => cue.onclick = () => {
    video.currentTime = steps[i][0];
    play();
  });
  function show(n) {
    if (!slides[n]) return;
    index = n;
    slides.forEach((slide, i) => { slide.hidden = i !== n; });
    find('output').value = `${n + 1} из ${slides.length}`;
    find('[data-prev]').disabled = n === 0;
    find('[data-next]').disabled = n === slides.length - 1;
    if (!deck.contains(document.activeElement) || document.activeElement.closest('[hidden], :disabled')) {
      deck.focus({ preventScroll: true });
    }
    if (slides[n] === plotSlide) {
      if (!plot) {
        const template = document.createElement('template');
        template.innerHTML = controlView('early');
        const canvas = template.content.querySelector('canvas');
        plotContainer.append(canvas);
        plot = mountPlot(canvas, animated);
      } else plot.replay(animated);
    }
    if (slides[n] === videoSlide) {
      video.currentTime = 0;
      highlight();
      play();
    } else video.pause();
  }
  function fullscreen() {
    if (document.fullscreenElement === document.documentElement) return document.exitFullscreen();
    return document.documentElement.requestFullscreen?.().catch(() => { find('[data-full]').hidden = true; });
  }
  document.addEventListener('fullscreenchange', updateFullscreen);
  const wasFullscreen = !!document.fullscreenElement;
  find('[data-prev]').onclick = () => show(index - 1);
  find('[data-next]').onclick = () => show(index + 1);
  find('[data-exit]').onclick = () => deck.close();
  find('[data-full]').onclick = fullscreen;
  function updateFullscreen() {
    find('[data-full]').textContent = document.fullscreenElement === document.documentElement ? 'В окне (F)' : 'На весь экран (F)';
  }
  deck.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.code) {
      case 'ArrowLeft': show(index - 1); break;
      case 'ArrowRight': show(index + 1); break;
      case 'Space':
        if (slides[index] === videoSlide) video.paused ? play() : video.pause();
        else show(index + 1);
        break;
      case 'KeyF': fullscreen(); break;
      case 'Escape': deck.close(); break;
      default: return;
    }
    event.preventDefault();
  };
  deck.onclose = () => {
    video.pause();
    document.removeEventListener('fullscreenchange', updateFullscreen);
    if (!wasFullscreen && document.fullscreenElement) document.exitFullscreen();
    plot?.dispose();
    deck.remove();
    onClose?.();
  };
  deck.showModal();
  show(0);
}
