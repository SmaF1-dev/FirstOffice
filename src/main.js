import { directors, scenarios, countries, growth, national, foreignExample } from './scenarios.js';
import {
  acceptGrant, commitInvestment, finishAnimation, inspectPlan, investmentForecast, launch, newGame,
  nextPeriod, periodOf, resolveEvent, staffCount,
} from './engine.js';
import {
  feasible, investmentLesson, lessonModel, marginAt, samePoint,
} from './optimization.js';
import { exchangeOffers, exchangePoint, forecastValue, startingPlans } from './meeting.js';
import { chooseStageGoal, lastStagePeriod, stageIdOf, stageOf, stageOfferOf, stages } from './stages.js';
import { icon } from './icons.js';
import { makeOffice } from './scene.js';

const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const saveKey = 'first-office-campaign-v1';
const settingsKey = 'first-office-options-v1';
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const fmt = value => number.format(value);
const money = value => `${value < 0 ? '−' : ''}$${fmt(Math.abs(value))}`;
const signed = value => value > 0 ? `+${money(value)}` : money(value);
const amounts = point => `(${point.map(fmt).join('; ')})`;
const directorsById = Object.fromEntries(directors.map(director => [director.id, director]));
const grant = 5000;
const button = (label, action, options = {}) => {
  const { value = '', className = '', glyph = '', disabled = false, pressed } = options;
  return `<button type="button" class="${className}" data-action="${action}" data-value="${value}" ${disabled ? 'disabled' : ''} ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}>${label}${glyph && icon(glyph, 18)}</button>`;
};

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Игровой сеанс продолжает работать в памяти. */ }
}

const saved = read(saveKey);
let game = saved && scenarios[saved.scenario] && directorsById[saved.director] ? saved : null;
let scenarioId = game?.scenario ?? 'studio';
let directorId = game?.director ?? 'lera';
const settings = { sound: false, motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, trained: false, ...read(settingsKey) };
let overlay = '';
let tab = 'development';
const newMeeting = () => ({ point: null, selected: null, pending: null, note: '', changes: [] });
let companyMeeting = newMeeting();
let lessonMeeting = newMeeting();
let exercise = 'simplex';
let shortHours = false;
let lessonBudget = 20;
let horizon = 3;
let lessonHorizon = 3;
let tutorialStep = 0;
let tutorialAnswer = null;
let order = [];
let offerChoice = null;
let workTimer;
let progressTimer;
let forecastCache;
let historyIndex = -1;
const office = makeOffice($('#scene'), $('#board-pin'), $('#office-speech'));
let companyChoices = new Map();
let lessonChoices = new Map();
let restoreFocus = null;
let sound;

const scenario = () => scenarios[scenarioId];
const currentPeriod = () => game ? periodOf(game) : scenario().periods[0];
const horizonLimit = () => Math.min(3, scenario().periods.length - (game?.index ?? 0));
const finalPeriod = () => game.index === scenario().periods.length - 1;
const finalTitle = id => ({ world: 'Международная компания', stable: 'Устойчивая компания', bankrupt: 'Банкротство' })[id];
const runSize = () => game?.current?.plan?.point?.reduce((a, b) => a + b, 0) ?? 0;

