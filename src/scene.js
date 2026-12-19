import { furnitureObstacles, furnitureOffset, roomTheme, studioDesks as desks, studioFloor, studioFurniture, studioRoomExtension, studioSafe,
  studioSeats as seats, studioServer } from './studio-layout.js';
import { defaultTrousers } from './studio-hero.js';

const X = [0.83, 0, -0.56];
const Y = [-0.29, 0.854, -0.43];
const Z = [0.478, 0.515, 0.709];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const subtract = (a, b) => a.map((value, i) => value - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = vector => vector.map(value => value / Math.hypot(...vector));
const light = normalize([0.3, 0.86, 0.49]);
const palette = {
  wood: '#dca870', cream: '#fff0d6', shell: '#e9e4ce', olive: '#6f8c72', teal: '#4b8279',
  dark: '#334347', screen: '#77ceba', white: '#f9eed1', orange: '#df9062', gray: '#848d89',
};

function color(hex, factor) {
  return [1, 3, 5].map(i => Math.min(1, parseInt(hex.slice(i, i + 2), 16) / 255 * factor));
}

class Mesh {
  faces = [];

  translate([dx, dz], draw) {
    const start = this.faces.length;
    const result = draw();
    if (dx || dz) for (let i = start; i < this.faces.length; i += 1) {
      this.faces[i].points = this.faces[i].points.map(([x, y, z]) => [x + dx, y, z + dz]);
    }
    return result;
  }

  reveal(origin, amount, draw) {
    if (amount <= 0) return;
    const start = this.faces.length;
    draw();
    if (amount >= 1) return;
    for (let i = start; i < this.faces.length; i += 1) {
      this.faces[i].points = this.faces[i].points.map(point =>
        point.map((value, axis) => origin[axis] + (value - origin[axis]) * amount));
    }
  }

  face(points, hex, luminous = false) {
    const normal = normalize(cross(subtract(points[1], points[0]), subtract(points[2], points[0])));
    const factor = luminous ? 1 : 0.78 + Math.max(0, dot(normal, light)) * 0.25;
    this.faces.push({ points, color: color(hex, factor), normal });
  }

  box(x, y, z, width, height, depth, hex, luminous = false) {
    const a = x - width / 2, b = x + width / 2, c = z - depth / 2, d = z + depth / 2;
    const p = [[a, y, c], [b, y, c], [b, y, d], [a, y, d], [a, y + height, c], [b, y + height, c], [b, y + height, d], [a, y + height, d]];
    for (const face of [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0], [0, 1, 2, 3]]) {
      this.face(face.map(i => p[i]), hex, luminous);
    }
  }

  lathe(x, y, z, profile, hex, sides = 10, depth = 1) {
    const ring = ([height, radius]) => Array.from({ length: sides }, (_, i) =>
      [x + radius * Math.cos(i * 2 * Math.PI / sides), y + height, z + depth * radius * Math.sin(i * 2 * Math.PI / sides)]);
    let bottom = ring(profile[0]);
    for (const level of profile.slice(1)) {
      const top = ring(level);
      for (let i = 0; i < sides; i += 1) {
        const n = (i + 1) % sides;
        this.face([bottom[i], top[i], top[n], bottom[n]], hex);
      }
      bottom = top;
    }
    this.face(bottom.toReversed(), hex);
  }
}

function contact(mesh, x, z, width, depth, floor = '#e8b786') {
  for (let i = 0; i < 6; i += 1) {
    const ratio = 1 - i * 0.13;
    const points = Array.from({ length: 28 }, (_, n) => [
      x + Math.cos(n / 28 * 2 * Math.PI) * width * ratio,
      0.035 + i * 0.001,
      z + Math.sin(n / 28 * 2 * Math.PI) * depth * ratio,
    ]).reverse();
    const shade = color(floor, 1 - i * 0.025).map(value => Math.round(value * 255).toString(16).padStart(2, '0')).join('');
    mesh.face(points, `#${shade}`, true);
  }
}

function plantPot(mesh, x, y, z, size) {
  mesh.lathe(x, y, z, [[0, .17 * size], [.32 * size, .22 * size]], '#c87557', 12);
  mesh.lathe(x, y + .30 * size, z, [[0, .177 * size], [.015, .18 * size]], '#654e36', 12);
}

function plant(mesh, x, y, z, size = 1) {
  plantPot(mesh, x, y, z, size);
  mesh.box(x, y + .25 * size, z, .045 * size, .72 * size, .045 * size, '#658451');
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.4;
    const radius = (.18 + i % 3 * .075) * size;
    const height = y + (.48 + i * .064) * size;
    const tip = [x + Math.cos(angle) * radius * 1.65, height + .14 * size, z + Math.sin(angle) * radius * 1.65];
    const center = [x + Math.cos(angle) * radius, height + .14 * size, z + Math.sin(angle) * radius];
    const side = [Math.sin(angle) * .12 * size, .025, -Math.cos(angle) * .12 * size];
    const root = [x, height - .10 * size, z];
    const left = center.map((v, j) => v - side[j]), right = center.map((v, j) => v + side[j]);
    mesh.face([root, left, tip], '#7a9862');
    mesh.face([root, tip, right], '#4c7953');
  }
}

const flowerModels = [
  { height: .20, spread: .11, leaves: 4, heads: [] },
  { height: .35, spread: .17, leaves: 6, heads: [] },
  { height: .49, spread: .21, leaves: 8, heads: [[0, 0, 1, .05, '#efac75']] },
  { height: .62, spread: .25, leaves: 10, heads: [[0, 0, 1, .13, '#f2b394']] },
  { height: .76, spread: .29, leaves: 12, heads: [[0, 0, 1, .15, '#f3a989'],
    [-.09, -.19, .76, .10, '#f8c49c'], [.10, .20, .84, .11, '#f8c49c']] },
];

function windowsillFlower(mesh, x, y, z, stage, lift) {
  const { height, spread, leaves, heads } = flowerModels[stage] ?? flowerModels[0];
  plantPot(mesh, x, y, z, .54);
  const soil = y + .16;
  const stalk = '#63894e';
  mesh.box(x, soil, z, .024, height, .024, stalk);
  for (let i = 0; i < leaves; i += 1) {
    const along = i / (leaves - 1);
    const angle = i * 2.4;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const reach = spread * (1 - .52 * along);
    const base = soil + height * (.20 + .75 * along);
    const tip = [x + dx * reach, base + .045 + lift, z + dz * reach];
    const middle = [x + dx * reach * .53, base + .065 + lift * .6, z + dz * reach * .53];
    const width = reach * .33;
    const left = [middle[0] + dz * width, middle[1] - .015, middle[2] - dx * width];
    const right = [middle[0] - dz * width, middle[1] - .015, middle[2] + dx * width];
    const root = [x, base, z];
    mesh.face([root, left, tip, middle], '#83a65d');
    mesh.face([root, middle, tip, right], '#507d4e');
  }
  for (const [dx, dz, at, radius, petal] of heads) {
    const top = soil + height * at;
    if (dx || dz) {
      const base = soil + height * .38;
      const branchX = x + dx, branchZ = z + dz;
      mesh.face([[x - .01, base, z], [x + .01, base, z], [branchX + .01, top, branchZ], [branchX - .01, top, branchZ]], stalk);
      mesh.face([[x, base, z + .01], [x, base, z - .01], [branchX, top, branchZ - .01], [branchX, top, branchZ + .01]], stalk);
    }
    mesh.lathe(x + dx, top - .015, z + dz, [[0, radius * .34], [.04, radius], [.07, radius * .78]], petal, 8);
    mesh.lathe(x + dx, top + .055, z + dz, [[0, radius * .34], [.023, radius * .28]], '#f7d367', 6);
  }
}

function bobHair(mesh, height, hair) {
  // A single shell follows the head, with a raised lower edge over the face.
  const sides = 16;
  const ring = (radius, y, fringe = 0) => Array.from({ length: sides }, (_, i) => {
    const angle = i * 2 * Math.PI / sides;
    const front = Math.sin(angle);
    const opening = ease(clamp((front - .12) / .77));
    return [radius * Math.cos(angle), height + y + fringe * opening, radius * front * .98 - .015];
  });
  const rings = [ring(.247, .464, .304), ring(.279, .464, .304), ring(.296, .694, .114),
    ring(.299, .867), ring(.234, .967), ring(.126, 1.019)];
  let lower = rings[0];
  for (const upper of rings.slice(1)) {
    for (let i = 0; i < sides; i += 1) {
      const next = (i + 1) % sides;
      mesh.face([lower[i], upper[i], upper[next], lower[next]], hair);
    }
    lower = upper;
  }
  mesh.face(lower.toReversed(), hair);
}

function person(scene, x, y, z, palette, pose = {}) {
  const { skin, shirt, hair, trousers = defaultTrousers, id, gender, custom,
    hairstyle = id === 'lera' ? 'bun' : 'short' } = palette;
  const { sitting = false, facing = 0, stride = 0, talking = false, typing = 0, size = 1, pitch = 0,
    carrying = false, reaching = 0, armLift = 0 } = pose;
  const mesh = new Mesh();
  const lift = sitting ? .88 : .83;
  const bodyWidth = custom ? (gender === 'male' ? 1.06 : .96) : 1;
  const sway = stride ? Math.abs(stride) * .058 : 0;
  for (const side of [-1, 1]) {
    const step = side * stride;
    const hip = side * .14;
    if (pose.bedPose) {
      const { thigh, shin } = pose.bedPose;
      const knee = [.42 * -Math.cos(thigh), .42 * Math.sin(thigh)];
      const leg = (height, depth, angle, draw) => {
        const part = new Mesh();
        draw(part);
        const turn = ([a, b, c]) => [a, b * Math.cos(angle) + c * Math.sin(angle), c * Math.cos(angle) - b * Math.sin(angle)];
        for (const face of part.faces) {
          const points = face.points.map(point => {
            const [a, b, c] = turn(point);
            return [a, height + b, depth + c];
          });
          mesh.faces.push({ points, normal: turn(face.normal), color: face.color, leg: true });
        }
      };
      leg(0, 0, thigh, part => part.box(hip, -.44, 0, .20, .5, .20, trousers));
      leg(...knee, shin, part => {
        part.box(hip, -.34, 0, .19, .40, .19, trousers);
        part.box(hip, -.40, .045, .22, .095, .28, '#e4dfc8');
      });
    } else if (sitting) {
      mesh.box(hip, .75, .15, .20, .17, .50, trousers);
      mesh.box(hip, .12, .36, .19, .66, .18, trousers);
      mesh.box(hip, .04, .42, .22, .11, .27, '#e4dfc8');
    } else {
      mesh.box(hip, .09 + Math.max(0, step) * .07, step * .24, .20, .75, .20, trousers);
      mesh.box(hip, .028 + Math.max(0, step) * .10, .045 + step * .26, .22, .095, .28, '#e4dfc8');
    }
    const gesture = (talking && side > 0 ? .15 : 0) + typing * side * .055 + (side < 0 || pose.playing ? armLift : 0);
    const reach = pose.playing ? reaching : carrying ? .27 + (side > 0 ? reaching : 0) : sitting ? .21 : -.06 * step + (side < 0 ? reaching : 0);
    mesh.box(side * .28, lift + sway + gesture, reach, .145, .31, .19, shirt);
    mesh.box(side * .28, lift - .04 + sway + gesture, reach + (sitting ? .16 : .07), .14, .12, .19, skin);
  }
  if (carrying === 'coffee') {
    mesh.lathe(-.28 + armLift * .31, .87 + armLift, .34, [[0, .09], [.19, .12]], '#fff0d1');
    mesh.box(-.28 + armLift * .31, 1.06 + armLift, .34, .15, .01, .15, '#633a28');
  } else if (carrying === 'book') {
    for (const side of [-1, 1]) {
      mesh.box(side * .15, 1.02, .38, .3, .04, .35, '#a74638');
      mesh.box(side * .15, 1.06, .38, .28, .04, .31, '#fff0d1');
    }
  } else if (carrying === 'savings') {
    mesh.box(-.39, .82 + sway, .45, .42, .22, .06, '#e0b778');
    mesh.box(-.39, .93 + sway, .45, .22, .024, .044, '#9ab686');
  } else if (carrying === 'watering') {
    mesh.lathe(-.29, .98 + armLift, .27, [[0, .105], [.14, .136], [.19, .097]], '#6e9a83', 8);
    mesh.box(-.29, 1.07 + armLift, .40, .061, .044, .24, '#6e9a83');
    mesh.box(-.29, 1.06 + armLift, .53, .096, .075, .047, '#628a78');
  } else if (carrying) mesh.box(0, .86 + sway, .36, .44, .31, .29, '#b88d65');
  mesh.lathe(0, lift - .035 + sway, 0, [[0, .22], [.35, .27], [.45, .22]], shirt, 10, .72);
  mesh.box(0, lift + .38 + sway, 0, .15, .16, .15, skin);
  mesh.lathe(0, lift + .47 + sway, 0, [[0, .18], [.095, .26], [.34, .275], [.455, .21]], skin, 12, .94);
  if (hairstyle === 'bob' || hairstyle === 'long') bobHair(mesh, lift + sway, hair);
  else if (hairstyle !== 'bald') mesh.lathe(0, lift + .74 + sway, -.02, [[0, .255], [.13, .285], [.23, .23], [.28, .12]], hair, 12);
  if (hairstyle === 'ponytail') {
    mesh.lathe(0, lift + .76 + sway, -.235, [[0, .081], [.075, .096], [.115, .072]], '#e5cc98', 10);
    mesh.lathe(0, lift + .34 + sway, -.29, [[0, .058], [.15, .108], [.34, .124], [.49, .09]], hair, 10, .84);
  } else if (hairstyle === 'bun') {
    mesh.lathe(-.10, lift + .89 + sway, -.23, [[0, .12], [.16, .166], [.24, .085]], hair);
  } else if (hairstyle === 'long') {
    mesh.lathe(0, lift - .30 + sway, -.23, [[0, .11], [.18, .24], [.55, .28], [.82, .25]], hair, 12, .46);
    for (const side of [-1, 1]) {
      mesh.lathe(side * .235, lift - .21 + sway, -.08, [[0, .028], [.16, .086], [.44, .092], [.81, .079]], hair, 10);
    }
  }
  for (const side of [-1, 1]) mesh.box(side * .093, lift + .667 + sway, .247, .036, .036, .019, '#3b302f');
  mesh.box(0, lift + .581 + sway, .245, .075, talking ? .048 : .017, .014, '#a35f48');
  const cosine = Math.cos(facing), sine = Math.sin(facing);
  const tilt = Math.cos(pitch), lean = Math.sin(pitch);
  const rotate = ([a, b, c], upright) => {
    const forward = upright ? c : b * lean + c * tilt;
    return [a * cosine + forward * sine, upright ? b : b * tilt - c * lean, forward * cosine - a * sine];
  };
  for (const face of mesh.faces) {
    const leg = face.leg;
    const points = face.points.map(point => {
      const height = pose.bedPose && !leg ? point[1] - lift : point[1];
      const depth = pose.bedPose && !leg && height > .32 && point[2] < -.25
        ? point[2] + (-.25 - point[2]) * pose.bedPose.rest : point[2];
      const [a, b, c] = rotate([point[0] * (point[1] < lift + .37 ? bodyWidth : 1), height, depth], leg);
      return [x + a * size, y + b * size, z + c * size];
    });
    scene.faces.push({ points, normal: rotate(face.normal, leg), color: face.color });
  }
}

const chairBack = .46;
const chairSeatTop = .75;

function chair(mesh, x, z, interior) {
  mesh.box(x, .12, z, .11, .54, .12, palette.dark);
  mesh.box(x, .075, z, .60, .1, .10, palette.dark);
  mesh.box(x, .075, z, .1, .10, .60, palette.dark);
  mesh.box(x, chairSeatTop - .13, z, .57, .13, .52, interior?.chair ?? '#709489');
  mesh.box(x, .43, z + .28, .10, .26, .31, palette.dark);
  mesh.box(x, .62, z + chairBack, .52, .53, .09, interior?.chair ?? '#709489');
}

function projectScreen(mesh, x, y, z, cue) {
  const panel = (u, v, w, h, color) => mesh.box(x + u, y + v, z, w, h, .008, color, true);
  const marker = cue.progress > .45;
  if (cue.kind === 'studio') {
    panel(0, .28, .87, .46, '#6dabae');
    panel(-.27, .39, .24, .12, '#7da168');
    panel(-.15, .41, .32, .14, '#8eaf67');
    panel(-.15, .34, .41, .04, '#e7cc88');
    panel(.22, .30, .32, .06, '#e6e9ce');
    panel(.22, .63, .28, .034, '#e6e9ce');
  } else if (cue.kind === 'social') {
    panel(0, .28, .87, .46, '#b8cc90');
    panel(-.20, .29, .052, .43, '#f2e6bf');
    panel(.07, .29, .042, .43, '#f2e6bf');
    panel(0, .40, .82, .047, '#f2e6bf');
    panel(0, .57, .82, .062, '#8bb6bc');
    for (const [i, [u, v]] of [[-.31, .49], [-.10, .33], [.15, .48], [.30, .36], [.29, .63]].entries()) {
      if (i < 2 || (marker && cue.confirmed) || (cue.external && i === 2)) panel(u, v, .051, .067, '#cb784f');
    }
    return;
  } else if (cue.kind === 'lab') {
    panel(0, .28, .87, .46, '#454f5a');
    panel(0, .38, .82, .095, '#778895');
    for (const i of [-1, 0, 1]) panel(i * .24, .46, .115, .085, '#d6c6a9');
    panel(0, .55, .28, .04, '#9eb6bc');
  } else {
    panel(0, .28, .87, .46, '#638889');
    for (let i = 0; i < 3; i += 1) panel(-.20, .39 + i * .085, .35, .038, '#e4e6d3');
  }
  if (marker) panel(.29, .46, .17, .11, cue.confirmed ? '#b5db88' : '#f1bf75');
  if (cue.external) panel(.29, .62, .17, .071, '#adc8da');
}

function computer(mesh, x, y, z, variant, off, cue) {
  mesh.box(x, y, z, .34, .046, .25, palette.dark);
  mesh.box(x, y + .04, z, .095, .23, .10, palette.dark);
  mesh.box(x, y + .20, z, 1.02, .63, .115, '#3d5454');
  mesh.box(x, y + .26, z + .063, .91, .51, .019, off ? '#383d39' : variant === 'lab' ? '#85a8bf' : '#70aa9c', !off);
  if (cue) projectScreen(mesh, x, y, z + .079, cue);
  else if (!off) {
    mesh.box(x - .32, y + .67, z + .077, .17, .032, .01, '#e0ead1', true);
    for (let i = 0; i < 5; i += 1) {
      const size = .05 + ((i + 2) * 7 % 15) / 60;
      mesh.box(x - .32 + i * .155, y + .33, z + .075, .091, size, .012, i % 2 ? '#f0d17a' : '#bfded1', true);
    }
  } else {
    mesh.box(x, y + .81, z, .97, .009, .10, '#aaa396');
  }
  mesh.box(x, y + .019, z + .39, .59, .035, .19, '#ece7d5');
  for (let i = 0; i < 7; i += 1) mesh.box(x - .23 + i * .073, y + .054, z + .39, .046, .009, .108, '#a0a9a0');
  mesh.box(x + .43, y + .014, z + .38, .11, .046, .16, '#ebd9b7');
}

function workstation(mesh, x, z, variant, decorations, equipment = 1, off = false, cue = null, garage = false, interior) {
  contact(mesh, x, z + .12, 1.08, .68, interior?.deskShadow ?? (garage ? '#a4a69d' : undefined));
  for (const dx of [-.79, .79]) {
    for (const dz of [-.38, .38]) mesh.box(x + dx, .04, z + dz, .10, 1.02, .11, interior?.edge ?? '#64716a');
  }
  mesh.box(x, 1.02, z, 1.85, .139, .96, interior?.desk ?? (garage ? '#b7a587' : palette.wood));
  mesh.box(x, 1.02, z + .479, 1.85, .053, .02, interior?.edge ?? (garage ? '#746e60' : '#ae7654'));
  mesh.reveal([x, 1.16, z], equipment, () => {
    computer(mesh, x - .15, 1.16, z - .18, variant, off, cue);
    if (!decorations) return;
    mesh.lathe(x + .63, 1.16, z - .15, [[0, .084], [.16, .097]], '#eb9b64');
    mesh.box(x + .73, 1.20, z - .15, .060, .07, .042, '#eb9b64');
    plant(mesh, x - .73, 1.16, z + .02, .38);
  });
}

