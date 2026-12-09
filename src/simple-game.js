import {
  buyLesson, developmentDetails, exchangeTokens, finishShift, forecastDevelopment, forecastPrice, freeForecasts,
  launchPlan, lessons, locationNames, manualTokens, newCampaign, newProfile, openDevelopmentPlan,
  nextShift, restoreShiftPrices, settleShift, shiftDetails, stageCount, stageEvent, startShift, takeEvent, tokenPackCost, useDemo,
} from './campaign.js';
import { allocationScore, allocationTable, continuationPairs, pairAnswered } from './bellman.js';
import { portrait } from './portrait.js';
import { directors, scenarios } from './scenarios.js';
import { canEnter, leavingRows, pivotFrames, preferredPivot, ratios, tableauPlan } from './tableau.js';
import { vertices } from './optimization.js';
import { makeOffice } from './scene.js';
import { icon } from './icons.js';
import { storyEnding, storyFirstRoute, storyInternational, storyOutput, storyStage, worldReserve } from './story.js';

const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const key = 'first-office-simple-v1';
const preferenceKey = 'first-office-options-v1';
const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const number = value => fmt.format(value);
const money = value => (value < 0 ? '−' : '') + '$' + number(Math.abs(value));
const signed = value => (value > 0 ? '+' : '') + money(value);
const names = ['Продукт', 'Заказы', 'Своб. разработки', 'Своб. проверки'];
const openingDreams = {
  studio: '«Островная почта» станет студией игр. Хочу сделать игру о курьерах на летающих островах.',
  social: '«Рядом» станет соцсетью для соседей. Хочу помочь людям находить друг друга и запускать районные проекты.',
  lab: '«Контур» станет лабораторией прикладного ИИ. Хочу научить камеры замечать дефекты на производстве.',
};
$('#app').classList.add('simple-ui');

function read(name) {
  try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
}

function write(name, value) {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch {}
}

const savedProfile = read(key) ?? newProfile();
let profile = { ...savedProfile, campaign: restoreShiftPrices(savedProfile.campaign) };
const settings = { motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, sound: false, ...read(preferenceKey) };
const game = () => profile.campaign;
const save = next => { profile = next; write(key, next); };
const saveGame = campaign => save({ ...profile, campaign });
let company = game()?.company ?? 'studio';
let director = game()?.director ?? 'lera';
let view = '';
const initialExercise = { step: 0, draft: [null, null, null], remainder: 4, answers: {}, solved: [] };
const exerciseOf = current => current.developmentExercise ?? initialExercise;
let note = '';
const rowAnimationDuration = 3300;
let pivotTimer;
let pivotAnimating = false;
let lastCalculation = null;
let demoTimer;
let releaseTimer;
let audio;
let returningFocus;

const office = makeOffice($('#scene'), {
  board: $('#board-pin'), team: $('#team-pin'), laptop: $('#laptop-pin'), shop: $('#shop-pin'), archive: $('#archive-pin'),
}, $('#office-speech'), { tokenShop: true });

function button(label, action, value = '', style = 'secondary', disabled = false, pressed) {
  return `<button type="button" class="${style}" data-simple="${action}" data-value="${value}"${disabled ? ' disabled' : ''}${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}>${label}</button>`;
}

function chime() {
  if (!settings.sound) return;
  audio ??= new Audio(new URL('../assets/confirm.wav', import.meta.url));
  audio.currentTime = 0;
  audio.volume = .42;
  audio.play().catch(() => {});
}

function officePin(id, visible, action, text, glyph, attention = false) {
  const element = $(id);
  element.hidden = !visible;
  element.dataset.simple = action;
  element.innerHTML = `<i>${icon(glyph, 15)}</i><span>${text}</span>${attention ? '<strong class="development-alert" aria-hidden="true">!</strong><span class="visually-hidden">Выберите первый план развития</span>' : ''}`;
}

function paintOffice() {
  const current = game();
  const active = !!current;
  const phase = current?.phase;
  const introPending = current?.introPending;
  const firstPlan = phase === 'development' && current.chapter === 0;
  const sceneState = active ? {
    phase, level: current.chapter + 1, market: current.location, index: current.shift, upgraded: !!current.rental,
    equipment: current.rental ? { id: current.rental === 'check' ? 'bench' : 'tools', ready: 0 } : null,
    result: current.bankrupt ? { id: 'bankrupt' } : null,
  } : null;
  dialog.classList.toggle('no-motion', !settings.motion);
  $('#app').classList.toggle('no-motion', !settings.motion);
  $('#office').dataset.company = company;
  $('#office').dataset.level = sceneState?.level ?? 1;
  $('#office').dataset.market = current?.location ?? 'university';
  $('#office').classList.toggle('closed', !!current?.bankrupt);
  $('#topbar').innerHTML = `<div class="brand"><span class="brand-icon">${icon('office', 23)}</span><strong>Первый офис</strong></div>
    <nav aria-label="Разделы игры">${active ? button('Развитие', 'development', '', 'simple-nav') + button('Разбор смен', 'archive', '', 'simple-nav') : ''}</nav>
    <div class="top-tools">${button(icon(settings.sound ? 'sound' : 'mute', 17) + '<span class="visually-hidden">Звук</span>', 'sound', '', 'icon-button', false, settings.sound)}
      <div class="cash-pill">${icon('cash', 18)}<span><small>КАССА</small><strong>${money(current?.cash ?? 0)}</strong></span></div></div>`;
  $('#workspace-heading').innerHTML = `<div><p class="eyebrow"><span></span>${scenarios[company].kind}</p><h1>${scenarios[company].name}</h1></div>
    <p class="workspace-period">${active ? `<strong>${stageLabel(current)}</strong><br>${locationNames[current.location]} · Смена ${current.shift + 1} из 3` : 'Грант на первый офис · $5 000'}</p>`;
  officePin('#board-pin', active && !introPending, 'development', 'Развитие', 'chart', firstPlan);
  officePin('#team-pin', phase === 'production', 'work', 'Команда', 'team');
  officePin('#laptop-pin', phase === 'event', 'event', 'Новое событие', 'mail');
  officePin('#shop-pin', active && !introPending, 'store', 'Жетоны', 'cash');
  officePin('#archive-pin', active && current.history.length > 0 && phase !== 'running', 'archive', 'Разбор смен', 'flag');
  $('#office-caption').innerHTML = `<span>${active ? locationNames[current.location] : 'Новая компания'}</span>
    <span>${phase === 'running' ? '<i class="pulse"></i> Команда работает' : active ? (current.chapter + 2) + ' в команде' : ''}</span>`;
  $('#metrics').innerHTML = `<article><span class="metric-icon sage">${icon('play', 17)}</span><div><small>Автопоказы</small><strong>${current?.demos ?? 3}</strong></div></article>
    <article><span class="metric-icon sand">${icon('cash', 17)}</span><div><small>Жетоны</small><strong>${profile.tokens}</strong></div></article>`;
  const action = introPending ? ['Пропустить вступление', 'skip-prologue'] : {
    development: ['К развитию', 'development'], production: ['К команде', 'work'], running: ['Пропустить анимацию', 'finish'],
    event: ['К ноутбуку', 'event'], report: ['Итог смены', 'report'], end: ['Итог кампании', 'report'],
  }[phase] ?? ['Начать кампанию', 'setup'];
  $('#control').innerHTML = button(action[0], action[1], '', 'primary');
  $('#footer').innerHTML = `${active ? button('Начать заново', 'restart', '', 'text-button') : ''}
    ${button(settings.motion ? 'Анимация вкл.' : 'Анимация выкл.', 'motion', '', 'text-button motion', false, settings.motion)}
    ${button('Магазин жетонов', 'store', '', 'text-button')}`;
  office({ scenario: company, director: directors.find(person => person.id === director), state: sceneState,
    animated: phase === 'running' && settings.motion, duration: 3100 });
}