function playSound() {
  if (!settings.sound) return;
  sound ??= new Audio(new URL('../assets/confirm.wav', import.meta.url));
  sound.volume = .45;
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

function update(next) {
  if (next === game) return false;
  game = next;
  write(saveKey, next);
  forecastCache = null;
  return true;
}

function render() {
  const current = currentPeriod();
  const phase = game?.phase;
  const ready = !!game && phase !== 'letter';
  const title = scenario().name;
  $('#topbar').innerHTML = `
    <button class="brand" type="button" data-action="home" aria-label="Первый офис, главный экран">
      <span class="brand-icon">${icon('office', 24)}</span><strong>Первый офис</strong>
    </button>
    <nav aria-label="Разделы игры">
      <button type="button" class="${overlay ? '' : 'active'}" data-action="home">${icon('home', 17)}<span>Офис</span></button>
      <button type="button" class="${overlay === 'board' || overlay === 'practice' ? 'active' : ''}" data-action="board">${icon('board', 17)}<span>Доска решений</span></button>
      <button type="button" class="${overlay === 'history' ? 'active' : ''}" data-action="history">${icon('history', 17)}<span>История</span></button>
    </nav>
    <div class="top-tools">
      <button type="button" class="icon-button" data-action="sound" aria-label="Звук" aria-pressed="${settings.sound}" title="Звук">${icon(settings.sound ? 'sound' : 'mute', 18)}</button>
      <div class="cash-pill">${icon('cash', 19)}<span><small>КАССА</small><strong>${money(game?.cash ?? 0)}</strong></span></div>
    </div>`;
  $('#workspace-heading').innerHTML = `
    <div><p class="eyebrow"><span></span>${scenario().kind}</p><h1>${title}</h1></div>
    <p class="workspace-period">${ready ? `${stageOf(game).title} · ход ${game.index % 3 + 1} из 3 · ${current.title}` : 'Начните с гранта в $5 000'}</p>`;
  $('#office').dataset.company = scenarioId;
  $('#office').classList.toggle('closed', game?.result?.id === 'bankrupt');
  $('#office').classList.toggle('connected', game?.result?.id === 'world');
  $('#office-badges').innerHTML = `<span><i></i>${game?.branch ? 'ГОЛОВНОЙ ОФИС' : game?.level >= 2 ? 'РЕГИОНАЛЬНЫЙ ОФИС' : 'ПЕРВЫЙ ОФИС'}</span>`;
  $('#board-pin').innerHTML = `<i>${icon('board', 15)}</i><span>Доска решений</span>${icon('diagonal', 13)}`;
  $('#office-caption').innerHTML = `<span>${icon('office', 15)} ${game?.result?.id === 'bankrupt' ? 'Работа остановлена' : ready ? game.market + ' рынок' : 'Локальный рынок'}</span>
    <span>${phase === 'running' ? '<i class="pulse"></i><strong id="output-count">0</strong> / ' + runSize() + ' работ' : '3D-офис'}</span>`;
  const foreignOffice = game?.result?.id === 'world' ? countries.find(country => country.id === game.branch.id) : null;
  $('#office-outcome').innerHTML = foreignOffice ? `
    <h3>Офисы компании</h3><div class="office-route"><span>${icon('office', 23)}Головной</span><i></i><span>${icon('globe', 23)}${foreignOffice.title}</span></div>
    <p>Международная поставка оплачена</p>` : '';
  const baseline = ready && phase === 'production' ? game.current.work : null;
  const salary = baseline?.salaries ?? current.salaries + (game?.level >= 2 ? growth.salary : 0) + (game?.level >= 3 ? national.salary : 0);
  const rent = baseline?.rent ?? current.rent + (game?.level >= 2 ? growth.rent : 0) + (game?.level >= 3 ? national.rent : 0);
  $('#metrics').innerHTML = [
    { glyph: 'team', title: 'Команда', value: `${ready ? staffCount(game) : 2} сотрудника`, detail: current.roles.map(role => role.title).join(' и ').toLowerCase(), tone: 'sage' },
    { glyph: 'cash', title: 'Обязательные выплаты', value: money(salary + rent), detail: 'зарплаты и аренда', tone: 'sand' },
    { glyph: 'chart', title: 'Текущая задача', value: current.title, detail: `Период ${(game?.index ?? 0) + 1} из 3`, tone: 'lilac' },
  ].map(item => `<article><span class="metric-icon ${item.tone}">${icon(item.glyph, 19)}</span><div><small>${item.title}</small><strong>${item.value}</strong><p>${item.detail}</p></div></article>`).join('');
  $('#control').innerHTML = officeAction(phase);
  $('#footer').innerHTML = `
    <button type="button" class="text-button motion" data-action="motion" aria-pressed="${settings.motion}">Анимация ${settings.motion ? 'вкл.' : 'выкл.'}</button>
    <button type="button" class="text-button" data-action="tutorial">${icon('book', 15)} Обучение</button>
    ${settings.trained ? button('Тренажёр', 'practice', { className: 'text-button' }) : ''}`;
  office({ scenario: scenarioId, director: directorsById[directorId], state: game,
    animated: phase === 'running' && settings.motion, duration: animationDuration() });
}

function officeAction(phase) {
  let action = ['Новая компания', 'setup'];
  if (!settings.trained) action = ['Пройти обучение', 'tutorial'];
  else if (phase === 'letter') action = ['Открыть письмо о гранте', 'letter'];
  else if (phase === 'development') action = game.stageGoal ? ['Выбрать вложение', 'board'] : ['Выбрать цель этапа', 'offers'];
  else if (phase === 'production') action = ['Составить план выпуска', 'board'];
  else if (phase === 'running') action = ['Пропустить анимацию', 'finish'];
  else if (phase === 'event') action = ['Открыть событие', 'event'];
  else if (phase === 'report') action = ['Посмотреть итоги периода', 'report'];
  else if (phase === 'end') action = ['Посмотреть финал', 'final'];
  return button(action[0], action[1], { className: 'primary', glyph: 'arrow' });
}

function portrait(director) {
  return `<span class="portrait ${director.id}" style="--skin:${director.skin};--hair:${director.hair};--shirt:${director.shirt}">
    <i class="portrait-shadow"></i><i class="portrait-body"></i><i class="portrait-neck"></i><i class="portrait-head"></i><i class="portrait-hair"></i><i class="portrait-face"></i>
  </span>`;
}

function controlView() {
  const phase = game?.phase;
  if (!phase) {
    return `
      <div class="control-head"><span class="control-symbol">${icon('flag', 19)}</span><span>НОВАЯ КОМПАНИЯ</span></div>
      <div class="control-content"><h2>Откройте свой<br>первый офис</h2><p class="control-intro">Выберите директора и идею стартапа. На запуск выделят ${money(grant)}.</p>
        <h3>Директор</h3><div class="directors">${directors.map(director => button(
          `${portrait(director)}<span class="director-label">${director.name}</span><span class="choice-dot"></span>`, 'director',
          { value: director.id, pressed: directorId === director.id, className: 'director' })).join('')}</div>
        <h3>Стартап</h3><div class="companies">${Object.values(scenarios).map(item => button(
          `<span class="company-symbol">${icon(item.icon, 18)}</span><span><strong>${item.name}</strong><small>${item.kind}</small></span><i class="choice-dot"></i>`,
          'scenario', { value: item.id, pressed: scenarioId === item.id, className: 'company' })).join('')}</div>
        <p class="startup-tradeoff">${scenario().tradeoff}</p>
      </div>
      <div class="control-foot">${button('Открыть письмо о гранте', 'start', { className: 'primary', glyph: 'arrow' })}</div>`;
  }
  if (phase === 'letter') {
    return phaseCard('Письмо о гранте', 'ГРАНТ ОДОБРЕН', 'mail',
      `<p>${directorsById[directorId].name}, ваша идея «${scenario().name}» получила стартовое финансирование.</p>
      <div class="grant-value"><small>К ЗАЧИСЛЕНИЮ</small><strong>${money(grant)}</strong></div><p>${scenario().objective}</p><p class="note">${scenario().tradeoff}</p>`,
      button('Получить грант', 'grant', { className: 'primary', glyph: 'arrow' }));
  }
  if (phase === 'end') {
    const result = game.result;
    const site = countries.find(item => item.id === game.branch?.id);
    const description = result.id === 'bankrupt'
      ? `Не проведён платёж «${result.obligation}». В кассе ${money(result.cash)}. Не хватает ${money(result.shortfall)}.`
      : result.id === 'world'
        ? `Филиал в стране «${site.title}» получил первую оплату. Компания рассчиталась по обязательствам.`
        : `«${scenario().name}» работает на внутреннем рынке. Для международного финала нужны филиал и первая оплаченная поставка.`;
    return phaseCard(finalTitle(result.id), 'ИТОГ КАМПАНИИ', result.id === 'world' ? 'globe' : 'flag',
      `<p>${description}</p><div class="grant-value"><small>ИТОГОВАЯ КАССА</small><strong>${money(game.cash)}</strong><p>${signed(game.cash - grant)} к стартовому гранту</p></div>
      <dl class="facts"><dt>Закрытые поставки</dt><dd>${game.delivery}</dd><dt>Команда</dt><dd>${staffCount(game)}</dd>
      ${site ? `<dt>Филиал</dt><dd>${site.title}</dd>` : ''}</dl>
      ${game.history.slice(-2).map(item => `<p class="note">${item.investment}. Выпуск ${amounts(item.plan.point)}. Касса изменилась на ${signed(item.cash - item.opening)}.</p>`).join('')}`,
      `${button('История компании', 'history', { className: 'secondary', glyph: 'history' })}${button('Новая компания', 'restart', { className: 'primary', glyph: 'arrow' })}`);
  }
  if (phase === 'running') {
    return phaseCard('Команда работает', 'ВЫПУСК ЗАПУЩЕН', 'play',
      `<p>${currentPeriod().title}. Объём производства: ${runSize()}.</p><progress id="progress" max="${Math.max(runSize(), 1)}" value="0"></progress>
      <p class="note">Закупка, выручка и налог уже в журнале. После выпуска откроется итог периода.</p>`,
      button('Пропустить анимацию', 'finish', { className: 'primary', glyph: 'arrow' }));
  }
  if (phase === 'event') {
    return phaseCard(game.current.event.title, 'СОБЫТИЕ ПЕРИОДА', 'flag',
      `<p>${game.current.event.detail}</p>`, button('Открыть событие', 'event', { className: 'primary', glyph: 'arrow' }));
  }
  if (phase === 'report') {
    const report = game.history.at(-1);
    return phaseCard('Период завершён', `ПЕРИОД ${game.index + 1}`, 'check',
      `<p>${report.title}</p><div class="grant-value"><small>ИЗМЕНЕНИЕ КАССЫ</small><strong>${signed(report.cash - report.opening)}</strong></div>
      <dl class="facts"><dt>Выручка</dt><dd>${money(report.plan.sales + report.plan.foreign)}</dd><dt>Чистая прибыль</dt><dd>${signed(report.profit)}</dd>
      <dt>До поступления выручки</dt><dd>${money(report.plan.cashBeforeSales)}</dd></dl>${report.event ? `<p class="note">${report.event.text}</p>` : ''}`,
      `${button('Подробный отчёт', 'history', { className: 'secondary', glyph: 'history' })}${button(game.index === 2 ? 'Посмотреть финал' : 'Следующий период', 'next', { className: 'primary', glyph: 'arrow' })}`);
  }
  return phaseCard(currentPeriod().title, `ПЕРИОД ${game.index + 1} / 3`, phase === 'development' ? 'chart' : 'board',
    `<p>${currentPeriod().brief}</p>
    <div class="next-action"><small>СЛЕДУЮЩИЙ ШАГ</small><strong>${phase === 'development' ? 'Выбрать вложение' : 'Составить план выпуска'}</strong>
    <p>${phase === 'development' ? 'Сравните остаток кассы на разных горизонтах.' : 'Распределите часы между двумя видами работ.'}</p></div>
    <dl class="facts"><dt>${phase === 'development' ? 'Доступно до выплат' : 'Доступно на закупки'}</dt><dd>${money(game.cash)}</dd>
    <dt>${scenario().resource} в запасе</dt><dd>0</dd></dl>
    <p class="note">${game.level === 1 ? `Регион откроется после ${growth.minimum} поставок. Выполнено ${game.delivery}.`
      : game.branch ? (game.internationalPaid ? 'Первая зарубежная поставка оплачена.' : 'Международный финал откроет первая зарубежная оплата.')
        : `Для зарубежного офиса нужны региональная команда, четыре пакета продукта (${game.product}/4) и третий период.`}</p>`,
    button('Открыть доску', 'board', { className: 'primary', glyph: 'arrow' }));
}

function phaseCard(title, label, glyph, content, footer) {
  return `<div class="control-head"><span class="control-symbol">${icon(glyph, 19)}</span><span>${label}</span></div>
    <div class="control-content phase"><h2>${title}</h2>${content}</div><div class="control-foot">${footer}</div>`;
}

function modal(title, subtitle, content, foot = '') {
  return `<header class="dialog-head"><div><p class="eyebrow"><span></span>${subtitle}</p><h2 id="dialog-title">${title}</h2></div>
    <button class="icon-button" type="button" data-action="close" aria-label="Закрыть">${icon('close', 23)}</button></header>
    <div class="dialog-body">${content}</div>${foot ? `<footer class="dialog-foot">${foot}</footer>` : ''}`;
}

function showOverlay(name) {
  if (!dialog.open) restoreFocus = document.activeElement;
  overlay = name;
  renderOverlay();
  if (!dialog.open) dialog.showModal();
  syncNav();
}

function closeOverlay() {
  if (dialog.open) dialog.close();
  overlay = '';
  syncNav();
  if (restoreFocus?.isConnected) restoreFocus.focus();
}

function syncNav() {
  for (const element of document.querySelectorAll('nav button')) {
    const action = element.dataset.action;
    const selected = action === 'home' ? !overlay : action === 'board' ? ['board', 'practice'].includes(overlay) : overlay === 'history';
    element.classList.toggle('active', selected);
    if (selected) element.setAttribute('aria-current', 'page');
    else element.removeAttribute('aria-current');
  }
}

function renderOverlay() {
  const focus = document.activeElement;
  const focused = dialog.contains(focus) ? focus.dataset : null;
  const sameView = dialog.dataset.view === overlay;
  const scroll = sameView ? $('.dialog-body')?.scrollTop ?? 0 : 0;
  const openPanels = sameView ? [...dialog.querySelectorAll('details[data-panel][open]')].map(panel => panel.dataset.panel) : [];
  dialog.dataset.view = overlay;
  if (overlay === 'board') renderBoard();
  if (overlay === 'offers') renderOffers();
  if (overlay === 'practice') renderPractice();
  if (overlay === 'history' || overlay === 'report') renderHistory();
  if (overlay === 'event') renderEvent();
  if (overlay === 'tutorial') renderTutorial();
  if (['setup', 'letter', 'final'].includes(overlay)) {
    dialog.innerHTML = controlView()
      .replace('class="control-head"', 'class="control-head overlay-heading"')
      .replace('<div class="control-head overlay-heading">', `<div class="control-head overlay-heading"><button type="button" class="icon-button floating-close" data-action="close" aria-label="Закрыть">${icon('close', 20)}</button>`)
      .replace('<h2>', '<h2 id="dialog-title">');
  }
  if (overlay === 'restart') {
    dialog.innerHTML = modal('Начать заново?', 'НОВАЯ КОМПАНИЯ', '<p>Текущее прохождение будет заменено после подтверждения.</p>',
      `${button('Отмена', 'close', { className: 'secondary' })}${button('Начать новую игру', 'reset-campaign', { className: 'primary', glyph: 'arrow' })}`);
  }
  if ($('.dialog-body')) $('.dialog-body').scrollTop = scroll;
  for (const panel of dialog.querySelectorAll('details[data-panel]')) panel.open = openPanels.includes(panel.dataset.panel);
  if (focused?.action) {
    const replacement = [...dialog.querySelectorAll('[data-action]')].find(element =>
      element.dataset.action === focused.action && element.dataset.value === focused.value && !element.disabled);
    replacement?.focus({ preventScroll: true });
  }
}

function renderBoard() {
  if (game.phase === 'production') tab = 'production';
  if (game.phase === 'development') tab = 'development';
  const tabs = `<div class="board-tabs">${button('Развитие', 'development-tab', { pressed: tab === 'development', disabled: game.phase === 'production' })}
    ${button('Выпуск', 'production-tab', { pressed: tab === 'production', disabled: game.phase === 'development' })}
    ${button('Тренажёр', 'practice', { glyph: 'book', className: 'practice-tab' })}</div>`;
  if (tab === 'production') {
    const { work } = game.current;
    const plan = inspectPlan(work, companyMeeting.point ?? [0, 0]);
    dialog.innerHTML = modal('Планёрка команды', `${stageOf(game).title.toUpperCase()} · ХОД ${game.index % 3 + 1} ИЗ 3`, tabs + productionView(work, plan),
      `<p class="foot-note ${plan.valid ? '' : 'warning'}">${plan.valid ? 'Клиенты оплатят выпуск после закупки и работы команды.' : planProblem(work, plan)}</p>
      ${button('Утвердить план и запустить', 'launch', { className: 'primary', glyph: 'play', disabled: !companyMeeting.point || !plan.valid })}`);
    return;
  }
  if (!forecastCache || forecastCache.horizon !== horizon) {
    forecastCache = { horizon, root: investmentForecast(game, horizon) };
  }
  const root = forecastCache.root;
  const selected = root.branches.find(branch => companyChoices.get('') === branch.action.id);
  const canApprove = selected && (!selected.outcome.work.overdue || selected.action.id === 'hold');
  dialog.innerHTML = modal('Развитие компании', `ДОСКА РЕШЕНИЙ · ПЕРИОД ${game.index + 1}`,
    tabs + (stageOfferOf(game) ? `<p class="stage-brief"><strong>${stageOfferOf(game).title}.</strong> ${currentPeriod().brief}</p>` : '') +
    treeView(root, companyChoices, false), `<p class="foot-note">${selected
      ? `Сегодня: ${selected.action.title}.${selected.outcome.work.overdue ? ' Денег на обязательный платёж не хватает.' : ''}`
      : 'Отметьте одну из веток первого ряда. Утверждается только решение на текущий период.'}</p>
      ${button(selected?.outcome.work.overdue && canApprove ? 'Перейти к расчёту долга' : 'Утвердить решение', 'approve', {
        className: 'primary', glyph: 'arrow', disabled: !canApprove,
      })}`);
}

function renderOffers() {
  const stage = stageOf(game);
  const titles = currentPeriod().jobs.map(job => job.title);
  const content = `<p class="stage-brief">Выберите, чем хотите закончить этот этап. На следующих планёрках команда будет держать цель перед глазами.</p>
    <div class="stage-offers">${stageForecasts(game).map(({ offer, near, ahead }) => {
      const entryFee = stages[offer.next]?.entryFee;
      const target = offer.job === 0 ? 'работ своего продукта' : 'клиентских работ';
      return `<article><h3>${offer.title}</h3><p>До конца этапа сдать ${offer.minimum} ${target}. В эту смену это «${titles[offer.job]}».</p>
        <p>Премия за цель ${money(offer.bonus)}.${entryFee ? ` Для продолжения нужно оплатить ${money(entryFee)} до выручки.` : ''}</p>
        <dl class="facts"><dt>В кассе после этапа</dt><dd>${near === null ? 'Не хватает резерва' : money(near)}</dd>
        ${offer.next ? `<dt>После первого хода дальше</dt><dd>${ahead === null ? 'Не хватает резерва' : money(ahead)}</dd>` : ''}</dl>
        ${button('Взять эту цель', 'stage-goal', { value: offer.id, className: 'secondary', glyph: 'arrow' })}</article>`;
    }).join('')}</div>
    <p class="note">Прогноз разворачивает ходы до конца и возвращает лучший доступный остаток. Он учитывает расходы и выбранную цель. Событие может изменить результат.</p>`;
  dialog.innerHTML = modal(`Этап «${stage.title}»`, 'ПРЕДЛОЖЕНИЯ НА СТОЛЕ', content);
}

function stageForecasts(state) {
  const remaining = 3 - state.index % 3;
  return stageOf(state).offers.map(offer => {
    const choice = chooseStageGoal(state, offer.id);
    const near = investmentForecast(choice, remaining);
    const future = offer.next ? investmentForecast(choice, remaining + 1) : near;
    const continuation = [];
    let node = future;
    while (node.remaining && node.value !== null) {
      const branch = node.branches.find(candidate => candidate.value === node.value);
      continuation.unshift({ action: branch.action.title, cash: branch.child.state.cash });
      node = branch.child;
    }
    return { offer, near: near.value, ahead: future.value, continuation };
  });
}

function treeView(root, choices, study) {
  const first = root.state.index + 1;
  const end = first + root.remaining - 1;
  const currency = study ? value => `${fmt(value)} мон.` : money;
  const selected = root.branches.find(branch => choices.get('') === branch.action.id);
  const chosenValue = selected ? forecastValue(selected, choices, selected.action.id) : null;
  return `
    <div class="tree-guide"><h3>До какого периода считать деньги?</h3>
      <div class="segmented horizon-options" aria-label="До какого периода считать деньги">
      ${Array.from({ length: study ? 3 : horizonLimit() }, (_, i) => button(`За ${i + 1} ${i ? 'хода' : 'ход'}`, 'horizon',
        { value: i + 1, pressed: root.remaining === i + 1 })).join('')}</div>
      <p>Каждый следующий уровень показывает, что можно сделать после выбора выше. Выберите продолжение, чтобы увидеть, как изменится итог. Там, где вы ничего не выбрали, берётся самый выгодный вариант.</p></div>
    <div class="decision-root"><div><span>НАЧАЛО ПЕРИОДА ${first}</span><strong>В кассе ${currency(root.state.cash)}</strong></div>
      <p>Сравниваем остаток ${study ? `к концу периода ${end}` : `через ${root.remaining} ${root.remaining === 1 ? 'ход' : 'хода'}`}.${study && root.remaining === 1 ? ' Затем переключитесь на период 3 и сравните результаты.' : ''}</p>
    </div>
    ${selected ? `<p class="tree-summary" role="status">${selected.action.title} · ${chosenValue === null ? 'денег не хватит к концу прогноза'
      : `на выбранный срок в кассе ${currency(chosenValue)}`}.</p>` : ''}
    <ul class="decision-forest">${root.branches.map(branch => branchCard(branch, root, choices, '', end, currency, study, false)).join('')}</ul>
    <div class="board-tools">
      ${!study ? button('Зарубежные рынки', 'markets', { className: 'text-button' }) : ''}</div>
    ${study ? '<p class="note">Принцип Беллмана: посмотрите на последние карточки, сравните остатки и двигайтесь вверх к первому решению. Срок меняет ответ.</p>' : ''}`;
}

function branchCard(branch, node, choices, parent, end, currency, study, parentChosen) {
  const { action, outcome, child } = branch;
  const path = parent ? `${parent}/${action.id}` : action.id;
  const chosen = choices.get(parent) === action.id;
  const active = chosen && (!parent || parentChosen);
  const value = forecastValue(branch, choices, path);
  const work = outcome.work;
  const delta = work && action.id === 'upgrade' ? `Больше рабочих часов. Расходники дешевле на ${money(action.saving)} за пакет.`
    : action.id === 'expand' ? `В команде станет на одного человека больше. Выплаты вырастут на ${money(growth.salary + growth.rent)} за период.`
      : action.country ? `Первая оплата ${action.delay ? 'через период' : 'в этом периоде'} после ${action.requirement} пакетов.` : '';
  const unavailable = study ? !child : !!work?.overdue && (parent || action.id !== 'hold');
  const current = child
    ? `После работы: ${currency(child.state.cash)}.${study ? ` Работа приносит ${currency(outcome.income)} за период.` : ''}`
    : work?.overdue
      ? `На платёж «${work.overdue.title}» не хватает ${money(work.shortfall)}. Выручка поступит после работы.`
      : study ? `В кассе ${currency(node.state.cash)}, а покупка стоит ${currency(action.price)}.` : 'После выплат денег на счёте не останется.';
  return `<li class="decision-branch"><article class="branch ${chosen ? 'chosen' : ''} ${active ? 'chosen-route' : ''}">
    <span class="decision-period">${study ? `Период ${node.state.index + 1}` : `${stageOf(node.state).title} · ход ${node.state.index % 3 + 1}`} · до платежей ${currency(node.state.cash)}</span>
    <h4>${action.title}</h4>
    <p>${action.price ? `Списывается ${currency(action.price)}.` : 'Расходов на вложение нет.'} ${delta}</p>
    <p>${current}</p>
    <div class="branch-result"><span>${study ? `Конец периода ${end}` : 'К концу прогноза'}</span><strong>${value === null ? 'Не хватает денег' : currency(value)}</strong></div>
    ${button(chosen ? 'Выбрано' : parent ? 'Выбрать продолжение' : 'Выбрать сейчас', 'pick-branch', {
      value: path, pressed: chosen, className: 'small-button', disabled: !!unavailable,
    })}
    </article>
    ${child?.remaining ? `<ul class="decision-children">${child.branches.map(item => branchCard(item, child, choices, path, end, currency, study, active)).join('')}</ul>` : ''}
    </li>`;
}

function describePlan(titles, at) {
  return titles.map((title, i) => `${title}: ${fmt(at[i])}`).join(' · ');
}

const limitTitle = title => title.replace('Спрос · ', 'Спрос на ').toLowerCase();
const describeExchange = (titles, step) => step.map((amount, i) => amount
  ? `${amount > 0 ? 'Взять' : 'Снять'} «${titles[i]}» × ${Math.abs(amount)}`
  : '').filter(Boolean).join(' · ');

function meetingPanel(model, titles, state, preview, unit) {
  if (!state.point) {
    const names = ['Сначала свой продукт', 'Сначала клиентские заказы', 'Собрать с нуля'];
    return `<section class="meeting"><h3>Команда принесла два черновика</h3>
      <p>Возьмите один на планёрку. Закупки и оплата начнутся после утверждения.</p>
      <div class="meeting-drafts">${startingPlans(model).map((point, i) => button(
        `<strong>${names[i]}</strong><span>${i === 2 ? 'Разложите задачи сами' : describePlan(titles, point)}</span><b>${unit(preview(point))}</b>`,
        'meeting-draft', { value: i, className: 'meeting-card' })).join('')}</div></section>`;
  }
  const offers = state.pending ? [state.pending] : exchangeOffers(model, state.point);
  const selected = offers[state.selected];
  const counts = selected ? [...new Set([1, 2, 3, selected.count, selected.count + 1])].sort((a, b) => a - b) : [];
  const offerCount = selected ? (selected.count < 3 ? counts.filter(count => count <= selected.count + 1) : counts) : [];
  return `<section class="meeting">
    <div class="meeting-heading"><div><h3>Задачи на столе</h3>
    <p>Команда предлагает обмены. Сравните, что получится, если освободить часы под другую работу.</p></div>
    ${button('Сменить черновик', 'meeting-reset', { className: 'text-button' })}</div>
    <div class="meeting-queue">${titles.map((title, i) => `<article>
      <span class="task-count">${state.point[i]}</span><strong>${title}</strong>
      <div class="task-papers" aria-hidden="true">${Array.from({ length: state.point[i] }, () => '<i></i>').join('')}</div></article>`).join('')}</div>
    <div class="meeting-offers">${offers.map((offer, i) => button(
      `<span>Предложение команды</span><strong>${describeExchange(titles, offer.step)}</strong>
      <span>${offer.staysWithin.id === 'x0' || offer.staysWithin.id === 'y0' ? 'Задействовать свободные часы' : `Проверим, хватит ли ресурсов при таком обмене.`}</span>`,
      'meeting-proposal', { value: i, pressed: state.selected === i, className: 'meeting-card' })).join('')}</div>
    ${selected ? `<div class="meeting-rounds"><strong>Сколько раз провести этот обмен?</strong>
      <span>${model.limits.filter(limit => /^role|^cash/.test(limit.id)).map(limit => {
        const used = limit.a[0] * state.point[0] + limit.a[1] * state.point[1];
        const change = limit.a[0] * selected.step[0] + limit.a[1] * selected.step[1];
        const format = limit.id === 'cash' ? unit : amount => fmt(amount) + ' ч';
        return `${limit.title}: свободно ${format(limit.max - used)}${change > 0 ? `, на обмен нужно ${format(change)}` : ''}`;
      }).join(' · ')}</span>
      <div>${offerCount.map(count => button(`× ${count}`, 'meeting-exchange', { value: count, className: 'secondary small-button' })).join('')}</div></div>`
      : offers.length ? '' : '<p class="note">На этом плане нет следующего выгодного обмена по обычным ценам. Можно утвердить его или вручную перераспределить задачи под договор.</p>'}
    ${state.note ? `<p class="feedback" role="status">${state.note}</p>` : ''}
    <details class="meeting-manual" data-panel="task-cards"><summary>Разложить отдельные задачи</summary>
      <div class="board-tools">${titles.flatMap((title, i) => [-1, 1].map(delta => {
        const point = state.point.map((value, index) => value + (index === i ? delta : 0));
        return button(`${delta < 0 ? 'Снять' : 'Взять'} «${title}»`, 'meeting-card', {
          value: `${i}:${delta}`, className: 'small-button', disabled: !feasible(model, point),
        });
      })).join('')}</div></details></section>`;
}

function planProblem(work, plan) {
  if (plan.point.some(amount => !Number.isInteger(amount))) return 'Пакеты выполняются целиком. Выберите целые количества ползунками или кнопками.';
  const [limit] = plan.violated;
  if (limit?.id.startsWith('role')) {
    const index = Number(limit.id.slice(4));
    return `На «${limit.title.toLowerCase()}» нужно ${fmt(plan.usage[index])} ч, а есть ${fmt(limit.max)} ч. Уменьшите количество одной из работ.`;
  }
  if (limit?.id === 'cash') return `Закупка стоит ${money(plan.consumables)}, а после обязательных платежей доступно ${money(work.available)}. Уменьшите объём до запуска.`;
  if (limit?.id.startsWith('demand')) return `Столько пакетов не купят. Для работы «${work.jobs[Number(limit.id.slice(6))].title}» максимум ${limit.max}.`;
  return 'Проверьте количество работ и доступные ресурсы.';
}

function productionView(work, plan) {
  const titles = work.jobs.map(job => job.title);
  return `<div class="production">
    ${work.goal ? `<p class="stage-brief"><strong>${work.goal.title}.</strong> ${work.goal.left
      ? `До конца этапа осталось сдать ${work.goal.left} ед. работы «${titles[work.goal.job]}» за ${work.goal.periods} ${work.goal.periods === 1 ? 'ход' : 'хода'}.`
      : 'Цель выполнена, премия поступит в конце этапа.'}</p>` : ''}
    ${work.contract ? `<p class="feedback">Сегодня срок договора «${work.contract.title}». Нужно ${work.contract.minimum} ед. «${titles[work.contract.job]}». При срыве списывается ${money(work.contract.penalty)}.</p>` : ''}
    ${work.shift ? `<p class="note">Часы сегодня учитывают решение «${work.shift.title}».</p>` : ''}
    ${work.period.bonus ? `<p class="note">Доплата ${money(work.period.bonus.amount)} за ${work.period.bonus.minimum} ед. «${titles[work.period.bonus.job]}».</p>` : ''}
    ${work.foreign ? `<p class="note">Зарубежный заказ оплачивает ${money(work.foreign.price)} за выпуск от ${work.foreign.requirement} ед. «${titles[0]}».</p>` : ''}
    <div class="plan-totals">${[
      ['Выручка и доплаты', money(plan.sales + plan.foreign + (plan.bonus ?? 0) + (plan.goalReward ?? 0) + Math.max(0, plan.commission ?? 0))],
      ['Прибыль', signed(plan.profit)], ['Касса до продаж', money(plan.cashBeforeSales)], ['Касса после работы', money(plan.cash)],
    ].map(([label, amount]) => `<div><small>${label}</small><strong>${amount}</strong></div>`).join('')}</div>
    ${meetingPanel(work.model, titles, companyMeeting, point => inspectPlan(work, point).cash, money)}
    <details class="meeting-resources" data-panel="resources"><summary>Часы команды и стоимость работ</summary>
      <div class="meters">${work.roles.map((role, i) => meter(role.title, plan.usage[i], role.capacity, 'ч')).join('')}
      ${meter('Закупка', plan.consumables, work.available, '$')}</div>
      ${work.jobs.map(job => `<p class="note">${job.title} · оплачивают ${money(job.price)} · расходники ${money(job.cost)} · спрос до ${job.demand}</p>`).join('')}
    </details></div>`;
}

function meter(title, used, max, unit) {
  return `<div class="meter ${used > max ? 'over' : ''}"><span>${title}</span><strong>${fmt(used)} / ${fmt(max)} ${unit}</strong>
    <div class="bar"><i style="width:${max ? Math.min(100, 100 * used / max) : Number(used > 0) * 100}%"></i></div></div>`;
}

function renderTutorial() {
  const pages = [
    {
      title: 'Как работает ваш офис',
      intro: 'У вас есть деньги в кассе и рабочие часы команды. В каждом периоде вы решаете, что купить и какие заказы принять.',
      content: `<ol class="tutorial-flow">
        <li><strong>Сначала заплатите</strong><span>Отложите деньги на зарплату и аренду. Закупки тоже оплачиваются заранее.</span></li>
        <li><strong>Выберите работу</strong><span>У каждой задачи есть цена и время выполнения. Команда возьмёт столько, сколько успеет.</span></li>
        <li><strong>Получите выручку</strong><span>Клиент платит после сдачи. Деньги, которые остались, переходят в следующий период.</span></li></ol>`,
    },
    {
      title: 'Что закончится первым?',
      intro: 'Один клиентский заказ занимает 1 час разработки и 2 часа тестирования. У вас есть 10 часов разработки и 8 часов тестирования.',
      content: `<div class="tutorial-calcs"><div><span>Разработка</span><strong>10 ÷ 1 = 10 заказов</strong></div>
        <div><span>Тестирование</span><strong>8 ÷ 2 = 4 заказа</strong></div></div>`,
      question: 'Сколько заказов команда сможет целиком закончить?',
      options: [{ id: '4', title: 'Четыре заказа' }, { id: '10', title: 'Десять заказов' }],
      correct: '4',
      why: 'Для каждого заказа нужны оба ресурса. Тестирование закончится после четвёртого заказа. На планёрке можно освободить эти часы, сняв часть заказов.',
      retry: 'На десять заказов понадобилось бы 20 часов тестирования, а у команды только 8. Разделите 8 на 2.',
    },
    {
      title: 'Больше сейчас или больше потом?',
      intro: 'Есть 20 монет. Без покупки работа приносит 5 монет за период. Оборудование стоит 14 монет и поднимает доход до 12 за период, включая текущий.',
      content: `<div class="tutorial-calcs"><div><span>Сохранить резерв</span><strong>25 после первого → 35 после третьего</strong></div>
        <div><span>Купить оборудование</span><strong>18 после первого → 42 после третьего</strong></div></div>`,
      question: 'Какой выбор оставит больше денег к концу третьего периода?',
      options: [{ id: 'hold', title: 'Сохранить резерв' }, { id: 'buy', title: 'Купить оборудование' }],
      correct: 'buy',
      why: 'К третьему периоду 42 больше 35. Если бы игра закончилась после первого, выиграл бы резерв: 25 больше 18. Сравнивать нужно остаток к выбранному сроку. Это принцип Беллмана.',
      retry: 'Резерв даёт больше денег в первом периоде. Теперь посмотрите на правые числа: какой результат к третьему периоду больше?',
    },
    {
      title: 'Теперь вы директор',
      intro: 'В «Развитии» выберите срок и сравните ветки. Вы можете оставить резерв или выбрать другой доступный вариант, даже если он принесёт меньше денег.',
      content: `<div class="tutorial-recap"><p><strong>На планёрке</strong> выберите черновик, примерьте обмен задач и проверьте, хватит ли часов. Любой допустимый план можно утвердить.</p>
        <p><strong>По ходу игры</strong> к этому уроку можно вернуться кнопкой «Обучение». В тренажёре можно менять часы и пробовать другие решения.</p></div>`,
    },
  ];
  const page = pages[tutorialStep];
  const completed = tutorialStep === pages.length - 1;
  const correct = tutorialAnswer === page.correct;
  dialog.innerHTML = modal(page.title, `ОБУЧЕНИЕ · ${tutorialStep + 1} ИЗ ${pages.length}`,
    `<p class="tutorial-intro">${page.intro}</p>${page.content}
    ${page.question ? `<h3 class="tutorial-question">${page.question}</h3>
    <div class="tutorial-options">${page.options.map(option => button(option.title, 'tutorial-answer', {
      value: option.id, className: 'secondary', pressed: tutorialAnswer === option.id,
    })).join('')}</div>` : ''}
    ${tutorialAnswer ? `<p class="feedback ${correct ? '' : 'warning'}" role="status">${correct ? page.why : page.retry}</p>` : ''}`,
    `${tutorialStep ? button('Назад', 'tutorial-back', { className: 'secondary' }) : ''}
    ${button(completed ? (game ? 'Вернуться к игре' : 'Выбрать директора') : 'Дальше', completed ? 'tutorial-complete' : 'tutorial-next',
      { className: 'primary', glyph: 'arrow', disabled: !!page.question && !correct })}`);
}

function renderPractice() {
  const tabs = `<div class="board-tabs">${[['simplex', 'Симплекс'], ['bellman', 'Беллман'], ['markets', 'Рынки']].map(([value, name]) =>
    button(name, 'exercise', { value, pressed: exercise === value })).join('')}${game && ['production', 'development'].includes(game.phase)
      ? button('К кампании', 'board', { className: 'practice-tab', glyph: 'arrow' }) : ''}</div>`;
  let content = '';
  if (exercise === 'simplex') {
    const model = lessonModel(shortHours ? 3 : 10);
    content = `<div class="board-toolbar"><div><h3>Контент и заказы</h3><p>Пакет контента приносит 4 монеты после расходов и занимает 2 ч разработки и 1 ч тестирования. Заказ приносит 5 монет и требует 1 ч разработки и 2 ч тестирования.</p>
      <p><strong>В наличии:</strong> ${shortHours ? 3 : 10} ч разработки и 8 ч тестирования.</p></div>
      ${button(shortHours ? 'Исходные часы' : 'Сократить разработку', 'short-hours', { className: 'secondary small-button' })}</div>
      ${meetingPanel(model, ['Пакет контента', 'Клиентский заказ'], lessonMeeting, point => marginAt(model, point), value => `${fmt(value)} мон.`)}`;
  }
  if (exercise === 'bellman') {
    content = `<div class="board-tools practice-options"><span>Исходная касса</span>${[10, 20].map(value =>
      button(`${value} мон.`, 'lesson-budget', { value, pressed: lessonBudget === value, className: 'small-button' })).join('')}</div>
      ${treeView(investmentLesson(lessonHorizon, lessonBudget), lessonChoices, true)}`;
  }
  if (exercise === 'markets') {
    content = `<p>Внутренний рынок приносит $2 000 за период. Сингапур требует $1 000 обслуживания в период запуска и приносит $6 200 в каждом следующем.</p>
      <div class="market-grid">${[5000, 15000].map(cash => `<section><h3>Старт ${money(cash)}</h3><table><thead><tr><th>Рынок</th><th>Запуск</th><th>2 пер.</th><th>4 пер.</th></tr></thead><tbody>
      ${foreignExample(cash, 2).map((item, i) => {
        const long = foreignExample(cash, 4)[i];
        return `<tr><th>${item.title}</th><td>${money(item.price)}</td><td>${item.cash === null ? 'Недоступно' : money(item.cash)}</td><td>${long.cash === null ? 'Недоступно' : money(long.cash)}</td></tr>`;
      }).join('')}</tbody></table></section>`).join('')}</div>`;
  }
  dialog.innerHTML = modal('Тренажёр директора', 'ДОСКА РЕШЕНИЙ', tabs + content);
}

function renderHistory() {
  const reports = game?.history ?? [];
  const active = historyIndex < 0 ? reports.length - 1 : historyIndex;
  const item = reports[active];
  const tabs = reports.length ? `<div class="board-tabs">${reports.map((report, i) =>
    button(`Период ${i + 1}`, 'history-period', { value: i, pressed: active === i })).join('')}</div>` : '';
  const content = item ? `
    <div class="board-toolbar"><div><h3>${item.title}</h3><p>План ${amounts(item.plan.point)} · ${item.investment}</p></div>
    <div class="history-cash"><small>Остаток кассы</small><strong>${money(item.cash)}</strong></div></div>
    <div class="history-grid"><table><thead><tr><th>Денежный журнал</th><th>Сумма</th></tr></thead><tbody>
    <tr><th>Касса на начало</th><td>${money(item.opening)}</td></tr>${item.entries.map(entry => `<tr><th>${entry.title}</th><td>${signed(entry.amount)}</td></tr>`).join('')}
    <tr><th>Изменение кассы</th><td>${signed(item.cash - item.opening)}</td></tr></tbody></table>
    <div class="history-detail"><h3>Разбор выпуска</h3><dl class="facts"><dt>Прибыль</dt><dd>${signed(item.profit)}</dd><dt>Касса до продаж</dt><dd>${money(item.plan.cashBeforeSales)}</dd>
    <dt>Разница с лучшим планом</dt><dd>${money(item.opportunity)}</dd></dl>
    ${item.roles.map((role, i) => meter(role.title, item.plan.usage[i], role.capacity, 'ч')).join('')}
    <p class="note">${item.roles.filter((role, i) => item.plan.usage[i] === role.capacity).map(role => role.title).join(', ') || 'Часы остались в резерве'}.</p>
    ${item.event ? `<p class="note">${item.event.text}</p>` : ''}</div></div>`
    : `<div class="empty-state">${icon('history', 38)}<h3>${game?.ledger?.length ? 'Грант зачислен' : 'Журнал пока пуст'}</h3><p>${game?.ledger?.length ? `Первый платёж: ${money(grant)}. Подробный отчёт появится после расчёта периода.` : 'Первое поступление появится после получения гранта.'}</p></div>`;
  const report = overlay === 'report';
  const stageEnd = report && lastStagePeriod(game);
  const evidence = item?.meeting?.length ? `<details class="meeting-proof"><summary>Показать расчёт планёрки</summary>
    <ol>${item.meeting.map(move => `<li><strong>${move.vertex ? 'Симплекс: переход к соседней вершине' : 'Обмен целых задач по границе'}</strong>.
      ${describeExchange(item.jobs.map(job => job.title), move.step)}, повторов ${move.count}. План ${amounts(move.before)} → ${amounts(move.after)}.
      Предел шага: ${move.limits.map(limitTitle).join(', ')}. Изменение маржи ${signed(move.margin)}.</li>`).join('')}</ol></details>` : '';
  const route = stageEnd ? routeReview(nextPeriod(game)) : overlay === 'history' && game?.stageHistory?.length ? routeReview(game) : '';
  dialog.innerHTML = modal(stageEnd ? `Итоги этапа «${stageOf(game).title}»` : report ? `Итоги хода ${game.index % 3 + 1}` : 'История компании',
    'ОТЧЁТ', route + tabs + content + evidence,
    report ? button(finalPeriod() ? 'Посмотреть финал' : stageEnd ? 'Перейти дальше' : 'Следующий ход', 'next', { className: 'primary', glyph: 'arrow' }) : '');
}

function routeReview(state) {
  const walked = state.stageHistory ?? [];
  const actual = walked.at(-1);
  const coordinates = {
    university: [10, 50], city: [34, 27], region: [34, 76], country: [57, 50],
    domestic: [85, 18], europe: [85, 50], asia: [85, 82],
  };
  const routes = Object.entries(stages).flatMap(([from, stage]) =>
    [...new Set(stage.offers.map(offer => offer.next).filter(Boolean))].map(to => ({
      from, to, visited: walked.some(step => step.stage === from && step.destination === to),
    }))).sort((a, b) => Number(a.visited) - Number(b.visited));
  const value = amount => amount === null ? 'Нет доступного продолжения' : money(amount);
  return `<section class="route-review"><h3>Маршрут компании</h3>
    ${actual ? `<p>${stages[actual.stage].title} · ${actual.goal ? `${actual.goal}. ${actual.reached ? 'Цель выполнена' : 'Цель не выполнена'}.` : 'Работа завершена.'}
      В кассе ${money(actual.cash)}.${actual.destination ? ` Открылся этап «${stages[actual.destination].title}».` : ''}</p>` : ''}
    <div class="route-scroll"><div class="route-stages">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${routes.map(({ from, to, visited }) => {
        const [x, y] = coordinates[from];
        const [u, v] = coordinates[to];
        const line = from === 'university' && to === 'europe' ? `M${x},${y} H19 V5 H74 V${v} H${u}` : `M${x},${y} H${(x + u) / 2} V${v} H${u}`;
        return `<path class="${visited ? 'done' : ''}" d="${line}" vector-effect="non-scaling-stroke"/>`;
      }).join('')}</svg>
      ${Object.entries(coordinates).map(([id, [x, y]]) => {
      const status = walked.some(item => item.stage === id) ? 'done' : stageIdOf(state) === id && state.phase !== 'end' ? 'next' : 'locked';
      return `<span class="${status}" style="left:${x}%;top:${y}%">${stages[id].title}<small>${({ done: 'Пройден', next: 'Открыт', locked: 'Закрыт' })[status]}</small></span>`;
    }).join('')}</div></div>
    ${actual?.comparisons ? `<details class="meeting-proof"><summary>Показать расчёт Беллмана</summary>
      <p>Здесь прогноз, который был доступен перед выбором цели. Ходы идут от конца продолжения к первому решению.</p>
      <ul>${actual.comparisons.map(({ offer, near, ahead, continuation }) =>
        `<li><strong>${offer.title}</strong>. После этапа ${value(near)}${offer.next ? `, после первого хода дальше ${value(ahead)}` : ''}.
          ${continuation.map(step => `${step.action} · ${money(step.cash)}`).join(' ← ')}.</li>`).join('')}</ul>
      </details>` : ''}</section>`;
}

function renderEvent() {
  const event = game.current.event;
  if (event.type === 'decision') {
    const impact = event.hours.map((hours, i) => hours ? `${hours > 0 ? '+' : '−'}${Math.abs(hours)} ч · ${game.current.work.roles[i].title}` : '').filter(Boolean).join(', ');
    dialog.innerHTML = modal(event.title, 'СОБЫТИЕ ЭТАПА',
      `<p>${event.detail}</p><p>Сегодня ${signed(event.amount)}. В следующую смену ${impact}.</p>`,
      `${button('Пропустить', 'event-skip', { className: 'secondary' })}${button(event.label, 'event-accept', {
        className: 'primary', disabled: game.cash + event.amount < 0,
      })}`);
    return;
  }
  if (event.type === 'commission') {
    const next = scenario().periods[game.index + 1];
    dialog.innerHTML = modal(event.title, 'ПРЕДЛОЖЕНИЕ КЛИЕНТА',
      `<p>Клиент заплатит аванс ${money(event.advance)} сегодня. В следующем ходу нужно сдать ${event.minimum} ед. «${next.jobs[event.job].title}».</p>
       <p>После сдачи поступит ещё ${money(event.payout)}. При срыве срока списывается ${money(event.penalty)}.</p>`,
      `${button('Отказаться', 'event-skip', { className: 'secondary' })}${button('Подписать договор', 'event-accept', { className: 'primary' })}`);
    return;
  }
  const arranging = event.type === 'order';
  const content = arranging
    ? `<p>${event.detail} В этом периоде можно потерять до ${money(Math.min(event.loss, game.current.plan.sales))}.</p>
      <div class="event-options">${event.items.map((item, i) =>
        button(`<span>${order.includes(i) ? order.indexOf(i) + 1 : '·'}</span>${item}`, 'event-order', { value: i, pressed: order.includes(i) })).join('')}</div>
      ${button('Сбросить порядок', 'event-clear', { className: 'text-button' })}`
    : `<p>${event.detail}</p><p class="feedback">Взнос ${money(event.stake)}. При успехе чистый результат ${signed(event.reward - event.stake)}, при ошибке ${signed(-event.stake)}.</p>
      <div class="event-options">${event.offers.map((offer, i) =>
        button(`<strong>${offer.title}</strong><small>${offer.hours.map((hours, j) => game.current.work.roles[j].title + ' ' + hours + ' ч').join(' · ')}</small>`,
          'event-offer', { value: i, pressed: offerChoice === i, disabled: game.cash < event.stake })).join('')}</div>`;
  dialog.innerHTML = modal(event.title, 'СОБЫТИЕ ПЕРИОДА', content,
    `${arranging ? '' : button('Пропустить предложение', 'event-skip', { className: 'secondary' })}
    ${button('Подтвердить решение', 'event-confirm', { className: 'primary', glyph: 'arrow', disabled: arranging ? order.length !== event.items.length : offerChoice === null })}`);
}

function startAnimation() {
  if (!settings.motion) { finish(); return; }
  const started = performance.now();
  const duration = animationDuration();
  progressTimer = setInterval(() => {
    const value = Math.min(runSize(), Math.floor((performance.now() - started) * (runSize() + 1) / duration));
    if ($('#progress')) $('#progress').value = value;
    if ($('#output-count')) $('#output-count').textContent = value;
  }, 70);
  workTimer = setTimeout(finish, duration);
}

function animationDuration() { return Math.min(6000, 2500 + runSize() * 370); }

function finish() {
  clearTimeout(workTimer);
  clearInterval(progressTimer);
  if (!update(finishAnimation(game))) return;
  render();
  if (game.phase === 'event') showOverlay('event');
  else showOverlay('report');
}

function openBoard() {
  if (!settings.trained) { startTutorial(); return; }
  if (!game || game.phase === 'letter') { showOverlay(game ? 'letter' : 'setup'); return; }
  if (game.phase === 'event') { showOverlay('event'); return; }
  if (game.phase === 'development' && !game.stageGoal) { showOverlay('offers'); return; }
  if (['end', 'report'].includes(game.phase)) { showOverlay(game.phase === 'end' ? 'final' : 'report'); return; }
  if (game.phase !== 'running') showOverlay('board');
}

function startTutorial() {
  tutorialStep = 0;
  tutorialAnswer = null;
  showOverlay('tutorial');
}

function chooseBranch(path) {
  const choices = overlay === 'practice' ? lessonChoices : companyChoices;
  const parts = path.split('/');
  const id = parts.pop();
  const parent = parts.join('/');
  if (choices.get(parent) === id) choices.delete(parent);
  else choices.set(parent, id);
  renderOverlay();
}

function handleMeeting(action, value) {
  const training = overlay === 'practice';
  const model = training ? lessonModel(shortHours ? 3 : 10) : game.current.work.model;
  const state = training ? lessonMeeting : companyMeeting;
  state.note = '';
  if (action === 'meeting-reset') Object.assign(state, newMeeting());
  if (action === 'meeting-draft') state.point = startingPlans(model)[Number(value)];
  if (action === 'meeting-proposal') state.selected = Number(value);
  if (action === 'meeting-card') {
    const [index, delta] = value.split(':').map(Number);
    const point = state.point.map((amount, i) => amount + (index === i ? delta : 0));
    if (feasible(model, point)) {
      state.point = point; state.selected = null; state.pending = null;
    }
  }
  if (action === 'meeting-exchange') {
    const offer = state.pending ?? exchangeOffers(model, state.point)[state.selected];
    const count = Number(value);
    const point = exchangePoint(model, state.point, offer, count);
    if (!point) {
      state.note = `Столько обменов не поместится. Раньше закончится ресурс «${offer.stops.map(limit => limitTitle(limit.title)).join(', ')}». Выполнимых обменов: ${offer.count}.`;
      renderOverlay();
      return;
    }
    const delta = training ? marginAt(model, point) - marginAt(model, state.point)
      : inspectPlan(game.current.work, point).cash - inspectPlan(game.current.work, state.point).cash;
    const limits = offer.stops.map(limit => limit.title);
    state.changes.push({
      before: state.point, after: point, step: offer.step, count, limits, margin: offer.gain * count,
      vertex: samePoint(point, offer.next),
    });
    state.point = point;
    state.pending = count < offer.count ? { ...offer, count: offer.count - count } : null;
    state.selected = state.pending ? 0 : null;
    const amount = training ? (delta > 0 ? '+' : '') + fmt(delta) + ' мон.' : signed(delta);
    state.note = `Команда обновила задачи. ${training ? 'Изменение дохода' : 'Изменение кассы после выпуска'}: ${amount}.`;
    if (!state.pending) state.note += ` Дальше в этом направлении остановит «${limits.map(limitTitle).join(', ')}».`;
  }
  renderOverlay();
}

function resetPeriod() {
  companyMeeting = newMeeting();
  order = [];
  offerChoice = null;
  horizon = horizonLimit();
  companyChoices = new Map();
  historyIndex = -1;
}

document.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  const { action, value } = target.dataset;
  if (!settings.trained && ['start', 'setup', 'letter', 'grant', 'practice', 'history', 'report', 'final', 'finish', 'event'].includes(action)) {
    startTutorial();
    return;
  }
  if (action.startsWith('meeting-')) { handleMeeting(action, value); return; }
  switch (action) {
    case 'director': directorId = value; render(); renderOverlay(); break;
    case 'scenario': scenarioId = value; render(); renderOverlay(); break;
    case 'home':
    case 'close': closeOverlay(); break;
    case 'sound': settings.sound = !settings.sound; write(settingsKey, settings); playSound(); render(); break;
    case 'motion':
      settings.motion = !settings.motion; write(settingsKey, settings);
      if (game?.phase === 'running' && !settings.motion) finish(); else render();
      break;
    case 'tutorial': startTutorial(); break;
    case 'tutorial-answer': tutorialAnswer = value; renderOverlay(); break;
    case 'tutorial-back':
    case 'tutorial-next':
      tutorialStep += action === 'tutorial-next' ? 1 : -1;
      tutorialAnswer = null; renderOverlay(); dialog.querySelector('.dialog-head button').focus(); break;
    case 'tutorial-complete':
      settings.trained = true; write(settingsKey, settings); render();
      if (!game) showOverlay('setup');
      else if (game.phase === 'running') finish();
      else if (game.phase === 'event') showOverlay('event');
      else closeOverlay();
      break;
    case 'setup': showOverlay('setup'); break;
    case 'letter': showOverlay('letter'); break;
    case 'start': update(newGame(scenarioId, directorId, crypto.getRandomValues(new Uint32Array(1))[0])); render(); showOverlay('letter'); break;
    case 'grant': update(acceptGrant(game)); resetPeriod(); playSound(); render(); openBoard(); break;
    case 'board': openBoard(); break;
    case 'offers': showOverlay('offers'); break;
    case 'stage-goal':
      if (update(chooseStageGoal(game, value, stageForecasts(game)))) { render(); openBoard(); }
      break;
    case 'practice': showOverlay('practice'); break;
    case 'markets': exercise = 'markets'; showOverlay('practice'); break;
    case 'exercise': exercise = value; renderOverlay(); break;
    case 'short-hours': shortHours = !shortHours; lessonMeeting = newMeeting(); renderOverlay(); break;
    case 'lesson-budget': lessonBudget = Number(value); lessonChoices.clear(); renderOverlay(); break;
    case 'horizon':
      if (overlay === 'practice') lessonHorizon = Number(value);
      else horizon = Number(value);
      renderOverlay();
      break;
    case 'pick-branch': chooseBranch(value); break;
    case 'approve': {
      const id = companyChoices.get('');
      if (update(commitInvestment(game, id))) {
        playSound(); render();
        if (game.phase === 'end') showOverlay('final');
        else renderOverlay();
      }
      break;
    }
    case 'launch':
      if (companyMeeting.point && update(launch(game, companyMeeting.point, companyMeeting.changes))) {
        closeOverlay(); playSound(); render(); startAnimation();
      }
      break;
    case 'finish': finish(); break;
    case 'event': showOverlay('event'); break;
    case 'event-order': if (!order.includes(Number(value))) order.push(Number(value)); renderOverlay(); break;
    case 'event-clear': order = []; renderOverlay(); break;
    case 'event-offer': offerChoice = Number(value); renderOverlay(); break;
    case 'event-confirm':
    case 'event-accept':
    case 'event-skip': {
      const selection = action === 'event-skip' ? 'skip' : action === 'event-accept' ? 'accept' : game.current.event.type === 'order' ? order : offerChoice;
      if (update(resolveEvent(game, selection))) { playSound(); render(); historyIndex = -1; showOverlay('report'); }
      break;
    }
    case 'history': historyIndex = -1; showOverlay('history'); break;
    case 'report': historyIndex = -1; showOverlay('report'); break;
    case 'final': showOverlay('final'); break;
    case 'history-period': historyIndex = Number(value); renderOverlay(); break;
    case 'next':
      update(nextPeriod(game)); resetPeriod(); playSound(); render();
      if (game.phase === 'end') showOverlay('final'); else closeOverlay();
      break;
    case 'restart': showOverlay('restart'); break;
    case 'reset-campaign': update(null); render(); showOverlay('setup'); break;
  }
});

dialog.addEventListener('cancel', event => { event.preventDefault(); closeOverlay(); });
if (game) horizon = horizonLimit();
render();
if (game && !settings.trained) startTutorial();
else if (game?.phase === 'running') finish();
else if (game?.phase === 'event') showOverlay('event');