const stations = {
  board: { anchor: [1.22, 2.23, -3.12], position: [.12, -1.77], facing: Math.PI },
  team: { anchor: [-1.77, 1.45, -.69], position: [-.44, .42], facing: -Math.PI / 2 },
  laptop: { anchor: [-1.72, .98, 2.10], position: [-.35, 1.77], facing: -Math.PI / 2 },
  shop: { anchor: [2.78, .85, -1.50], position: [1.79, -1.53], facing: Math.PI / 2 },
  archive: { anchor: [-1.65, 2.23, -3.12], position: [-1.65, -2.10], facing: Math.PI },
  monitor: { anchor: [-2.26, 2.02, -1.15], position: [-.58, -.58], facing: -Math.PI / 2 },
  rearrange: { anchor: [-3.16, 1.46, 1.80] },
  'window-view': { anchor: [-4.25, 2.45, -1.32], position: [-3.68, -.75], facing: -Math.PI / 2 },
  flower: { anchor: [-4.14, 1.59, .93], position: [-3.60, .69], facing: -Math.PI / 2 },
  'event-toast': { anchor: [-1.72, 1.50, 2.10] },
  ...Object.fromEntries(seats.map(([x, z], index) => ['desk' + index, {
    anchor: [x, 1.56, z + .34], position: [x - .89, z + .12], facing: Math.PI / 2,
  }])),
};
export const stationPosition = id => stations[id].position;
export function directorRoute(from, to) {
  const hub = stations.board.position;
  return [stations[from].position, hub, stations[to].position].filter((position, i, path) => i === 0 || path[i - 1] !== position);
}

export const windowApproach = [[.12, -1.77], [.12, -2.13], [-3.61, -2.13], [-3.61, -.46]];

export function windowJumpPose(progress) {
  return {
    position: [-3.61 - 1.99 * progress, -.46],
    elevation: 1.5 * (4 * progress * (1 - progress)) ** .92,
    facing: -Math.PI / 2,
    stride: Math.sin(progress * Math.PI) * .9,
    size: 1 - Math.min(.28, Math.sin(progress * Math.PI) * .42),
    hidden: progress >= .9,
  };
}

const crewPaths = [
  [seats[0], [-.62, .02], [-.61, .61], [-.56, 1.15]],
  [seats[1], [.87, 1.27], [.69, 1.45]],
  [[.12, -1.77], [.15, -.56], [.10, .40]],
  [seats[2], [2.20, 2.93], [1.07, 2.42]],
  [seats[3], [5.16, 1.50], [5.16, .84]],
].map(pathMetrics);

function pathMetrics(path) {
  path = path.filter((point, index) => !index || Math.hypot(point[0] - path[index - 1][0], point[1] - path[index - 1][1]) > .001);
  const lengths = path.slice(1).map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1]));
  return { path, lengths, distance: lengths.reduce((sum, length) => sum + length, 0) };
}

export function officeObstacles(variant, level, { studioCampaign = false, bench = false, positions, ignore, workstations } = {}) {
  if (studioCampaign) return furnitureObstacles(studioFurniture(level, bench, workstations), positions, ignore);
  const count = level >= 3 ? 4 : level >= 2 ? 3 : 2;
  return [
    ...desks.slice(0, count).map(([x, z]) => [x, z, 1.85, .98]),
    ...seats.slice(0, count).map(([x, z]) => [x, z + chairBack, .52, .09]),
    [3.43, -2.80, 1.87, .93],
    [2.78, -1.50, .86, .55],
    [-4.12, 2.78, .6, .6], [4.31, -1.98, .6, .6],
    [-3.12, 1.94, .92, 2.15], [-1.75, 2.13, .86, .86],
    ...(level >= 2 ? [[5.40, -2.78, .78, .79]] : []),
    ...(variant === 'social' ? [[4.01, -.02, .87, .58]] : []),
    ...(level < 2 ? [[3.46, 2.03, .81, .7], [4.06, 2.39, .81, .7]] : []),
  ];
}

const studioWalkRight = level => studioFloor(level)[2] - .34;
const studioWalkFront = level => studioFloor(level)[3] - .31;

const boardCenter = (level, garage = level === 1) => garage ? -1.15 : level === 6 ? -.95 : -.25;

function studioWalkable(level, obstacles) {
  const boardX = boardCenter(level);
  const wallFixtures = [[-4.31, -.48, .38, 3.95], [boardX, -3.12, 3.64, .19]];
  const right = studioWalkRight(level);
  const alongside = (fixtures, x, z, clearance) => fixtures.some(([a, b, width, depth]) =>
    Math.abs(x - a) < width / 2 + clearance && Math.abs(z - b) < depth / 2 + clearance);
  return ([x, z]) => x >= -4.30 && x <= right && z >= -2.94 && z <= studioWalkFront(level) &&
    !alongside(obstacles, x, z, .14) && !alongside(wallFixtures, x, z, .32);
}

function nearestStudioPosition(level, point, obstacles) {
  const clear = studioWalkable(level, obstacles);
  if (clear(point)) return point;
  const right = studioWalkRight(level);
  let nearest = point, bestDistance = Infinity;
  for (let x = -4.30; x <= right; x += .1) {
    for (let z = -2.94; z <= studioWalkFront(level); z += .1) {
      const distance = (x - point[0]) ** 2 + (z - point[1]) ** 2;
      if (distance < bestDistance && clear([x, z])) {
        nearest = [x, z];
        bestDistance = distance;
      }
    }
  }
  return nearest;
}

export function officeActivityPoint(level, bench, positions, kind, workstations) {
  const station = stations[kind];
  const obstacles = officeObstacles('studio', level, { studioCampaign: true, bench, positions, workstations });
  const clear = studioWalkable(level, obstacles);
  if (kind === 'window-view') {
    const [x, z] = station.position;
    const blocked = obstacles.some(([cx, cz, width, depth]) =>
      cx - width / 2 < x && cx + width / 2 > station.anchor[0] && Math.abs(cz - z) < depth / 2 + .14);
    return !blocked && clear(station.position) ? station.position : null;
  }
  const candidate = nearestStudioPosition(level, station.position, obstacles);
  if (!clear(candidate)) return null;
  return Math.hypot(candidate[0] - station.position[0], candidate[1] - station.position[1]) <= .52 ? candidate : null;
}

export function studioWalkRoute(level, origin, destination, bench = false, positions, ignore, workstations) {
  const obstacles = officeObstacles('studio', level, { studioCampaign: true, bench, positions, ignore, workstations });
  return walkAround(level, origin, destination, obstacles);
}

function walkAround(level, origin, destination, obstacles) {
  const clear = studioWalkable(level, obstacles);
  const right = studioWalkRight(level);
  const crosses = (a, b) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .05));
    for (let i = 1; i <= steps; i += 1) if (!clear(a.map((value, axis) => value + (b[axis] - value) * i / steps))) return true;
    return false;
  };
  if (!crosses(origin, destination)) return [origin, destination];
  const stride = .2, cols = Math.floor((right + 4.4) / stride) + 1, rows = Math.floor((studioWalkFront(level) + 3.1) / stride) + 1;
  const point = index => [-4.4 + (index % cols) * stride, -3.1 + Math.floor(index / cols) * stride];
  const squared = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const originIndex = Array.from({ length: cols * rows }, (_, index) => index)
    .filter(index => squared(point(index), origin) < .36 && !crosses(origin, point(index)))
    .sort((a, b) => squared(point(a), origin) - squared(point(b), origin))[0];
  if (originIndex === undefined) return [origin];
  const previous = new Map([[originIndex, -1]]);
  const open = [originIndex];
  let closest = originIndex;
  for (let i = 0; i < open.length; i += 1) {
    const cell = open[i], p = point(cell);
    if (squared(p, destination) < squared(point(closest), destination)) closest = cell;
    if (squared(p, destination) < .16 && !crosses(p, destination)) {
      closest = cell;
      break;
    }
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
      const x = cell % cols + dx, z = Math.floor(cell / cols) + dz, next = z * cols + x;
      if (x < 0 || x >= cols || z < 0 || z >= rows || previous.has(next) || crosses(p, point(next))) continue;
      previous.set(next, cell);
      open.push(next);
    }
  }
  const route = [];
  for (let cell = closest; cell >= 0; cell = previous.get(cell)) route.unshift(point(cell));
  route.unshift(origin);
  if (!crosses(route.at(-1), destination)) route.push(destination);
  const compact = [origin];
  for (let i = 0; i < route.length - 1;) {
    let end = route.length - 1;
    while (end > i + 1 && crosses(route[i], route[end])) end -= 1;
    compact.push(route[end]);
    i = end;
  }
  return compact;
}

export function studioExitRoutes(state, poses) {
  const { level, upgraded, furniture: positions, deskCrew, workstations } = state;
  const items = studioFurniture(level, upgraded, workstations);
  const workers = [2, ...studioCrewSeats.filter((_, seat) => deskCrew[seat])];
  return workers.map((worker, index) => {
    const pose = poses[worker];
    const seat = studioCrewSeats.indexOf(worker);
    // A seated worker can leave their chair, but the desk still blocks the way.
    const obstacles = furnitureObstacles(items, positions, undefined, item =>
      pose.sitting && item.id === `desk${seat}` ? item.collisions.slice(0, 1) : item.collisions);
    const lane = -.485 + (index - (workers.length - 1) / 2) * .17;
    const target = [-3.61, lane];
    const path = walkAround(level, pose.position, target, obstacles);
    return { worker, lane, pose, route: pathMetrics(path) };
  });
}

function exitPose({ route, lane, pose: initial }, elapsed, runTime) {
  const takeoff = route.path.at(-1);
  if (elapsed < runTime) {
    const duration = Math.min(runTime, route.distance * 300);
    const progress = clamp(1 - (runTime - elapsed) / Math.max(1, duration));
    if (!progress || !route.distance) return initial;
    return walkPose(route, progress, elapsed, false, initial.facing, -Math.PI / 2);
  }
  const progress = clamp((elapsed - runTime) / 680);
  const pose = windowJumpPose(progress);
  // If furniture blocks the sill, take off from the nearest reachable point.
  const approach = ease(clamp(progress / .48));
  pose.position[0] += (takeoff[0] + 3.61) * (1 - approach);
  pose.position[1] = takeoff[1] + (lane - takeoff[1]) * approach;
  return pose;
}

export function crewPose(worker, progress, time, shift = 0, route = crewPaths[worker]) {
  const { path, lengths, distance } = route;
  const resting = { position: path[0], sitting: worker !== 2, facing: worker === 2 ? .20 : Math.PI };
  if (progress === null || !distance) return resting;
  const crew = [[0, 1, 2, 3], [0, 2, 4], [1, 2, 3, 4]][shift % 3];
  if (!crew.includes(worker) || progress <= .10 || progress >= .94) {
    return { ...resting, typing: worker === 2 ? 0 : Math.sin(time / 72 + worker * 1.2) };
  }
  if (progress >= .45 && progress <= .66) {
    const speaker = [[0, 2, 1], [2, 0, 4], [1, 2, 3]][shift % 3][progress < .52 ? 0 : progress < .59 ? 1 : 2];
    return { position: path.at(-1), facing: [1.6, -1.6, .27, -2.4, 1.25][worker], talking: speaker === worker };
  }
  const returning = progress > .66;
  const movement = returning ? (.94 - progress) / .28 : (progress - .10) / .35;
  let remaining = Math.min(distance, Math.max(0, movement * distance));
  const leg = lengths.findIndex((length, i) => {
    if (remaining <= length || i === lengths.length - 1) return true;
    remaining -= length;
    return false;
  });
  const fraction = Math.min(1, remaining / lengths[leg]);
  const [x, z] = path[leg];
  const [dx, dz] = path[leg + 1].map((value, i) => value - path[leg][i]);
  return { position: [x + dx * fraction, z + dz * fraction], facing: Math.atan2(dx, dz) + (returning ? Math.PI : 0),
    stride: Math.sin(time / 53) * .8 };
}

const officeShiftLines = [
  ['Черновик готов, глянете?', 'Проверю цифры перед отправкой.', 'Давайте сверим с заказом.'],
  ['Смета сходится до рубля.', '', 'Что у нас горит?', '', 'Клиент ждёт смету к вечеру.'],
  ['', 'В отчёте не сходятся часы.', 'Сверим с табелем.', 'Табель уже в общей папке.'],
  ['Нашёл свежие правки клиента.', 'Начну с первого пункта.', 'Берём только срочное.'],
  ['Уточню адрес доставки.', '', 'Куда везём заказ?', '', 'На складе уже ждут.'],
  ['', 'Заказчик просит ещё копию.', 'Отправим вместе со счётом.', 'Счёт уже на подписи.'],
];

const studioShiftLines = {
  dev: [
    'Сборка прошла со второго раза.',
    'Игрок застревал у двери.',
    'Убрал рывок при развороте.',
    'Физика съела ящик.',
    'Исправил загрузку старых сохранений.',
    'Вынес настройки в меню.',
  ],
  qa: [
    'Повторю на чистом сохранении.',
    'После паузы игра вылетает.',
    'Проверю управление с геймпада.',
    'На узком экране кнопка пропала.',
    'Баг повторяется через раз.',
    'Прогоню первый уровень ещё раз.',
  ],
  analysis: [
    'Игроки пропускают подсказку.',
    'До финала доходят немногие.',
    'На втором уровне все сворачивают.',
    'Сравню отзывы до патча.',
    'Проверю, где бросают обучение.',
    'Сколько игроков вернулось после демо?',
  ],
  shared: [
    'У меню пропал звук.',
    'Этот спрайт теряется на фоне.',
    'Подсказку лучше показать раньше.',
    'Сниму гифку для страницы игры.',
    'Подправлю иконку сохранения.',
    'На скриншоте виден курсор.',
  ],
  design: ['Проверю сценарий первого запуска.', 'Упростил путь до каталога.', 'Собрал требования к этому экрану.'],
  infra: ['Серверы готовы к проверке.', 'Проверю нагрузку на стенд.', 'Уточню состояние резервного сервера.'],
};

const studioCrewSeats = [0, 1, 3, 4, 5, 6];

function shiftLine(state, speaker) {
  const shift = state?.index ?? 0;
  const seat = studioCrewSeats.indexOf(speaker);
  const member = state?.deskCrew?.[seat];
  if (!member) return officeShiftLines[shift % officeShiftLines.length][speaker];

  const lines = studioShiftLines[member.skill] ?? studioShiftLines.shared;
  const meeting = Math.floor(Math.max(0, shift - 1) / 3);
  return lines[(meeting + seat) % lines.length];
}
const turnToward = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
const facingAt = ([x, z], [a, b]) => Math.atan2(a - x, b - z);

export function studioCrewScene(day, state) {
  const floor = state.room ?? 0;
  const scenario = ['meeting', 'monitor', 'board'][((day - 1 + floor * 2 + Math.floor(floor / 3)) % 3 + 3) % 3];
  const { level, upgraded, furniture: positions, deskCrew, workstations = level + 1 } = state;
  const furniture = studioFurniture(level, upgraded, workstations);
  const offset = (id, point) => point.map((value, axis) => value + furnitureOffset(furniture, id, positions)[axis]);
  const cast = studioCrewSeats.slice(0, workstations).map((worker, seat) => ({
    worker, seat, occupied: !!deskCrew[seat], position: offset(`desk${seat}`, seats[seat]),
    rhythm: ((day * 43 + floor * 73 + seat * 37 + seat * seat * 7) % 101) / 101,
  }));
  const participants = cast.filter(member => member.occupied);
  if (participants.length > 1) {
    const first = (floor + Math.floor((day - 1) / 3)) % participants.length;
    participants.push(...participants.splice(0, first));
  }
  const host = scenario === 'monitor' && participants.length > 1 ? participants[1] : undefined;
  const crew = cast.map(member => ({ ...member, route: pathMetrics([member.position]) }));
  const visiting = scenario === 'meeting' ? participants : scenario === 'board' ? participants.slice(0, 2) : participants.slice(0, 1);
  visiting.forEach((member, index) => {
    const { worker, seat, position } = member;
    const desk = `desk${seat}`;
    const targets = scenario === 'meeting'
      ? [crewPaths[worker]?.path.at(-1) ?? [5.26, -.4], [-.30 + index * .67, .81 + index % 2 * .64]]
      : scenario === 'board'
        ? [[boardCenter(level) + .36 + index * .83, -2.58], [index * .8, -2.29]]
        : [1, -1].map(side => offset(`desk${host?.seat ?? seat}`,
          [desks[host?.seat ?? seat][0] + side * 1.14, desks[host?.seat ?? seat][1] + .45]));
    const clear = studioWalkable(level, furnitureObstacles(furniture, positions));
    for (const target of targets) {
      if (!clear(target)) continue;
      const approach = [position[0] + Math.sign(target[0] - position[0] || 1) * .53, position[1]];
      const exit = studioWalkRoute(level, position, approach, upgraded, positions, desk, workstations);
      if (exit.at(-1) !== approach || !clear(approach)) continue;
      const walk = studioWalkRoute(level, approach, target, upgraded, positions, undefined, workstations);
      if (walk.at(-1) !== target) continue;
      const lookAt = scenario === 'board' ? [target[0] - .36, -3.2]
        : scenario === 'monitor' ? offset(`desk${host?.seat ?? seat}`, desks[host?.seat ?? seat]) : [.18, 1.37];
      const start = .055 + index * .042 + member.rhythm * .095;
      const arrive = scenario === 'meeting' ? .36 + index * .025 + member.rhythm * .09 :
        .33 + index * .13 + member.rhythm * .09;
      const leave = .60 + ((member.rhythm * 3.7 + index * .23) % 1) * .17;
      crew[seat] = { ...member, route: pathMetrics([...exit, ...walk.slice(1)]), angle: facingAt(target, lookAt),
        approach, approachDistance: pathMetrics(exit).distance,
        start, arrive, leave, finish: Math.min(.97, leave + .15 + (arrive - start) * .35) };
      break;
    }
  });
  const guest = scenario === 'monitor' ? crew[visiting[0]?.seat] : null;
  if (host && guest?.route.distance) crew[host.seat].guest = guest;
  return { scenario, crew };
}

const chairWarnings = [
  ['Освободишь мой стул, пожалуйста?', 'Можно мне обратно на стул?'],
  ['Это моё место. Встань.', 'Это мой стул. Освободи место.'],
  ['Уйди отсюда!', 'Встань с моего стула!'],
];

function workerIsAway(member, progress) {
  if (!member.approach || progress === null || progress < member.start || progress >= member.finish) return false;
  if (progress <= member.leave) return true;
  const returning = (member.finish - progress) / (member.finish - member.leave);
  return ease(returning) * member.route.distance > member.approachDistance;
}

const chairSidePoints = ([x, z], side) => [[x + side * .53, z], [x, z + .76], [x - side * .53, z]];

function walkPose(route, progress, time, returning, startAngle, endAngle) {
  const { path, lengths, distance } = route;
  let remaining = ease(clamp(progress)) * distance;
  const leg = lengths.findIndex((length, i) => {
    if (remaining <= length || i === lengths.length - 1) return true;
    remaining -= length;
    return false;
  });
  const part = clamp(remaining / lengths[leg]);
  const position = path[leg].map((value, axis) => value + (path[leg + 1][axis] - value) * part);
  const heading = index => facingAt(path[index], path[index + 1]) + (returning ? Math.PI : 0);
  const previous = returning ? leg + 1 : leg - 1, next = returning ? leg - 1 : leg + 1;
  const travelled = returning ? 1 - part : part;
  let facing = heading(leg);
  if (travelled < .16) {
    const incoming = previous < 0 || previous >= lengths.length ? startAngle : turnToward(heading(previous), facing, .5);
    facing = turnToward(incoming, facing, travelled / .16);
  } else if (travelled > .84) {
    const outgoing = next < 0 || next >= lengths.length ? endAngle : turnToward(facing, heading(next), .5);
    facing = turnToward(facing, outgoing, (travelled - .84) / .16);
  }
  return { position, facing, stride: Math.sin(time / 56) * .76 * Math.min(1, Math.sin(Math.PI * progress) * 4) };
}

