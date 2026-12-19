import { activateEvent, canConsultAnalyst, canHire, continueWithPlatform, declineOrder, deferChange, flowerGrowth, flowerStages, forecastStudio, hasProjectAnalysis, hiringGroup, newStudio, nextOffice, openingCash, orderCatalog, orderDeadlineShift, orderShiftsLeft,
  platformRequirementsMet, projectBaseline, projectHistory, projectProgress, restoreStudio, seatWorker, settleStudioShift,
  shiftDuration, signBrief, staffChange, startStudioShift, waterFlower } from './studio-campaign.js';
import { analystShiftPay, bench, crewCandidates, expressJob, extraDesk, makeBrief, maxProjectDeadline, maxShiftLength,
  officeCapacity, officeRooms, offices, platformFunding, platformProjects, projectById, studioWorker, supportWork, workerDisplayName, workerShiftPay, workTitle } from './studio-projects.js';
import { acceptanceHoursLeft, advanceShift, availableShiftPlans, completeBlocks, deliveredBlocks, finalShiftChoices, forecastProject, initialProgress, projectHours, projectReserve,
  projectTarget, rushPayment, shiftPlanLabel, shiftPlans, shiftResources } from './studio-planning.js';
import { bellmanView, controlStrategies, controlView, mountPlot, money, number, outcomeText, shiftAnalysis, signed, simplexView } from './studio-analysis.js';
import { investmentLesson } from './optimization.js';
import { makeEndingPlayer, studioEnding } from './endings.js';
import { icon } from './icons.js';
import { cup, makeAwards, studioAwards } from './achievements.js';
import { present } from './presentation.js';
import { portrait } from './portrait.js';
import { heroNameError, heroOptions, heroProfile, resolveHero } from './studio-hero.js';
import { fadeThrough } from './scene-transition.js';
import { makeHeroPreview, makeOffice, officeActivityPoint, officeProps } from './scene.js';
import { studioPinLayout } from './studio-pins.js';
import { eventById, eventFromSignal } from './studio-events.js';
import { guideStep, guideSteps, tutorialAction, tutorialHint } from './studio-guide.js';
import { newPostalGame, postalAnalysis, postalHeight, postalMoves, postalStage, postalTile, postalWidth, restartPostalGame, sailPostalGame } from './studio-postal.js';
import { canPlaceFurniture, dragFurniture, roomTheme, studioDefaultPositions, studioFloor, studioFurniture, studioFurniturePositions } from './studio-layout.js';
import { makeStudioAudio } from './studio-audio.js';

const $ = selector => document.querySelector(selector);
const app = $('#app');
const dialog = $('#dialog');
const key = 'first-office-studio-v1';
const preferenceKey = 'first-office-options-v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const settingsStep = 5;
const minScale = 70;
const maxScale = 110;
const minZoom = 80;
const maxZoom = 125;
const roundSetting = (value, min, max) => Math.min(max, Math.max(min, Math.round(value / settingsStep) * settingsStep));
const volumeLevels = [0, 1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
const audioSettings = {
  music: { enabled: 'music', volume: 'musicVolume', defaultVolume: 100 },
  'click-sounds': { enabled: 'clickSounds', volume: 'clickVolume', defaultVolume: 50 },
};
const settings = {
  motion: !reducedMotion.matches, music: true, clickSounds: true, ...read(preferenceKey),
};
for (const { enabled, volume, defaultVolume } of Object.values(audioSettings)) {
  const saved = settings[volume];
  const level = Number.isFinite(saved)
    ? volumeLevels.reduce((closest, level) => Math.abs(level - saved) <= Math.abs(closest - saved) ? level : closest)
    : defaultVolume;
  if (level === 0) settings[enabled] = false;
  settings[volume] = level || defaultVolume;
}
const audio = makeStudioAudio(settings);
const savedScale = Number.isFinite(settings.scale) ? settings.scale : 100;
function applyScale(scale) {
  settings.scale = scale;
  document.documentElement.style.fontSize = scale + '%';
}
applyScale(roundSetting(savedScale, minScale, maxScale));
settings.cameraZoom = roundSetting(Number.isFinite(settings.cameraZoom) ? settings.cameraZoom : 110, minZoom, maxZoom);
const motion = () => settings.motion && !reducedMotion.matches;
const awardKey = 'first-office-achievements-v1';
let quietEndingSummary = false;
const awards = makeAwards({ ...read(awardKey) }, value => write(awardKey, value), motion,
  () => { if (!quietEndingSummary) void audio.play('award'); });
let studio = restoreStudio(read(key));
let title = true;
let transitioning = false;
let heroDraft;
let purchaseReady = false;
let paintHero;
let shownSignal;
let eventToastTimer;
let eventRevealTimer;
let view = '';
let draft;
let orderOrigin;
let postalGame;
let postalReview;
const investmentPractice = investmentLesson(3);
let practiceMode = 'simplex';
let practicePlan;
let practiceInvestment = investmentPractice;
let layoutDraft;
let teamSkill = 'all';
let teamFilters = {};
let furnitureDrag;
let choice;
let shiftClock;
let shiftSound;
let introStep = 0;
let introElapsed = 0;
let introFrame;
let introFrameTime;
let introBeat = 0;
let introDissolve;
let returningFocus;
let analytics = {};
let archive = {};
let forecastCache;
let baselineCache;
let deskIndex = 0;
let officeRoom = 0;
let notice = '';
let highlighted;
let plot;

app.classList.add('studio-ui');
dialog.classList.add('studio-dialog');
const officeHud = document.createElement('div');
officeHud.className = 'studio-office-hud';
const officeInfo = document.createElement('div');
officeInfo.className = 'studio-office-info';
officeInfo.append($('#office-caption'), $('#metrics'));
officeHud.append(officeInfo, $('#control'), $('#footer'));
app.append(officeHud);
const pins = { board: $('#board-pin'), team: $('#team-pin'), shop: $('#shop-pin'), archive: $('#archive-pin'), laptop: $('#laptop-pin') };
const propPins = ['tools', 'prototype', 'conference', 'reception'];
let activeProps = [];
for (const name of [...propPins, 'monitor', 'rearrange', 'desk0', 'desk1', 'desk2', 'desk3', 'desk4', 'desk5', 'window-view', 'flower']) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'scene-pin';
  element.hidden = true;
  element.id = name + '-pin';
  $('#office').append(element);
  pins[name] = element;
}
const eventToast = document.createElement('div');
eventToast.className = 'studio-event-toast';
eventToast.hidden = true;
eventToast.setAttribute('aria-hidden', 'true');
const dieFaces = [
  [[5, 5], [13, 5], [9, 9], [5, 13], [13, 13]],
  [[9, 9]], [[5, 5], [13, 13]], [[5, 5], [9, 9], [13, 13]],
  [[5, 5], [13, 5], [5, 13], [13, 13]], [[5, 4], [13, 4], [5, 9], [13, 9], [5, 14], [13, 14]],
];
const die = dieFaces.map(pips => `<svg viewBox="0 0 18 18">${pips.map(([x, y]) =>
  `<circle cx="${x}" cy="${y}" r="1.45"/>`).join('')}</svg>`).join('');
eventToast.innerHTML = `<strong>${icon('mail', 19)} Новое событие</strong>
  <small>Откройте «Заказы» до следующей смены</small>`;
$('#office').append(eventToast);
pins['event-toast'] = eventToast;
const helper = document.createElement('aside');
helper.className = 'studio-helper';
helper.setAttribute('aria-label', 'ИИ-помощник');
app.append(helper);
const arrangePins = studioPinLayout(app, pins, () => office.invalidate());
const playFootstep = (step, pan, strength) => {
  void audio.play('footstep', { pan, strength, rate: step % 2 ? .72 : .64 });
};
const office = makeOffice($('#scene'), pins, $('#office-speech'), {
  onLift: () => showFloors(true),
  arrangePins, onFootstep: playFootstep, onSpeech: audio.speak, onChairPush: () => awards.award(['ousted-from-chair']),
});
const playEnding = makeEndingPlayer(office, {
  variant: 'studio',
  onStart: () => audio.setMusicLevel(.45),
  onIllustration: scene => {
    if (scene.bankrupt) audio.setMusicLevel(0);
    else void audio.play(scene.cue.confirmed ? 'release' : 'delayed');
  },
});
const person = () => resolveHero(studio?.director, studio?.profile);
const demoStudio = newStudio('lera', 16);
const demoScene = {
  level: offices[2].room, office: 2, workstations: offices[2].desks, furniture: studioDefaultPositions(offices[2].room),
  deskCrew: ['dev', 'qa', 'generalist', 'senior'].map(id => studioWorker(demoStudio, id)),
  market: 'home', upgraded: true, equipment: { id: 'bench', ready: 0 },
};
const floorFurniture = [];
function currentFurniture(level, upgraded, desks, saved, room) {
  const cached = floorFurniture[room];
  if (cached?.level !== level || cached.upgraded !== upgraded || cached.desks !== desks || cached.saved !== saved) {
    floorFurniture[room] = { level, upgraded, desks, saved,
      positions: studioFurniturePositions(level, studioFurniture(level, upgraded, desks), saved, room) };
  }
  return floorFurniture[room].positions;
}
const projectTitle = id => projectById[id].title;
function draftBrief(id, terms = studio.draftTerms[id]) {
  const remaining = orderShiftsLeft(studio, id);
  const project = projectById[id];
  const maxDeadline = maxProjectDeadline(project, remaining);
  const adjusted = Number.isInteger(terms?.deadline)
    ? { ...terms, deadline: Math.max(1, Math.min(terms.deadline, maxDeadline)) } : terms;
  return makeBrief(id, adjusted, remaining) ?? makeBrief(id, undefined, remaining);
}
const target = projectTarget;
const last = () => studio?.reports.at(-1);
const announce = message => { $('#announcement').textContent = message; };
const income = value => `<span class="studio-income">${money(value)}</span>`;
const expense = value => `<span class="studio-expense">${money(value)}</span>`;
const changeCash = value => `<span class="${value < 0 ? 'studio-expense' : value > 0 ? 'studio-income' : ''}">${signed(value)}</span>`;
const escapeText = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const introTempo = 2;
const introSounds = {
  bed: { still: 'bed', beats: [[120, 'bed']] },
  dream: {
    still: 'dream',
    beats: [
      [140, 'dream'],
      [540, 'typing', { pan: -.55, strength: .8 }],
      [630, 'deskTap', { pan: -.55, strength: .7 }],
      [900, 0, { pan: -.1, strength: .55 }],
      [1070, 1, { pan: .05, strength: .55 }],
      [1460, 'dialogue', { pan: .45, strength: .55, rate: 1.15 }],
      [1830, 'paper', { pan: .55, strength: .65 }],
      [2300, 'typing', { pan: -.35, strength: .7, rate: .9 }],
      [2385, 'deskTap', { pan: -.35, strength: .65 }],
      [2490, 'typing', { pan: -.35, strength: .65, rate: 1.05 }],
      [2950, 'dialogue', { pan: .45, strength: .5, rate: 1.12 }],
      [3380, 2, { pan: .3, strength: .5 }],
      [3550, 3, { pan: .15, strength: .5 }],
      [3790, 'paper', { pan: .5, strength: .55 }],
    ],
  },
  forum: { still: 'typing', beats: [[0, 'typing'], [115, 'deskTap'], [245, 'typing']] },
  wake: { still: 'dialogue', beats: [[160, 'bed'], [1690, 'dialogue']] },
  savings: { still: 'paper', beats: [[85, 0], [350, 1], [630, 2], [915, 3], [1120, 'drawer'], [1530, 'paper'], [2040, 'drawer']] },
  depart: { still: 'door', beats: [[140, 0], [420, 1], [710, 2], [890, 'door'], [1220, 3], [1480, 4], [1760, 5], [2080, 'door']] },
  purchase: { still: 'confirm', beats: [[0, 'confirm']] },
};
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
  { scene: 'wake', label: 'Следующее утро', duration: 3300, speech: 'Сегодня открою студию. Начну с гаража.' },
  { scene: 'savings', label: 'Накопления на студию', duration: 2600, announcement: '{name} достаёт из ящика стола конверт с деньгами.' },
  { scene: 'depart', label: 'За ключами', duration: 2440, announcement: '{name} выходит из дома с конвертом.' },
  { scene: 'purchase', label: 'Покупка гаража', duration: 2650, announcement: 'Гараж куплен, ключ получен.' },
];
let introDuration = 0;
for (const shot of intro) {
  shot.start = introDuration;
  introDuration += shot.duration * introTempo;
}
const introMoment = () => (introElapsed - intro[introStep].start) / introTempo;

function read(name) {
  try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
}

function write(name, value) {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch {}
}

function save(next) {
  if (studio?.office !== next.office || studio?.phase === 'intro') officeRoom = 0;
  studio = next;
  write(key, next);
  awards.award(studioAwards(next), !!next.ending);
}

function button(text, action, { value = '', style = 'secondary', disabled = false, pressed, accept, label } = {}) {
  return `<button type="button" class="${style}" data-studio="${action}" data-value="${value}"${accept === undefined ? '' : ` data-accept="${accept}"`}${disabled ? ' disabled' : ''}
    ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}${label ? ` aria-label="${label}"` : ''}>${text}</button>`;
}

const textGroup = (...parts) => `<span class="studio-text-group">${parts.filter(Boolean).map(part => `<span>${part}</span>`).join(' ')}</span>`;
const orderMeta = project => `<div class="studio-order-meta${project.urgentRate ? ' studio-urgent-meta' : ''}">
  ${textGroup(project.client, project.urgentRate ? 'Срочный заказ' : project.type)}
</div>`;
const deadlineText = shift => `Сдать до начала смены ${shift}`;
function offerDeadline(id) {
  const shift = orderDeadlineShift(studio, id);
  return Number.isFinite(shift) ? `<p class="studio-offer-deadline">${deadlineText(shift)}</p>` : '';
}
const orderDescription = project => `<p class="studio-order-description">${project.brief}</p>`;
const rate = (value, unit) => `<span class="studio-rate">${expense(value)}/${unit}</span>`;

const primary = (text, action, value, disabled) => button(text, action, { value, disabled, style: 'primary' });
const toolbar = (text, action, pressed) => button(text, action, { pressed, style: 'text-button' });

function pin(id, action, title, symbol, visible) {
  const element = pins[id];
  element.hidden = !visible;
  element.dataset.studio = action;
  element.innerHTML = `<i>${icon(symbol, 15)}</i><span>${title}</span>`;
}

function nextAction() {

  if (studio.phase === 'intro') return !motion() && intro[introStep].scene !== 'purchase'
    ? ['Дальше', 'intro-next'] : [intro[introStep].scene === 'purchase' ? 'В гараж' : 'Пропустить вступление', 'skip-intro'];
  if (studio.pending) return ['Смена идёт', 'shift-status'];
  if (studio.reportDue) return ['Итоги смены', 'shift-result'];
  if (studio.ending) return ['Итог кампании', 'ending'];
  if (studio.active) return ['План смены', 'shift'];
  return ['Заказы', 'orders'];
}

function updateShiftDisplay(now) {
  const pending = studio?.pending;
  const report = pending?.report ?? (studio?.reportDue ? last() : null);
  if (!report) return;
  const remaining = pending ? Math.min(shiftDuration, Math.max(0, pending.endsAt - now)) : 0;
  const progress = 1 - remaining / shiftDuration;
  const counter = (id, start, end) => {
    const from = completeBlocks(start), to = completeBlocks(end);
    const current = from + Math.floor((to - from) * progress);
    const value = $(id);
    if (!value) return;
    value.querySelector('[data-shift-from]').textContent = from;
    value.querySelector('[data-shift-to]').textContent = current;
    value.setAttribute('aria-label', `Было ${from}, стало ${current}`);
  };
  const bar = $('#shift-meter');
  if (bar) {
    bar.value = remaining;
    $('#shift-time').textContent = Math.ceil(remaining / 1000) + ' с';
  }
  counter('#shift-developed', report.before.dev, report.dev);
  counter('#shift-tested', report.before.qa, report.qa);
}

const shiftCounter = id => `<dd id="${id}"><span data-shift-from></span>${icon('arrow', 19)}<span data-shift-to></span></dd>`;

const settingsButton = () => button(icon('settings', 19), 'settings', { style: 'icon-button', label: 'Настройки' });

function renderTitle() {
  dismissEventToast();
  app.toggleAttribute('data-studio-title', true);
  app.classList.toggle('no-motion', !motion());
  for (const element of Object.values(pins)) element.hidden = true;
  $('#scene').removeAttribute('tabindex');
  $('#studio-title-actions').innerHTML = (studio
    ? primary('Продолжить', 'title-continue') + button('Новая игра', 'title-new')
    : primary('Начать игру', 'title-new')) + button(cup + 'Достижения', 'achievements')
    + button('Практика', 'practice') + button('Презентация', 'presentation') + settingsButton();
  office({ scenario: 'studio', director: resolveHero('lera'), state: demoScene,
    title: true, animated: motion(), duration: shiftDuration });
}

