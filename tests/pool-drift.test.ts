import { Group, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { poolDrift } from '@/plugins/sdk/pool/pool-drift';
import { swimmerContacts } from '@/plugins/sdk/pool/floating-gear';
import { poseSwimmer } from '@/plugins/sdk/pool/swim-avatar';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { swimmer } from './pool-swimmer';
import { waterDatum, stairwell } from '@/plugins/sdk/pool/pool-entry';
import { x as divider } from '@/plugins/sdk/pool/lane-axis';

it.each([
  ['corona', 5],
  ['sky-gate', 5],
  ['nadir', 4],
  ['selene', 0],
] as const)(
  '%s keeps a clear lane and a waterline on each prop, independent of frame rate',
  (id, count) => {
    const normal = poolDrift(id),
      slow = poolDrift(id),
      fast = poolDrift(id);
    expect(normal.rafts).toHaveLength(count);
    for (const [hz, pool] of [
      [60, normal],
      [20, slow],
      [144, fast],
    ] as const) {
      for (let i = 0; i < 10 * hz; i++) pool.step(1 / hz);
    }
    for (const [index, b] of normal.rafts.entries()) {
      for (const version of [slow, fast]) {
        const v = version.rafts[index]!;
        expect(Math.hypot(v.x - b.x, v.z - b.z)).toBeLessThan(0.003);
        expect(v.lift).toBeCloseTo(b.lift, 4);
      }
      expect(b.wet.x).toBe(b.x);
      expect(b.wet.y).toBe(-b.z - 1.5);
      expect(Math.abs(b.lift)).toBeLessThan(0.021);
      expect(b.motion.z).toBe(b.vx);
      expect(b.motion.w).toBe(-b.vz);
      expect(Math.hypot(b.x - b.homeX, b.z - b.homeZ)).toBeGreaterThan(0.016);
    }
    const freeze = JSON.stringify(normal.rafts);
    for (const dt of [0, -0.01, Number.NaN, Number.POSITIVE_INFINITY]) normal.step(dt);
    expect(JSON.stringify(normal.rafts)).toEqual(freeze);
  },
);

it('clears the swimmer at the surface but allows a diver to pass below', () => {
  const idle = poolDrift('corona'),
    free = poolDrift('corona'),
    active = poolDrift('corona');
  const head = new Vector3(-2.11, waterDatum + 0.074, 4.51),
    hips = head.clone();
  for (let i = 0; i < 168; i++) {
    head.z -= 1.32 / 60;
    hips.copy(head).z += 0.57;
    idle.step(1 / 60);
    active.step(1 / 60, head, hips);
    free.step(1 / 60, head.clone().setY(waterDatum - 0.8), hips);
  }
  expect(free.rafts).toEqual(idle.rafts);
  for (const [i, body] of active.rafts.slice(0, 2).entries()) {
    const prev = idle.rafts[i]!;
    expect(Math.hypot(body.x - prev.x, body.z - prev.z)).toBeGreaterThan(0.29);
    expect(Math.hypot(body.x - head.x, body.z - head.z)).toBeGreaterThan(body.r + 0.28);
  }
  for (let i = 0; i < 120; i++) active.step(1 / 60);
  expect(active.rafts[0]!.wet.w).toBeLessThan(0.19);
});

it('does not wedge a ball between a lane float and the swimmer', () => {
  const pool = poolDrift('nadir');
  const b = pool.rafts.find((a) => a.kind === 'ball')!;
  b.x = divider - 0.195 - b.r;
  const head = new Vector3(b.x - 0.3, waterDatum + 0.14, b.z);
  for (let i = 0; i < 32; i++) pool.step(1 / 60, head, head);
  expect(b.x + b.r).toBeLessThan(divider - 0.19);
  expect(Math.abs(b.z - head.z)).toBeGreaterThan(0.36);
});

it('tracks the live swimming rig in pool space at cruising altitude and drops an inactive pose', async () => {
  const pool = new Group();
  const { root, model } = await swimmer();
  pool.position.set(-1200, 9450, 3801);
  pool.rotation.set(-0.22, 1.94, 0.078);
  pool.add(root);
  const eye = new Vector3(-0.47, 0.098, 2.73);
  const motion = poolMotion(eye, waterDatum);
  motion.reset();
  const pose = poseSwimmer(model, root);
  const locate = swimmerContacts();
  let reach = 0,
    initialSweep = 0;
  for (let i = 0; i < 42; i++) {
    motion.step(1 / 30, { pitchAxis: 1, rollAxis: 0, throttleAxis: 0 }, 0);
    pose(motion, eye, 0, 1 / 30, i / 30);
    root.updateWorldMatrix(true, true);
    const points = locate(root)!;
    const hand = points.find((p) => p.joint.name === 'Middle3L')!;
    const skull = points.find((p) => p.joint.name === 'Helmet')!;
    expect(skull.to.distanceTo(eye)).toBeLessThan(0.36);
    if (!i) initialSweep = hand.from.distanceTo(hand.to);
    reach = Math.max(reach, eye.z - hand.to.z);
  }
  expect(initialSweep).toBe(0);
  expect(reach).toBeGreaterThan(0.47);
  root.visible = false;
  expect(locate(root)).toBeUndefined();
  root.visible = true;
  for (const p of locate(root)!) expect(p.from).toEqual(p.to);
});

it('fits the contact points to the skinned thumbs and fingertips during a stroke', async () => {
  const { root, model, skin } = await swimmer();
  const eye = new Vector3(-0.47, 0.098, 2.73);
  const motion = poolMotion(eye, waterDatum);
  motion.reset();
  const pose = poseSwimmer(model, root);
  const locate = swimmerContacts();
  const indices = skin.geometry.getAttribute('skinIndex');
  const vertices: number[] = [];
  for (let i = 0; i < indices.count; i++) {
    const name = skin.skeleton.bones[indices.getX(i)]!.name;
    if (/^(Thumb[23]|Index3|Middle3|Little3)[LR]$/.test(name)) vertices.push(i);
  }
  expect(vertices.length).toBeGreaterThan(1000);
  const p = new Vector3();
  let margin = 0;
  for (let i = 0; i < 21; i++) {
    motion.step(1 / 30, { pitchAxis: 1, rollAxis: 0, throttleAxis: 0 }, 0);
    pose(motion, eye, 0, 1 / 30, i / 30);
    root.updateMatrixWorld(true);
    const points = locate(root)!;
    for (const j of vertices) {
      skin.getVertexPosition(j, p).applyMatrix4(skin.matrixWorld);
      let d = Infinity;
      for (const q of points) d = Math.min(d, p.distanceTo(q.to) - q.radius);
      margin = Math.max(margin, d);
    }
  }
  expect(margin).toBeLessThan(0.009);
});

it.each([30, 60, 120])('keeps the bow wave gentle until the palm meets the tube at %i Hz', (hz) => {
  const pool = poolDrift('sky-gate');
  const ring = pool.rafts.find((body) => body.kind === 'ring')!;
  const start = ring.z + ring.r + 0.275;
  const p = new Vector3(ring.x, waterDatum + 0.096, start);
  const palm = { from: p.clone(), to: p, radius: 0.04 };
  const head = p.clone(),
    hips = p.clone();
  let drift = 0;
  for (let i = 1; i <= hz * 0.5; i++) {
    palm.from.copy(p);
    p.z = start - i / hz;
    head.z = p.z + 0.55;
    hips.z = head.z + 0.6;
    pool.step(1 / hz, head, hips, [palm]);
    if (i / hz < 0.23) drift = Math.max(drift, Math.abs(ring.z - ring.homeZ));
    expect(p.z - ring.z).toBeGreaterThan(ring.r + palm.radius - 0.012);
  }
  expect(drift).toBeLessThan(0.011);
  expect(ring.homeZ - ring.z).toBeGreaterThan(0.245);
  expect(ring.vz).toBeLessThan(-0.55);
});

it.each([30, 60, 120])(
  'slides the ring off a rising shoulder without blocking a submerged pass at %i Hz',
  (hz) => {
    const pool = poolDrift('sky-gate');
    const ring = pool.rafts.find((body) => body.kind === 'ring')!;
    const p = new Vector3(ring.x - 0.08, waterDatum - 0.87, ring.z);
    const shoulder = { from: p.clone(), to: p, radius: 0.103 };
    let drift = 0;
    for (let i = 1; i <= hz * 0.8; i++) {
      shoulder.from.copy(p);
      p.y = Math.min(waterDatum + 0.025, waterDatum - 0.87 + (i / hz) * 1.47);
      pool.step(1 / hz, p, p, [shoulder]);
      if (p.y < waterDatum - 0.4) drift = Math.max(drift, Math.abs(ring.x - ring.homeX));
      const d = Math.hypot(ring.x - p.x, ring.z - p.z);
      const h =
        p.y -
        waterDatum -
        ring.lift -
        0.096 +
        (ring.x - p.x) * ring.roll -
        (ring.z - p.z) * ring.pitch;
      const gap = Math.hypot((d - 0.338) * 0.88, h) - 0.104 - shoulder.radius;
      expect(gap).toBeGreaterThan(-0.018);
    }
    expect(drift).toBeLessThan(0.012);
    expect(ring.x - p.x).toBeGreaterThan(0.56);
  },
);

it('allows the hand past a short edge before a glancing push turns the board', () => {
  const pool = poolDrift('nadir');
  const board = pool.rafts.find((a) => a.kind === 'board')!;
  const c = Math.cos(board.yaw),
    s = Math.sin(board.yaw);
  const origin = new Vector3(board.x, waterDatum + 0.015, board.z);
  const lateral = new Vector3(c, 0, -s);
  const along = new Vector3(s, 0, c);
  const p = origin.clone().addScaledVector(lateral, 0.305).addScaledVector(along, 0.092);
  const hand = { from: p.clone(), to: p, radius: 0.043 };
  const stroke = (n: number) => {
    for (let i = 0; i < n; i++) {
      hand.from.copy(p);
      p.addScaledVector(lateral, -0.01);
      pool.step(1 / 60, undefined, undefined, [hand]);
    }
  };
  stroke(9);
  expect(Math.hypot(board.x - origin.x, board.z - origin.z)).toBeLessThan(0.004);
  stroke(10);
  expect((board.x - origin.x) * c - (board.z - origin.z) * s).toBeLessThan(-0.07);
  expect(Math.abs(board.spin)).toBeGreaterThan(0.25);
});

it.each([30, 60, 120])(
  'lets a ball roll clear of a shoulder rising directly underneath at %i Hz',
  (hz) => {
    const pool = poolDrift('corona');
    const ball = pool.rafts.find((a) => a.kind === 'ball')!;
    const p = new Vector3(ball.x, waterDatum - 0.64, ball.z);
    const shoulder = { from: p.clone(), to: p, radius: 0.103 };
    let gap = Infinity;
    for (let i = 1; i <= hz * 0.5; i++) {
      shoulder.from.copy(p);
      p.y = Math.min(waterDatum + 0.06, waterDatum - 0.64 + (i / hz) * 1.67);
      pool.step(1 / hz, undefined, undefined, [shoulder]);
      const d = Math.hypot(ball.x - p.x, ball.z - p.z, waterDatum + ball.lift + 0.18 - p.y);
      gap = Math.min(gap, d - ball.r - shoulder.radius);
    }
    expect(gap).toBeGreaterThan(-0.012);
    expect(Math.hypot(ball.x - p.x, ball.z - p.z)).toBeGreaterThan(0.29);
  },
);

it.each(['corona', 'sky-gate', 'nadir'])(
  'keeps every %s item off the others, the coping and the stair rails',
  (id) => {
    const pool = poolDrift(id);
    const [a, b] = pool.rafts;
    Object.assign(a!, { x: 1.07, z: 5.02, vx: 5 });
    Object.assign(b!, { x: 1.07, z: 5.02, vx: 3 });
    const head = new Vector3(0, waterDatum, 0);
    let margin = Infinity;
    const stairX = stairwell.x - stairwell.steps * stairwell.going;
    for (let i = 0; i < 1050; i++) {
      const time = i / 30;
      head.x = 2.09 * Math.cos(time);
      head.z = 4.31 * Math.sin(time * 0.78) + 1.33;
      pool.step(1 / 30, head, head);
      for (const [k, body] of pool.rafts.entries()) {
        const { x, z, r } = body;
        const step = Math.hypot(
          Math.min(x - stairX, 0),
          Math.max(Math.abs(z - stairwell.z) - stairwell.half, 0),
        );
        const wall = id === 'nadir' ? divider - 0.18 : 3.76;
        margin = Math.min(margin, wall - x - r, 3.8 + x - r, z + 9 - r, 6 - z - r, step - r);
        for (const other of pool.rafts.slice(k + 1))
          margin = Math.min(margin, Math.hypot(x - other.x, z - other.z) - r - other.r);
      }
    }
    expect(margin).toBeGreaterThan(-0.002);
  },
);
