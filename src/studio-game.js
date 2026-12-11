import { canHire, forecastStudio, hasAnalyst, invest, newStudio, offers, openingCash, projectBaseline, projectHistory,
  projectProgress, runStudioShift, signBrief, staffChange } from './studio-campaign.js';
import { bench, candidates, expressJob, makeBrief, maxShiftLength, offices, projectById, workerById } from './studio-projects.js';
import { completeBlocks, projectHours, rushPayment, shiftPlans, shiftResources } from './studio-planning.js';
import { bellmanView, controlView, drawPlot, money, number, outcomeText, shiftAnalysis, signed, simplexView } from './studio-analysis.js';
import { makeEndingPlayer, studioEnding } from './endings.js';
import { icon } from './icons.js';
import { portrait } from './portrait.js';
import { directors } from './scenarios.js';
import { makeOffice } from './scene.js';

const $ = selector => document.querySelector(selector);
const app = $('#app');
const dialog = $('#dialog');
const key = 'first-office-studio-v1';
const preferenceKey = 'first-office-options-v1';
const settings = { motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, sound: false, ...read(preferenceKey) };
let studio = read(key);
let director = studio?.director ?? 'lera';
let view = '';
let draft;
let choice;
let running = false;
let timer;
let introStep = 0;
let audio;
let returningFocus;
let analytics = {};
let archive = {};
let forecastCache;
let baselineCache;

app.classList.add('simple-ui', 'studio-ui');
dialog.classList.add('studio-dialog');
const pins = { board: $('#board-pin'), team: $('#team-pin'), shop: $('#shop-pin'), archive: $('#archive-pin') };
const office = makeOffice($('#scene'), pins, $('#office-speech'));
const playEnding = makeEndingPlayer(office);
const person = () => directors.find(item => item.id === director);
const projectTitle = id => projectById[id].title;
const target = brief => brief.required + Number(brief.extra);
const last = () => studio?.reports.at(-1);
const announce = message => { $('#announcement').textContent = message; };
const introTempo = 2;
const purchaseArt = new Image(1536, 1024);
purchaseArt.alt = 'Перед дверью гаража хозяин передаёт ключ в обмен на конверт с накоплениями.';
const intro = [
  { scene: 'bed', label: 'Поздний вечер', duration: 1950 },
  { scene: 'dream', label: 'Сон о своей студии', duration: 4250 },
  { scene: 'forum', label: 'Сон о своей студии', duration: 6200, caption: `<section class="studio-forum" aria-label="Форум игроков">
    <header><span>Форум игроков</span><strong>Обсуждение «Островной почты»</strong></header>
    <article><span aria-hidden="true">М</span><div><h3>Маяк</h3><p>Первый раз в игре задержался, чтобы дослушать музыку. Кто её написал?</p></div></article>
    <article><span aria-hidden="true">Л</span><div><h3>Лис на крыше</h3><p>Нашёл секретный остров. Студия, спасибо за эту мелочь.</p></div></article>
    <article><span aria-hidden="true">А</span><div><h3>Аэро</h3><p>Всю неделю пересылаю друзьям. Буду следить за следующей игрой студии.</p></div></article>
  </section>` },
  { scene: 'wake', label: 'Следующее утро', duration: 3300 },
  { scene: 'savings', label: 'Накопления на студию', duration: 2600, announcement: 'Герой достаёт из ящика стола конверт с деньгами.' },
  { scene: 'depart', label: 'За ключами', duration: 1590, announcement: 'Герой выходит из дома с конвертом.' },
  { scene: 'purchase', label: 'Покупка гаража', duration: 2650, announcement: 'Герой покупает гараж и получает ключ.' },
];

function read(name) {
  try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
}

function write(name, value) {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch {}
}

function save(next) {
  studio = next;
  write(key, next);
}

function button(text, action, { value = '', style = 'secondary', disabled = false, pressed } = {}) {
  return `<button type="button" class="${style}" data-studio="${action}" data-value="${value}"${disabled ? ' disabled' : ''}
    ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}>${text}</button>`;
}

const primary = (text, action, value, disabled) => button(text, action, { value, disabled, style: 'primary' });
const toolbar = (text, action, pressed) => button(text, action, { pressed, style: 'text-button' });

function chime() {
  if (!settings.sound) return;
  audio ??= new Audio(new URL('../assets/confirm.wav', import.meta.url));
  audio.currentTime = 0;
  audio.volume = .35;
  audio.play().catch(() => {});
}

function pin(id, action, title, symbol, visible) {
  const element = pins[id];
  element.hidden = !visible;
  element.dataset.studio = action;
  element.innerHTML = `<i>${icon(symbol, 15)}</i><span>${title}</span>`;
}