function transitionFromTitle(swap, finish) {
  if (transitioning) return;
  transitioning = true;
  app.inert = true;
  app.classList.toggle('studio-title-leaving', motion());
  fadeThrough($('#studio-cover'), motion(), swap, () => {
    app.classList.remove('studio-title-leaving');
    app.inert = false;
    transitioning = false;
    finish();
  }, 560);
}

function showEditor() {
  heroDraft = heroProfile('lera');
  transitionFromTitle(() => {
    open('setup');
    paintHero = makeHeroPreview($('#hero-preview'));
    paintHero(resolveHero('lera', heroDraft));
  }, () => $('#hero-name')?.focus({ preventScroll: true }));
}

function resumeCampaign() {
  if (!studio) return;
  transitionFromTitle(() => {
    title = false;
    app.removeAttribute('data-studio-title');
    $('#studio-title-actions').replaceChildren();
    if (studio.phase === 'intro') playIntro();
    else {
      const current = settleStudioShift(studio, Date.now());
      if (current !== studio) completeShift(current);
      else awards.award(studioAwards(studio), !!studio.ending);
      renderOffice();
      watchShift();
    }
  }, () => {
    if (studio.ending && !studio.reportDue) open('ending');
    else focusOffice();
  });
}

function focusOffice() {
  ($('#control button:enabled') ?? $('#laptop-pin:not([hidden])'))?.focus({ preventScroll: true });
}

function renderOffice() {
  if (title) { renderTitle(); return; }
  const opening = studio?.phase === 'intro' ? intro[introStep] : null;
  const running = !!studio?.pending;
  const playing = studio?.phase === 'office';
  const currentOffice = offices[studio?.office ?? 0];
  const capacity = officeCapacity(studio);
  const rooms = officeRooms(studio);
  officeRoom = Math.min(officeRoom, rooms.length - 1);
  const { start, desks } = rooms[officeRoom];
  const active = studio?.active;
  const allowReview = (!!last() || !!active) && !opening && !running;
  const progress = active ? deadlineText(studio.day + active.progress.left) : '';
  const level = currentOffice.room;
  const headquarters = studio?.ending?.id === 'ruby-games';
  const launchStaff = headquarters ? studio.ending.report.office?.staff ?? studio.staff : null;
  const staffCount = (launchStaff ?? studio.staff).length;
  const flower = flowerGrowth(studio);
  const floors = rooms.map(({ start, desks }, room) => {
    const upgraded = !!studio?.bench && room === 0;
    return {
      level, workstations: desks, office: studio?.office ?? 0, room,
      flowerStage: flower.stage,
      deskCrew: (studio?.seats ?? []).slice(start, start + desks).map(id => studioWorker(studio, id)),
      phase: studio?.signal ? 'event' : '',
      index: studio?.day ?? 0, market: level === 1 ? 'garage' : 'home', upgraded,
      equipment: upgraded ? { id: 'bench', ready: 0 } : null,
      furniture: currentFurniture(level, upgraded, desks, studio?.furniture?.[furnitureKey(room)], room),
    };
  });
  const sceneState = floors[officeRoom];
  activeProps = playing ? officeProps(sceneState) : [];
  sceneState.props = activeProps;
  for (const id of propPins) {
    const prop = sceneState.props.find(item => item.id === id);
    pin(id, 'use-prop', prop?.label ?? '', prop?.kind === 'garden' ? 'plant' : 'game', !!prop);
    pins[id].dataset.value = id;
  }
  app.classList.toggle('no-motion', !motion());
  app.classList.toggle('studio-intro', !!opening);
  app.classList.toggle('studio-shift-hud', running || !!studio?.reportDue);
  app.dataset.introScene = opening?.scene ?? '';
  dialog.classList.toggle('no-motion', !motion());
  $('#office').dataset.level = Math.min(3, studio.office + 1);
  $('#office').dataset.room = officeRoom + 1;
  $('#office').dataset.workstations = desks;
  officeHud.dataset.level = Math.min(3, level);
  $('#office').dataset.staff = staffCount;
  $('#office').classList.toggle('closed', studio?.ending?.id === 'bankrupt');
  $('#topbar').innerHTML = `<div class="brand"><span class="brand-icon">${icon('office', 23)}</span><strong>Первый офис</strong></div>
    <div class="top-tools">
      <div class="cash-pill">${icon('cash', 18)}<span><small>КАССА</small><strong>${money(studio?.cash ?? openingCash)}</strong></span></div></div>`;
  $('#workspace-heading').innerHTML = opening ? `<h1>${opening.label}</h1>`
    : `<p class="eyebrow"><span></span>${studio.release ? 'Игровая платформа' : 'Игровая студия'}</p><h1>${studio.release ? 'Ruby Games' : 'Островная почта'}</h1>
    <p class="workspace-period">${textGroup(active ? projectTitle(active.brief.id) : currentOffice.title, `Смена ${studio.ending?.report?.day ?? studio.day}`)}</p>`;
  const rush = playing ? rushOffer() : null;
  const hasRush = !!rush?.withRush && !rush.accepted;
  const canImprove = playing && !!studio.contracts.length && (!running || !studio.bench || !!nextOffice(studio));
  const boardLabel = hasRush ? 'Анализ проблем <small>Срочная правка</small>' : 'Анализ проблем';
  pin('board', 'problems', boardLabel, 'board', playing && (running ? hasRush || !!rush?.accepted : !!active || !!last()));
  pins.board.classList.toggle('has-rush', hasRush);
  pin('team', 'team', 'Команда', 'team', playing && (!running || studio.staff.length > 0 || crewCandidates(studio).some(worker => canHire(studio, worker.id))));
  pin('shop', 'investments', 'Улучшения офиса', 'office', canImprove);
  pin('archive', 'archive', 'Отчёты', 'history', allowReview && !headquarters);
  pin('monitor', 'build', 'Игра', 'game', playing && availableBuild(Date.now()) > 0);
  pin('laptop', 'orders', 'Заказы', 'mail', playing);
  pin('rearrange', 'rearrange', 'Перестановка', 'home', playing && !running);
  pins.laptop.classList.toggle('has-event', !!studio.signal);
  if ((!studio.signal || studio.ending) && !eventToast.hidden) dismissEventToast();
  if (studio.signal) {
    pins.laptop.querySelector('i').innerHTML = icon('flag', 15);
    pins.laptop.setAttribute('aria-label', 'Заказы. Новое событие');
  } else pins.laptop.removeAttribute('aria-label');
  const watered = studio.wateredShift === studio.day;
  pin('window-view', 'office-activity', 'Выглянуть в окно', 'window',
    running && !!officeActivityPoint(level, sceneState.upgraded, sceneState.furniture, 'window-view', desks));
  const flowerStatus = flower.remaining ? '' : ' <small>Цветёт</small>';
  pin('flower', 'office-activity', `${watered ? 'Полито' : 'Полить цветок'}${flowerStatus}`, 'plant',
    running && !!officeActivityPoint(level, sceneState.upgraded, sceneState.furniture, 'flower', desks));
  const canvas = $('#scene');
  if (playing) {
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Офис студии. Стрелки перемещают героя');
  } else canvas.removeAttribute('tabindex');
  pins['window-view'].dataset.value = 'window-view';
  pins.flower.dataset.value = 'flower';
  pins.flower.disabled = watered;

  for (let i = 0; i < 6; i += 1) {
    const id = 'desk' + i, worker = sceneState.deskCrew[i];
    pin(id, 'desk', worker ? worker.name : `Стол ${start + i + 1} <small>Свободно</small>`, 'team',
      playing && i < desks && (!running || !!worker));
    pins[id].dataset.value = start + i;
  }
  $('#office-caption').innerHTML = opening ? '' :
    `${textGroup(currentOffice.title, `Занято ${staffCount} из ${capacity}`)}<span class="studio-hero-name">${escapeText(person().name)}</span>
      ${playing && rooms.length > 1 ? `<span class="studio-room-switch">
        ${button(icon('floorDown', 18), 'room', { value: officeRoom - 1, disabled: officeRoom === 0, label: 'Этаж ниже' })}
        <span><button type="button" data-office-room aria-haspopup="menu" aria-controls="floor-menu" aria-expanded="false">
          Этаж ${officeRoom + 1} из ${rooms.length} ${icon('chevron', 16)}</button>
          <small>Столы ${start + 1}–${start + desks}, ${sceneState.deskCrew.filter(Boolean).length} из ${desks} мест</small></span>
        ${button(icon('floorUp', 18), 'room', { value: officeRoom + 1, disabled: officeRoom === rooms.length - 1, label: 'Этаж выше' })}
      </span>` : ''}`;
  const readyBlocks = active && deliveredBlocks(active.brief, active.progress.dev, active.progress.qa);
  $('#metrics').innerHTML = active ? `<article><span class="metric-icon sage">${icon('flag', 17)}</span><div><small>${progress}</small>
    <strong>${Math.min(readyBlocks, active.brief.required)} из ${active.brief.required} обязательных блоков</strong>
    ${readyBlocks > active.brief.required ? `<small>Ещё ${readyBlocks - active.brief.required} дополнительных</small>` : ''}</div></article>` : '';
  const caption = $('#office-outcome');
  caption.innerHTML = opening?.caption ?? '';
  if (opening?.scene === 'purchase') {
    caption.innerHTML = `<figure class="studio-purchase"><figcaption><strong>Гараж куплен.</strong> На запуск студии осталось ${money(studio.cash)}.</figcaption></figure>`;
    if (purchaseReady) caption.querySelector('figure').prepend(purchaseArt);
  }
  const displayedBrief = (studio?.pending?.report ?? last())?.brief;
  $('#control').innerHTML = running || studio?.reportDue
    ? `${primary(...nextAction(), '', running)}${running ? `<div class="studio-clock"><progress id="shift-meter" max="${shiftDuration}"></progress><span id="shift-time"></span></div>` : ''}
      <dl class="studio-shift-count">${displayedBrief?.clientBuild ? '' : `<div><dt>Блоков разработано</dt>${shiftCounter('shift-developed')}</div>`}
      ${displayedBrief?.qa ? `<div><dt>Блоков протестировано</dt>${shiftCounter('shift-tested')}</div>` : ''}</dl>`
    : (!opening && nextAction()[1] === 'orders' ? '' : primary(...nextAction())) + (opening && !motion() && opening.scene !== 'purchase' ? button('Пропустить вступление', 'skip-intro') : '');
  const restartControl = studio?.ending ? toolbar('В главное меню', 'main-menu') : studio ? toolbar('Начать заново', 'restart') : '';
  $('#footer').innerHTML = (headquarters ? toolbar('Отчёты', 'archive') : '') + restartControl + settingsButton();
  const introOffset = ['forum', 'purchase'].includes(opening?.scene) ? intro[introStep - 1].duration : 0;
  office({ scenario: 'studio', director: person(), state: { ...sceneState, company: launchStaff?.map(id => studioWorker(studio, id)) },
    introScene: headquarters ? 'headquarters' : opening?.scene, introSpeech: opening?.speech,
    introMoment: headquarters ? 1850 : introMoment, introOffset,
    zoomScale: playing ? settings.cameraZoom / 100 : 1,
    floors: playing && floors.length > 1 ? floors : undefined, shiftEndsAt: studio?.pending?.endsAt,
    motion: motion(), animated: (running || (!!opening && opening.scene !== 'purchase')) && motion(), duration: shiftDuration });
  updateShiftDisplay(Date.now());
  renderHelper();
}

function layout(title, body, foot = '', eventTone = '', head = '') {
  return `<header class="dialog-head"${eventTone ? ` data-event-tone="${eventTone}"` : ''}><h2 id="dialog-title" tabindex="-1">${title}</h2>
    ${head}
    ${button(icon('close', 22) + '<span class="visually-hidden">Закрыть</span>', 'close', { style: 'icon-button' })}</header>
    <div class="dialog-body">${body}</div>${foot ? `<footer class="dialog-foot">${foot}</footer>` : ''}`;
}

function open(name) {
  hideFloors();
  if (name !== 'setup') office.cancelWalk();
  if (!dialog.open) returningFocus = document.activeElement;
  view = name;
  renderDialog(false);
  if (!dialog.open) dialog.showModal();
  if (name === 'ending') awards.show();
  if (name === 'ending') dialog.querySelector('#dialog-title').focus({ preventScroll: true });
}

function close() {
  if (view === 'arcade' && arcade) office.react(arcade.found.size === arcade.cards.length ? 'victory' : 'arcade');
  arcade = undefined;
  teamFilters = {};
  if (eventRevealTimer) {
    clearTimeout(eventRevealTimer);
    eventRevealTimer = undefined;
    renderOffice();
  }
  furnitureDrag = undefined;
  plot?.dispose();
  plot = undefined;
  awards.attach(document.body);
  dialog.close();
  const closedView = view;
  view = '';
  if (notice === 'bench' || notice === 'rush') notice = '';
  renderHelper();
  if (closedView === 'settings') {
    $(title ? '#studio-title [data-studio="settings"]' : '#footer [data-studio="settings"]')?.focus({ preventScroll: true });
  } else if (title) {
    const target = returningFocus?.isConnected && returningFocus.closest('#studio-title')
      ? returningFocus : $('#studio-title-actions button');
    target?.focus({ preventScroll: true });
  } else if (returningFocus?.isConnected && returningFocus !== document.body && !returningFocus.disabled &&
    returningFocus.checkVisibility({ visibilityProperty: true })) returningFocus.focus({ preventScroll: true });
  else focusOffice();
}

function renderDialog(keepPosition = true) {
  if (eventRevealTimer && dialog.querySelector('.studio-event-reveal')) return;
  plot?.dispose();
  plot = undefined;
  const scroll = keepPosition ? dialog.querySelector('.dialog-body')?.scrollTop : 0;
  const previousTree = keepPosition ? dialog.querySelector('[data-tree]') : null;
  const treeScroll = { left: previousTree?.scrollLeft ?? 0, top: previousTree?.scrollTop ?? 0 };
  const treeOpen = keepPosition && dialog.querySelector('.studio-bellman-details')?.open;
  const reviewOpen = keepPosition && dialog.querySelector('.postal-review')?.open;
  const focused = keepPosition ? document.activeElement?.dataset : null;
  dialog.dataset.view = 'studio-' + view;
  dialog.innerHTML = views[view]();
  awards.attach(dialog);
  dialog.querySelector('.dialog-body').scrollTop = scroll ?? 0;
  if (focused?.studio) {
    [...dialog.querySelectorAll('button')].find(item => !item.disabled && item.dataset.studio === focused.studio &&
      item.dataset.value === focused.value)?.focus({ preventScroll: true });
  }
  if (view === 'build' && dialog.open && !dialog.contains(document.activeElement)) {
    dialog.querySelector('#dialog-title').focus({ preventScroll: true });
  }
  const tree = dialog.querySelector('[data-tree]');
  const treeDetails = dialog.querySelector('.studio-bellman-details');
  if (treeDetails && treeOpen) treeDetails.open = true;
  if (reviewOpen && dialog.querySelector('.postal-review')) dialog.querySelector('.postal-review').open = true;
  if (tree) tree.scrollTo(treeScroll);
  const replay = dialog.querySelector('[data-studio="replay-plot"]');
  if (replay) {
    replay.hidden = !motion();
    plot = mountPlot(dialog.querySelector('[data-plot]'), motion());
  }
  renderHelper();
}

const currentHint = () => tutorialHint(studio, view, {
  fairDraft: draft?.id === 'fair',
  hiringCandidate: view === 'staff' && choice?.startsWith('hire/') ? choice.slice(5) : null,
  buildAvailable: !pins.monitor.hidden,
});

