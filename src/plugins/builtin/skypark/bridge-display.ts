import * as T from 'three/webgpu';
import { bake, box, disc, frame, identity, rail } from './cockpit-hardware';
import { comms } from './bridge-headset';
import type { ShipContext, ShipId } from './spec';

const pi = Math.PI;
const activeWidth = 1056;
const activeHeight = (activeWidth * 9) / 16;

export function bridgeDisplayPose(id: ShipId) {
  const side = -comms[id].side;
  const center = new T.Vector3(side * 1.44, 0.655, -2.19);
  const normal = new T.Vector3(0, 0, 0.43).sub(center).normalize();
  const yaw = Math.atan2(normal.x, normal.z);
  const pitch = Math.asin(-normal.y);
  return {
    center,
    normal,
    width: activeWidth / 1000,
    height: activeHeight / 1000,
    yaw,
    pitch,
  };
}
function metals(ctx: ShipContext) {
  const ship = identity[ctx.id];
  const gold = ctx.id === 'corona';
  const material = (color: string, roughness: number, metalness: number) =>
    ctx.bag.track(
      new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.34 }),
    );
  return {
    rim: material(gold ? '#d6ae72' : ship.metal, 0.34, 0.72),
    shell: material(gold ? ship.shell : ship.trim, 0.5, 0.16),
    black: material('#10161b', 0.49, 0.05),
    accent: material(ship.band, 0.41, 0.22),
  };
}

type Stock = ReturnType<typeof metals>;

function fastener(part: T.Group, m: Stock, x: number, y: number, z = 0) {
  disc(part, m.black, [x, y, z], 5.8, 2, 16);
  disc(part, m.rim, [x, y, z + 1.1], 4.4, 2, 16);
  disc(part, m.black, [x, y, z + 2], 2.2, 1.3, 6);
}

function cover(screen: T.Group, m: Stock, id: ShipId) {
  const back = frame(screen, [0, 0, -86], 0, pi);
  box(back, m.black, [0, 0, -14], [activeWidth - 12, activeHeight - 8, 24], 10);
  box(back, m.shell, [0, 0, -9], [activeWidth - 22, activeHeight - 18, 18], 8);
  const span = id === 'nadir' ? 252 : 215;
  for (const side of [-1, 1]) {
    for (const y of [-1, 1])
      fastener(back, m, side * (activeWidth / 2 - 36), y * (activeHeight / 2 - 32));
    const vent = frame(back, [side * 323, activeHeight / 2 - 94, 0]);
    box(vent, m.black, [0, 0, 0.3], [span, 61, 6], 2);
    for (let i = -2; i <= 2; i++) {
      box(
        vent,
        id === 'corona' ? m.rim : m.shell,
        [0, 11 * i, 4.6],
        [span - 9, 5, 7],
        2,
      ).rotation.x = 0.42;
    }
  }
}

function housing(screen: T.Group, m: Stock, id: ShipId, s: number) {
  const w = activeWidth,
    h = activeHeight;
  const gold = id === 'corona',
    tower = id === 'nadir';
  const round = gold ? 20 : tower ? 8 : 14;
  box(screen, m.shell, [0, 0, -36], [w + 50, h + 48, 60], round);
  box(screen, m.rim, [0, 0, -9], [w + 45, h + 43, 11], 5);
  box(screen, m.black, [0, 0, -6], [w + 39, h + 37, 9], 4);
  box(screen, m.black, [0, 0, -2], [w + 7, h + 7, 3], 1);
  cover(screen, m, id);

  const trim = frame(screen, [0, -h / 2 - 12, 0]);
  box(trim, m.shell, [0, 0, -1], [w + 12, 15, 7], 3);
  box(trim, m.black, [0, 0, 2], [144, 11, 4], 2);
  box(trim, m.rim, [0, 0, 4], [109, 3, 2], 0.8);
  for (const x of [-1, 1]) fastener(trim, m, x * (w / 2 - 14), 0, 2.5);
  if (tower) {
    for (const edge of [-1, 1]) {
      box(screen, m.shell, [edge * (w / 2 + 14), 0, 1], [13, h + 5, 14], 5);
      box(screen, m.accent, [edge * (w / 2 + 14), 0, 8], [4, h * 0.74, 3], 1);
    }
  } else if (gold) {
    for (const side of [-1, 1]) {
      box(trim, m.rim, [side * w * 0.27, 0, 3], [w * 0.35, 2, 1.5], 0.65);
    }
  } else {
    box(screen, m.shell, [0, h / 2 + 13, -1], [w + 32, 12, 26], 5);
    box(screen, m.black, [0, h / 2 + 8, 6], [w + 1, 4, 12], 1.5);
    box(screen, m.accent, [-s * (w / 2 - 64), h / 2 + 13, 12], [97, 4, 2], 0.8);
  }
}

