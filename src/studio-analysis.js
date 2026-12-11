import { controlExample } from './studio-campaign.js';
import { bestBranch, planGraph, shiftPlans, shiftResources } from './studio-planning.js';

const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export const number = value => format.format(value);
export const money = value => `${value < 0 ? '-' : ''}$${number(Math.abs(value))}`;
export const signed = value => (value > 0 ? '+' : '') + money(value);
export const outcomeText = result => result.broke ? 'Кассовый разрыв'
  : result.complete ? 'ТЗ выполнено' : result.requiredMet ? 'Выполнена обязательная часть'
    : result.accepted ? 'Приёмка проведена, блоков не хватило' : 'Приёмка не проведена';

function table(head, rows) {
  return `<div class="tableau-scroll"><table class="studio-table"><thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function details(title, body) {
  return `<details class="studio-details"><summary>${title}</summary>${body}</details>`;
}

function planDetails(plan) {
  const { model, load } = plan;
  return `<p>На срочную правку и приёмку зарезервировано ${model.fixedDev} ч разработки и ${model.fixedQA} ч тестирования.</p>
    ${table(['Сотрудник', 'Разработка, ч', 'Тестирование, ч', 'Анализ, ч', 'Свободно, ч'],
      load.map(row => [row.name, number(row.dev), number(row.qa), number(row.analysis), number(row.free)]))}
    <p>Границы выбранного плана: ${plan.binding.join(', ').toLowerCase() || 'нет активного ограничения'}.</p>
    ${details('Ограничения для расчёта', table(['Ограничение', 'Разработка', 'Тестирование', 'Предел'], model.limits.map(row =>
      [row.title, number(row.a[0]), number(row.a[1]), number(row.max)])))}`;
}

export function shiftAnalysis(report) {
  const resources = shiftResources(report.office, report.brief.hours);
  const plans = shiftPlans(report.brief, report.before, resources, report.planId);
  const played = report.plan ?? plans.find(plan => plan.id === report.planId);
  if (played && !plans.some(plan => plan.id === played.id)) plans.push(played);
  return { plans, played };
}

export function bellmanView({ forecast, day, reports = [] }, inspect) {
  const width = 168, height = 94, stepX = 196, stepY = 108, top = 26;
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
  const root = add(0, reports.length ? .5 : 0, 'start', 'Условия на старте', forecast.node.state, null, '');
  const known = new Map([['', root]]);
  let node = forecast.node, parent = root, path = [];
  for (const [index, branch] of forecast.route.entries()) {
    path = [...path, node.branches.indexOf(branch)];
    node = branch.child;
    parent = add(index + 1, 0, 'optimal', branch.action.title, node.state, parent, path.join('/'),
      !node.state.left ? outcomeText(branch.value) : '');
    known.set(path.join('/'), parent);
  }
  parent = root;
  for (const [index, report] of reports.entries()) {
    const title = report.plan?.title ?? shiftAnalysis(report).played?.title ?? 'Выбранный план';
    const state = { dev: report.dev, qa: report.qa, cash: report.cash };
    const status = report.due != null ? 'Кассовый разрыв' : report.result ? outcomeText(report.result) : '';
    parent = add(index + 1, 1, 'played', title, state, parent, null, status);
  }
  node = forecast.node;
  parent = root;
  let prefix = [];
  for (const index of selected ? selected.split('/').map(Number) : []) {
    const branch = node.branches[index];
    if (!branch?.action) break;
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
  const columns = Math.max(...cards.map(card => card.column));
  const fullWidth = x(columns) + width + 4;
  const fullHeight = y(Math.max(...cards.map(card => card.row))) + height + 4;
  const labels = Array.from({ length: columns }, (_, index) =>
    `<span class="studio-tree-day" style="left:${x(index + 1)}px">Смена ${day + index}</span>`).join('');
  const content = cards.map(({ column, row, kind, title, state, path: key, status }) => {
    const body = `<strong>${title}</strong><span>Собрано ${number(state.dev)} · Тесты ${number(state.qa)}</span>
      <span>Касса ${money(state.cash)}${status ? ` · ${status}` : ''}</span>`;
    const style = `class="studio-tree-node ${kind}" style="left:${x(column)}px;top:${y(row)}px"`;
    return key === null ? `<article ${style}>${body}</article>`
      : `<button type="button" ${style} data-studio="tree-inspect" data-value="${key}" aria-pressed="${key === selected}">${body}</button>`;
  }).join('');
  return `<section class="studio-bellman" aria-label="Дерево Беллмана">
    <div class="studio-tree-legend"><span>Оптимальный путь по условиям первой смены</span>
      ${reports.length ? '<span>Фактические смены игрока</span>' : ''}</div>
    <p>Выберите узел, чтобы увидеть его альтернативы.</p>
    <div class="studio-tree-scroll" data-tree tabindex="0" aria-label="Дерево смен слева направо">
      <div class="studio-tree-layout" style="width:${fullWidth}px;height:${fullHeight}px">
        <svg width="${fullWidth}" height="${fullHeight}" aria-hidden="true">${lines.join('')}</svg>
        ${labels}${content}
      </div>
    </div></section>`;
}

export function simplexView(plans, selectedPlan, played) {
  const viewed = plans.find(action => action.id === selectedPlan);
  const plan = played ?? viewed ?? plans[0];
  const reference = plans.filter(action => action.express === plan.express && action.accept === plan.accept)
    .reduce((best, candidate) => candidate.qa > best.qa ? candidate : best, plan);
  const alternative = played && viewed && viewed.id !== played.id ? viewed : null;
  const moves = played ? plans.filter(action => action.id !== played.id) : plans;
  const chart = { area: planGraph(plan), paths: [reference.trace, plan.trace] };
  if (alternative) {
    chart.paths.push(alternative.trace);
    if (alternative.accept !== plan.accept || alternative.express !== plan.express) chart.outline = planGraph(alternative);
  }
  const result = item => `собрать ${number(item.dev)}, протестировать ${number(item.qa)}`;
  return `<section class="studio-simplex" aria-label="Симплекс">
      <div class="studio-chart-head"><h3>Симплекс</h3><button class="text-button" type="button" data-studio="replay-plot">Повторить анимацию</button></div>
      ${moves.length ? `<label class="studio-chart-select">${played ? 'Сравнить с' : 'План игрока'} <select data-compare-plan>
        ${played ? '<option value="">Выберите альтернативу</option>' : ''}
        ${moves.map(action => `<option value="${action.id}"${action === (played ? alternative : plan) ? ' selected' : ''}>${action.title}</option>`).join('')}
      </select></label>` : ''}
      <figure class="studio-plot">
        <canvas width="650" height="265" data-plot='${JSON.stringify(chart)}' role="img"
          aria-label="Допустимая область и траектории эталонного плана и плана игрока"></canvas>
        <figcaption class="studio-legend">
          <span><i></i><strong>Эталон</strong> · ${result(reference)}</span>
          <span><i></i><strong>${played ? 'Сыгранный план' : 'План игрока'}</strong> · ${result(plan)}</span>
          ${alternative ? `<span><i></i><strong>Альтернатива</strong> · ${result(alternative)}</span>` : ''}
        </figcaption>
      </figure>
      <p>Внутри области хватает часов. Эталон тестирует максимум блоков при тех же условиях смены.</p>
    </section>
    ${details('Часы и загрузка', planDetails(alternative ?? plan))}`;
}

const strategies = [['base', 'Оставить команду'], ['early', 'Нанять сразу'], ['late', 'Нанять после первой смены']];

export function controlView(strategy, selectedPlan, inspect) {
  const examples = strategies.map(([id, title]) => ({ id, title, ...controlExample(id) }));
  const selected = examples.find(example => example.id === strategy);
  const forecast = selected.next ?? selected;
  const shift = branch => number(branch.action.qa) + (branch.action.accept ? ' и приёмка' : '');
  const html = `<p>Нужно сдать 6 блоков за две смены. Исходная команда даёт 6 ч разработки и 2 ч тестирования за смену.
    Один блок требует 2 ч разработки и 1 ч тестирования. В последнюю смену ещё 1 ч уходит на приёмку.
    Дополнительный тестировщик даёт 2 ч за смену.</p>
    ${table(['Решение', 'Смена 1', 'Смена 2', 'Готово', 'Касса'], examples.map(example => [
      example.title, ...example.route.map(shift), `${example.result.ready} из 6`, money(example.result.cash),
    ]))}
    ${strategy === 'late' ? '<p>Смену 1 считаем со старым составом. Ниже прогноз из состояния после найма.</p>' : ''}
    ${simplexView(forecast.node.branches.map(branch => branch.action), selectedPlan)}
    <details class="studio-details studio-bellman-details"><summary>Дерево Беллмана</summary>
      ${bellmanView({ forecast, day: strategy === 'late' ? 2 : 1 }, inspect)}</details>`;
  return html;
}

const chartFrames = new WeakMap();

export function drawPlot(canvas, animated) {
  if (!canvas) return;
  cancelAnimationFrame(chartFrames.get(canvas));
  const { area, paths, outline = [] } = JSON.parse(canvas.dataset.plot);
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const points = [...area, ...outline, ...paths.flat()];
  const [maxX, maxY] = [0, 1].map(axis => Math.max(1, Math.ceil(Math.max(...points.map(point => point[axis])))));
  const left = 44, right = width - 18, top = 14, bottom = height - 52;
  const toCanvas = ([x, y]) => [left + x / maxX * (right - left), bottom - y / maxY * (bottom - top)];
  function path(nodes) {
    ctx.beginPath();
    nodes.forEach((point, index) => index ? ctx.lineTo(...toCanvas(point)) : ctx.moveTo(...toCanvas(point)));
  }
  function render(progress) {
    ctx.fillStyle = '#f6f9ef';
    ctx.fillRect(0, 0, width, height);
    ctx.font = '16px Rubik, sans-serif';
    ctx.strokeStyle = '#d7e1d3';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#385b47';
    for (let step = 0; step <= 4; step += 1) {
      const x = step * maxX / 4, y = step * maxY / 4;
      path([[x, 0], [x, maxY]]);
      ctx.stroke();
      path([[0, y], [maxX, y]]);
      ctx.stroke();
      ctx.fillText(number(x), toCanvas([x, 0])[0] - 8, bottom + 21);
      ctx.fillText(number(y), 3, toCanvas([0, y])[1] + 5);
    }
    ctx.fillText('Собрано, блоков', right - 133, height - 10);
    ctx.fillText('Протестировано, блоков', left + 6, top + 18);
    path(area);
    ctx.closePath();
    ctx.fillStyle = '#b7d4be80';
    ctx.fill();
    ctx.strokeStyle = '#609475';
    ctx.stroke();
    if (outline.length) {
      path(outline);
      ctx.closePath();
      ctx.strokeStyle = '#6953a4';
      ctx.setLineDash([3, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const [index, points] of paths.entries()) {
      const edge = (points.length - 1) * progress;
      const first = points[Math.floor(edge)];
      const next = points[Math.ceil(edge)];
      const fraction = edge - Math.floor(edge);
      const point = first.map((value, axis) => value + (next[axis] - value) * fraction);
      const color = ['#217367', '#aa581b', '#6953a4'][index];
      path([...points.slice(0, Math.floor(edge) + 1), point]);
      ctx.strokeStyle = color;
      ctx.lineWidth = [6, 4, 2][index];
      if (index === 2) ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(...toCanvas(point), [8, 6, 3.5][index], 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  canvas.dataset.playing = String(animated);
  render(animated ? 0 : 1);
  if (!animated) return;
  let start;
  function frame(time) {
    if (!canvas.isConnected) return;
    start ??= time;
    const progress = Math.min(1, (time - start) / 1450);
    render(progress);
    if (progress === 1) canvas.dataset.playing = 'false';
    else chartFrames.set(canvas, requestAnimationFrame(frame));
  }
  chartFrames.set(canvas, requestAnimationFrame(frame));
}
