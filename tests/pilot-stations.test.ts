import { expect, it, onTestFinished, vi } from 'vitest';
import { Box3, Raycaster, Vector3, type Object3D } from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import { disposeObject3D } from '@engine/three/dispose';
import {
  fitAirbusGlareshield,
  fitMriyaControls,
  fitCirrusPedals,
} from '@/aircraft/models/instrument-clearance';
import { footControls, columnMounts } from '@/aircraft/models/foot-controls';
import { airbusConsole } from '@/aircraft/models/a350/kccu';
import { mriyaRadio } from '@/aircraft/models/an225/radio';
import { isMesh } from '@/aircraft/mesh';
import { cockpitSeat } from '@/aircraft/cockpit-seat';
import { loadTestModel } from './glb';
import { createInitialTelemetry } from '@/simulation/flight-atmosphere';
import { createAirbusDisplays } from '@/avionics/widebody-displays';

async function flightDeck(id: 'sr22t' | 'a350-1000' | 'c-17' | 'an-225') {
  const root = await loadTestModel(id);
  const bag = new DisposableBag();
  onTestFinished(() => {
    bag.dispose();
    disposeObject3D(root);
  });
  const deck = root.getObjectByName(id === 'sr22t' ? 'Cockpit_Interior' : 'FlightDeck')!;
  if (id === 'a350-1000') fitAirbusGlareshield(deck, bag);
  if (id === 'an-225') fitMriyaControls(deck, bag);
  if (id === 'sr22t') fitCirrusPedals(deck, bag);
  root.updateMatrixWorld(true);
  const eye = root.getObjectByName('Pilot_Eye_Anchor')!.getWorldPosition(new Vector3());
  const profile = {
    sr22t: 'cirrus',
    'a350-1000': 'airbus',
    'c-17': 'globemaster',
    'an-225': 'mriya',
  } as const;
  const seat = cockpitSeat(root, profile[id]);
  const hip = seat.anchor.getWorldPosition(new Vector3());
  const down = new Raycaster(hip.clone().add(new Vector3(0, 0.05, 0)), new Vector3(0, -1, 0));
  const cushion = down.intersectObject(deck)[0]!;
  expect(Math.abs(hip.y - cushion.point.y)).toBeLessThan(0.012);
  return { root, deck, eye, bag, seat };
}

function surface(deck: Object3D, group: string, name: string) {
  const panel = deck.getObjectByName(group)!;
  const face = panel.children.find(
    (m) => isMesh(m) && !Array.isArray(m.material) && m.material.name === name,
  );
  expect(face).toBeDefined();
  return face;
}
function look(deck: Object3D, eye: Vector3) {
  const ray = new Raycaster();
  return (x: number, y: number, z: number) => {
    ray.set(eye, new Vector3(x, y, z).sub(eye).normalize());
    return ray.intersectObject(deck)[0];
  };
}

it('keeps the five A350 screens and their status strips clear of the control panel', async () => {
  const { deck, eye } = await flightDeck('a350-1000');
  const target = surface(deck, 'Cockpit', 'Panes');
  const through = look(deck, eye.add(new Vector3(0, 0.08, -0.03)));
  for (const x of [-1.011, -0.51, 0, 0.51, 1.011])
    for (const dx of [-0.207, -0.1035, 0, 0.1035, 0.207])
      for (const y of [0.579, 0.835, 0.877])
        expect(through(x + dx, y, 4.871 - 36.895)?.object === target).toBe(true);
});

