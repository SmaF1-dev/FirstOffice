import { controlExample, newStudio } from './studio-campaign.js';
import { controlView, money, mountPlot, number } from './studio-analysis.js';
import { makeOffice } from './scene.js';
import { resolveHero } from './studio-hero.js';
import { studioWorker } from './studio-projects.js';
import { icon } from './icons.js';

export function mountCoverOffice(container, animated) {
  const office = makeOffice(container.querySelector('canvas'), {}, container.querySelector('.office-speech'));
  const studio = newStudio('lera', 16);
  const state = {
    level: 3, workstations: 4, market: 'home', upgraded: true, equipment: { id: 'bench', ready: 0 },
    deskCrew: ['dev', 'qa', 'generalist', 'senior'].map(id => studioWorker(studio, id)),
  };
  const render = motion => office({ scenario: 'studio', director: resolveHero('lera'), state,
    title: true, animated: motion, duration: 10000, zoomScale: .9 });
  return {
    start: () => render(animated && !matchMedia('(prefers-reduced-motion: reduce)').matches),
    stop: () => render(false),
    dispose: () => office.dispose(),
  };
}

export const demoSteps = [
  ['book', 'Условия заказа', 'Объём, срок и оплата', 4000],
  ['board', 'План смены', 'Часы команды', 4000],
  ['chart', 'Симплекс-метод', 'Допустимые планы', 4500],
  ['history', 'Метод Беллмана', 'Прогноз до срока', 4500],
  ['team', 'Работа команды', 'Выполнение плана', 6500],
  ['flag', 'Релиз', 'Итог развития', 5500],
];

export function liveDemoMarkup() {
  return `<div class="live-demo">
    <div class="live-stage">
      <div class="live-office"><canvas aria-label="Анимированная 3D-сцена студии"></canvas><div class="office-speech" hidden></div></div>
      <div class="live-panel" aria-live="polite"></div>
      <div class="live-controls"><button data-live-play>${icon('play')} Запустить</button><span data-live-progress></span></div>
    </div>
    <aside aria-label="Этапы демонстрации">${demoSteps.map(([image, title, caption], index) =>
      `<button data-step="${index}" aria-pressed="false">${icon(image)}<span>${title}<em>${caption}</em></span></button>`).join('')}</aside>
  </div>`;
}