function studioCrewPose(member, scenario, progress, time) {
  const { position, occupied, worker, guest, route, start, arrive, leave, finish, angle } = member;
  const rhythm = member.rhythm;
  const clock = time * (.78 + rhythm * .49) + rhythm * 4700;
  const resting = { position, facing: Math.PI, sitting: true, hidden: !occupied, typing: 0 };
  if (!occupied || progress === null) return resting;
  const pause = Math.max(0, Math.sin(clock / 530)) ** 3;
  const habit = Math.floor(rhythm * 4);
  resting.typing = Math.sin(clock / 73) * (1 - pause);
  resting.pitch = .045 * Math.sin(clock / 390) + pause * (habit === 0 ? -.16 : .07);
  resting.facing += pause * (habit === 1 ? .78 : habit === 2 ? -.68 : .12);
  resting.armLift = pause * (habit === 3 ? .55 : .13);
  resting.reaching = pause * .24;
  if (guest && progress >= guest.arrive - .04 && progress <= guest.leave + .05) {
    const turn = ease(clamp(Math.min((progress - guest.arrive + .04) / .09, (guest.leave + .05 - progress) / .09)));
    return { ...resting, typing: 0, facing: turnToward(Math.PI, facingAt(position, guest.route.path.at(-1)), turn), reaching: .24 * turn };
  }
  if (!route.distance || progress < start || progress >= finish) return resting;
  if (progress < arrive) return walkPose(route, (progress - start) / (arrive - start), clock, false, Math.PI, angle);
  if (progress > leave) return walkPose(route, 1 - (progress - leave) / (finish - leave), clock, true, angle, Math.PI);
  const gesture = Math.sin(Math.PI * clamp((progress - arrive) / (leave - arrive)));
  return { position: route.path.at(-1), facing: angle,
    reaching: scenario === 'meeting' ? 0 : gesture * .33,
    pitch: gesture * .075 * Math.sin(clock / 180),
    armLift: gesture * (.65 + .35 * Math.sin(clock / 139)) * (scenario === 'board' ? .52 : .32),
    talking: scenario === 'meeting' && Math.sin(clock / 287) > .52 };
}

function investmentSafe(mesh) {
  const [x, z, width, depth] = studioSafe;
  const front = z + depth / 2;
  mesh.box(x, .025, z, width, .125, depth, '#364744');
  mesh.box(x, .125, z, width, .69, depth, '#53695e');
  mesh.box(x, .17, front, .68, .59, .029, '#293e36');
  mesh.box(x, .20, front + .023, .62, .53, .032, '#839387');
  for (const height of [.25, .61]) mesh.box(x - .29, height, front + .049, .064, .060, .047, '#53645a');
  const dial = (radius, offset, shade) => mesh.face(Array.from({ length: 10 }, (_, index) => {
    const angle = index * 2 * Math.PI / 10;
    return [x - .066 + Math.cos(angle) * radius, .478 + Math.sin(angle) * radius, front + offset];
  }), shade);
  dial(.115, .052, '#344942');
  dial(.076, .056, '#e1c487');
  mesh.box(x - .066, .443, front + .066, .023, .071, .024, '#58664e');
  mesh.box(x + .17, .395, front + .063, .040, .171, .049, '#3c5249');
  return [x, .815, front];
}

function tokenServer(mesh, variant) {
  const x = 2.78, z = -1.53;
  const front = z + .23;
  mesh.box(x, .025, z, .80, .09, .46, '#354849');

  if (variant === 'studio') {
    mesh.box(x, .115, z, .74, .40, .46, '#465658');
    mesh.box(x, .515, z, .74, .08, .46, '#d48b5e');
    mesh.box(x, .595, z, .62, .29, .42, '#506467');
    mesh.box(x, .885, z, .62, .06, .42, '#d48b5e');
    mesh.box(x - .08, .30, front, .37, .045, .018, '#263438');
    mesh.box(x + .24, .29, front, .07, .065, .018, '#a8daa6', true);
    mesh.box(x, .69, z + .21, .33, .09, .018, '#283d42');
    for (const offset of [-.10, 0, .10]) mesh.box(x + offset, .715, z + .221, .04, .038, .018, '#edd289', true);
    return [x, .945, z + .21];
  }

  if (variant === 'social') {
    mesh.box(x, .115, z, .72, 1.12, .46, '#626884');
    mesh.box(x, 1.235, z, .76, .07, .46, '#98a3c6');
    for (let shelf = 0; shelf < 4; shelf += 1) {
      const y = .20 + shelf * .25;
      mesh.box(x, y, front, .57, .17, .018, '#3f4c66');
      for (let port = 0; port < 5; port += 1) {
        mesh.box(x - .21 + port * .083, y + .05, front + .011, .044, .062, .013, '#253744');
      }
      mesh.box(x + .22, y + .06, front + .011, .046, .046, .013, shelf % 2 ? '#f0d091' : '#9dd2c6', true);
    }
    return [x, 1.305, front];
  }

  mesh.box(x, .115, z, .69, .99, .46, '#d1ddd4');
  mesh.box(x, 1.105, z, .75, .10, .46, '#8aada5');
  mesh.box(x - .09, .23, front, .39, .76, .02, '#3c686c');
  for (const offset of [-.21, -.09, .03]) {
    mesh.box(x + offset, .29, front + .011, .05, .64, .02, '#8bd5cc', true);
  }
  mesh.box(x + .22, .77, front, .13, .14, .02, '#465d65');
  mesh.box(x + .22, .81, front + .011, .075, .047, .02, '#d9eead', true);
  return [x, 1.205, front];
}

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => value * value * (3 - 2 * value);

function prologueFrame(elapsed, motion) {
  const centre = [0, .35];
  const couchSide = [-2.30, 2.10];
  const rest = { position: [-3.06, 2.73], elevation: .88, pitch: -Math.PI / 2, size: .88 };
  if (elapsed < 5400) return { phase: 'thought', pose: { position: centre, facing: .36 }, furnishing: 0 };
  if (!motion) {
    return elapsed < 7900 ? { phase: 'dream', pose: rest, furnishing: 1 } : { phase: 'year' };
  }
  if (elapsed < 6950) {
    const step = (elapsed - 5400) / 1550;
    return { phase: 'walk', furnishing: 0, pose: {
      position: centre.map((value, i) => value + (couchSide[i] - value) * step),
      facing: Math.atan2(couchSide[0] - centre[0], couchSide[1] - centre[1]),
      stride: Math.sin(step * Math.PI) * Math.sin(elapsed / 49) * .85,
    } };
  }
  if (elapsed < 7800) {
    const lean = ease((elapsed - 6950) / 850);
    return { phase: 'walk', furnishing: 0, pose: {
      position: couchSide.map((value, i) => value + (rest.position[i] - value) * lean),
      facing: Math.atan2(couchSide[0] - centre[0], couchSide[1] - centre[1]) * (1 - lean), elevation: rest.elevation * lean,
      pitch: rest.pitch * lean, size: 1 - (1 - rest.size) * lean,
    } };
  }
  if (elapsed < 12100) {
    return { phase: elapsed < 11700 ? 'dream' : 'cut', pose: rest, furnishing: clamp((elapsed - 7800) / 3300) };
  }
  return { phase: 'year' };
}

const corridorExits = [
  [seats[0], [-.62, .02], [-.64, 3.78]],
  [seats[1], [.87, 1.27], [.87, 3.78]],
  [[.12, -1.77], [.12, 3.78]],
  [seats[2], [2.20, 2.93], [2.20, 3.78]],
  [seats[3], [5.16, 1.50], [5.16, 3.78]],
  [seats[4], [5.16, -1.20], [5.16, 3.78]],
  [seats[5], [4.3, 3.78]],
];

function departurePose(worker, progress, from = corridorExits[2][0]) {
  const part = (progress - .10 - worker * .085) / .34;
  if (part <= 0) return null;
  if (part >= 1) return { position: corridorExits[worker].at(-1), hidden: true };
  const path = worker === 2 ? [from, ...corridorExits[worker]] : corridorExits[worker];
  const legs = path.slice(1).map(([x, z], i) => {
    const [a, b] = path[i];
    return { a, b, dx: x - a, dz: z - b, length: Math.hypot(x - a, z - b) };
  }).filter(leg => leg.length > 0);
  let distance = part * legs.reduce((sum, leg) => sum + leg.length, 0);
  const leg = legs.find(leg => {
    if (distance <= leg.length) return true;
    distance -= leg.length;
    return false;
  });
  const fraction = distance / leg.length;
  return { position: [leg.a + leg.dx * fraction, leg.b + leg.dz * fraction],
    facing: Math.atan2(leg.dx, leg.dz), carrying: true, stride: Math.sin(part * 44) * .65 };
}

function passingSeasons(mesh, progress) {
  const clock = [1.91, 2.75, -3.09];
  const rim = Array.from({ length: 20 }, (_, i) => {
    const angle = i * Math.PI / 10;
    return [clock[0] + .23 * Math.cos(angle), clock[1] + .23 * Math.sin(angle), clock[2]];
  });
  mesh.face(rim, '#eee7d4');
  for (const [turns, length] of [[11, .185], [2, .125]]) {
    const angle = Math.PI * 2 * progress * turns;
    const [x, y, z] = clock;
    mesh.face([[x - .018, y - .025, z + .012], [x + length * Math.sin(angle), y + length * Math.cos(angle), z + .012],
      [x + .027, y - .016, z + .012]], '#434e46');
  }
  for (let i = 0; i < Math.max(0, (progress - .52) * 38); i += 1) {
    const y = 1.21 + i * .069;
    const z = -2.29 + Math.sin(i * 1.1) * .14 + i * .041;
    mesh.face([[-4.34, y, z], [-4.25, y + .14, z - .09], [-4.34, y + .17, z + .075]], i % 2 ? '#657d47' : '#91a562');
  }
}

const crewHairstyles = { qa: 'bob', generalist: 'ponytail', analyst: 'bun' };

function garageWindowView(mesh, openWindow) {
  for (const [gap, center, width, crown, offset, scale, foliage] of [
    [false, -1.73, 1.09, 2.40, -.09, .84, ['#698655', '#7fa064', '#9caa74']],
    [true, -.485, 1.15, 2.55, .02, 1, ['#58774f', '#72945a', '#8ba969']],
    [false, .75, 1.09, 2.25, .11, .75, ['#647b4f', '#81a168', '#a8b57a']],
  ]) {
    if (gap && openWindow) continue;
    const pane = (x, y, z, w, h, shade) => mesh.box(x, y, z, .006, h, w, shade, true);
    pane(-4.451, 1.22, center, width, 1.67, '#b8d5c9');
    pane(-4.444, 1.25, center, width, .42, '#849a6a');
    pane(-4.438, 1.22, center, width, .20, '#b7b3a1');
    pane(-4.432, 1.41, center, width, .029, '#d0ccba');
    pane(-4.429, 1.62, center + .16, .64, .095, '#779262');
    pane(-4.427, 1.64, center - .22, .53, .16, '#6d8e60');
    const tree = center + offset;
    pane(-4.424, 1.55, tree - .06, .105 * scale, crown - 1.42, '#75664f');
    mesh.face([[-4.419, crown - .43 * scale, tree - .03], [-4.419, crown - .31 * scale, tree - .03],
      [-4.419, crown - .39 * scale, tree + .30 * scale], [-4.419, crown - .53 * scale, tree + .29 * scale]], '#75664f', true);
    for (const [i, [dz, dy, radius, height]] of [[-.17, -.08, .35, .29], [.16, -.055, .35, .28], [0, .13, .32, .24]].entries()) {
      const points = Array.from({ length: 10 }, (_, j) => {
        const angle = j * Math.PI / 5;
        const faceting = j % 3 === 0 ? .90 : 1;
        return [-4.414 + .006 * i, crown + (dy + Math.cos(angle) * height * faceting) * scale,
          tree + (dz + Math.sin(angle) * radius * faceting) * scale];
      });
      mesh.face(points, foliage[i], true);
    }
  }
}

function garageSpareWheel(mesh, x, z) {
  const ring = (radius, offset) => Array.from({ length: 14 }, (_, i) => {
    const angle = i * Math.PI / 7;
    return [x + Math.cos(angle) * radius, .395 + Math.sin(angle) * radius, z + offset];
  });
  const back = ring(.382, -.18), tread = ring(.397, .09), shoulder = ring(.367, .17);
  const rim = ring(.239, .176), hub = ring(.091, .184);
  for (let i = 0; i < back.length; i += 1) {
    const next = (i + 1) % back.length;
    mesh.face([back[i], back[next], tread[next], tread[i]], i % 2 ? '#373e3b' : '#444946');
    mesh.face([tread[i], tread[next], shoulder[next], shoulder[i]], '#323a38');
    mesh.face([shoulder[i], shoulder[next], rim[next], rim[i]], '#444946');
    mesh.face([rim[i], rim[next], hub[next], hub[i]], i % 2 ? '#8e9690' : '#b1b8ae');
  }
  mesh.face(hub, '#515953');
}

const officeInteriors = {
  4: {
    wall: '#c5b9d1', side: '#ead9bc', edge: '#806e86', trim: '#f1dfca', frame: '#8b7789',
    floor: '#d8b89b', planks: ['#d3a784', '#e3b998', '#d2ad92', '#e6c1a4', '#d8af8d'],
    desk: '#d5a176', deskShadow: '#d7ae91', chair: '#947caa', rack: '#8d756c', rug: '#b7a7d0',
    seating: ['#7b567b', '#a97ba6', '#ca9db9', '#b989a6'],
  },
  5: {
    wall: '#8ea7b8', side: '#d3dfdf', edge: '#536f80', trim: '#e1e9e9', frame: '#5d7886',
    floor: '#64808e', tile: ['#8da3ad', '#859ca8', '#95a9b0', '#8ca1ab'],
    desk: '#e5ddd0', deskShadow: '#8ba0aa', chair: '#52778a', rack: '#617b90', rug: '#b8c5c6',
    seating: ['#365868', '#527b8b', '#83a4b0', '#7196a6'],
  },
  6: {
    wall: '#585563', side: '#c2c9d1', edge: '#3e4655', trim: '#d7dce0', frame: '#535b6b',
    floor: '#858a99', tile: ['#c5c9d1', '#d0d3d9', '#bbc1cb', '#c8cbd3'],
    desk: '#e9e5e3', deskShadow: '#c5c8cd', chair: '#913e57', rack: '#535462', rug: '#b16d80',
    seating: ['#633246', '#93485e', '#be7185', '#a65b70'],
  },
};

function officeTileFloor(mesh, interior, left, right, back, front) {
  const size = interior.tile === officeInteriors[6].tile ? 1.12 : .74;
  for (let z = back, row = 0; z < front; z += size, row += 1) {
    for (let x = left, col = 0; x < right; x += size, col += 1) {
      const width = Math.min(size, right - x), depth = Math.min(size, front - z);
      if (width <= .025 || depth <= .025) continue;
      mesh.box(x + width / 2, .001, z + depth / 2, width - .019, .018, depth - .019,
        interior.tile[(row + col * 3) % interior.tile.length]);
    }
  }
}

function rubyMark(mesh, x, y, z, size) {
  mesh.face([[x, y + size, z], [x + size, y, z], [x, y - size, z], [x - size, y, z]], '#e56b8b');
  mesh.face([[x, y + size, z + .004], [x + size, y, z + .004], [x, y, z + .004]], '#f6abc0');
  mesh.face([[x, y - size, z + .004], [x - size, y, z + .004], [x, y, z + .004]], '#a84364');
}

function officeWallFeatures(mesh, level, extension) {
  const z = -3.30;
  if (level === 4) {
    for (const [i, x] of [2.4, 5.7, 8.15].entries()) {
      mesh.box(x, 1.78, z, 1.35, 1.28, .10, '#79617e');
      mesh.box(x, 1.88, z + .065, 1.17, 1.08, .03, ['#e7c499', '#9ab9bb', '#ded0e4'][i]);
      mesh.box(x - .29, 2.03, z + .09, .43, .44, .012, ['#a47c99', '#557c86', '#b77b67'][i]);
      mesh.box(x + .24, 2.21, z + .095, .46, .22, .012, ['#f5e8cb', '#dae7d2', '#8a6da4'][i]);
      mesh.box(x, 2.67, z + .09, .71, .05, .012, '#fff0d6');
    }
    return;
  }
  if (level === 5) {
    for (let screen = 0; screen < 3; screen += 1) {
      const x = 3.2 + screen * 2.15;
      mesh.box(x, 1.84, z, 2.02, 1.23, .10, '#394959');
      mesh.box(x, 1.94, z + .065, 1.82, 1.02, .02, '#547589', true);
      for (let i = 0; i < 5; i += 1) {
        mesh.box(x - .68 + i * .34, 2.02, z + .08, .22, .20 + ((i + screen * 2) * 7 % 11) * .057,
          .018, ['#8ac3ce', '#f0d7a1', '#a6cba8'][screen]);
      }
    }
    mesh.box(10.0, 1.48, z, 1.65, 1.7, .075, '#466579');
    mesh.box(10.0, 1.58, z + .05, 1.49, 1.50, .025, '#e1ebdf');
    for (let i = 0; i < 4; i += 1) mesh.box(9.55 + i * .30, 1.80 + i % 2 * .40, z + .075, .23, .29, .018, '#799aaf');
    return;
  }
  for (let x = 2.25; x + 1 <= 4.75 + extension; x += 2.05) {
    mesh.box(x, .41, z, 1.96, 2.69, .11, '#313e50');
    mesh.box(x, .52, z + .065, 1.76, 2.43, .03, '#a7c7d7', true);
    for (let i = 0; i < 3; i += 1) {
      const height = .43 + ((Math.round(x * 13) + i * 7) % 14) * .075;
      mesh.box(x - .57 + i * .57, .55, z + .09, .43, height, .018, ['#8298ab', '#748c9e', '#91a5b8'][i]);
    }
  }
  mesh.box(8.13, 1.95, z + .15, 3.85, 1.03, .11, '#71384e');
  rubyMark(mesh, 8.13, 2.46, z + .22, .39);
  for (const x of [6.9, 9.36]) mesh.box(x, 2.43, z + .22, .95, .08, .02, '#e8b4c3');
}