it('leaves the primary and standby instruments visible with the An-225 yokes seated', async () => {
  const { deck, eye } = await flightDeck('an-225');
  const target = surface(deck, 'PilotStation', 'Gauges');
  const through = look(deck, eye);
  for (const [x, y, r] of [
    [-0.903, 2.786, 0.076],
    [-0.698, 2.786, 0.102],
    [-0.481, 2.803, 0.079],
    [-0.481, 2.606, 0.077],
    [-0.699, 2.536, 0.098],
    [-0.896, 2.587, 0.064],
    [-0.378, 2.456, 0.049],
    [-1.278, 2.604, 0.059],
    [-1.114, 2.604, 0.059],
    [-0.191, 2.762, 0.053],
    [-0.191, 2.602, 0.053],
  ] as const) {
    for (const [i, j] of [
      [0, 0],
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const)
      expect(through(x + i * r * 0.77, y + j * r * 0.77, 7.144 - 42)?.object === target).toBe(true);
  }
  for (const name of ['ColumnL', 'ColumnR']) {
    const column = deck.getObjectByName(name)!;
    for (const pitch of [-0.21, 0, 0.21])
      for (const roll of [-0.18, 0, 0.18]) {
        column.rotation.set(pitch, 0, roll);
        const offset = 1.928 - new Box3().setFromObject(column, true).min.y;
        expect(offset).toBeGreaterThan(0.02);
        expect(offset).toBeLessThan(0.055);
      }
  }
});

it('leaves both inner SR22T brake frames and pivot ends clear of the centre bolster', async () => {
  const { root, deck, bag } = await flightDeck('sr22t');
  const consoleWall = root.getObjectByName('Cockpit_Pedestal_Bolster_GTC')!;
  const pedals = footControls(bag, 'cirrus');
  deck.add(pedals);
  deck.updateMatrixWorld(true);
  for (const side of [-1, 1]) {
    const ray = new Raycaster(new Vector3(), new Vector3(side, 0, 0), 0, 0.12);
    const edges: Object3D[] = [];
    for (let i = 0; i <= 120; i++) {
      const y = -0.266 + i * 0.001;
      const z = -0.689 - (y + 0.21) * Math.tan(Math.PI / 10);
      ray.ray.origin.set(side * 0.12, y, z);
      ray.ray.direction.x = -side;
      const wall = ray.intersectObject(consoleWall)[0]!;
      ray.ray.direction.x = side;
      const edge = ray.intersectObject(deck)[0]!;
      expect(edge.distance + wall.distance).toBeGreaterThan(0.02);
      expect(Math.abs(edge.point.x)).toBeLessThan(0.143);
      edges.push(edge.object);
    }
    expect(edges[0] === pedals).toBe(true);
  }
});

it.for([
  ['sr22t', 'cirrus', 0.258, 0.087, -0.33, -0.689, 0.12, 0.161],
  ['c-17', 'globemaster', 0.688, 0.153, 0.104, 2.944 - 26.5, 0.224, 0.234],
  ['an-225', 'mriya', 0.654, 0.158, 1.928, 7.188 - 42, 0.139, 0.114],
] as const)(
  'provides two unobstructed brake faces and floor-mounted heel plates in both seats of %s',
  async ([id, type, seat, foot, floor, z, height, heel]) => {
    const { deck, bag, seat: contactsAt } = await flightDeck(id);
    const pedals = footControls(bag, type);
    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    for (const side of [-1, 1])
      for (const leg of [-1, 1]) {
        const x = side * seat + leg * foot;
        down.ray.origin.set(x, floor + 0.04, z + heel);
        expect(down.intersectObject(deck)[0]?.point.y).toBeCloseTo(floor, 4);
      }
    deck.add(pedals);
    if (type !== 'cirrus') deck.add(columnMounts(bag, type, deck));
    deck.updateMatrixWorld(true);
    const contacts = new Set<number>();
    for (const side of [-1, 1])
      for (const leg of [-1, 1]) {
        const x = side * seat + leg * foot;
        const face = look(deck, new Vector3(x, floor + height + 0.063, z + 0.18))(
          x,
          floor + height,
          z,
        );
        expect(face?.object === pedals).toBe(true);
        contacts.add(face!.instanceId!);
        const rise = type === 'globemaster' ? 0.092 : 0;
        down.ray.origin.set(x, floor + rise + 0.04, z + heel);
        const pad = down.intersectObject(deck)[0]!;
        expect(pad.object === pedals && pad.instanceId === face?.instanceId).toBe(true);
        expect(pad.point.y - floor - rise).toBeCloseTo(0.011, 2);
        const toe = (leg < 0 ? contactsAt.leftStep : contactsAt.rightStep).getWorldPosition(
          new Vector3(),
        );
        expect(Math.abs(toe.x)).toBeCloseTo(seat - leg * foot, 4);
        expect(toe.y - pad.point.y).toBeGreaterThan(0.012);
        expect(toe.y - pad.point.y).toBeLessThan(0.025);
        expect(Math.abs(toe.z - pad.point.z)).toBeLessThan(0.062);
        const firewall = new Raycaster(
          new Vector3(x, floor + (type === 'cirrus' ? 0.235 : 0.355), z + 0.072),
          new Vector3(0, 0, -1),
          0,
          0.41,
        );
        expect(firewall.intersectObject(deck).length).toBeGreaterThan(0);
      }
    expect(contacts.size).toBe(4);
  },
);

function traceLabels(fillText: (text: string, x: number, y: number, maxWidth?: number) => void) {
  const gradient = () => ({ addColorStop() {} });
  const pen = new Proxy(
    { fillText, createLinearGradient: gradient, createRadialGradient: gradient },
    { get: (target, prop): unknown => Reflect.get(target, prop) ?? (() => undefined) },
  );
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
}

it('keeps the A350 waypoint coordinates whole, unique and clear of track, speed and altitude', () => {
  const items: string[] = [];
  traceLabels((text, x, y, width) => {
    if (x !== 22 || (y !== 120 && y !== 170)) return;
    expect(x + (width ?? Infinity)).toBeLessThan(y === 120 ? 290 : 500);
    items.push(text);
  });
  const frame = createInitialTelemetry('swiss-alps', 0.7);
  const coordinates = '48.92373°N 006.71058°E';
  frame.locationLabel = coordinates;
  frame.activeWaypoint = coordinates;
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const display = createAirbusDisplays(bag);
  display.update(frame, 0, true);
  expect(items).toEqual([coordinates]);
  items.length = 0;
  frame.activeWaypoint = 'Zurich';
  display.update(frame, 1, true);
  expect(items).toEqual([coordinates, 'ZURICH']);
});

it('keeps both A350 lever tracks recessed from TOGA to REV and clear of the cursor balls', async () => {
  const { deck, bag } = await flightDeck('a350-1000');
  const labels: string[] = [];
  traceLabels((text) => labels.push(text));
  airbusConsole(deck, bag);
  deck.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.13);
  function depth(x: number, z: number) {
    ray.ray.origin.set(x, 0.635, z - 36.895);
    return ray.intersectObject(deck)[0]!.distance;
  }
  expect(labels).toEqual(expect.arrayContaining(['TOGA', 'FLX', 'MCT', 'CL', 'IDLE', 'REV']));
  for (const side of [-1, 1]) {
    for (const z of [5.469, 5.549, 5.724, 5.774]) {
      const lip = depth(0.08 * side, z);
      for (const x of [0.033, 0.046, 0.059]) {
        const inset = depth(x * side, z) - lip;
        expect(inset).toBeGreaterThan(0.029);
        expect(inset).toBeLessThan(0.033);
      }
    }
    const rev = depth(0.08 * side, 5.774);
    expect(depth(0.097 * side, 5.774)).toBeCloseTo(rev, 2);
    expect(depth(0.145 * side, 5.774)).toBeGreaterThan(rev + 0.03);
  }
});

