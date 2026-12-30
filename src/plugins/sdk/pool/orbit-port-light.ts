import type { Node } from 'three/webgpu';
import { float } from 'three/tsl';
import { orbitalKey } from './irradiance-sources';
import { front, head, jambs, pane, section, sill } from './orbit-ports-trim';

const [x, y, z] = orbitalKey;
const run = Math.hypot(x, y, z) / -z;

function limits(slope: number) {
  const shift = (slope * y - x) / -z;
  const lower = Math.min(...section.map(([d, inset]) => inset + (pane - d) * shift));
  const upper = Math.max(...section.map(([d, inset]) => (pane - d) * shift - inset));
  return { lower, upper };
}

export const posts = jambs.map((j) => {
  const slope = j.x(1) - j.x(0);
  const { lower, upper } = limits(slope);
  return { slope, left: j.x(0) - j.half + lower, right: j.x(0) + j.half + upper };
});
const lintel = Math.min(...section.map(([d, inset]) => head + inset - ((pane - d) * y) / -z));
const bottom = Math.max(...section.map(([d, inset]) => sill - inset - ((pane - d) * y) / -z));

export function portShadow(p: Node<'vec3'>, depth: Node<'float'>) {
  const dz = p.z.sub(pane);
  const px = p.x.add(dz.mul(x / -z));
  const py = p.y.add(dz.mul(y / -z));
  let edge = py.sub(bottom).min(float(lintel).sub(py));
  for (const [i, post] of posts.entries()) {
    const s = px.sub(py.mul(post.slope));
    const east = s.sub(post.right);
    const west = float(post.left).sub(s);
    edge = edge.min(i === 0 ? east : i === posts.length - 1 ? west : east.max(west));
  }
  const radius = dz.mul(run * 0.0047).max(0.009);
  const coverage = edge.div(radius).smoothstep(-1, 1).oneMinus();
  const amount = p.z.smoothstep(front + 0.124, front + 0.516);
  const limit = depth.add(p.z.sub(front + 0.04).mul(run));
  return { coverage: coverage.mul(amount), keep: amount.oneMinus(), limit };
}