function renderHelper() {
  const active = !title && studio?.phase === 'office';
  highlighted?.removeAttribute('data-guide-focus');
  highlighted = null;
  dialog.removeAttribute('data-guide-tip');
  helper.hidden = !active || view === 'event' || view === 'settings';
  if (helper.hidden) return;
  const root = view ? dialog : app;
  const hint = currentHint();
  const cue = hint && root.querySelector(hint.selector) ? hint : null;
  const messages = {
    bench: ['.studio-bench', 'Стенд даёт ещё 4 часа работы оборудования. Поможет, если тестировщики ждут свободный стенд.'],
    rush: ['.studio-rush', 'Правка даёт деньги и занимает часы команды. Проверь влияние на смену перед запуском.'],
    first: ['#board-pin', 'На доске видна разница между собранными и проверенными блоками. Посмотри, что задерживает выпуск.'],
    orders: ['#laptop-pin', 'У ноутбука есть новые заказы. Открой любой, чтобы примерить условия.'],
    event: ['#laptop-pin', 'В «Заказах» появилось случайное событие. Ты сам решаешь, активировать ли его.'],
  };
  const noticeHere = (notice === 'bench' && view === 'investments') || (notice === 'rush' && view === 'problems') ||
    (['first', 'orders'].includes(notice) && !view);
  const message = cue && (cue.index == null || cue.officeTour) ? null
    : (noticeHere ? messages[notice] : null) ?? (!view && studio.signal ? messages.event : null);
  const text = message?.[1] ?? cue?.text;
  const showTip = !!text && !studio.guide.hidden;
  const toggle = text ? button(icon('info', 14) + (showTip ? ' Свернуть подсказку' : ' Показать подсказку'),
    'guide-toggle', { style: 'text-button' }) : '';
  const step = guideSteps[studio.guide.step];
  const resume = !text && step && !studio.contracts.length && !studio.pending && !studio.reportDue &&
    (step.view !== 'brief' || !studio.active)
    ? button('Продолжить обучение', 'guide-resume', { style: 'secondary' }) : '';
  const pendingNotice = notice && message;
  const arrows = cue?.index != null && !message ? `<div class="studio-guide-nav">
      ${button(cue.officeTour ? 'Назад' : icon('arrow', 19) + '<span class="visually-hidden">Предыдущая подсказка</span>', 'guide-back', { disabled: cue.index === 0 })}
      ${button(cue.officeTour ? (cue.finish ? 'Готово' : 'Дальше') : icon('arrow', 19) + '<span class="visually-hidden">Следующая подсказка</span>', 'guide-next', {
    disabled: !!cue.action && cue.index >= studio.guide.reached,
  })}</div>` : pendingNotice ? button('Понятно', 'guide-dismiss', { style: 'text-button' }) : '';
  helper.classList.toggle('resume-only', !!resume);
  helper.innerHTML = resume || `${showTip ? `<div class="studio-tip"><div aria-live="polite">
    ${cue && !message ? `<strong>${cue.title}</strong>` : ''}<p>${text}</p></div>${arrows}</div>` : ''}
    <div class="studio-helper-tools">${toggle}</div>`;
  if (!text && !resume) { helper.hidden = true; return; }
  if (view) {
    dialog.toggleAttribute('data-guide-tip', showTip);
    const neighbor = dialog.querySelector('.dialog-body');
    if (neighbor.nextElementSibling !== helper) neighbor.after(helper);
  } else if (helper.parentElement !== app) app.append(helper);
  if (!showTip) return;
  const target = root.querySelector(message?.[0] ?? cue.selector);
  if (!target || target.hidden) return;
  highlighted = target;
  target.setAttribute('data-guide-focus', '');
  const body = target.closest('.dialog-body');
  if (body) requestAnimationFrame(() => {
    if (highlighted !== target || !target.isConnected) return;
    const here = target.getBoundingClientRect(), inside = body.getBoundingClientRect();
    if (here.top < inside.top || here.bottom > inside.bottom) body.scrollTop += here.top - inside.top - 8;
  });
}

function resumeGuide() {
  const step = guideSteps[studio.guide.step];
  if (!step?.view) return close();
  if (step.view === 'team') return handleAction('team');
  if (step.view === 'shift') {
    if (studio.active) handleAction('shift');
    return;
  }
  if (step.view === 'brief' && !studio.active) draft = draftBrief('fair');
  open(step.view);
}

function playIntro() {
  introStep = Math.min(intro.length - 1, Math.max(0, Math.trunc(Number(studio.introStep) || 0)));
  introElapsed = intro[introStep].start;
  introBeat = 0;
  if (!purchaseArt.src) {
    purchaseArt.src = new URL('../assets/garage-purchase.png', import.meta.url).href;
    void purchaseArt.decode().then(() => {
      purchaseReady = true;
      if (!title && studio?.phase === 'intro' && intro[introStep].scene === 'purchase') {
        $('#office-outcome figure')?.prepend(purchaseArt);
      }
    }, () => {});
  }
  renderIntro();
  syncIntroMotion();
  if (!motion()) void audio.play(introSounds[intro[introStep].scene].still);
}

function stopIntroClock() {
  cancelAnimationFrame(introFrame);
  introFrame = introFrameTime = undefined;
}

function tickIntro(now) {
  introElapsed += Math.min(250, now - (introFrameTime ?? now));
  introFrameTime = now;
  if (introElapsed >= introDuration) {
    dissolveIntroFrame();
    finishIntro();
    return;
  }
  const next = intro[introStep + 1];
  if (next && introElapsed >= next.start) {
    if (next.scene === 'dream' || next.scene === 'wake') dissolveIntroFrame();
    swapIntro();
  }
  const { beats } = introSounds[intro[introStep].scene];
  while (introBeat < beats.length && beats[introBeat][0] <= introMoment()) {
    const [, cue, options = {}] = beats[introBeat++];
    if (typeof cue === 'number') playFootstep(cue, options.pan, options.strength);
    else void audio.play(cue, options);
  }
  introFrame = requestAnimationFrame(tickIntro);
}

function syncIntroMotion() {
  stopIntroClock();
  if (motion()) introFrame = requestAnimationFrame(tickIntro);
  else introDissolve?.cancel();
}

document.addEventListener('visibilitychange', () => { introFrameTime = undefined; });

function dissolveIntroFrame() {
  introDissolve?.cancel();
  const source = $('#scene');
  const previous = document.createElement('div');
  previous.className = 'studio-intro-frame';
  previous.setAttribute('aria-hidden', 'true');
  const snapshot = document.createElement('canvas');
  snapshot.width = source.width;
  snapshot.height = source.height;
  snapshot.getContext('2d').drawImage(source, 0, 0);
  previous.append(snapshot);

  const caption = $('#office-outcome');
  source.after(previous);
  if (caption.firstElementChild) {
    const copy = caption.cloneNode(true);
    copy.removeAttribute('id');
    const frame = source.getBoundingClientRect();
    const bounds = caption.getBoundingClientRect();
    const style = getComputedStyle(caption);
    Object.assign(copy.style, {
      inset: 'auto', top: `${bounds.top - frame.top}px`, left: `${bounds.left - frame.left}px`,
      width: `${bounds.width}px`, height: `${bounds.height}px`, margin: '0',
      padding: style.padding, overflow: 'hidden', background: style.background, boxShadow: style.boxShadow,
    });
    previous.append(copy);
    copy.scrollTop = caption.scrollTop;
  }
  const animation = previous.animate([{ opacity: 1 }, { opacity: 0 }],
    { duration: 720, easing: 'ease-in-out', fill: 'both' });
  introDissolve = animation;
  const release = () => {
    previous.remove();
    if (introDissolve === animation) introDissolve = undefined;
  };
  void animation.finished.then(release, release);
}

function renderIntro() {
  const focused = document.activeElement?.closest('#control');
  const opening = intro[introStep];
  audio.setMusicLevel(opening.speech ? .24 : .37);
  renderOffice();
  announce(opening.announcement?.replace('{name}', () => person().name) ?? opening.speech ?? (opening.scene === 'forum' ? 'На форуме игроки обсуждают «Островную почту».' : opening.label));
  if (focused && !transitioning) focusOffice();
}

function advanceIntro() {
  if (title || transitioning || studio?.phase !== 'intro' || motion()) return;
  if (introStep + 1 >= intro.length) return finishIntro();
  introElapsed = intro[introStep + 1].start;
  swapIntro();
  void audio.play(introSounds[intro[introStep].scene].still);
}

function swapIntro() {
  introStep += 1;
  introBeat = 0;
  save({ ...studio, introStep });
  renderIntro();
}

function finishIntro() {
  if (title || studio?.phase !== 'intro') return;
  stopIntroClock();
  audio.setMusicLevel(1);
  const { introStep: previousStep, ...campaign } = studio;
  save({ ...campaign, phase: 'office' });
  office.closingShot(false);
  office.position('board');
  renderOffice();
  announce('Гараж открыт. Откройте первый заказ и подберите команду.');
  focusOffice();
}

function setupView() {
  const options = (field, label, colors = false) => `<fieldset class="hero-options${colors ? ' hero-colors' : ''}">
    <legend>${label}</legend><div>${Object.entries(heroOptions[field]).map(([value, name]) =>
      `<label class="hero-option"${colors ? ` title="${name}"` : ''}>
        <input type="radio" name="${field}" value="${value}" data-hero="${field}"${heroDraft[field] === value ? ' checked' : ''}>
        <span>${colors ? `<i style="--swatch:${value}"></i>` : ''}<b>${name}</b></span></label>`).join('')}</div></fieldset>`;
  return layout('Создайте героя', `<form id="hero-form" class="hero-editor" novalidate>
    <div class="hero-fields">
      <canvas id="hero-preview" class="hero-preview" width="270" height="300" aria-label="Трёхмерный вид героя">${portrait(resolveHero('lera', heroDraft))}</canvas>
      <label for="hero-name">Имя</label>
      <input id="hero-name" name="name" autocomplete="off" aria-describedby="hero-name-error" value="${escapeText(heroDraft.name)}">
      <small id="hero-name-error" aria-live="polite"></small>
      ${options('gender', 'Пол')}
    </div>
    <div class="hero-fields">
      ${studio ? '<p class="studio-callout">Начало новой игры заменит текущую кампанию.</p>' : ''}
      ${options('hairstyle', 'Причёска')}
      ${options('hair', 'Цвет волос', true)}
      ${options('skin', 'Оттенок кожи', true)}
      ${options('shirt', 'Цвет одежды', true)}
      ${options('trousers', 'Цвет брюк', true)}
    </div></form>`,
  button('Назад', 'close') + `<button type="submit" form="hero-form" class="primary">${studio ? 'Заменить кампанию и начать' : 'Начать игру'}</button>`);
}

function startCampaign() {
  if (transitioning || view !== 'setup' || !heroDraft) return;
  const error = heroNameError(heroDraft.name);
  if (error) {
    $('#hero-name').setAttribute('aria-invalid', 'true');
    $('#hero-name-error').textContent = error;
    $('#hero-name').focus();
    return;
  }
  const profile = heroDraft;
  heroDraft = undefined;
  close();
  transitionFromTitle(() => {
    clearInterval(shiftClock);
    orderOrigin = undefined;
    draft = choice = postalGame = postalReview = shownSignal = undefined;
    notice = '';
    title = false;
    app.removeAttribute('data-studio-title');
    $('#studio-title-actions').replaceChildren();
    save(newStudio(profile.gender === 'male' ? 'misha' : 'lera', crypto.getRandomValues(new Uint32Array(1))[0], profile));
    office.position('board');
    playIntro();
  }, () => $('#control button')?.focus({ preventScroll: true }));
}

dialog.addEventListener('submit', event => {
  if (event.target.id !== 'hero-form') return;
  event.preventDefault();
  startCampaign();
});

dialog.addEventListener('input', event => {
  if (view !== 'setup') return;
  const input = event.target;
  if (input.id === 'hero-name') {
    heroDraft.name = input.value;
    input.removeAttribute('aria-invalid');
    $('#hero-name-error').textContent = '';
    return;
  }
  const field = input.dataset.hero;
  if (!field) return;
  heroDraft[field] = input.value;
  paintHero?.(resolveHero('lera', heroDraft));
});

function orderCards() {
  return [...dialog.querySelectorAll('[data-studio="select-project"]')];
}

function openOrders(restore = false) {
  if (notice === 'orders') notice = '';
  if (!restore) orderOrigin = undefined;
  open('orders');
  if (!restore || !orderOrigin) return;
  const cards = orderCards();
  const target = cards.find(card => card.dataset.value === orderOrigin.id) ??
    cards[Math.min(orderOrigin.index, cards.length - 1)] ?? dialog.querySelector('#dialog-title');
  dialog.querySelector('.dialog-body').scrollTop = orderOrigin.scroll;
  target.focus({ preventScroll: true });
  const body = target.closest('.dialog-body');
  if (body && (target.getBoundingClientRect().top < body.getBoundingClientRect().top ||
    target.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom)) target.scrollIntoView({ block: 'nearest' });
}

function projectsView() {
  const choices = orderCatalog(studio);
  const stagesDone = studio.release && platformProjects.filter(project =>
    studio.contracts.some(contract => contract.id === project.id && contract.result?.requiredMet)).length;
  const event = studio.signal ? `<article class="studio-laptop-event">
    ${button(icon('flag', 17) + ' Случайное событие', 'event')}
    <p>Доступно до начала следующей смены.</p></article>` : '';
  return layout('Заказы', `${event}
    ${studio.release ? `<p>Этапов Ruby Games завершено ${stagesDone} из ${platformProjects.length}.</p>` : ''}
    ${choices.length ? '' : '<p>Сейчас нет доступных заказов.</p>'}
    ${choices.some(order => !order.canSign) && (studio.active || studio.pending)
      ? '<p>Другие предложения можно посмотреть. Подпись станет доступна после расчёта по текущему заказу.</p>' : ''}
    <div class="studio-cards">${choices.map(({ project, canDecline }) => {
    const story = project.id === 'demo' || project.type === 'Платформа';
    const brief = draftBrief(project.id);
    const time = brief.clientDeadline && projectHours(brief, null, shiftResources(studio, brief.hours));
    const remaining = orderShiftsLeft(studio, project.id);
    const style = remaining === 1 ? 'studio-order-last-shift' : remaining === 2 ? 'studio-order-two-shifts' : story ? 'studio-story-order' : '';
    return `<article${style ? ` class="${style}"` : ''}>
      ${orderMeta(project)}
      <h3>${project.title}</h3>${offerDeadline(project.id)}${orderDescription(project)}
      ${project.id === 'demo' ? '<p>Демо открывает путь к релизу. До него можно выполнить другие заказы.</p>' : ''}
      ${platformGate(project)}
      ${time ? `<p>${brief.required} бл. Разработка ${number(time.dev.required)} ч. Тестирование с приёмкой ${number(time.qa.required)} ч.</p>
        ${supportSummary(time)}
        ${studio.staff.length ? `<p class="studio-meta">Есть по сроку: разработка ${number(time.dev.available)} ч, тестирование ${number(time.qa.available)} ч${time.shared ? `, общие ${number(time.shared)} ч` : ''}.</p>` : ''}
        <p>Оплата при сдаче ${income(brief.payment)}.${brief.urgencyBonus ? ` Доплата за срочность ${income(brief.urgencyBonus)} включена.` : ''}</p>` : ''}
      ${button('Ознакомиться', 'select-project', { value: project.id })}</article>`;
  }).join('')}</div>`, '', '', `<span class="studio-orders-shift">Смена ${studio.day}</span>`);
}

function platformGate(project) {
  if (project.type !== 'Платформа' || platformRequirementsMet(studio, project)) return '';
  return `<p class="studio-callout">Условия старта: ${offices[project.minOffice].title}, команда от ${project.minStaff} чел. Сейчас ${studio.staff.length} чел.</p>`;
}

function supportSummary(time) {
  const entries = supportWork.filter(({ id }) => time.support?.[id]);
  return entries.length ? `<p>${entries.map(({ id, title }) => `${title} ${number(time.support[id].required)} ч.`).join(' ')}</p>` : '';
}

function rushOffer() {
  const active = studio.pending ? studio.pending.active : studio.active;
  if (!active?.progress.express || (studio.pending?.ending ?? studio.ending)) return null;
  const day = studio.day + Number(!!studio.pending);
  const accepted = studio.rushDay === day;
  const resources = shiftResources(studio, active.brief.hours);
  const available = shiftPlans(active.brief, active.progress, resources);
  const sample = active.progress.left === 1 ? finalShiftChoices(active.brief, available) : available;
  const withRush = sample.find(plan => plan.express && plan.accept === (active.progress.left === 1)) ?? sample.find(plan => plan.express);
  const normal = withRush && sample.find(plan => !plan.express && plan.accept === withRush.accept);
  return { day, accepted, withRush, normal, payment: rushPayment(active.brief) };
}