function roomEquipment(mesh, { kind, chair, rug }) {
  const box = (x, y, z, w, h, d, color) => mesh.box(3.43 + x, y, -2.8 + z, w, h, d, color);
  const dark = '#344153', cream = '#fff0d1';
  if (kind === 'arcade') {
    box(0, .03, -.08, 1.32, 2.45, .72, dark);
    for (const x of [-.7, .7]) box(x, .03, 0, .11, 2.5, .94, '#ba534e');
    box(0, 2.12, .32, 1.3, .3, .25, rug);
    box(0, 1.15, .29, 1.13, .86, .04, '#163448');
    for (const [i, row] of ['01010', '11111', '10101', '01110'].entries()) {
      [...row].forEach((pixel, j) => {
        if (pixel === '1') box((j - 2) * .16, 1.77 - i * .15, .32, .16, .15, .02, '#88e7bd');
      });
    }
    box(0, .92, .32, 1.36, .12, .38, chair);
    box(-.37, 1.04, .42, .07, .16, .07, cream);
    box(-.37, 1.2, .42, .13, .12, .13, '#fe7056');
    for (const x of [.15, .38]) box(x, 1.04, .42, .13, .06, .12, rug);
  } else if (kind === 'garden') {
    for (const x of [-.84, .84]) box(x, .04, -.24, .09, 2.28, .12, chair);
    for (const [i, y] of [.18, .99, 1.8].entries()) {
      box(0, y, 0, 1.86, .09, .72, '#c89162');
      for (const x of [-.61, 0, .61]) plant(mesh, 3.43 + x, y + .09, -2.8, x === 0 || i === 2 ? .72 : .49);
    }
  } else if (kind === 'music') {
    for (const x of [-.68, .68]) {
      box(x, .03, 0, .11, .96, .64, dark);
      box(x, 1.12, -.23, .42, .75, .37, dark);
      for (const y of [1.22, 1.61]) box(x, y, -.03, .23, .19, .04, rug);
    }
    box(0, .96, 0, 1.87, .16, .86, chair);
    for (let i = 0; i < 17; i++) {
      box((i - 8) * .1, 1.12, .24, .092, .05, .34, cream);
      if (![2, 6].includes(i % 7) && i < 16) box((i - 7.5) * .1, 1.17, .15, .055, .05, .2, dark);
    }
    for (let i = 0; i < 9; i++) box((i - 4) * .1, 1.12, -.18, .065, .13 + (i * 3 % 5) * .1, .06, rug);
  } else {
    box(0, .03, 0, 1.74, .94, .79, chair);
    box(0, .97, 0, 1.87, .12, .88, cream);
    box(-.34, 1.09, -.12, .85, .86, .52, dark);
    box(-.34, 1.63, .18, .86, .28, .28, '#c96b48');
    box(-.34, 1.09, .24, .85, .09, .33, dark);
    for (const x of [-.53, -.16]) {
      box(x, 1.51, .22, .09, .12, .09, cream);
      mesh.lathe(3.43 + x, 1.18, -2.55, [[0, .09], [.19, .12]], cream);
    }
    for (const x of [.3, .64]) mesh.lathe(3.43 + x, 1.09, -2.8, [[0, .14], [.42, .14], [.46, .11]], rug);
  }
}

function officeSpecialFurniture(mesh, level, place) {
  if (level === 4) place('prototype', () => {
    const x = 8.25, z = .65;
    mesh.box(x, .025, z, 1.20, .92, .92, '#776382');
    mesh.box(x, .95, z, 1.20, .12, .92, '#e2c8a9');
    mesh.box(x - .30, 1.07, z, .34, .27, .33, '#86b9aa');
    mesh.box(x - .30, 1.34, z, .25, .19, .23, '#cb9478');
    mesh.box(x + .26, 1.07, z, .44, .11, .26, '#414d5b');
    for (const dx of [.13, .39]) mesh.box(x + dx, 1.18, z, .09, .04, .09, '#e6b781');
  });
  if (level === 5) place('conference', () => {
    const x = 9.2, z = 2.2;
    mesh.box(x, .04, z, 1.35, .76, .64, '#4d6170');
    mesh.box(x, .80, z, 2.94, .12, .94, '#e1d9cb');
    for (const dx of [-.95, 0, .95]) for (const dz of [-.77, .77]) {
      mesh.box(x + dx, .04, z + dz, .10, .41, .10, '#4d6170');
      mesh.box(x + dx, .43, z + dz, .48, .12, .47, '#6d91a5');
      mesh.box(x + dx, .52, z + dz * 1.32, .48, .37, .08, '#52778a');
    }
    for (const dx of [-.85, .85]) mesh.box(x + dx, .93, z, .36, .035, .28, '#a9bec4');
  });
  if (level === 6) place('reception', () => {
    const x = 10.9, z = 3.25;
    mesh.lathe(x, .96, z + .4, [[0, .18], [.06, .18], [.18, .07], [.24, .04]], '#ecb459');
    mesh.box(x, .03, z, 2.55, .81, 1.22, '#58505e');
    mesh.box(x, .17, z + .62, 2.55, .55, .055, '#913e57');
    mesh.box(x, .84, z, 2.70, .12, 1.44, '#e9e5e3');
    rubyMark(mesh, x, .49, z + .66, .22);
    mesh.box(x + .78, .96, z, .38, .32, .14, '#4b596a');
  });
}

function room(variant, state, openWindow, tokenShop, prologue, closing, outcome) {
  const appear = (start, width) => prologue ? ease(clamp((prologue.furnishing - start) / width)) : 1;
  const mesh = new Mesh();
  const marketWalls = { city: '#c2d6cf', region: '#ded0b9', home: '#bfc9e1', world: '#abc7c1' };
  const off = closing !== null && closing > .18;
  const garage = state?.market === 'garage';
  const level = state?.level ?? 1;
  const theme = roomTheme(level, state?.room);
  const interior = theme ? { ...officeInteriors[level], ...theme } : officeInteriors[level];
  const wall = interior?.wall ?? (garage ? '#b7b8ab' : state?.office === 1 ? '#c3c4d6' :
    marketWalls[state?.market] ?? (variant === 'social' ? '#d0d5ec' : variant === 'lab' ? '#c8dedb' : '#cdd8ba'));
  const furniture = state?.deskCrew ? studioFurniture(level, state.upgraded, state.workstations) : [];
  const furnitureDelta = id => furnitureOffset(furniture, id, state?.furniture);
  const place = (id, paint) => mesh.translate(furnitureDelta(id), paint);
  const desksShown = state?.workstations ?? 4;
  const [extension, depthExtension] = studioRoomExtension(level);
  const width = 9.6 + extension, offset = extension / 2;
  const depth = 7.08 + depthExtension, zOffset = depthExtension / 2;
  mesh.box(offset, -.40, zOffset, width, .39, depth, interior?.edge ?? '#718577');
  mesh.box(offset, -.16, zOffset, width + .05, .115, depth + .04, interior?.trim ?? '#a6a887');
  mesh.box(offset, -.055, zOffset, width, .055, depth, interior?.floor ?? (garage ? '#a3a498' : '#e3b286'));
  const planks = level === 3 ? ['#c4aa87', '#ccb18b', '#bea17c', '#d0b99b', '#c3ab91']
    : ['#e7b888', '#eaba8c', '#e4b381', '#efc292', '#e1ae80'];
  if (garage) {
    mesh.box(0, .002, 0, 9.55, .013, 7, '#a8aaa1');
    for (const x of [-2.8, 0, 2.8]) mesh.box(x, .016, 0, .023, .003, 6.95, '#93978e');
    for (const z of [-1.75, 0, 1.75]) mesh.box(0, .016, z, 9.5, .003, .022, '#93978e');
    for (const x of [1.73, 4.12]) {
      mesh.face([[x - .095, .020, -3.18], [x - .13, .020, -.70], [x - .04, .020, 2.83],
        [x + .10, .020, 2.29], [x + .13, .020, -.35], [x + .10, .020, -3.18]], '#9da097');
      for (const [dx, z, length] of [[-.04, -2.35, 1.29], [.027, -1.20, .84], [-.027, .31, 1.48], [.043, 1.68, .68]]) {
        mesh.box(x + dx, .021, z, .066, .002, length, '#94998f');
      }
    }
    mesh.box(2.94, .023, -3.04, 3.50, .025, .24, '#8e948c');
    for (const x of [1.48, 4.36]) {
      mesh.box(x, .023, -1.99, .067, .009, 1.42, '#c4a452');
      mesh.box(x, .024, -1.28, .34, .01, .067, '#c4a452');
    }
  }
  for (let row = 0; !garage && !interior?.tile && row < Math.floor((depth - .08) / .35); row += 1) {
    const z = -3.4 + row * .35;
    for (let segment = -1; segment < Math.ceil(width / 2.34); segment += 1) {
      const left = Math.max(-4.75, -4.75 + segment * 2.34 + row % 3 * .79);
      const right = Math.min(4.75 + extension, -4.75 + (segment + 1) * 2.34 + row % 3 * .79 - .018);
      if (right <= left) continue;
      mesh.box((left + right) / 2, .001, z, right - left, .018, .332, (interior?.planks ?? planks)[(row * 3 + segment + 7) % planks.length]);
    }
  }

  if (interior?.tile) officeTileFloor(mesh, interior, -4.75, 4.75 + extension, -3.49, 3.49 + depthExtension);
  const sideWall = interior?.side ?? (garage ? '#c0c0b4' : '#f2e7cb');
  const windowFrame = interior?.frame ?? (garage ? '#768077' : '#f8ead2');
  mesh.box(offset, .015, -3.46, width, 3.38, .19, wall);
  if (openWindow) {
    for (const [left, right] of [[-3.375, -1.11], [.14, 3.435 + depthExtension]]) {
      mesh.box(-4.7, .015, (left + right) / 2, .20, 3.38, right - left, sideWall);
    }
    mesh.box(-4.7, .015, -.485, .20, 1.115, 1.25, sideWall);
    mesh.box(-4.7, 2.91, -.485, .20, .485, 1.25, sideWall);
  } else {
    mesh.box(-4.7, .015, .03 + zOffset, .20, 3.38, 6.81 + depthExtension, sideWall);
  }
  mesh.box(offset, 3.38, -3.46, width + .04, .095, .24, interior?.trim ?? (garage ? '#ced0c5' : '#e8e7d0'));
  mesh.box(-4.7, 3.38, zOffset, .24, .095, 7.04 + depthExtension, interior?.trim ?? (garage ? '#ced0c5' : '#fff0d8'));
  mesh.box(offset, .03, -3.33, width - .24, .15, .09, interior?.edge ?? (garage ? '#8e948a' : '#a1ac88'));
  mesh.box(-4.55, .03, .04 + zOffset, .09, .15, 6.69 + depthExtension, interior?.edge ?? (garage ? '#8e948a' : '#c6b58d'));
  // The software renderer paints the shell before its smaller fixtures.
  const floorFaces = mesh.faces.length;

  if (openWindow) {
    for (const z of [-1.73, .75]) {
      mesh.box(-4.55, 1.13, z, .085, 1.86, 1.18, '#9a9e85');
      mesh.box(-4.496, 1.22, z, .067, 1.67, 1.10, '#b8d7d4', true);
      if (!garage) mesh.box(-4.41, 1.78, z, .12, .075, 1.18, windowFrame);
    }
    mesh.box(-4.91, 1.23, -1.11, .78, 1.63, .03, '#a8c3bd', true);
    for (const y of [1.22, 2.86]) mesh.box(-4.91, y, -1.11, .83, .06, .07, windowFrame);
    mesh.box(-5.32, 1.22, -1.11, .07, 1.70, .07, windowFrame);
  } else {
    mesh.box(-4.55, 1.13, -.48, .085, 1.86, 3.75, '#9a9e85');
    const glass = closing === null ? '#b8d7d4' : ['#b8d7d4', '#d2bd8e', '#e4e6df', '#aec5a2'][Math.min(3, Math.floor(closing * 4))];
    mesh.box(-4.496, 1.22, -.48, .067, 1.67, 3.53, glass, true);
    if (!garage) mesh.box(-4.41, 1.78, -.48, .12, .075, 3.76, windowFrame);
  }
  for (let i = 0; !garage && i < 14; i += 1) {
    const height = .14 + ((i * 13 + 7) % 21) * .032;
    const z = -2.05 + i * .237;
    if (!openWindow || z < -1.23 || z > .24) mesh.box(-4.447, 1.27, z, .017, height, .19, ['#a7beb1', '#a8c8c0', '#99b5ae'][i % 3], true);
  }
  if (garage) garageWindowView(mesh, openWindow);
  for (const z of [-2.32, -1.11, .14, 1.36]) mesh.box(-4.41, 1.14, z, .10, 1.84, .078, windowFrame);
  for (const y of [1.12, 2.91]) mesh.box(-4.41, y, -.48, .12, .075, 3.76, windowFrame);
  mesh.box(-4.31, 1.08, -.48, .38, .09, 3.95, garage ? '#969c90' : '#e0c29b');


  if (closing !== null) passingSeasons(mesh, closing);
  const boardX = boardCenter(level, garage);
  mesh.reveal([boardX, .6, -3.2], appear(.13, .39), () => {
    mesh.box(boardX, 1.01, -3.28, 3.55, 1.96, .105, '#708574');
    mesh.box(boardX, 1.09, -3.208, 3.36, 1.78, .039, '#ece9ca');
    for (const x of [-1.15, -.25, .65, 1.27]) mesh.box(boardX + x, 1.22, -3.18, .017, 1.41, .015, '#cccfaa');
    for (let i = 0; i < 9; i += 1) {
      const x = boardX - 1.31 + i % 4 * .76 + (i % 3) * .14;
      const y = 1.29 + Math.floor(i / 4) * .44 + i % 2 * .18;
      mesh.box(x, y, -3.14, .35, .29, .039, ['#eac06d', '#a9b88c', '#f1a187'][i % 3]);
      mesh.box(x, y + .19, -3.114, .22, .022, .012, '#d6a177');
    }
    mesh.box(boardX, 1.08, -3.12, 3.64, .064, .19, '#9b9f82');
  });

  if (interior) officeWallFeatures(mesh, level, extension);

  if (garage) {
    for (const y of [.60, 1.24, 1.88, 2.52, 3.16]) {
      mesh.box(.20, y, -3.357, 9.10, .016, .012, '#9fa298');
      if (openWindow && y > 1.13 && y < 2.91) {
        mesh.box(-4.594, y, -2.22, .014, .016, 2.22, '#a3a599');
        mesh.box(-4.594, y, 1.75, .014, .016, 3.22, '#a3a599');
      } else mesh.box(-4.594, y, .03, .014, .016, 6.66, '#a3a599');
    }
    mesh.box(2.94, .04, -3.30, 3.65, 2.85, .12, '#656e67');
    for (let i = 0; i < 13; i += 1) {
      const y = .11 + i * .205;
      mesh.box(2.94, y, -3.21, 3.39, .185, .10, i % 2 ? '#909e98' : '#a6b0a7');
      mesh.box(2.94, y + .14, -3.148, 3.34, .018, .025, '#b7c1b6');
    }
    mesh.box(2.94, .46, -3.147, .34, .14, .035, '#4d5a56');
    for (const x of [2.83, 3.05]) mesh.box(x, .49, -3.109, .057, .065, .061, '#c6bca4');
    mesh.box(2.94, .504, -3.067, .28, .047, .057, '#b8af97');
    mesh.box(2.94, 2.82, -3.23, 3.78, .35, .29, '#646e68');
    mesh.box(2.94, 3.115, -3.065, 3.58, .040, .054, '#919b91');
    for (const x of [1.22, 4.65]) {
      mesh.box(x, .035, -3.10, .15, 2.92, .16, '#56615d');
      mesh.box(x, .07, -3.007, .071, .54, .031, '#555b49');
      for (let stripe = 0; stripe < 3; stripe += 1) {
        const y = .10 + stripe * .16;
        mesh.face([[x - .034, y, -2.985], [x + .034, y + .06, -2.985],
          [x + .034, y + .115, -2.985], [x - .034, y + .055, -2.985]], '#d4ac51');
      }
    }
    mesh.box(4.62, 1.16, -2.95, .18, .27, .12, '#555e57');
    mesh.box(4.62, 1.24, -2.878, .071, .09, .029, '#a67b4c');
    mesh.box(4.67, 1.42, -3.02, .047, 1.34, .035, '#747c72');
    mesh.box(-1.06, 3.12, -3.08, 1.86, .115, .18, '#59685d');
    mesh.box(-1.06, 3.11, -2.96, 1.65, .063, .083, '#f7e9ac', true);
    mesh.box(-2.87, 3.19, -3.22, 2.58, .030, .047, '#737e72');
    mesh.box(-4.545, 1.35, -2.82, .075, .87, .78, '#8e876f');
    for (const y of [1.47, 1.66, 1.85, 2.04]) {
      for (const z of [-3.08, -2.92, -2.76, -2.60]) mesh.box(-4.5, y, z, .016, .024, .027, '#686553');
    }
    mesh.box(-4.478, 1.53, -3.00, .043, .43, .057, '#7c6750');
    mesh.box(-4.472, 1.93, -3.00, .095, .081, .21, '#4e6059');
    mesh.box(-4.475, 1.50, -2.74, .041, .34, .051, '#c0c5ba');
    mesh.box(-4.470, 1.79, -2.74, .046, .075, .13, '#a5b0a7');
    mesh.box(-4.468, 1.53, -2.59, .044, .218, .063, '#ac6d4d');
    mesh.box(-4.468, 1.73, -2.59, .038, .24, .028, '#bac4b7');
    place('tools', () => {
      for (const x of [2.69, 4.17]) for (const z of [-3.02, -2.53]) mesh.box(x, .05, z, .10, .72, .1, '#646a61');
      mesh.box(3.43, .24, -2.78, 1.60, .081, .61, '#977c61');
      mesh.box(3.08, .321, -2.78, .60, .32, .45, '#a78156');
      mesh.box(3.08, .64, -2.78, .64, .046, .47, '#c6a371');
      mesh.box(3.87, .321, -2.80, .38, .20, .43, '#7b8b77');
      mesh.box(3.43, .74, -2.78, 1.80, .12, .76, '#998365');
      mesh.box(3.00, .86, -2.53, .41, .085, .33, '#854c3d');
      mesh.box(3.00, .945, -2.545, .31, .12, .30, '#985746');
      for (const z of [-2.64, -2.46]) mesh.box(3.00, 1.067, z, .25, .079, .097, '#737d76');
      mesh.box(3.00, .974, -2.32, .33, .031, .035, '#b1b8ab');
      mesh.box(3.79, .86, -2.87, .54, .24, .43, '#956345');
      mesh.box(3.79, 1.04, -2.87, .57, .059, .45, '#a96f4d');
      mesh.box(3.79, 1.10, -2.87, .19, .056, .064, '#4b554e');
    });
    place('desk0', () => {
      mesh.box(-1.85, .023, -1.40, 1.71, .022, .027, '#534c40');
      mesh.box(-2.70, .026, -1.19, .035, .022, .45, '#534c40');
      mesh.box(-2.71, .029, -.97, .35, .074, .15, '#cfab6b');
      for (const x of [-2.81, -2.71, -2.61]) mesh.box(x, .105, -.97, .047, .012, .05, '#443e32');
    });
  } else if (theme) {
    place('tools', () => roomEquipment(mesh, theme));
  } else place('tools', () => mesh.reveal([3.43, 0, -2.85], appear(.16, .43), () => {
    const rack = interior?.rack ?? (variant === 'studio' ? '#ad8059' : '#5a7774');
    mesh.box(3.43, .04, -2.91, 1.77, 2.62, .68, rack);
    for (let i = 0; i < 3; i += 1) {
      mesh.box(3.43, .20 + i * .77, -2.54, 1.54, .58, .08, '#5e756b');
      mesh.box(3.43, .11 + i * .77, -2.41, 1.68, .105, .29, rack);
      for (let j = 0; j < 5; j += 1) {
        const height = .28 + ((j * 7 + i) % 13) / 52;
        mesh.box(2.83 + j * .29, .23 + i * .77, -2.40, .20, height, .28, ['#edc279', '#d98e68', '#a9ae7e', '#e7dab3'][((i + j) % 4)]);
      }
    }
    mesh.box(3.43, 2.65, -2.89, 1.88, .10, .80, rack);
    plant(mesh, 3.89, 2.75, -2.86, .59);
    mesh.box(3.11, 2.75, -2.8, .53, .24, .40, '#dcc48d');
  }));

  {
    const seating = interior?.seating ?? (garage ? ['#686b5c', '#7b7f6d', '#93927b', '#858875']
      : variant === 'lab' ? ['#537e79', '#6b948b', '#80a69b', '#638880'] : variant === 'social' ? ['#6b7e9c', '#839bb5', '#97b0c5', '#8ba5c1'] : ['#be714d', '#d88b60', '#efa371', '#e29767']);
    place('laptop', () => mesh.reveal([-2.20, 0, 1.80], appear(.02, .38), () => {
      mesh.box(-2.20, .026, 1.80, 2.68, .021, 2.13, interior?.edge ?? (garage ? '#585e55' : '#d7c58e'));
      mesh.box(-2.20, .051, 1.80, 2.53, .021, 1.98, interior?.rug ?? (garage ? '#666d62' : '#ece1ab'));
      for (let i = 0; i < 7; i += 1) mesh.box(-2.20, .073, 1.06 + i * .245, 2.47, .006, .06, interior?.rug ?? (garage ? '#6d756a' : '#e6d7a1'));
    }));
    place('sofa', () => {
      mesh.box(-3.11, .12, 1.94, .80, .41, 2.00, seating[0]);
      mesh.box(-3.48, .22, 1.94, .19, .79, 2.06, seating[1]);
      for (const z of [1.48, 2.38]) mesh.box(-3.04, .46, z, .65, .19, .82, seating[2]);
      for (const z of [.99, 2.88]) mesh.box(-3.09, .42, z, .84, .40, .18, seating[3]);
      if (!garage) mesh.box(-3.17, .67, 2.49, .29, .28, .38, '#ebc773');
    });
    place('laptop', () => mesh.reveal([-1.75, 0, 2.13], appear(.11, .4), () => {
      if (garage) {
        mesh.lathe(-1.75, .077, 2.13, [[0, .34], [.04, .37], [.49, .37], [.52, .34]], '#65766f', 14);
        for (const y of [.15, .41]) mesh.lathe(-1.75, y, 2.13, [[0, .376], [.045, .376]], '#485d56', 14);
        mesh.lathe(-1.75, .577, 2.13, [[0, .40], [.048, .40]], '#9a8063', 16);
      } else {
        mesh.lathe(-1.75, .08, 2.13, [[0, .19], [.48, .12]], '#98744e', 14);
        mesh.lathe(-1.75, .53, 2.13, [[0, .43], [.095, .43]], '#ad8560', 18);
      }
      mesh.lathe(-1.92, .63, 2.27, [[0, .07], [.13, .084]], '#f5e1bc');
    }));
  }
  for (const [i, [x, z, size]] of [[-4.12, 2.78, 1.34], [4.31, -1.98, 1.15]].entries()) {
    place(`plant${i}`, () => mesh.reveal([x, 0, z], appear(.31, .46), () => plant(mesh, x, .03, z, size)));
  }

  for (const [i, [x, z]] of desks.slice(0, Math.min(2, desksShown)).entries()) {
    place(`desk${i}`, () => mesh.reveal([x, 0, z], appear(i * .08, .37), () =>
      workstation(mesh, x, z, variant, true, appear(.32 + i * .10, .35), off, outcome, garage, interior)));
  }
  if (!garage || state?.deskCrew) place('laptop', () => mesh.reveal([-1.70, .625, 2.05], appear(.39, .38), () => {
    const pendingEvent = state?.phase === 'event';
    mesh.box(-1.70, .625, 2.05, .46, .035, .30, '#424e51');
    mesh.box(-1.70, .65, 1.92, .46, .27, .07, '#424e51');
    mesh.box(-1.70, .68, 1.96, .40, .20, .018, off ? '#383d39' : pendingEvent ? '#ff5553' : '#8bb5b0', !off);
  }));
  if (level >= 2) {
    place('cabinet', () => {
      mesh.box(5.40, .05, -2.78, .78, 1.08, .79, interior?.rack ?? '#637f78');
      plant(mesh, 5.40, 1.13, -2.78, .85);
    });
    if (!interior) {
      mesh.box(5.12, 2.18, -3.28, 1.38, .65, .07, '#728e85');
      mesh.box(5.12, 2.22, -3.23, 1.30, .56, .035, '#e0e9d6');
      for (let i = 0; i < 4; i += 1) mesh.box(4.72 + .26 * i, 2.30, -3.20, .13, .11 + i * .07, .025, '#96ad9b');
    }
  }
  if (level >= 3) {
    place('studioRug', () => mesh.box(6.70, .025, .68, 2.76, .031, 2.56, interior?.rug ?? '#b0c7bc'));
    if (!interior) {
      mesh.box(6.79, 1.26, -3.28, 1.72, 1.6, .08, '#6d8c85');
      mesh.box(6.79, 1.31, -3.23, 1.57, 1.49, .04, '#cfe8e4');
      mesh.box(6.79, 1.31, -3.20, .055, 1.49, .04, '#6d8c85');
    }
    for (let seat = 3; seat < desksShown; seat += 1) {
      place(`desk${seat}`, () => {
        workstation(mesh, ...desks[seat], variant, seat === 3, 1, off, null, false, interior);
        chair(mesh, ...seats[seat], interior);
      });
    }
  }
  for (const [i, [x, z]] of seats.slice(0, Math.min(2, desksShown)).entries()) {
    place(`desk${i}`, () => mesh.reveal([x, 0, z], appear(.19 + i * .10, .34), () => chair(mesh, x, z, interior)));
  }
  if (state?.level >= 2 && desksShown >= 3) {
    place('desk2', () => {
      workstation(mesh, ...desks[2], variant, false, 1, off, null, false, interior);
      chair(mesh, ...seats[2], interior);
    });
  } else {
    for (const [i, [x, z, shade]] of [[3.46, 2.03, '#c89065'], [4.06, 2.39, '#d39a71']].entries()) {
      place(`box${i}`, () => mesh.reveal([x, 0, z], appear(.37, .44), () => {
        if (garage && i === 0) { garageSpareWheel(mesh, x, z); return; }
        mesh.box(x, .026, z, .78, .54, .66, shade);
        mesh.box(x, .55, z, .81, .061, .7, '#deac80');
        mesh.box(x + .13, .17, z + .338, .29, .145, .01, '#ead3a5');
      }));
    }
  }
  if (interior) officeSpecialFurniture(mesh, level, place);
  if (!tokenShop && (state?.upgraded || variant !== 'studio')) place('server', () => {
    const [x, z, width, depth] = state?.deskCrew ? studioServer : [3.46, -.99, .75, .62];
    const front = z + depth / 2;
    mesh.box(x, .06, z, width, .98, depth, variant === 'lab' ? '#bfc6b5' : '#55776d');
    for (let i = 0; i < 4; i += 1) {
      mesh.box(x, .19 + i * .17, front + .015, .56, .11, .05, '#3e5b5c');
      mesh.box(x + .20, .22 + i * .17, front + .048, .044, .036, .019, '#d6d880', true);
    }
  });
  if (!tokenShop && variant === 'social') {
    mesh.box(4.01, .06, -.02, .87, 1.65, .55, '#606e87');
    for (let i = 0; i < 6; i += 1) {
      mesh.box(4.01, .24 + i * .224, .272, .68, .14, .019, '#40576a');
      mesh.box(4.24, .28 + i * .224, .287, .10, .032, .011, i % 2 ? '#f0ce84' : '#aac9a5', true);
    }
  }
  if (state?.branch) {
    mesh.box(2.18, .03, -3.23, .075, 2.26, .07, '#ba9567');
    mesh.box(2.54, 1.66, -3.21, .70, .52, .035, '#f4e7c7');
    mesh.box(2.54, 1.66, -3.18, .70, .24, .021, '#bd6e64');
  }
  if (!tokenShop && !state?.deskCrew && state?.equipment) {
    mesh.box(2.78, .03, -1.50, .86, .61, .53, '#708779');
    mesh.box(2.78, .65, -1.50, .52, .28, .31, state.equipment.id === 'bench' ? '#83aab0' : '#bb9c65');
    mesh.box(2.89, .76, -1.334, .07, .043, .023,
      state.equipment.ready <= state.index ? '#99d4a1' : '#ecbc78', true);
  }
  let shopAnchor = stations.shop.anchor;
  if (state?.deskCrew) {
    const [x, y, z] = place('safe', () => investmentSafe(mesh));
    const [dx, dz] = furnitureDelta('safe');
    shopAnchor = [x + dx, y, z + dz];
  }
  if (tokenShop) mesh.reveal([2.78, 0, -1.53], appear(.48, .39), () => { shopAnchor = tokenServer(mesh, variant); });
  return { mesh, shopAnchor, floorFaces };
}

