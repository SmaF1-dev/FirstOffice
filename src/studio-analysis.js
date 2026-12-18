import { controlExample } from './studio-campaign.js';
import { workerDisplayName } from './studio-projects.js';
import { availableShiftPlans, bestBranch, compareProjectResults, forecastProject, numberShiftPlans, planGraph,
  shiftPlanLabel, shiftPlans, shiftResources } from './studio-planning.js';

const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export const number = value => format.format(value);
export const money = value => `${value < 0 ? '-' : ''}$${number(Math.abs(value))}`;
export const signed = value => (value > 0 ? '+' : '') + money(value);
export const outcomeText = result => result.broke ? 'Кассовый разрыв'
  : result.complete ? 'ТЗ выполнено' : result.requiredMet ? 'Выполнена обязательная часть'
    : result.accepted ? 'Приёмка проведена, блоков не хватило' : 'Приёмка не проведена';

function table(head, rows) {
  return `<div class="tableau-scroll" tabindex="0" role="region" aria-label="Таблица расчёта"><table class="studio-table"><thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function details(title, body) {
  return `<details class="studio-details"><summary>${title}</summary>${body}</details>`;
}

function planDetails(plan) {
  const { model, load } = plan;
  const supportColumns = plan.support ? ['Геймдизайн, ч', 'Серверы, ч'] : [];
  return `<p>На срочную правку и приёмку зарезервировано ${number(model.fixedDev)} ч разработки и ${number(model.fixedQA)} ч тестирования.</p>
    ${model.serverBench ? `<p>Настройка серверов занимает ${number(model.serverBench)} ч стенда.</p>` : ''}
    ${plan.reviewPrep ? `<p>На подготовку к приёмке выделено ${number(plan.reviewPrep)} ч.</p>` : ''}
    ${table(['Сотрудник', 'Разработка, ч', 'Тестирование, ч', ...supportColumns, 'Анализ, ч', 'Свободно, ч'],
      load.map(row => [workerDisplayName(row.name), number(row.dev), number(row.qa), ...(plan.support ? [number(row.design), number(row.infra)] : []),
        number(row.analysis), number(row.free)]))}
    <p>Границы выбранного плана: ${plan.binding.join(', ').toLowerCase() || 'нет активного ограничения'}.</p>
    ${details('Ограничения для расчёта', table(['Ограничение', 'Разработка', 'Тестирование', 'Предел'], model.limits.map(row =>
      [row.title, number(row.a[0]), number(row.a[1]), number(row.max)])))}`;
}

export function shiftAnalysis(report) {
  const resources = shiftResources(report.office, report.brief.hours);
  const generated = shiftPlans(report.brief, report.before, resources, report.planId);
  const played = report.plan ?? generated.find(plan => plan.id === report.planId);
  const alternatives = generated.filter(plan => plan.id !== played?.id &&
    (report.optionIds ? report.optionIds.includes(plan.id) : (!plan.express || !!played?.express)));
  const plans = numberShiftPlans(played ? [played, ...alternatives] : alternatives);
  return { plans, played: plans.find(plan => plan.id === played?.id) };
}

function bellmanReason(best, choice) {
  if (!choice) return '';
  if (!best.broke && choice.broke) return 'На другом пути не хватает денег до сдачи.';
  if (best.complete && !choice.complete) return 'Этот путь позволяет выполнить ТЗ полностью.';
  if (best.requiredMet && !choice.requiredMet) return 'Этот путь позволяет сдать обязательную часть и получить оплату.';
  if (best.requiredMet && best.cash > choice.cash) return 'Оба пути позволяют сдать ТЗ. После этого пути в кассе останется больше денег.';
  if (!best.requiredMet && best.accepted && !choice.accepted) return 'Этот путь оставляет время на приёмку.';
  if (!best.requiredMet && best.ready > choice.ready) return 'К сроку этот путь даёт больше протестированных блоков.';
  if (best.cash > choice.cash) return 'После этого пути в кассе останется больше денег.';
  return 'При этих условиях пути дают одинаковый результат к сроку.';
}

export function bellmanView({ forecast, brief, day, reports = [] }, inspect) {
  const width = 176, height = 126, stepX = width + 28, stepY = height + 14, top = 26;
  const em = units => units / 16 + 'em';
  const cards = [], lines = [];
  const x = column => column * stepX;
  const y = row => top + row * stepY;
  const selected = inspect ?? '';
  function add(column, row, kind, title, state, parent, path, status = '') {
    const card = { column, row, kind, title, state, path, status };
    cards.push(card);
    if (parent) {
      const start = x(parent.column) + width, end = x(column), elbow = start + (end - start) / 2;
      const from = y(parent.row) + height / 2, to = y(row) + height / 2;
      lines.push(`<path class="${kind}" d="M${start} ${from} H${elbow} V${to} H${end}"/>`);
    }
    return card;
  }
  const root = add(0, 0, 'start', 'Условия на старте', forecast.node.state, null, '');
  const known = new Map([['', root]]);
  const optimal = [];
  const played = new Map();
  const close = (a, b) => Math.abs(a - b) < 1e-7;
  let node = forecast.node, parent = root, path = [];
  for (const [index, branch] of forecast.route.entries()) {
    path = [...path, node.branches.indexOf(branch)];
    node = branch.child;
    parent = add(index + 1, 0, 'optimal', branch.action.title, node.state, parent, path.join('/'),
      !node.state.left ? outcomeText(branch.value) : '');
    known.set(path.join('/'), parent);
    optimal.push({ branch, card: parent });
  }
  parent = root;
  let sharesPath = true;
  for (const [index, report] of reports.entries()) {
    const expected = optimal[index];
    if (sharesPath && expected?.branch.action.id === report.planId) {
      const state = expected.card.state;
      if (close(state.dev, report.dev) && close(state.qa, report.qa) && close(state.cash, report.cash) &&
        state.accepted === report.accepted && close(state.reviewPrep ?? 0, report.reviewPrep ?? 0)) {
        parent = expected.card;
        continue;
      }
    }
    sharesPath = false;
    const title = report.plan?.title ?? shiftAnalysis(report).played?.title ?? 'Выбранный план';
    const state = { dev: report.dev, qa: report.qa, cash: report.cash };
    const status = report.due != null ? 'Кассовый разрыв' : report.result ? outcomeText(report.result) : '';
    const key = `played:${report.day}`;
    played.set(key, { report, parent });
    parent = add(index + 1, 1, 'played', title, state, parent, key, status);
  }
  let decision;
  const [type, playedDay, option] = selected.split(':');
  if (type === 'played' && played.has(`played:${playedDay}`)) {
    const { report, parent: playedParent } = played.get(`played:${playedDay}`);
    const choices = forecastProject(report.brief, report.before, report.office, report.planId).node;
    const available = choices.branches.filter(({ action }) => action &&
      (report.optionIds ? report.optionIds.includes(action.id) : action.id === report.planId || !action.express || report.plan?.express));
    const best = available.find(branch => branch.value === choices.value) ??
      available.reduce((winner, branch) => !winner || compareProjectResults(branch.value, winner.value) > 0 ? branch : winner, null);
    const actualChoice = available.find(branch => branch.action.id === report.planId);
    const selectedChoice = available[Number(option)] ?? actualChoice;
    let row = 2;
    available.forEach((branch, index) => {
      if (branch === actualChoice) return;
      add(playedParent.column + 1, row++, 'alternative', branch.action.title, branch.child.state, playedParent,
        `played:${playedDay}:${index}`, !branch.child.state.left ? outcomeText(branch.value) : '');
    });
    if (best && selectedChoice) decision = { best, choice: selectedChoice, report };
  } else {
    node = forecast.node;
    parent = root;
    const prefix = [];
    for (const index of selected ? selected.split('/').map(Number) : []) {
      const branch = node.branches[index];
      if (!branch?.action) break;
      const best = bestBranch(node);
      if (best?.action) decision = { best, choice: branch, other: node.branches.find(item => item.action && item !== best) };
      prefix.push(index);
      const key = prefix.join('/');
      parent = known.get(key) ?? add(prefix.length, 2, 'alternative', branch.action.title, branch.child.state, parent, key);
      node = branch.child;
    }
    let row = 2;
    for (const [index, branch] of node.branches.entries()) {
      if (!branch.action) continue;
      const key = [...prefix, index].join('/');
      if (known.has(key)) continue;
      add(prefix.length + 1, row++, 'alternative', branch.action.title, branch.child.state, parent, key,
        !branch.child.state.left ? outcomeText(branch.value) : '');
    }
  }
  const columns = Math.max(...cards.map(card => card.column));
  const fullWidth = x(columns) + width + 4;
  const fullHeight = y(Math.max(...cards.map(card => card.row))) + height + 4;
  const labels = Array.from({ length: columns }, (_, index) =>
    `<span class="studio-tree-day" style="left:${100 * x(index + 1) / fullWidth}%">Смена ${day + index}</span>`).join('');
  const content = cards.map(({ column, row, kind, title, state, path: key, status }) => {
    const body = `<strong>${title}</strong><span>Собрано ${number(state.dev)}</span><span>Тесты ${number(state.qa)}</span>
      <span>Касса <span class="studio-value">${money(state.cash)}</span></span>${status ? `<span>${status}</span>` : ''}`;
    const style = `class="studio-tree-node ${kind}" style="left:${em(x(column))};top:${em(y(row))}"`;
    return `<button type="button" ${style} data-studio="tree-inspect" data-value="${key}" aria-pressed="${key === selected}">${body}</button>`;
  }).join('');
  const summary = branch => `${outcomeText(branch.value)} — ${number(branch.value.ready)} из ${brief.required} блоков — ${money(branch.value.cash)}`;
  const comparison = decision?.choice !== decision?.best ? decision?.choice : decision?.other;
  const explanation = decision ? `<div class="studio-tree-decision">
    <strong>Прогноз к сроку, если дальше выбирать по расчёту</strong>
    <p><strong>Ход по расчёту «${decision.best.action.title}»</strong> — ${summary(decision.best)}</p>
    ${comparison ? `<p><strong>Ход «${comparison.action.title}»</strong> — ${summary(comparison)}</p>
      <p>${bellmanReason(decision.best.value, comparison.value)}</p>` : ''}
    ${decision.report ? `<button type="button" class="text-button" data-studio="report-analysis" data-value="${decision.report.day}">Посмотреть Симплекс этой смены</button>` : ''}
  </div>` : '';
  return `<section class="studio-bellman" aria-label="Дерево Беллмана">
    <div class="studio-tree-legend"><span>Оптимальный путь по условиям первой смены</span>
      ${reports.length && !sharesPath ? '<span>Фактические смены игрока</span>' : ''}</div>
    <p>Беллман смотрит на все оставшиеся смены. Он проверяет, хватит ли денег до срока, можно ли сдать ТЗ и сколько денег останется после оплаты. Перед запуском смены сравнивай, какой выбор приблизит сдачу и сколько времени останется на тестирование и приёмку.</p>
    ${explanation || `<p>${reports.length && sharesPath ? 'Пока твои смены совпадают с расчётом. ' : ''}Нажми на узел, чтобы сравнить варианты и их итог к сроку.</p>`}
    <div class="studio-tree-scroll" data-tree tabindex="0" aria-label="Дерево смен слева направо">
      <div class="studio-tree-layout" style="width:${em(fullWidth)};height:${em(fullHeight)};--tree-card-width:${em(width)};--tree-card-height:${em(height)};--tree-fit:${1598 / fullWidth}cqw">
        <svg viewBox="0 0 ${fullWidth} ${fullHeight}" aria-hidden="true">${lines.join('')}</svg>
        ${labels}${content}
      </div>
    </div></section>`;
}

const plotColors = ['#217367', '#aa581b', '#6953a4', '#2569a4', '#9d3e6e', '#796419',
  '#474082', '#973f37', '#2a798f', '#635340', '#7b448d', '#406525'];
const planRulesMatch = (a, b) => a.express === b.express && a.accept === b.accept &&
  (a.support?.infra ?? 0) === (b.support?.infra ?? 0);

function productionPath({ dev, qa, model }, area) {
  const end = [dev, qa];
  if (!dev || !qa) return dev || qa ? [[0, 0], end] : [[0, 0]];
  const upperLimits = model.limits.filter(({ a }) => a[1] > 0);
  const height = x => Math.min(...upperLimits.map(({ a, max }) => (max - a[0] * x) / a[1]));
  const epsilon = 1e-7;
  const corners = [...new Set(area.map(([x]) => x).filter(x => x > epsilon && x < dev - epsilon))].sort((a, b) => a - b);
  const upper = [0, ...corners, dev].map(x => [x, height(x)]);
  if (Math.abs(upper.at(-1)[1] - qa) > epsilon ||
    upper.some(([, y], i) => i > 0 && y < upper[i - 1][1] - epsilon)) return [[0, 0], [dev, 0], end];
  const path = [[0, 0]];
  for (const [x, y] of upper.slice(0, -1)) {
    const point = [x, Math.min(qa, Math.max(path.at(-1)[1], y))];
    if (point[0] !== path.at(-1)[0] || point[1] !== path.at(-1)[1]) path.push(point);
  }
  return [...path, end];
}

export function simplexView(plans, played) {
  if (!plans.length) return '';
  const plan = played ?? plans[0];
  const reference = plans.filter(action => planRulesMatch(action, plan))
    .reduce((best, candidate) => candidate.qa > best.qa || (candidate.qa === best.qa && candidate.dev > best.dev) ? candidate : best, plan);
  const series = [reference, ...(played && played !== reference ? [played] : []),
    ...plans.filter(action => action !== reference && action !== played)];
  const area = planGraph(reference);
  const chart = { area, paths: series.map(action => productionPath(action, planRulesMatch(action, reference) ? area : planGraph(action))) };
  return `<section class="studio-simplex" aria-label="Симплекс">
      <div class="studio-chart-head"><h3>Симплекс</h3><button class="text-button" type="button" data-studio="replay-plot">Повторить анимацию</button></div>
      <figure class="studio-plot">
        <canvas width="650" height="265" data-plot='${JSON.stringify(chart)}' role="img"
          aria-label="Допустимая область и линии доступных планов смены"></canvas>
        <figcaption class="studio-plot-notes">
          <ul class="studio-legend">
            ${series.map((action, index) => `<li${action === reference ? ' class="reference"' : ''}>
              <i style="--plan-color:${plotColors[index % plotColors.length]}" aria-hidden="true"></i>
              <div><strong>${shiftPlanLabel(action)}</strong>
                ${action === reference ? ' — Эталон' : ''}${action === played ? ' — Сыгранный план' : ''}
                <small>Собрать ${number(action.dev)}, протестировать ${number(action.qa)}</small></div>
            </li>`).join('')}
          </ul>
          <p>Вправо растёт число разработанных блоков, вверх число протестированных.</p>
          <p>Зелёная область показывает возможный выпуск по условиям эталонного плана. Эталон отдаёт приоритет тестированию.</p>
          ${plans.some(action => action.support?.infra) ? '<p>Для разных часов настройки серверов симплекс считает отдельную область. Настройка занимает часть стенда и меняет доступный объём тестирования.</p>' : ''}
          <p>Если собранные блоки ждут проверки, попробуй больше тестирования. Если проверять пока нечего, сравни планы по выпуску разработки.</p>
        </figcaption>
      </figure>
    </section>
    ${details('Часы и ограничения расчёта', planDetails(played ?? reference))}`;
}

export const controlStrategies = [
  ['base', 'Один тестировщик'],
  ['early', 'Второй с первой смены'],
  ['late', 'Второй со второй смены'],
];

export function controlView(strategy, inspect) {
  const examples = controlStrategies.map(([id, title]) => ({ id, title, ...controlExample(id) }));
  const selected = examples.find(example => example.id === strategy);
  const forecast = selected.next ?? selected;
  const shift = ({ action }) => number(action.qa) + (action.accept ? ` и приёмка ${number(action.model.reviewHours)} ч`
    : action.reviewPrep ? ` и подготовка ${number(action.reviewPrep)} ч` : '');
  const html = `<p>Нужно сдать 6 блоков за две смены. Во всех вариантах уже есть разработчик и один тестировщик. Вместе они дают 6 ч разработки и 2 ч тестирования за смену.
    Один блок требует 2 ч разработки и 1 ч тестирования. На приёмку нужен ещё 1 ч, из него полчаса можно заложить на подготовку заранее.
    Дополнительный тестировщик даёт 2 ч за смену.</p>
    ${table(['Состав команды', 'Смена 1', 'Смена 2', 'Готово', 'Касса'], examples.map(example => [
      example.title, ...example.route.map(shift), `${example.result.ready} из 6`, money(example.result.cash),
    ]))}
    ${strategy === 'late' ? '<p>В первой смене работает один тестировщик. Ниже показан прогноз на вторую смену, когда к команде присоединяется второй.</p>' : ''}
    ${simplexView(availableShiftPlans(selected.brief, forecast.node.state, forecast.resources, false))}
    <details class="studio-details studio-bellman-details"><summary>Дерево Беллмана</summary>
      ${bellmanView({ forecast, brief: selected.brief, day: strategy === 'late' ? 2 : 1 }, inspect)}</details>`;
  return html;
}

export function mountPlot(canvas, animated) {
  const { area, paths } = JSON.parse(canvas.dataset.plot);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const points = [...area, ...paths.flat()];
  const [maxX, maxY] = [0, 1].map(axis => Math.max(1, Math.ceil(Math.max(...points.map(point => point[axis])))));
  let geometry;
  let frame;
  let progress;
  let disposed = false;

  function paint() {
    if (!geometry) return;
    const { width, height, left, right, top, bottom, font, fontSize, ink, xValues, yValues } = geometry;
    const toCanvas = ([x, y]) => [left + x / maxX * (right - left), bottom - y / maxY * (bottom - top)];
    function path(nodes) {
      ctx.beginPath();
      nodes.forEach((point, index) => index ? ctx.lineTo(...toCanvas(point)) : ctx.moveTo(...toCanvas(point)));
    }

    ctx.fillStyle = '#f6f9ef';
    ctx.fillRect(0, 0, width, height);
    ctx.font = font;
    ctx.strokeStyle = '#d7e1d3';
    ctx.lineWidth = 1;
    ctx.fillStyle = ink;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const x of xValues) {
      path([[x, 0], [x, maxY]]);
      ctx.stroke();
      ctx.fillText(number(x), toCanvas([x, 0])[0], bottom + fontSize);
    }
    ctx.textAlign = 'right';
    for (const y of yValues) {
      path([[0, y], [maxX, y]]);
      ctx.stroke();
      ctx.fillText(number(y), left - fontSize * .45, toCanvas([0, y])[1]);
    }
    ctx.textAlign = 'left';
    ctx.fillText('Протестировано, блоков', left, fontSize);
    ctx.textAlign = 'right';
    ctx.fillText('Собрано, блоков', right, height - fontSize * .7);
    path(area);
    ctx.closePath();
    ctx.fillStyle = '#b7d4be80';
    ctx.fill();
    ctx.strokeStyle = '#609475';
    ctx.stroke();
    for (const [index, points] of paths.entries()) {
      const edge = (points.length - 1) * progress;
      const first = points[Math.floor(edge)];
      const next = points[Math.ceil(edge)];
      const fraction = edge - Math.floor(edge);
      const point = first.map((value, axis) => value + (next[axis] - value) * fraction);
      const color = plotColors[index % plotColors.length];
      path([...points.slice(0, Math.floor(edge) + 1), point]);
      ctx.strokeStyle = color;
      ctx.lineWidth = index === 0 ? 5 : 2.5;
      if (index > 0) ctx.setLineDash(index % 2 ? [10, 7] : [3, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(...toCanvas(point), index === 0 ? 6 : 4, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function measure() {
    if (disposed) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const style = getComputedStyle(canvas);
    const fontSize = parseFloat(style.fontSize);
    const font = `${fontSize}px ${style.fontFamily}`;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.font = font;

    const stepValues = (max, count) => Array.from({ length: count + 1 }, (_, step) => step * max / count);
    const yValues = stepValues(maxY, Math.max(2, Math.min(5, Math.floor(height / (fontSize * 3.8)))));
    const textWidth = value => ctx.measureText(number(value)).width;
    const left = Math.max(...yValues.map(textWidth)) + fontSize * .9;
    const right = width - Math.max(fontSize, textWidth(maxX) / 2 + 4);
    const xStepWidth = Math.max(textWidth(maxX), textWidth(maxX * .75), fontSize * 3) + fontSize;
    const xValues = stepValues(maxX, Math.max(1, Math.min(6, Math.floor((right - left) / xStepWidth))));
    geometry = { width, height, font, fontSize, left, right, top: fontSize * 2.15, bottom: height - fontSize * 3,
      ink: style.color, xValues, yValues };
    paint();
  }

  function replay(animate) {
    cancelAnimationFrame(frame);
    canvas.dataset.playing = String(animate);
    progress = animate ? 0 : 1;
    paint();
    if (!animate) return;
    const start = performance.now();
    function advance(time) {
      progress = Math.min(1, Math.max(0, (time - start) / 1450));
      paint();
      if (progress === 1) canvas.dataset.playing = 'false';
      else frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
  }

  const observer = new ResizeObserver(measure);
  observer.observe(canvas);
  document.fonts.ready.then(measure);
  window.addEventListener('resize', measure);
  replay(animated);
  return {
    replay,
    dispose() {
      disposed = true;
      observer.disconnect();
      window.removeEventListener('resize', measure);
      cancelAnimationFrame(frame);
    },
  };
}
