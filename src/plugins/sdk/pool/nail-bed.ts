import { Float32BufferAttribute, SkinnedMesh, type Node } from 'three/webgpu';
import { attribute, float } from 'three/tsl';
import type { Model } from '../index';

interface Sample {
  id: number;
  along: number;
  across: number;
  height: number;
}

function fit(samples: Sample[], thumb: boolean, field: Float32Array) {
  const tip = Math.max(...samples.map(({ along }) => along));
  const band = samples.filter(({ along }) => tip - along > 0.005 && tip - along < 0.012);
  if (band.length < 4) return;
  const sides = band.map(({ across }) => across);
  const heights = band.map(({ height }) => height);
  const width = Math.max(...sides) - Math.min(...sides);
  const depth = Math.max(...heights) - Math.min(...heights);
  if (width < 0.003 || depth < 0.003) return;
  const mid = Math.min(...sides) + width * 0.5;
  const base = Math.min(...heights) + depth * 0.5;
  const length = Math.min(0.014, width * 0.54 + 0.0041);
  for (const { id, along, across, height } of samples) {
    const x = ((tip - along - 0.0015) * 2) / length - 1;
    const y = (across - mid) / (width * (thumb ? 0.35 : 0.377));
    const crown = (height - base) / depth;
    const border = 1 - Math.cbrt(Math.abs(x) ** 3 + Math.abs(y) ** 3);
    field[id] = Math.max(-1, Math.min(border, 3 * (crown - 0.182)));
  }
}

function isSkin(node: unknown): node is SkinnedMesh {
  return node instanceof SkinnedMesh;
}

export function nailBed(model: Model): Node<'float'> {
  const skin = model.byName.get('Streamline');
  if (!isSkin(skin)) return float(0);
  const geo = skin.geometry;
  if (!geo.hasAttribute('nailBed')) {
    const pos = geo.getAttribute('position');
    const joint = geo.getAttribute('skinIndex');
    const groups = skin.skeleton.bones.map(({ name }) =>
      /^(?:Thumb|Index|Middle|Ring|Little)3[LR]$/.test(name)
        ? { thumb: name.startsWith('Thumb'), samples: [] as Sample[] }
        : undefined,
    );
    const field = new Float32Array(pos.count).fill(-1);
    for (let i = 0; i < pos.count; i++) {
      const digit = groups[joint.getX(i)];
      if (!digit) continue;
      const x = Math.abs(pos.getX(i)),
        y = -pos.getZ(i),
        z = pos.getY(i);
      const along = digit.thumb ? 0.75 * x + 0.66144 * y : x;
      const side = digit.thumb ? -0.66144 * x + 0.75 * y : y;
      digit.samples.push({
        id: i,
        along,
        across: digit.thumb ? 0.64 * side - 0.768 * z : side,
        height: digit.thumb ? 0.768 * side + 0.64 * z : z,
      });
    }
    for (const digit of groups) if (digit?.samples.length) fit(digit.samples, digit.thumb, field);
    geo.setAttribute('nailBed', new Float32BufferAttribute(field, 1));
  }
  return attribute('nailBed', 'float').smoothstep(-0.047, 0.117);
}
