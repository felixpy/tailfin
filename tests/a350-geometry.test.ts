import { Box3, Quaternion, Vector3, type Object3D } from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { bindAirbusControls } from '@/aircraft/models/a350/animation';
import { FLEET } from '@/config/fleet.catalog';
import { loadTestModel } from './glb';
import { materialName, meshes } from './mesh-clearance';

const aircraft = FLEET['a350-1000'];
let airframe: Object3D;
beforeAll(async () => {
  const scene = await loadTestModel('a350-1000');
  scene.updateMatrixWorld(true);
  airframe = scene.getObjectByName('Airframe')!;
});

const bounds = (part: Object3D) => new Box3().setFromObject(part, true);

function materialBounds(group: string, name: string) {
  const part = meshes(airframe.getObjectByName(group)!).find((mesh) => materialName(mesh) === name);
  if (!part) throw new Error(`Missing ${name} on ${group}`);
  return bounds(part);
}

it('matches the Airbus A350-1000 wingspan and overall length', () => {
  const size = bounds(airframe).getSize(new Vector3());
  expect(aircraft.span).toBe(64.75);
  expect(size.x).toBeCloseTo(aircraft.span, 1);
  expect(size.z).toBeCloseTo(73.79, 1);
});

it.each([
  ['L', -10.5],
  ['R', 10.5],
] as const)(
  'aligns the %s nacelle, fan axis and sound source at the engine station',
  (side, station) => {
    const nacelle = materialBounds('Trent_' + side, 'Nacelle');
    const rotor = airframe.getObjectByName('Rotor_' + side)!;
    const pivot = rotor.getWorldPosition(new Vector3());
    const fan = bounds(rotor);
    const center = fan.getCenter(new Vector3());
    expect(nacelle.getCenter(new Vector3()).x).toBeCloseTo(station, 1);
    expect(pivot.x).toBeCloseTo(station, 2);
    expect(nacelle.containsPoint(pivot)).toBe(true);
    expect(fan.containsPoint(pivot)).toBe(true);
    expect(Math.hypot(center.x - pivot.x, center.y - pivot.y)).toBeLessThan(0.005);
    expect(aircraft.audio.turbofans?.stationsM).toContain(station);
  },
);

it.each([
  ['Mat_NavRed', -1],
  ['Mat_NavGreen', 1],
] as const)('centers the configured wing light on the %s lens', (name, sign) => {
  const { rightM, upM, aftM } = aircraft.effects.wingLights;
  const mount = new Vector3(sign * rightM, upM, aftM);
  const lens = materialBounds('WingBox', name).getCenter(new Vector3());
  expect(lens.distanceTo(mount)).toBeLessThan(0.02);
});

it('turns every fan mesh by one eighth of a revolution at 60 rpm over 125 ms', () => {
  const body = airframe.clone();
  const fans = ['L', 'R'].flatMap((side) => meshes(body.getObjectByName('Rotor_' + side)!));
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 4);
  const expected = fans.map((mesh) => mesh.getWorldQuaternion(new Quaternion()).premultiply(turn));
  bindAirbusControls(body)({
    rpm: 60,
    dt: 0.125,
    elapsed: 0.125,
    gearActual: 0,
    flapsActual: 0,
    aileronDeflection: 0,
    elevatorDeflection: 0,
    rudderDeflection: 0,
    throttle: 0,
    weather: 'sky-clear',
    cameraMode: 'chase',
  });
  for (const [i, mesh] of fans.entries()) {
    const actual = mesh.getWorldQuaternion(new Quaternion());
    expect(actual.angleTo(expected[i]!), mesh.name).toBeLessThan(1e-6);
  }
});
