import { portrait } from './portrait.js';
import { directors, scenarios, countries, growth, national, foreignExample } from './scenarios.js';
import {
  acceptGrant, buyEquipment, commitInvestment, equipmentStatus, finishAnimation, inspectPlan, investmentForecast, launch, newGame,
  nextPeriod, periodOf, resolveEvent, scheduleForecast, setReview, staffCount,
} from './engine.js';
import {
  investmentLesson, lessonModel, marginAt,
} from './optimization.js';
import { allocationEvidence, allocationRange, availableLock } from './meeting.js';
import { chooseStageGoal, lastStagePeriod, requiredReviews, stageIdOf, stageOf, stageOfferOf, stages } from './stages.js';
import { equipment } from './equipment.js';
import { bellmanRows, continuationValue, improvingMoves, recordBellman, reverseTree, simplexCandidates, simplexStart, simplexTurn } from './learning.js';
import { icon } from './icons.js';
import { makeOffice } from './scene.js';
import { classicEnding, makeEndingPlayer } from './endings.js';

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
const newMeeting = () => ({ point: [0, 0], lock: null, start: null, changes: [] });
const newSimplex = () => ({ point: null, direction: null, limit: '', message: '', error: false, finished: false });
let companyMeeting = newMeeting();
let lessonMeeting = newMeeting();
let simplexStudy = newSimplex();
let bellmanMarks = new Map();
let bellmanMessage = '';
let bellmanHorizon = 3;
let reversePath = [];
let forecastCache;
let exercise = 'simplex';
let shortHours = false;
let lessonBudget = 20;
let lessonHorizon = 3;
let tutorialStep = 0;
let tutorialAnswer = null;
let order = [];
let offerChoice = null;
let workTimer;
let progressTimer;
let historyIndex = -1;
const office = makeOffice($('#scene'), {
  board: $('#board-pin'), team: $('#team-pin'), laptop: $('#laptop-pin'), shop: $('#shop-pin'), archive: $('#archive-pin'),
}, $('#office-speech'));
const playEnding = makeEndingPlayer(office);
let companyChoices = new Map();
let lessonPath = [];
let restoreFocus = null;
let restartOrigin = '';
let sound;

const scenario = () => scenarios[scenarioId];
const currentPeriod = () => game ? periodOf(game) : scenario().periods[0];
const finalPeriod = () => game.index === scenario().periods.length - 1;
const guidedStage = () => !!game && stageIdOf(game) === 'university';
const simplexReady = () => simplexStudy.finished || (!guidedStage() &&
  companyMeeting.changes.some(move => move.vertex && move.margin > 0));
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
  forecastCache = null;
  write(saveKey, next);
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
      <button type="button" class="${overlay === 'development' ? 'active' : ''}" data-action="development">${icon('board', 17)}<span>Развитие</span></button>
      ${ready ? `<button type="button" data-action="stage-tree">${icon('flag', 17)}<span>Дерево этапа</span></button>` : ''}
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
  $('#shop-pin').hidden = phase !== 'production';
  $('#shop-pin').innerHTML = `<i>${icon('cash', 15)}</i><span>Улучшения</span>${icon('diagonal', 13)}`;
  $('#archive-pin').hidden = !ready || phase === 'running';
  $('#archive-pin').innerHTML = `<i>${icon('flag', 15)}</i><span>Дерево этапа</span>${icon('diagonal', 13)}`;
  $('#office-badges').innerHTML = `<span><i></i>${game?.branch ? 'ГОЛОВНОЙ ОФИС' : game?.level >= 2 ? 'РЕГИОНАЛЬНЫЙ ОФИС' : 'ПЕРВЫЙ ОФИС'}</span>`;
  $('#board-pin').innerHTML = `<i>${icon('chart', 15)}</i><span>Развитие</span>${icon('diagonal', 13)}`;
  $('#team-pin').hidden = !ready || ['running', 'end'].includes(phase);
  $('#team-pin').innerHTML = `<i>${icon('team', 15)}</i><span>Команда</span>${icon('diagonal', 13)}`;
  $('#laptop-pin').hidden = phase !== 'event';
  $('#laptop-pin').innerHTML = `<i>${icon('mail', 15)}</i><span>Новое событие</span>${icon('diagonal', 13)}`;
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
    { glyph: 'chart', title: 'Текущая задача', value: current.title, detail: `Смена ${(game?.index ?? 0) % 3 + 1} из 3`, tone: 'lilac' },
  ].map(item => `<article><span class="metric-icon ${item.tone}">${icon(item.glyph, 19)}</span><div><small>${item.title}</small><strong>${item.value}</strong><p>${item.detail}</p></div></article>`).join('');
  $('#control').innerHTML = officeAction(phase);
  $('#footer').innerHTML = `
    ${game ? button('Начать заново', 'restart', { className: 'text-button', glyph: 'reset' }) : ''}
    <button type="button" class="text-button motion" data-action="motion" aria-pressed="${settings.motion}">Анимация ${settings.motion ? 'вкл.' : 'выкл.'}</button>
    <button type="button" class="text-button" data-action="tutorial">${icon('book', 15)} Правила</button>
    ${button('Тренажёр', 'practice', { className: 'text-button' })}`;
  office({ scenario: scenarioId, director: directorsById[directorId], state: game,
    animated: phase === 'running' && settings.motion, duration: animationDuration() });
}