it.for(['a350-1000', 'an-225'] as const)(
  'locates printed legends on the physical key caps and rotary selectors of %s',
  async (id) => {
    const { deck, bag } = await flightDeck(id);
    const airbus = id === 'a350-1000';
    const panel = deck.getObjectByName(airbus ? 'Cockpit' : 'PilotStation')!;
    const names: string[] = [];
    traceLabels((text) => names.push(text));
    (airbus ? airbusConsole : mriyaRadio)(deck, bag);
    const marks = deck.getObjectByName('Pedestal markings');
    if (!marks || !isMesh(marks)) throw new Error('Missing pedestal markings');
    expect(names).toContain(airbus ? 'F-PLN' : 'КАНАЛ');
    expect(names).toContain(airbus ? 'ENT' : 'ВВОД');
    const p = marks.geometry.getAttribute('position');
    const below = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.001);
    const other = new Vector3();
    let count = 0;
    for (let i = 0; i < p.count; i += 4) {
      if (p.getY(i) < 0.01 || p.getY(i) > 0.04) continue;
      below.ray.origin
        .fromBufferAttribute(p, i)
        .lerp(other.fromBufferAttribute(p, i + 2), 0.5)
        .add(marks.position);
      expect(below.intersectObject(panel)[0]?.distance).toBeCloseTo(0.00045, 4);
      count++;
    }
    expect(count).toBe(airbus ? 124 : 38);
  },
);