export function mountLiveDemo(container, animated) {
  const find = selector => container.querySelector(selector);
  const office = makeOffice(find('canvas'), {}, find('.office-speech'));
  const panel = find('.live-panel');
  const buttons = [...container.querySelectorAll('[data-step]')];
  const play = find('[data-live-play]');
  const example = controlExample('early');
  const { brief, route, result } = example;
  const first = route[0].action;
  const studio = newStudio('lera', 16);
  const crew = ids => ids.map(id => studioWorker(studio, id));
  const hero = resolveHero('lera');
  let step = 0, timer, tick, plot, transition, running = false, visible = false;
  const motion = animated && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clearTimers() {
    clearTimeout(timer);
    clearTimeout(tick);
    clearInterval(tick);
    plot?.dispose();
    plot = undefined;
    transition?.cancel();
  }

  function sceneState(index) {
    const level = index === 0 ? 1 : index < 3 ? 2 : 3;
    const staff = [
      ['dev', 'qa'], ['dev', 'qa', 'qa-extra'], ['dev', 'qa', 'qa-extra'],
      ['dev', 'qa', 'qa-extra', 'analyst'], ['dev', 'qa', 'qa-extra', 'analyst'],
      ['dev', 'qa', 'senior', 'generalist'],
    ][index];
    const upgraded = index >= 3;
    return {
      level, workstations: level + 1, deskCrew: crew(staff),
      market: level === 1 ? 'garage' : 'home', index: [1, 1, 2, 3, 1, 2][index], upgraded,
      equipment: upgraded ? { id: 'bench', ready: 0 } : null,
    };
  }

  function refreshScene(index, animate) {
    office.say(null);
    office.closingShot(false);
    office({ scenario: 'studio', director: hero, state: sceneState(index), animated: animate, zoomScale: .84,
      duration: demoSteps[index][3], ...(animate ? { shiftEndsAt: Date.now() + demoSteps[index][3] } : {}) });
    office.position('board');
    if (index < 4) {
      const destinations = ['laptop', 'team', 'monitor', 'archive'];
      office.walk(destinations[index], animate, () => {
        if (animate && index === 1) office.say(['qa', 'Теперь успеем проверить больше блоков.']);
      });
    }
    if (index === 5) {
      office.outcomeShot({ kind: 'studio', confirmed: true }, animate);
      office.say(['dev', '«Островная почта» вышла!']);
      if (animate) {
        tick = setTimeout(() => office.say(['qa', 'Первая посылка доставлена!']), 2600);
      }
    }
  }

  function renderPanel(index, animate) {
    panel.classList.toggle('live-panel-wide', index === 2 || index === 3);
    switch (index) {
      case 0:
        panel.innerHTML = `<small>Учебный сценарий с подготовленной командой</small><h3>Игра для ярмарки</h3><p>${brief.required} блоков за ${brief.deadline} смены</p>
          <p>2 ч разработки и 1 ч тестирования на блок. Приёмка — 1 ч.</p><b>${money(brief.payment)} за заказ</b>`;
        break;
      case 1:
        panel.innerHTML = `<small>Мастерская · условия контрольного примера</small><h3>План смены</h3><p>Второй тестировщик работает с первой смены.</p>
          <div class="live-plan"><b>${number(first.dev)} блока</b> разработать<br><b>${number(first.qa)} блока</b> протестировать</div>`;
        break;
      case 2: {
        const template = document.createElement('template');
        template.innerHTML = controlView('early');
        panel.innerHTML = '<small>Мастерская · анализ у монитора</small><h3>Симплекс-метод</h3><p>Оптимальный выпуск за первую смену.</p>';
        const canvas = template.content.querySelector('canvas');
        panel.append(canvas);
        plot = mountPlot(canvas, animate);
        break;
      }
      case 3: {
        const alternative = example.node.branches.find(branch => branch.action && branch.value !== example.node.value);
        panel.innerHTML = `<small>Студия · работа с аналитиком</small><h3>Метод Беллмана</h3><p>Прогноз заказа со вторым тестировщиком с первой смены.</p>
          <div class="live-route"><div>Старт<br><b>${money(1250)}</b></div>
          ${route.map(({child}, i) => `${icon('arrow')}<div>Смена&nbsp;${i + 1}<br><b>${number(child.state.qa)} из ${brief.required}</b><br>${money(child.state.cash)}</div>`).join('')}</div>
          ${alternative ? `<div class="live-route live-alternative"><div>${alternative.action.title}<br><b>${alternative.value.ready} из ${brief.required}</b> · ${money(alternative.value.cash)}</div></div>` : ''}
          <p>К сроку проверено ${result.ready} из ${brief.required}.</p>`;
        break;
      }
      case 4: {
        panel.innerHTML = `<h3>Смена идёт</h3><progress max="1" value="0"></progress>
          <div class="live-plan">Разработано <b data-developed>0</b> / ${number(first.dev)}<br>Проверено <b data-tested>0</b> / ${number(first.qa)}</div>`;
        const start = performance.now(), duration = demoSteps[index][3];
        const update = () => {
          const progress = animate ? Math.min(1, (performance.now() - start) / duration) : 1;
          panel.querySelector('progress').value = progress;
          panel.querySelector('[data-developed]').textContent = Math.floor(first.dev * Math.min(1, progress * 1.7));
          panel.querySelector('[data-tested]').textContent = Math.floor(first.qa * progress);
        };
        update();
        if (animate) tick = setInterval(update, 90);
        break;
      }
      case 5:
        panel.innerHTML = '<h3>Своя игра вышла</h3><p>После заказов студия развивает собственный проект и выпускает «Островную почту».</p>';
        break;
    }
  }

  function show(index) {
    clearTimers();
    step = index;
    const animate = motion && running;
    refreshScene(index, animate);
    renderPanel(index, animate);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    find('[data-live-progress]').textContent = `Этап ${index + 1} из ${demoSteps.length}`;
    play.innerHTML = running ? 'Остановить' : `${icon('play')} ${index === demoSteps.length - 1 ? 'Сначала' : 'Запустить'}`;
    if (motion) transition = find('.live-stage').animate([{ opacity: .65 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' });
    if (running) timer = setTimeout(() => {
      if (step < demoSteps.length - 1) show(step + 1);
      else { running = false; show(step); }
    }, demoSteps[index][3]);
  }

  buttons.forEach((button, i) => button.onclick = () => { running = true; show(i); });
  play.onclick = () => {
    running = !running;
    show(running && step === demoSteps.length - 1 ? 0 : step);
  };
  return {
    start() { if (visible) return; visible = true; running = motion; show(0); },
    stop() {
      if (!visible) return;
      visible = running = false;
      clearTimers();
      refreshScene(step, false);
    },
    dispose() { clearTimers(); office.dispose(); },
  };
}