function harness(screen: T.Group, post: T.Group, m: Stock, s: number) {
  const plug = frame(screen, [s * 205, -119, -86], 0, pi);
  box(plug, m.black, [0, 0, 3], [72, 53, 10], 4);
  disc(plug, m.rim, [0, 0, 10], 19, 11, 8);
  disc(plug, m.black, [0, 0, 27], 15, 28, 20, 12);
  disc(plug, m.rim, [0, 0, 33], 14, 5, 20);
  disc(plug, m.black, [0, 0, 47], 12, 18, 16, 9);
  for (const z of [41, 46, 51]) disc(plug, m.black, [0, 0, z], 14 - (z - 41) / 5, 2, 16);
  const socket = frame(post, [s * 35, 230, -15], 0, (s * pi) / 2);
  disc(socket, m.black, [0, 0, 3], 18, 11, 8);
  disc(socket, m.rim, [0, 0, 9], 14, 6, 18);
  disc(socket, m.black, [0, 0, 15], 12, 13, 18);
  const end = (part: T.Group, d: number) =>
    post.worldToLocal(part.localToWorld(new T.Vector3(0, 0, d)));
  const path = new T.CatmullRomCurve3([
    end(plug, 37),
    end(plug, 93),
    new T.Vector3(s * 171, -112, -82),
    new T.Vector3(s * 132, 84, -64),
    new T.Vector3(s * 114, 201, -25),
    end(socket, 48),
    end(socket, 17),
  ]);
  post.add(new T.Mesh(new T.TubeGeometry(path, 30, 8.5, 10, false), m.black));
}

function joint(screen: T.Group, post: T.Group, m: Stock) {
  const plate = frame(screen, [0, 38, -86], 0, pi);
  box(plate, m.black, [0, 0, 5], [276, 232, 13], 7);
  box(plate, m.shell, [0, 0, 16], [262, 219, 17], 7);
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) fastener(plate, m, s * 105, v * 84, 24.5);
    box(plate, m.shell, [s * 65, 0, 55], [24, 100, 77], 9);
    const bearing = frame(plate, [s * 65, 0, 86], 0, (s * pi) / 2);
    disc(bearing, m.shell, [0, 0, 0], 51, 26, 32);
    disc(bearing, m.black, [0, 0, 14], 43, 6, 32);
    disc(bearing, m.rim, [0, 0, 19], 34, 8, 32, 30);
    disc(bearing, m.black, [0, 0, 24], 13, 5, 6);
  }
  const shaft = frame(post, [0, 0, 0], 0, pi / 2);
  disc(shaft, m.rim, [0, 0, 0], 32, 119, 28);
  disc(shaft, m.black, [0, 0, 0], 45, 96, 32);
}

function cantilever(parts: T.Group, post: T.Group, m: Stock, s: number) {
  const beam = frame(parts, [s * 1308, 1719, -3061], pi / 2);
  box(beam, m.black, [0, 0, 6], [211, 86, 14], 4);
  box(beam, m.shell, [0, 0, 21], [201, 102, 25], 6);
  const { x, y, z } = post.position;
  const pivotY = 1546 - y;
  for (const a of [-1, 1]) {
    const plate = frame(beam, [a * 77, 0, 33]);
    for (const b of [-1, 1]) fastener(plate, m, 0, b * 29);
  }
  box(beam, m.shell, [0, 0, 73], [78, 67, 89], 7);
  disc(beam, m.rim, [0, 0, 116], 47, 10, 24);
  disc(beam, m.black, [0, 0, 122], 43, 9, 24);
  const arm = frame(
    parts,
    [beam.position.x, 1546, beam.position.z],
    0,
    Math.atan2(x - beam.position.x, z - beam.position.z),
  );
  const length = Math.hypot(x - beam.position.x, z - beam.position.z);
  box(arm, m.shell, [0, 0, length / 2 - 14], [103, 99, length + 92], 8);
  rail(arm, m.shell, [0, 117, 0], [0, 32, 260], 70, 43, 5);
  for (const a of [-1, 1]) {
    box(arm, m.black, [a * 51, 0, length / 2], [5, 49, length - 113], 2);
    box(arm, m.rim, [a * 54, 0, length / 2], [3, 18, length - 131], 1);
  }
  disc(post, m.shell, [0, pivotY, 0], 84, 103, 32).rotation.x = pi / 2;
  disc(post, m.black, [0, pivotY - 55, 0], 74, 10, 32).rotation.x = pi / 2;
  disc(post, m.rim, [0, pivotY - 70, 0], 62, 24, 32).rotation.x = pi / 2;
  box(post, m.shell, [0, pivotY / 2 + 98, 0], [84, pivotY - 340, 77], 7);
  box(post, m.black, [0, 150, 0], [78, 253, 64], 5);
  box(post, m.rim, [0, 276, 0], [90, 36, 83], 6);
  box(post, m.accent, [0, 258, 0], [84, 7, 78], 3);
  box(post, m.black, [0, pivotY - 106, 39], [42, 36, 5], 2);
  fastener(post, m, 0, pivotY - 106, 41.5);
}