function rushCard() {
  const offer = rushOffer();
  if (!offer) return '';
  const { day, accepted, withRush, normal, payment } = offer;
  return `<article class="studio-rush studio-callout"><h3>Срочная клиентская правка</h3>
    <p>Смена ${day} — ${expressJob.dev} ч разработки и ${expressJob.qa} ч тестирования — выплата ${income(payment)}.</p>
    <p>${accepted ? 'Перед запуском смены выберите план со срочной правкой.'
      : 'Правку можно принять перед запуском смены. После этого она появится в вариантах плана.'}</p>
    ${normal ? `<p>Пример выпуска с приоритетом тестирования: ${number(normal.dev)} собр. / ${number(normal.qa)} тест. → ${number(withRush.dev)} / ${number(withRush.qa)}.</p>`
    : '<p>Текущая команда не может вместить правку в смену.</p>'}
    ${button(accepted ? 'Отказаться от правки' : 'Принять правку', 'rush', { disabled: !withRush && !accepted })}</article>`;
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
    ${supportWork.filter(({ id }) => scheduled[id]).map(({ id, title }) => `<div><dt>${title}</dt><dd>${number(scheduled[id])} ч</dd></div>`).join('')}
  </dl>`;
}

function briefHours(brief, progress, resources) {
  const { dev, qa, shared, speedBonus, support } = projectHours(brief, progress, resources);
  const review = acceptanceHoursLeft(brief, progress);
  const supportRows = supportWork.filter(({ id }) => support?.[id]);
  return `<section class="studio-project-hours" aria-labelledby="brief-hours-title">
    <h3 id="brief-hours-title">${progress ? 'Осталось до дедлайна' : 'Часы на весь проект'}</h3>
    <p>${brief.clientBuild ? 'Сборку предоставил клиент. Тестирование можно начинать с первой смены.'
      : !brief.qa ? `На блок требуется ${number(brief.dev)} ч разработки. Отдельных тестов блоков нет, нужна общая приёмка.`
      : `На один блок нужно ${number(brief.dev)} ч разработки и ${number(brief.qa)} ч тестирования.`}</p>
    <div class="tableau-scroll" tabindex="0" role="region" aria-label="Таблица часов">
    <table class="studio-table"><thead><tr><th scope="col">Работа</th><th scope="col">Нужно</th><th scope="col">Есть</th></tr></thead>
      <tbody><tr><th scope="row">Разработка</th><td>${number(dev.required)} ч</td><td>${number(dev.available)} ч</td></tr>
        <tr><th scope="row">Тестирование</th><td>${number(qa.required)} ч</td><td>${number(qa.available)} ч</td></tr>
        ${supportRows.map(({ id, title }) => `<tr><th scope="row">${title}</th><td>${number(support[id].required)} ч</td><td>${number(support[id].available)} ч</td></tr>`).join('')}
        ${shared ? `<tr><th scope="row">Общие часы</th><td></td><td>${number(shared)} ч</td></tr>` : ''}
      </tbody></table></div>
    <p class="brief-review">В «Нужно» уже учтена приёмка. Из <strong>${number(qa.required)} ч</strong> тестирования <strong>${number(qa.required - review)} ч</strong> идут на блоки и <strong>${number(review)} ч</strong> на приёмку.</p>
    <p>Свободные часы тестирования можно заранее потратить на подготовку к приёмке, до ${number(brief.acceptance / 2)} ч.
      ${brief.clientDeadline ? 'Общую приёмку можно провести досрочно, когда весь объём готов.' : 'Финальная проверка проходит в последнюю смену.'}
      Стенд доступен ${number(resources.bench)} ч за смену.</p>
    ${shared ? '<p>Общие часы можно потратить на любую из двух работ.</p>' : ''}
    ${support?.design ? '<p>Геймдизайнер готовит материалы параллельно с разработкой.</p>' : ''}
    ${support?.infra ? '<p>Инженеры и тестировщики делят стенд. Час настройки серверов занимает полчаса стенда.</p>' : ''}
    ${speedBonus ? `<p>За счёт скорости команды за это время можно выполнить ещё ${number(speedBonus)} ч разработки.</p>` : ''}
  </section>`;
}

function orderCosts(resources, shifts, launchFee) {
  const { people, wages, rent, cost } = resources;
  return `<details class="studio-details studio-payroll">
    <summary>Расход: ${expense(cost * shifts + launchFee)} за ${shifts} см. <small>по текущим условиям</small></summary>
    <p>Зарплата ${expense(wages)} и аренда ${expense(rent)} за смену.${launchFee ? ` Размещение после приёмки ${expense(launchFee)}.` : ''}</p>
    <div class="tableau-scroll" tabindex="0" role="region" aria-label="Таблица зарплат"><table class="studio-table"><thead><tr>
      <th scope="col">Сотрудник</th><th scope="col">Часы оплаты</th><th scope="col">Ставка</th><th scope="col">За смену</th>
      </tr></thead><tbody>${people.map(worker => `<tr><th scope="row">${worker.name}${worker.assigned ? '' : ' — резерв'}</th>
      <td>${number(worker.time)}</td><td>${worker.skill === 'analysis' ? rate(worker.pay, 'смена') : rate(worker.wage, 'ч')}</td><td>${expense(worker.pay)}</td></tr>`).join('')}
      </tbody></table></div><p>Оплата начисляется за длительность смены в пределах личного лимита сотрудника. Резерв тоже оплачивается.</p>
    </details>`;
}

function reservePreview(brief) {
  if (!['demo', 'independent', 'publisher'].includes(brief.id)) return '';
  const reserve = projectReserve(brief, studio);
  if (reserve === null) return '<div class="studio-callout" data-project-reserve><p>Команда не успевает выполнить ТЗ при выбранных условиях. Измените состав, срок или объём.</p></div>';
  const gap = reserve - studio.cash;
  let release = '';
  if (brief.id === 'demo' && gap <= 0) {
    const { result } = forecastProject(brief, initialProgress(brief, studio.cash + brief.advance), studio);
    if (result?.requiredMet) {
      const afterDemo = makeBrief('independent');
      const releaseReserve = projectReserve(afterDemo, studio);
      if (releaseReserve !== null) {
        const releaseGap = releaseReserve - result.cash;
        release = `<p>Прогноз кассы после демо: ${money(result.cash)}. Для самостоятельного релиза при стандартном ТЗ потребуется ${money(releaseReserve)}${releaseGap > 0 ? `, не хватает ${expense(releaseGap)}` : ''}.</p>`;
      }
    }
  }
  return `<div class="studio-callout" data-project-reserve>
    <p><strong>Резерв до подписания: ${money(reserve)}.</strong> В кассе ${money(studio.cash)}.${gap > 0 ? ` Не хватает ${expense(gap)}. Можно вернуться к заказам.` : ''}</p>
    <p>Расчёт учитывает смены, аренду, применимые срочные правки и плату за размещение. Случайные события в прогноз не входят.</p>${release}</div>`;
}

function briefPreview(brief, active) {
  const project = projectById[brief.id];
  const resources = shiftResources(studio, brief.hours);
  const shifts = active?.progress.left ?? brief.deadline;
  return `${active || project.scope.length === 1 ? `<p>${project.feature}, ${brief.required} бл. ${deadlineText(studio.day + shifts)}. ${brief.hours} ч/смена.</p>` : ''}
    ${brief.optionalBlocks ? `<p><strong>${brief.required} обязательных блоков.</strong> Ещё ${brief.optionalBlocks} блоков можно выпустить для премии ${income(brief.bonus)}. В таблице часов указан обязательный объём.</p>` : ''}
    ${active && brief.extra ? `<p>Дополнительно: «${project.extra}».</p>` : ''}
    ${draft ? reservePreview(brief) : ''}
    ${briefHours(brief, active?.progress, resources)}
    <div class="studio-terms-money">
      ${orderCosts(resources, shifts, brief.launchFee)}
      ${brief.clientDeadline ? '<p>Зарплату и аренду списывают только за отработанные смены.</p>' : ''}
      <p><strong>Оплата после приёмки ${income(brief.payment)}</strong>${brief.bonus ? `, с премией ${income(brief.payment + brief.bonus)}` : ''}.</p>
      ${brief.urgencyBonus ? `<p>В эту сумму входит доплата за срочность ${income(brief.urgencyBonus)}.</p>` : ''}
      ${brief.advance ? `<p>Аванс при утверждении: ${income(brief.advance)}.</p>` : ''}
    </div>`;
}

function briefView() {
  if (draft) draft = draftBrief(draft.id, draft);
  const active = draft ? null : studio.active;
  const brief = draft ?? active?.brief ?? last()?.brief;
  const project = projectById[brief.id];
  const item = draft && orderCatalog(studio).find(({ project: order }) => order.id === brief.id);
  const canSign = item?.canSign;
  const canDecline = item?.canDecline;
  const locked = draft && project.type === 'Платформа' && !platformRequirementsMet(studio, project);
  const slider = (label, field, min, max) => `<div class="studio-range" data-guide-term="${field}">
    <label for="terms-${field}">${label}</label><output for="terms-${field}">${brief[field]}</output>
    <input id="terms-${field}" type="range" min="${min}" max="${max}" step="1" value="${brief[field]}" data-brief-term="${field}"${min === max ? ' disabled' : ''}>
    <small>${min}</small><small>${max}</small></div>`;
  const maxDeadline = maxProjectDeadline(project, orderShiftsLeft(studio, brief.id));
  const termsLabel = maxDeadline === 1 ? 'Фиксированный срок в сменах' : 'Смены';
  return layout(project.title, `${orderMeta(project)}${draft ? offerDeadline(brief.id) : ''}${orderDescription(project)}
    ${draft ? platformGate(project) : ''}
    ${canDecline ? `<p>В кассе <strong>${money(studio.cash)}</strong>.</p>` : ''}
    ${!draft ? '<p>ТЗ утверждено.</p>' : `<div class="studio-form">
      ${project.scope.length > 1 ? slider('Блоки', 'required', project.scope[0], project.scope.at(-1)) : ''}
      ${slider(termsLabel, 'deadline', 1, maxDeadline)}
      ${slider('Длительность смены', 'hours', 1, maxShiftLength)}</div>`}
    <div data-brief-preview>${briefPreview(brief, active)}</div>
    ${draft && !canSign && !locked ? '<p>Подписать это ТЗ можно после расчёта по текущему заказу.</p>' : ''}`,
  (!active ? button('К заказам', 'orders') : '') + (canDecline ? button('Отказаться от заказа', 'decline-order') : '') +
  (active || canSign || locked ? button('К команде', 'team') : '') +
  (locked && nextOffice(studio) && studio.office < project.minOffice ? button('Улучшения офиса', 'investments') : '') +
  (active ? primary('К плану смены', 'shift', '', !!studio.pending)
    : draft ? primary(canDecline ? 'Принять заказ' : 'Утвердить ТЗ', 'sign', '', !canSign) : ''));
}

function workerCard(worker) {
  const employed = studio.staff.includes(worker.id);
  const assigned = studio.assigned.includes(worker.id);
  const hours = studio.active?.brief.hours ?? draft?.hours ?? 6;
  const analyst = worker.skill === 'analysis';
  const action = (label, id, disabled) => button(label, 'staff-check', { value: id + '/' + worker.id, disabled });
  const reserve = !analyst && !assigned;
  const classes = reserve ? 'studio-employed studio-reserve' : 'studio-employed';
  return `<article data-candidate="${worker.id}"${employed ? ` class="${classes}"` : ''}><span class="studio-meta">${worker.role} — ${worker.grade}${employed ? '<br>В команде' : ''}</span><h3>${worker.name}</h3>
    <p class="candidate-hours">${analyst ? `${rate(analystShiftPay, 'смена')} при любой длительности` : `До ${worker.hours} ч за смену — ${rate(worker.wage, 'ч')}`}</p><p>${worker.help}</p>
    ${employed && !analyst ? `<p class="studio-meta">${assigned ? 'На проекте' : 'В резерве'}</p>` : ''}
    <div class="studio-actions">${employed
      ? action('Уволить', 'fire') + (analyst ? '' : action(assigned ? 'В резерв' : 'На проект', 'assign'))
      : action(`<span>Нанять за ${rate(workerShiftPay(worker, hours), 'смена')}</span>`, 'hire', !canHire(studio, worker.id))}
      ${!employed && studio.staff.length >= officeCapacity(studio) ? '<small>Все места заняты</small>' : ''}
      ${(studio.deferred ?? []).some(change => change.id === worker.id) ? '<small>Изменение запланировано</small>' : ''}</div></article>`;
}

function teamControls(list, hours) {
  const select = (key, title, caption, options) => `<label>${title}
    <select data-team-filter="${key}"><option value="">${caption}</option>
      ${options.map(([value, name]) => `<option value="${escapeText(String(value))}"${teamFilters[key] === String(value) ? ' selected' : ''}>${escapeText(name)}</option>`).join('')}
    </select></label>`;
  const grades = new Set(list.map(worker => worker.grade));
  const limits = new Set(list.filter(worker => worker.skill !== 'analysis').map(worker => worker.hours));
  return `<div class="team-filters" role="group" aria-label="Фильтры команды">
    ${select('hours', 'Часы за смену', 'Любой', [...limits].sort((a, b) => a - b).map(n => [n, 'До ' + n + ' ч']))}
    ${select('grade', 'Уровень', 'Все уровни', [...grades].map(name => [name, name]))}
    ${select('status', 'Статус', 'Все', [['free', 'Кандидаты'], ['staff', 'В команде'], ['project', 'На проекте'], ['reserve', 'В резерве']])}
    ${select('sort', 'Сортировка', 'Исходная', [['pay', `Дешевле за ${hours} ч`], ['hours', 'Больше часов']])}
    ${button('Сбросить', 'team-reset', { disabled: !Object.values(teamFilters).some(Boolean) })}
  </div>`;
}

function matchesTeamFilters(worker) {
  const { grade, hours, status } = teamFilters;
  if (grade && worker.grade !== grade) return false;
  if (hours && (worker.skill === 'analysis' || worker.hours !== Number(hours))) return false;
  const employed = studio.staff.includes(worker.id);
  if (!status) return true;
  if (status === 'free') return !employed;
  if (status === 'staff') return employed;
  return employed && worker.skill !== 'analysis' && studio.assigned.includes(worker.id) === (status === 'project');
}

function teamView() {
  const list = crewCandidates(studio).filter(worker => studio.staff.includes(worker.id) ||
    ((worker.unlock ?? 0) <= studio.contracts.length && (worker.minOffice ?? 0) <= studio.office))
    .sort((left, right) => Number(studio.staff.includes(right.id)) - Number(studio.staff.includes(left.id)));
  const hours = studio.active?.brief.hours ?? draft?.hours ?? 6;
  const place = offices[studio.office], next = nextOffice(studio);
  const capacity = officeCapacity(studio);
  const departments = !!studio.release;
  const selectedDepartment = departments && teamSkill !== 'all';
  const pool = selectedDepartment ? list.filter(worker => worker.skill === teamSkill) : list;
  const staff = departments ? pool.filter(matchesTeamFilters) : pool;
  if (teamFilters.sort === 'pay') staff.sort((a, b) => workerShiftPay(a, hours) - workerShiftPay(b, hours));
  if (teamFilters.sort === 'hours') {
    const limit = worker => worker.skill === 'analysis' ? 0 : worker.hours;
    staff.sort((a, b) => limit(b) - limit(a));
  }
  const group = selectedDepartment ? hiringGroup(studio, teamSkill) : [];
  return layout('Команда', `<p><strong>${textGroup(place.title, `Занято ${studio.seats.filter(Boolean).length} из ${capacity}`)}</strong>.
    ${!studio.staff.length ? 'Откройте карточку кандидата. Перед наймом увидите, сколько часов он принесёт и сколько будет стоить смена.'
    : 'Сотрудники в резерве получают зарплату. Назначение определяет, чьи часы доступны проекту.'}</p>
    ${studio.staff.length >= capacity && next ? `<p>Все места заняты. ${next.title}, ${next.seats} рабочих мест за ${expense(next.price)}.
      Переезд доступен после первого заказа.</p>` : ''}
    ${studio.pending ? '<p>Изменения вступят в силу после завершения смены.</p>' : ''}
    ${canConsultAnalyst(studio) ? '' : '<p><strong>Аналитик.</strong> Доступен для найма после двух закрытых заказов.</p>'}
    ${studio.staff.length ? hoursStrip(shiftResources(studio, hours), hours) : ''}
    ${departments ? `<div class="studio-actions studio-departments" aria-label="Отделы">
      ${button(`Все отделы (${studio.staff.length})`, 'team-skill', { value: 'all', pressed: !selectedDepartment })}
      ${Object.entries(workTitle).map(([skill, name]) =>
      button(`${name} (${staffCountFor(list, skill)})`, 'team-skill', { value: skill, pressed: skill === teamSkill })).join('')}</div>
      ` : ''}
    ${departments ? teamControls(list, hours) : ''}
    ${group.length > 1 && group.every(worker => staff.includes(worker)) ? button(`Нанять группу из ${group.length} чел.`, 'staff-check', { value: 'hire-group/' + teamSkill }) : ''}
    ${staff.length ? `<div class="studio-cards">${staff.map(workerCard).join('')}</div>` : '<p>Никого не найдено. Измените фильтры или сбросьте их.</p>'}`,
  (next && studio.release ? button('Улучшения офиса', 'investments') : '') +
  (studio.active || draft ? primary('К ТЗ', 'brief') : primary('К заказам', 'orders')));
}

const staffCountFor = (list, skill) => list.filter(worker => worker.skill === skill && studio.staff.includes(worker.id)).length;

function staffCheckView() {
  const [action, id] = choice.split('/');
  const worker = studioWorker(studio, id);
  const next = staffChange({ ...studio, pending: null }, action, id);
  const hours = studio.active?.brief.hours ?? draft?.hours ?? 6;
  const before = shiftResources(studio, hours);
  const after = shiftResources(next, hours);
  const row = (title, old, updated, isCost = false) => {
    const format = isCost ? money : value => number(value) + ' ч';
    const color = updated === old ? '' : (updated > old) === isCost ? 'studio-expense' : 'studio-income';
    return `<div><small>${title}</small><strong>${format(old)} → <span class="${color}">${format(updated)}</span></strong></div>`;
  };
  const title = { hire: 'Подтвердить наём?', 'hire-group': 'Нанять отдел?', fire: 'Уволить сотрудника?', assign: 'Изменить назначение?' }[action];
  const people = action === 'hire-group' ? hiringGroup(studio, id).map(worker => worker.name).join(', ')
    : `${worker.name}, ${worker.role}. ${worker.help}`;
  return layout(title, `<p>${people}</p>
    <div class="studio-facts">${row('Зарплата за смену', before.wages, after.wages, true)}
      ${row('Разработка', before.scheduled.dev, after.scheduled.dev)}${row('Тестирование', before.scheduled.qa, after.scheduled.qa)}
      ${row('Общие часы универсала', before.scheduled.shared, after.scheduled.shared)}
      ${supportWork.filter(({ id }) => before.scheduled[id] || after.scheduled[id]).map(({ id, title }) =>
        row(title, before.scheduled[id], after.scheduled[id])).join('')}
      ${row('Анализ', before.scheduled.analysis, after.scheduled.analysis)}</div>`,
  button('Назад', 'team') + primary(studio.pending ? 'Запланировать после смены' : 'Подтвердить', 'staff-commit', choice,
    action === 'hire' && !canHire(studio, id)));
}

function investmentsView() {
  const next = nextOffice(studio);
  const active = studio.active;
  const resources = active && shiftResources(studio, active.brief.hours);
  const constrained = active && resources.qa + resources.shared > resources.bench &&
    projectHours(active.brief, active.progress, resources).qa.required > resources.bench;
  const investmentLabel = (label, id) => studio.deferred.some(change => change.action === 'invest' && change.id === id)
    ? 'Отменить запланированную покупку' : label;
  const equipment = studio.bench ? '<p>Стенд установлен.</p>' : `<p>Даёт ещё ${bench.qa} ч работы оборудования за смену.
    Тесты блоков и общая приёмка занимают время стенда. Чтобы использовать дополнительные часы, нужен свободный тестировщик или универсал.</p>
    ${button(investmentLabel('Купить стенд за ' + expense(bench.price), 'bench'), 'invest', { value: 'bench', disabled: !studio.pending && studio.cash < bench.price })}`;
  const expansion = studio.extraDesk ? '<p>Пятый стол на первом этаже установлен.</p>' : `<p>Переносит рабочее место с третьего этажа на первый. Общая вместимость студии остаётся 10 человек.</p>
    ${button(investmentLabel('Купить за ' + expense(extraDesk.price), 'extra-desk'), 'invest',
    { value: 'extra-desk', disabled: !studio.pending && studio.cash < extraDesk.price })}`;
  const roomDesk = 'extra-desk-' + officeRoom;
  return layout('Улучшения офиса', `<div class="studio-cards">
    <article class="studio-bench"><h3>${bench.title}</h3>${equipment}
      ${active ? `<p>${constrained ? 'Стенд ограничивает тестирование текущего заказа.' : 'Текущему заказу хватает часов стенда для этой смены.'}</p>` : ''}</article>
    ${next ? `<article><h3>${next.title}</h3><p>Рабочих мест: ${next.seats}. Этажей: ${officeRooms({ office: studio.office + 1 }).length}. Стенд на ${next.qa} ч тестирования.
      Аренда ${expense(next.rent)} за смену.</p>${button(investmentLabel('Переехать за ' + expense(next.price), 'office'), 'invest',
      { value: 'office', disabled: !studio.pending && studio.cash < next.price })}</article>` : ''}
    ${studio.office === 2 ? `<article><h3>${extraDesk.title}</h3>${expansion}</article>` : ''}
    ${studio.office === 4 ? `<article><h3>Шестой стол · Этаж ${officeRoom + 1}</h3>
      <p>В штаб-квартире ${officeCapacity(studio)} из 60 рабочих мест. На каждом этаже можно добавить один стол.</p>
      ${studio.extraDeskRooms?.includes(officeRoom) ? '<p>Шестой стол установлен.</p>' :
      button(investmentLabel('Купить за ' + expense(extraDesk.price), roomDesk), 'invest',
        { value: roomDesk, disabled: !studio.pending && studio.cash < extraDesk.price })}</article>` : ''}
    </div><p>Касса ${money(studio.cash)}. ${studio.pending ? 'Покупки вступят в силу после завершения смены.' : 'Переезд и покупка оплачиваются сразу.'}</p>`,
    studio.release ? (draft ? button('К ТЗ', 'brief') : button('К заказам', 'orders')) : '');
}

function deskView() {
  const worker = studioWorker(studio, studio.seats[deskIndex]);
  const occupant = worker ? `<div class="studio-callout"><strong>${worker.name} — ${worker.role}</strong>
      <p>${worker.help} ${worker.skill === 'analysis' ? `Зарплата ${rate(analystShiftPay, 'смена')}.`
        : `До ${worker.hours} ч за смену, ставка ${rate(worker.wage, 'ч')}.`}</p></div>`
    : '<p>Место свободно. При найме сотрудник займёт свободный стол.</p>';
  return layout('Стол ' + (deskIndex + 1), occupant + (studio.staff.length ? `<h3>Кто будет сидеть здесь</h3>
    <div class="studio-actions studio-desk-assignment">${studio.staff.map(id => button(studioWorker(studio, id).name, 'seat-worker',
    { value: id, pressed: worker?.id === id })).join('')}</div>${worker && studio.staff.length > 1
    ? '<p>При выборе другого сотрудника они поменяются местами.</p>' : ''}` : ''),
  button('К команде', 'team'));
}

function problemsView() {
  const report = last();
  const active = studio.active;
  const brief = active?.brief ?? report?.brief;
  const progress = active?.progress ?? report;
  const queue = progress && brief?.qa ? Math.max(0, completeBlocks(progress.dev) - completeBlocks(progress.qa)) : 0;
  const limiting = report?.binding.filter(limit => ['Часы разработки', 'Часы тестирования', 'Общие часы команды', 'Стенд для тестирования'].includes(limit));
  const specialistTime = active && projectHours(brief, progress, shiftResources(studio, brief.hours)).support;
  const specialistNotes = supportWork.filter(({ id }) => specialistTime?.[id]?.required > 0).map(({ id, title }) => {
    const { required, available } = specialistTime[id];
    return `<p>${title}: осталось ${number(required)} ч. До дедлайна есть ${number(available)} ч.${available < required ? ' Проверьте состав команды.' : ''}</p>`;
  }).join('');
  const reason = limiting?.includes('Стенд для тестирования') ? 'Стенд был занят до предела. Дополнительное оборудование увеличит пропускную способность.'
    : limiting?.includes('Общие часы команды') ? 'Общие часы ушли и на разработку, и на тестирование. Сравните приоритеты следующей смены.'
      : 'Проверено меньше блоков, чем собрано. Проверьте запас часов тестирования в следующем плане.';
  return layout('Анализ проблем', `${progress ? `<p>${studio.pending ? 'На начало смены: ' : ''}${brief?.clientBuild ? 'Предоставлено клиентом' : 'Разработано'} <strong>${completeBlocks(progress.dev)}</strong>
    ${brief?.qa ? `— Протестировано <strong>${completeBlocks(progress.qa)}</strong>` : ''}</p>` : ''}
    <div class="studio-callout">${queue ? `<strong>В очереди на тестирование ${queue} бл.</strong><p>${reason}</p>`
    : '<p>Готовые блоки не ждут тестирования.</p>'}</div>
    ${specialistNotes}
    ${studio.pending ? '<p>Следующий план будет доступен после завершения смены и просмотра итогов.</p>' : ''}
    ${rushCard()}`,
  (active ? button('ТЗ', 'brief') : button('Заказы', 'orders')) +
  (active && !studio.pending && !studio.reportDue ? primary('К плану смены', 'shift') : '') +
  (studio.reportDue ? primary('К итогам смены', 'shift-result') : '') +
  (active && !studio.pending ? analysisButton(active.brief.id, 'Аналитика', 'analytics') : ''));
}

function availableBuild(now) {
  const completed = (studio?.reports ?? []).reduce((total, report) =>
    total + completeBlocks(report.dev) - completeBlocks(report.before.dev), 0);
  const pending = studio?.pending;
  if (!pending) return completed;
  const progress = Math.max(0, Math.min(1, 1 - (pending.endsAt - now) / shiftDuration));
  const from = completeBlocks(pending.report.before.dev);
  const to = completeBlocks(pending.report.dev);
  return completed + Math.floor((to - from) * progress);
}

function prepareLayout() {
  const level = offices[studio.office].room;
  const { start, desks } = officeRooms(studio)[officeRoom];
  const items = studioFurniture(level, studio.bench && officeRoom === 0, desks).map(item =>
    item.id === 'tools' && roomTheme(level, officeRoom) ? { ...item, name: roomTheme(level, officeRoom).name } :
    item.id.startsWith('desk') ? { ...item, name: 'Стол ' + (start + Number(item.id.slice(4)) + 1) } : item);
  layoutDraft = { level, items, floor: studioFloor(level),
    positions: { ...studioFurniturePositions(level, items, studio.furniture?.[furnitureKey()], officeRoom) } };
}

function furnitureKey(room = officeRoom) {
  return room ? `${studio.office}-${room}` : studio.office;
}

function floorPercent([x, z]) {
  const [left, back, right, front] = layoutDraft.floor;
  return [(x - left) / (right - left) * 100, (z - back) / (front - back) * 100];
}

function furniturePosition(item) {
  return layoutDraft.positions[item.id] ?? item.bounds.slice(0, 2);
}

function laptopFootprint(item) {
  const [x, z, width, depth] = item.bounds;
  const [tableX, tableZ, tableWidth, tableDepth] = item.collisions[0];
  return `<span class="studio-furniture-footprint" aria-hidden="true"
    style="left:${50 + (tableX - x) / width * 100}%;top:${50 + (tableZ - z) / depth * 100}%;width:${tableWidth / width * 100}%;height:${tableDepth / depth * 100}%"></span>`;
}

function rearrangeView() {
  const { floor, items, selected, message } = layoutDraft;
  const shortNames = { laptop: 'Ноутбук', plant0: 'Горшок', plant1: 'Горшок' };
  const width = floor[2] - floor[0], depth = floor[3] - floor[1];
  return layout(`Перестановка — ${offices[studio.office].title}${officeRooms(studio).length > 1 ? ', этаж ' + (officeRoom + 1) : ''}`, `<p>Перетащи предмет или выбери его и нажми на свободное место.
    У препятствия предмет остановится, а на свободное место за ним перескочит. Стрелками можно подвинуть его точнее.</p>
    <div class="studio-floor-plan" data-floor-plan style="aspect-ratio:${width / depth}" aria-label="Вид помещения сверху">
    ${items.map(item => {
    const [left, top] = floorPercent(furniturePosition(item));
    return `<button type="button" class="studio-furniture ${item.tone}" style="left:${left}%;top:${top}%;width:${item.bounds[2] / width * 100}%;height:${item.bounds[3] / depth * 100}%"
      data-studio="select-furniture" data-value="${item.id}" aria-pressed="${selected === item.id}" title="${item.name}" aria-label="${item.name}">${item.id === 'laptop' ? laptopFootprint(item) : ''}<span>${shortNames[item.id] ?? item.name}</span></button>`;
  }).join('')}</div><p class="studio-layout-status" aria-live="polite">${message ?? (selected ? items.find(item => item.id === selected).name : '')}</p>`,
  button('По умолчанию', 'default-layout') + primary('Сохранить', 'save-layout'));
}

function moveFurniture(item, position, blocked = false) {
  const { level, items, positions } = layoutDraft;
  if (canPlaceFurniture(level, items, positions, item.id, position)) {
    const previous = furniturePosition(item);
    if (position.some((value, i) => value !== previous[i])) layoutDraft.positions = { ...positions, [item.id]: position };
    layoutDraft.message = blocked ? 'Предмет остановился у препятствия.' : `${item.name} перемещён.`;
  } else layoutDraft.message = 'Здесь предмет не помещается. Выбери свободное место.';
  renderDialog();
  dialog.querySelector(`[data-value="${item.id}"]`)?.focus({ preventScroll: true });
}

function postalReviewView(game, review) {
  const { minimum, excess, collisions, detours } = review;
  const advice = collisions ? `Проверяйте границу поля и рифы. На столкновения ушло ${postalMoves(collisions)}.` : '';
  const result = game.status === 'lost'
    ? `<p>Доставлено ${game.delivered} из ${game.stage}. Кратчайший путь для всей карты занимает ${postalMoves(minimum)}.</p>
      <p>${advice || 'Планируйте путь в порт после каждой доставки, кроме последней.'}</p>`
    : `<p>Вы прошли маршрут за ${postalMoves(game.turns)}. Кратчайший путь занимает ${postalMoves(minimum)}.</p>
      <p>${excess ? `Можно сэкономить ${postalMoves(excess)}. ${advice} ${detours ? `На обходы ушло ещё ${postalMoves(detours)}. Ищите более прямой путь между портом и островом.` : ''}`
    : 'Вы прошли кратчайшим путём.'}</p>`;
  return `<details class="studio-details postal-review"><summary>Разбор маршрута</summary>${result}</details>`;
}

function buildView() {
  const count = availableBuild(Date.now());
  if (!count) return layout('Игра «Островная почта»', '<p>Игра откроется, когда команда закончит первый блок.</p>');
  postalGame ??= newPostalGame(count);
  const game = postalGame;
  const cells = Array.from({ length: postalWidth * postalHeight }, (_, index) => {
    const tile = postalTile(game, index);
    return `<span class="${tile.kind}${tile.destination || tile.pickup ? ' destination' : ''}">${tile.boat ? '⛵' : tile.kind === 'port' ? '⚓'
      : tile.kind === 'reef' ? '▪' : tile.kind === 'island' ? '✉' : tile.kind === 'delivered' ? '✓' : ''}</span>`;
  });
  const message = game.status === 'won' ? 'Все посылки доставлены.' : game.status === 'lost' ? 'Ходы закончились.'
    : game.bumped ? 'Там пройти нельзя.' : game.loaded ? 'Вези посылку к выделенному острову.' : 'Вернись в порт за следующей посылкой.';
  return layout('Игра «Островная почта»', `<p>Сыграйте в текущую версию. Новые блоки открывают острова и рифы.</p><p>Маршрут ${game.stage}. Управляйте стрелками на экране или клавиатуре.</p>
    <div class="studio-postal-layout">
      <div class="studio-postal-map">
        <div class="studio-postal" aria-hidden="true">${cells.join('')}</div>
        <p class="studio-postal-key">⚓ Порт</p>
      </div>
      <div class="studio-postal-controls">${[['up', '↑', 'Вверх'], ['left', '←', 'Влево'], ['down', '↓', 'Вниз'], ['right', '→', 'Вправо']]
        .map(([value, symbol, label]) => button(`${symbol}<span class="visually-hidden">${label}</span>`, 'sail-postal', { value, disabled: game.status !== 'sailing' })).join('')}</div>
    </div>
    <p class="studio-postal-status" aria-live="polite">${message} Доставлено ${game.delivered} из ${game.stage}. Осталось ходов ${game.limit - game.turns}.</p>
    ${postalReview ? postalReviewView(game, postalReview) : ''}`,
  button('Начать маршрут заново', 'reset-postal') +
    (postalStage(count) > game.stage ? button(`Открыть маршрут ${postalStage(count)}`, 'postal-next') : ''));
}

const eventTones = { income: 'positive', jackpot: 'positive', loss: 'negative', absurd: 'negative', choice: 'neutral' };

function eventView() {
  if (eventRevealTimer) return layout('Случайное событие',
    `<div class="studio-event-reveal">
      <span class="studio-event-die" aria-hidden="true"><span>${die}</span></span>
      <p role="status">Бросаем кубик…</p>
    </div>`);
  const event = studio.signal && eventFromSignal(studio.signal);
  const receipt = studio.eventReceipt;
  const known = !event && receipt && eventById[receipt.id];
  const effect = (amount, type) => amount > 0 ? `<p>Награда ${income(amount)}.</p>`
    : amount < 0 ? `<p>${type === 'bench' ? 'Стоимость стенда' : 'Списание'} ${expense(-amount)}.</p>`
      : !type ? '<p>Касса не изменится.</p>' : '';
  if (studio.eventPending) {
    const opened = eventFromSignal(studio.eventPending);
    return layout(opened.title, `<p>${opened.detail}</p>${effect(opened.amount, opened.effect)}`, '', eventTones[opened.group]);
  }
  if (known) return layout(known.title, `<p>${known.detail}</p>
    ${receipt.worker ? `<p>Место освободил сотрудник ${workerDisplayName(receipt.worker)}.</p>` : ''}
    ${!receipt.missed ? effect(receipt.amount, known.effect) : ''}
    ${receipt.missed ? '<p>Сделку провести не удалось.</p>' : ''}`,
  studio.ending ? primary('Итог кампании', 'ending') : button('К заказам', 'orders'), eventTones[known.group]);
  if (!event) return layout('Случайное событие', '<p>Это событие уже недоступно.</p>');
  const danger = event.group === 'absurd';
  return layout('Активировать случайное событие?', `<p>${
    danger ? 'Событие может изменить состав команды или ход кампании.'
      : event.effect === 'bench' ? event.detail : 'Событие может изменить кассу студии.'}</p>
    ${event.effect === 'bench' ? effect(event.amount, event.effect) : ''}
    ${studio.pending ? '<p>Эффект применится после смены.</p>' : ''}`,
  button('Отмена', 'orders') + primary(event.effect === 'bench' ? 'Купить стенд' : 'Активировать', 'activate-event'));
}

function shiftView() {
  const { brief } = studio.active;
  if (brief.id === 'ruby-launch' && !platformRequirementsMet(studio, projectById[brief.id])) {
    return layout('План смены', '<p>Для публичного запуска Ruby Games снова соберите команду из 50 человек.</p>',
      primary('К команде', 'team'));
  }
  const progress = projectProgress(studio);
  const resources = shiftResources(studio, brief.hours);
  const lastShift = progress.left === 1;
  const plans = availableShiftPlans(brief, progress, resources, studio.rushDay === studio.day);
  const selected = plans.find(plan => plan.id === choice) ?? (plans.length === 1 ? plans[0] : null);
  const baseline = plans[0];
  const main = plans.filter(plan => !plan.express && !plan.accept);
  const modes = [
    { id: 'both', title: 'Разработка и тестирование', reason: 'Одна из работ сейчас недоступна.' },
    { id: 'dev', title: 'Только разработка', reason: progress.dev >= target(brief) ? 'Все блоки собраны.' : 'Разработка в этой смене недоступна.' },
    { id: 'qa', title: 'Только тестирование', reason: progress.dev <= progress.qa
      ? 'Нет собранных блоков для тестирования.' : 'Тестирование в этой смене недоступно.' },
  ];
  const cards = plans.map(plan => ({ plan }));
  if (!lastShift) cards.push(...modes.filter(mode => !main.some(plan => plan.mode === mode.id)));
  const signedBlocks = value => `${value > 0 ? '+' : ''}${number(value || 0)} бл.`;
  const planCard = ({ plan, title, reason }) => {
    if (!plan) return button(`<strong>${title}</strong><span>${reason}</span>`,
      'choose-plan', { style: 'simple-choice', disabled: true });
    const devChange = Math.round((plan.dev - baseline.dev) * 100) / 100;
    const qaChange = Math.round((plan.qa - baseline.qa) * 100) / 100;
    const comparison = devChange || qaChange
      ? `<small class="studio-plan-comparison">К плану ${baseline.number}:<br>– Разработать ${signedBlocks(devChange)}<br>– Протестировать ${signedBlocks(qaChange)}</small>` : '';
    const outcome = lastShift || plan.accept ? advanceShift(brief, progress, plan) : null;
    const result = outcome?.result;
    const development = number(plan.dev * brief.dev);
    const testing = number(plan.qa * brief.qa);
    const specialistHours = supportWork.filter(({ id }) => brief.support?.[id]).map(({ id, title }) =>
      `<br>${title} <b>${number(plan.support?.[id] ?? 0)} ч</b>`).join('');
    const effect = outcome?.due != null ? `<small>Кассы не хватит на платёж «${outcome.obligation}».</small>`
      : result ? `<small><b>${result.early ? 'Досрочная сдача' : 'К дедлайну'}</b>. Блоков готово ${result.ready}, обязательных ${brief.required}${plan.accept
        ? (result.requiredMet ? ' — ТЗ будет принято' : ' — ТЗ останется несданным') : ''}${brief.payment ? ` — Оплата ${income(result.payment)}` : ''}</small>` : '';
    return button(`<strong>${shiftPlanLabel(plan)}</strong>
      <span><b>Работы за смену</b><br>Разработать ${number(plan.dev)} бл. (${development} ч)<br>Протестировать ${number(plan.qa)} бл. (${testing} ч)${specialistHours}</span>
      ${comparison}${plan.reviewPrep ? `<small>Подготовка к приёмке ${number(plan.reviewPrep)} ч</small>` : ''}
      ${plan.accept ? `<small>Приёмка ${number(plan.model.reviewHours)} ч</small>` : ''}
      ${plan.express ? `<small>Срочная правка: ${expressJob.dev} ч разработки и ${expressJob.qa} ч тестирования</small>` : ''}
      ${lastShift && !plan.accept ? '<small>Без приёмки — ТЗ останется несданным.</small>' : ''}${effect}`,
    'choose-plan', { value: plan.id, style: 'simple-choice', pressed: plan === selected, accept: plan.accept });
  };
  const grid = options => `<div class="studio-cards studio-shift-cards">${options.map(planCard).join('')}</div>`;
  return layout('План смены', `<p>${projectTitle(brief.id)} — Осталось смен: ${progress.left}.<br>
      ${brief.clientBuild ? 'Предоставлено клиентом' : 'Разработано'} <strong>${number(progress.dev)} из ${target(brief)}</strong> блоков.<br>
      ${brief.qa ? `Протестировано <strong>${number(progress.qa)} из ${target(brief)}</strong> блоков.` : 'Проверка модуля входит в общую приёмку.'}</p>
    ${supportSummary(projectHours(brief, progress, resources))}
    ${brief.optionalBlocks ? `<p>Для оплаты нужно ${brief.required} блоков, все работы по ТЗ и приёмка. Премия за ${target(brief)} блоков составляет ${income(brief.bonus)}.</p>` : ''}
    <p>За смену спишется <strong>${expense(resources.cost)}</strong> при любом плане.
      ${lastShift || plans.some(plan => plan.accept) ? 'Для сдачи нужен весь обещанный объём и общая приёмка.' : ''}</p>
    <h3 class="studio-shift-focus">Варианты работы</h3>
    ${lastShift && plans.some(plan => !plan.accept)
      ? '<p>На весь объём работ и приёмку времени не хватает. Смену можно завершить без сдачи заказа.</p>' : ''}
    ${grid(cards)}`,
  button('Команда', 'team') + analysisButton(brief.id, 'Аналитика', 'analytics') +
    primary('Запустить смену', 'run', selected?.id, !selected));
}

function reportBody(report) {
  const contract = studio.contracts.find(entry => entry.day === report.day);
  const { brief, result } = report;
  const reason = report.due != null
    ? `Платёж «${report.obligation}» требует ${expense(report.due)}. В кассе ${money(report.cash)}.`
    : result ? `${outcomeText(result)}. ${result.early ? 'Заказ сдан досрочно.' : result.requiredMet ? 'Заказ сдан в срок.' :
      'До дедлайна можно было пересмотреть состав команды. Для следующего заказа попробуйте меньший объём.'}`
    : !brief.qa ? 'По ТЗ отдельные тесты блоков не нужны.' : report.dev > report.qa ? `В очереди на тестирование ${number(report.dev - report.qa)} блока. Сверьте запас часов тестирования.`
      : 'Тестирование успевает за разработкой.';
  return `<p>${projectTitle(report.id)} — Смена ${report.day}</p><div class="studio-facts">
    <div><small>${brief.clientBuild ? 'Предоставлено клиентом' : 'Разработано блоков'}</small><strong>${completeBlocks(report.dev)} из ${target(brief)}</strong></div>
    ${brief.qa ? `<div><small>Протестировано блоков</small><strong>${completeBlocks(report.qa)} из ${target(brief)}</strong></div>` : ''}
    ${supportWork.filter(({ id }) => brief.support?.[id]).map(({ id, title }) =>
      `<div><small>${title}</small><strong>${number(report.support?.[id] ?? 0)} из ${number(brief.support[id])} ч</strong></div>`).join('')}
    <div><small>Расход за смену</small><strong>${expense(report.cost)}</strong></div>
    <div><small>Касса после смены</small><strong>${money(report.cash)} (${changeCash(report.cash - report.cashBefore)})</strong></div>
    </div>
    <div class="studio-callout${report.due != null || (result && !result.requiredMet) ? ' studio-risk' : ''}">
    <p>${reason}</p>
    ${result?.requiredMet && brief.optionalBlocks ? `<p>${result.complete
      ? `Весь дополнительный объём готов. Получена премия ${income(brief.bonus)}.`
      : `${target(brief) - result.ready} дополнительных бл. остались за рамками сдачи.`}</p>` : ''}
    ${report.reviewPrep > (report.before.reviewPrep ?? 0)
      ? `<p>На подготовку к приёмке ушло ${number(report.plan.reviewPrep)} ч. На финальную проверку осталось ${number(acceptanceHoursLeft(brief, report))} ч.</p>` : ''}
    ${report.binding.length ? `<p>Ограничили выпуск: ${report.binding.join(', ').toLowerCase()}. Свободно ${number(report.free)} ч.</p>` : ''}
    ${report.income ? `<p>Доход за срочную правку: ${income(report.income)}.</p>` : ''}
    ${result ? `<p>${result.shiftsUsed ? `Отработано ${result.shiftsUsed} из ${brief.deadline} см. ` : ''}Оплата по ТЗ: ${income(result.payment)}${result.launchFee && report.due == null ? `. Размещение: ${expense(result.launchFee)}` : ''}.
      ${contract ? `Изменение кассы за проект: ${changeCash(contract.net)}.` : ''}</p>` : ''}</div>`;
}

function analysisButton(id, label, action, value) {
  if (hasProjectAnalysis(studio, id)) return button(label, action, { value });
  return canConsultAnalyst(studio) ? button('Нанять аналитика', 'team') : '';
}

function simplexPracticeView() {
  const brief = makeBrief('festival', { hours: 5 });
  const staff = ['dev', 'qa', 'generalist'];
  const resources = shiftResources({ office: 1, bench: false, staff, assigned: staff }, brief.hours);
  const plans = availableShiftPlans(brief, initialProgress(brief, 1000), resources, false);
  const selected = plans.find(plan => plan.id === practicePlan);
  const result = selected && (selected.dev >= 4 && selected.qa >= 2 ? 'Цель выполнена.' : selected.dev < 4
    ? 'Для цели не хватило разработки.' : 'Для цели не хватило тестирования.');
  const options = plans.map(plan => button(`<strong>${shiftPlanLabel(plan)}</strong>
    <span>Разработать ${number(plan.dev)}<br>Протестировать ${number(plan.qa)}</span>`, 'simplex-practice-plan',
  { style: 'simple-choice', value: plan.id, pressed: plan === selected })).join('');
  return `<p>За одну смену разработай не менее 4 блоков и протестируй не менее 2.
    В команде программист, тестировщик и универсал. У универсала одни и те же часы на обе работы.</p>
    <div class="studio-cards">${options}</div>
    ${result ? `<p role="status"><strong>${result}</strong> Разработано ${number(selected.dev)}, протестировано ${number(selected.qa)}.</p>` : ''}
    ${simplexView(plans, selected)}`;
}

function bellmanPracticeView() {
  const { remaining, state, branches } = practiceInvestment;
  if (!remaining) {
    const rows = investmentPractice.branches.map(({ action, child, value }) =>
      `<tr><th scope="row">${action.title}</th><td>${money(child.state.cash)}</td><td>${money(value)}</td></tr>`).join('');
    return `<h3 id="practice-step" tabindex="-1">Итог за ${investmentPractice.remaining} смены</h3>
      <p>Твой остаток в кассе — <strong>${money(state.cash)}</strong>. Максимум — <strong>${money(investmentPractice.value)}</strong>.</p>
      <p>Метод Беллмана оценивает каждый первый ход по лучшему результату, которого можно достичь за оставшиеся смены.</p>
      <table class="studio-table"><thead><tr><th scope="col">Первый ход</th><th scope="col">Касса после 1-й смены</th>
        <th scope="col">Лучшая касса к концу</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  const options = branches.map(({ action, child, outcome }) => button(
    `<strong>${state.equipped ? 'Продолжить смену' : action.title}</strong>
      <span>${child ? `Доход за смену ${money(child.state.income)}<br>Касса после смены ${money(child.state.cash)}` : outcome.error}</span>`,
    'bellman-practice-move', { style: 'simple-choice', value: action.id, disabled: !child })).join('');
  return `<p>Собери как можно больше денег за ${investmentPractice.remaining} смены. Пакет можно купить один раз.
    Его стоимость списывается сразу, а новый доход начисляется уже в этой смене.</p>
    <h3 id="practice-step" tabindex="-1">Смена ${state.index + 1} из ${investmentPractice.remaining}</h3>
    <p>В кассе <strong>${money(state.cash)}</strong>. Текущий доход за смену — ${money(state.income)}.</p>
    <div class="studio-cards">${options}</div>`;
}

