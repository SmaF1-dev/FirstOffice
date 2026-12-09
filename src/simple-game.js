import {
  buyLesson, developmentDetails, exchangeTokens, finishShift, launchPlan, lessons, locationNames, manualTokens, newCampaign, newProfile,
  nextShift, settleShift, shiftDetails, stageCount, stageEvent, startShift, takeEvent, tokenPackCost, useDemo,
} from './campaign.js';
import { allocationScore, allocationTable } from './bellman.js';
import { portrait } from './portrait.js';
import { directors, scenarios } from './scenarios.js';
import { enteringColumns, leavingRows, pivotFrames, preferredPivot, ratios, tableauPlan } from './tableau.js';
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

let profile = read(key) ?? newProfile();
const settings = { motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, sound: false, ...read(preferenceKey) };
const game = () => profile.campaign;
const save = next => { profile = next; write(key, next); };
const saveGame = campaign => save({ ...profile, campaign });
let company = game()?.company ?? 'studio';
let director = game()?.director ?? 'lera';
let view = '';
let developmentStep = 0;
let draft = [null, null, null];
let remainder = 4;
let note = '';
let pivotDisplay = null;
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

function clearDevelopment() {
  developmentStep = 0;
  draft = [null, null, null];
  remainder = 4;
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
  const columns = ['А', 'Б', 'В'];
  const rules = ['0 или от 2', 'от 1', 'от 0'];
  const remaining = 4 - draft.reduce((sum, units) => sum + (units ?? 0), 0);
  const score = allocationScore(rewards, draft);
  const middle = table[1][remainder];
  const guide = current.chapter === 0 ? [
    `Начните с конца: один оставшийся пакет в «${titles[2]}» приносит ${rewards[2][1]} очка. Для других остатков берите числа из таблицы.`,
    'Теперь найдите, сколько Б и В могут заработать вместе. Сложите их очки и выберите лучший вариант.',
    'Решите, сколько пакетов отдать А. К очкам за А прибавьте отдачу от оставшихся пакетов у Б и В.',
  ][developmentStep] : ['Отдача последнего направления.', 'Сравните продолжения для оставшихся пакетов.',
    'Распределите четыре пакета между направлениями.'][developmentStep];
  return layout('Развитие', label, `
    ${storyBrief(current, titles)}
    <div class="simple-toolbar"><strong>4 пакета на развитие</strong><span>Вход ${money(cost)} · 1 очко = ${money(rate)}</span></div>
    <div class="tableau-scroll"><table class="bellman-table"><thead><tr><th>Пакеты</th>${titles.map((title, i) =>
      `<th>${columns[i]}. ${title}<small>${rules[i]}</small></th>`).join('')}</tr></thead>
      <tbody>${Array.from({ length: 5 }, (_, units) => `<tr><th>${units}</th>${rewards.map((row, i) =>
        `<td${i === 2 && developmentStep === 0 ? ' class="bellman-lit"' : ''}>${i === 0 && units === 1 || i === 1 && units === 0 ? '·' : row[units]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="simple-callout">${guide}</p>
    ${developmentStep === 1 ? `<div class="simple-toolbar"><strong>Осталось пакетов</strong><div class="segmented" aria-label="Остаток">${[1, 2, 4].map(left =>
      button(left, 'remainder', left, '', false, remainder === left)).join('')}</div></div>
      <div class="simple-choices bellman-options">${middle.choices.map(choice => button(
        `<strong>Б: ${choice.units} · В: ${remainder - choice.units}</strong><small>${choice.income} + ${choice.future} очк.</small>`,
        'check-development', choice.units, 'simple-choice')).join('')}</div>` : ''}
    ${developmentStep === 2 ? `<div class="bellman-path">${[0, 1, 2].map(i => {
      const earlier = draft.slice(0, i);
      const left = 4 - earlier.reduce((sum, units) => sum + (units ?? 0), 0);
      const ready = earlier.every(units => units !== null);
      const choices = ready ? table[i][left]?.choices ?? [] : [];
      return `<div><strong>${titles[i]}</strong><div class="segmented" aria-label="${titles[i]}">${choices.map(choice =>
        button(choice.units, 'allocate', `${i}:${choice.units}`, '', false, draft[i] === choice.units)).join('')}</div>
        <small>${draft[i] === null ? (ready ? 'Выберите пакеты' : 'Ждёт предыдущего выбора') : '+' + rewards[i][draft[i]] + ' очк.'}</small></div>`;
    }).join('')}</div>
      ${draft[0] !== null ? `<details class="simple-rules"><summary>Как считается продолжение</summary>
        <div class="bellman-path"><div><strong>А: ${draft[0]} пак.</strong><b>${rewards[0][draft[0]]} очк.</b></div>
          <div class="bellman-branch">${table[1][4 - draft[0]].choices.map(branch =>
            `<div><strong>Б: ${branch.units} пак.</strong><small>${branch.income} очк.</small></div>
             <div><strong>В: ${4 - draft[0] - branch.units} пак.</strong><small>${branch.future} очк.</small></div>`).join('')}</div></div></details>` : ''}
      <p class="simple-callout">${score === null ? 'Осталось распределить: ' + remaining : `План: ${score} очк. · Касса ${signed(score * rate - cost)}${current.chapter === 0 ? ' · ' + storyStage(current, storyFirstRoute(current, draft).location).title : ''}`}</p>` : ''}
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

function work() {
  const current = game();
  const active = current.work;
  const details = shiftDetails(current);
  const display = pivotDisplay?.tableau ?? active.tableau;
  const plan = tableauPlan(active.tableau);
  const complete = !pivotDisplay && plan.optimal;
  const launch = launchPlan(current);
  const teaching = !current.history.length || active.mode === 'demo';
  const manual = active.mode === 'manual';
  const stage = pivotDisplay ? 'Заполняем таблицу' : complete ? 'Готово. План приносит наибольшую выручку.'
    : active.column === null ? '1. Выберите отрицательное число в строке «Выручка».'
      : active.row === null ? '2. Выберите строку с самым маленьким отношением.'
        : !active.pivot ? '3. Нажмите ячейку на пересечении строки и столбца.'
          : '4. Пересчитайте таблицу.';
  const step = pivotDisplay ?? lastCalculation;
  const guidance = step?.operation === 'normalize' ? 'Делим опорную строку на ' + number(step.divisor) + '.'
    : !step ? stage : step.factor === 0 ? 'В этой строке уже стоит ноль.'
      : `${step.factor > 0 ? 'Вычитаем' : 'Прибавляем'} опорную строку, умноженную на ${number(Math.abs(step.factor))}.`;
  const waiting = !manual || !!pivotDisplay || complete;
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
  const calculation = step ? `<div class="simplex-calculation" role="status"><strong>${rowLabel(step.row)}</strong>
    <span>${guidance}</span><div class="calculation-cells">${step.tableau.rows[step.row].map((value, column) => {
      const old = step.before[column];
      const expression = step.operation === 'normalize' ? `${number(old)} ÷ ${number(step.divisor)}`
        : `${number(old)} − (${number(step.factor)} × ${number(step.normalized[column])})`;
      return `<div style="--cell-delay:${column * 150}ms"><small>${column === 4 ? 'Итог' : names[column]}</small>
        <b>${expression} = ${number(value)}</b></div>`;
    }).join('')}</div></div>` : '';
  return layout('Симплекс', 'ПЛАН СМЕНЫ',
    `<div class="simple-toolbar"><span>Разработка ${details.hours[0]} ч · Проверка ${details.hours[1]} ч</span>
      ${button(`Автопоказ · ${current.demos}`, 'demo', '', 'secondary small-button', !current.demos || waiting)}</div>
    ${teaching && !pivotDisplay ? `<p class="simple-callout" aria-live="polite">${stage}</p>` : ''}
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
    `${manual && active.pivot && !complete ? button('Пересчитать таблицу', 'apply', '', 'secondary', !!pivotDisplay) : ''}
    ${button('Запустить смену', 'launch', '', 'primary', !!pivotDisplay || (!current.history.length && !active.turns) || (!manual && !complete))}`);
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
  note = current.history.length ? 'Ход отклонён. Можно выбрать другую ячейку или запустить текущий план.' : hint;
}

function applyPivot() {
  const active = game().work;
  if (pivotDisplay || !active.pivot) return;
  const frames = pivotFrames(active.tableau, active.row, active.column);
  if (!frames.length) return;
  let frame = 0;
  const advance = () => {
    if (frame >= frames.length) {
      lastCalculation = pivotDisplay;
      pivotDisplay = null;
      const tableau = frames.at(-1).tableau;
      const trace = [...(active.trace ?? [tableauPlan(active.tableau).quantities]), tableauPlan(tableau).quantities];
      updateWork({ tableau, column: null, row: null, pivot: false, turns: active.turns + 1, trace });
      if (view === 'work') paintDialog();
      scheduleDemo();
      return;
    }
    const step = frames[frame];
    const before = (frames[frame - 1]?.tableau ?? active.tableau).rows[step.row];
    pivotDisplay = { ...step, before, normalized: frames[0].tableau.rows[active.row] };
    frame += 1;
    if (view === 'work') paintDialog();
    setTimeout(advance, settings.motion ? 1100 : 0);
  };
  advance();
}

function scheduleDemo() {
  clearTimeout(demoTimer);
  const current = game();
  if (view !== 'work' || current?.phase !== 'production' || current.work.mode !== 'demo' || pivotDisplay) return;
  const active = current.work;
  const next = preferredPivot(active.tableau);
  if (!next) return;
  demoTimer = setTimeout(() => {
    if (active.column === null) updateWork({ column: next.column }, false);
    else if (active.row === null) updateWork({ row: next.row }, false);
    else if (!active.pivot) updateWork({ pivot: true }, false);
    else { applyPivot(); return; }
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
  if (pivotDisplay && action !== 'close') return;
  switch (action) {
    case 'setup': open('setup'); return;
    case 'company': company = value; render(); return;
    case 'director': director = value; render(); return;
    case 'start':
      save({ ...newProfile(), campaign: { ...newCampaign(company, director), introPending: true } });
      clearDevelopment(); chime(); close(); playPrologue(); return;
    case 'skip-prologue': endPrologue(); return;
    case 'development': openAt('board', 'development'); return;
    case 'archive': openAt('archive', 'archive'); return;
    case 'work':
      if (current?.phase === 'production') { updateWork({}); openAt('team', 'work'); }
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
    case 'development-step': developmentStep = 1; break;
    case 'remainder': remainder = Number(value); note = ''; break;
    case 'check-development': {
      const middle = allocationTable(developmentDetails(current).rewards)[1][remainder];
      if (middle.best.includes(Number(value))) { developmentStep = 2; note = ''; }
      else note = 'Сложите очки Б и В для каждого варианта. Есть продолжение с большей суммой.';
      break;
    }
    case 'allocate': {
      const [index, units] = value.split(':').map(Number);
      draft = draft.map((previous, i) => i < index ? previous : i === index ? units : null);
      break;
    }
    case 'invest': {
      const next = startShift(current, draft);
      if (next === current) { note = 'На покупку и зарплату сейчас не хватает денег.'; break; }
      saveGame(next); clearDevelopment(); chime(); close(); render();
      if (next.phase === 'end') open('report');
      return;
    }
    case 'column':
      lastCalculation = null;
      if (enteringColumns(current.work.tableau).includes(Number(value))) { updateWork({ column: Number(value) }); note = ''; }
      else rejectMove('В нижней строке выберите число меньше нуля.');
      paintDialog(); return;
    case 'row':
      if (leavingRows(current.work.tableau, current.work.column).includes(Number(value))) { updateWork({ row: Number(value) }); note = ''; }
      else rejectMove('Сравните числа в столбце «Отношение». Нужен минимум.');
      paintDialog(); return;
    case 'pivot':
      if (value === `${current.work.row}:${current.work.column}`) { updateWork({ pivot: true }); note = ''; }
      else rejectMove('Найдите клетку на пересечении строки и столбца.');
      paintDialog(); return;
    case 'apply': note = ''; applyPivot(); return;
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
      saveGame(nextShift(current)); clearDevelopment(); close(); render();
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