const propActions = {
  arcade: ['Играть в автомат', 2.55], coffee: ['Налить кофе', 2], music: ['Сыграть мелодию', 1.9],
  garden: ['Полить сад', 2.6], book: ['Почитать', 2.7], workshop: ['Собрать макет', 1.5],
  prototype: ['Запустить прототип', 1.55], conference: ['Показать план', 1.25], reception: ['Позвонить в звонок', 1.4],
  plant: ['Полить растение', 1.55], cabinet: ['Полить растение', 2], server: ['Проверить сервер', 1.05],
  sofa: ['Отдохнуть', 1.05], box0: ['Проверить колесо', .8], box1: ['Заглянуть в коробку', .8],
  studioRug: ['Сделать разминку', .04],
};

export function officeProps(state) {
  const { level, upgraded, workstations, room, furniture } = state;
  const tools = roomTheme(level, room)?.kind ?? (level === 1 ? 'workshop' : 'book');
  return studioFurniture(level, upgraded, workstations).flatMap(({ id, bounds }) => {
    const kind = id === 'tools' ? tools : id.startsWith('plant') ? 'plant' : id;
    if (!propActions[kind]) return [];
    const [label, height] = propActions[kind];
    const [x, z] = furniture?.[id] ?? bounds;
    return [{ id, kind, label, height, x, z, width: bounds[2], depth: bounds[3] }];
  });
}

function propPose(director, { kind, prop, progress: t }) {
  const pose = { ...director };
  const strength = Math.sin(Math.PI * t);
  const beat = Math.sin(t * Math.PI * 16);
  if (kind === 'coffee') {
    const sip = Math.sin(Math.PI * clamp((t - .36) / .6));
    pose.carrying = t > .32 && t < .96 ? 'coffee' : false;
    pose.armLift = .17 * strength + .43 * sip;
    pose.facing += 2.6 * sip;
    pose.reaching = .33 * strength;
  } else if (kind === 'music') {
    pose.playing = true;
    pose.typing = beat;
    pose.reaching = .49 * Math.min(1, strength * 5);
    pose.armLift = .35 * Math.min(1, strength * 5);
    pose.pitch = .045 * beat;
  } else if (['plant', 'garden', 'cabinet'].includes(kind)) {
    pose.carrying = 'watering';
    pose.armLift = strength * .43;
    pose.pitch = .11 * strength;
  } else if (kind === 'book') {
    pose.carrying = 'book';
    pose.facing += 2.5 * strength;
    pose.pitch = .12 * strength;
  } else if (kind === 'sofa') {
    const sit = ease(clamp(strength * 2.5));
    pose.position = [prop.x + .12, prop.z - .3].map((axis, i) => director.position[i] + (axis - director.position[i]) * sit);
    pose.facing = turnToward(director.facing, Math.PI / 2, sit);
    pose.sitting = sit > .5;
    pose.elevation = -.1 * sit;
    pose.pitch = -.18 * strength;
  } else if (kind === 'studioRug') {
    pose.elevation = Math.abs(Math.sin(t * Math.PI * 3)) * .42;
    pose.stride = beat;
    pose.armLift = pose.elevation;
  } else {
    pose.pitch = .18 * strength;
    pose.reaching = .48 * strength;
    pose.armLift = (.22 + beat * .11) * strength;
  }
  return pose;
}

function propAnimation(mesh, { prop, progress: t }) {
  const { kind, x, z, height, depth } = prop;
  const rise = Math.sin(Math.PI * t);
  if (kind === 'music') {
    const note = [0, 2, 4, 7, 5, 4, 2, 0][Math.min(7, Math.floor(t * 8))];
    mesh.box(x + (note - 4) * .1, 1.18, z + .24, .093, .045, .34, '#ffbe49', true);
    for (let i = 0; i < 3; i++) {
      const age = (t * 3 + i / 3) % 1;
      const nx = x + (i - 1) * .46 + .12 * Math.sin(age * 5);
      mesh.box(nx, 1.75 + age, z, .15, .1, .1, '#ffe598', true);
      mesh.box(nx + .06, 1.8 + age, z, .035, .24, .04, '#ffe598', true);
    }
  } else if (kind === 'coffee') {
    if (t < .32) mesh.box(x - .53, 1.35, z + .22, .04, .19, .04, '#673d27');
    for (let i = 0; i < 4; i++) {
      const age = (t * 3 + i / 4) % 1;
      mesh.box(x - .45 + Math.sin(age * 6) * .08, 1.95 + age * .55, z, .065, .085, .065, '#fffae4', true);
    }
  } else if (['plant', 'garden', 'cabinet'].includes(kind)) {
    for (let i = 0; i < 8; i++) {
      const fall = (t * 6 + i / 8) % 1;
      mesh.box(x + .22 - i * .05, 1.42 - fall * .67, z + depth / 2 - fall * .24, .04, .085, .04, '#63bbdf', true);
    }
  } else if (kind === 'conference') {
    for (let i = 0; i < 6; i++) mesh.box(x - .66 + i * .26, .93, z, .19, (.25 + i * .15) * rise, .21, i % 2 ? '#f5bc63' : '#479787');
  } else if (kind === 'server') {
    for (let i = 0; i < 4; i++) mesh.box(x - .08, .22 + i * .17, z + .36, .34 * ((t * 3 + i / 4) % 1), .05, .02, '#83f5a1', true);
  } else if (kind === 'reception') {
    for (let i = -1; i <= 1; i++) mesh.box(x + i * .32 * rise, 1.32 + .2 * rise, z + .4, .055, .15, .055, '#ffd568', true);
  } else if (['prototype', 'workshop', 'box0', 'box1'].includes(kind)) {
    const y = height + .6 * rise;
    mesh.box(x, y, z, .36, .17, .24, '#4b8279');
    for (const side of [-1, 1]) mesh.box(x + side * .27, y + Math.sin(t * 38) * .1, z, .23, .06, .31, '#efb75f');
  }
}

function roomPeople(director, state, poses, prologue, activity) {
  const mesh = new Mesh();
  const staffA = { skin: '#bd815e', shirt: '#678f88', hair: '#392e29' };
  const staffB = { skin: '#e4a77b', shirt: '#bd7864', hair: '#764e36' };
  const fallback = [staffA, staffB, staffA, { skin: '#b77f63', shirt: '#718397', hair: '#402e25' }, staffB, staffA];
  const looks = fallback.map((look, seat) => {
    const worker = state?.deskCrew?.[seat];
    return worker?.look ? { ...worker.look, hairstyle: worker.look.hairstyle ?? crewHairstyles[worker.id] } : look;
  });
  const models = [looks[0], looks[1], director, ...looks.slice(2)];
  const phase = activity?.progress ?? 0;
  const lift = activity?.kind === 'flower' ? .13 * ease(clamp((phase - .42) * 5)) : 0;
  const reveal = (start, width) => prologue ? ease(clamp((prologue.furnishing - start) / width)) : 1;
  mesh.reveal([-4.17, 1.17, .86], reveal(.23, .36), () => {
    if (state?.deskCrew) windowsillFlower(mesh, -4.17, 1.17, .86, state.flowerStage, lift);
    else plant(mesh, -4.17, 1.17, .86, .54);
  });
  for (const [i, skin] of models.entries()) {
    if (i === 3 && !(state?.level >= 2 && (state.workstations ?? 4) >= 3)) continue;
    if (i === 4 && state?.level < 3) continue;
    const pose = poses[i];
    if (!pose || pose.hidden) continue;
    const [x, z] = pose.position;
    mesh.reveal([x, 0, z], i < 2 ? reveal(.63 + i * .10, .25) : 1, () =>
      person(mesh, x, .025 + (pose.elevation ?? 0), z, skin, pose));
  }
  if (activity?.prop) propAnimation(mesh, activity);
  if (activity?.kind === 'flower' && phase > .34 && phase < .77) {
    for (let drop = 0; drop < 6; drop += 1) {
      const fall = (phase * 11 + drop / 6) % 1;
      mesh.box(-3.98 - fall * .155, 1.54 - fall * .32, .82 + (drop % 3) * .04, .023, .06, .021, '#87cfdc', true);
    }
  }
  return mesh;
}

const vertexSource = `attribute vec3 p; attribute vec3 c; varying vec3 paint;
uniform vec2 size; uniform vec2 center; uniform float zoom;
void main() {
  vec2 projected = vec2(dot(p, vec3(.83,0.,-.56)), dot(p, vec3(-.29,.854,-.43)));
  vec2 clip = (projected * zoom + center) * 2. / size;
  gl_Position = vec4(clip, -dot(p, vec3(.478,.515,.709)) / 22., 1.);
  paint = c;
}`;
const fragmentSource = `precision mediump float; varying vec3 paint; uniform float opacity;
void main() { gl_FragColor = vec4(paint * opacity, opacity); }`;

function webgl(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const scale = gl.getUniformLocation(program, 'zoom');
  const dimensions = gl.getUniformLocation(program, 'size');
  const origin = gl.getUniformLocation(program, 'center');
  const opacity = gl.getUniformLocation(program, 'opacity');
  const attributes = [['p', 0], ['c', 12]].map(([name, offset]) => {
    const index = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(index);
    return [index, offset];
  });
  const layers = [];
  const layerAt = slot => layers[slot] ??= { buffer: gl.createBuffer(), data: new Float32Array(0) };
  function renderLayer(layer, faces, cache) {
    if (!faces?.length) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, layer.buffer);
    for (const [index, offset] of attributes) gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 24, offset);
    if (!cache || layer.faces !== faces) {
      const count = faces.reduce((sum, face) => sum + (face.points.length - 2) * 18, 0);
      if (layer.data.length < count) {
        layer.data = new Float32Array(2 ** Math.ceil(Math.log2(count)));
        gl.bufferData(gl.ARRAY_BUFFER, layer.data.byteLength, cache ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      }
      let offset = 0;
      for (const { points, color: [r, g, b] } of faces) {
        for (let i = 1; i < points.length - 1; i += 1) {
          for (let vertex = 0; vertex < 3; vertex += 1) {
            const [x, y, z] = points[vertex === 0 ? 0 : i + vertex - 1];
            layer.data[offset++] = x;
            layer.data[offset++] = y;
            layer.data[offset++] = z;
            layer.data[offset++] = r;
            layer.data[offset++] = g;
            layer.data[offset++] = b;
          }
        }
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, layer.data.subarray(0, count));
      layer.vertices = count / 6;
      layer.faces = cache ? faces : undefined;
    }
    gl.drawArrays(gl.TRIANGLES, 0, layer.vertices);
  }
  return (faces, width, height, zoom, center, ratio, floorFaces, moving, layer = {}) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(layer.append ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(opacity, layer.opacity ?? 1);
    gl.uniform2f(dimensions, width, height);
    gl.uniform2f(origin, center[0], center[1]);
    gl.uniform1f(scale, zoom);
    renderLayer(layerAt(layer.slot ?? 0), faces, true);
    renderLayer(layerAt(1), moving, false);
  };
}

function software(canvas) {
  const output = canvas.getContext('2d');
  if (!output) return () => {};
  const sheet = document.createElement('canvas');
  return (faces, width, height, zoom, center, ratio, floorFaces, moving = [], layer = {}) => {
    const translucent = layer.opacity < 1;
    if (translucent && (sheet.width !== canvas.width || sheet.height !== canvas.height)) {
      sheet.width = canvas.width;
      sheet.height = canvas.height;
    }
    const ctx = translucent ? sheet.getContext('2d') : output;
    output.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!layer.append) output.clearRect(0, 0, width, height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (translucent) ctx.clearRect(0, 0, width, height);
    const sorted = [...faces, ...moving].flatMap((face, i) => dot(face.normal, Z) > 0 ? [{
      ...face, floor: i < floorFaces,
      depth: i < floorFaces ? i : face.points.reduce((sum, point) => sum + dot(point, Z) / face.points.length, 0),
    }] : []).sort((a, b) => Number(b.floor) - Number(a.floor) || a.depth - b.depth);
    for (const face of sorted) {
      ctx.beginPath();
      for (const point of face.points) {
        ctx.lineTo(width / 2 + center[0] + dot(point, X) * zoom, height / 2 - center[1] - dot(point, Y) * zoom);
      }
      ctx.closePath();
      ctx.fillStyle = `rgb(${face.color.map(value => Math.round(value * 255)).join(' ')})`;
      ctx.fill();
    }
    if (translucent) {
      output.globalAlpha = layer.opacity;
      output.drawImage(sheet, 0, 0, width, height);
      output.globalAlpha = 1;
    }
  };
}