function layout(title, label, body, foot = '') {
  return `<header class="dialog-head"><div><p class="eyebrow"><span></span>${label}</p><h2 id="dialog-title">${title}</h2></div>
    ${button(icon('close', 22) + '<span class="visually-hidden">Закрыть</span>', 'close', '', 'icon-button')}</header>
    <div class="dialog-body">${body}</div>${foot ? `<footer class="dialog-foot">${foot}</footer>` : ''}`;
}

function open(name) {
  if (!dialog.open) returningFocus = document.activeElement;
  note = '';
  view = name;
  paintDialog();
  if (!dialog.open) dialog.showModal();
  scheduleDemo();
}

function close() {
  clearTimeout(demoTimer);
  clearTimeout(pivotTimer);
  pivotAnimating = false;
  dialog.close();
  view = '';
  if (returningFocus?.isConnected) returningFocus.focus();
}

function paintDialog() {
  const current = document.activeElement?.dataset;
  const scroll = dialog.querySelector('.dialog-body')?.scrollTop ?? 0;
  dialog.dataset.view = 'simple-' + view;
  const templates = { setup, development, work, event, store, report, archive, restart };
  dialog.innerHTML = templates[view]();
  dialog.querySelector('.dialog-body').scrollTop = scroll;
  if (current?.simple) {
    const focus = [...dialog.querySelectorAll('button')].find(element =>
      element.dataset.simple === current.simple && element.dataset.value === current.value && !element.disabled);
    focus?.focus({ preventScroll: true });
  }
}

function render() {
  paintOffice();
  if (dialog.open) paintDialog();
}

function setup() {
  return layout('Открыть первый офис', 'НОВАЯ КАМПАНИЯ', `
    <div class="simple-choices">${Object.values(scenarios).map(item =>
      button(`<strong>${item.name}</strong><small>${item.kind}</small>`, 'company', item.id, 'simple-choice', false, item.id === company)).join('')}</div>
    <div class="simple-persons">${directors.map(item =>
      button(portrait(item) + `<span class="director-label">${item.name}</span><span class="choice-dot"></span>`, 'director', item.id, 'director', false, item.id === director)).join('')}</div>
    <p class="simple-callout">Грант $5 000 поможет открыть офис и провести первые смены.</p>`,
    button('Получить грант', 'start', '', 'primary'));
}

function playPrologue() {
  const app = $('#app');
  const outcome = $('#office-outcome');
  const selected = directors.find(person => person.id === director);
  const years = director === 'lera' ? 'Три года' : 'Два года';
  const thought = `${selected.name}\n${years} мечтаю открыть своё дело. ${openingDreams[company]}`;
  render();
  office.prologue(thought, settings.motion, phase => {
    app.dataset.prologue = phase;
    if (phase === 'thought') $('#announcement').textContent = thought;
    if (phase === 'dream') $('#announcement').textContent = 'Директор представляет будущий офис.';
    if (phase === 'year') {
      outcome.innerHTML = '<div class="prologue-year">Год спустя</div>';
      $('#announcement').textContent = 'Год спустя';
    }
  }, endPrologue);
  $('#control button').focus({ preventScroll: true });
}

function endPrologue() {
  if (!game()?.introPending) return;
  saveGame({ ...game(), introPending: false });
  office.position('board');
  delete $('#app').dataset.prologue;
  $('#office-outcome').textContent = '';
  render();
  $('#announcement').textContent = 'Офис открыт. Выберите первый план на доске «Развитие».';
  $('#board-pin').focus({ preventScroll: true });
}

function updateExercise(current, changes) {
  saveGame({ ...current, developmentExercise: { ...exerciseOf(current), ...changes } });
}

function remaindersFor(table) {
  return table[0][4].choices.map(choice => 4 - choice.units);
}