function mount(parts: T.Group, screen: T.Group, m: Stock, s: number) {
  const pivot = screen.localToWorld(new T.Vector3(0, 38, -172));
  const post = frame(parts, pivot.toArray(), 0, screen.rotation.y);
  joint(screen, post, m);
  cantilever(parts, post, m, s);
  harness(screen, post, m, s);
}

function channel(ctx: ShipContext, panel: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>) {
  const canvas = document.createElement('canvas');
  canvas.width = 288;
  canvas.height = 72;
  const ink = canvas.getContext('2d');
  if (!ink) throw new Error('Cannot initialize the bridge video readout');
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const { width, height } = panel.geometry.parameters;
  const h = height * 0.083;
  const inset = height * 0.028;
  const w = (h * canvas.width) / canvas.height;
  const label = new T.Mesh(
    ctx.bag.track(new T.PlaneGeometry(w, h)),
    ctx.bag.track(
      new T.MeshBasicMaterial({
        map,
        toneMapped: false,
        fog: false,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  label.position.set((w - width) / 2 + inset, (height - h) / 2 - inset, 0.0004);
  label.name = 'Bridge · video channel';
  label.visible = false;
  label.raycast = () => {};
  panel.add(label);
  let last = '';
  return (index: number, code: string) => {
    const number = String(index + 1).padStart(2, '0');
    if (last === number + code) return;
    last = number + code;
    ink.clearRect(0, 0, canvas.width, canvas.height);
    ink.fillStyle = 'rgba(5,16,24,0.76)';
    ink.beginPath();
    ink.roundRect(0, 0, 139 + code.length * 25, 72, 4);
    ink.fill();
    ink.beginPath();
    ink.fillStyle = '#4fdaa8';
    ink.arc(25, 36, 10, 0, pi * 2);
    ink.fill();
    ink.textBaseline = 'middle';
    ink.font = 'bold 42px ui-monospace, Menlo, Consolas, monospace';
    ink.fillStyle = '#d7e2e8';
    ink.fillText(number, 48, 38);
    ink.fillStyle = '#a8bfca';
    ink.fillText(code, 116, 38);
    map.needsUpdate = true;
    label.visible = true;
  };
}

export function createBridgeDisplay(ctx: ShipContext, root: T.Group) {
  const { center, width, height, yaw, pitch } = bridgeDisplayPose(ctx.id);
  const panel = new T.Mesh(
    ctx.bag.track(new T.PlaneGeometry(width, height)),
    ctx.bag.track(new T.MeshBasicMaterial({ toneMapped: false, fog: false })),
  );
  panel.name = 'Bridge · observation feed';
  panel.position.copy(center);
  panel.rotation.set(pitch, yaw, 0, 'YXZ');

  const parts = new T.Group();
  const screen = new T.Group();
  screen.position.copy(center).multiplyScalar(1000);
  screen.rotation.copy(panel.rotation);
  parts.add(screen);
  const m = metals(ctx),
    side = Math.sign(center.x);
  housing(screen, m, ctx.id, side);
  mount(parts, screen, m, side);
  const bracket = bake(parts, ctx);
  bracket.name = 'Observation monitor';
  root.add(bracket, panel);
  return { panel, tune: channel(ctx, panel) };
}