function nextAction() {
  if (running) return ['Пропустить анимацию', 'finish'];
  if (!studio) return ['Открыть студию', 'setup'];
  if (studio.phase === 'intro') return [intro[introStep].scene === 'purchase' ? 'В гараж' : 'Пропустить вступление', 'skip-intro'];
  if (studio.ending) return ['Итог кампании', 'ending'];
  if (studio.active) return ['План смены', 'shift'];
  if (studio.contracts.length === 0) return ['Открыть первый заказ', 'projects'];
  return ['Выбрать проект', 'projects'];
}

function renderOffice() {
  const opening = studio?.phase === 'intro' ? intro[introStep] : null;
  const playing = studio?.phase === 'office' && !running;
  const currentOffice = offices[studio?.office ?? 0];
  const active = studio?.active;
  const allowReview = (!!last() || !!active) && !opening && !running;
  const progress = active ? `Дедлайн: смена ${studio.day + active.progress.left - 1}` : '';
  const level = (studio?.office ?? 0) + 1;
  const staffCount = studio?.staff.length ?? 0;
  const sceneState = {
    level, staffCount, workstations: Math.max(1, staffCount),
    index: studio?.day ?? 0, market: level === 1 ? 'garage' : 'home', upgraded: !!studio?.bench,
    equipment: studio?.bench ? { id: 'bench', ready: 0 } : null,
  };
  app.classList.toggle('no-motion', !settings.motion);
  app.classList.toggle('studio-intro', !!opening);
  app.dataset.introScene = opening?.scene ?? '';
  dialog.classList.toggle('no-motion', !settings.motion);
  $('#office').dataset.level = level;
  $('#office').dataset.staff = staffCount;
  $('#office').classList.toggle('closed', studio?.ending?.id === 'bankrupt');
  $('#topbar').innerHTML = `<div class="brand"><span class="brand-icon">${icon('office', 23)}</span><strong>Первый офис</strong></div>
    <div class="top-tools">${button(icon(settings.sound ? 'sound' : 'mute', 17) + '<span class="visually-hidden">Звук</span>',
    'sound', { style: 'icon-button', pressed: settings.sound })}
      <div class="cash-pill">${icon('cash', 18)}<span><small>КАССА</small><strong>${money(studio?.cash ?? openingCash)}</strong></span></div></div>`;
  $('#workspace-heading').innerHTML = opening ? `<h1>${opening.label}</h1>`
    : `<p class="eyebrow"><span></span>Игровая студия</p><h1>Островная почта</h1>
    <p class="workspace-period">${active ? projectTitle(active.brief.id) : currentOffice.title}${studio ? ` · Смена ${studio.day}` : ''}</p>`;
  pin('board', active ? 'brief' : 'projects', active ? 'ТЗ' : 'Проекты', 'board', playing);
  pin('team', 'team', 'Команда', 'team', playing);
  pin('shop', 'investments', 'Вложения', 'cash', playing && !!studio.contracts.length);
  pin('archive', 'archive', 'Отчёты', 'history', allowReview);
  $('#office-caption').innerHTML = opening ? '' : `<span>${currentOffice.title}</span>
    <span>${running ? 'Команда работает' : staffCount ? `Сотрудников: ${staffCount} из ${currentOffice.seats}` : 'Одно рабочее место'}</span>`;
  $('#metrics').innerHTML = active ? `<article><span class="metric-icon sage">${icon('flag', 17)}</span><div><small>${progress}</small>
    <strong>${completeBlocks(active.progress.qa)} из ${target(active.brief)} готово</strong></div></article>` : '';
  const caption = $('#office-outcome');
  caption.innerHTML = opening?.scene === 'wake'
    ? `<p class="studio-thought"><strong>${person().name}</strong>«Сегодня открою студию. Начну с гаража».</p>`
    : opening?.caption ?? '';
  if (opening?.scene === 'purchase') {
    caption.innerHTML = `<figure class="studio-purchase"><figcaption><strong>Гараж куплен.</strong> На запуск студии осталось ${money(studio.cash)}.</figcaption></figure>`;
    caption.querySelector('figure').prepend(purchaseArt);
  }
  $('#control').innerHTML = primary(...nextAction());
  $('#footer').innerHTML = `${studio ? toolbar('Начать заново', 'restart') : ''}
    ${toolbar(settings.motion ? 'Анимация вкл.' : 'Анимация выкл.', 'motion', settings.motion)}`;
  office({ scenario: 'studio', director: person(), state: sceneState, introScene: opening?.scene, introTempo,
    animated: (running || (!!opening && opening.scene !== 'purchase')) && settings.motion, duration: 2300 });
}

function layout(title, body, foot = '') {
  return `<header class="dialog-head"><h2 id="dialog-title">${title}</h2>
    ${button(icon('close', 22) + '<span class="visually-hidden">Закрыть</span>', 'close', { style: 'icon-button' })}</header>
    <div class="dialog-body">${body}</div>${foot ? `<footer class="dialog-foot">${foot}</footer>` : ''}`;
}