export function makeHeroPreview(canvas) {
  const paint = webgl(canvas) ?? software(canvas);
  return (hero, pose = {}) => {
    const { width, height } = canvas;
    const mesh = new Mesh();
    person(mesh, 0, 0, 0, hero, { facing: .40, ...pose });
    const zoom = Math.min(width, height) * .48;
    paint(mesh.faces, width, height, zoom, [0, -zoom * .80], 1, 0);
  };
}

const bedMotionTime = 1580;

function bedMotion(mesh, director, morning, time) {
  const t = clamp(morning ? 1 - (time - 120) / bedMotionTime : time / bedMotionTime);
  const phase = (start, end) => ease(clamp((t - start) / (end - start)));
  const turn = phase(0, .18), sit = phase(.15, .41), feet = phase(.39, .62);
  const swivel = phase(.59, .82), settle = phase(.7, 1);
  const brace = Math.sin(Math.PI * phase(.18, .96));
  const hipX = -.45 - .48 * sit - .67 * swivel;
  const hipZ = 1.13 - .63 * turn - .61 * swivel;
  const hipY = .845 + .085 * sit + .10 * feet + .055 * brace;
  const quarter = Math.PI / 2;
  person(mesh, hipX, hipY, hipZ, director, {
    facing: quarter * turn * (1 - swivel),
    pitch: .16 * Math.sin(Math.PI * sit) - .16 * brace - 1.41 * settle,
    reaching: -.15 * brace, armLift: .08 * brace,
    bedPose: { thigh: quarter * sit + .32 * Math.sin(Math.PI * feet), shin: quarter * feet, rest: settle },
  });
  return [hipX, hipY + 1.23, hipZ];
}

function bedroomDoor(mesh, amount) {
  const panel = new Mesh();
  panel.box(-.57, .025, 0, 1.14, 2.31, .08, '#9b765b');
  for (const y of [.23, 1.29]) panel.box(-.57, y, .045, .86, .83, .025, '#b48d6b');
  panel.box(-1.01, .95, .065, .085, .18, .05, '#78543e');
  panel.box(-.95, 1.04, .115, .18, .046, .075, '#ddc18d');
  const angle = amount * Math.PI * .5;
  const rotate = ([x, y, z]) => [x * Math.cos(angle) - z * Math.sin(angle), y, x * Math.sin(angle) + z * Math.cos(angle)];
  for (const face of panel.faces) {
    const points = face.points.map(point => {
      const [x, y, z] = rotate(point);
      return [4.20 + x, y, -3.2 + z];
    });
    mesh.faces.push({ points, normal: rotate(face.normal), color: face.color });
  }
}

function introBedroom(director, scene, time) {
  const morning = scene !== 'bed';
  const atDesk = scene === 'savings';
  const leaving = scene === 'depart';
  const drawer = atDesk ? ease(clamp((time - 1050) / 420)) * (1 - ease(clamp((time - 1920) / 420))) : 0;
  const door = leaving ? ease(clamp((time - 810) / 390)) * (1 - ease(clamp((time - 1940) / 420))) : 0;
  const mesh = new Mesh();
  mesh.box(0, -.26, 0, 8.6, .26, 6.4, morning ? '#d2ab89' : '#69798a');
  mesh.box(3.63, -.14, -3.84, 1.30, .14, 1.30, '#bba88f');
  const floorFaces = mesh.faces.length;
  const wall = morning ? '#cbd3bc' : '#4f6173';
  mesh.box(-.66, 0, -3.2, 7.28, 3.2, .14, wall);
  mesh.box(3.63, 2.39, -3.2, 1.32, .81, .14, wall);
  if (door > 0) {
    mesh.box(3.63, 0, -4.54, 1.32, 2.39, .10, '#8e897b');
    mesh.box(3.01, 0, -3.86, .08, 2.39, 1.32, '#a59f8b');
  }
  bedroomDoor(mesh, door);
  for (const x of [3.01, 4.25]) mesh.box(x, 0, -3.12, .09, 2.45, .12, '#a98d71');
  mesh.box(3.63, 2.34, -3.12, 1.33, .10, .12, '#a98d71');
  mesh.box(-4.3, 0, 0, .14, 3.2, 6.4, morning ? '#ddd4bd' : '#66788a');
  mesh.box(-4.20, 1.24, -.82, .05, 1.55, 2.70, '#435568');
  mesh.box(-4.16, 1.35, -.82, .04, 1.31, 2.48, morning ? '#c6e0d9' : '#273a57', true);
  mesh.box(-4.12, 1.29, -.82, .12, 1.46, .06, '#c6c3a9');
  if (!morning) mesh.box(-4.13, 2.13, -1.31, .035, .29, .30, '#f3e5b7', true);
  mesh.box(-1.6, .02, .10, 2.6, .04, 4.2, morning ? '#d9c997' : '#7b879b');
  mesh.box(-1.6, .14, .02, 1.54, .41, 2.96, '#9a745b');
  mesh.box(-1.6, .55, .02, 1.52, .17, 2.92, '#e1deca');
  mesh.box(-1.6, .15, -1.47, 1.71, .98, .14, '#9a745b');
  mesh.box(-1.6, .72, -1.07, 1.12, .15, .55, morning ? '#f0e9ce' : '#c9cbd7');
  mesh.box(-1.6, .72, .42, 1.55, .095, 2.01, morning ? '#869e82' : '#688594');
  mesh.box(-2.87, .04, -.95, .63, .73, .65, '#9a745b');
  mesh.box(-2.87, .78, -.95, .06, .53, .06, '#66736a');
  mesh.lathe(-2.87, 1.14, -.95, [[0, .26], [.24, .12]], '#ead2a4', 10);
  workstation(mesh, 2.18, -1.99, 'studio', false, 1, !morning);
  chair(mesh, 2.18, -1.03);
  mesh.box(2.78, .54, -1.98, .58, .38, .78, '#89694f');
  const drawerZ = -1.65 + drawer * .48;
  mesh.box(2.78, .73, drawerZ - .17, .50, .045, .36, '#ba956c');
  mesh.box(2.78, .72, drawerZ + .06, .53, .21, .078, '#ae825d');
  mesh.box(2.78, .82, drawerZ + .117, .17, .034, .043, '#ead2a4');
  const hasSavings = leaving || (atDesk && time >= 1760);
  if (drawer > .3 && !hasSavings) {
    mesh.box(2.78, .78, drawerZ - .08, .30, .055, .18, '#e0b778');
    mesh.box(2.79, .835, drawerZ - .11, .16, .01, .10, '#9ab686');
  }
  if (atDesk) {
    const across = ease(clamp(time / 760)), approach = ease(clamp((time - 740) / 380));
    const x = -.45 + 3.23 * across;
    const z = 1.13 - .63 * across - 1.22 * approach;
    const acrossFacing = Math.atan2(3.23, -.63);
    const facing = acrossFacing * ease(clamp(time / 200)) +
      (Math.PI - acrossFacing) * ease(clamp((time - 580) / 260));
    person(mesh, x, .025, z, director, {
      facing, stride: Math.sin(time / 48) * .68 * ease(clamp(time / 160)) * (1 - approach),
      reaching: hasSavings ? 0 : drawer * .37,
      carrying: hasSavings && 'savings',
    });
    return { mesh, floorFaces };
  }
  if (leaving) {
    const across = ease(clamp(time / 340));
    const approach = ease(clamp((time - 280) / 580));
    const exit = ease(clamp((time - 1120) / 800));
    const walking = Math.sin(Math.PI * across) + Math.sin(Math.PI * approach) + Math.sin(Math.PI * exit);
    if (time < 2360) person(mesh, 2.78 + .85 * across, .025, -.72 - 1.92 * approach - 1.43 * exit, director, {
      facing: Math.PI - Math.PI / 2 * Math.sin(Math.PI * across),
      stride: Math.sin(time / 53) * .63 * walking, carrying: 'savings',
      reaching: .32 * Math.sin(Math.PI * clamp((time - 670) / 520)),
    });
    return { mesh, floorFaces };
  }
  const head = bedMotion(mesh, director, morning, time);
  return { mesh, floorFaces, head };
}

const dreamCrew = [
  { skin: '#bd815e', shirt: '#678f88', hair: '#392e29' },
  { skin: '#e4a77b', shirt: '#bd7864', hair: '#764e36' },
  { skin: '#a96f58', shirt: '#7792a5', hair: '#362d2b' },
  { skin: '#dca48b', shirt: '#b79364', hair: '#574431' },
];

function introDream(director, time) {
  const mesh = new Mesh();
  mesh.box(0, -.35, 0, 21.7, .35, 12.9, '#bda487');
  for (let row = 0; row < 17; row += 1) {
    mesh.box(0, 0, -6.11 + row * .76, 21.6, .02, .745, row % 2 ? '#dbba96' : '#e5c4a0');
  }
  const floorFaces = mesh.faces.length;
  mesh.box(0, 0, -6.44, 21.7, 3.8, .18, '#b6c8b7');
  mesh.box(-10.83, 0, 0, .18, 3.8, 12.9, '#dbe4c8');
  for (let i = 0; i < 7; i += 1) {
    const z = -5.3 + i * 1.65;
    mesh.box(-10.72, 1.12, z, .08, 2.3, 1.54, '#f1ead6');
    mesh.box(-10.66, 1.27, z, .05, 1.99, 1.35, '#a0cbcb', true);
  }
  mesh.box(6.7, 1.02, -6.29, 6.42, 2.55, .18, '#486962');
  mesh.box(6.7, 1.20, -6.18, 6.10, 2.18, .07, '#8dbec2', true);
  for (const [i, x] of [4.8, 6.05, 8.25].entries()) {
    mesh.box(x, 1.81 + i % 2 * .63, -6.13, 1.28, .31, .04, '#779c6b', true);
    mesh.box(x, 1.51 + i % 2 * .63, -6.13, .69, .31, .04, '#d8b484', true);
  }
  const parcel = (time / 1500) % 1;
  mesh.box(4.4 + parcel * 4.35, 2.59 + Math.sin(parcel * Math.PI) * .45, -6.09, .27, .16, .04, '#fff0bd', true);
  for (const [row, z] of [-4.3, -.56, 3.39].entries()) {
    for (const [column, x] of [-8.7, -6.21, -3.72, -1.23].entries()) {
      const palette = dreamCrew[(row + column) % dreamCrew.length];
      workstation(mesh, x, z, 'studio', column % 2 === 0);
      chair(mesh, x, z + .92);
      person(mesh, x, .025, z + .92, palette, { facing: Math.PI, sitting: true, typing: Math.sin(time / 95 + row + column) });
    }
  }
  mesh.box(6.65, .025, 1.54, 6.55, .033, 6.05, '#a7c5ad');
  mesh.box(6.65, .03, 1.52, 4.4, 1.02, 1.52, '#946c51');
  mesh.box(6.65, 1.04, 1.52, 4.85, .14, 1.95, '#bd946e');
  for (const [i, x] of [5.06, 6.66, 8.26].entries()) {
    chair(mesh, x, 3.02);
    person(mesh, x, .025, 3.02, dreamCrew[i], { sitting: true, facing: Math.PI, talking: Math.sin(time / 420 + i) > .3 });
    mesh.box(x, 1.20, 1.80, .55, .03, .44, '#f3edc6');
  }
  for (const [i, z] of [-3.21, 1.60, 5.35].entries()) {
    const wave = time / 665 + i * 1.6;
    person(mesh, 1.4 + Math.sin(wave) * 1.69, .025, z, dreamCrew[(i + 1) % dreamCrew.length],
      { facing: Math.sign(Math.cos(wave)) * Math.PI / 2, stride: Math.sin(time / 105 + i) * .68, carrying: i === 1 });
  }
  person(mesh, 6.67, .025, -3.93, director, { facing: .25, talking: Math.sin(time / 330) > .3 });
  for (const [x, z] of [[-9.83, 4.6], [9.62, -3.8], [9.78, 4.98]]) plant(mesh, x, .035, z, 1.65);
  return { mesh, floorFaces };
}

function headquartersOverview(director, company) {
  const mesh = new Mesh();
  const interior = officeInteriors[6];
  const columns = 10, rows = Math.ceil(company.length / columns);
  const width = 27.2, depth = rows * 3.35 + 2.4;
  mesh.box(0, -.35, 0, width, .35, depth, interior.edge);
  officeTileFloor(mesh, interior, -width / 2, width / 2, -depth / 2, depth / 2);
  const floorFaces = mesh.faces.length;
  mesh.box(0, .02, -depth / 2, width, 3.45, .2, interior.wall);
  mesh.box(-width / 2, .02, 0, .2, 3.45, depth, interior.side);
  for (let z = -depth / 2 + 1.6; z < depth / 2 - .8; z += 2.35) {
    mesh.box(-width / 2 + .13, .43, z, .085, 2.70, 1.95, interior.frame);
    mesh.box(-width / 2 + .19, 1.20, z, .05, 1.79, 1.72, '#9cc4c4', true);
  }
  const screenZ = -depth / 2 + .16;
  mesh.box(0, 1.03, screenZ, 5.7, 2.28, .12, '#5d354c');
  for (const [index, height] of [.6, .95, .82, 1.26, 1.48].entries()) {
    mesh.box(-.5 + index * .62, 1.31, screenZ + .09, .40, height, .025, '#eab9c5');
  }
  rubyMark(mesh, -2.0, 2.17, screenZ + .095, .58);
  company.forEach((worker, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    const x = (column - (columns - 1) / 2) * 2.48;
    const z = -depth / 2 + 2.35 + row * 3.35;
    const appearance = worker.look ? { ...worker.look, hairstyle: worker.look.hairstyle ?? crewHairstyles[worker.id] } : dreamCrew[index % dreamCrew.length];
    workstation(mesh, x, z, 'studio', column % 2 === 0, 1, false, null, false, interior);
    chair(mesh, x, z + .92, interior);
    person(mesh, x, .025, z + .92, appearance, { facing: Math.PI, sitting: true });
  });
  person(mesh, 0, .025, depth / 2 - .6, director, { facing: Math.PI });
  return { mesh, floorFaces };
}

const reactions = {
  music: ['О, это в главное меню!', 'Ещё раз припев!', 'Так и хочется подпевать.'],
  coffee: ['Мне тоже, без сахара!', 'А молоко ещё есть?', 'По запаху уже проснулся.'],
  arcade: ['Ну как, побили рекорд?', 'Я следующий!', 'У меня на третьей паре всё путается.'],
  victory: ['Все пары! Вот это память!', 'А теперь на время?', 'У нас новый чемпион!'],
  garden: ['Скоро тут будут джунгли!', 'Тут бы ещё гамак.'],
  plant: ['Смотри, новый листок!', 'Ему бы поближе к окну.'],
  book: ['Оставь закладку, я потом дочитаю.', 'А там есть глава про дедлайны?'],
  workshop: ['Держать или уже отпускать?', 'Винтики в верхнем ящике!'],
  prototype: ['Оно летает!', 'Можно мне потестировать?'],
  conference: ['А можно слайд назад?', 'Вот теперь понятно!'],
  reception: ['К нам кто-то пришёл?', 'Это моя доставка?'],
  server: ['Только не перезагружай!', 'Потише стал, слышите?'],
  sofa: ['Подушку подать?', 'Тоже хочу пять минут тишины.'],
  studioRug: ['Раз, два, три!', 'Мне тоже пора размяться.'],
  box0: ['Кажется, пора подкачать.', 'А где второе?'],
  box1: ['Там мой старый джойстик!', 'Так вот где все кабели!'],
  'window-view': ['Как там погода?', 'Оставь открытым, душно.'],
  lift: ['Привет! Мы тут!', 'Как дела на других этажах?'],
};

const floorHeight = 8.3;
const liftCenter = level => [studioFloor(level)[2] + 1.05, -.6];
const floorDelay = room => room * 317 % 1180;
// Keep both ends of a shift aligned, with staggered movement in between.
const floorProgress = (progress, room, duration) => progress === null ? null :
  progress - Math.sin(Math.PI * progress) * floorDelay(room) / duration;

function liftLanding(state) {
  const { level, upgraded, workstations, furniture } = state;
  const items = studioFurniture(level, upgraded, workstations);
  return nearestStudioPosition(level, [studioWalkRight(level), liftCenter(level)[1]], furnitureObstacles(items, furniture));
}

function liftTrip(previous, target, pose, now, current) {
  if (current && now < current.start + current.boarding) {
    return { ...current, to: target.room, duration: 720 + 165 * Math.abs(target.room - current.from) };
  }
  const from = current?.height ?? previous.room;
  const cabin = liftCenter(target.level);
  const landing = liftLanding(target);
  const path = current || pose.inLift ? [cabin] : studioWalkRoute(previous.level, pose.position, liftLanding(previous),
    previous.upgraded, previous.furniture, undefined, previous.workstations);
  const board = pathMetrics([...path, cabin]);
  return { from, to: target.room, height: from, start: now, board, exit: pathMetrics([cabin, landing]),
    facing: pose.facing, boarding: Math.min(1150, board.distance * 115),
    duration: 720 + 165 * Math.abs(target.room - from) };
}

function ridePose(trip, timestamp) {
  const elapsed = Math.max(0, timestamp - trip.start);
  if (elapsed < trip.boarding) {
    return walkPose(trip.board, elapsed / trip.boarding, elapsed, false, trip.facing, 0);
  }
  const progress = clamp((elapsed - trip.boarding) / trip.duration);
  trip.height = trip.from + (trip.to - trip.from) * ease(progress);
  if (progress < 1) return { position: trip.exit.path[0], facing: 0 };
  const exit = clamp((elapsed - trip.boarding - trip.duration) / 310);
  trip.done = exit === 1;
  return walkPose(trip.exit, exit, elapsed, false, 0, -.95);
}

function liftRails(mesh, state, count) {
  const [x, z] = liftCenter(state.level);
  const height = state.room === count - 1 ? 2.6 : floorHeight;
  for (const dx of [-.67, .67]) {
    mesh.box(x + dx, -.28, z - .63, .09, height, .1, '#45685f');
    mesh.box(x + dx, -.28, z - .55, .035, height, .05, '#e1be84');
  }
  mesh.box(x, -.29, z, 1.84, .24, 1.64, '#45685f');
  mesh.box(x, -.05, z, 1.84, .06, 1.64, '#dbbe91');
}

function liftCabin(mesh, level) {
  const [x, z] = liftCenter(level);
  mesh.box(x, -.18, z, 1.54, .2, 1.42, '#234c44');
  mesh.box(x, .02, z, 1.5, .04, 1.39, '#d6bb92');
  mesh.box(x, .06, z - .62, 1.5, 2.18, .1, '#335f59');
  mesh.box(x, .15, z - .56, 1.22, 1.94, .025, '#94b9ac');
  mesh.box(x, 2.18, z, 1.62, .16, 1.5, '#244c43');
  mesh.box(x, 2.19, z + .76, 1.32, .055, .025, '#ffdc89', true);
  for (const dz of [-.62, .62]) mesh.box(x + .7, .05, z + dz, .075, 2.14, .075, '#31564f');
  mesh.box(x + .7, .85, z, .08, .08, 1.29, '#eac289');
}