function officeAction(phase) {
  let action = ['Новая компания', 'setup'];
  if (phase === 'letter') action = ['Открыть письмо о гранте', 'letter'];
  else if (phase === 'development') action = game.stageGoal ? ['Перейти к развитию', 'development'] : ['Выбрать цель этапа', 'offers'];
  else if (phase === 'production') action = ['Составить план выпуска', 'board'];
  else if (phase === 'running') action = ['Пропустить анимацию', 'finish'];
  else if (phase === 'event') action = ['К ноутбуку', 'event'];
  else if (phase === 'report') action = ['Посмотреть итоги периода', 'report'];
  else if (phase === 'end') action = ['Посмотреть финал', 'final'];
  return button(action[0], action[1], { className: 'primary', glyph: 'arrow' });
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
      <dl class="facts">${result.id === 'bankrupt' ? `<dt>Сумма платежа</dt><dd>${money(result.cash + result.shortfall)}</dd>
      <dt>Не хватило</dt><dd>${money(result.shortfall)}</dd>` : ''}
      <dt>Закрытые поставки</dt><dd>${game.delivery}</dd><dt>Команда</dt><dd>${staffCount(game)}</dd>
      ${site ? `<dt>Филиал</dt><dd>${site.title}</dd>` : ''}</dl>
      ${game.history.slice(-2).map(item => `<p class="note">${item.investment}. Выпуск ${amounts(item.plan.point)}. Касса изменилась на ${signed(item.cash - item.opening)}.</p>`).join('')}`,
      `${button('Смотреть сцену', 'ending-replay', { className: 'secondary' })}${button('История компании', 'history', { className: 'secondary', glyph: 'history' })}${button('Новая компания', 'restart', { className: 'primary', glyph: 'arrow' })}`);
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

function showEnding() {
  closeOverlay();
  playEnding(classicEnding(game.result, money), settings.motion, () => showOverlay('final'));
}

function closeOverlay() {
  if (dialog.open) dialog.close();
  overlay = '';
  syncNav();
  if (restoreFocus?.isConnected) restoreFocus.focus();
}

function dismissOverlay() {
  const origin = overlay === 'restart' ? restartOrigin : '';
  restartOrigin = '';
  if (origin) showOverlay(origin);
  else closeOverlay();
}

function syncNav() {
  for (const element of document.querySelectorAll('nav button')) {
    const action = element.dataset.action;
    const selected = action === 'home' ? !overlay : action === 'board' ? ['board', 'practice'].includes(overlay) : overlay === action;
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
  if (overlay === 'development') renderDevelopment();
  if (overlay === 'offers') renderOffers();
  if (overlay === 'shop') renderShop();
  if (overlay === 'calendar') renderCalendar();
  if (overlay === 'stage-tree') dialog.innerHTML = modal(`Дерево этапа «${stageOf(game).title}»`, 'ХОДЫ КОМПАНИИ', stageTree(stageIdOf(game)));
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
    dialog.innerHTML = modal('Начать заново?', 'НОВАЯ КОМПАНИЯ', '<p>Текущая кампания будет сброшена. Настройки и пройденное обучение сохранятся.</p>',
      `${button('Отмена', 'close', { className: 'secondary' })}${button('Начать новую игру', 'reset-campaign', { className: 'primary', glyph: 'arrow' })}`);
  }
  if ($('.dialog-body')) $('.dialog-body').scrollTop = scroll;
  for (const panel of dialog.querySelectorAll('details[data-panel]')) panel.open = openPanels.includes(panel.dataset.panel);
  refreshAllocation();
  if (focused?.action) {
    const replacement = [...dialog.querySelectorAll('[data-action]')].find(element =>
      element.dataset.action === focused.action && element.dataset.value === focused.value && !element.disabled);
    replacement?.focus({ preventScroll: true });
  }
}

function renderBoard() {
  if (game.phase !== 'production') {
    renderDevelopment();
    return;
  }
  const { work } = game.current;
  const plan = inspectPlan(work, companyMeeting.point);
  dialog.innerHTML = modal('Распределение команды', `${stageOf(game).title.toUpperCase()} · СМЕНА ${game.index % 3 + 1}`,
    productionView(work),
    `<p class="foot-note ${plan.valid ? '' : 'warning'}"></p>
    ${button('Запустить смену', 'launch', { className: 'primary', glyph: 'play', disabled: !plan.valid || !simplexReady() })}`);
}

function getDevelopmentForecast() {
  if (!forecastCache) {
    const horizon = Math.min(bellmanHorizon, scenario().periods.length - game.index);
    const root = investmentForecast(game, horizon);
    forecastCache = { root, reverse: reverseTree(root), rows: bellmanRows(root) };
  }
  return forecastCache;
}

const worksheetReady = node => node.branches.every(branch => continuationValue(branch, bellmanMarks) !== undefined);
const endingPerspective = state => [
  state.branch ? countries.find(site => site.id === state.branch.id)?.title : stageOf(state).title,
  equipment.find(item => item.id === state.equipment?.id)?.name ?? (state.upgraded ? 'С оснащением' : 'Без оснащения'),
  staffCount(state) + ' в команде',
].filter(Boolean).join(' · ');

function reverseBoard(root, tree, study = false) {
  const path = study ? lessonPath : reversePath;
  const terminal = tree.nodes.get(path[0]);
  const title = state => study ? (state.equipped ? 'Компания с пакетом' : 'Компания без пакета') : stageOf(state).title;
  const perspective = state => study ? `${fmt(state.income)} мон. за следующую смену` : endingPerspective(state);
  const result = state => study ? `${fmt(state.cash)} мон.` : signed(state.cash - root.state.cash);
  const difference = (from, outcome) => study ? signedCoins(outcome.state.cash - from.state.cash) : signed(outcome.plan.cash - from.state.cash);
  const cols = terminal ? [`<section><h3>Финал</h3><div class="reverse-card selected">
    <strong>${title(terminal.state)}</strong><b>${result(terminal.state)}</b><small>${perspective(terminal.state)}</small>
    </div></section>`] : [];
  for (const [i, id] of path.entries()) {
    const links = tree.parents.get(id);
    if (!links?.length) break;
    const names = [`Перед финалом`, 'На два хода раньше', 'Начало'];
    cols.unshift(`<section><h3>${names[i]}</h3>${links.map(({ from, action, outcome }) =>
      button(`<strong>${action.title}</strong><b>${difference(from, outcome)}</b><small>${perspective(from.state)}</small>`,
        'reverse-parent', { value: `${i}:${from.id}`, className: 'reverse-card', pressed: path[i + 1] === from.id })).join('')}</section>`);
  }
  return `<section class="reverse-section"><h3>Возможные финалы</h3>
    <div class="reverse-endings">${tree.endings.map(final =>
      button(`<strong>${title(final.state)}</strong><b>${result(final.state)}</b><small>${perspective(final.state)}</small>`,
        'reverse-end', { value: final.id, className: 'reverse-card', pressed: terminal?.id === final.id })).join('')}</div>
    ${terminal ? `<div class="reverse-scroll"><div class="reverse-columns" style="--cols:${cols.length}">${cols.join('')}</div></div>` : ''}</section>`;
}

function renderDevelopment() {
  if (game.phase !== 'development') {
    dialog.innerHTML = modal('Развитие', stageOf(game).title.toUpperCase(), '<p>Решение на текущую смену принято. Новые варианты появятся после расчёта.</p>',
      button('К работе команды', 'board', { className: 'primary' }));
    return;
  }
  const { root, reverse, rows } = getDevelopmentForecast();
  const options = root.branches.map(({ action, outcome }) => ({ action, work: outcome.work }));
  const selected = options.find(option => companyChoices.get('') === option.action.id);
  const horizonOptions = Math.min(3, scenario().periods.length - game.index);
  const independentDecision = root.branches.filter(branch => branch.child).length > 1;
  const traced = reversePath.at(-1) === root.id;
  const needsWorksheet = independentDecision && !bellmanMarks.has(root.id);
  const canApprove = selected && (!selected.work.overdue || selected.action.id === 'hold') &&
    (!needsWorksheet || selected.work.overdue);
  const nextRow = rows.find(({ node }) => !bellmanMarks.has(node.id) && worksheetReady(node))?.node;
  const instruction = !reversePath.length ? '1. Выберите один финал справа. Сравните прибыль и то, с чем компания закончит этот срок.'
    : !traced ? '2. Раскрывайте точки по одной, пока не дойдёте до сегодняшней смены.'
      : needsWorksheet ? '3. Заполните расчёт от последней смены к первой. Для каждого состояния выбирайте лучшее доступное продолжение.'
        : '4. Выберите сегодняшнее вложение. Прибыль и перспектива помогают понять цену решения.';
  const worksheet = traced || !guidedStage() ? `<section class="bellman-sheet"><h3>Расчёт Беллмана</h3>
    ${rows.map(({ node, root: first }, i) => {
      const active = node === nextRow;
      const known = bellmanMarks.has(node.id);
      const available = worksheetReady(node);
      const candidates = node.branches.map(branch => ({ branch, value: continuationValue(branch, bellmanMarks) }));
      const total = known && bellmanMarks.get(node.id) !== null ? money(bellmanMarks.get(node.id)) : '';
      const cards = candidates.map(({ branch, value }) => `<article><strong>${branch.action.title}</strong>
        <span>${value === undefined ? 'Посчитайте следующую смену' : value === null ? 'Ветка недоступна' : 'Касса в финале: ' + money(value)}</span>
        <small>${branch.child ? endingPerspective(branch.child.state) : branch.outcome.error ?? ''}</small>
        ${button('Записать итог ветки', 'bellman-select', { value: `${i}:${branch.action.id}`,
          className: 'small-button', disabled: !available || known || value === null || (guidedStage() && !active) })}</article>`).join('');
      return `<details class="worksheet-node" ${active ? 'open' : ''}>
        <summary>${first ? 'Сегодняшняя развилка' : `После ${root.remaining - node.remaining} хода · старт ${money(node.state.cash)} · ${endingPerspective(node.state)}`}
          <span>${known ? total || 'Нет продолжения' : available ? 'Можно посчитать' : 'Ждёт следующих смен'}</span></summary>
        <div class="worksheet-options">${cards}</div>
        ${available && !known && candidates.every(option => option.value === null)
          ? button('Отметить, что продолжения нет', 'bellman-select', { value: `${i}:unavailable`, className: 'small-button' }) : ''}</details>`;
    }).join('')}</section>` : '';
  dialog.innerHTML = modal('Развитие компании', `${stageOf(game).title.toUpperCase()} · СМЕНА ${game.index % 3 + 1}`,
    `<div class="board-toolbar"><p>Касса сегодня ${money(game.cash)}. Прибыль в финалах показана с учётом вложений.</p>
      <div class="segmented" aria-label="Горизонт расчёта">${Array.from({ length: horizonOptions }, (_, i) =>
        button(`${i + 1} ${i === 0 ? 'смена' : 'смены'}`, 'development-horizon', { value: i + 1, pressed: root.remaining === i + 1 })).join('')}</div></div>
    ${guidedStage() ? `<p class="guided-step">${instruction}</p>` : ''}
    ${reverseBoard(root, reverse)}${worksheet}
    ${bellmanMessage ? `<p class="feedback" role="status">${bellmanMessage}</p>` : ''}
    <div class="stage-offers">${options.map(({ action, work }) => {
      const effect = action.country ? `${action.country.title} · первая оплата ${action.delay ? 'со следующей смены' : 'в эту смену'}`
        : action.id === 'hold' ? 'Текущая команда' : `Часы команды: +${action.hours?.join(' и +')}`;
      return `<article><h3>${action.title}</h3><p>Вложение сегодня: ${money(action.price)}.</p>
        <p>${work.overdue ? `На «${work.overdue.title}» не хватает ${money(work.shortfall)}.` : effect}</p>
        ${button('Выбрать', 'pick-branch', { value: action.id, pressed: selected?.action.id === action.id,
          className: 'secondary', disabled: !!work.overdue && action.id !== 'hold' })}</article>`;
    }).join('')}</div>`, `<p class="foot-note">${needsWorksheet ? 'Сначала завершите расчёт продолжений.' : 'Утверждается вложение на эту смену.'}</p>
      ${button(selected?.work.overdue ? 'Перейти к расчёту долга' : 'Открыть смену', 'approve', { className: 'primary', glyph: 'arrow', disabled: !canApprove })}`);
}


function renderOffers() {
  const stage = stageOf(game);
  const content = `<div class="stage-offers">${stage.offers.map(offer => {
      const entryFee = stages[offer.next]?.entryFee;
      const target = offer.job === 0 ? 'пакетов продукта' : 'заказов';
      const reviews = requiredReviews(game, offer);
      return `<article><h3>${offer.title}</h3><p><strong>Премия ${money(offer.bonus)}</strong></p>
        <p>${stages[offer.next]?.title ?? 'Финал'} · ${offer.minimum} ${target}${reviews ? ' · приёмок: ' + reviews : ''}${entryFee ? ' · вход ' + money(entryFee) : ''}</p>
        ${button('Взять эту цель', 'stage-goal', { value: offer.id, className: 'secondary', glyph: 'arrow' })}</article>`;
    }).join('')}</div>`;
  dialog.innerHTML = modal(`Этап «${stage.title}»`, 'ПРЕДЛОЖЕНИЯ НА СТОЛЕ', content);
}

function schedulePath(branch) {
  if (branch?.value !== 1) return [];
  const tail = branch.child.branches.find(item => item.value === 1);
  return [
    { purchase: branch.action.title, review: branch.action.review, point: branch.outcome.plan.point, cash: branch.child.state.cash },
    ...schedulePath(tail),
  ];
}

function scheduleOptions(state) {
  const root = scheduleForecast(state);
  return [null, ...equipment].map(item => {
    const matching = root.branches.filter(branch => (branch.action.item?.id ?? null) === (item?.id ?? null));
    const path = schedulePath(matching.find(branch => branch.value === 1));
    return { name: item?.name ?? 'Без покупки в эту смену', valid: !!path.length, available: !!matching.length, path };
  });
}

function renderCalendar() {
  const offer = stageOfferOf(game);
  const options = scheduleOptions(game);
  dialog.innerHTML = modal('Календарь смен', stageOf(game).title.toUpperCase(),
    `<p>Как успеть к цели «${offer.title}». Отметьте в календаре, когда команда сможет сделать приёмку и когда заработает оборудование.</p>
    <div class="stage-offers">${options.filter(item => item.available).map(item => `<article><h3>${item.name}</h3>
      ${item.valid ? `<ol class="calendar-path">${item.path.map(step => `<li>${step.review ? 'Приёмка и выпуск' : 'Выпуск'}${step.purchase ? ' · ' + step.purchase : ''}</li>`).join('')}</ol>`
        : '<p>Для этой покупки календарь не нашёл подходящего плана работы.</p>'}</article>`).join('')}</div>
    <p class="note">Это возможное расписание для текущей команды. Заказы и закупки утверждаются в офисе отдельно. События могут изменить ресурсы.</p>`,
    button('К настройке смены', 'board', { className: 'secondary' }));
}

function renderShop() {
  const purchases = game.current.work.payments.filter(entry => entry.code === 'equipment');
  const installed = equipment.find(item => item.id === game.equipment?.id);
  dialog.innerHTML = modal('Магазин офиса', `СМЕНА ${game.index % 3 + 1} · В КАССЕ ${money(game.cash)}`,
    `<p>В офисе одно постоянное место под оснащение. Помощника можно пригласить отдельно на текущую смену.</p>
      ${installed ? `<p class="stage-brief">${installed.name}: ${game.equipment.ready <= game.index ? 'работает' : 'будет готово в следующую смену'}.</p>` : ''}
      ${purchases.length ? `<p class="note">Куплено сегодня: ${purchases.map(entry => entry.title).join(', ')}.</p>` : ''}
      <div class="stage-offers">${equipment.map(item => {
        const why = equipmentStatus(game, item);
        return `<article><h3>${item.name}</h3><p>${item.detail}</p><p><strong>${money(item.price)}</strong></p>
          ${why ? `<p>${why}</p>` : ''}${button('Купить', 'buy-equipment', { value: item.id, className: 'secondary', disabled: !!why })}</article>`;
      }).join('')}</div>`,
    `${game.stageGoal ? button('Календарь смен', 'calendar', { className: 'secondary' }) : ''}${button('К настройке смены', 'board', { className: 'primary' })}`);
}

const limitTitle = title => title.replace('Спрос · ', 'Спрос на ').toLowerCase();
const signedCoins = amount => `${amount > 0 ? '+' : ''}${fmt(amount)} мон.`;
const describeExchange = (titles, step) => step.map((amount, i) => amount
  ? `${amount > 0 ? 'Взять' : 'Снять'} «${titles[i]}» × ${Math.abs(amount)}`
  : '').filter(Boolean).join(' · ');

function allocationPanel(model, titles, state, roles, training = false) {
  return `<section class="allocation">
    <div class="work-sliders">${titles.map((title, i) => {
      const range = allocationRange(model, state.point, i, state.lock);
      return `<label class="work-slider" for="allocation-${i}"><span><strong>${title}</strong><output data-volume="${i}">${state.point[i]}</output></span>
        <input data-allocation="${i}" id="allocation-${i}" type="range" min="${range.min}" max="${range.max}" step="${range.step}" value="${state.point[i]}">
        <small>${roles.map((role, j) => role.title + ': ' + model.limits.find(limit => limit.id === `role${j}`).a[i] + ' ч на пакет').join(' · ')}</small></label>`;
    }).join('')}</div>
    <div class="people-load">
      ${roles.map((role, i) => `<article class="people-card"><div class="people-heading"><i>${icon('team', 16)}</i><strong>${role.title}</strong><span data-hours="${i}"></span></div>
        <div class="person-bar" data-people="${i}" role="img" aria-label="${role.title}"><i></i><i></i><i></i></div>
        ${button(state.lock === 'role' + i ? 'Освободить часы' : 'Зафиксировать занятость', 'lock-hours', {
          value: 'role' + i, className: 'small-button', pressed: state.lock === 'role' + i,
          disabled: !availableLock(model, state.point, 'role' + i),
        })}</article>`).join('')}
    </div>
    <div class="load-legend"><span><i></i> Свой продукт</span><span><i></i> Клиентские заказы</span>${training ? '' : '<span><i></i> Приёмка</span>'}</div>
    <p class="note" id="lock-explanation"></p>
    ${training ? '<p class="feedback" id="training-margin"></p>' : ''}</section>`;
}

function planProblem(work, plan) {
  if (work.review && plan.point[0] < 2) return 'Для приёмки нужно поставить в план хотя бы два пакета своего продукта.';
  const [limit] = plan.violated;
  if (limit?.id.startsWith('role')) {
    const index = Number(limit.id.slice(4));
    return `На «${limit.title.toLowerCase()}» нужно ${fmt(plan.usage[index])} ч, а есть ${fmt(work.roles[index].capacity)} ч. Сократите один из объёмов.`;
  }
  if (limit?.id === 'cash') return `Закупка стоит ${money(plan.consumables)}, в кассе ${money(work.available)}. Сократите объём или снимите приёмку.`;
  return 'Проверьте количество работ и доступные ресурсы.';
}

function simplexPanel(work) {
  const { model } = work;
  const { point, direction, limit, finished, message, error } = simplexStudy;
  const moves = finished ? [] : simplexCandidates(model, point);
  const move = moves[direction];
  const unit = bound => bound.id === 'cash' ? ' долларов' : bound.id.startsWith('role') ? ' ч' : ' пак.';
  return `<section class="simplex-lesson"><h3>Симплекс для этой смены</h3>
    ${guidedStage() ? `<p class="guided-step">${!point ? '1. Начните с допустимой угловой точки.'
      : finished ? 'Проверьте прибыль исполнимого плана и запустите смену.'
        : !move ? '2. Выберите направление, в котором маржа растёт.'
          : '3. Для каждого ограничения сравните остаток и расход за шаг. Первым остановит самое маленькое частное.'}</p>` : ''}
    ${point ? `<p>${work.jobs.map((job, i) => `<strong>${job.title}: ${fmt(point[i])}</strong>`).join(' · ')} · Маржа ${money(marginAt(model, point))}.</p>` : ''}
    ${!point || finished ? button(finished ? 'Рассчитать ещё раз' : 'Выбрать исходную точку', 'simplex-begin', { className: 'secondary small-button' }) : ''}
    ${moves.length ? `<div class="board-tools">${moves.map((option, i) => button(
      option.delta.map((amount, j) => amount ? `${amount > 0 ? '+' : '−'}${fmt(Math.abs(amount))} · ${work.jobs[j].title}` : '').filter(Boolean).join(' / ') +
      ` · ${signed(marginAt(model, option.delta))}`, 'simplex-direction', { value: i, pressed: direction === i, className: 'small-button' })).join('')}</div>` : ''}
    ${move ? `<div class="simplex-bounds">${move.bounds.map(bound => {
      const constraint = model.limits.find(item => item.id === bound.id);
      const used = constraint.a.reduce((sum, amount, i) => sum + amount * point[i], 0);
      const step = constraint.a.reduce((sum, amount, i) => sum + amount * move.delta[i], 0);
      return button(`<strong>${bound.title}</strong><small>Остаток ${fmt(constraint.max - used)}${unit(bound)} · за шаг ${fmt(step)}${unit(bound)}
        ${guidedStage() ? ' · предел ' + fmt(bound.distance) : ''}</small>`, 'simplex-limit',
        { value: bound.id, pressed: limit === bound.id, className: 'reverse-card' });
    }).join('')}</div>
    ${button('Проверить и сделать шаг', 'simplex-step', { className: 'primary small-button', disabled: !limit })}` : ''}
    ${message ? `<p class="feedback ${error ? 'warning' : ''}" role="status">${message}</p>` : ''}</section>`;
}

function productionView(work) {
  const titles = work.jobs.map(job => job.title);
  return `<div class="production">
    ${work.goal ? `<p class="stage-brief"><strong>${work.goal.title}.</strong>
      Осталось сдать ${work.goal.left} ед. «${titles[work.goal.job]}» за ${work.goal.periods} ${work.goal.periods === 1 ? 'смену' : 'смены'}.
      ${work.goal.reviewLeft ? 'Осталось приёмок: ' + work.goal.reviewLeft + '.' : ''}</p>` : ''}
    ${work.contract ? `<p class="feedback">Срок договора сегодня. Нужно ${work.contract.minimum} ед. «${titles[work.contract.job]}», при срыве списывается ${money(work.contract.penalty)}.</p>` : ''}
    ${work.foreign ? `<p class="note">Для зарубежной поставки нужны ${work.foreign.requirement} пакета своего продукта${work.foreign.requiresReview ? ' и приёмка в эту смену' : ''}.</p>` : ''}
    <div class="plan-totals" id="live-plan">
      ${['Выручка и доплаты', 'Расходники', 'Прибыль смены', 'Касса после оплаты'].map((label, i) => `<div><small>${label}</small><strong data-plan-total="${i}"></strong></div>`).join('')}
    </div>
    ${guidedStage() ? simplexPanel(work) : ''}
    ${allocationPanel(work.model, titles, companyMeeting, work.roles)}
    <div class="shift-levers">
      ${button(work.review ? 'Приёмка запланирована' : 'Запланировать приёмку', 'review', {
        className: 'secondary small-button', pressed: !!work.review,
        disabled: !work.review && work.roles[1].capacity < 2 + 2 * work.jobs[0].hours[1],
      })}
      <span>Приёмка занимает 2 часа второй специальности и требует двух пакетов продукта.</span>
    </div>
    <div class="board-tools">
      ${button('Магазин офиса', 'shop', { className: 'secondary small-button', glyph: 'cash' })}
      ${game.stageGoal ? button('Календарь смен', 'calendar', { className: 'secondary small-button' }) : ''}
    </div>
    <p class="note" id="supplies-cost"></p>
    ${guidedStage() ? '' : simplexPanel(work)}
    <details class="meeting-resources" data-panel="resources"><summary>Условия заказов</summary>
      ${work.jobs.map(job => `<p class="note">${job.title} · оплата ${money(job.price)} · расходники ${money(job.cost)} · спрос до ${job.demand}</p>`).join('')}
      ${work.period.bonus ? `<p class="note">Доплата ${money(work.period.bonus.amount)} за ${work.period.bonus.minimum} ед. «${titles[work.period.bonus.job]}».</p>` : ''}
    </details></div>`;
}

function allocationContext() {
  if (overlay === 'practice') {
    const model = lessonModel(shortHours ? 3 : 10);
    return { model, picks: lessonMeeting, rows: model.limits.filter(limit => limit.id.startsWith('role')).map(limit => ({
      title: limit.title, capacity: limit.max,
    })) };
  }
  const work = game.current.work;
  return { model: work.model, picks: companyMeeting, rows: work.roles, work };
}

function refreshAllocation() {
  if (!dialog.querySelector('[data-allocation]')) return;
  const { model, picks, rows, work } = allocationContext();
  const { point, lock } = picks;
  const plan = work && inspectPlan(work, point);
  for (const range of dialog.querySelectorAll('[data-allocation]')) {
    const i = Number(range.dataset.allocation);
    const next = allocationRange(model, point, i, lock);
    range.min = next.min;
    range.max = next.max;
    range.step = next.step;
    range.value = point[i];
    dialog.querySelector(`[data-volume="${i}"]`).textContent = point[i];
  }
  rows.forEach((role, i) => {
    const limit = model.limits.find(limit => limit.id === `role${i}`);
    const parts = [...point.map((volume, j) => volume * limit.a[j]), i === 1 && work?.review ? 2 : 0];
    const used = parts.reduce((sum, part) => sum + part, 0);
    dialog.querySelector(`[data-hours="${i}"]`).textContent = `${used} / ${role.capacity} ч`;
    const bars = dialog.querySelector(`[data-people="${i}"]`);
    bars.setAttribute('aria-label', `${role.title}, занято ${used} из ${role.capacity} часов`);
    bars.classList.toggle('over', used > role.capacity);
    [...bars.children].forEach((part, index) => { part.style.width = Math.min(100, 100 * parts[index] / Math.max(role.capacity, 1)) + '%'; });
    const button = dialog.querySelector(`[data-action="lock-hours"][data-value="role${i}"]`);
    button.disabled = !availableLock(model, point, 'role' + i);
    button.textContent = lock === 'role' + i ? 'Освободить часы' : 'Зафиксировать занятость';
    button.setAttribute('aria-pressed', lock === 'role' + i);
  });
  dialog.querySelector('#lock-explanation').textContent = lock
    ? 'Часы специалиста зафиксированы. Движение одного ползунка освобождает часы за счёт другой задачи.'
    : 'Когда специалист полностью занят, зафиксируйте его часы и перераспределяйте работу между задачами.';
  if (!work) {
    dialog.querySelector('#training-margin').textContent = `Маржа в учебном примере: ${fmt(marginAt(model, point))} монет.`;
    return;
  }
  dialog.querySelector('#supplies-cost').textContent = `Закупка ${money(plan.consumables)}. В кассе до закупки ${money(work.available)}.`;
  const totals = [money(plan.sales + plan.bonus + plan.foreign + plan.goalReward + Math.max(0, plan.commission)),
    money(plan.consumables), signed(plan.profit), money(plan.cash)];
  for (const total of dialog.querySelectorAll('[data-plan-total]')) total.textContent = totals[Number(total.dataset.planTotal)];
  const status = dialog.querySelector('.foot-note');
  status.textContent = !plan.valid ? planProblem(work, plan) : !simplexReady()
    ? guidedStage() ? 'Завершите расчёт симплекса для этой смены.' : 'Сделайте допустимый шаг симплекса для этой смены.'
    : 'План помещается в часы и бюджет.';
  status.classList.toggle('warning', !plan.valid);
  dialog.querySelector('[data-action="launch"]').disabled = !plan.valid || !simplexReady();
}

function applySimplex(action, value) {
  const { model } = game.current.work;
  simplexStudy.error = false;
  if (action === 'simplex-begin') {
    simplexStudy = newSimplex();
    simplexStudy.point = simplexStart(model);
    simplexStudy.finished = !improvingMoves(model, simplexStudy.point).length;
    if (simplexStudy.point?.every(Number.isInteger)) companyMeeting.point = simplexStudy.point;
    simplexStudy.message = !simplexStudy.point ? 'При текущих ограничениях допустимого плана нет.'
      : simplexStudy.finished ? 'Из этой точки маржу уже нельзя улучшить.' : '';
  } else if (action === 'simplex-direction') {
    simplexStudy.direction = Number(value);
    simplexStudy.limit = '';
    simplexStudy.message = '';
  } else if (action === 'simplex-limit') {
    simplexStudy.limit = value;
    simplexStudy.message = '';
  } else {
    const result = simplexTurn(model, simplexStudy.point, simplexStudy.direction, simplexStudy.limit);
    if (!result.ok) {
      simplexStudy.error = true;
      simplexStudy.message = result.error ?? `Выбранный предел ${fmt(result.selected.distance)}. ${guidedStage()
        ? `Раньше остановит «${result.first.title}», предел ${fmt(result.first.distance)}.` : 'Другое ограничение срабатывает раньше.'}`;
    } else {
      const evidence = result.evidence;
      companyMeeting.changes.push(evidence);
      companyMeeting.lock = null;
      if (result.whole) companyMeeting.point = result.point;
      const finished = !improvingMoves(model, result.point).length;
      simplexStudy = { ...newSimplex(), point: result.point, finished,
        message: `Маржа выросла на ${money(evidence.margin)}.${finished ? ' Достигнут максимум линейной модели.' : ''}
          ${result.whole ? '' : 'В расчёте получились дробные объёмы. Для выпуска подберите целые пакеты ползунками.'}` };
    }
  }
  update({ ...game, current: { ...game.current,
    draft: { point: companyMeeting.point, changes: companyMeeting.changes, simplex: simplexStudy },
  } });
  renderOverlay();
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
      why: 'Тестирование закончится после четвёртого заказа. В офисе можно зафиксировать его занятость и освободить часы, изменив распределение между двумя работами.',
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
      content: `<div class="tutorial-recap"><p><strong>На планёрке</strong> распределите часы ползунками. В магазине есть оборудование и помощники. Партнёры могут попросить выделить часть смены на приёмку.</p>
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
      ${allocationPanel(model, ['Пакет контента', 'Клиентский заказ'], lessonMeeting,
        model.limits.filter(limit => limit.id.startsWith('role')).map(limit => ({ title: limit.title })), true)}`;
  }
  if (exercise === 'bellman') {
    const root = investmentLesson(lessonHorizon, lessonBudget);
    content = `<div class="board-tools practice-options"><span>Исходная касса</span>${[10, 20].map(value =>
      button(`${value} мон.`, 'lesson-budget', { value, pressed: lessonBudget === value, className: 'small-button' })).join('')}
      <div class="segmented" aria-label="Горизонт">${[1, 2, 3].map(value => button(`${value} ${value === 1 ? 'смена' : 'смены'}`, 'horizon',
        { value, pressed: lessonHorizon === value })).join('')}</div></div>
      ${reverseBoard(root, reverseTree(root), true)}`;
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
    <dt>Приёмка продукта</dt><dd>${item.plan.reviewed ? 'Пройдена' : 'Без приёмки'}</dd></dl>
    ${item.roles.map((role, i) => meter(role.title, item.plan.usage[i], role.capacity, 'ч')).join('')}
    <p class="note">${item.roles.filter((role, i) => item.plan.usage[i] === role.capacity).map(role => role.title).join(', ') || 'Часы остались в резерве'}.</p>
    ${item.event ? `<p class="note">${item.event.text}</p>` : ''}</div></div>`
    : `<div class="empty-state">${icon('history', 38)}<h3>${game?.ledger?.length ? 'Грант зачислен' : 'Журнал пока пуст'}</h3><p>${game?.ledger?.length ? `Первый платёж: ${money(grant)}. Подробный отчёт появится после расчёта периода.` : 'Первое поступление появится после получения гранта.'}</p></div>`;
  const report = overlay === 'report';
  const stageEnd = report && lastStagePeriod(game);
  const evidence = item?.meeting?.length ? `<details class="meeting-proof"><summary>Показать расчёт планёрки</summary>
    <ol>${item.meeting.map(move => `<li><strong>${move.vertex && move.margin > 0 ? 'Симплекс: переход к соседней вершине' : 'Перераспределение по границе'}</strong>.
      ${move.held ? 'Зафиксированы часы: ' + move.held + '.' : describeExchange(item.jobs.map(job => job.title), move.step) + '.'}
      План с ${amounts(move.before)} изменён на ${amounts(move.after)}.
      ${move.limits.length ? 'Дальше ограничивали ' + move.limits.map(limitTitle).join(', ') + '.' : ''} Изменение маржи ${signed(move.margin)}.</li>`).join('')}</ol></details>` : '';
  const route = stageEnd ? routeReview(nextPeriod(game)) : overlay === 'history' && game?.stageHistory?.length ? routeReview(game) : '';
  const comparison = item?.calculation;
  const calculation = comparison && comparison.optimum !== null ? `<details class="meeting-proof"><summary>Расчёт Беллмана для этой смены</summary>
    <p>Горизонт: ${comparison.horizon}. ${comparison.filled} состояний рассчитано. Лучшее продолжение давало ${money(comparison.optimum)};
      выбранная ветка ${comparison.value === null ? 'обрывалась до конца горизонта' : 'давала ' + money(comparison.value)}.</p></details>` : '';
  dialog.innerHTML = modal(stageEnd ? `Итоги этапа «${stageOf(game).title}»` : report ? `Итоги хода ${game.index % 3 + 1}` : 'История компании',
    'ОТЧЁТ', (stageEnd ? stageTree(stageIdOf(game)) : '') + route + tabs + content + evidence + calculation,
    report ? button(finalPeriod() ? 'Посмотреть финал' : stageEnd ? 'Перейти дальше' : 'Следующий ход', 'next', { className: 'primary', glyph: 'arrow' }) : '');
}