function open(name) {
  if (!dialog.open) returningFocus = document.activeElement;
  view = name;
  renderDialog(false);
  if (!dialog.open) dialog.showModal();
}

function close() {
  dialog.close();
  view = '';
  if (returningFocus?.isConnected) returningFocus.focus({ preventScroll: true });
  else $('#control button').focus({ preventScroll: true });
}

function renderDialog(keepPosition = true) {
  const scroll = keepPosition ? dialog.querySelector('.dialog-body')?.scrollTop : 0;
  const treeScroll = keepPosition ? dialog.querySelector('[data-tree]')?.scrollLeft : 0;
  const treeOpen = keepPosition && dialog.querySelector('.studio-bellman-details')?.open;
  const focused = keepPosition ? document.activeElement?.dataset : null;
  dialog.dataset.view = 'studio-' + view;
  dialog.innerHTML = views[view]();
  dialog.querySelector('.dialog-body').scrollTop = scroll ?? 0;
  if (focused?.studio) {
    [...dialog.querySelectorAll('button')].find(item => !item.disabled && item.dataset.studio === focused.studio &&
      item.dataset.value === focused.value)?.focus({ preventScroll: true });
  }
  const tree = dialog.querySelector('[data-tree]');
  const treeDetails = dialog.querySelector('.studio-bellman-details');
  if (treeDetails && treeOpen) treeDetails.open = true;
  if (tree) tree.scrollLeft = treeScroll ?? 0;
  const replay = dialog.querySelector('[data-studio="replay-plot"]');
  if (replay) {
    replay.hidden = !settings.motion;
    drawPlot(dialog.querySelector('[data-plot]'), settings.motion);
  }
}

function playIntro() {
  introStep = 0;
  if (!purchaseArt.src) purchaseArt.src = new URL('../assets/garage-purchase.png', import.meta.url).href;
  function show() {
    const opening = intro[introStep];
    renderOffice();
    announce(opening.announcement ?? (opening.scene === 'forum' ? 'На форуме игроки обсуждают «Островную почту».' : opening.label));
    $('#control button').focus({ preventScroll: true });
    timer = setTimeout(() => {
      introStep += 1;
      if (introStep < intro.length) show();
      else finishIntro();
    }, opening.duration * introTempo);
  }
  show();
}

function finishIntro() {
  if (studio?.phase !== 'intro') return;
  clearTimeout(timer);
  save({ ...studio, phase: 'office' });
  office.closingShot(false);
  office.position('board');
  renderOffice();
  announce('Гараж открыт. Откройте первый заказ и подберите команду.');
  $('#control button').focus({ preventScroll: true });
}

function setupView() {
  return layout('Кто возглавит студию?', `<p>В гараже есть компьютер, ${money(openingCash)} и предложение от оргкомитета ярмарки.</p>
    <div class="simple-persons">${directors.map(item => button(portrait(item) + `<span class="director-label">${item.name}</span>`,
    'director', { value: item.id, style: 'director', pressed: item.id === director })).join('')}</div>`, primary('Начать', 'start'));
}

function projectsView() {
  const choices = offers(studio);
  return layout(choices.some(project => project.id === 'publisher') ? 'Как выпустить игру?' : 'Проекты', `<div class="studio-cards">
    ${choices.map(project => `<article><span class="studio-meta">${project.type} · До ${project.maxDeadline} смен</span>
      <h3>${project.title}</h3><p>${project.brief}</p>${button('Открыть ТЗ', 'select-project', { value: project.id })}</article>`).join('')}</div>`);
}

function forecast() {
  if (forecastCache?.studio !== studio) forecastCache = { studio, result: forecastStudio(studio) };
  return forecastCache.result;
}

function hoursStrip({ scheduled }, duration) {
  return `<dl class="studio-hours" aria-label="Часы команды на проекте за ${duration} ч">
    <div><dt>Разработка</dt><dd>${number(scheduled.dev)} ч</dd></div>
    <div><dt>Тестирование</dt><dd>${number(scheduled.qa)} ч</dd></div>
    <div><dt>Общие часы</dt><dd>${number(scheduled.shared)} ч</dd></div>
  </dl>`;
}

