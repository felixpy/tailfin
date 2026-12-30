import { Bone, Group, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { captureRelease } from '@/plugins/builtin/skypark/fall-transfer';
import { buttonOf } from '@/plugins/sdk/rhythm';
import { createSwingMotion } from '@/plugins/builtin/skypark/swing-motion';

function perform(
  stop: 'passive' | 'beforeStand' | 'release' | 'catch' | 'land' | 'recatch' | 'slip',
) {
  const ride = createSwingMotion();
  const { bar } = ride;
  expect(ride.trigger()).toBe(true);
  let peak = 0;
  let turn = 0;
  let descending = false;
  let drift = 0;
  const flyaway = stop === 'slip' || stop === 'recatch';
  const riskErrors = new Set<string>();
  let lead = Infinity;
  for (let i = 0; i < 40 * 100 && !bar.lost; i++) {
    ride.step(0.01);
    peak = Math.max(peak, bar.pose.rise);
    turn = Math.max(turn, bar.pose.flip);
    const view = bar.view;
    if (flyaway && view.last?.trick === 'flyaway' && !bar.rhythm.pending && stop === 'recatch')
      break;
    const p = view.phrase;
    if (!p || stop === 'passive') continue;
    lead = Math.min(lead, p.notes[0]!.at - p.announcedAt!);
    const risk =
      p.trick === 'catchBar' ||
      (p.trick === 'flyaway' && view.index === 1) ||
      (p.trick === 'standBar' && view.index === 2 && view.held);
    if (['flyaway', 'catchBar', 'standBar'].includes(p.trick) && !!view.fallRisk !== risk)
      riskErrors.add(`${p.trick} step ${view.index} expected ${risk}`);
    if (flyaway && p.trick === 'perch') continue;
    if (p.trick === 'flyaway') {
      descending = ride.state.angle * ride.state.omega < 0 && ride.state.pass === 1;
      drift = Math.max(drift, bar.secondsLoose);
      if (stop === 'slip' && view.index === 1) continue;
    }
    if (p.trick === 'standBar' && stop === 'beforeStand') continue;
    if (p.trick === 'catchBar' && stop === 'catch') continue;
    const n = p.notes[view.index]!;
    if (view.clock < n.at) continue;
    if (p.trick === 'standBar' && stop === 'release' && n.kind === 'release') continue;
    const key = buttonOf(n);
    if (key === 'both') {
      bar.rhythm.technique(true, 'left');
      bar.rhythm.technique(true, 'right');
      bar.rhythm.technique(false, 'left');
      bar.rhythm.technique(false, 'right');
    } else if (!view.partial || view.clock - view.partial.at >= 0.12) {
      bar.rhythm.technique(n.kind !== 'release', key);
      if (n.kind !== 'hold') bar.rhythm.technique(false, key);
    }
    if (bar.rhythm.view.last?.trick === 'catchBar' && !bar.rhythm.pending) break;
  }
  expect([...riskErrors]).toEqual([]);
  return { bar, peak, lead, turn, descending, drift };
}

describe('Trapeze release', () => {
  it('leaves an idle rider hanging without issuing any misses', () => {
    const { bar, peak } = perform('passive');
    expect(peak).toBe(0);
    expect(bar.lost).toBe(false);
    expect(bar.rhythm.view.last).toBeUndefined();
  });
  it.each(['slip', 'recatch'] as const)(
    'performs a full flyaway from a hang before a %s',
    (finish) => {
      const { bar, turn, peak, descending, drift } = perform(finish);
      expect(descending).toBe(true);
      expect(drift > 0.15).toBe(finish === 'slip');
      expect(peak).toBe(0);
      expect(turn).toBe(1);
      expect(bar.lost).toBe(finish === 'slip');
      expect(bar.rhythm.view.last).toMatchObject({
        trick: 'flyaway',
        grade: finish === 'slip' ? 'miss' : 'perfect',
      });
      expect(bar.pose.reaching).toBe(finish === 'slip' ? 1 : 0);
      bar.reset();
      expect(bar.view.fallRisk).toBeUndefined();
      expect(bar.pose).toMatchObject({ flip: 0, fold: 0, reaching: 0 });
    },
  );
  it('requires a catch only after a committed stand', () => {
    const { bar, peak } = perform('beforeStand');
    expect(peak).toBe(0);
    expect(bar.lost).toBe(false);
  });
  it.each([
    ['release', 'standBar'],
    ['catch', 'catchBar'],
  ] as const)('drops the athlete on a missed %s and clears the risk on reset', (stop, trick) => {
    const { bar } = perform(stop);
    expect(bar.lost).toBe(true);
    expect(bar.rhythm.view.last).toMatchObject({ trick, grade: 'miss', points: 0 });
    expect(bar.secondsLoose).toBeGreaterThanOrEqual(0.39);
    bar.reset();
    expect(bar.lost).toBe(false);
    expect(bar.secondsLoose).toBe(0);
  });
  it('credits the catch once the athlete has returned to the bar', () => {
    const { bar, peak, lead } = perform('land');
    expect(lead).toBeGreaterThan(1);
    expect(peak).toBe(1);
    expect(bar.lost).toBe(false);
    expect(bar.pose.rise).toBe(0);
    expect(bar.rhythm.view.last).toMatchObject({ trick: 'catchBar', grade: 'perfect' });
  });
});

function skeleton(x: number) {
  const root = new Group();
  root.position.set(x, 10300, -39);
  root.rotation.set(0.2, x * 0.017, 0.13);
  const pelvis = new Bone(),
    knee = new Bone();
  pelvis.name = 'Pelvis';
  knee.name = 'KneeL';
  knee.position.set(0.1, -0.42, 0);
  pelvis.position.y = 0.92;
  pelvis.rotation.z = x * 0.015;
  knee.rotation.x = x * 0.023;
  pelvis.add(knee);
  root.add(pelvis);
  root.updateMatrixWorld(true);
  return { root, pelvis, knee };
}
const world = (bone: Bone) => bone.getWorldPosition(new Vector3());
const orientation = (bone: Bone) => bone.getWorldQuaternion(new Quaternion());

describe('Moving from swing to skydive', () => {
  it('preserves the last world pose across ship frames without overwriting the destination animation', () => {
    const from = skeleton(-54),
      to = skeleton(19);
    const pivot = world(from.pelvis);
    const lens = new PerspectiveCamera();
    lens.position.copy(pivot).add(new Vector3(0, 2, 4));
    const release = captureRelease(pivot, from.pelvis, lens, false);
    const saved = [world(to.pelvis), world(to.knee)];
    const savedKnee = orientation(to.knee);
    const transfer = release.bind(to.pelvis);
    transfer.blend(0, pivot);
    expect(world(to.knee).distanceTo(world(from.knee))).toBeLessThan(0.00001);
    expect(orientation(to.knee).angleTo(orientation(from.knee))).toBeLessThan(0.00001);
    from.root.position.z += 44;
    transfer.restore();
    expect(world(to.pelvis).distanceTo(saved[0]!)).toBeLessThan(0.00001);
    expect(world(to.knee).distanceTo(saved[1]!)).toBeLessThan(0.00001);
    expect(orientation(to.knee).angleTo(savedKnee)).toBeLessThan(0.00001);
    transfer.blend(1, pivot);
    expect(world(to.knee).distanceTo(saved[1]!)).toBeLessThan(0.00001);
  });

  it('stays outside the athlete even when the next camera approaches from the opposite side', () => {
    const body = new Vector3(87, 10123, 43);
    const from = new PerspectiveCamera(74, 2, 0.04);
    from.position.copy(body).add(new Vector3(0, 0, 7));
    from.lookAt(body);
    const to = new PerspectiveCamera(52, 2, 0.12);
    const view = captureRelease(body, undefined, from, false).bind();
    const angles = [];
    for (let i = 0; i <= 105; i++) {
      body.x += 1.5;
      to.position.copy(body).add(new Vector3(0, 0, -3));
      to.lookAt(body);
      to.fov = 52;
      const active = view.frame(i * 0.01, body, to, false);
      angles.push(to.fov);
      expect(active).toBe(i < 104);
      expect(to.position.distanceTo(body)).toBeGreaterThan(2.99);
      expect(
        to.getWorldDirection(new Vector3()).dot(body.clone().sub(to.position).normalize()),
      ).toBeCloseTo(1, 6);
    }
    expect(angles[0]).toBe(74);
    expect(angles.at(-1)).toBe(52);
  });

  it('honours an explicit change of perspective during the transition', () => {
    const body = new Vector3(0, 2000, 0);
    const lens = new PerspectiveCamera(79, 2, 0.035);
    lens.position.copy(body).add(new Vector3(0, 0.81, 0.07));
    const transfer = captureRelease(body, undefined, lens, true).bind();
    const original = lens.position.clone();
    lens.position.copy(body);
    expect(transfer.frame(0, body, lens, true)).toBe(true);
    expect(lens.position.distanceTo(original)).toBeLessThan(0.0001);
    expect(transfer.frame(0.1, body, lens, false)).toBe(false);
    expect(transfer.frame(0.2, body, lens, true)).toBe(false);
  });
});
