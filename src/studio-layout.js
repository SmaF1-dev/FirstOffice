export const studioDesks = [[-1.81, -.93], [1.60, .30], [3.32, 1.90], [6.54, .50], [6.90, -2.20]];
export const studioSeats = [[-1.81, .02], [1.60, 1.27], [3.32, 2.93], [6.54, 1.50], [6.90, -1.20]];
export const studioSafe = [2.34, -1.12, .80, .62];
export const studioServer = [3.54, -1.44, .75, .62];

const roomExtensions = [[0, 0], [1.5, 0], [3.35, 0], [4.6, 1.15], [6.35, 1.5], [8.6, 2.0]];
export const studioRoomExtension = level => roomExtensions[level - 1] ?? roomExtensions[0];

const officeArrangements = {
  4: {
    desk0: [-1, -.7], desk1: [1.7, -.7], desk2: [0, 2.65], desk3: [2.7, 2.65], desk4: [6.1, 1.3],
    sofa: [-3.5, 2.2], laptop: [-2.1, 2.6], safe: [5.6, -1.1], tools: [4.15, -2.78],
    plant0: [-4.1, 3.75], plant1: [8.4, 3.5], cabinet: [7, -2.7], server: [8.35, -1.85], studioRug: [4.5, 2.4],
    prototype: [8.25, .65],
  },
  5: {
    desk0: [-1.45, -1.25], desk1: [1.3, -1.25], desk2: [4.05, -1.25], desk3: [1.3, 2.25], desk4: [4.05, 2.25],
    sofa: [-3.4, 2.1], laptop: [-2.1, 2.85], safe: [6.4, 3.75], tools: [7.7, -2.75],
    plant0: [-4.05, 3.75], plant1: [10.4, 3.8], cabinet: [9.5, -2.75], server: [9.75, -.7], studioRug: [2.8, 2.2],
    conference: [9.2, 2.2],
  },
  6: {
    desk0: [-1, -.7], desk1: [1.65, -.7], desk2: [4.3, -.7], desk3: [6.95, -.7], desk4: [9.6, -.7],
    sofa: [-3.5, 2.15], laptop: [-2.2, 2.6], safe: [7.7, 3.6], tools: [5.2, -2.75],
    plant0: [-4.1, 3.75], plant1: [12.4, 4.3], cabinet: [11.4, -2.75], server: [11.9, -.6], studioRug: [4.6, 1.8],
    reception: [10.9, 3.25],
  },
};

export const studioDefaultPositions = level => officeArrangements[level] ?? {};

const item = (id, name, bounds, collisions = [bounds], tone = 'wood') => ({ id, name, bounds, collisions, tone });
const workstations = studioDesks.map(([x, z], i) => {
  const [seatX, seatZ] = studioSeats[i];
  return item(`desk${i}`, `Стол ${i + 1}`, [x, (z + seatZ) / 2 + .05, 1.85, seatZ - z + 1.12],
    [[x, z, 1.85, .98], [seatX, seatZ + .12, .58, .77]]);
});

export function studioFurniture(level, bench, capacity = level + 1) {
  const furniture = [
    item('sofa', 'Диван', [-3.12, 1.94, .94, 2.15], undefined, 'sofa'),
    item('laptop', 'Стол с ноутбуком и ковёр', [-2.20, 1.80, 2.68, 2.13], [[-1.75, 2.13, .86, .86]], 'rug'),
    ...workstations.slice(0, capacity),
    item('safe', 'Сейф', studioSafe, undefined, 'metal'),
    item('tools', level === 1 ? 'Верстак' : level === 6 ? 'Шкаф оборудования' : 'Стеллаж', [3.43, -2.80, 1.88, 1.03]),
    item('plant0', 'Растение у окна', [-4.12, 2.78, .60, .60], undefined, 'plant'),
    item('plant1', 'Напольное растение', [4.31, -1.98, .60, .60], undefined, 'plant'),
  ];
  if (bench) furniture.push(item('server', 'Сервер', studioServer, undefined, 'metal'));
  if (level === 1) furniture.push(item('box0', 'Запасное колесо', [3.46, 2.03, .81, .70], undefined, 'metal'),
    item('box1', 'Коробка', [4.06, 2.39, .81, .70]));
  else furniture.push(item('cabinet', 'Тумба', [5.40, -2.78, .78, .79]));
  if (level >= 3) furniture.push(item('studioRug', 'Большой ковёр', [6.70, .68, 2.76, 2.56], [], 'rug'));
  if (level === 4) furniture.push(item('prototype', 'Витрина прототипов', [8.25, .65, 1.20, .92]));
  if (level === 5) furniture.push(item('conference', 'Стол для совещаний', [9.2, 2.2, 3.1, 2.2]));
  if (level === 6) furniture.push(item('reception', 'Стойка администратора', [10.9, 3.25, 2.7, 1.5]));
  return furniture;
}

export function studioFloor(level) {
  const [width, depth] = studioRoomExtension(level);
  return [-4.56, -3.34, 4.77 + width, 3.50 + depth];
}

export function studioFurniturePositions(level, furniture, saved) {
  const defaults = studioDefaultPositions(level);
  if (!Object.keys(defaults).length) return saved ?? {};
  const positions = { ...defaults, ...saved };
  if (!saved) return positions;
  for (const { id } of furniture) {
    if (Object.hasOwn(saved, id) || !positions[id] || canPlaceFurniture(level, furniture, positions, id, positions[id])) continue;
    const position = findFurniturePosition(level, furniture, positions, id);
    if (position) positions[id] = position;
  }
  return positions;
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

export function findFurniturePosition(level, furniture, positions, id) {
  const placement = furniturePlacement(level, furniture, positions, id);
  const home = studioDefaultPositions(level)[id] ?? furniture.find(item => item.id === id).bounds.slice(0, 2);
  return fitsFurniture(placement, home) ? home : closestFurniturePosition(placement, home);
}