function briefHours(brief, progress, resources) {
  const { dev, qa, shared, speedBonus } = projectHours(brief, progress, resources);
  return `<section class="studio-project-hours" aria-labelledby="brief-hours-title">
    <h3 id="brief-hours-title">${progress ? 'Осталось до дедлайна' : 'Часы на весь проект'}</h3>
    <table class="studio-table"><thead><tr><th scope="col">Работа</th><th scope="col">Нужно</th><th scope="col">Есть</th></tr></thead>
      <tbody><tr><th scope="row">Разработка</th><td>${number(dev.required)} ч</td><td>${number(dev.available)} ч</td></tr>
        <tr><th scope="row">Тестирование</th><td>${number(qa.required)} ч</td><td>${number(qa.available)} ч</td></tr>
        ${shared ? `<tr><th scope="row">Общие часы</th><td></td><td>${number(shared)} ч</td></tr>` : ''}
      </tbody></table>
    <p>В тестирование входит ${number(brief.acceptance)} ч на приёмку в последнюю смену.</p>
    ${shared ? '<p>Общие часы можно потратить на любую из двух работ.</p>' : ''}
    ${speedBonus ? `<p>За счёт скорости команды за это время можно выполнить ещё ${number(speedBonus)} ч разработки.</p>` : ''}
  </section>`;
}

function payrollDetails(people, wages, rent, cost) {
  return `<details class="studio-details studio-payroll">
    <summary>Зарплата ${money(wages)} + аренда ${money(rent)} = ${money(cost)}</summary>
    <div class="tableau-scroll"><table class="studio-table"><thead><tr>
      <th scope="col">Сотрудник</th><th scope="col">Часы оплаты</th><th scope="col">Ставка</th><th scope="col">За смену</th>
      </tr></thead><tbody>${people.map(worker => `<tr><th scope="row">${worker.name}${worker.assigned ? '' : ' · резерв'}</th>
      <td>${number(worker.time)}</td><td>${money(worker.wage)}/ч</td><td>${money(worker.pay)}</td></tr>`).join('')}
      </tbody></table></div><p>Оплата начисляется за длительность смены в пределах личного лимита сотрудника. Резерв тоже оплачивается.</p>
    </details>`;
}

function briefPreview(brief, active) {
  const project = projectById[brief.id];
  const resources = shiftResources(studio, brief.hours);
  const { wages, rent, cost } = resources;
  const hourlyDelta = shiftResources(studio, brief.hours + 1).cost - cost;
  const unitPrice = brief.payment / brief.required;
  return `<div class="studio-facts">
      <div><small>Обязательные работы</small><strong>${project.feature} · ${brief.required}</strong></div>
      <div><small>Дедлайн</small><strong>Смена ${active ? studio.day + active.progress.left - 1 : studio.day + brief.deadline - 1}</strong></div>
      <div><small>${project.price ? 'Оплата всего ТЗ' : 'Оплата за сборку'}</small><strong>${money(brief.payment + (brief.bonus ?? 0))}</strong></div>
      <div><small>Длительность смены</small><strong>${brief.hours} ч</strong></div>
    </div>
    ${active && brief.extra ? `<p>Дополнительно: «${project.extra}».</p>` : ''}
    <div class="studio-costs">
      ${payrollDetails(resources.people, wages, rent, cost)}
      ${active ? '' : `<dl class="studio-hours" aria-label="Цена изменения ТЗ">
        ${unitPrice && brief.required < project.scope.at(-1) ? `<div><dt>Ещё один блок</dt><dd>${signed(unitPrice)} к оплате</dd></div>` : ''}
        <div><dt>Ещё час в каждой смене</dt><dd>${brief.hours === maxShiftLength ? 'Предел 8 ч' :
    `+${money(hourlyDelta)}/смена · +${money(hourlyDelta * brief.deadline)} за срок`}</dd></div>
        <div><dt>Ещё одна смена</dt><dd>${brief.deadline === project.maxDeadline ? 'Предельный срок' : `+${money(cost)} к расходам`}</dd></div>
      </dl>`}
    </div>
    ${briefHours(brief, active?.progress, resources)}
    ${brief.payment ? '<p>Оплата после сдачи обещанного объёма.</p>' : ''}
    ${brief.advance ? `<p>Аванс при утверждении ТЗ: ${money(brief.advance)}.</p>` : ''}
    ${brief.launchFee ? `<p>После приёмки за размещение нужно заплатить ${money(brief.launchFee)}.</p>` : ''}
    ${brief.express ? `<p>Срочных правок: ${active?.progress.express ?? brief.express}. Каждая даёт ${money(rushPayment(brief))}
      и занимает ${expressJob.dev} ч разработки и ${expressJob.qa} ч тестирования.</p>` : ''}`;
}

