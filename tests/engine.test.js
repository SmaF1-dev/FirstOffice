import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { bellman, investmentLesson, lessonModel, simplexDirections, solveSimplex } from '../src/optimization.js';
import { studioEnding } from '../src/endings.js';
import { crewPose, directorRoute, officeObstacles, windowApproach, windowJumpPose } from '../src/scene.js';

test('Симплекс принимает обе траектории и находит новую границу при трёх часах', () => {
  const model = lessonModel();
  assert.deepEqual(solveSimplex(model), { point: [4, 2], margin: 26 });
  const startOptions = simplexDirections(model, [0, 0]);
  assert.deepEqual(startOptions.find(option => option.next[1] === 4).stops, ['role1']);
  for (const option of startOptions) {
    assert.ok(simplexDirections(model, option.next).some(move => move.next[0] === 4 && move.next[1] === 2));
  }
  assert.deepEqual(solveSimplex(lessonModel(3)), { point: [0, 3], margin: 15 });
  assert.deepEqual(simplexDirections(lessonModel(3), [0, 0]).find(option => option.next[1] === 3).stops, ['role0']);
});

test('Беллман учитывает горизонт, ожидание и недоступную покупку', () => {
  assert.equal(investmentLesson(1).value, 25);
  const three = investmentLesson(3);
  assert.equal(three.value, 42);
  assert.deepEqual(three.branches.map(branch => branch.value), [35, 36, 42]);
  assert.equal(investmentLesson(3, 10).branches.find(branch => branch.action.id === 'big').value, null);
  const repeated = bellman({ cash: 20 }, 2, () => [0, 1], state => ({ state }), state => state.cash);
  assert.equal(repeated.branches[0].child, repeated.branches[1].child);
});

test('Маршруты обходят мебель во всех офисах, в обе стороны и после расширения', () => {
  for (const variant of ['studio']) {
    for (const level of [1, 2, 3]) {
      for (let shift = 0; shift < 3; shift += 1) for (let frame = 0; frame <= 600; frame += 1) {
        for (let worker = 0; worker < level + 2; worker += 1) {
          const [x, z] = crewPose(worker, frame / 600, frame * 10, shift).position;
          assert.ok(x > -4.35 && x < (level === 3 ? 7.7 : 4.35) && Math.abs(z) < 3.12);
          for (const [a, b, width, depth] of officeObstacles(variant, level)) {
            const distance = Math.hypot(Math.max(0, Math.abs(x - a) - width / 2), Math.max(0, Math.abs(z - b) - depth / 2));
            assert.ok(distance >= .4, `${variant}, уровень ${level}, сотрудник ${worker}, кадр ${frame}`);
          }
        }
      }
    }
  }
});

test('Директор проходит между точками офиса по свободным коридорам', () => {
  const stationNames = ['board', 'team', 'laptop', 'shop', 'archive'];
  for (const scenario of ['studio']) for (const from of stationNames) for (const to of stationNames) {
    const path = directorRoute(from, to);
    for (const [i, [endX, endZ]] of path.slice(1).entries()) {
      for (let frame = 0; frame <= 100; frame += 1) {
        const [startX, startZ] = path[i];
        const x = startX + (endX - startX) * frame / 100;
        const z = startZ + (endZ - startZ) * frame / 100;
        for (const [a, b, width, depth] of officeObstacles(scenario, 2)) {
          const distance = Math.hypot(Math.max(0, Math.abs(x - a) - width / 2), Math.max(0, Math.abs(z - b) - depth / 2));
          assert.ok(distance >= .4, `${scenario}: ${from} - ${to}, кадр ${frame}`);
        }
      }
    }
  }
});

test('Путь к окну проходит по коридору, прыжок пересекает открытый проём', () => {
  for (const variant of ['studio']) {
    for (const [i, [endX, endZ]] of windowApproach.slice(1).entries()) {
      const [startX, startZ] = windowApproach[i];
      for (let frame = 0; frame <= 100; frame += 1) {
        const x = startX + (endX - startX) * frame / 100;
        const z = startZ + (endZ - startZ) * frame / 100;
        for (const [a, b, width, depth] of officeObstacles(variant, 2)) {
          assert.ok(Math.hypot(Math.max(0, Math.abs(x - a) - width / 2), Math.max(0, Math.abs(z - b) - depth / 2)) >= .4);
        }
      }
    }
  }
  for (let frame = 0; frame <= 100; frame += 1) {
    const { position: [x, z], elevation, size } = windowJumpPose(frame / 100);
    const radius = .32 * size;
    if (x + radius < -4.8 || x - radius > -4.35) continue;
    assert.ok(z - radius > -1.11 && z + radius < .14);
    assert.ok(elevation + .025 > 1.19 && elevation + .025 + 1.88 * size < 2.91);
  }
  assert.equal(windowJumpPose(1).hidden, true);
});

test('Пять игровых финалов имеют разные опубликованные иллюстрации WebP', async () => {
  const cases = {
    independent: 'island-independent-release', publisher: 'island-publisher-contract',
    delayed: 'island-release-delayed', 'awaits-build': 'island-publisher-awaits-build', bankrupt: 'island-bankruptcy',
  };
  for (const [id, scene] of Object.entries(cases)) {
    const ending = studioEnding({ id, report: { id: 'independent', obligation: 'Аренда', due: 200, cash: 100 } }, value => '$' + value);
    assert.equal(ending.id, scene);
    const image = await readFile(new URL(ending.url));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
  }
});
