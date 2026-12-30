import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three/webgpu';
import type { JumpPose, ShipContext } from './spec';
import type { ramAirWing } from './canopy-wing';

const up = new Vector3(0, 1, 0);
const profile = [
  [0.016, 0.212],
  [0.046, 0.219],
  [0.126, 0.212],
  [0.211, 0.179],
  [0.271, 0.128],
  [0.302, 0.064],
  [0.305, 0.018],
  [0.297, 0],
] as const;

function drogue() {
  const vertex: number[] = [];
  const pigment: number[] = [];
  const index: number[] = [];
  const tint = new Color();
  function point(angle: number, radius: number, y: number, color: number, light = 1) {
    const slot = vertex.length / 3;
    vertex.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
    tint.setHex(color).multiplyScalar(light);
    pigment.push(tint.r, tint.g, tint.b);
    return slot;
  }
  for (let gore = 0; gore < 8; gore++) {
    const a = (gore * Math.PI) / 4;
    const fabric = gore < 2 ? 0xf36219 : 0xffefca;
    for (let i = 0; i <= 5; i++) {
      const angle = a + (i * Math.PI) / 20;
      const puff = Math.sin((i * Math.PI) / 5);
      for (let row = 0; row < profile.length; row++) {
        const [r, y] = profile[row]!;
        const k = point(
          angle,
          r * (1 + 0.073 * puff),
          y * (1 + (0.1 * puff * r) / 0.3),
          row === profile.length - 1 || row < 2 ? 0x273044 : fabric,
          0.75 + 0.25 * puff,
        );
        if (!i || !row) continue;
        const prev = k - profile.length;
        index.push(prev - 1, prev, k - 1, k - 1, prev, k);
      }
    }
    const k = point(a - 0.019, 0.297, 0, 0x53525a);
    point(a + 0.019, 0.297, 0, 0x53525a);
    point(a + 0.42, 0.008, -0.211, 0x53525a);
    point(a - 0.42, 0.008, -0.211, 0x53525a);
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new Float32BufferAttribute(vertex, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(pigment, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function pilotChute({ bag }: ShipContext, wing: ReturnType<typeof ramAirWing>) {
  const root = new Group();
  root.name = 'Pilot chute';
  const pilot = new Mesh(
    bag.track(drogue()),
    bag.track(new MeshStandardMaterial({ roughness: 0.72, vertexColors: true, side: DoubleSide })),
  );
  const tape = new Mesh(
    bag.track(new CylinderGeometry(0.0048, 0.0048, 1, 6)),
    bag.track(new MeshStandardMaterial({ color: 0x252d3d, roughness: 0.83 })),
  );
  pilot.name = 'Vented pilot canopy';
  tape.name = 'Extraction bridle';
  root.add(pilot, tape);
  const start = new Vector3(),
    end = new Vector3(),
    tow = new Vector3();
  const wake = new Vector3();
  function extract(state: JumpPose, hand: Vector3) {
    const { deployment: d, time, turn } = state;
    const released = MathUtils.smoothstep(d, 0.171, 0.248);
    const bloom = MathUtils.smoothstep(d, 0.175, 0.224);
    const deflate = MathUtils.smoothstep(d, 0.34, 0.514);
    const trail = MathUtils.smoothstep(d, 0.38, 0.87);
    wing.apex(start);
    const flick = Math.sin(7.4 * time) + 0.49 * Math.sin(12.3 * time);
    wake.set(-0.16 * turn + 0.026 * flick, 0.33 + 0.026 * Math.cos(6.7 * time), 1);
    tow
      .set(
        1.36 * (1 - MathUtils.smoothstep(d, 0.211, 0.317)),
        1,
        (state.wingsuit ? 0.62 : 0.32) + 0.74 * deflate,
      )
      .lerp(wake, trail)
      .normalize();
    end
      .copy(start)
      .addScaledVector(tow, state.wingsuit ? 2.06 : 1.48)
      .lerp(hand, 1 - released);
    const distance = tow.subVectors(end, start).length();
    tow.normalize();
    tape.position.lerpVectors(start, end, 0.5);
    tape.quaternion.setFromUnitVectors(up, tow);
    tape.scale.y = Math.max(distance, 0.001);
    const radius = 0.026 + 0.974 * bloom * (1 - deflate) + deflate * (0.093 + 0.016 * flick);
    const length = 0.043 + 0.957 * bloom - 0.21 * deflate;
    pilot.position.copy(end).addScaledVector(tow, 0.211 * length);
    pilot.quaternion.copy(tape.quaternion);
    pilot.scale.set(radius, length, radius);
  }
  return { root, extract };
}