function briefView() {
  const active = studio.active;
  const brief = active?.brief ?? draft;
  const project = projectById[brief.id];
  const slider = (label, field, min, max) => `<div class="studio-range">
    <label for="terms-${field}">${label}</label><output for="terms-${field}">${brief[field]}</output>
    <input id="terms-${field}" type="range" min="${min}" max="${max}" step="1" value="${brief[field]}" data-brief-term="${field}">
    <small>${min}</small><small>${max}</small></div>`;
  return layout(project.title, `<p class="studio-meta">${project.type} · ${project.client}</p><p>${project.brief}</p>
    ${active ? '<p>ТЗ утверждено.</p>' : `<div class="studio-form">
      ${project.scope.length > 1 ? slider('Блоки', 'required', project.scope[0], project.scope.at(-1)) : ''}
      ${slider('Смены', 'deadline', 1, project.maxDeadline)}
      ${slider('Часов за смену', 'hours', 1, maxShiftLength)}</div>`}
    <div data-brief-preview>${briefPreview(brief, active)}</div>`,
  button('К команде', 'team') + (active ? primary('К плану смены', 'shift') : primary('Утвердить ТЗ', 'sign')));
}

function workerCard(worker) {
  const employed = studio.staff.includes(worker.id);
  const assigned = studio.assigned.includes(worker.id);
  const displayHours = Math.min(worker.hours, studio.active?.brief.hours ?? draft?.hours ?? 6);
  const action = (label, id, disabled) => button(label, 'staff-check', { value: id + '/' + worker.id, disabled });
  return `<article><span class="studio-meta">${worker.role} · ${worker.grade}</span><h3>${worker.name}</h3>
    <p>До ${worker.hours} ч за смену · ${money(worker.wage)}/ч</p><p>${worker.help}</p>
    ${employed && worker.skill !== 'analysis' ? `<p class="studio-meta">${assigned ? 'На проекте' : 'В резерве'}</p>` : ''}
    <div class="studio-actions">${employed
      ? action('Уволить', 'fire') + (worker.skill === 'analysis' ? '' : action(assigned ? 'В резерв' : 'На проект', 'assign'))
      : action('Нанять за ' + money(displayHours * worker.wage) + '/смена', 'hire', !canHire(studio, worker.id))}</div></article>`;
}

function teamView() {
  const list = candidates.filter(worker => (worker.unlock ?? 0) <= studio.contracts.length);
  const hours = studio.active?.brief.hours ?? draft?.hours ?? 6;
  return layout('Команда', `<p>${studio.staff.length} из ${offices[studio.office].seats} рабочих мест.
    ${!studio.staff.length ? 'Откройте карточку кандидата. Перед наймом увидите, сколько часов он принесёт и сколько будет стоить смена.'
    : 'Сотрудники в резерве получают зарплату. Назначение определяет, чьи часы доступны проекту.'}</p>
    ${studio.staff.length ? hoursStrip(shiftResources(studio, hours), hours) : ''}
    <div class="studio-cards">${list.map(workerCard).join('')}</div>`,
  studio.active || draft ? primary('К ТЗ', 'brief') : primary('К проектам', 'projects'));
}

function staffCheckView() {
  const [action, id] = choice.split('/');
  const worker = workerById[id];
  const next = staffChange(studio, action, id);
  const hours = studio.active?.brief.hours ?? draft?.hours ?? 6;
  const before = shiftResources(studio, hours);
  const after = shiftResources(next, hours);
  const row = (title, old, updated, format = number) => `<div><small>${title}</small>
    <strong>Было ${format(old)}, станет ${format(updated)}</strong></div>`;
  const title = { hire: 'Подтвердить наём?', fire: 'Уволить сотрудника?', assign: 'Изменить назначение?' }[action];
  return layout(title, `<p>${worker.name} · ${worker.role}. ${worker.help}</p>
    <div class="studio-facts">${row('Зарплата за смену', before.wages, after.wages, money)}
      ${row('Разработка, ч', before.scheduled.dev, after.scheduled.dev)}${row('Тестирование, ч', before.scheduled.qa, after.scheduled.qa)}
      ${row('Общие часы универсала', before.scheduled.shared, after.scheduled.shared)}
      ${row('Анализ, ч', before.scheduled.analysis, after.scheduled.analysis)}</div>`,
  button('Назад', 'team') + primary('Подтвердить', 'staff-commit', choice, next === studio));
}

function investmentsView() {
  const next = offices[studio.office + 1];
  const equipment = studio.bench ? '<p>Стенд установлен.</p>' : `<p>Добавляет ${bench.qa} ч к пропускной способности оборудования за смену.</p>
    ${button('Купить за ' + money(bench.price), 'invest', { value: 'bench', disabled: studio.cash < bench.price })}`;
  return layout('Вложения', `<div class="studio-cards">
    <article><h3>${bench.title}</h3>${equipment}</article>
    ${next ? `<article><h3>${next.title}</h3><p>Рабочих мест: ${next.seats}. Стенд на ${next.qa} ч тестирования.
      Аренда ${money(next.rent)} за смену.</p>${button('Переехать за ' + money(next.price), 'invest',
    { value: 'office', disabled: studio.cash < next.price })}</article>` : ''}
    </div><p>Касса: ${money(studio.cash)}. Переезд и покупка оплачиваются сразу.</p>`);
}