function stageTree(stageId) {
  const stage = stages[stageId];
  const reports = (game.history ?? []).filter(report => (report.stage ?? stageId) === stageId && Math.floor(report.index / 3) === stage.group);
  const nodes = Array.from({ length: 3 }, (_, i) => {
    const index = stage.group * 3 + i;
    const report = reports.find(item => item.index === index);
    const here = stageIdOf(game) === stageId && game.index === index && game.phase !== 'end';
    const work = here && game.current?.work;
    const entries = report?.entries ?? work?.payments ?? [];
    const bought = entries.filter(entry => ['investment', 'equipment'].includes(entry.code));
    const plan = report?.plan ?? (work && game.current.plan);
    const aware = here || !!report;
    const investment = bought.length ? bought.map(entry => entry.title).join(', ') : 'Резерв сохранён';
    const alternatives = (report?.choices ?? (here ? game.current?.choices : null) ?? [])
      .filter(name => !bought.some(entry => entry.title === name) && (bought.length || name !== 'Сохранить резерв'));
    const allocation = plan ? (plan.point[0] && plan.point[1] ? 'Смешанный выпуск'
      : plan.point[0] ? 'Свой продукт' : plan.point[1] ? 'Клиентские заказы' : 'Выпуск пропущен') : null;
    const event = report?.event;
    return `<section class="shift-node ${aware ? 'known' : 'locked'}" aria-label="Смена ${i + 1}">
      <h4>Смена ${i + 1}</h4>
      ${aware ? `
        <div class="shift-fork"><span class="actual">${investment}</span>
          ${(alternatives.length ? alternatives.slice(0, 2) : ['Без оборудования']).map(name => `<span>${name}</span>`).join('')}</div>
        <div class="shift-fork">${allocation ? `<span class="actual">${allocation} · ${plan.reviewed ? 'с приёмкой' : 'без приёмки'}</span>
          <span>${plan.reviewed ? 'Выпустить без приёмки' : 'Выделить часы на приёмку'}</span>`
          : '<span class="current">Распределить команду</span><span>Оценить приёмку</span>'}</div>
        ${event ? `<div class="shift-fork"><span class="actual">${event.title}<small>${event.text}</small></span></div>` : ''}
        <div class="shift-result ${report ? 'actual' : 'current'}">${report ? 'Касса ' + money(report.cash) : plan ? 'Смена выполняется' : 'Смена открыта'}</div>`
        : '<p>Откроется после расчёта предыдущей смены.</p>'}</section>`;
  });
  const goal = stageIdOf(game) === stageId ? stageOfferOf(game)?.title : game.stageHistory?.find(item => item.stage === stageId)?.goal;
  return `<section class="route-review"><h3>Внутри этапа</h3>
    <p>${goal ? 'Цель: ' + goal + '.' : 'Выберите цель, чтобы открыть первую смену.'}</p>
    <div class="route-scroll"><div class="shift-tree">${nodes.join('')}</div></div></section>`;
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
      <p>Календарь проверил возможности от конца этапа к началу. Здесь записаны продолжения, которые он нашёл на момент выбора цели.</p>
      <ul>${actual.comparisons.map(entry => entry.path
        ? `<li><strong>${entry.name}</strong>. ${entry.valid ? entry.path.slice().reverse().map((step, i) =>
          `Смена ${entry.path.length - i}: ${step.review ? 'с приёмкой' : 'без приёмки'}, выпуск ${amounts(step.point)}, касса ${money(step.cash)}`).join(' / ') : 'Подходящая цепочка не найдена.'}</li>`
        : `<li><strong>${entry.offer.title}</strong>. После этапа ${value(entry.near)}. ${entry.continuation.map(step => `${step.action} · ${money(step.cash)}`).join(' / ')}.</li>`).join('')}</ul>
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
  if (!game || !update(finishAnimation(game))) return;
  render();
  if (overlay === 'restart') return;
  if (game.phase === 'event') {
    $('#announcement').textContent = 'На ноутбуке новое событие.';
  } else showOverlay('report');
}

