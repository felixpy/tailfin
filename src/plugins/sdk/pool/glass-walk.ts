import type { Node } from 'three/webgpu';
import { float, step, uv, vec3 } from 'three/tsl';
import { apertures } from './shell-dimensions';

export const gallery = {
  outside: -7.16,
  inside: -4.2,
  front: -9.4,
  rear: 5.98,
  rib: (apertures[1][1] + apertures[2][0]) * 0.5,
  apron: 0.037,
  outerShoe: 0.139,
  join: 0.017,
  thickness: 0.094,
};

const { front, rear, apron, rib, join } = gallery;
const divide = (start: number, end: number, count: number) =>
  Array.from({ length: count - 1 }, (_, i) => start + (end - start) * ((i + 1) / count));

export const expansionJoints = [...divide(front + apron, -rib, 2), ...divide(-rib, rib, 5)];
export const seal = 0.008;
const supports = [
  { z: front, width: apron },
  ...expansionJoints.map((z) => ({ z, width: seal })),
  { z: -rib, width: join },
  { z: rib, width: join },
  { z: rear, width: apron },
].toSorted((a, b) => a.z - b.z);

type F = Node<'float'>;
type V = Node<'vec3'>;

type Vertex = (x: number, z: number, etch: number, edge: number) => number;
type Profile = readonly [number, number, number];

function traction(x: number): Profile[] {
  return [
    [x - 0.009, 0, 0],
    [x - 0.008, 1, 0],
    [x - 0.004, 1, 0],
    [x - 0.003, 0, 0],
    [x + 0.003, 0, 0],
    [x + 0.004, 1, 0],
    [x + 0.008, 1, 0],
    [x + 0.009, 0, 0],
  ];
}

export function glassPanes(add: Vertex, indices: number[]) {
  const { outside, inside, outerShoe } = gallery;
  const left = outside + outerShoe,
    right = inside - apron;
  const xs: Profile[] = [
    [left, 0, 1],
    [left + 0.009, 0, 0.46],
    [left + 0.036, 0, 0],
    ...traction(left + 0.171),
    ...traction(right - 0.171),
    [right - 0.036, 0, 0],
    [right - 0.009, 0, 0.46],
    [right, 0, 1],
  ];
  for (let k = 1; k < supports.length; k++) {
    const from = supports[k - 1]!,
      to = supports[k]!;
    const a = from.z + from.width,
      b = to.z - to.width;
    const zs = [
      [a, 1],
      [a + 0.009, 0.46],
      [a + 0.036, 0],
      [b - 0.036, 0],
      [b - 0.009, 0.46],
      [b, 1],
    ] as const;
    for (const [i, [x, etch, bevel]] of xs.entries())
      for (const [j, [z, end]] of zs.entries()) {
        const n = add(x, z, etch, Math.max(bevel, end));
        if (i && j) {
          const p = n - zs.length;
          indices.push(p - 1, p, n, p - 1, n, n - 1);
        }
      }
  }
}

export function glassCoat() {
  const pane = step(float(1.5), uv().x);
  const etch = uv().x.sub(2).max(0);
  const edge = uv().y;
  const eta = 1 / 1.505;
  const f0 = ((1 - eta) / (1 + eta)) ** 2;
  function optics(cosine: F) {
    const mu = cosine.abs().clamp();
    const path = float(gallery.thickness).div(
      mu
        .pow2()
        .oneMinus()
        .mul(eta ** 2)
        .oneMinus()
        .sqrt(),
    );
    const fresnel = mu
      .oneMinus()
      .pow(5)
      .mul(0.81)
      .add(f0 + (1 - f0) ** 2 * f0);
    const transmission = fresnel
      .oneMinus()
      .mul(path.mul(-0.61).exp())
      .mul(etch.mul(-0.29).add(1))
      .mul(edge.mul(-0.61).add(1));
    return { fresnel, transmission };
  }
  return {
    pane,
    blur: etch.mul(2.1).add(edge.mul(1.8)).add(0.68),
    opacity(cosine: F) {
      return pane.mul(optics(cosine).transmission.oneMinus());
    },
    color(base: V, echo: V, cosine: F) {
      const { fresnel, transmission } = optics(cosine);
      const through = base.mul(vec3(0.951, 0.996, 1)).mul(transmission);
      const scatter = vec3(0.117, 0.143, 0.149)
        .mul(etch)
        .add(vec3(0.013, 0.095, 0.094).mul(edge));
      return through.add(echo.mul(fresnel)).add(scatter);
    },
  };
}