function shiftView() {
  const { brief } = studio.active;
  const progress = projectProgress(studio);
  const resources = shiftResources(studio, brief.hours);
  const plans = shiftPlans(brief, progress, resources);
  const selected = plans.find(plan => plan.id === choice) ?? (plans.length === 1 ? plans[0] : null);
  const main = plans.filter(plan => !plan.express && !plan.accept);
  const modes = [
    { id: 'both', title: 'Разработка и тестирование', reason: 'Одна из работ сейчас недоступна.' },
    { id: 'dev', title: 'Только разработка', reason: progress.dev >= target(brief) ? 'Все блоки собраны.' : 'Нет часов разработки.' },
    { id: 'qa', title: 'Только тестирование', reason: progress.dev <= progress.qa
      ? 'Нет собранных блоков для тестирования.' : 'Нет часов тестирования.' },
  ];
  const cards = modes.map(mode => ({ ...mode, plan: main.find(plan => plan.mode === mode.id) }));
  cards.sort((a, b) => Number(!!b.plan) - Number(!!a.plan));
  const extra = plans.filter(plan => plan.express || plan.accept || !plan.mode);
  return layout('План смены', `<p>${projectTitle(brief.id)} · Осталось смен: ${progress.left}.
      Собрано блоков: ${number(progress.dev)}, протестировано: ${number(progress.qa)} из ${target(brief)}.</p>
    <p>В начале смены спишется <strong>${money(resources.cost)}</strong> за зарплату и аренду.
      ${progress.left === 1 ? 'Для сдачи выберите вариант с общей приёмкой.' : ''}</p>
    ${payrollDetails(resources.people, resources.wages, resources.rent, resources.cost)}
    <h3 class="studio-shift-focus">На что пустить часы</h3>
    <div class="studio-cards studio-shift-cards">${[...cards, ...extra.map(plan => ({ plan }))].map(({ plan, title, reason }) => {
    if (!plan) return button(`<strong>${title}</strong><span>${reason}</span>`,
      'choose-plan', { style: 'simple-choice', disabled: true });
    const development = plan.load.reduce((total, worker) => total + worker.dev, 0);
    const testing = plan.load.reduce((total, worker) => total + worker.qa, 0);
    const free = { dev: 0, qa: 0, shared: 0, analysis: 0 };
    for (const worker of plan.load) free[workerById[worker.id].skill] += worker.free;
    const spareHours = Object.entries({ dev: 'разработки', qa: 'тестирования', shared: 'универсала', analysis: 'аналитика' })
      .filter(([skill]) => free[skill] > 1e-7)
      .map(([skill, name]) => `${number(free[skill])} ч ${name}`).join(', ');
    const mixed = plans.find(other => other.mode === 'both' && other.express === plan.express && other.accept === plan.accept);
    const gain = plan.mode === 'dev' ? plan.dev - (mixed?.dev ?? plan.dev) : plan.qa - (mixed?.qa ?? plan.qa);
    const benefit = gain > 1e-7
      ? `<small>${plan.mode === 'dev' ? 'Разработка' : 'Тестирование'} +${number(gain)} бл. к смешанному плану</small>` : '';
    return button(`<strong>${plan.title}</strong><span>Собрать ${number(plan.dev)} · Протестировать ${number(plan.qa)}</span>
      <span>Разработка ${number(development)} ч · Тестирование ${number(testing)} ч</span>
      ${benefit}${spareHours ? `<small>Свободно ${spareHours}</small>` : ''}`,
    'choose-plan', { value: plan.id, style: 'simple-choice', pressed: plan === selected });
  }).join('')}</div>`,
  button('Команда', 'team') + (hasAnalyst(studio) ? button('Аналитика', 'analytics') : '') +
    primary('Запустить смену', 'run', selected?.id, !selected));
}

