import { Line3, Quaternion, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { clamber, exitPath } from '@/plugins/sdk/pool/swim-exit';
import { bindSwimSkin } from '@/plugins/sdk/pool/swim-skin';
import { swimmer } from './pool-swimmer';

it('clears the lead thigh with the forearm without reversing the knee on the way out', async () => {
  const { root, model, byName } = await swimmer();
  const move = clamber(model, root),
    path = exitPath();
  const eye = new Vector3(),
    from = new Vector3(),
    p = new Vector3(),
    q = new Vector3();
  const arm = new Line3(),
    thigh = new Line3(),
    last = new Vector3(),
    previousHeel = new Vector3();
  let gap = Infinity,
    step = 0,
    heelStep = 0;
  for (const to of [new Vector3(0, 0, -9.32), new Vector3(0, 0, 6.36), new Vector3(4.17, 0, 0)]) {
    path.begin(to);
    for (let i = 0; i <= 120; i++) {
      path.step(eye, from, to, (0.904 * i) / 120);
      move(path.motion);
      root.updateMatrixWorld(true);
      byName.get('ElbowR')!.getWorldPosition(arm.start);
      byName.get('WristR')!.getWorldPosition(arm.end);
      byName.get('HipR')!.getWorldPosition(thigh.start);
      byName.get('KneeR')!.getWorldPosition(thigh.end);
      if (i) step = Math.max(step, last.distanceTo(thigh.end));
      last.copy(thigh.end);
      byName.get('AnkleL')!.getWorldPosition(p);
      if (i) heelStep = Math.max(heelStep, p.distanceTo(previousHeel));
      previousHeel.copy(p);
      for (let k = 0; k <= 20; k++) {
        thigh.at(k / 20, p);
        gap = Math.min(gap, arm.closestPointToPoint(p, true, q).distanceTo(p));
      }
    }
  }
  expect(gap).toBeGreaterThan(0.12);
  expect(step).toBeLessThan(0.07);
  expect(heelStep).toBeLessThan(0.055);
});

it('spreads the torso bend across the ribs throughout the last palm press', async () => {
  const { root, model, skin } = await swimmer();
  const move = clamber(model, root);
  const path = exitPath();
  const to = new Vector3(0, 0, -9.37),
    eye = new Vector3(),
    from = new Vector3();
  const rest = skin.geometry.getAttribute('position');
  const index = skin.geometry.index!;
  const ribs = new Map<number, Vector3>();
  const edges: [Vector3, Vector3, number][] = [];
  for (let i = 0; i < rest.count; i++) {
    const x = Math.abs(rest.getX(i)),
      y = rest.getY(i);
    if (x > 0.075 && x < 0.162 && y > 1.104 && y < 1.265)
      ribs.set(i, new Vector3().fromBufferAttribute(rest, i));
  }
  for (let i = 0; i < index.count; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = ribs.get(index.getX(i + k));
      const b = ribs.get(index.getX(i + ((k + 1) % 3)));
      if (a && b && a.distanceTo(b) > 0.005) edges.push([a, b, a.distanceTo(b)]);
    }
  path.begin(to);
  let stretch = 0;
  for (let i = 49; i <= 78; i++) {
    path.step(eye, from, to, (i * 0.904) / 100);
    move(path.motion);
    root.updateMatrixWorld(true);
    for (const [id, p] of ribs) skin.getVertexPosition(id, p);
    for (const [a, b, length] of edges) stretch = Math.max(stretch, a.distanceTo(b) / length);
  }
  expect(edges.length).toBeGreaterThan(0);
  expect(stretch).toBeLessThan(2.5);
});

it('plants both sides of the palm and hinges at the hip without folding the head into the knee', async () => {
  const { root, model, byName, skin } = await swimmer();
  const move = clamber(model, root);
  bindSwimSkin(skin);
  const path = exitPath();
  const to = new Vector3(0, 0, -9.32),
    eye = new Vector3(),
    from = new Vector3(),
    p = new Vector3();
  path.begin(to);
  const rest = skin.geometry.getAttribute('position');
  const ids = Array.from({ length: rest.count }, (_, i) => i);
  const hands = (['L', 'R'] as const).map((side) => {
    const sign = side === 'L' ? -1 : 1;
    const hand = ids.filter((i) => sign * rest.getX(i) > 0.775);
    return {
      side,
      heel: hand.filter((i) => Math.abs(rest.getX(i)) < 0.835),
      fingers: hand.filter((i) => Math.abs(rest.getX(i)) > 0.904),
    };
  });
  const joint = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
  const point = (i: number) => skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld);
  const forearms = ids.filter((i) => {
    const x = Math.abs(rest.getX(i));
    return x > 0.397 && x < 0.775 && rest.getY(i) > 1.2;
  });
  let supportGap = Infinity,
    penetration = 0;
  for (let i = 0; i <= 76; i++) {
    path.step(eye, from, to, (0.904 * i) / 100);
    move(path.motion);
    root.updateMatrixWorld(true);
    skin.skeleton.update();
    if (i < 30)
      for (const index of forearms) {
        const { y, z } = point(index);
        penetration = Math.max(penetration, Math.min(-9 - z, -y));
      }
    if (i < 14) continue;
    for (const { side, heel, fingers } of hands) {
      if (i > (side === 'L' ? 66 : 44)) continue;
      const wrist = joint('Wrist' + side);
      let inner = Infinity,
        outer = Infinity,
        tips = Infinity;
      for (const index of heel) {
        const { x, y } = point(index);
        if (x < wrist.x) inner = Math.min(inner, y);
        else outer = Math.min(outer, y);
      }
      for (const index of fingers) tips = Math.min(tips, point(index).y);
      expect(Math.max(Math.abs(inner), Math.abs(outer), Math.abs(tips))).toBeLessThan(0.0015);
    }
    if (i < 48) continue;
    const head = joint('Helmet'),
      knee = joint('KneeR');
    expect(head.y - knee.y).toBeGreaterThan(0.15);
    expect(knee.z - head.z).toBeGreaterThan(0.16);
    if (i >= 61 && i <= 66)
      supportGap = Math.min(supportGap, joint('AnkleR').z - joint('WristL').z);
  }
  expect(penetration).toBeLessThan(0.001);
  expect(supportGap).toBeGreaterThan(0.15);
  expect(Math.abs(joint('HipR').x - joint('AnkleR').x)).toBeLessThan(0.08);
});

