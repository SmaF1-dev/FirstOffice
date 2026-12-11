import { controlExample } from './studio-campaign.js';
import { bestBranch, planGraph } from './studio-planning.js';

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

function treeNode(node, day) {
  if (!node.remaining || node.state.broke) return `<p>${outcomeText(node.value)}. Готово ${node.value.ready}, оплата ${money(node.value.payment)}, касса ${money(node.value.cash)}.</p>`;
  const current = bestBranch(node);
  const { dev, qa, cash, express } = node.state;
  return `<p>Смена ${day}. Собрано ${number(dev)}, протестировано ${number(qa)}, касса ${money(cash)}.
    ${express ? `Осталось срочных правок: ${express}.` : ''}</p>
    <ul class="studio-branches">${node.branches.filter(branch => branch.action).map((branch, index) => {
    const plan = branch.action;
    const label = `${plan.title} · ${number(plan.qa)} протестировано · ${money(branch.child.state.cash)} после смены`;
    const detail = `<p>${outcomeText(branch.value)} к дедлайну. Касса ${money(branch.value.cash)}.</p>`;
    return `<li><details class="studio-details${branch === current ? ' recommended' : ''}" data-branch="${index}">
      <summary>${label}${branch === current ? ' · Выбор Беллмана' : ''}</summary>${detail}
      <div data-next-depth></div></details></li>`;
  }).join('')}</ul>`;
}

export function analysisView({ node }, day, selectedPlan) {
  const plans = node.branches.map(branch => branch.action);
  const plan = plans.find(action => action.id === selectedPlan) ?? plans[0];
  const reference = plans.filter(action => action.express === plan.express && action.accept === plan.accept)
    .reduce((best, candidate) => candidate.qa > best.qa ? candidate : best);
  const chart = { area: planGraph(plan), paths: [reference.trace, plan.trace] };
  const result = item => `собрать ${number(item.dev)}, протестировать ${number(item.qa)}`;
  return `<section class="studio-simplex" aria-label="Симплекс">
      <div class="studio-chart-head"><h3>Симплекс</h3><button class="text-button" type="button" data-studio="replay-plot">Повторить анимацию</button></div>
      <label class="studio-chart-select">План игрока <select data-compare-plan>
        ${plans.map(action => `<option value="${action.id}"${action === plan ? ' selected' : ''}>${action.title}</option>`).join('')}
      </select></label>
      <figure class="studio-plot">
        <canvas width="650" height="265" data-plot='${JSON.stringify(chart)}' role="img"
          aria-label="Допустимая область и траектории эталонного плана и плана игрока"></canvas>
        <figcaption class="studio-legend">
          <span><i></i><strong>Эталон</strong> · ${result(reference)}</span>
          <span><i></i><strong>План игрока</strong> · ${result(plan)}</span>
        </figcaption>
      </figure>
      <p>Внутри области хватает часов. Эталон тестирует максимум блоков при тех же условиях смены.</p>
    </section>
    ${details('Часы и загрузка', planDetails(plan))}
    ${details('Дерево Беллмана', `<p>Откройте ветку, чтобы увидеть продолжение и кассу к дедлайну.</p>
      <div data-tree>${treeNode(node, day)}</div>`)}`;
}

export function bindTree(dialog, forecast, day) {
  const tree = dialog.querySelector('[data-tree]');
  if (!tree) return;
  tree.addEventListener('toggle', event => {
    const branch = event.target;
    if (!branch.open || !branch.hasAttribute('data-branch')) return;
    const target = branch.querySelector('[data-next-depth]');
    if (!target || target.childElementCount) return;
    const indices = [];
    for (let current = branch; current; current = current.parentElement.closest('[data-branch]')) indices.unshift(Number(current.dataset.branch));
    const child = indices.reduce((node, index) => node.branches[index].child, forecast.node);
    target.innerHTML = treeNode(child, day + indices.length);
  }, true);
}

const strategies = [['base', 'Оставить команду'], ['early', 'Нанять сразу'], ['late', 'Нанять после первой смены']];

export function controlView(strategy, selectedPlan) {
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
    ${analysisView(forecast, strategy === 'late' ? 2 : 1, selectedPlan)}`;
  return { forecast, html };
}

const chartFrames = new WeakMap();

export function drawPlot(canvas, animated) {
  if (!canvas) return;
  cancelAnimationFrame(chartFrames.get(canvas));
  const { area, paths } = JSON.parse(canvas.dataset.plot);
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const [maxX, maxY] = [0, 1].map(axis => Math.max(1, Math.ceil(Math.max(...area.map(point => point[axis])))));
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
    for (const [index, points] of paths.entries()) {
      const edge = (points.length - 1) * progress;
      const first = points[Math.floor(edge)];
      const next = points[Math.ceil(edge)];
      const fraction = edge - Math.floor(edge);
      const point = first.map((value, axis) => value + (next[axis] - value) * fraction);
      const color = index === 0 ? '#217367' : '#aa581b';
      path([...points.slice(0, Math.floor(edge) + 1), point]);
      ctx.strokeStyle = color;
      ctx.lineWidth = index === 0 ? 6 : 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(...toCanvas(point), index === 0 ? 7 : 4, 0, 2 * Math.PI);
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