function reportBody(report) {
  const contract = studio.contracts.find(entry => entry.day === report.day);
  const { brief, result } = report;
  const payroll = report.payroll ?? (report.cost ? shiftResources(report.office, brief.hours).people : []);
  const reason = report.due != null
    ? `Платёж «${report.obligation}» требует ${money(report.due)}. В кассе ${money(report.cash)}.`
    : result ? `${outcomeText(result)}. ${result.requiredMet ? 'Сборка прошла тестирование.' :
      'До дедлайна можно было пересмотреть состав команды. Для следующего заказа попробуйте меньший объём или больший срок.'}`
    : report.dev > report.qa ? `В очереди на тестирование ${number(report.dev - report.qa)} блока. Сверьте запас часов тестирования.`
      : 'Тестирование успевает за разработкой.';
  return `<p>${projectTitle(report.id)} · Смена ${report.day}</p><div class="studio-facts">
    <div><small>Готово по ТЗ</small><strong>${report.ready} из ${target(brief)}</strong></div>
    <div><small>Готово за смену</small><strong>${report.released}</strong></div>
    <div><small>Зарплата и аренда</small><strong>${money(report.cost)}</strong></div>
    <div><small>Касса после смены</small><strong>${money(report.cash)} (${signed(report.cash - report.cashBefore)})</strong></div>
    </div>${report.cost ? payrollDetails(payroll, report.wages, report.rent, report.cost) : ''}
    <div class="studio-callout${report.due != null || (result && !result.requiredMet) ? ' studio-risk' : ''}">
    <p>${reason}</p>
    ${report.binding.length ? `<p>Ограничили выпуск: ${report.binding.join(', ').toLowerCase()}. Свободно ${number(report.free)} ч.</p>` : ''}
    ${report.income ? `<p>Доход за срочную правку: ${money(report.income)}.</p>` : ''}
    ${result ? `<p>Оплата по ТЗ: ${money(result.payment)}${result.launchFee && report.due == null ? `. Размещение: ${money(result.launchFee)}` : ''}.
      ${contract ? `Изменение кассы за проект: ${signed(contract.net)}.` : ''}</p>` : ''}</div>`;
}

function reportView() {
  const report = last();
  return layout(report.result ? 'Расчёт по проекту' : 'Итог смены', reportBody(report),
    (hasAnalyst(studio) ? button('Аналитика смены', 'report-analysis', { value: report.day }) : '') +
    primary(...nextAction()));
}

function baseline(project) {
  if (baselineCache?.studio !== studio || baselineCache?.id !== project.brief.id) {
    baselineCache = { studio, id: project.brief.id, result: projectBaseline(studio, project) };
  }
  return baselineCache.result;
}

function archiveView() {
  const history = projectHistory(studio);
  const project = history.find(entry => entry.brief.id === archive.id) ?? history[0];
  const report = project.shifts.find(entry => entry.day === archive.day);
  const analyst = hasAnalyst(studio);
  const projects = history.map(entry => button(projectTitle(entry.brief.id), 'archive-project', {
    value: entry.brief.id, pressed: entry === project,
  }));
  const shifts = project.shifts.map(entry => button(`Смена ${entry.day} · ${signed(entry.cash - entry.cashBefore)}`, 'archive-shift', {
    value: entry.day, pressed: entry === report,
  }));
  let content = '';
  if (report) {
    const graph = analyst ? shiftAnalysis(report) : null;
    content = (graph?.played ? simplexView(graph.plans, archive.plan, graph.played) : '') + reportBody(report);
  } else {
    content = `<h3>${projectTitle(project.brief.id)}</h3><p>${target(project.brief)} бл. · ${project.brief.deadline} см. по ${project.brief.hours} ч</p>
      ${analyst ? bellmanView(baseline(project), archive.inspect) : '<p>Аналитик откроет дерево Беллмана и графики смен.</p>'}`;
  }
  return layout('Отчёты', `<div class="studio-archive">
    <section><h3>ТЗ</h3><div>${projects.join('')}</div></section>
    <section><h3>Смены выбранного ТЗ</h3><div>${shifts.join('') || '<p>Смен пока нет.</p>'}</div></section>
    </div><div class="studio-archive-detail">${content}</div>`,
  analyst ? button('Контрольный пример', 'control-example', { value: 'base' }) : '');
}

function analyticsView() {
  if (analytics.example) {
    const html = controlView(analytics.example, analytics.plan, analytics.inspect);
    return layout('Контрольный пример', `<div class="studio-actions">${[['base', 'Исходная команда'], ['early', 'Ранний наём'], ['late', 'Поздний наём']].map(([value, name]) =>
      button(name, 'control-example', { value, pressed: value === analytics.example })).join('')}</div>${html}`);
  }
  const brief = studio.active.brief;
  const project = projectHistory(studio).find(entry => entry.brief.id === brief.id);
  const calc = forecast();
  return layout('Аналитика проекта', `<p>${projectTitle(brief.id)} · Смена ${studio.day}</p>
    ${simplexView(calc.node.branches.map(branch => branch.action), analytics.plan ?? choice)}
    <details class="studio-details studio-bellman-details"><summary>Дерево Беллмана</summary>
      ${bellmanView(baseline(project), analytics.inspect)}</details>`, button('Контрольный пример', 'control-example', { value: 'base' }));
}

function endingView() {
  const end = studioEnding(studio.ending, money);
  const paid = studio.contracts.filter(contract => contract.result.payment > 0).length;
  return layout(end.title, `<p>${end.summary} Проектов закрыто: ${studio.contracts.length}, оплачено: ${paid}.</p>
    ${reportBody(studio.ending.report)}`, button('К отчётам', 'archive') + button('Повторить сцену', 'replay') + primary('Начать заново', 'restart'));
}