function openDevelopment() {
  if (!game || game.phase === 'letter') { showOverlay(game ? 'letter' : 'setup'); return; }
  if (game.phase === 'development' && !game.stageGoal) { showOverlay('offers'); return; }
  if (['end', 'report'].includes(game.phase)) { showOverlay(game.phase === 'end' ? 'final' : 'report'); return; }
  if (!['running', 'event'].includes(game.phase)) showOverlay('development');
}

function openBoard() {
  if (!game || game.phase === 'letter' || game.phase === 'development') { openDevelopment(); return; }
  if (game.phase === 'production') showOverlay('board');
  if (game.phase === 'report') showOverlay('report');
}

function startTutorial() {
  tutorialStep = 0;
  tutorialAnswer = null;
  showOverlay('tutorial');
}

function visit(station, action) {
  closeOverlay();
  const campaign = game;
  if (settings.motion && office.visit(station, () => {
    if (game === campaign && !dialog.open) action();
  })) return;
  if (!settings.motion) office.position(station);
  action();
}

function chooseBranch(path) {
  const choices = companyChoices;
  const parts = path.split('/');
  const id = parts.pop();
  const parent = parts.join('/');
  if (choices.get(parent) === id) choices.delete(parent);
  else choices.set(parent, id);
  renderOverlay();
}