function developmentHint(chapter, { titles, rewards }, exercise, example) {
  const { step, draft, remainder, answers } = exercise;
  const headings = ['Начните с конца', 'Посчитайте варианты Б и В', 'Сравните планы целиком'];
  let text;
  if (step === 0) {
    text = `Начните с направления В «${titles[2]}». Когда осталось только оно, все нераспределённые пакеты идут туда.
      Например, в строке 1 и столбце В стоит ${rewards[2][1]}: один пакет даёт ${rewards[2][1]} очк.`;
  } else if (step === 1) {
    const checked = continuationPairs(rewards, remainder).every(pair => pairAnswered(pair, answers[remainder]?.[pair.units]));
    text = checked
      ? 'Теперь сравните суммы допустимых пар. Запомните максимум для этого остатка. Он понадобится на следующем шаге, когда вы будете сравнивать планы с разными вложениями в А.'
      : `У каждой пары свои числа для Б и В. Для пары ${example.units} + ${example.rest}
        возьмите ${example.income} из столбца Б и ${example.future} из столбца В.
        Сумма: ${example.income} + ${example.future} = ${example.total}. Остальные допустимые пары посчитайте так же. Если пара нарушает условие, отметьте её крестиком.`;
  } else {
    text = draft[0] === null
      ? 'Начните с А. Вычтите вложение в А из общего запаса. Сравните отдачу А с лучшими результатами Б и В, которые вы нашли для остатков.'
      : 'Выберите вложение в Б и проверьте, сколько осталось для В. Сложите отдачу трёх направлений, чтобы оценить план. Нажатие на В откроет итог.';
  }
  const heading = `Шаг ${step + 1} из 3 · ${headings[step]}`;
  return chapter < 2
    ? `<div class="simple-callout bellman-hint" role="status"><strong>${heading}</strong><p>${text}</p></div>`
    : `<details class="simple-callout bellman-hint"><summary>Подсказка · ${heading}</summary><p>${text}</p></details>`;
}

function continuationExercise(rewards, table, exercise, example) {
  const { remainder, solved, answers } = exercise;
  const remainders = remaindersFor(table);
  const pairs = continuationPairs(rewards, remainder);
  const entered = answers[remainder] ?? [];
  const checked = pairs.every(pair => pairAnswered(pair, entered[pair.units]));
  return `<div class="simple-toolbar"><strong>Осталось пакетов</strong><div class="segmented" aria-label="Остаток">
    ${remainders.map(left => button(`${left}${solved.includes(left) ? ' ✓' : ''}`, 'remainder', left, '', false, remainder === left)).join('')}</div>
    <span>Проверено остатков: ${solved.length} из ${remainders.length}</span></div>
    <div class="tableau-scroll"><table class="bellman-table"><thead><tr><th>Б</th><th>В</th><th>Сумма очков</th><th>Исключить</th></tr></thead>
      <tbody>${pairs.map(pair => {
        const { units, rest } = pair;
        const excluded = entered[units] === 'excluded';
        const invalid = entered.length && !pairAnswered(pair, entered[units]);
        return `<tr${example?.units === units ? ' class="bellman-example"' : ''}>
          <td>${units}</td><td>${rest}</td><td><input class="bellman-answer" id="bellman-answer-${units}" type="number" step="1"
            aria-label="Сумма очков для Б ${units} и В ${rest}" value="${excluded ? '' : entered[units] ?? ''}"${excluded ? ' disabled' : ''}
            ${invalid && !excluded ? 'aria-invalid="true"' : ''}></td>
          <td>${button(`<span aria-hidden="true">×</span><span class="visually-hidden">Исключить пару Б ${units} и В ${rest}</span>`,
            'exclude-pair', units, 'bellman-exclude' + (invalid && excluded ? ' incorrect' : ''), false, excluded)}</td></tr>`;
      }).join('')}</tbody></table></div>
    ${button('Проверить суммы', 'check-sums')}
    ${checked ? `<p>Выберите допустимую пару с наибольшей суммой.</p>
      <div class="simple-choices bellman-options">${table[1][remainder].choices.map(choice =>
        button(`Б: ${choice.units} · В: ${remainder - choice.units} · ${choice.value} очк.`, 'check-development', choice.units, 'simple-choice')).join('')}</div>` : ''}`;
}

function openedPlan(current, draft) {
  return current.cashForecast?.plan.every((units, index) => units === draft[index]);
}

function cashForecast(current, draft, finalTitle) {
  const forecast = current.cashForecast;
  const opened = openedPlan(current, draft);
  const fresh = opened && forecast.opening - forecast.fee === current.cash;
  const fee = forecastPrice(current);
  const free = freeForecasts - (current.forecastCount ?? 0);
  return `<div class="simple-callout story-brief">
    ${button('Пересчитать кассу', 'forecast-cash')}
    ${fresh ? `<p>До открытия: ${money(forecast.opening)} · Отдача плана: ${money(forecast.revenue)} · Вход: ${money(forecast.cost)}
      ${forecast.fee ? `· Открытие результата: ${money(forecast.fee)}` : ''}</p>
      <p>Ожидаемый остаток: <strong>${money(forecast.balance)}</strong></p>`
      : opened ? '<p>Касса изменилась. Можно бесплатно обновить расчёт.</p>'
        : `<p>Итог открывается при выборе в «${finalTitle}». ${fee ? `Открытие стоит ${money(fee)}.` : `Бесплатных открытий осталось: ${free}.`}</p>`}
    ${!opened && current.cash < fee ? `<p>В кассе не хватает денег на открытие.</p>
      ${forecast ? button('Вернуться к открытому плану', 'restore-plan') : ''}` : ''}
  </div>`;
}

function stageLabel(game) {
  return `Этап ${game.chapter + 1} из ${stageCount} · ${storyStage(game).title}`;
}

function storyBrief(game, titles) {
  const stage = storyStage(game);
  let requirements = '';
  if (game.chapter === 0) {
    const { column, minimum, primary, fallback } = storyFirstRoute(game);
    requirements = `Если выделить направлению «${titles[column]}» минимум ${minimum} пак., следующий этап — «${storyStage(game, primary).title}». Иначе — «${storyStage(game, fallback).title}».`;
  }
  if (game.chapter === 1) {
    const { score, job, output } = storyInternational(game);
    requirements = `Для этапа «${storyStage(game, 'world').title}» нужны план от ${score} очков, выпуск за этап как минимум ${storyOutput(game, job, output)} и запас в кассе от ${money(worldReserve)} после смен.`;
  }
  return `<div class="simple-callout story-brief"><p>${stage.brief}</p>${requirements ? `<p>${requirements}</p>` : ''}</div>`;
}