it('loads the front foot before lifting the palm, then steps through on the far foot', async () => {
  const { root, model, byName, skin } = await swimmer();
  const move = clamber(model, root);
  bindSwimSkin(skin);
  const path = exitPath();
  const to = new Vector3(0, 0, -9.32),
    from = new Vector3(),
    eye = new Vector3();
  path.begin(to);
  const sample = (t: number) => {
    path.step(eye, from, to, t * 0.904);
    move(path.motion);
    root.updateMatrixWorld(true);
    skin.skeleton.update();
  };
  const joint = (name: string) => byName.get(name)!.getWorldPosition(new Vector3());
  const handBend = (side: string) => {
    const wrist = joint('Wrist' + side);
    return joint('Middle3' + side)
      .sub(wrist)
      .angleTo(wrist.sub(joint('Elbow' + side)));
  };
  const indices = skin.geometry.getAttribute('skinIndex');
  const positions = skin.geometry.getAttribute('position');
  const ids = Array.from({ length: indices.count }, (_, i) => i);
  const foot = (side: string) =>
    ids.filter((i) => skin.skeleton.bones[indices.getX(i)]!.name === 'Ankle' + side);
  const palm = ids.filter((i) => positions.getX(i) < -0.766);
  const front = foot('R'),
    back = foot('L');
  const p = new Vector3();
  const pads = (part: number[]) => {
    const toFoot = skin.skeleton.boneInverses[indices.getX(part[0]!)]!.clone().multiply(
      skin.bindMatrix,
    );
    const along = (i: number) => p.fromBufferAttribute(positions, i).applyMatrix4(toFoot).y;
    return {
      heel: part.filter((i) => along(i) < 0.015),
      ball: part.filter((i) => along(i) > 0.055 && along(i) < 0.155),
    };
  };
  const firstFoot = pads(front),
    nextFoot = pads(back);
  const low = (region: number[]) => {
    const contact = new Vector3(0, Infinity, 0);
    for (const i of region) {
      skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld);
      if (p.y < contact.y) contact.copy(p);
    }
    return contact;
  };

  sample(0.604);
  const tip = low(firstFoot.ball);
  const heel = low(firstFoot.heel);
  expect(Math.abs(heel.y)).toBeLessThan(0.001);
  expect(heel.z - tip.z).toBeGreaterThan(0.085);
  const bearing = front.filter(
    (i) => skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).y < 0.002,
  );
  expect(bearing.length).toBeGreaterThan(16);
  const hand = low(palm);
  expect(Math.abs(tip.y)).toBeLessThan(0.001);
  expect(-tip.z - 9).toBeGreaterThan(0.15);
  expect(-tip.z - 9).toBeLessThan(0.29);
  expect(Math.abs(hand.y)).toBeLessThan(0.001);
  expect(joint('HipR').z).toBeGreaterThan(joint('AnkleR').z);
  let drift = 0;
  const straight = new Quaternion();
  for (let i = 61; i <= 86; i++) {
    sample(i / 100);
    expect(low(firstFoot.ball).distanceTo(tip)).toBeLessThan(0.001);
    expect(low(firstFoot.heel).distanceTo(heel)).toBeLessThan(0.001);
    if (i <= 66) drift = Math.max(drift, low(palm).distanceTo(hand));
    expect(handBend('L')).toBeLessThan(1.42);
    expect(handBend('R')).toBeLessThan(0.43);
    expect(byName.get('AnkleR')!.quaternion.angleTo(straight)).toBeLessThan(0.91);
    expect(byName.get('AnkleL')!.quaternion.angleTo(straight)).toBeLessThan(0.75);
  }
  expect(drift).toBeLessThan(0.001);
  sample(0.66);
  expect(joint('HipR').z).toBeLessThan(joint('AnkleR').z);
  sample(0.71);
  expect(low(palm).y).toBeGreaterThan(0.032);
  expect(low(back).y).toBeGreaterThan(0.045);
  sample(0.865);
  const rear = low(nextFoot.ball);
  expect(Math.abs(low(nextFoot.heel).y)).toBeLessThan(0.001);
  expect(Math.abs(rear.y)).toBeLessThan(0.001);
  expect(low(firstFoot.ball).distanceTo(tip)).toBeLessThan(0.001);
  sample(0.925);
  expect(low(nextFoot.ball).distanceTo(rear)).toBeLessThan(0.001);
  expect(low(front).y).toBeGreaterThan(0.025);
});