function saveDevelopment() {
  update({ ...game, developmentDraft: { horizon: bellmanHorizon, marks: [...bellmanMarks], path: reversePath } });
}

function recordAllocationChange(picks, model) {
  if (!picks.start) return;
  const evidence = allocationEvidence(model, picks.start, picks.point, picks.lock);
  if (evidence) picks.changes.push(evidence);
  picks.start = null;
}

document.addEventListener('input', event => {
  if (!event.target.matches('[data-allocation]')) return;
  const { model, picks } = allocationContext();
  const index = Number(event.target.dataset.allocation);
  picks.start ??= picks.point;
  picks.point = allocationRange(model, picks.point, index, picks.lock).assign(Number(event.target.value));
  refreshAllocation();
});

document.addEventListener('change', event => {
  if (!event.target.matches('[data-allocation]')) return;
  const { model, picks, work } = allocationContext();
  recordAllocationChange(picks, model);
  if (work) update({ ...game, current: { ...game.current, draft: { point: picks.point, changes: picks.changes, simplex: simplexStudy } } });
});


function resetPeriod() {
  companyMeeting = newMeeting();
  order = [];
  offerChoice = null;
  companyChoices = new Map();
  simplexStudy = newSimplex();
  bellmanMarks = new Map();
  bellmanMessage = '';
  bellmanHorizon = guidedStage() ? 2 : 3;
  reversePath = [];
  historyIndex = -1;
}