function practiceView() {
  const simplex = practiceMode === 'simplex';
  const switcher = `<div class="studio-actions" role="group" aria-label="Алгоритм">
    ${button('Симплекс-метод', 'practice-mode', { value: 'simplex', pressed: simplex })}
    ${button('Метод Беллмана', 'practice-mode', { value: 'bellman', pressed: !simplex })}
  </div>`;
  const canRetry = simplex ? practicePlan !== undefined : practiceInvestment !== investmentPractice;
  return layout('Практика', switcher + (simplex ? simplexPracticeView() : bellmanPracticeView()),
    button('В меню', 'close') + (canRetry ? primary('Попробовать снова', 'practice-retry') : ''));
}

function reportView() {
  const report = last();
  const firstOrderFinished = report.id === 'fair' && report.result && studio.contracts.length === 1 && !studio.active;
  return layout(report.result ? 'Расчёт по проекту' : 'Итог смены', reportBody(report) +
    (studio.missedChanges?.length ? '<p>Часть отложенных изменений не применена. Проверьте кассу и свободные места.</p>' : ''),
    analysisButton(report.id, 'Аналитика смены', 'report-analysis', report.day) +
    primary(...(firstOrderFinished ? ['Обзор офиса', 'close'] : nextAction())));
}

function baseline(project) {
  if (baselineCache?.studio !== studio || baselineCache?.id !== project.key) {
    baselineCache = { studio, id: project.key, result: projectBaseline(studio, project) };
  }
  return baselineCache.result;
}