it('keeps the fitted skin in the same local pose at cruising altitude', async () => {
  const { root, skin, model, byName } = await swimmer();
  const move = clamber(model, root);
  const path = exitPath(),
    to = new Vector3(0, 0, -9.32);
  path.begin(to);
  path.step(new Vector3(), new Vector3(), to, 0.55);
  move(path.motion);
  root.updateMatrixWorld(true);
  const meshPoints = skin.geometry.getAttribute('position');
  const samples = Array.from({ length: Math.floor(meshPoints.count / 113) }, (_, i) => i * 113);
  const expected = samples.map((i) => skin.getVertexPosition(i, new Vector3()));
  const wrist = byName.get('WristL')!;
  const localWrist = root.worldToLocal(wrist.getWorldPosition(new Vector3()));
  bindSwimSkin(skin);
  root.position.set(-1342, 10495, -3689);
  root.rotation.set(0.081, 0.28, -0.31);
  root.updateMatrixWorld(true);
  skin.skeleton.update();
  const max = Math.max(
    ...samples.map((i, j) => skin.getVertexPosition(i, new Vector3()).distanceTo(expected[j]!)),
  );
  expect(max).toBeLessThan(0.00001);
  expect(Math.max(...skin.skeleton.boneMatrices!.map(Math.abs))).toBeLessThan(4);
  expect(
    root.localToWorld(localWrist).distanceTo(wrist.getWorldPosition(new Vector3())),
  ).toBeLessThan(1e-7);
});