export function makeOffice(canvas, pins, speech, { tokenShop = false, arrangePins, onFootstep, onSpeech, onChairPush, onLift } = {}) {
  let drawMesh = webgl(canvas);
  if (!drawMesh) {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
    drawMesh = software(canvas);
  }
  let settings;
  let frame = 0;
  let rendering = false;
  let dirty = false;
  let nextJob = 0;
  const jobs = new Map();
  let started = null;
  let location = 'board';
  let director;
  let borrowedChair;
  let chairTimer;
  let chairWarningVariant = 0;
  let visiting = false;
  let directorFrame = 0;
  let openWindow = false;
  let lastPoses, exiting, conversation;
  let prologue;
  let prologueAnimation;
  let closing = null;
  let closingFrame;
  let outcome = null;
  let projectFloor;
  let furniture = [];
  let choreography;
  let roomCache;
  const floorCache = new Map();
  let trip;
  let reaction;
  let lastGroup = false;
  function react(kind) {
    const lines = reactions[kind] ?? reactions.plant;
    const crew = choreography?.crew.filter(member => member.occupied) ?? [];
    if (!crew.length || settings.title || settings.introScene || exiting || outcome) return;
    const lead = Math.floor(Math.random() * crew.length);
    const group = crew.length > 1 && (kind === 'victory' || (!lastGroup && Math.random() < .58));
    lastGroup = group;
    const people = group ? [...crew.slice(lead), ...crew.slice(0, lead)] : [crew[lead]];
    reaction = { people, start: performance.now(), lines, line: Math.floor(Math.random() * lines.length), kind };
    invalidate();
  }

  function reactToDirector(poses, timestamp) {
    if (!reaction) return;
    const { people, start, lines, line, kind } = reaction;
    const elapsed = timestamp - start;
    const duration = people.length > 1 ? 3300 : 2100;
    if (elapsed >= duration || conversation || exiting || outcome || trip || !poses[2]) {
      reaction = undefined;
      return;
    }
    invalidate();
    const reply = people.length > 1 && elapsed >= 1680 ? 1 : 0;
    const speaker = people[reply].worker;
    for (const [i, member] of people.entries()) {
      const pose = poses[member.worker];
      if (!pose || pose.hidden) continue;
      const local = elapsed - i * 95 - member.rhythm * 180;
      if (local < 0) continue;
      const talking = member.worker === speaker;
      pose.talking = talking && elapsed > 180 && elapsed < duration - 160;
      if (!settings.motion) continue;
      const amount = ease(clamp(Math.min(local / 320, (duration - elapsed) / 420)));
      const beat = Math.sin(local / (kind === 'music' ? 96 : 145 + member.rhythm * 65));
      pose.typing = 0;
      pose.facing = turnToward(pose.facing, facingAt(pose.position, poses[2].position), amount * (pose.sitting ? .7 : .95));
      pose.armLift = amount * (talking || kind === 'victory' ? .42 + beat * .17 : .14 + beat * .1);
      pose.pitch = amount * (beat * .1 - .04);
      if (kind === 'studioRug' || kind === 'victory') pose.elevation = Math.max(0, beat) * amount * .15;
    }
    if (elapsed > 180 && elapsed < duration - 160) return { speaker, text: lines[(line + reply) % lines.length] };
  }
  let idleTimer;
  let activity;
  let activityFrame;
  let crewFootstep = -1;
  let voicedSpeaker = -1;
  let voicedLine;
  function voiceLine(speaker = -1, line, pan) {
    if (!onSpeech || (speaker === voicedSpeaker && line === voicedLine)) return;
    voicedSpeaker = speaker;
    voicedLine = line;
    onSpeech(line, speaker, pan);
  }
  const pinnedFurniture = id => ({ monitor: 'desk0', rearrange: 'sofa', 'event-toast': 'laptop' })[id] ?? id;
  function place(element, x, y) {
    const left = `${x}px`, top = `${y}px`;
    if (element.style.left !== left) element.style.left = left;
    if (element.style.top !== top) element.style.top = top;
  }

  function shiftProgress(now = Date.now()) {
    const { shiftEndsAt, duration } = settings;
    const progress = shiftEndsAt > now ? clamp(1 - (shiftEndsAt - now) / duration) : null;
    return settings.floors && settings.motion ? floorProgress(progress, settings.state.room, duration) : progress;
  }

  function waitForChair() {
    const chair = borrowedChair;
    if (chair.waiting) return;
    chair.waiting = true;
    const variant = chairWarningVariant++ % 2;
    function warn(stage) {
      chair.line = chairWarnings[stage][variant];
      invalidate();
      chairTimer = stage === chairWarnings.length - 1
        ? setTimeout(() => pushFromChair(chair), 5000)
        : setTimeout(() => warn(stage + 1), 3000);
    }
    chairTimer = setTimeout(() => warn(0), 3000);
  }

  function pushFromChair(chair) {
    const { member, approach } = chair;
    const { position, seat } = member;
    const { level, furniture: positions } = settings.state;
    const desk = `desk${seat}`;
    const clear = studioWalkable(level, furnitureObstacles(furniture, positions));
    const obstacles = furnitureObstacles(furniture, positions, undefined, item =>
      item.id === desk ? item.collisions.slice(0, 1) : item.collisions);
    const side = Math.sign(position[0] - approach[0]);
    let path;
    for (const point of [...chairSidePoints(position, side), approach]) {
      if (!clear(point)) continue;
      const candidate = walkAround(level, position, point, obstacles);
      if (candidate.at(-1) !== point) continue;
      path = candidate;
      break;
    }
    const destination = path?.at(-1) ?? approach;
    const facing = facingAt(position, destination);
    const finish = () => {
      stopDirector();
      director = { position: destination, facing };
      invalidate();
      onChairPush?.();
    };
    if (!settings.motion || !path) return finish();
    const route = pathMetrics(path);
    chair.line = undefined;
    chair.push = 0;
    let start;
    function shove(time) {
      start ??= time;
      chair.push = clamp((time - start) / 760);
      if (!settings.motion || chair.push >= 1) return finish();
      if (chair.push >= .22) {
        const recoil = clamp((chair.push - .22) / .56);
        const strength = Math.sin(Math.PI * recoil);
        director = { ...walkPose(route, recoil, time, false, facing, facing), pitch: .44 * strength };
      }
      invalidate();
      directorFrame = enqueue(shove);
    }
    directorFrame = enqueue(shove);
  }

  function waitingWorkerPose(chair) {
    const { approach, member: { position }, push, line } = chair;
    const facing = facingAt(approach, position);
    if (push === undefined) return { position: approach, facing, talking: !!line };
    const reach = Math.sin(Math.PI * clamp(push / .56));
    const sit = ease(clamp((push - .47) / .47));
    return { position: approach.map((value, axis) => value + (position[axis] - value) * sit),
      facing: turnToward(facing, Math.PI, sit), reaching: .64 * reach, armLift: .31 * reach,
      pitch: .17 * reach, sitting: push >= .94 };
  }

  function floorScene(state) {
    let cached = floorCache.get(state.room);
    if (!cached || cached.state.furniture !== state.furniture || cached.state.index !== state.index ||
        cached.state.flowerStage !== state.flowerStage || cached.state.phase !== state.phase ||
        state.deskCrew.some((worker, seat) => worker !== cached.state.deskCrew[seat])) {
      const scene = room('studio', state, false, false, null, null, null);
      liftRails(scene.mesh, state, settings.floors.length);
      const cast = state.room === settings.state.room ? choreography : studioCrewScene(state.index, state);
      cached = { state, scene, cast };
      floorCache.set(state.room, cached);
    }
    return cached;
  }

  function drawFloors(camera, passenger, active, moving, view, time, progress, timestamp) {
    const { width, height, zoom, center, ratio } = view;
    const spacing = floorHeight * Y[1] * zoom;
    const visible = settings.floors.filter(state => {
      const y = height / 2 - center[1] - (state.room - camera) * spacing;
      return y < height + zoom * 6 && y > -zoom * 7;
    });
    // Draw the closest storey last so its walls always mask the ghost floors.
    visible.sort((a, b) => Math.abs(b.room - camera) - Math.abs(a.room - camera));
    for (const index of floorCache.keys()) {
      if (index !== settings.state.room && !visible.some(state => state.room === index)) floorCache.delete(index);
    }
    for (const [i, state] of visible.entries()) {
      const distance = Math.abs(state.room - camera);
      const origin = [center[0], center[1] + (state.room - camera) * spacing];
      let scene = active, people = moving;
      if (state.room !== settings.state.room || passenger) {
        const { scene: background, cast } = floorScene(state);
        scene = background;
        const poses = [];
        const delay = floorDelay(state.room);
        const phase = floorProgress(progress, state.room, settings.duration);
        for (const member of cast.crew) {
          if (!member.occupied) continue;
          const pose = studioCrewPose(member, cast.scenario, phase, time - delay);
          if (phase === null && settings.motion) pose.typing = Math.sin((timestamp - delay) / 160 + member.worker) * .65;
          poses[member.worker] = pose;
        }
        if (passenger && state.room === camera) poses[2] = passenger;
        people = roomPeople(settings.director, state, poses);
      }
      if (state.room === camera) liftCabin(people, state.level);
      const opacity = .29 + .71 * ease(clamp(1 - distance));
      drawMesh(scene.mesh.faces, width, height, zoom, origin, ratio, scene.floorFaces, people.faces,
        { append: i > 0, opacity, slot: 2 + state.room % 6 });
    }
    if (!passenger || Number.isInteger(camera)) return;
    const lift = new Mesh();
    liftCabin(lift, settings.state.level);
    person(lift, passenger.position[0], .065, passenger.position[1], settings.director, passenger);
    drawMesh([], width, height, zoom, center, ratio, 0, lift.faces, { append: true });
  }

  function draw(timestamp) {
    if (!settings) return;
    const now = Date.now();
    const time = settings.shiftEndsAt != null
      ? clamp(1 - (settings.shiftEndsAt - now) / settings.duration) * settings.duration
      : started === null ? 0 : Math.max(0, timestamp - started);
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    if (settings.introScene) {
      voiceLine();
      speech.hidden = true;
      const headquarters = settings.introScene === 'headquarters';
      const dreaming = headquarters || ['dream', 'forum'].includes(settings.introScene);
      const { introScene, director, introMoment, introOffset } = settings;
      const buying = introScene === 'purchase';
      const still = introScene === 'savings' ? 1990 : introScene === 'depart' ? 1230 : bedMotionTime + 120;
      const moment = buying ? introOffset : (settings.animated ? introMoment() : still) + introOffset;
      const scene = headquarters ? headquartersOverview(director, settings.state.company)
        : dreaming ? introDream(director, moment)
        : introBedroom(director, buying ? 'depart' : introScene, moment);
      const focus = introScene === 'savings' ? ease(clamp((moment - 740) / 620))
        : introScene === 'depart' ? 1 - ease(clamp(moment / 1000)) : 0;
      const drawer = [2.78, .95, -1.32];
      const zoom = Math.min(width / (headquarters ? 37 : dreaming ? 27.1 : 11.1),
        height / (headquarters ? 24 : dreaming ? 18.9 : 9.2)) * (1 + .28 * focus);
      const lowerBedroom = dreaming ? 0 : Math.min(48, height * .068) * (1 - focus);
      const center = [-dot(drawer, X) * zoom * focus, -height * .075 - dot(drawer, Y) * zoom * focus - lowerBedroom];
      drawMesh(scene.mesh.faces, width, height, zoom, center, ratio, scene.floorFaces);
      if (settings.introSpeech && scene.head && moment >= bedMotionTime + 120) {
        speech.textContent = settings.introSpeech;
        speech.style.left = `${width / 2 + center[0] + dot(scene.head, X) * zoom}px`;
        speech.style.top = `${height / 2 - center[1] - dot(scene.head, Y) * zoom}px`;
        speech.hidden = false;
      }
      return;
    }
    const level = settings.state?.level ?? 1;
    const expansion = Math.max(0, Math.min(3, level) - 1);
    const [widthExtension, depthExtension] = studioRoomExtension(level);
    const extraWidth = Math.max(0, widthExtension - 3.35);
    const title = settings.title;
    const fullStudio = !title && expansion === 2 && !!settings.state?.deskCrew;
    const tower = settings.floors && !title && closing === null && !outcome;
    if (!tower && trip) {
      trip = undefined;
      canvas.removeAttribute('data-lift');
    }
    const passenger = trip && ridePose(trip, timestamp);
    const camera = trip?.height ?? settings.state?.room;
    const zoom = Math.min(width / (12.6 + expansion * .9 + extraWidth * .85 + depthExtension * .56), height / (9.8 + expansion * .35 + extraWidth * .29 + depthExtension * .43)) *
      (title ? .85 : tower ? (width < height ? .84 : .74) : fullStudio ? .92 : 1) * (settings.zoomScale ?? 1);
    const offset = [extraWidth / 2, 0, depthExtension / 2];
    const center = [width * (title ? (width >= 820 ? .13 : -.065) : fullStudio ? -.045 : -.005) - dot(offset, X) * zoom,
      height * (title && width < 820 ? -.155 : fullStudio ? -.095 : -.12) - dot(offset, Y) * zoom];
    if (tower) center[1] += height * .065 * (clamp(camera) + clamp(camera - settings.floors.length + 2) - 1);
    projectFloor = (pixelX, pixelY, y = 0) => {
      const u = (pixelX - width / 2 - center[0]) / zoom;
      const v = (height / 2 - center[1] - pixelY) / zoom - Y[1] * y;
      const determinant = X[0] * Y[2] - X[2] * Y[0];
      return [(u * Y[2] - X[2] * v) / determinant, (X[0] * v - u * Y[0]) / determinant];
    };
    const working = !settings.animated || started === null ? null : Math.min(1, time / settings.duration);
    const shift = shiftProgress(now);
    const progress = conversation ? null : outcome?.animated ? Math.min(.65, outcome.progress) :
      tower ? floorProgress(working, settings.state.room, settings.duration) : working;
    const poses = crewPaths.map((_, worker) => crewPose(worker, progress, time, (settings.state?.index ?? 0) % 3));
    if (choreography) for (const member of choreography.crew) {
      const current = title ? (settings.animated ? .04 : null) : progress;
      if (member.occupied && borrowedChair?.member.worker === member.worker && (borrowedChair.waiting || !workerIsAway(member, shift))) {
        waitForChair();
        poses[member.worker] = waitingWorkerPose(borrowedChair);
      } else if (!settings.animated && workerIsAway(member, shift)) {
        poses[member.worker] = { position: member.route.path.at(-1), facing: member.angle };
      } else {
        const delay = tower ? floorDelay(settings.state.room) : 0;
        const pose = studioCrewPose(member, title ? 'title' : choreography.scenario, current, time - delay);
        if (tower && current === null && settings.motion) pose.typing = Math.sin((timestamp - delay) / 160 + member.worker) * .65;
        poses[member.worker] = pose;
      }
    }
    if (progress === null || settings.state?.deskCrew) poses[2] = director ?? { position: stationPosition(location), facing: stations[location].facing };
    if (title) poses[2] = { position: [.12, -1.65], facing: .24 };
    if (conversation) {
      const { speaker, listener } = conversation;
      for (const worker of [speaker, listener]) {
        const other = worker === speaker ? listener : speaker;
        const pose = poses[worker];
        const talking = worker === speaker;
        poses[worker] = { ...pose, talking, typing: 0,
          facing: facingAt(pose.position, poses[other].position),
          armLift: talking ? .18 + .08 * Math.sin(timestamp / 180) : 0 };
      }
    }
    if (activity?.prop && director) {
      poses[2] = propPose(director, activity);
    } else if (activity && director) {
      const strength = Math.sin(Math.PI * activity.progress);
      poses[2] = { ...director, pitch: activity.kind === 'window-view' ? strength * .14 : strength * .045,
        armLift: activity.kind === 'flower' ? strength * .32 : 0, carrying: activity.kind === 'flower' && strength > .24 ? 'watering' : false };
    }
    if (prologue?.pose) poses[2] = prologue.pose;
    if (closing !== null) for (let worker = 0; worker < poses.length; worker += 1) {
      poses[worker] = departurePose(worker, closing, stationPosition(location)) ?? poses[worker];
    }
    if (settings.state?.deskCrew) {
      studioCrewSeats.forEach((worker, seat) => { if (poses[worker] && !settings.state.deskCrew[seat]) poses[worker].hidden = true; });
    } else if (settings.state?.staffCount !== undefined) {
      [0, 1, 3, 4].slice(settings.state.staffCount).forEach(worker => { poses[worker].hidden = true; });
    }
    if (onFootstep && settings.shiftEndsAt > Date.now() && working !== null && !canvas.hasAttribute('data-walking')) {
      const step = Math.floor(time / 330);
      if (step > crewFootstep) {
        const walker = poses.find((pose, worker) => worker !== 2 && !pose.hidden && Math.abs(pose.stride ?? 0) > .48);
        if (walker) {
          crewFootstep = step;
          onFootstep(step, Math.max(-.65, Math.min(.65, walker.position[0] / 6)), .55);
        }
      }
    }
    if (exiting) for (const [worker, pose] of exiting) poses[worker] = pose;
    const response = reactToDirector(poses, timestamp);
    lastPoses = poses;
    const furnishing = prologue?.pose ? prologue : null;
    const state = settings.state;
    const key = [settings.scenario, state?.level, state?.office, state?.room, state?.market, state?.phase, state?.upgraded, state?.branch,
      state?.workstations, state?.furniture, !!state?.deskCrew, state?.equipment?.id, state?.equipment?.ready <= state?.index, openWindow];
    const cacheable = !furnishing && closing === null && !outcome;
    if (tower && !openWindow) {
      roomCache = { key: [], scene: floorScene(state).scene };
    } else if (!cacheable || !roomCache || key.some((value, i) => value !== roomCache.key[i])) {
      roomCache = { key: cacheable ? key : [], scene: room(settings.scenario, state, openWindow, tokenShop, furnishing, closing, outcome) };
    }
    const { mesh, shopAnchor, floorFaces } = roomCache.scene;
    const moving = passenger ? null : roomPeople(settings.director, state, poses, furnishing, activity);
    if (tower) {
      drawFloors(camera, passenger, roomCache.scene, moving, { width, height, zoom, center, ratio }, time, working, timestamp);
      if (trip?.done) {
        trip = undefined;
        if (Math.random() < .4) react('lift');
      }
      if (trip) {
        speech.hidden = true;
        voiceLine();
        invalidate();
        return;
      }
      canvas.removeAttribute('data-lift');
    } else drawMesh(mesh.faces, width, height, zoom, center, ratio, floorFaces, moving.faces);
    const anchors = [];
    const boardXOffset = boardCenter(level, state?.market === 'garage') + .25;
    for (const [id, pin] of Object.entries(pins)) {
      if (pin.hidden) continue;
      const prop = state?.props?.find(item => item.id === id);
      const base = prop ? [prop.x, prop.height, prop.z] :
        settings.state?.deskCrew && id === 'team' ? [-.1, 2.74, -3.12] : stations[id].anchor;
      const [dx, dz] = furnitureOffset(furniture, pinnedFurniture(id), settings.state?.furniture);
      const anchor = prop ? base : id === 'shop' ? shopAnchor : [base[0] + dx, base[1], base[2] + dz];
      const point = ['board', 'archive', 'team'].includes(id)
        ? [anchor[0] + boardXOffset, anchor[1], anchor[2]] : anchor;
      const x = width / 2 + center[0] + dot(point, X) * zoom;
      const y = height / 2 - center[1] - dot(point, Y) * zoom;
      if (arrangePins && pin.matches('.scene-pin')) anchors.push({ id, x, y });
      else place(pin, x, y);
    }
    arrangePins?.(anchors, width, height);
    if (prologue) {
      voiceLine();
      speech.hidden = prologue.phase !== 'thought';
      if (!speech.hidden) {
        const [x, z] = prologue.pose.position;
        const head = [x, 2.14, z];
        speech.style.left = `${width / 2 + center[0] + dot(head, X) * zoom}px`;
        speech.style.top = `${height / 2 - center[1] - dot(head, Y) * zoom}px`;
      }
      return;
    }
    const staffCount = (state?.workstations ?? expansion + 2) + 1;
    const chairSpeaker = borrowedChair?.line ? borrowedChair.member.worker : undefined;
    const speaker = conversation?.speaker ?? (outcome || exiting ? -1 :
      chairSpeaker ?? response?.speaker ?? poses.slice(0, staffCount).findIndex(pose => pose.talking && !pose.hidden));
    speech.hidden = speaker < 0;
    if (speaker >= 0) {
      const [x, z] = poses[speaker].position;
      const head = [x, 2.17, z];
      speech.style.left = `${width / 2 + center[0] + dot(head, X) * zoom}px`;
      speech.style.top = `${height / 2 - center[1] - dot(head, Y) * zoom}px`;
      speech.textContent = conversation?.text ?? (speaker === chairSpeaker ? borrowedChair.line : response?.text ?? shiftLine(settings.state, speaker));
      if (!title) voiceLine(speaker, speech.textContent, Math.max(-.55, Math.min(.55, dot(head, X) / 8)));
      if (conversation || response) {
        const half = speech.offsetWidth / 2 + 6;
        const x = parseFloat(speech.style.left);
        const left = Math.max(half, Math.min(width - half, x));
        speech.style.setProperty('--tail', `${x - left}px`);
        place(speech, left, Math.max(speech.offsetHeight + 8, parseFloat(speech.style.top)));
      }
    }
    if (speaker < 0 || title) voiceLine();
  }
  function scheduleFrame() {
    if (!frame && !rendering) frame = requestAnimationFrame(renderFrame);
  }

  function invalidate() {
    dirty = true;
    scheduleFrame();
  }

  function enqueue(callback) {
    const id = ++nextJob;
    jobs.set(id, callback);
    scheduleFrame();
    return id;
  }

  function renderFrame(time) {
    clearTimeout(idleTimer);
    frame = 0;
    rendering = true;
    for (const [id, callback] of [...jobs]) {
      if (jobs.delete(id)) callback(time);
    }
    const animated = settings?.animated;
    if (animated) started ??= time;
    if (dirty || animated) {
      dirty = false;
      draw(time);
    }
    rendering = false;
    if (dirty || animated || jobs.size) scheduleFrame();
    else if (settings?.motion && settings.floors && !document.hidden &&
      settings.floors.some(floor => floor.deskCrew.some(Boolean))) {
      idleTimer = setTimeout(invalidate, 100);
    }
  }

  const resizeObserver = new ResizeObserver(invalidate);
  resizeObserver.observe(canvas);
  function alignDirector(state) {
    const previous = director ?? { position: stations[location].position, facing: stations[location].facing };
    const position = nearestStudioPosition(state.level, previous.position, furnitureObstacles(furniture, state.furniture));
    if (position === previous.position && !canvas.hasAttribute('data-walking')) return;
    stopDirector();
    canvas.removeAttribute('data-walking');
    director = { position, facing: previous.facing };
  }
  const refresh = update => {
    if (update.title || update.introScene || update.state?.room !== settings?.state?.room ||
        update.state?.level !== settings?.state?.level) reaction = undefined;
    if (settings?.introScene !== update.introScene) started = null;
    if (settings?.shiftEndsAt !== update.shiftEndsAt) crewFootstep = -1;
    const state = update.state;
    const previous = settings?.state;
    const geometryChanged = state?.furniture !== previous?.furniture || state?.level !== previous?.level || state?.room !== previous?.room ||
      state?.upgraded !== previous?.upgraded || state?.workstations !== previous?.workstations ||
      !!state?.deskCrew !== !!previous?.deskCrew;
    const castChanged = state?.deskCrew?.some((worker, seat) => worker?.id !== previous?.deskCrew?.[seat]?.id);
    const borrowedSeat = borrowedChair?.member.seat;
    const ownerChanged = borrowedSeat !== undefined && state?.deskCrew?.[borrowedSeat]?.id !== previous?.deskCrew?.[borrowedSeat]?.id;
    if (geometryChanged || ownerChanged || update.title || update.introScene) standDirector();
    const sameBuilding = settings?.floors && update.floors && state.level === previous.level;
    if (!sameBuilding || !update.motion) {
      trip = undefined;
      canvas.removeAttribute('data-lift');
      if (!sameBuilding) floorCache.clear();
    }
    if (sameBuilding && state.room !== previous.room) {
      const start = director ?? stations[location];
      if (update.motion) {
        trip = liftTrip(previous, state, start, performance.now(), trip);
        canvas.setAttribute('data-lift', '');
      }
      director = { position: liftLanding(state), facing: -.95 };
      openWindow = false;
      conversation = undefined;
    }
    if (geometryChanged) {
      furniture = state?.deskCrew ? studioFurniture(state.level, state.upgraded, state.workstations) : [];
      if (state?.deskCrew && !update.introScene) alignDirector(state);
    }
    if (geometryChanged || castChanged || state?.index !== previous?.index || settings?.title !== update.title) {
      choreography = state?.deskCrew ? studioCrewScene(state.index ?? 1, state) : undefined;
    }
    settings = update;
    if (!settings.animated) started = null;
    invalidate();
  };
  function stopDirector() {
    clearTimeout(chairTimer);
    borrowedChair = undefined;
    jobs.delete(activityFrame);
    activity = undefined;
    jobs.delete(directorFrame);
    canvas.removeAttribute('data-walking');
    director = undefined;
    visiting = false;
    for (const pin of Object.values(pins)) pin.removeAttribute('aria-busy');
  }
  function standDirector() {
    if (!borrowedChair) return;
    const { approach } = borrowedChair;
    const facing = director.facing;
    stopDirector();
    director = { position: approach, facing };
  }
  function animateEnding(animated, duration, show) {
    jobs.delete(closingFrame);
    show(animated ? 0 : 1);
    if (!animated) return;
    let start;
    function frame(time) {
      start ??= time;
      const progress = clamp((time - start) / duration);
      show(progress);
      if (progress < 1) closingFrame = enqueue(frame);
    }
    closingFrame = enqueue(frame);
  }
  refresh.closingShot = (active, animated) => {
    if (active) standDirector();
    outcome = null;
    animateEnding(active && animated, 4900, progress => {
      closing = active ? progress : null;
      invalidate();
    });
  };
  refresh.say = line => {
    conversation = null;
    speech.classList.toggle('release-speech', !!line);
    if (line) {
      const crew = settings.state.deskCrew;
      const available = studioCrewSeats.filter((_, seat) => crew[seat]);
      const pick = (skill, except) => available.find(id => id !== except && crew[studioCrewSeats.indexOf(id)].skill === skill);
      const tester = pick('qa');
      const dev = pick('dev') ?? available.find(id => id !== tester) ?? 2;
      const qa = pick('qa', dev) ?? available.find(id => id !== dev) ?? 2;
      const [role, text] = line;
      conversation = { speaker: role === 'dev' ? dev : qa, listener: role === 'dev' ? qa : dev, text };
    }
    invalidate();
  };
  refresh.outcomeShot = (cue, animated) => {
    standDirector();
    closing = null;
    animateEnding(animated, cue?.kind === 'studio' && cue.confirmed ? 6900 : 3900, progress => {
      outcome = { ...cue, progress, animated };
      invalidate();
    });
  };
  refresh.position = where => {
    jobs.delete(prologueAnimation);
    prologue = null;
    stopDirector();
    openWindow = false;
    exiting = undefined;
    location = where;
    if (settings?.state?.deskCrew && !settings.introScene) alignDirector(settings.state);
    invalidate();
  };
  refresh.invalidate = invalidate;
  refresh.react = react;
  refresh.dispose = () => {
    clearTimeout(idleTimer);
    resizeObserver.disconnect();
    clearTimeout(chairTimer);
    cancelAnimationFrame(frame);
    frame = 0;
    jobs.clear();
    settings = undefined;
  };
  refresh.cancelWalk = () => {
    if (borrowedChair) return;
    const current = director;
    stopDirector();
    director = current && { position: current.position, facing: current.facing, inLift: current.inLift };
    invalidate();
  };
  refresh.propAt = event => {
    if (!projectFloor || !settings?.state?.props || trip) return;
    const { left, top } = canvas.getBoundingClientRect();
    const pixel = [event.clientX - left, event.clientY - top];
    const ground = projectFloor(...pixel);
    const unit = projectFloor(...pixel, 1);
    let hit, highest = -1;
    const props = settings.state.props;
    const [x, z] = liftCenter(settings.state.level);
    const lift = { kind: 'lift', label: 'Войти в лифт', x, z, width: 1.62, depth: 1.5, height: 2.34 };
    for (const prop of settings.floors ? [...props, lift] : props) {
      let low = 0, high = prop.height;
      for (const [axis, center, size] of [[0, prop.x, prop.width], [1, prop.z, prop.depth]]) {
        const slope = unit[axis] - ground[axis];
        low = Math.max(low, (center - size / 2 - ground[axis]) / slope);
        high = Math.min(high, (center + size / 2 - ground[axis]) / slope);
      }
      if (low <= high && high > highest) {
        highest = high;
        hit = prop;
      }
    }
    return hit;
  };
  refresh.interact = (kind, motion, done, unreachable, onActivity, prop) => {
    const station = stations[kind];
    const { level, upgraded, furniture: positions, workstations } = settings.state;
    let target;
    if (prop) {
      const { x, z, width, depth } = prop;
      const from = borrowedChair?.approach ?? director?.position ?? stationPosition(location);
      const obstacles = furnitureObstacles(furniture, positions);
      const clear = studioWalkable(level, obstacles);
      const front = [x, z + depth / 2 + .32], right = [x + width / 2 + .32, z];
      const options = kind === 'studioRug' ? [[x, z]] : [front, right, [x - width / 2 - .32, z], [x, z - depth / 2 - .32]];
      if (kind === 'sofa') options.unshift(right);
      target = options.find(point => clear(point) && walkAround(level, from, point, obstacles).at(-1) === point);
    } else target = officeActivityPoint(level, upgraded, positions, kind, workstations);
    if (!target) return unreachable();
    refresh.walk(target, motion, () => {
      if (Math.hypot(director.position[0] - target[0], director.position[1] - target[1]) > .12) return unreachable();
      director.facing = prop ? facingAt(target, [prop.x, prop.z]) : station.facing;
      if (kind !== 'arcade') react(kind);
      if (!motion || kind === 'arcade') {
        if (prop && kind !== 'arcade') {
          const still = { kind, prop, progress: .6 };
          activity = still;
          invalidate();
          setTimeout(() => {
            if (activity === still) { activity = undefined; invalidate(); }
          }, 1500);
        }
        onActivity?.();
        done();
        return;
      }
      const effect = { kind, prop, progress: 0 };
      activity = effect;
      let start;
      let sounded = false;
      let complete = false;
      function perform(time) {
        start ??= time;
        effect.progress = clamp((time - start) / (prop ? 2400 : kind === 'flower' ? 1110 : 1510));
        if (effect.progress >= (prop ? 0 : .3) && !sounded) {
          sounded = true;
          onActivity?.();
        }
        if (effect.progress >= .73 && !complete) {
          complete = true;
          done();
        }
        invalidate();
        if (effect.progress < 1 && activity === effect) activityFrame = enqueue(perform);
        else if (activity === effect) activity = undefined;
      }
      activityFrame = enqueue(perform);
    });
  };
  refresh.enterLift = motion => {
    if (!settings?.floors || trip) return;
    refresh.walk(liftLanding(settings.state), motion, () => {
      director.inLift = true;
      director.facing = 0;
      onLift?.();
    }, true);
  };
  refresh.leaveLift = motion => {
    if (director?.inLift && settings?.floors) refresh.walk(liftLanding(settings.state), motion);
  };
  refresh.step = (offset, motion) => {
    const position = borrowedChair?.approach ?? director?.position ?? stationPosition(location);
    const target = position.map((axis, i) => axis + offset[i]);
    if (settings.floors && target[0] >= studioWalkRight(settings.state.level) - .12 &&
        Math.abs(target[1] - liftCenter(settings.state.level)[1]) < .79) return refresh.enterLift(motion);
    refresh.walk(target, motion);
  };
  refresh.walk = (destination, motion, arrive = () => {}, boarding = false) => {
    if (!settings?.state?.deskCrew || !destination || borrowedChair?.push !== undefined) return;
    const station = typeof destination === 'string' ? stations[destination] : null;
    const from = borrowedChair?.approach ?? director?.position ?? stationPosition(location);
    const facing = director?.facing ?? stations[location].facing;
    const offset = station ? furnitureOffset(furniture, pinnedFurniture(destination), settings.state.furniture) : null;
    const target = station ? station.position.map((value, i) => value + offset[i]) : destination;
    const { level, upgraded, furniture: positions, workstations } = settings.state;
    const landing = director?.inLift ? liftLanding(settings.state) : from;
    const route = studioWalkRoute(level, landing, target, upgraded, positions, undefined, workstations);
    if (director?.inLift) route.unshift(from);
    if (boarding) route.push(liftCenter(level));
    const segments = route.slice(1).map(([x, z], i) => {
      const [a, b] = route[i];
      return { from: [a, b], dx: x - a, dz: z - b, length: Math.hypot(x - a, z - b) };
    }).filter(segment => segment.length > .01);
    const journey = segments.reduce((sum, segment) => sum + segment.length, 0);
    stopDirector();
    director = { position: from, facing };
    const end = () => {
      director = { position: route.at(-1), facing: station?.facing ?? director?.facing ?? 0 };
      canvas.removeAttribute('data-walking');
      invalidate();
      arrive();
    };
    if (!journey) return end();
    if (!motion) {
      onFootstep?.(0);
      return end();
    }
    canvas.dataset.walking = 'true';
    const duration = Math.max(220, Math.min(2100, journey * 155));
    let start;
    let lastStep = -1;
    function walk(time) {
      start ??= time;
      const elapsed = time - start;
      let distance = elapsed / duration * journey;
      if (distance >= journey) return end();
      // Play at each peak of the walking stride.
      const step = Math.floor(elapsed / (55 * Math.PI));
      if (step > lastStep) {
        lastStep = step;
        onFootstep?.(step);
      }
      const leg = segments.find(segment => {
        if (distance <= segment.length) return true;
        distance -= segment.length;
        return false;
      });
      director = { position: [leg.from[0] + leg.dx * distance / leg.length, leg.from[1] + leg.dz * distance / leg.length],
        facing: Math.atan2(leg.dx, leg.dz), stride: Math.cos(elapsed / 55) * .68 };
      invalidate();
      directorFrame = enqueue(walk);
    }
    directorFrame = enqueue(walk);
  };
  refresh.walkClick = (event, motion) => {
    if (!projectFloor) return;
    const { left, top } = canvas.getBoundingClientRect();
    const pixel = [event.clientX - left, event.clientY - top];
    const floor = projectFloor(...pixel);
    const progress = shiftProgress();
    if (choreography) {
      const seatTop = projectFloor(...pixel, chairSeatTop);
      const atOne = projectFloor(...pixel, 1);
      const member = choreography.crew.find(candidate => {
        if ((candidate.occupied && !workerIsAway(candidate, progress)) || candidate.seat === borrowedChair?.member.seat) return false;
        const [x, z] = candidate.position;
        if (Math.abs(seatTop[0] - x) <= .285 && Math.abs(seatTop[1] - z) <= .26) return true;
        // Intersect the click ray with the rear face of the backrest.
        const backY = (z + chairBack + .045 - floor[1]) / (atOne[1] - floor[1]);
        const backX = floor[0] + (atOne[0] - floor[0]) * backY;
        return backY >= .62 && backY <= 1.15 && Math.abs(backX - x) <= .26;
      });
      if (member) {
        const { level, furniture: positions } = settings.state;
        const { seat, position, occupied } = member;
        const from = borrowedChair?.approach ?? director?.position ?? stationPosition(location);
        const side = Math.sign(from[0] - position[0]) || 1;
        const obstacles = furnitureObstacles(furniture, positions);
        const approach = member.approach ?? chairSidePoints(position, side)
          .find(point => walkAround(level, from, point, obstacles).at(-1) === point);
        if (!approach) return;
        refresh.walk(approach, motion, () => {
          const current = choreography?.crew[seat];
          if (director.position !== approach || !current || current.occupied !== occupied ||
            !current.position.every((value, axis) => value === position[axis]) ||
            (occupied && !workerIsAway(current, shiftProgress()))) return;
          borrowedChair = { member: current, approach };
          director = { position, facing: Math.PI, sitting: true };
          invalidate();
        });
        return;
      }
    }
    refresh.walk(floor, motion);
  };
  refresh.prologue = (thought, motion, showPhase, done) => {
    refresh.position('board');
    speech.textContent = thought;
    const start = performance.now();
    let phase;
    const duration = motion ? 14500 : 10300;
    function frame(time) {
      const elapsed = time - start;
      if (elapsed >= duration) {
        done();
        return;
      }
      prologue = prologueFrame(elapsed, motion);
      const changed = phase !== prologue.phase;
      if (changed) {
        phase = prologue.phase;
        showPhase(phase);
      }
      if (changed || (motion && (phase === 'walk' || phase === 'dream'))) invalidate();
      prologueAnimation = enqueue(frame);
    }
    frame(start);
  };
  refresh.visit = (where, arrive) => {
    if (visiting) return true;
    if (where === location || settings?.animated) return false;
    visiting = true;
    for (const pin of Object.values(pins)) pin.setAttribute('aria-busy', 'true');
    const route = directorRoute(location, where);
    const segments = route.slice(1).map(([x, z], i) => {
      const [a, b] = route[i];
      return { from: [a, b], dx: x - a, dz: z - b, length: Math.hypot(x - a, z - b) };
    });
    const journey = segments.reduce((length, segment) => length + segment.length, 0);
    const duration = Math.min(950, 220 + journey * 115);
    let departure;
    function walk(time) {
      departure ??= time;
      const elapsed = time - departure;
      if (elapsed >= duration) {
        refresh.position(where);
        arrive();
        return;
      }
      let distance = elapsed / duration * journey;
      const leg = segments.find(segment => {
        if (distance <= segment.length) return true;
        distance -= segment.length;
        return false;
      });
      const length = distance / leg.length;
      director = { position: [leg.from[0] + leg.dx * length, leg.from[1] + leg.dz * length],
        facing: Math.atan2(leg.dx, leg.dz), stride: Math.sin(elapsed / 45) * .72 };
      invalidate();
      directorFrame = enqueue(walk);
    }
    directorFrame = enqueue(walk);
    return true;
  };
  refresh.jumpOut = arrive => {
    if (settings.state?.deskCrew && lastPoses) {
      if (borrowedChair) {
        standDirector();
        lastPoses[2] = director;
      }
      const runners = studioExitRoutes(settings.state, lastPoses);
      const runTime = Math.max(900, ...runners.map(({ route }) => route.distance * 215));
      // Launch in a tight wave so silhouettes stay distinct in the narrow opening.
      const stagger = 85;
      stopDirector();
      openWindow = true;
      let start;
      function escape(time) {
        start ??= time;
        const elapsed = time - start;
        if (elapsed >= runTime + 680 + (runners.length - 1) * stagger) { arrive(); return; }
        exiting = runners.map((runner, i) => [runner.worker, exitPose(runner, elapsed, runTime + i * stagger)]);
        invalidate();
        directorFrame = enqueue(escape);
      }
      directorFrame = enqueue(escape);
      return;
    }
    const origin = director?.position ?? stationPosition(location);
    stopDirector();
    openWindow = true;
    const route = [origin, ...windowApproach].filter((point, i, path) => i === 0 ||
      point.some((coordinate, j) => coordinate !== path[i - 1][j]));
    const legs = route.slice(1).map(([x, z], i) => {
      const [a, b] = route[i];
      return { from: [a, b], dx: x - a, dz: z - b, length: Math.hypot(x - a, z - b) };
    });
    const journey = legs.reduce((sum, leg) => sum + leg.length, 0);
    const runTime = 800;
    const jumpTime = 520;
    let departure;
    function run(time) {
      departure ??= time;
      const elapsed = time - departure;
      if (elapsed < runTime) {
        let distance = elapsed / runTime * journey;
        const leg = legs.find(segment => {
          if (distance <= segment.length) return true;
          distance -= segment.length;
          return false;
        });
        const part = distance / leg.length;
        director = { position: [leg.from[0] + leg.dx * part, leg.from[1] + leg.dz * part],
          facing: Math.atan2(leg.dx, leg.dz), stride: Math.sin(elapsed / 36) * .85 };
      } else {
        const progress = (elapsed - runTime) / jumpTime;
        if (progress >= 1) { arrive(); return; }
        director = windowJumpPose(progress);
      }
      invalidate();
      directorFrame = enqueue(run);
    }
    directorFrame = enqueue(run);
  };
  return refresh;
}