function archiveView() {
  const history = projectHistory(studio);
  const project = history.find(entry => String(entry.key) === String(archive.id)) ?? history[0];
  const report = project.shifts.find(entry => entry.day === archive.day);
  const analyst = hasProjectAnalysis(studio, project.brief.id);
  const projects = history.map(entry => button(projectTitle(entry.brief.id) +
    (entry.brief.startedDay ? `, с ${entry.brief.startedDay}-й смены` : ''), 'archive-project', {
    value: entry.key, pressed: entry === project,
  }));
  const shifts = project.shifts.map(entry => button(`Смена ${entry.day}: ${changeCash(entry.cash - entry.cashBefore)}`, 'archive-shift', {
    value: entry.day, pressed: entry === report,
  }));
  let content = '';
  if (report) {
    const graph = analyst ? shiftAnalysis(report) : null;
    content = (graph?.played ? simplexView(graph.plans, graph.played) : '') + reportBody(report);
  } else {
    content = `<h3>${projectTitle(project.brief.id)}</h3><p>${target(project.brief)} бл. — ${project.brief.deadline} см. по ${project.brief.hours} ч</p>
      ${analyst ? bellmanView(baseline(project), archive.inspect) : ''}`;
  }
  return layout('Отчёты', `<div class="studio-archive">
    <section><h3>ТЗ</h3><div>${projects.join('')}</div></section>
    <section><h3>Смены выбранного ТЗ</h3><div>${shifts.join('') || '<p>Смен пока нет.</p>'}</div></section>
    </div><details class="studio-details"><summary>История кассы</summary>
    ${studio.cashHistory.slice().reverse().map(entry =>
    `<p>Смена ${entry.day} — ${entry.title} — ${changeCash(entry.amount)}</p>`).join('') || '<p>Записей пока нет.</p>'}
    </details><div class="studio-archive-detail">${content}</div>`,
  (!analyst ? analysisButton(project.brief.id) : '') +
  (canConsultAnalyst(studio) ? button('Контрольный пример', 'control-example', { value: 'base' }) : ''));
}

function analyticsView() {
  if (analytics.example) {
    const { strategy, from, inspect } = analytics.example;
    const html = controlView(strategy, inspect);
    return layout('Контрольный пример', `<div class="studio-actions">${controlStrategies.map(([value, name]) =>
      button(name, 'control-example', { value, pressed: value === strategy })).join('')}</div>${html}`,
    primary(from === 'archive' ? 'К отчётам' : 'К аналитике', 'control-example-back'));
  }
  const brief = studio.active.brief;
  const project = projectHistory(studio).find(entry => entry.brief === brief);
  const calc = forecast();
  return layout('Аналитика проекта', `<p>${projectTitle(brief.id)} — Смена ${studio.day}</p>
    ${simplexView(availableShiftPlans(brief, projectProgress(studio), calc.resources, studio.rushDay === studio.day))}
    <details class="studio-details studio-bellman-details"><summary>Дерево Беллмана</summary>
      ${bellmanView(baseline(project), analytics.inspect)}</details>`,
  button('Контрольный пример', 'control-example', { value: 'base' }) +
    primary(analytics.from === 'shift' ? 'К плану смены' : 'К анализу проблем', 'analytics-back'));
}

function endingView() {
  const end = studioEnding(studio.ending, money);
  const paid = studio.contracts.filter(contract => contract.result.payment > 0).length;
  const sequel = ['independent', 'publisher'].includes(studio.ending.id);
  const headquarters = studio.ending.id === 'ruby-games';
  return layout(end.title, `<p>${end.summary} Проектов закрыто: ${studio.contracts.length}, оплачено: ${paid}. Касса ${money(studio.cash)}.</p>
    ${sequel ? `<p><strong>Следующая глава: Ruby Games.</strong> Партнёры готовы вложить ${income(platformFunding)} в запуск собственного магазина игр.</p>` : ''}
    ${reportBody(studio.ending.report)}`, button('К отчётам', 'archive') +
    (headquarters ? button('Посмотреть штаб-квартиру', 'close') : button('Повторить сцену', 'replay')) +
    (sequel ? button('В главное меню', 'main-menu') + primary('Начать Ruby Games', 'platform') : primary('В главное меню', 'main-menu')));
}

function restartView() {
  return layout('Начать заново?', '<p>В главном меню выбери «Новая игра». Текущая кампания сохранится до начала новой.</p>',
    button('Продолжить игру', 'close') + primary('В главное меню', 'main-menu'));
}