function restartView() {
  return layout('Начать заново?', '<p>Текущая кампания «Островной почты» будет сброшена.</p>',
    button('Продолжить игру', 'close') + primary('Начать заново', 'reset'));
}

const views = {
  setup: setupView, projects: projectsView, brief: briefView, team: teamView, staff: staffCheckView,
  investments: investmentsView, shift: shiftView, report: reportView, archive: archiveView, analytics: analyticsView,
  ending: endingView, restart: restartView,
};

function finishShift() {
  if (!running) return;
  clearTimeout(timer);
  running = false;
  renderOffice();
  if (studio.ending) showEnding();
  else open('report');
}

function showEnding() {
  close();
  playEnding(studioEnding(studio.ending, money), settings.motion, () => open('ending'));
}

function restart() {
  save(null);
  draft = choice = undefined;
  close();
  const reset = () => {
    app.inert = false;
    $('#office').classList.remove('restarting');
    office.position('board');
    renderOffice();
    open('setup');
  };
  if (!settings.motion) return reset();
  app.inert = true;
  $('#office').classList.add('restarting');
  office.jumpOut(reset);
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('button[data-studio]');
  if (!trigger || trigger.disabled || app.inert) return;
  const { studio: action, value } = trigger.dataset;
  if (running && action !== 'finish') return;
  switch (action) {
    case 'setup': case 'projects': case 'team': case 'brief': case 'investments': case 'ending': case 'restart':
      open(action); return;
    case 'director': director = value; renderDialog(); return;
    case 'close': close(); return;
    case 'motion': case 'sound':
      settings[action] = !settings[action]; write(preferenceKey, settings); if (action === 'sound') chime(); renderOffice(); return;
    case 'start': save(newStudio(director)); chime(); close(); playIntro(); return;
    case 'skip-intro': finishIntro(); return;
    case 'select-project': draft = makeBrief(value); open('brief'); return;
    case 'sign': {
      const signedStudio = signBrief(studio, draft.id, draft);
      if (signedStudio === studio) return;
      save(signedStudio); draft = choice = undefined; chime(); renderOffice(); open('shift'); return;
    }
    case 'staff-check': choice = value; open('staff'); return;
    case 'staff-commit': {
      const [change, id] = value.split('/');
      save(staffChange(studio, change, id)); choice = undefined; chime(); renderOffice(); open('team'); return;
    }
    case 'invest': save(invest(studio, value)); choice = undefined; chime(); renderOffice(); renderDialog(); return;
    case 'shift': choice = undefined; open('shift'); return;
    case 'choose-plan': choice = value; renderDialog(); return;
    case 'run': {
      const next = runStudioShift(studio, value);
      if (next === studio) return;
      save(next); chime(); close(); running = true; renderOffice();
      if (settings.motion && !studio.ending) timer = setTimeout(finishShift, 2300);
      else finishShift();
      return;
    }
    case 'finish': finishShift(); return;
    case 'archive': archive = {}; open('archive'); return;
    case 'archive-project': archive = { id: value }; renderDialog(false); return;
    case 'archive-shift': case 'report-analysis': {
      const report = studio.reports.find(entry => entry.day === Number(value));
      if (!report) return;
      archive = { id: report.id, day: report.day };
      open('archive'); return;
    }
    case 'analytics': case 'control-example':
      if (!hasAnalyst(studio)) return;
      analytics = { example: action === 'control-example' ? value : null };
      open('analytics'); return;
    case 'tree-inspect':
      (view === 'archive' ? archive : analytics).inspect = value;
      renderDialog(); return;
    case 'replay-plot': drawPlot(dialog.querySelector('[data-plot]'), settings.motion); return;
    case 'replay': showEnding(); return;
    case 'reset': restart(); return;
  }
});

dialog.addEventListener('input', event => {
  const field = event.target.dataset.briefTerm;
  if (!field || view !== 'brief' || studio.active) return;
  const next = makeBrief(draft.id, { ...draft, [field]: event.target.valueAsNumber });
  if (!next) return;
  draft = next;
  event.target.parentElement.querySelector('output').value = draft[field];
  const preview = dialog.querySelector('[data-brief-preview]');
  const showPayroll = preview.querySelector('.studio-payroll').open;
  preview.innerHTML = briefPreview(draft);
  preview.querySelector('.studio-payroll').open = showPayroll;
});

dialog.addEventListener('change', event => {
  if (!event.target.matches('[data-compare-plan]')) return;
  (view === 'archive' ? archive : analytics).plan = event.target.value;
  renderDialog();
  dialog.querySelector('[data-compare-plan]').focus({ preventScroll: true });
});
dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
if (studio?.phase === 'intro') playIntro();
else renderOffice();
