import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

export async function checkStudioGame({ evaluate, clickAt, send, until, capture, viewport, checkEnding }) {
  const action = (name, value, scope = '') => clickAt(`${scope}[data-studio="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}`);
  const inDialog = (name, value) => action(name, value, '#dialog ');
  const control = () => clickAt('#control button');
  const scope = '#dialog';
  const state = () => evaluate('JSON.parse(localStorage.getItem("first-office-studio-v1"))');
  const dialogText = () => evaluate('document.querySelector("#dialog").innerText');
  const openView = name => until(() => evaluate(`document.querySelector('#dialog[open][data-view="studio-${name}"]') !== null`), 'окно ' + name);
  const ready = () => until(() => evaluate('!!document.querySelector("#control button")'), 'рабочее место');

  async function begin(director, fullIntro = false) {
    await openView('setup');
    assert.equal(await evaluate('document.querySelectorAll(".simple-persons .portrait").length'), 2);
    await inDialog('director', director);
    await inDialog('start');
    assert.equal((await state()).phase, 'intro');
    assert.equal((await state()).director, director);
    const introScene = scene => until(() => evaluate(`document.querySelector("#app").dataset.introScene === "${scene}"`), scene);
    await introScene('bed');
    if (fullIntro) {
      await capture('studio-bedroom');
      await introScene('dream');
      await capture('studio-dream');
      await introScene('forum');
      assert.equal(await evaluate('document.querySelectorAll(".studio-forum article").length'), 3);
      await until(() => evaluate('Number(getComputedStyle(document.querySelector("#office-outcome")).opacity) > .99'), 'форум открылся');
      await capture('studio-forum');
      await introScene('wake');
      assert.match(await evaluate('document.querySelector(".studio-thought").textContent'), /Сегодня открою студию/);
    }
    await control();
    assert.equal((await state()).phase, 'office');
    assert.equal(await evaluate('document.querySelector("#office").dataset.level'), '1');
  }

  async function person(change, id) {
    await inDialog('staff-check', change + '/' + id);
    assert.match(await dialogText(), /Зарплата за смену/);
    await inDialog('staff-commit', change + '/' + id);
    await openView('team');
  }

  async function project(id) {
    await control();
    await openView('projects');
    await inDialog('select-project', id);
    await openView('brief');
    assert.match(await dialogText(), /Дедлайн/);
  }

  async function run(express = false) {
    const { active } = await state();
    const accept = active.progress.left === 1;
    const wanted = `${Number(express)}-${Number(accept)}-0`;
    const pick = await evaluate(`(() => {
      const options = [...document.querySelectorAll("#dialog [data-studio=choose-plan]")];
      return (options.find(item => item.dataset.value === "${wanted}") ?? options[0]).dataset.value;
    })()`);
    await inDialog('choose-plan', pick);
    await inDialog('run');
    if (await evaluate('document.querySelector("#control button").dataset.studio === "finish"')) await control();
    if (!(await state()).ending) await openView('report');
  }

  async function finishProject(expressFromSecond = false) {
    let turns = 0;
    while ((await state()).active) {
      await run(expressFromSecond && turns > 0);
      turns += 1;
      if ((await state()).active) await inDialog('shift');
    }
  }

  await ready();
  await until(() => evaluate('[...document.fonts].some(font => font.family === "Rubik" && font.status === "loaded")'), 'локальный Rubik');
  assert.ok(await evaluate('document.querySelector("canvas").width > 400'));
  await action('sound');
  await action('sound');
  if (await evaluate('document.querySelector("[data-studio=motion]").getAttribute("aria-pressed") === "false"')) await action('motion');
  await control();
  const started = performance.now();
  await begin('misha', true);
  await action('motion');
  await capture('studio-garage');
  await project('fair');
  assert.doesNotMatch(await dialogText(), /ТЗ выполнено|Кассовый разрыв/);
  await inDialog('team');
  await person('hire', 'dev');
  await person('hire', 'qa');
  await inDialog('brief');
  assert.match(await dialogText(), /Разработка\s+6 нормо-ч/);
  assert.match(await dialogText(), /Ещё одна смена\s+\+\$152/);
  await inDialog('edit-brief', 'hours/5');
  assert.match(await dialogText(), /Ещё час в каждой смене\s+\+\$18\/смена/);
  assert.match(await dialogText(), /\$540/);
  await inDialog('edit-brief', 'hours/6');
  assert.equal(await evaluate('document.querySelector("#office").dataset.staff'), '2');
  await capture('studio-first-brief');
  await inDialog('sign');
  assert.equal(await evaluate('!!document.querySelector("#dialog [data-studio=analytics]")'), false);
  await run();
  const first = await state();
  assert.equal(first.cash, 523);
  assert.equal(first.active.progress.qa, 2);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.deepEqual(await state(), first);
  await control();
  assert.match(await dialogText(), /Осталось смен: 1/);
  await run();
  assert.equal((await state()).cash, 911);
  assert.equal((await state()).contracts[0].result.payment, 540);
  assert.match(await dialogText(), /\+\$236/);
  await inDialog('close');

  await project('museum');
  await inDialog('sign');
  await finishProject();
  assert.equal((await state()).cash, 1215);
  await inDialog('close');
  await clickAt('#shop-pin');
  await inDialog('invest', 'office');
  assert.equal(await evaluate('document.querySelector("#office").dataset.level'), '2');
  await inDialog('close');
  await clickAt('#team-pin');
  await person('hire', 'generalist');
  await inDialog('close');
  await project('festival');
  await inDialog('edit-brief', 'required/8');
  await inDialog('edit-brief', 'hours/5');
  await inDialog('sign');
  await finishProject();
  assert.equal((await state()).contracts[2].result.ready, 8);
  assert.equal((await state()).cash, 1789);
  await inDialog('close');
  await clickAt('#team-pin');
  await person('fire', 'qa');
  await person('hire', 'analyst');
  await inDialog('close');
  await action('motion');
  await project('demo');
  await inDialog('sign');
  assert.equal(await evaluate('document.querySelector("#dialog [data-studio=run]").disabled'), true);
  assert.doesNotMatch(await dialogText(), /Касса к дедлайну|Предложение Беллмана/);
  await inDialog('choose-plan', '0-0-1');
  await inDialog('analytics');
  await openView('analytics');
  assert.match(await dialogText(), /Эталон/);
  assert.match(await dialogText(), /План игрока/);
  assert.ok(await evaluate('document.querySelector("#dialog canvas").getBoundingClientRect().width > 0'));
  const graph = await evaluate('JSON.parse(document.querySelector("#dialog [data-plot]").dataset.plot)');
  assert.notDeepEqual(graph.paths[0].at(-1), graph.paths[1].at(-1));
  await inDialog('replay-plot');
  assert.equal(await evaluate('document.querySelector("#dialog [data-plot]").dataset.playing'), 'true');
  await until(() => evaluate('document.querySelector("#dialog [data-plot]").dataset.playing === "false"'), 'анимация графика');
  await capture('studio-simplex');
  await clickAt('#dialog .studio-details:nth-of-type(2) > summary');
  await clickAt('#dialog [data-tree] [data-branch] > summary');
  await until(() => evaluate('!!document.querySelector("#dialog [data-next-depth] [data-branch]")'), 'ветви следующей смены');
  await inDialog('control-example', 'base');
  assert.match(await dialogText(), /3 из 6/);
  await inDialog('control-example', 'early');
  assert.match(await dialogText(), /6 из 6/);
  await inDialog('control-example', 'late');
  assert.match(await dialogText(), /5 из 6/);
  const values = await evaluate('[...document.querySelector("#dialog .studio-table tbody").rows].map(row => row.cells[3].textContent)');
  assert.deepEqual(values, ['3 из 6', '6 из 6', '5 из 6']);
  await capture('studio-control-example');
  await inDialog('close');
  await action('motion');
  await control();
  await finishProject(true);
  assert.ok((await state()).reports.some(report => report.id === 'demo' && report.income === 185));
  await inDialog('close');
  await project('independent');
  await viewport(390, 844);
  assert.equal(await evaluate('document.documentElement.scrollWidth'), 390);
  await capture('studio-brief-mobile');
  await viewport(1366, 768);
  assert.ok(await evaluate('document.querySelector("#control button").getBoundingClientRect().bottom <= 768'));
  await inDialog('sign');
  await finishProject(true);
  await checkEnding('island-independent-release');
  assert.match(await dialogText(), /Игра вышла/);
  assert.equal((await state()).cash, 163);
  assert.equal((await state()).reports.length, 16);
  console.log(`Студия: самостоятельный релиз за 16 смен, браузерный маршрут ${Math.round((performance.now() - started) / 1000)} с.`);

  await inDialog('close');
  await action('motion');
  await action('restart');
  await inDialog('reset');
  assert.equal(await state(), null);
  assert.equal(await evaluate('document.querySelector("#app").inert'), true);
  assert.equal(await evaluate('document.querySelector("#office").classList.contains("restarting")'), true);
  await openView('setup');
  assert.equal(await evaluate('document.querySelector("#app").inert'), false);
  await begin('lera');
  await action('motion');
  await project('fair');
  await inDialog('team');
  await person('hire', 'dev');
  await person('hire', 'qa');
  await inDialog('brief');
  await inDialog('edit-brief', 'required/6');
  assert.match(await dialogText(), /\$1\s?080/);
  assert.doesNotMatch(await dialogText(), /3 из 6/);
  await inDialog('sign');
  await finishProject();
  assert.equal((await state()).cash, 371);
  assert.equal((await state()).contracts[0].result.payment, 0);
  assert.match(await dialogText(), /меньший объём или больший срок/);
  await inDialog('close');
  await project('museum');
  await inDialog('edit-brief', 'hours/4');
  await inDialog('sign');
  await finishProject();
  assert.equal((await state()).cash, 783);
  await inDialog('close');
  await clickAt('#shop-pin');
  await inDialog('invest', 'office');
  await inDialog('close');
  await clickAt('#team-pin');
  await person('hire', 'generalist');
  await inDialog('close');
  await project('festival');
  await inDialog('edit-brief', 'required/8');
  await inDialog('edit-brief', 'hours/5');
  await inDialog('sign');
  await finishProject();
  await checkEnding('island-bankruptcy', { bankrupt: true });
  assert.match(await dialogText(), /Зарплата и аренда/);
  assert.equal((await state()).cash, 201);
  console.log('Студия: завышенное ТЗ, убыток $304, восстановление на меньшем заказе и отдельный кассовый разрыв.');
}