function restartCampaign() {
  if (!game || overlay !== 'restart') return;
  const state = game;
  clearTimeout(workTimer);
  clearInterval(progressTimer);
  closeOverlay();
  restartOrigin = '';
  update(null);
  resetPeriod();
  const setup = () => {
    $('#app').inert = false;
    $('#office').classList.remove('restarting');
    office.position('board');
    render();
    showOverlay('setup');
  };
  if (!settings.motion) {
    setup();
    return;
  }
  $('#app').inert = true;
  $('#office').classList.add('restarting');
  office({ scenario: scenarioId, director: directorsById[directorId], state, animated: false, duration: 0 });
  office.jumpOut(setup);
}

document.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  const { action, value } = target.dataset;
  switch (action) {
    case 'director': directorId = value; render(); renderOverlay(); break;
    case 'scenario': scenarioId = value; render(); renderOverlay(); break;
    case 'home': closeOverlay(); break;
    case 'close': dismissOverlay(); break;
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
      else closeOverlay();
      break;
    case 'setup': showOverlay('setup'); break;
    case 'letter': showOverlay('letter'); break;
    case 'start': update(newGame(scenarioId, directorId, crypto.getRandomValues(new Uint32Array(1))[0])); render(); showOverlay('letter'); break;
    case 'grant': update(acceptGrant(game)); resetPeriod(); playSound(); render(); openDevelopment(); break;
    case 'development':
      if (game?.phase === 'development' && overlay !== 'practice') visit('board', openDevelopment);
      else openDevelopment();
      break;
    case 'board':
      if (game?.phase === 'production' && overlay !== 'practice') visit('team', openBoard);
      else openBoard();
      break;
    case 'stage-tree': if (game && game.phase !== 'letter' && game.phase !== 'running') visit('archive', () => showOverlay('stage-tree')); break;
    case 'shop': if (game?.phase === 'production') visit('shop', () => showOverlay('shop')); break;
    case 'calendar': if (game?.phase === 'production' && game.stageGoal) showOverlay('calendar'); break;
    case 'buy-equipment':
      if (update(buyEquipment(game, value))) {
        companyMeeting.lock = null;
        simplexStudy = newSimplex();
        playSound(); render(); renderOverlay();
      }
      break;
    case 'review':
      if (update(setReview(game, !game.current.work.review))) {
        companyMeeting.lock = null;
        simplexStudy = newSimplex();
        if (game.current.work.review && companyMeeting.point[0] < 2) companyMeeting.point = [2, companyMeeting.point[1]];
        renderOverlay();
      }
      break;
    case 'simplex-begin':
    case 'simplex-direction':
    case 'simplex-limit':
    case 'simplex-step': applySimplex(action, value); break;
    case 'lock-hours': {
      const { model, picks } = allocationContext();
      picks.lock = picks.lock === value ? null : availableLock(model, picks.point, value) ? value : null;
      refreshAllocation();
      break;
    }
    case 'offers': visit('board', () => showOverlay('offers')); break;
    case 'stage-goal': {
      const choice = chooseStageGoal(game, value);
      if (choice !== game && update({ ...choice, stageComparison: scheduleOptions(choice) })) { render(); openDevelopment(); }
      break;
    }
    case 'practice': showOverlay('practice'); break;
    case 'markets': exercise = 'markets'; showOverlay('practice'); break;
    case 'exercise': exercise = value; renderOverlay(); break;
    case 'short-hours': shortHours = !shortHours; lessonMeeting = newMeeting(); renderOverlay(); break;
    case 'lesson-budget': lessonBudget = Number(value); lessonPath = []; renderOverlay(); break;
    case 'horizon':
      lessonHorizon = Number(value);
      lessonPath = [];
      renderOverlay();
      break;
    case 'development-horizon':
      bellmanHorizon = Number(value);
      bellmanMarks.clear();
      reversePath = [];
      bellmanMessage = '';
      forecastCache = null;
      saveDevelopment();
      renderOverlay();
      break;
    case 'reverse-end':
      if (overlay === 'practice') lessonPath = [value];
      else reversePath = [value];
      renderOverlay();
      break;
    case 'reverse-parent': {
      const separator = value.indexOf(':');
      const path = overlay === 'practice' ? lessonPath : reversePath;
      const expanded = [...path.slice(0, Number(value.slice(0, separator)) + 1), value.slice(separator + 1)];
      if (overlay === 'practice') lessonPath = expanded;
      else reversePath = expanded;
      renderOverlay();
      break;
    }
    case 'bellman-select': {
      const separator = value.indexOf(':');
      const { rows } = getDevelopmentForecast();
      const row = rows[Number(value.slice(0, separator))];
      if (!row) break;
      const result = recordBellman(row.node, value.slice(separator + 1), bellmanMarks);
      bellmanMessage = result.ok ? (result.value === null ? 'Продолжение недоступно.' : `Записано ${money(result.value)}. Эта сумма подставлена в предыдущую развилку.`)
        : result.error ?? `Выбрано ${money(result.value)}. ${guidedStage() ? `В этом состоянии можно получить ${money(result.best)}.` : 'Проверьте остальные продолжения.'}`;
      if (result.ok) saveDevelopment();
      renderOverlay();
      if (result.ok && guidedStage()) dialog.querySelector('.worksheet-node[open]')?.scrollIntoView({ block: 'nearest' });
      break;
    }
    case 'pick-branch': chooseBranch(value); break;
    case 'approve': {
      const id = companyChoices.get('');
      const { root } = getDevelopmentForecast();
      const branch = root.branches.find(item => item.action.id === id);
      if (!branch || (root.branches.filter(item => item.child).length > 1 && !branch.outcome.work.overdue && !bellmanMarks.has(root.id))) break;
      const calculation = { horizon: root.remaining, value: branch.value, optimum: root.value, filled: bellmanMarks.size };
      if (update(commitInvestment(game, id, calculation))) {
        playSound(); render();
        if (game.phase === 'end') showEnding();
        else closeOverlay();
      }
      break;
    }
    case 'launch':
      if (!simplexReady()) break;
      recordAllocationChange(companyMeeting, game.current.work.model);
      if (update(launch(game, companyMeeting.point, companyMeeting.changes))) {
        closeOverlay(); playSound(); render(); startAnimation();
      }
      break;
    case 'finish': finish(); break;
    case 'event': if (game?.phase === 'event') visit('laptop', () => showOverlay('event')); break;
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
    case 'ending-replay': if (game?.phase === 'end') showEnding(); break;
    case 'history-period': historyIndex = Number(value); renderOverlay(); break;
    case 'next':
      update(nextPeriod(game)); resetPeriod(); playSound(); render();
      if (game.phase === 'end') showEnding(); else closeOverlay();
      break;
    case 'restart':
      if (game && overlay !== 'restart') {
        restartOrigin = overlay;
        showOverlay('restart');
        dialog.querySelector('.dialog-foot [data-action="close"]').focus();
      }
      break;
    case 'reset-campaign': restartCampaign(); break;
  }
});

dialog.addEventListener('cancel', event => { event.preventDefault(); dismissOverlay(); });
if (game?.phase === 'production' && game.current.draft) {
  companyMeeting.point = game.current.draft.point;
  companyMeeting.changes = game.current.draft.changes;
  simplexStudy = game.current.draft.simplex ?? newSimplex();
}
if (guidedStage()) bellmanHorizon = 2;
if (game?.phase === 'development' && game.developmentDraft) {
  bellmanHorizon = game.developmentDraft.horizon;
  bellmanMarks = new Map(game.developmentDraft.marks);
  reversePath = game.developmentDraft.path;
}
render();
if (game?.phase === 'running') finish();