const settingStatus = enabled => enabled ? 'Вкл.' : 'Выкл.';

function updateSettingToggle(action, enabled) {
  const toggle = dialog.querySelector(`[data-studio="${action}"]`);
  toggle.setAttribute('aria-pressed', enabled);
  toggle.textContent = settingStatus(enabled);
}

function settingsView() {
  const toggle = (action, label, enabled) => button(settingStatus(enabled), action, { label, pressed: enabled });
  const volumeSetting = (action, label, symbol, volumeLabel) => {
    const { enabled, volume } = audioSettings[action];
    const level = settings[enabled] ? settings[volume] : 0;
    return `<div class="studio-setting">
      <strong>${icon(symbol, 18)} ${label}</strong>
      ${toggle(action, label, settings[enabled])}
      <label class="studio-setting-range">
        <input type="range" min="0" max="${volumeLevels.length - 1}" step="1" value="${volumeLevels.indexOf(level)}" data-audio-volume="${action}"
          aria-label="${volumeLabel}" aria-valuetext="${level}%">
        <output aria-hidden="true">${level}%</output>
      </label>
    </div>`;
  };
  return layout('Настройки', `<div class="studio-settings">
    <div class="studio-setting"><strong>Анимация</strong>${toggle('motion', 'Анимация', motion())}</div>
    ${volumeSetting('music', 'Музыка', 'music', 'Громкость музыки')}
    ${volumeSetting('click-sounds', 'Звуковые эффекты', 'speaker', 'Громкость эффектов')}
    <div class="studio-setting">
      <strong>Приближение камеры</strong>
      <label class="studio-setting-range">
        <input type="range" min="${minZoom}" max="${maxZoom}" step="${settingsStep}" value="${settings.cameraZoom}" data-camera-zoom
          aria-label="Приближение камеры" aria-valuetext="${settings.cameraZoom}%">
        <output aria-hidden="true">${settings.cameraZoom}%</output>
      </label>
    </div>
    <div class="studio-setting">
      <strong>Масштаб интерфейса</strong>
      <label class="studio-setting-range">
        <input type="range" min="${minScale}" max="${maxScale}" step="${settingsStep}" value="${settings.scale}" data-studio-scale
          aria-label="Масштаб игры" aria-valuetext="${settings.scale}%">
        <output aria-hidden="true">${settings.scale}%</output>
      </label>
    </div>
  </div>`, primary('Готово', 'close'));
}

let arcade;
function startArcade() {
  const cards = [...'◆★☀♥♣☾◆★☀♥♣☾'];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  arcade = { cards, found: new Set(), flipped: [], turns: 0 };
  open('arcade');
}

function flipCard(index) {
  const game = arcade;
  if (!game || game.found.has(index) || game.flipped.includes(index) || game.flipped.length === 2) return;
  game.flipped.push(index);
  if (game.flipped.length === 2) {
    game.turns++;
    const [a, b] = game.flipped;
    if (game.cards[a] === game.cards[b]) {
      game.found.add(a).add(b);
      game.flipped = [];
      if (game.found.size === game.cards.length) awards.award(['prop-arcade']);
      void audio.play(game.found.size === game.cards.length ? 'award' : 'confirm');
    } else setTimeout(() => {
      if (view !== 'arcade' || arcade !== game) return;
      game.flipped = [];
      renderDialog();
    }, 750);
  }
  renderDialog();
}

function arcadeView() {
  const { cards, flipped, found, turns } = arcade;
  return layout('Игровой автомат', `<p aria-live="polite">${found.size === cards.length ? 'Все пары собраны!' : 'Открывайте по две карточки и находите пары.'}
    Пар — ${found.size / 2} из 6. Ходов — ${turns}.</p>
    <div class="arcade-board">${cards.map((symbol, i) => {
      const solved = found.has(i), visible = solved || flipped.includes(i);
      return button(visible ? symbol : '?', 'flip-card', { value: i, disabled: solved,
        style: visible ? 'arcade-face' : 'arcade-back', label: `Карточка ${i + 1}${visible ? ', ' + symbol : ''}` });
    }).join('')}</div>`, button('Новая игра', 'arcade-reset') + primary('В офис', 'close'));
}

function useProp(prop) {
  if (!prop || studio.phase !== 'office' || $('#scene').hasAttribute('data-lift')) return;
  audio.unlockEffects();
  office.interact(prop.kind, motion(), () => {
    if (prop.kind === 'arcade') startArcade();
    else {
      announce(prop.label);
      awards.award(['prop-' + prop.kind]);
    }
  }, () => announce('Нет свободного подхода. Попробуйте переставить предмет.'), () => {
    if (prop.kind === 'music') audio.melody();
    else void audio.play(({ coffee: 'water', garden: 'water', cabinet: 'water', plant: 'water',
      reception: 'notice', book: 'paper', server: 'typing', sofa: 'bed' })[prop.kind] ?? 'deskTap');
  }, prop);
}

const views = {
  arcade: arcadeView,
  achievements: () => layout('Достижения', awards.html()),
  practice: practiceView,
  setup: setupView, orders: projectsView, brief: briefView, team: teamView, staff: staffCheckView,
  investments: investmentsView, shift: shiftView, report: reportView, archive: archiveView, analytics: analyticsView,
  ending: endingView, restart: restartView, settings: settingsView, desk: deskView, build: buildView, problems: problemsView, event: eventView,
  rearrange: rearrangeView,
};

function dismissEventToast() {
  clearTimeout(eventToastTimer);
  eventToast.hidden = true;
}

function notifyEvent() {
  dismissEventToast();
  if (!studio.signal) return;
  const { id, day } = studio.signal;
  const signalKey = `${studio.seed}/${day}/${id}`;
  if (shownSignal === signalKey) return;
  shownSignal = signalKey;
  eventToast.hidden = false;
  eventToastTimer = setTimeout(dismissEventToast, 2050);
  setTimeout(() => {
    if (!title && shownSignal === signalKey && !eventToast.hidden) void audio.play('notice');
  }, 250);
  announce('Новое событие. Откройте «Заказы» до следующей смены.');
}

function officeActivity(kind) {
  const pending = studio.pending;
  if (!pending || Date.now() >= pending.endsAt || (kind === 'flower' && studio.wateredShift === studio.day)) return;
  office.interact(kind, motion(), () => {
    if (studio.pending !== pending || Date.now() >= pending.endsAt) return;
    if (kind === 'flower') {
      const next = waterFlower(studio, Date.now());
      if (next === studio) return;
      const { stage } = flowerGrowth(next);
      const grew = stage !== flowerGrowth(studio).stage;
      save(next);
      renderOffice();
      announce(grew ? `Цветок вырос. Стадия ${stage + 1} из ${flowerStages}.` : 'Цветок полит.');
    } else if (kind === 'window-view') {
      awards.recordWindowView();
      announce('Герой выглянул в окно.');
    }
  }, () => announce('Подойти к этому месту сейчас не получается.'), () => {
    if (kind === 'flower' && studio.pending === pending && Date.now() < pending.endsAt) void audio.play('water');
  });
}

function completeShift(next) {
  const first = next.reports.length === 1;
  const arrivals = next.knownOffers.length > studio.knownOffers.length;
  save(tutorialAction(next, next.active?.brief.id === 'fair' && next.active.progress.left === 1 ? 'last-shift' : ''));
  if (first) notice = 'first';
  else if (arrivals) notice = 'orders';
}

function playCrewWork(now) {
  const { endsAt } = studio.pending;
  if (shiftSound?.endsAt !== endsAt) shiftSound = { endsAt, next: now + 800, beat: 0 };
  if (now < shiftSound.next) return;
  const room = officeRooms(studio)[officeRoom];
  const seats = studio.seats.slice(room.start, room.start + room.desks).flatMap((id, seat) => id ? [seat] : []);
  const beat = shiftSound.beat++;
  const secondTap = beat % 2;
  shiftSound.next = now + (secondTap ? 1550 + (beat % 5) * 170 : 180);
  if (!seats.length) return;
  const seat = seats[Math.floor(beat / 2) % seats.length];
  void audio.play(secondTap ? 'deskTap' : 'typing', { pan: [-.58, -.2, .24, .58, .36][seat], rate: .82 + seat * .075 });
}

function tickShift() {
  if (!studio?.pending) return;
  const now = Date.now();
  updateShiftDisplay(now);
  if (pins.monitor.hidden && availableBuild(now) > 0) {
    pins.monitor.hidden = false;
    office.invalidate();
    if (view === 'build') renderDialog();
    if (!view) renderHelper();
  }
  const next = settleStudioShift(studio, now);
  if (next === studio) {
    playCrewWork(now);
    if (!motion()) office.invalidate();
    return;
  }
  office.cancelWalk();
  const newFurniture = next.office !== studio.office || next.bench !== studio.bench || next.extraDesk !== studio.extraDesk ||
    next.extraDeskRooms !== studio.extraDeskRooms;
  clearInterval(shiftClock);
  const arrivals = next.knownOffers.length > studio.knownOffers.length;
  completeShift(next);
  const expiredDraft = draft && !orderShiftsLeft(studio, draft.id);
  if (expiredDraft) draft = undefined;
  if (arrivals && !next.ending) void audio.play('notice');
  renderOffice();
  if (view === 'rearrange' && newFurniture) {
    furnitureDrag = undefined;
    prepareLayout();
    renderDialog();
  }
  if (view === 'brief' && expiredDraft) {
    openOrders(true);
    announce('Смена завершена. У открытого заказа истёк срок.');
  } else {
    if (['event', 'orders', 'problems', 'build', 'brief', 'investments'].includes(view)) renderDialog();
    announce('Смена завершена. Итоги доступны в офисе.');
  }
}

function watchShift() {
  tickShift();
  if (!studio?.pending) return;
  clearInterval(shiftClock);
  shiftClock = setInterval(tickShift, 120);
}

function showEnding() {
  if (studio.ending.id === 'ruby-games') {
    renderOffice();
    open('ending');
    void audio.play('release');
    return;
  }
  close();
  playEnding(studioEnding(studio.ending, money), motion(), () => {
    audio.setMusicLevel(1);
    quietEndingSummary = true;
    try { renderOffice(); open('ending'); }
    finally { quietEndingSummary = false; }
  });
}

function returnToMenu() {
  close();
  stopIntroClock();
  introDissolve?.cancel();
  clearInterval(shiftClock);
  const reset = () => {
    audio.setMusicLevel(1);
    app.inert = false;
    $('#office').classList.remove('restarting');
    office.position('board');
    title = true;
    renderTitle();
    $('#studio-title-actions button').focus({ preventScroll: true });
  };
  if (!motion() || studio.phase === 'intro') return reset();
  app.inert = true;
  $('#office').classList.add('restarting');
  office.jumpOut(reset);
}

const actionsWithSound = new Set(['intro-next', 'skip-intro', 'sign', 'staff-commit', 'invest', 'run', 'shift-result', 'replay', 'activate-event']);

function showPresentation() {
  audio.setMusicLevel(.4);
  present(motion(), () => audio.setMusicLevel(1));
}

document.addEventListener('click', event => {
  if (!event.isTrusted) return;
  if (event.target.closest('#defense')) {
    audio.syncMusic();
    return;
  }
  if (event.target.closest('input[type="range"]')) return;
  const control = event.target.closest('button:not(:disabled), a[href], summary, input:not(:disabled):not([type="range"]), select:not(:disabled)');
  const action = control?.dataset.studio;
  if (action === 'music' || action === 'click-sounds' || control?.matches('[data-audio-volume]')) return;
  audio.unlockEffects();
  if (action !== 'presentation') audio.syncMusic();
  if (control && !actionsWithSound.has(action)) void audio.play('click');
}, { capture: true });

document.addEventListener('click', event => {
  const trigger = event.target.closest('button[data-studio]');
  if (!trigger || trigger.hidden || trigger.disabled || app.inert || transitioning) return;
  const { studio: action, value } = trigger.dataset;
  const station = Object.keys(pins).find(id => pins[id] === trigger);
  if (station && $('#scene').hasAttribute('data-lift')) return;
  if (station && ['desk', 'build', 'orders', 'problems'].includes(action) && studio?.phase === 'office') {
    office.walk(station, motion(), () => handleAction(action, value));
  } else handleAction(action, value);
});

$('#office').addEventListener('pointermove', event => {
  if (!event.target.matches('#scene') || title) return;
  const prop = office.propAt(event);
  event.target.title = prop?.label ?? '';
  event.target.style.cursor = prop ? 'pointer' : '';
});

$('#office').addEventListener('click', event => {
  if (title || !event.target.matches('#scene:not([data-lift])') || studio?.phase !== 'office' || app.inert) return;
  const prop = office.propAt(event);
  if (prop?.kind === 'lift') office.enterLift(motion());
  else if (prop) useProp(prop);
  else office.walkClick(event, motion());
});

$('#office').addEventListener('keydown', event => {
  if (title || app.inert || studio?.phase !== 'office' || !event.target.matches('#scene:not([data-lift])')) return;
  const offset = { ArrowLeft: [-.45, .2], ArrowRight: [.45, -.2], ArrowUp: [-.16, -.45], ArrowDown: [.16, .45] }[event.key];
  if (!offset) return;
  event.preventDefault();
  if (event.isTrusted) audio.unlockEffects();
  office.step(offset, motion());
});

const floorMenu = document.createElement('div');
floorMenu.id = 'floor-menu';
floorMenu.popover = 'manual';
floorMenu.setAttribute('role', 'menu');
floorMenu.setAttribute('aria-label', 'Выбрать этаж');
app.append(floorMenu);

function hideFloors(travel = false) {
  if (!floorMenu.matches(':popover-open')) return;
  floorMenu.hidePopover();
  $('[data-office-room]')?.setAttribute('aria-expanded', 'false');
  if (!travel) office.leaveLift(motion());
}

function showFloors(cabin = false) {
  const trigger = $('[data-office-room]');
  if (!trigger || view || title || studio.phase !== 'office') return;
  if (floorMenu.matches(':popover-open')) return hideFloors();
  const rooms = officeRooms(studio);
  floorMenu.innerHTML = `<header>${icon('lift', 20)} ${cabin ? 'Куда едем?' : 'Выберите этаж'}</header>` +
    rooms.map(({ start, desks }, index) => {
      const current = index === officeRoom;
      const occupied = studio.seats.slice(start, start + desks).filter(Boolean).length;
      return `<button type="button" role="menuitemradio" aria-checked="${current}" data-floor="${index}">
        <strong>Этаж ${index + 1}</strong><small>Занято ${occupied} из ${desks}</small>${current ? icon('check', 17) : ''}</button>`;
    }).reverse().join('');
  trigger.setAttribute('aria-expanded', 'true');
  floorMenu.showPopover();
  const rect = trigger.getBoundingClientRect();
  const x = cabin ? innerWidth / 2 : rect.left + rect.width / 2;
  const y = cabin ? (innerHeight - floorMenu.offsetHeight) / 2 : rect.top - floorMenu.offsetHeight - 14;
  floorMenu.style.left = Math.max(8, Math.min(innerWidth - floorMenu.offsetWidth - 8, x - floorMenu.offsetWidth / 2)) + 'px';
  floorMenu.style.top = Math.max(8, y) + 'px';
  floorMenu.querySelector('[aria-checked="true"]').focus();
}

$('#office-caption').addEventListener('click', event => {
  if (event.target.closest('[data-office-room]')) showFloors();
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('#floor-menu, [data-office-room]')) hideFloors();
});
floorMenu.addEventListener('click', event => {
  const option = event.target.closest('[data-floor]');
  if (!option) return;
  const room = Number(option.dataset.floor);
  hideFloors(room !== officeRoom);
  if (room !== officeRoom) handleAction('room', room);
  $('[data-office-room]')?.focus({ preventScroll: true });
});
floorMenu.addEventListener('keydown', event => {
  const items = [...floorMenu.querySelectorAll('button')];
  const index = items.indexOf(document.activeElement);
  if (event.key === 'Escape' || event.key === 'Tab') {
    hideFloors();
    $('[data-office-room]')?.focus({ preventScroll: true });
    return;
  }
  const next = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: items.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  items[(next + items.length) % items.length].focus();
});
window.addEventListener('resize', () => hideFloors());

