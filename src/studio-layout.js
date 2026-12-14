export const studioDesks = [[-1.81, -.93], [1.60, .30], [3.32, 1.90], [6.54, .50]];
export const studioSeats = [[-1.81, .02], [1.60, 1.27], [3.32, 2.93], [6.54, 1.50]];
export const studioSafe = [2.34, -1.12, .80, .62];
export const studioServer = [3.54, -1.44, .75, .62];

const item = (id, name, bounds, collisions = [bounds], tone = 'wood') => ({ id, name, bounds, collisions, tone });
const workstations = studioDesks.map(([x, z], i) => {
  const [seatX, seatZ] = studioSeats[i];
  return item(`desk${i}`, `Стол ${i + 1}`, [x, (z + seatZ) / 2 + .05, 1.85, seatZ - z + 1.12],
    [[x, z, 1.85, .98], [seatX, seatZ + .12, .58, .77]]);
});

export function studioFurniture(level, bench) {
  const furniture = [
    item('sofa', 'Диван', [-3.12, 1.94, .94, 2.15], undefined, 'sofa'),
    item('laptop', 'Стол с ноутбуком и ковёр', [-2.20, 1.80, 2.68, 2.13], [[-1.75, 2.13, .86, .86]], 'rug'),
    ...workstations.slice(0, level + 1),
    item('safe', 'Сейф', studioSafe, undefined, 'metal'),
    item('tools', level === 1 ? 'Верстак' : 'Стеллаж', [3.43, -2.80, 1.88, 1.03]),
    item('plant0', 'Растение у окна', [-4.12, 2.78, .60, .60], undefined, 'plant'),
    item('plant1', 'Напольное растение', [4.31, -1.98, .60, .60], undefined, 'plant'),
  ];
  if (bench) furniture.push(item('server', 'Сервер', studioServer, undefined, 'metal'));
  if (level === 1) furniture.push(item('box0', 'Запасное колесо', [3.46, 2.03, .81, .70], undefined, 'metal'),
    item('box1', 'Коробка', [4.06, 2.39, .81, .70]));
  else furniture.push(item('cabinet', 'Тумба', [5.40, -2.78, .78, .79]));
  if (level === 3) furniture.push(item('studioRug', 'Большой ковёр', [6.70, .68, 2.76, 2.56], [], 'rug'));
  return furniture;
}

export function studioFloor(level) {
  return [-4.56, -3.34, 4.77 + [0, 1.5, 3.35][level - 1], 3.50];
}

export function furnitureOffset(furniture, id, positions = {}) {
  const entry = furniture.find(item => item.id === id);
  return (entry && positions[id]?.every(Number.isFinite)) ? entry.bounds.slice(0, 2).map((value, i) => positions[id][i] - value) : [0, 0];
}

const moveFootprint = ([x, z, width, depth], [dx, dz]) => [x + dx, z + dz, width, depth];

export function furnitureObstacles(furniture, positions = {}, ignore, footprint = item => item.collisions) {
  return furniture.filter(entry => entry.id !== ignore).flatMap(entry => {
    const offset = furnitureOffset(furniture, entry.id, positions);
    return footprint(entry).map(bounds => moveFootprint(bounds, offset));
  });
}

const tolerance = 1e-8;
const editorFootprint = entry => entry.tone === 'rug' ? entry.collisions : [entry.bounds];

function furniturePlacement(level, furniture, positions, id) {
  const entry = furniture.find(item => item.id === id);
  if (!entry) return null;
  const [x, z, width, depth] = entry.bounds;
  const [left, back, right, front] = studioFloor(level);
  const obstacles = furnitureObstacles(furniture, positions, id, editorFootprint);
  const blocked = editorFootprint(entry).flatMap(([fx, fz, fw, fd]) => obstacles.map(([ox, oz, ow, od]) => {
    const cx = ox - (fx - x), cz = oz - (fz - z);
    const halfWidth = (fw + ow) / 2 - tolerance, halfDepth = (fd + od) / 2 - tolerance;
    return [cx - halfWidth, cz - halfDepth, cx + halfWidth, cz + halfDepth];
  }));
  return { floor: [left + width / 2, back + depth / 2, right - width / 2, front - depth / 2], blocked };
}

function fitsFurniture({ floor: [left, back, right, front], blocked }, [x, z]) {
  return Number.isFinite(x) && Number.isFinite(z) &&
    x >= left - tolerance && x <= right + tolerance && z >= back - tolerance && z <= front + tolerance &&
    !blocked.some(([minX, minZ, maxX, maxZ]) => x > minX && x < maxX && z > minZ && z < maxZ);
}

export function canPlaceFurniture(level, furniture, positions, id, position) {
  const placement = furniturePlacement(level, furniture, positions, id);
  return !!placement && fitsFurniture(placement, position);
}

function obstacleEntry(bounds, from, delta) {
  let enter = 0, leave = 1;
  for (const axis of [0, 1]) {
    const first = bounds[axis] - from[axis], last = bounds[axis + 2] - from[axis];
    if (delta[axis] === 0) {
      if (first >= 0 || last <= 0) return 1;
      continue;
    }
    const a = first / delta[axis], b = last / delta[axis];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter < leave ? enter : 1;
}

function closestFurniturePosition(placement, origin) {
  const bounds = [placement.floor, ...placement.blocked];
  const coordinates = [0, 1].map(axis => {
    const min = placement.floor[axis], max = placement.floor[axis + 2];
    return [...new Set([origin[axis], ...bounds.flatMap(rect => [rect[axis], rect[axis + 2]])]
      .map(value => Math.min(max, Math.max(min, value))))];
  });
  let closest, distance = Infinity;
  for (const x of coordinates[0]) {
    for (const z of coordinates[1]) {
      const gap = (x - origin[0]) ** 2 + (z - origin[1]) ** 2;
      if (gap < distance && fitsFurniture(placement, [x, z])) {
        closest = [x, z];
        distance = gap;
      }
    }
  }
  return closest;
}

export function dragFurniture(level, furniture, positions, id, from, desired) {
  const placement = furniturePlacement(level, furniture, positions, id);
  if (!placement) return { position: from, blocked: true };
  if (fitsFurniture(placement, desired)) return { position: desired, blocked: false };
  const origin = fitsFurniture(placement, from) ? from : closestFurniturePosition(placement, from);
  if (!origin) return { position: from, blocked: true };
  const delta = desired.map((value, axis) => value - origin[axis]);
  const stops = delta.map((distance, axis) => distance ?
    (placement.floor[axis + (distance > 0 ? 2 : 0)] - origin[axis]) / distance : 1);
  const obstacles = placement.blocked.map(bounds => obstacleEntry(bounds, origin, delta));
  const portion = Math.max(0, Math.min(1, ...stops, ...obstacles));
  // Keep the drop just outside the obstacle despite floating-point rounding.
  const position = origin.map((value, axis) => value + delta[axis] * Math.max(0, portion - tolerance));
  return { position, blocked: true };
}

export function findServerPosition(level, positions) {
  const furniture = studioFurniture(level, true);
  const home = studioServer.slice(0, 2);
  const fits = position => canPlaceFurniture(level, furniture, positions, 'server', position);
  if (fits(home)) return home;
  const [left, back, right, front] = studioFloor(level);
  const free = [];
  for (let x = left; x < right; x += .12) {
    for (let z = back; z < front; z += .12) {
      if (fits([x, z])) free.push([x, z]);
    }
  }
  const distance = ([x, z]) => Math.hypot(x - home[0], z - home[1]);
  return free.sort((a, b) => distance(a) - distance(b))[0];
}