function development() {
  const current = game();
  const { rewards, titles, cost, rate } = developmentDetails(current);
  const table = allocationTable(rewards);
  const label = stageLabel(current);
  const plan = current.development?.findLast(item => item.location === current.location);
  if (current.phase !== 'development') {
    return layout('Развитие', label, storyBrief(current, titles) + (plan ? `<div class="bellman-path">${titles.map((title, i) =>
      `<div><strong>${title}</strong><b>${plan.plan[i]} пак.</b><small>+${rewards[i][plan.plan[i]]} очк.</small></div>`).join('')}</div>
      <p class="simple-callout">Развитие принесло ${signed(plan.profit)}. План: ${plan.score} из ${plan.value} очков.</p>`
      : '<p>Решения по развитию открываются при переходе на новый рынок.</p>'));
  }
  const exercise = exerciseOf(current);
  const { step: developmentStep, draft } = exercise;
  const columns = ['А', 'Б', 'В'];
  const rules = ['0 или от 2', 'от 1', 'от 0'];
  const remaining = 4 - draft.reduce((sum, units) => sum + (units ?? 0), 0);
  const score = openedPlan(current, draft) ? allocationScore(rewards, draft) : null;
  const openingFee = forecastPrice(current);
  const example = continuationPairs(rewards, exercise.remainder).at(-1);
  const showExample = current.chapter < 2 && developmentStep === 1;
  return layout('Развитие', label, `
    ${storyBrief(current, titles)}
    ${developmentHint(current.chapter, { titles, rewards }, exercise, example)}
    <div class="simple-toolbar"><strong>4 пакета на развитие</strong><span>Вход ${money(cost)} · 1 очко = ${money(rate)}</span></div>
    <div class="tableau-scroll"><table class="bellman-table"><thead><tr><th>Пакеты</th>${titles.map((title, i) =>
      `<th>${columns[i]}. ${title}<small>${rules[i]}</small></th>`).join('')}</tr></thead>
      <tbody>${Array.from({ length: 5 }, (_, units) => `<tr><th>${units}</th>${rewards.map((row, i) =>
        `<td${(i === 2 && developmentStep === 0) || (showExample && ((i === 1 && units === example.units) || (i === 2 && units === example.rest))) ? ' class="bellman-lit"' : ''}>${i === 0 && units === 1 || i === 1 && units === 0 ? '·' : row[units]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${developmentStep === 1 ? continuationExercise(rewards, table, exercise, showExample ? example : null) : ''}
    ${developmentStep === 2 ? `<div class="bellman-path">${[0, 1, 2].map(i => {
      const earlier = draft.slice(0, i);
      const left = 4 - earlier.reduce((sum, units) => sum + (units ?? 0), 0);
      const ready = earlier.every(units => units !== null);
      const choices = ready ? table[i][left]?.choices ?? [] : [];
      return `<div><strong>${titles[i]}</strong><div class="segmented" aria-label="${titles[i]}">${choices.map(choice =>
        button(i === 2 ? `${choice.units} пак. · ${score !== null ? 'открыто' : openingFee ? money(openingFee) : 'бесплатно'}` : choice.units,
          'allocate', `${i}:${choice.units}`, '', i === 2 && (score !== null || current.cash < openingFee), draft[i] === choice.units)).join('')}</div>
        <small>${draft[i] === null ? (ready ? 'Выберите пакеты' : 'Ждёт предыдущего выбора') : '+' + rewards[i][draft[i]] + ' очк.'}</small></div>`;
    }).join('')}</div>
      <p class="simple-callout">${score === null ? 'Осталось распределить: ' + remaining : `План: ${score} очк.${current.chapter === 0 ? ' · ' + storyStage(current, storyFirstRoute(current, draft).location).title : ''}`}</p>` : ''}
    ${cashForecast(current, draft, titles[2])}
    ${note ? `<p class="feedback" role="status">${note}</p>` : ''}`,
    developmentStep === 0 ? button('Дальше: посчитать для Б и В', 'development-step', '', 'primary')
      : developmentStep === 2 ? button('Подтвердить план', 'invest', '', 'primary', score === null) : '');
}

function pointGraph(plan, hours, trace) {
  const model = { limits: [{ a: [-1, 0], max: 0 }, { a: [0, -1], max: 0 },
    { a: [2, 1], max: hours[0] }, { a: [1, 2], max: hours[1] }] };
  const polygon = vertices(model);
  const [xMax, yMax] = [0, 1].map(i => Math.max(1, ...polygon.map(point => point[i])));
  const pos = ([x, y]) => [26 + x * 156 / xMax, 108 - y * 87 / yMax];
  const [cx, cy] = pos(plan.quantities);
  return `<svg class="tableau-graph" viewBox="0 0 202 133" role="img" aria-label="Допустимые планы. Продукт ${number(plan.quantities[0])}, заказы ${number(plan.quantities[1])}">
    <path d="M26 12v96h166" fill="none" stroke="#7c9682"/>
    <polygon points="${polygon.map(point => pos(point).join(',')).join(' ')}" fill="#dcebd9" stroke="#65987a" stroke-width="1.5"/>
    <polyline points="${trace.map(point => pos(point).join(',')).join(' ')}" fill="none" stroke="#bc8957" stroke-width="1.7" stroke-dasharray="3 2"/>
    <circle cx="${cx}" cy="${cy}" r="4.5" fill="#305c46" stroke="#fff" stroke-width="1.5"/>
    <text x="26" y="10">Заказы</text><text x="146" y="126">Продукт</text></svg>`;
}

function calculationFrame(work, frames, index) {
  const step = frames[index];
  const before = (frames[index - 1]?.tableau ?? work.tableau).rows[step.row];
  return { ...step, before, normalized: frames[0].tableau.rows[work.row] };
}

function moveOutcome(game, launch) {
  const { work } = game;
  if (work.column === null) return '';
  const row = work.row ?? leavingRows(work.tableau, work.column)[0];
  const next = pivotFrames(work.tableau, row, work.column).at(-1)?.tableau;
  if (!next) return '';
  const change = launchPlan({ ...game, work: { ...work, tableau: next } }).sales - launch.sales;
  if (!change) return 'Выручка за смену не изменится.';
  return `Выручка за смену ${change > 0 ? 'вырастет' : 'снизится'} на ${money(Math.abs(change))}.`;
}

function work() {
  const current = game();
  const active = current.work;
  const details = shiftDetails(current);
  const cursor = active.pivotStep ?? 0;
  const frames = cursor ? pivotFrames(active.tableau, active.row, active.column) : [];
  const inProgress = cursor > 0;
  const pivotDisplay = inProgress ? calculationFrame(active, frames, cursor - 1) : null;
  const display = pivotDisplay?.tableau ?? active.tableau;
  const plan = tableauPlan(active.tableau);
  const complete = !inProgress && plan.optimal;
  const launch = launchPlan(current);
  const teaching = !current.history.length || active.mode === 'demo';
  const manual = active.mode === 'manual';
  const stage = complete && active.column === null ? 'План приносит наибольшую выручку. Можно запустить смену или попробовать другой ход.'
    : active.column === null ? '1. Выберите в строке «Выручка», какую работу увеличить, чтобы улучшить финансовый результат смены.'
      : active.row === null ? '2. Выберите ресурс, который закончится первым. Его отношение — наименьшее.'
        : !active.pivot ? '3. Нажмите ячейку на пересечении строки и столбца.'
          : '4. Пересчитайте опорную строку.';
  const step = pivotDisplay ?? lastCalculation;
  const guidance = step?.operation === 'normalize' ? 'Делим опорную строку на ' + number(step.divisor) + '.'
    : !step ? stage : step.factor === 0 ? 'В этой строке уже стоит ноль.'
      : `${step.factor > 0 ? 'Вычитаем' : 'Прибавляем'} опорную строку, умноженную на ${number(Math.abs(step.factor))}.`;
  const waiting = !manual || inProgress;
  const automatic = active.mode === 'demo' || active.pivotAutomatic;
  const outcome = manual && !inProgress ? moveOutcome(current, launch) : '';
  const ratiosText = active.column === null ? [] : ratios(active.tableau, active.column);
  const ratioText = row => ratiosText[row] === null ? '—'
    : `${number(active.tableau.rows[row][4])} ÷ ${number(active.tableau.rows[row][active.column])} = ${number(ratiosText[row])}`;
  const cell = (value, row, column) => {
    const selected = column === active.column || row === active.row || row === pivotDisplay?.row;
    const style = `tableau-cell${selected ? ' lit' : ''}${column === active.column && row === active.row ? ' pivot-cell' : ''}`;
    const clickableColumn = row === 2 && column < 4 && active.column === null;
    const clickablePivot = row < 2 && column < 4 && active.row !== null && !active.pivot;
    return `<td class="${style}">${clickableColumn || clickablePivot
      ? button(number(value), clickableColumn ? 'column' : 'pivot', clickableColumn ? column : `${row}:${column}`, 'tableau-selector', waiting)
      : number(value)}</td>`;
  };
  const rowLabel = row => row === 2 ? 'Выручка' : `Строка ${row + 1}`;
  const calculation = step ? `<div class="simplex-calculation${pivotAnimating ? ' animating' : ''}" role="status"><strong>${rowLabel(step.row)}${inProgress ? ` · ${cursor} из ${frames.length}` : ''}</strong>
    <span>${guidance}</span><div class="calculation-cells">${step.tableau.rows[step.row].map((value, column) => {
      const old = step.before[column];
      const expression = step.operation === 'normalize' ? `${number(old)} ÷ ${number(step.divisor)}`
        : `${number(old)} − (${number(step.factor)} × ${number(step.normalized[column])})`;
      return `<div style="--cell-delay:${column * 450}ms"><small>${column === 4 ? 'Итог' : names[column]}</small>
        <b>${expression} = ${number(value)}</b></div>`;
    }).join('')}</div></div>` : '';
  return layout('Симплекс', 'ПЛАН СМЕНЫ',
    `<div class="simple-toolbar"><span>Разработка ${details.hours[0]} ч · Проверка ${details.hours[1]} ч</span>
      ${button(`Автопоказ · ${current.demos}`, 'demo', '', 'secondary small-button', !current.demos || waiting || complete)}</div>
    ${(teaching || active.column !== null || complete) && !inProgress ? `<p class="simple-callout" aria-live="polite">${stage}</p>` : ''}
    ${outcome ? `<p class="simple-callout" role="status">${outcome}</p>` : ''}
    <div class="tableau-layout"><div class="tableau-scroll"><table class="simple-tableau"><thead><tr><th>Базис</th>
      ${names.map(name => `<th>${name}</th>`).join('')}<th>Итог</th><th>Отношение</th></tr></thead><tbody>
      ${display.rows.map((values, row) => `<tr class="${row === 2 ? 'objective' : ''}">
        <th>${row === 2 ? 'Выручка' : names[display.basis[row]]}</th>${values.map((value, column) => cell(value, row, column)).join('')}
        <td>${row < 2 && active.column !== null && !pivotDisplay
          ? button(ratioText(row), 'row', row, 'tableau-selector', waiting || active.row !== null)
          : '—'}</td></tr>`).join('')}
      </tbody></table></div><div>${pointGraph(plan, details.hours, active.trace ?? [plan.quantities])}</div></div>
    ${calculation}<div class="shift-summary"><span>Продукт <strong>${launch.point[0]}</strong></span><span>Заказы <strong>${launch.point[1]}</strong></span>
      <span>Выручка <strong>${money(launch.sales)}</strong></span><span>Прибыль <strong>${signed(launch.profit)}</strong></span></div>
    ${note ? `<p class="feedback" role="status">${note}</p>` : ''}
    ${complete && manual && !active.mistakes ? '<p class="simple-callout">Точный расчёт вручную принесёт 2 жетона.</p>' : ''}
    <details class="simple-rules"><summary>Откуда числа</summary><p>Продукт занимает 2 ч разработки и 1 ч проверки, оплата ${money(details.prices[0])}.
    Заказ занимает 1 ч разработки и 2 ч проверки, оплата ${money(details.prices[1])}. Зарплата ${money(details.salary)} за смену.</p>
    <p>Базис показывает, что сейчас считывается из столбца «Итог». В начале это свободные часы.</p></details>`,
    `${manual && !inProgress && active.column !== null ? button('Сменить столбец', 'clear-column', '', 'secondary') : ''}
    ${manual && !inProgress && active.pivot ? button('Пересчитать опорную строку', 'apply', '', 'secondary') : ''}
    ${manual && !inProgress && active.pivot && profile.upgrades.includes('recalculate') ?
      button('Автопересчёт всех строк', 'apply-auto', '', 'secondary') : ''}
    ${inProgress && !automatic && cursor < frames.length ?
      button('Пересчитать следующую строку', 'next-row', '', 'primary', pivotAnimating) : ''}
    ${button('Запустить смену', 'launch', '', 'primary', inProgress || (!current.history.length && !active.turns) || (!manual && !complete))}`);
}

function event() {
  const entry = stageEvent(game());
  return layout(entry.title, locationNames[game().location].toUpperCase(),
    `<p>${entry.detail} <strong>${signed(entry.amount)}</strong></p>`,
    button(entry.amount > 0 ? 'Получить' : 'Оплатить', 'take-event', '', 'primary'));
}

function store() {
  const active = game();
  const canExchange = exchangeTokens(profile) !== profile;
  return layout('Улучшения симплекса', `ЖЕТОНЫ · ${profile.tokens}`,
    `<div class="simple-choices">${lessons.map(lesson => {
      const bought = profile.upgrades.includes(lesson.id);
      return `<article class="simple-choice"><strong>${lesson.title}</strong><small>${lesson.detail}</small>
        ${button(bought ? 'Куплено' : `${lesson.price} жет.`, 'buy', lesson.id, 'secondary small-button', bought || buyLesson(profile, lesson.id) === profile)}</article>`;
    }).join('')}</div>
    <p class="simple-callout">Точный ручной расчёт даёт 2 жетона. Улучшения открываются на последнем этапе.</p>
    <div class="board-tools"><span>${active?.exchangeUsed ? 'Жетон уже куплен' : 'Один раз за кампанию. После покупки в кассе должна остаться сумма на зарплату.'}</span>${button(`Купить 1 жетон за ${money(tokenPackCost)}`, 'exchange', '', 'secondary', !canExchange)}</div>`);
}

function transitionReport(current, next) {
  if (current.shift !== 2 || current.chapter + 1 === stageCount) return '';
  const titles = developmentDetails(current).titles;
  if (next.bankrupt) return '<p>Команда не может оплатить переезд.</p>';
  const plan = current.development?.at(-1);
  let reason;
  if (current.chapter === 0) {
    const { column, minimum } = storyFirstRoute(current, plan?.plan);
    reason = `В направлении «${titles[column]}» — ${plan?.plan[column] ?? 0} пак. Порог для этой развилки — ${minimum}.`;
  } else {
    const { score, job, output, hasScore, hasOutput, hasReserve } = storyInternational(current);
    const missing = [
      hasScore ? '' : `план развития от ${score} очков (получено ${plan?.score ?? 0})`,
      hasOutput ? '' : `нужный выпуск — ${storyOutput(current, job, output)} (готово ${current.totals[job]})`,
      hasReserve ? '' : `запас от ${money(worldReserve)} (в кассе ${money(current.cash)})`,
    ].filter(Boolean);
    reason = missing.length ? `До международного этапа не хватило: ${missing.join(' · ')}.` :
      'План, выпуск и запас в кассе позволяют выйти на международный этап.';
  }
  return `<div class="simple-callout story-brief"><p>Следующий этап: <strong>${storyStage(next).title}</strong>. ${reason}</p>
    <p>Переезд стоит ${money(next.moving)}.</p></div>`;
}

function report() {
  const current = game();
  const result = current.history.at(-1);
  if (current.phase === 'end') {
    const [title, ending] = storyEnding(current);
    return layout(title, 'ИТОГ КАМПАНИИ', `<p class="simple-callout">${ending}</p><p>Касса <strong>${money(current.cash)}</strong>.${current.due ? ` Не хватило ${money(current.due - current.cash)} для платежа ${money(current.due)}.` : ''}</p>
      <p>Сохранено автопоказов: ${current.demos} из 3. Жетоны: ${profile.tokens}.</p>`, button('Разбор смен', 'archive', '', 'secondary', !current.history.length) + button('Начать заново', 'restart', '', 'primary'));
  }
  const next = nextShift(current);
  const stage = storyStage(current);
  const goal = stage.goal ?? (current.chapter === 1 ? storyInternational(current) : null);
  const goalTitle = stage.goal ? 'Цель этапа' : 'Выпуск для международного этапа';
  return layout('Смена завершена', stageLabel(current),
    `<p class="simple-callout">${stage.reports[current.shift]}</p>
    <p>За смену готово ${result.point.map((count, job) => storyOutput(current, job, count)).join(' и ')}.</p>
    ${goal ? `<p>${goalTitle}: <strong>${current.totals[goal.job]} / ${storyOutput(current, goal.job, goal.output)}</strong>.</p>` : ''}
    <div class="shift-summary"><span>Выручка <strong>${money(result.sales)}</strong></span><span>Зарплата <strong>${money(result.salary)}</strong></span>
    <span>Прибыль смены <strong>${signed(result.profit)}</strong></span><span>В кассе <strong>${money(current.cash)}</strong></span></div>
    ${current.shift === 0 && current.development?.at(-1) ? `<p>С плана развития в кассу: ${signed(current.development.at(-1).profit)}.</p>` : ''}
    ${result.missed ? `<p>На этой смене можно было заработать ещё ${money(result.missed)}.</p>` : ''}
    ${current.event ? `<p>Событие: ${signed(current.event)}.</p>` : ''}
    ${result.manual ? '<p class="simple-callout">Точный ручной расчёт принёс 2 жетона.</p>' : ''}
    ${transitionReport(current, next)}`,
    button(next.phase === 'end' ? 'Посмотреть итог' : 'Дальше', 'next', '', 'primary'));
}

function archive() {
  return layout('Разбор смен', 'ДОСКА', game().history.length ? `<p>Сравните прибыль и посмотрите, сколько принесла бы полная загрузка.</p>
    <div class="simple-path">${game().history.map((item, i) => `<div class="simple-path-row"><div>
      <small>${item.location ? storyStage(game(), item.location).title : 'Ранние смены'} · Смена ${i + 1}</small>
      <strong>${item.point.map((count, job) => storyOutput(game(), job, count)).join(' · ')}</strong></div>
      <div><small>Прибыль</small><b>${signed(item.profit)}</b></div>
      ${item.missed === undefined ? '' : `<div><small>Упущенная выручка</small><b>${money(item.missed)}</b></div>`}</div>`).join('')}</div>`
    : '<p>Завершённые смены появятся здесь.</p>');
}

function restart() {
  return layout('Начать заново?', 'НОВАЯ КОМПАНИЯ', '<p>Кампания, жетоны и купленные улучшения будут сброшены.</p>',
    button('Отмена', 'close') + button('Начать новую игру', 'reset', '', 'primary'));
}

function updateWork(details, check = true) {
  const current = game();
  const work = { ...current.work, ...details };
  if (check && work.mode === 'manual') {
    const next = preferredPivot(work.tableau);
    if (next && work.column === null && profile.upgrades.includes('column')) work.column = next.column;
    if (work.column !== null && work.row === null && profile.upgrades.includes('row')) {
      work.row = leavingRows(work.tableau, work.column)[0] ?? null;
    }
    if (work.row !== null && profile.upgrades.includes('pivot')) work.pivot = true;
  }
  saveGame({ ...current, work });
}

function rejectMove(hint) {
  const current = game();
  if (current.history.length) updateWork({ mistakes: (current.work.mistakes ?? 0) + 1 }, false);
  note = current.history.length ? `Ход отклонён. ${hint}` : hint;
}

function advancePivot(automatic = false) {
  const active = game().work;
  if (!active.pivot || pivotAnimating) return;
  const cursor = active.pivotStep ?? 0;
  const frames = pivotFrames(active.tableau, active.row, active.column);
  if (cursor >= frames.length) return;
  updateWork({ pivotStep: cursor + 1, pivotAutomatic: active.pivotAutomatic || automatic }, false);
  pivotAnimating = true;
  paintDialog();
  pivotTimer = setTimeout(finishPivotRow, settings.motion ? rowAnimationDuration : 0);
}

function finishPivotRow() {
  pivotAnimating = false;
  const active = game().work;
  const frames = pivotFrames(active.tableau, active.row, active.column);
  if (active.pivotStep === frames.length) {
    lastCalculation = calculationFrame(active, frames, frames.length - 1);
    const tableau = lastCalculation.tableau;
    const trace = [...(active.trace ?? [tableauPlan(active.tableau).quantities]), tableauPlan(tableau).quantities];
    updateWork({ tableau, column: null, row: null, pivot: false, pivotStep: 0,
      pivotAutomatic: false, turns: active.turns + 1, trace });
    paintDialog();
    scheduleDemo();
  } else if (active.mode === 'demo' || active.pivotAutomatic) {
    advancePivot();
  } else {
    paintDialog();
  }
}

function scheduleDemo() {
  clearTimeout(demoTimer);
  const current = game();
  if (view !== 'work' || current?.phase !== 'production') return;
  const active = current.work;
  if (active.pivotStep) {
    const total = pivotFrames(active.tableau, active.row, active.column).length;
    if (active.pivotStep === total || active.mode === 'demo' || active.pivotAutomatic) {
      pivotTimer = setTimeout(finishPivotRow, 0);
    }
    return;
  }
  if (active.mode !== 'demo') return;
  const next = preferredPivot(active.tableau);
  if (!next) return;
  demoTimer = setTimeout(() => {
    if (active.column === null) updateWork({ column: next.column }, false);
    else if (active.row === null) updateWork({ row: next.row }, false);
    else if (!active.pivot) updateWork({ pivot: true }, false);
    else { advancePivot(true); return; }
    paintDialog();
    scheduleDemo();
  }, 520);
}

function openAt(station, name) {
  const previous = game();
  if (dialog.open) close();
  if (settings.motion && office.visit(station, () => {
    if (game() === previous && !dialog.open) open(name);
  })) return;
  if (!settings.motion) office.position(station);
  open(name);
}

function finish() {
  if (game()?.phase !== 'running') return;
  clearTimeout(releaseTimer);
  saveGame(finishShift(game()));
  render();
  if (game().phase === 'report' && view !== 'restart') open('report');
}

document.addEventListener('click', event => {
  const target = event.target.closest('button[data-simple]');
  if (!target || target.disabled) return;
  const { simple: action, value } = target.dataset;
  const current = game();
  if (current?.introPending && action !== 'skip-prologue') return;
  if (view === 'work' && current?.work?.pivotStep && !['close', 'next-row'].includes(action)) return;
  switch (action) {
    case 'setup': open('setup'); return;
    case 'company': company = value; render(); return;
    case 'director': director = value; render(); return;
    case 'start':
      save({ ...newProfile(), campaign: { ...newCampaign(company, director), introPending: true } });
      chime(); close(); playPrologue(); return;
    case 'skip-prologue': endPrologue(); return;
    case 'development': openAt('board', 'development'); return;
    case 'archive': openAt('archive', 'archive'); return;
    case 'work':
      if (current?.phase === 'production') {
        if (!current.work.pivotStep) updateWork({});
        openAt('team', 'work');
      }
      return;
    case 'store': openAt('shop', 'store'); return;
    case 'event': if (current?.phase === 'event') openAt('laptop', 'event'); return;
    case 'report': open('report'); return;
    case 'restart': open('restart'); return;
    case 'close': close(); return;
    case 'sound': settings.sound = !settings.sound; write(preferenceKey, settings); chime(); break;
    case 'motion': settings.motion = !settings.motion; write(preferenceKey, settings); break;
    case 'reset': {
      clearTimeout(demoTimer); clearTimeout(releaseTimer); lastCalculation = null;
      save(newProfile()); close();
      const setup = () => { $('#app').inert = false; $('#office').classList.remove('restarting'); office.position('board'); render(); open('setup'); };
      if (settings.motion) {
        $('#app').inert = true; $('#office').classList.add('restarting');
        office({ scenario: company, director: directors.find(item => item.id === director), animated: false });
        office.jumpOut(setup);
      } else setup();
      return;
    }
    case 'development-step': updateExercise(current, { step: 1 }); break;
    case 'remainder': updateExercise(current, { remainder: Number(value) }); note = ''; break;
    case 'exclude-pair': {
      const excluded = target.getAttribute('aria-pressed') !== 'true';
      target.setAttribute('aria-pressed', String(excluded));
      dialog.querySelector(`#bellman-answer-${value}`).disabled = excluded;
      return;
    }
    case 'check-sums': {
      const exercise = exerciseOf(current);
      const { rewards } = developmentDetails(current);
      const pairs = continuationPairs(rewards, exercise.remainder);
      const entered = pairs.map(({ units }) => {
        const field = dialog.querySelector(`#bellman-answer-${units}`);
        if (field.disabled) return 'excluded';
        const amount = field.valueAsNumber;
        return Number.isFinite(amount) ? amount : null;
      });
      const correct = pairs.every(pair => pairAnswered(pair, entered[pair.units]));
      const solved = correct ? exercise.solved : exercise.solved.filter(left => left !== exercise.remainder);
      updateExercise(current, { answers: { ...exercise.answers, [exercise.remainder]: entered }, solved });
      const firstError = pairs.find(pair => !pairAnswered(pair, entered[pair.units]));
      note = '';
      if (firstError) {
        const pair = `Пара ${firstError.units} + ${firstError.rest}.`;
        note = firstError.allowed
          ? `${pair} Сложите ${firstError.income} очк. за Б и ${firstError.future} очк. за В.`
          : `${pair} Для Б требуется хотя бы один пакет. Отметьте пару крестиком.`;
      }
      break;
    }
    case 'check-development': {
      const { remainder, answers, solved } = exerciseOf(current);
      const { rewards } = developmentDetails(current);
      const table = allocationTable(rewards);
      if (!continuationPairs(rewards, remainder).every(pair => pairAnswered(pair, answers[remainder]?.[pair.units]))) return;
      if (!table[1][remainder].best.includes(Number(value))) {
        note = 'Есть допустимое продолжение с большей суммой. Сравните очки на всех кнопках под проверенной таблицей.';
        break;
      }
      const complete = [...new Set([...solved, remainder])];
      const next = remaindersFor(table).find(left => !complete.includes(left));
      updateExercise(current, { solved: complete, remainder: next ?? remainder, step: next === undefined ? 2 : 1 });
      note = '';
      break;
    }
    case 'allocate': {
      const [index, units] = value.split(':').map(Number);
      const exercise = exerciseOf(current);
      if (exercise.step !== 2) return;
      if (exercise.draft[index] === units && (index !== 2 || openedPlan(current, exercise.draft))) return;
      const draft = exercise.draft.map((previous, i) => i < index ? previous : i === index ? units : null);
      if (index === 2) {
        const next = openDevelopmentPlan(current, draft);
        if (next === current) return;
        saveGame({ ...next, developmentExercise: { ...exercise, draft } });
      } else {
        updateExercise(current, { draft });
      }
      note = '';
      break;
    }
    case 'restore-plan':
      if (current.cashForecast && exerciseOf(current).step === 2) updateExercise(current, { draft: [...current.cashForecast.plan] });
      note = '';
      break;
    case 'forecast-cash': {
      const { draft } = exerciseOf(current);
      if (openedPlan(current, draft)) saveGame(forecastDevelopment(current, draft));
      note = openedPlan(current, draft) ? '' : `Сейчас в кассе ${money(current.cash)}. Чтобы увидеть прогноз, откройте результат в последнем столбце.`;
      break;
    }
    case 'invest': {
      const { step, draft } = exerciseOf(current);
      if (step !== 2 || !openedPlan(current, draft)) return;
      const next = startShift(current, draft);
      if (next === current) { note = 'На покупку и зарплату сейчас не хватает денег.'; break; }
      saveGame(next); chime(); close(); render();
      if (next.phase === 'end') open('report');
      return;
    }
    case 'column':
      lastCalculation = null;
      if (canEnter(current.work.tableau, Number(value))) { updateWork({ column: Number(value) }); note = ''; }
      else rejectMove(current.work.tableau.basis.includes(Number(value))
        ? 'Этот столбец уже входит в текущий план. Выберите другой.'
        : 'В этом столбце нет строки, по которой можно пересчитать план.');
      paintDialog(); return;
    case 'row':
      if (leavingRows(current.work.tableau, current.work.column).includes(Number(value))) { updateWork({ row: Number(value) }); note = ''; }
      else rejectMove('Выберите минимальное отношение. Иначе план превысит доступные часы.');
      paintDialog(); return;
    case 'pivot':
      if (value === `${current.work.row}:${current.work.column}`) { updateWork({ pivot: true }); note = ''; }
      else rejectMove('Найдите клетку на пересечении строки и столбца.');
      paintDialog(); return;
    case 'clear-column':
      updateWork({ column: null, row: null, pivot: false }, false); note = ''; paintDialog(); return;
    case 'apply': note = ''; advancePivot(); return;
    case 'apply-auto':
      if (profile.upgrades.includes('recalculate')) { note = ''; advancePivot(true); }
      return;
    case 'next-row':
      if (current.work.pivotStep && !current.work.pivotAutomatic && current.work.mode === 'manual') advancePivot();
      return;
    case 'demo': lastCalculation = null; saveGame(useDemo(current)); note = ''; scheduleDemo(); break;
    case 'launch': {
      lastCalculation = null;
      const next = settleShift(profile);
      if (next === profile) return;
      save(next); chime(); close(); render();
      if (game().phase === 'end') { open('report'); return; }
      if (settings.motion) releaseTimer = setTimeout(finish, 3100);
      else finish();
      return;
    }
    case 'finish': if (current?.phase === 'running') finish(); return;
    case 'take-event': saveGame(takeEvent(current, true)); chime(); render(); open('report'); return;
    case 'next':
      saveGame(nextShift(current)); close(); render();
      if (game().phase === 'end') open('report');
      return;
    case 'buy': save(buyLesson(profile, value)); chime(); break;
    case 'exchange': save(exchangeTokens(profile)); chime(); break;
  }
  render();
});

dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
if (game()?.introPending) playPrologue();
else {
  paintOffice();
  if (game()?.phase === 'running') finish();
}
