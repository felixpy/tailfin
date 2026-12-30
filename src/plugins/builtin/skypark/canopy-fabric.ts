import { DoubleSide, MeshStandardMaterial } from 'three/webgpu';
import {
  dot,
  fract,
  fwidth,
  mix,
  normalView,
  positionViewDirection,
  smoothstep,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { paintedColor, surface } from '@/plugins/sdk/surface';
import type { Dye } from './outfit';
import type { ShipContext } from './spec';

export function ripstop({ bag }: ShipContext, dye: Dye) {
  const span = uv().x.mul(2).sub(1).abs();
  const chord = uv().y;
  const ivory = vec3(0.985, 0.908, 0.734);
  const navy = vec3(0.007, 0.026, 0.075);
  const main = dye.mul(chord.mul(-0.31).add(1));
  const sweep = span.add(chord.mul(chord.add(0.6)).mul(0.18));
  const inset = sweep.sub(chord.mul(0.172));
  const edge = fwidth(sweep).max(0.0008);
  const stripe = mix(main, ivory, smoothstep(edge.negate(), edge, sweep.sub(0.516)));
  const field = mix(stripe, navy, smoothstep(edge.negate(), edge, sweep.sub(0.624)));
  const flash = smoothstep(edge.negate(), edge, inset.sub(0.784)).sub(
    smoothstep(edge.negate(), edge, inset.sub(0.801)),
  );
  const tips = mix(
    mix(field, ivory, flash),
    main,
    smoothstep(edge.negate(), edge, inset.sub(0.84)),
  );
  const print = mix(tips, navy, smoothstep(edge.negate(), edge, span.sub(0.954)));

  const bay = span.mul(9);
  const seam = fract(bay.add(0.5)).sub(0.5).abs();
  const loaded = fract(uv().x.mul(9).add(0.5)).sub(0.5).abs();
  const station = chord
    .sub(0.129)
    .abs()
    .min(chord.sub(0.3).abs())
    .min(chord.sub(0.555).abs())
    .min(chord.sub(0.77).abs());
  const tab = smoothstep(0.048, 0.088, loaded.add(station.mul(3.9)))
    .oneMinus()
    .mul(smoothstep(0.038, 0.13, fwidth(bay)).oneMinus());
  const welt = smoothstep(0.007, 0.022, seam)
    .oneMinus()
    .mul(smoothstep(0.012, 0.2, fwidth(bay)).oneMinus());
  const hem = smoothstep(0.983, 0.996, chord).add(smoothstep(0.001, 0.013, chord).oneMinus());
  const weave = uv().mul(vec2(624, 246));
  const yarn = fract(weave).sub(0.5).abs();
  const stitch = smoothstep(0.348, 0.467, yarn.x.max(yarn.y)).mul(
    smoothstep(0.08, 0.49, fwidth(weave.x).max(fwidth(weave.y))).oneMinus(),
  );
  const overlap = tab.mul(0.24).max(welt.mul(0.33)).max(hem.mul(0.37));
  const cloth = print.mul(paintedColor.rgb).mul(overlap.add(stitch.mul(0.091)).oneMinus());

  const source = bag.track(
    new MeshStandardMaterial({
      name: 'Cross-cut ripstop',
      side: DoubleSide,
      roughness: 0.63,
      vertexColors: true,
    }),
  );
  const textile = bag.track(
    surface(source, {
      sky: 1.45,
      skyFill: vec3(1.46, 1.32, 1.07),
      scatter(light) {
        const back = dot(normalView, light).negate().clamp();
        const incident = dot(positionViewDirection, light).negate().clamp().pow(4);
        return cloth
          .mul(vec3(0.116, 0.093, 0.068))
          .mul(back)
          .mul(overlap.mul(1.62).oneMinus())
          .mul(incident.add(0.69));
      },
    }),
  );
  textile.colorNode = cloth;
  textile.roughnessNode = overlap.mul(-0.36).add(0.63).add(stitch.mul(0.05));
  return textile;
}
