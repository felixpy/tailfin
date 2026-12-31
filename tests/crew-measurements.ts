import { Mesh, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu';
import { expect } from 'vitest';
export function isSkin(object: Object3D | undefined): object is SkinnedMesh {
  return object instanceof SkinnedMesh;
}

export function insideGap(root: Object3D, name: string, region: RegExp) {
  const mesh = root.getObjectByName(name);
  if (!isSkin(mesh)) throw new Error('Missing equipment mesh');
  const index = mesh.geometry.getAttribute('skinIndex');
  const left: number[] = [],
    right: number[] = [];
  for (let i = 0; i < index.count; i++) {
    const bone = mesh.skeleton.bones[index.getX(i)]!.name;
    if (region.test(bone)) (bone.endsWith('R') ? right : left).push(i);
  }
  expect(Math.min(left.length, right.length)).toBeGreaterThan(0);
  const position = new Vector3();
  const x = (i: number) => mesh.getVertexPosition(i, position).applyMatrix4(mesh.matrixWorld).x;
  return () => {
    let min = Infinity,
      max = -Infinity;
    for (const i of right) min = Math.min(min, x(i));
    for (const i of left) max = Math.max(max, x(i));
    return min - max;
  };
}

export const runningTrials = [
  {
    speed: 3,
    knee: [10, 21, 39, 45, 41, 31, 21, 16, 20, 33, 52, 71, 87, 96, 95, 87, 72, 51, 28, 13],
    elbow: [
      110, 109, 104, 98, 99, 108, 117, 125, 129, 128, 121, 112, 99, 88, 88, 94, 99, 104, 106, 109,
    ],
  },
  {
    speed: 4,
    knee: [8, 19, 39, 44, 38, 27, 16, 13, 25, 45, 67, 87, 104, 112, 110, 99, 81, 58, 33, 11],
    elbow: [
      113, 111, 106, 99, 103, 113, 122, 130, 132, 126, 117, 105, 93, 87, 90, 96, 102, 106, 109, 112,
    ],
  },
];

export function limbAngles(point: (name: string) => Vector3) {
  const bend = (a: Vector3, b: Vector3, c: Vector3) =>
    (a.sub(b).negate().angleTo(c.sub(b)) * 180) / Math.PI;
  return {
    knee: bend(point('HipR'), point('KneeR'), point('AnkleR')),
    elbow: bend(point('ArmR'), point('ElbowR'), point('WristR')),
    height: point('Pelvis').y,
  };
}

export function compareRun(
  trial: (typeof runningTrials)[number],
  samples: (ReturnType<typeof limbAngles> & { phase: number })[],
) {
  const poses = trial.knee.map((_, i) => {
    const phase = i / trial.knee.length;
    return samples.reduce((a, b) =>
      Math.abs(a.phase - phase) < Math.abs(b.phase - phase) ? a : b,
    );
  });
  for (const joint of ['knee', 'elbow'] as const) {
    const errors = poses.map((pose, i) => pose[joint] - trial[joint][i]!);
    const rms = Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length);
    expect(rms, joint).toBeLessThan(joint === 'knee' ? 6 : 4);
    expect(Math.max(...errors.map(Math.abs)), joint).toBeLessThan(15);
  }
  const low = poses.reduce((a, b) => (a.height < b.height ? a : b)).phase % 0.5;
  expect(low).toBeGreaterThan(0.1);
  expect(low).toBeLessThan(0.23);
}

function isMesh(object: Object3D): object is Mesh {
  return object instanceof Mesh;
}

export function handClearance(root: Object3D) {
  const pieces: { mesh: Mesh; indices: number[] }[] = [];
  root.traverseVisible((mesh) => {
    if (!isMesh(mesh)) return;
    const indices: number[] = [];
    const skinIndices = mesh.geometry.getAttribute('skinIndex');
    const n = mesh.geometry.getAttribute('position').count;
    for (let i = 0; i < n; i++) {
      if (isSkin(mesh)) {
        const name = mesh.skeleton.bones[skinIndices.getX(i)]!.name;
        if (!/^(?:Pelvis|Root|Spine|Chest|Nape|Helmet|Clavicle|Hip|SeatFold|Knee)/.test(name))
          continue;
      }
      indices.push(i);
    }
    if (indices.length) pieces.push({ mesh, indices });
  });
  expect(pieces.length).toBeGreaterThan(0);
  const hands = ['L', 'R'].flatMap((side) =>
    ['Wrist', 'Middle1', 'Middle3', 'Thumb3'].map((id) => root.getObjectByName(id + side)!),
  );
  const p = new Vector3();
  return () => {
    const points = hands.map((bone) => bone.getWorldPosition(new Vector3()));
    let gap = Infinity;
    for (const { mesh, indices } of pieces) {
      for (const index of indices) {
        mesh.getVertexPosition(index, p).applyMatrix4(mesh.matrixWorld);
        for (const q of points) gap = Math.min(gap, p.distanceToSquared(q));
      }
    }
    return Math.sqrt(gap);
  };
}
