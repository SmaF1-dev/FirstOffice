export const postalWidth = 9;
export const postalHeight = 7;
const port = [1, 3];
const islands = [[7, 3], [7, 1], [6, 5], [2, 5], [3, 1], [5, 1], [7, 5], [2, 1]];
const reefs = [[4, 3], [4, 2], [6, 2], [4, 4], [6, 4], [3, 3]];
const milestones = [1, 2, 4, 7, 10, 14, 19, 25];
const directions = { up: [0, -1], left: [-1, 0], right: [1, 0], down: [0, 1] };
const same = ([x, y], position) => x === position?.[0] && y === position?.[1];

export const postalStage = blocks => Math.max(1, milestones.filter(milestone => blocks >= milestone).length);

export function newPostalGame(blocks) {
  const stage = postalStage(blocks);
  return { stage, position: port, delivered: 0, loaded: true, turns: 0, limit: 10 + (stage - 1) * 21,
    destinations: islands.slice(0, stage), reefs: reefs.slice(0, stage - 1), status: 'sailing' };
}

export function sailPostalGame(game, direction) {
  if (!Object.hasOwn(directions, direction) || game.status !== 'sailing') return game;
  const position = game.position.map((coordinate, index) => coordinate + directions[direction][index]);
  const [x, y] = position;
  const blocked = x < 0 || y < 0 || x >= postalWidth || y >= postalHeight || game.reefs.some(reef => same(reef, position));
  const turns = game.turns + 1;
  if (blocked) return { ...game, turns, status: turns >= game.limit ? 'lost' : 'sailing', bumped: true };
  const delivery = game.loaded && same(game.destinations[game.delivered], position);
  const delivered = game.delivered + Number(delivery);
  const loaded = same(port, position) || (game.loaded && !delivery);
  return { ...game, position, turns, delivered, loaded, bumped: false,
    status: delivered === game.stage ? 'won' : turns >= game.limit ? 'lost' : 'sailing' };
}

export function postalTile(game, index) {
  const position = [index % postalWidth, Math.floor(index / postalWidth)];
  const island = game.destinations.findIndex(destination => same(destination, position));
  const kind = same(port, position) ? 'port' : game.reefs.some(reef => same(reef, position)) ? 'reef'
    : island >= 0 ? (island < game.delivered ? 'delivered' : 'island') : 'sea';
  return { kind, boat: same(game.position, position), destination: game.status === 'sailing' && game.loaded && island === game.delivered,
    pickup: game.status === 'sailing' && !game.loaded && kind === 'port' };
}