function handleAction(action, value) {
  switch (action) {
    case 'title-new': showEditor(); return;
    case 'use-prop': useProp(activeProps.find(prop => prop.id === value)); return;
    case 'flip-card': flipCard(Number(value)); return;
    case 'arcade-reset': startArcade(); return;
    case 'achievements': open('achievements'); return;
    case 'presentation': showPresentation(); return;
    case 'title-continue': resumeCampaign(); return;
    case 'practice':
      practiceMode = 'simplex';
      practicePlan = undefined;
      practiceInvestment = investmentPractice;
      open('practice');
      return;
    case 'practice-mode':
      if (view === 'practice' && (value === 'simplex' || value === 'bellman')) {
        practiceMode = value;
        dialog.querySelector('.dialog-body').scrollTop = 0;
        renderDialog();
      }
      return;
    case 'practice-retry':
      if (view !== 'practice') return;
      if (practiceMode === 'simplex') practicePlan = undefined;
      else practiceInvestment = investmentPractice;
      dialog.querySelector('.dialog-body').scrollTop = 0;
      renderDialog();
      dialog.querySelector('[data-studio="practice-mode"][aria-pressed="true"]').focus();
      return;
    case 'simplex-practice-plan':
      if (view === 'practice' && practiceMode === 'simplex') { practicePlan = value; renderDialog(); }
      return;
    case 'bellman-practice-move': {
      if (view !== 'practice' || practiceMode !== 'bellman') return;
      const move = practiceInvestment.branches.find(branch => branch.action.id === value);
      if (!move?.child) return;
      practiceInvestment = move.child;
      renderDialog();
      dialog.querySelector('#practice-step').focus();
      return;
    }
    case 'office-activity': officeActivity(value); return;
    case 'ending': case 'restart': case 'settings':
      open(action); return;
    case 'build':
      open('build'); return;
    case 'rearrange': prepareLayout(); open('rearrange'); return;
    case 'select-furniture':
      layoutDraft.selected = value; layoutDraft.message = undefined; renderDialog(); return;
    case 'default-layout':
      layoutDraft.positions = { ...studioDefaultPositions(layoutDraft.level, officeRoom) }; layoutDraft.message = 'Восстановлена исходная расстановка.'; renderDialog(); return;
    case 'save-layout':
      save({ ...studio, furniture: { ...studio.furniture, [furnitureKey()]: layoutDraft.positions } });
      close(); renderOffice(); return;
    case 'room': {
      const room = Number(value);
      if (studio.phase !== 'office' || !officeRooms(studio)[room]) return;
      officeRoom = room;
      office.cancelWalk();
      renderOffice();
      return;
    }
    case 'event': if (view === 'orders' && studio.signal) open('event'); return;
    case 'brief': if (studio.active) draft = undefined; open('brief'); return;
    case 'team':
      if (!draft && !studio.active && studio.guide.reached >= 1 && !studio.contracts.length) {
        draft = draftBrief('fair');
      }
      save(tutorialAction(studio, 'team')); open('team'); return;
    case 'investments':
      if (!studio.guide.bench) { save({ ...studio, guide: { ...studio.guide, bench: true } }); notice = 'bench'; }
      open('investments'); return;
    case 'orders': openOrders(view === 'brief' || view === 'event'); return;
    case 'rush': {
      const offer = rushOffer();
      if (!offer || (!offer.withRush && !offer.accepted)) return;
      save({ ...studio, rushDay: offer.accepted ? null : offer.day });
      renderOffice(); renderDialog(); return;
    }
    case 'decline-order': {
      if (view !== 'brief' || !draft) return;
      const next = declineOrder(studio, draft.id);
      if (next === studio) return;
      save(next);
      draft = undefined;
      renderOffice();
      openOrders(true);
      return;
    }
    case 'guide-toggle':
      save({ ...studio, guide: { ...studio.guide, hidden: !studio.guide.hidden } }); renderHelper();
      helper.querySelector('[data-studio="guide-toggle"]').focus({ preventScroll: true }); return;
    case 'guide-back': case 'guide-next': {
      const cue = currentHint();
      if (cue?.index == null) return;
      const next = cue.index + (action === 'guide-next' ? 1 : -1);
      if (next < 0) return;
      if (action === 'guide-next' && cue.action && next > studio.guide.reached) return;
      if (cue.officeTour) {
        save({ ...studio, guide: { ...studio.guide, officeTour: next } });
        if (cue.finish && action === 'guide-next' && notice === 'orders') notice = '';
        renderHelper();
      } else {
        save(guideStep(studio, next));
        const step = guideSteps[studio.guide.step];
        if ((step?.view ?? '') !== view) resumeGuide();
        else renderHelper();
      }
      const control = helper.querySelector(`[data-studio="${action}"]:enabled`) ?? helper.querySelector('[data-studio="guide-toggle"]');
      if (!helper.hidden && control) control.focus({ preventScroll: true });
      else focusOffice();
      return;
    }
    case 'guide-resume':
      if (studio.guide.hidden) save({ ...studio, guide: { ...studio.guide, hidden: false } });
      resumeGuide(); return;
    case 'guide-dismiss': notice = ''; renderHelper(); return;
    case 'problems':
      if (notice === 'first') notice = '';
      if (!studio.guide.rush && (studio.pending ? studio.pending.active : studio.active)?.progress.express) {
        save({ ...studio, guide: { ...studio.guide, rush: true } }); notice = 'rush';
      }
      open('problems'); return;
    case 'desk': deskIndex = Number(value); open('desk'); return;
    case 'seat-worker':
      if (view === 'desk') { save(seatWorker(studio, deskIndex, value)); renderOffice(); renderDialog(); }
      return;
    case 'activate-event':
      if (view !== 'event' || !studio.signal) return;
      void audio.play('eventRoll');
      save(activateEvent(studio));
      dismissEventToast();
      if (!motion()) { renderOffice(); renderDialog(); return; }
      eventRevealTimer = setTimeout(() => {
        eventRevealTimer = undefined;
        renderOffice();
        if (view !== 'event' || !dialog.open) return;
        renderDialog();
        dialog.querySelector('#dialog-title').focus({ preventScroll: true });
      }, 960);
      renderDialog(false);
      dialog.querySelector('#dialog-title').focus({ preventScroll: true });
      return;
    case 'sail-postal':
      if (view !== 'build' || postalGame?.status !== 'sailing') return;
      postalGame = sailPostalGame(postalGame, value);
      if (postalGame.turns === 1) awards.award(['postal']);
      postalReview = postalAnalysis(postalGame);
      renderDialog();
      if (postalReview) dialog.querySelector('.postal-review summary')?.focus({ preventScroll: true });
      return;
    case 'reset-postal': case 'postal-next':
      if (view !== 'build' || !postalGame) return;
      postalGame = action === 'reset-postal' ? restartPostalGame(postalGame) : undefined;
      postalReview = undefined;
      dialog.querySelector('.postal-review')?.removeAttribute('open');
      renderDialog();
      return;
    case 'close': close(); return;
    case 'music': case 'click-sounds': {
      const { enabled, volume } = audioSettings[action];
      const slider = dialog.querySelector(`[data-audio-volume="${action}"]`);
      slider.valueAsNumber = settings[enabled] ? 0 : volumeLevels.indexOf(settings[volume]);
      commitSettingsSlider(slider);
      return;
    }
    case 'motion':
      settings.motion = !settings.motion; write(preferenceKey, settings);
      if (!motion()) office.cancelWalk();
      if (!title && studio?.phase === 'intro') { renderIntro(); syncIntroMotion(); }
      else renderOffice();
      updateSettingToggle(action, motion());
      return;
    case 'intro-next': advanceIntro(); return;
    case 'skip-intro':
      if (motion() && !title && studio?.phase === 'intro') dissolveIntroFrame();
      finishIntro();
      return;
    case 'select-project':
      if (view !== 'orders' || !orderCatalog(studio).some(({ project }) => project.id === value)) return;
      orderOrigin = { id: value, index: orderCards().findIndex(card => card.dataset.value === value),
        scroll: dialog.querySelector('.dialog-body').scrollTop };
      draft = draftBrief(value); save(tutorialAction(studio, 'order')); open('brief'); return;
    case 'sign': {
      if (!draft) return;
      const signedStudio = signBrief(studio, draft.id, draft);
      if (signedStudio === studio) return;
      save(tutorialAction(signedStudio, signedStudio.active.progress.left === 1 ? 'last-shift' : 'signed'));
      void audio.play('confirm');
      draft = choice = undefined; renderOffice();
      if (studio.reportDue) handleAction('shift-result');
      else open('shift');
      return;
    }
    case 'team-skill': teamSkill = value; renderDialog(); return;
    case 'team-reset':
      teamFilters = {};
      renderDialog();
      dialog.querySelector('[data-team-filter]').focus({ preventScroll: true });
      return;
    case 'staff-check': choice = value; open('staff'); return;
    case 'staff-commit': case 'invest': {
      const [change, id] = action === 'invest' ? ['invest', value] : value.split('/');
      const next = deferChange(studio, change, id);
      if (next !== studio) {
        save(next);
        void audio.play('confirm');
      }
      choice = undefined;
      renderOffice();
      if (action === 'invest') renderDialog();
      else open('team');
      return;
    }
    case 'shift':
      if (studio.pending || !studio.active) return;
      if (studio.reportDue) return handleAction('shift-result');
      choice = undefined; open('shift'); return;
    case 'choose-plan': choice = value; renderDialog(); return;
    case 'run': {
      const next = startStudioShift(studio, value, Date.now());
      if (next === studio) return;
      save(next);
      void audio.play('shiftStart');
      if (next.pending.ending && next.pending.ending.id !== 'ruby-games') playEnding.preload(studioEnding(next.pending.ending, money));
      close(); notifyEvent(); renderOffice(); watchShift();
      return;
    }
    case 'shift-result':
      if (!studio.reportDue) return;
      save({ ...studio, reportDue: false });
      if (studio.ending) showEnding();
      else { renderOffice(); open('report'); void audio.play('shiftReport'); }
      return;
    case 'archive': archive = {}; open('archive'); return;
    case 'archive-project': archive = { id: value }; renderDialog(false); return;
    case 'archive-shift': case 'report-analysis': {
      const report = studio.reports.find(entry => entry.day === Number(value));
      if (!report || (action === 'report-analysis' && !hasProjectAnalysis(studio, report.id))) return;
      archive = { id: report.brief.startedDay ?? report.id, day: report.day };
      open('archive'); return;
    }
    case 'analytics':
      if (!studio.active || !hasProjectAnalysis(studio, studio.active.brief.id)) return;
      analytics = { from: view };
      open('analytics'); return;
    case 'analytics-back':
      open(analytics.from); return;
    case 'control-example':
      if (!canConsultAnalyst(studio)) return;
      if (view !== 'analytics') analytics = {};
      analytics.example = { strategy: value, from: analytics.example?.from ?? view };
      open('analytics'); return;
    case 'control-example-back': {
      const { from } = analytics.example;
      delete analytics.example;
      open(from); return;
    }
    case 'tree-inspect':
      (view === 'archive' ? archive : analytics.example ?? analytics).inspect = value;
      renderDialog(); return;
    case 'replay-plot': plot?.replay(motion()); return;
    case 'replay': showEnding(); return;
    case 'platform': {
      const next = continueWithPlatform(studio);
      if (next === studio) return;
      save(next);
      renderOffice();
      openOrders();
      return;
    }
    case 'main-menu': returnToMenu(); return;
  }
}

function commitSettingsSlider(slider) {
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  slider.dispatchEvent(new Event('change', { bubbles: true }));
}

dialog.addEventListener('wheel', event => {
  if (view !== 'settings' || !event.deltaY || event.ctrlKey) return;
  const slider = event.target.closest('.studio-setting-range')?.querySelector('input');
  if (!slider) return;
  event.preventDefault();
  const previous = slider.value;
  if (event.deltaY < 0) slider.stepUp();
  else slider.stepDown();
  if (slider.value !== previous) commitSettingsSlider(slider);
}, { passive: false });

dialog.addEventListener('input', event => {
  if (view === 'settings') {
    const slider = event.target;
    if (!slider.matches('input[type="range"]')) return;
    const { audioVolume } = slider.dataset;
    const value = audioVolume ? volumeLevels[slider.valueAsNumber] : slider.valueAsNumber;
    if (audioVolume) {
      const { enabled, volume } = audioSettings[audioVolume];
      settings[enabled] = value > 0;
      if (value > 0) settings[volume] = value;
      updateSettingToggle(audioVolume, settings[enabled]);
      if (audioVolume === 'music') audio.syncMusic();
      else audio.syncEffects();
    } else if (slider.hasAttribute('data-camera-zoom')) {
      settings.cameraZoom = value;
      if (!title && studio?.phase === 'office') renderOffice();
    } else applyScale(value);
    const percent = value + '%';
    slider.setAttribute('aria-valuetext', percent);
    slider.nextElementSibling.value = percent;
    return;
  }
  const field = event.target.dataset.briefTerm;
  if (!field || view !== 'brief' || !draft) return;
  const next = makeBrief(draft.id, { ...draft, [field]: event.target.valueAsNumber }, orderShiftsLeft(studio, draft.id));
  if (!next) return;
  draft = next;
  save({ ...studio, draftTerms: { ...studio.draftTerms, [draft.id]: draft } });
  event.target.parentElement.querySelector('output').value = draft[field];
  const preview = dialog.querySelector('[data-brief-preview]');
  const updateHint = preview.contains(highlighted);
  const showPayroll = preview.querySelector('.studio-payroll').open;
  preview.innerHTML = briefPreview(draft);
  preview.querySelector('.studio-payroll').open = showPayroll;
  if (updateHint) renderHelper();
});

dialog.addEventListener('change', event => {
  const filter = event.target.dataset.teamFilter;
  if (view === 'team' && filter) {
    teamFilters[filter] = event.target.value;
    renderDialog();
    dialog.querySelector(`[data-team-filter="${filter}"]`).focus({ preventScroll: true });
    return;
  }
  if (view !== 'settings' || !event.target.matches('input[type="range"]')) return;
  write(preferenceKey, settings);
  if (event.target.dataset.audioVolume === 'click-sounds') {
    audio.unlockEffects();
    void audio.play('click');
  }
});

dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
dialog.addEventListener('keydown', event => {
  if (view === 'rearrange' && event.key.startsWith('Arrow')) {
    const item = layoutDraft.items.find(entry => entry.id === event.target.dataset.value);
    if (!item) return;
    event.preventDefault();
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    layoutDraft.selected = item.id;
    moveFurniture(item, furniturePosition(item).map((value, i) => value + direction[i] * (event.shiftKey ? .2 : .02)));
    return;
  }
  if (view !== 'build' || postalGame?.status !== 'sailing' || !event.key.startsWith('Arrow')) return;
  event.preventDefault();
  handleAction('sail-postal', event.key.slice(5).toLowerCase());
});

function floorPoint(event, bounds) {
  const [left, back, right, front] = layoutDraft.floor;
  return [left + (event.clientX - bounds.left) / bounds.width * (right - left),
    back + (event.clientY - bounds.top) / bounds.height * (front - back)];
}

function updateFurnitureDrag(event, drag) {
  const point = floorPoint(event, drag.bounds);
  if (Math.hypot(point[0] - drag.start[0], point[1] - drag.start[1]) > .005) drag.moved = true;
  const desired = point.map((value, i) => value + drag.offset[i]);
  if (!drag.moved) return { position: desired, blocked: false };
  const { level, items, positions } = layoutDraft;
  const target = dragFurniture(level, items, positions, drag.item.id, drag.position, desired);
  drag.position = target.position;
  return target;
}

dialog.addEventListener('pointerdown', event => {
  const floor = event.target.closest('[data-floor-plan]');
  if (!floor || event.button !== 0 || furnitureDrag) return;
  const marker = event.target.closest('[data-studio="select-furniture"]');
  const item = layoutDraft.items.find(entry => entry.id === (marker?.dataset.value ?? layoutDraft.selected));
  if (!item) return;
  event.preventDefault();
  const rect = floor.getBoundingClientRect();
  const bounds = { left: rect.left + floor.clientLeft, top: rect.top + floor.clientTop,
    width: rect.width - 2 * floor.clientLeft, height: rect.height - 2 * floor.clientTop };
  const start = floorPoint(event, bounds);
  const position = furniturePosition(item);
  const offset = marker ? position.map((value, i) => value - start[i]) : [0, 0];
  const active = marker ?? floor.querySelector(`[data-value="${item.id}"]`);
  furnitureDrag = { id: event.pointerId, item, bounds, offset, start, position, grabbed: !!marker, marker: active };
  floor.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  active.setAttribute('aria-pressed', 'true');
  layoutDraft.selected = item.id;
  floor.setPointerCapture(event.pointerId);
});

dialog.addEventListener('pointermove', event => {
  if (furnitureDrag?.id !== event.pointerId) return;
  const { position, blocked } = updateFurnitureDrag(event, furnitureDrag);
  if (!furnitureDrag.moved) return;
  const { marker } = furnitureDrag;
  const percent = floorPercent(position);
  marker.style.left = `${percent[0]}%`;
  marker.style.top = `${percent[1]}%`;
  marker.classList.toggle('blocked', blocked);
});

dialog.addEventListener('pointerup', event => {
  if (furnitureDrag?.id !== event.pointerId) return;
  const drag = furnitureDrag;
  furnitureDrag = undefined;
  const { position, blocked } = updateFurnitureDrag(event, drag);
  if (drag.moved || !drag.grabbed) moveFurniture(drag.item, position, blocked);
  else { renderDialog(); dialog.querySelector(`[data-value="${drag.item.id}"]`)?.focus({ preventScroll: true }); }
});

dialog.addEventListener('pointercancel', () => {
  if (!furnitureDrag) return;
  furnitureDrag = undefined;
  renderDialog();
});
reducedMotion.addEventListener('change', () => {
  if (!motion()) office.cancelWalk();
  if (!title && studio?.phase === 'intro') { renderIntro(); syncIntroMotion(); }
  else renderOffice();
});
renderTitle();
if (new URLSearchParams(location.search).has('presentation')) showPresentation();
