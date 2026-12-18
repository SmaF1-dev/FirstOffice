import { controlExample } from './studio-campaign.js';
import { icon } from './icons.js';
import { controlStrategies, controlView, money, mountPlot, number, outcomeText } from './studio-analysis.js';
import { liveDemoMarkup, mountLiveDemo, mountCoverOffice } from './presentation-demo.js';

function demoResult({ brief, route, result }) {
  const rows = route.map(({ action, child }, index) => {
    const { dev, qa, cash } = child.state;
    return `<tr><th scope="row">${index + 1}</th><td>${number(action.dev)} / ${number(action.qa)}</td>
      <td>${number(brief.required - dev)}</td><td>${number(dev - qa)}</td>
      <td>${action.accept ? 'Да' : 'Нет'}</td><td>${money(cash)}</td></tr>`;
  }).join('');
  const first = route[0]?.action;
  return `<h3>${outcomeText(result)}</h3>
    <p>Проверено ${result.ready} из ${brief.required}. Касса изменилась с ${money(1250)} до ${money(result.cash)}.</p>
    ${first ? `<p><b>Симплекс, смена 1.</b> Можно разработать ${number(first.dev)} и проверить ${number(first.qa)} блока.</p>` : ''}
    <p><b>Беллман.</b> Прогноз на ${route.length} см. учитывает часы, приёмку и оплату.</p>
    <table><thead><tr><th scope="col">Смена</th><th scope="col">Сделано / тесты</th><th scope="col">Нужно собрать</th>
      <th scope="col">Ждут тестов</th><th scope="col">Приёмка</th><th scope="col">Касса</th></tr></thead><tbody>${rows}</tbody></table>`;
}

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
  const results = controlStrategies.map(([id, label]) => {
    const { result } = controlExample(id);
    return `<div class="branch"><span>${label}</span><b>${result.ready} из 6</b><span>$${result.cash}</span></div>`;
  }).join('');
  deck.innerHTML = `
    <main>
      <article class="cover">
        <h1>Первый<br>офис</h1>
        <p>От заказа в гараже<br>до игрового магазина Ruby Games</p>
        <div class="mission">
          <h3>Задача оптимизации</h3>
          Распределить часы разработки и тестирования, уложиться в срок и сохранить кассу.
          <h3>Задача разработки</h3>
          Создать 3D-игру, где игрок планирует смены и сравнивает результат с расчётом алгоритмов.
          <p class="origin-note">От производства ламп к разработке игр. Сохранили оптимизацию распределения ресурсов, заменив изделия игровыми блоками, а ресурсы — часами команды.</p>
        </div>
        <div class="cover-office" aria-hidden="true"><canvas></canvas><div class="office-speech" hidden></div></div>
      </article>
      <article class="project-team" hidden>
        <h2>Команда проекта</h2>
        <div class="team-groups">
          ${team.map(([group, members]) => `<section>
            <h3>${group}</h3>
            <div class="team-members">${members.map(([photo, name, role, duties]) => `
              <div class="team-member">
                <img class="team-avatar" src="./assets/team-${photo}.jpg" alt="">
                <h4>${name}</h4>
                <span>${role}</span>
                <p>${duties}</p>
              </div>`).join('')}</div>
          </section>`).join('')}
        </div>
      </article>
      <article class="math-slide" hidden>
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
            <p>Во всех вариантах работает один разработчик. На тестирование и приёмку нужно 7 ч. Если второй тестировщик подключится со второй смены, будет 6 ч, а если с первой, то 8 ч.</p>
          </section>
        </div>
      </article>
      <article class="calculation" hidden>
        <small>${icon('history')} Интерактивный расчёт</small>
        <h2>Примерьте план для ярмарки</h2>
        <div class="demo">
          <form aria-label="Параметры расчёта">
            <p>Во всех вариантах уже есть разработчик и один тестировщик.</p>
            <label>Состав команды <select name="strategy">${controlStrategies.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
            <label>Блоки <select name="required">${[3, 4, 5, 6].map(value => `<option${value === 6 ? ' selected' : ''}>${value}</option>`).join('')}</select></label>
            <label>Часов за смену <select name="hours">${[3, 4, 5, 6, 7, 8].map(value => `<option${value === 6 ? ' selected' : ''}>${value}</option>`).join('')}</select></label>
          </form>
          <section aria-live="polite" data-demo-result></section>
        </div>
        <p class="calculation-note">Две смены, 1 ч на приёмку. Оплата по $180 за блок поступает после сдачи всего согласованного объёма.</p>
      </article>
      <article class="gameplay-slide" hidden>
        <small>${icon('game')} Интерактивная демонстрация</small>
        <h2>От выбора плана до релиза</h2>
        ${liveDemoMarkup()}
      </article>
      <article class="reflection" hidden>
        <h2>Сложности, решения и обратная связь</h2>
        <div class="reflection-grid">
          <div class="reflection-challenges">
            <section>
              <div><h3>Планирование</h3>
              <p>Тестировщики и инженеры делят стенд. Симплекс рассчитывает варианты смены, Беллман сравнивает их вплоть до сдачи.</p></div>
              <figure><img src="./assets/presentation-plan.webp" alt="График симплекс-метода из игры"></figure>
            </section>
            <section>
              <div><h3>Сохранение прогресса</h3>
              <p>Расчёт сохраняется до анимации, поэтому перезагрузка не приводит к повторной выплате.</p></div>
              <figure><img src="./assets/presentation-office.webp" alt="Игровая сцена во время смены с её текущим прогрессом"></figure>
            </section>
          </div>
          <section class="reflection-feedback">
            <h3>Личная обратная связь</h3>
            <div class="feedback-item">${icon('game')}<p>Нам понравился формат проекта. Было интересно попробовать себя в разработке игр.</p></div>
            <div class="feedback-item">${icon('chart')}<p>Работа над игрой помогла нам лучше понять, как применять алгоритмы на практике.</p></div>
            <p class="feedback-intro">На будущее нам хотелось бы получить</p>
            <ul>
              <li>${icon('history')} <span>более чёткие сроки</span></li>
              <li>${icon('check')} <span>заранее знать, за что начисляются баллы</span></li>
              <li>${icon('book')} <span>как проходит оценивание.</span></li>
            </ul>
          </section>
        </div>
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
  const slides = [...deck.querySelectorAll('main > article')];
  const form = find('.demo form');
  const runDemo = () => {
    const data = new FormData(form);
    find('[data-demo-result]').innerHTML = demoResult(controlExample(data.get('strategy'), Number(data.get('hours')), Number(data.get('required'))));
  };
  form.onsubmit = event => event.preventDefault();
  form.addEventListener('change', runDemo);
  runDemo();
  const plotContainer = find('.plot');
  const plotSlide = plotContainer.closest('article');
  const liveSlide = find('.gameplay-slide');
  let index = 0, plot, live, coverOffice;
  function show(n) {
    if (!slides[n]) return;
    index = n;
    slides.forEach((slide, i) => { slide.hidden = i !== n; });
    slides[n].scrollTop = 0;
    if (n === 0) {
      coverOffice ??= mountCoverOffice(find('.cover-office'), animated);
      coverOffice.start();
    } else coverOffice?.stop();
    if (slides[n] === liveSlide) {
      live ??= mountLiveDemo(find('.live-demo'), animated);
      live.start();
    } else live?.stop();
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
    if (event.altKey || event.ctrlKey || event.metaKey || (event.code !== 'Escape' && event.target.closest('form'))) return;
    switch (event.code) {
      case 'ArrowLeft': show(index - 1); break;
      case 'ArrowRight': show(index + 1); break;
      case 'Space': if (event.target.closest('button, a')) return; show(index + 1); break;
      case 'KeyF': fullscreen(); break;
      case 'Escape': deck.close(); break;
      default: return;
    }
    event.preventDefault();
  };
  deck.onclose = () => {
    document.removeEventListener('fullscreenchange', updateFullscreen);
    if (!wasFullscreen && document.fullscreenElement) document.exitFullscreen();
    plot?.dispose();
    live?.dispose();
    coverOffice?.dispose();
    deck.remove();
    onClose?.();
  };
  deck.showModal();
  show(0);
}
