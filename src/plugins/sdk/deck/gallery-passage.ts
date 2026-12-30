import type { Node } from 'three/webgpu';
import { attribute, float, Fn, If, mix, positionLocal, step, vec2, vec3 } from 'three/tsl';
import { station } from './plan';

type V = Node<'vec3'>;
type F = Node<'float'>;

const fade = (d: F, width: number) =>
  d
    .abs()
    .smoothstep(width * 0.23, width)
    .oneMinus();

function trace(d: F, radius: number, pixel: F) {
  const w = pixel.max(radius);
  return fade(d.div(w), 1.13).mul(float(radius).div(w));
}

function floor(x: F, z: F, pixel: V, grain: F, offset: number) {
  const lift = step(10, z);
  const turn = step(6, z);
  const t = mix(z.sub(mix(3.86, station.hall, turn)), z.negate().add(station.gallery), lift);
  const path = mix(
    mix(
      vec3(-0.132 - offset * 0.14, -0.025, 0.126),
      vec3(-0.24 + offset * 0.15, 0.199, 0.49),
      turn,
    ),
    vec3(0.29 - offset * 0.17, -0.064, -0.234),
    lift,
  );
  const slope = path.z.mul(t).mul(2).add(path.y);
  const distance = x
    .sub(path.x)
    .sub(path.y.add(path.z.mul(t)).mul(t))
    .div(slope.pow2().add(1).sqrt());
  const axle = distance.abs().sub(0.153);
  const aa = pixel.x.add(pixel.z.mul(slope.abs()));
  const load = t.add(distance.mul(1.12)).sub(0.394 + offset * 0.105);
  const pressure = fade(load, 0.863).mul(fade(load.add(0.108), 0.164).mul(-0.715).add(1));
  const rolling = trace(axle.add(grain.mul(0.003)), 0.0112, aa).mul(pressure);
  const polish = fade(axle.add(0.005), 0.046).mul(pressure);

  const heel = mix(
    mix(vec3(0.246, 0.481, -0.317), vec3(0.287, 0.143, -0.829), turn),
    vec3(-0.284, 0.791, 0.38),
    lift,
  );
  const dx = x.sub(heel.x).add(offset * 0.137);
  const dz = t.sub(heel.y).sub(offset * 0.093);
  const u = dx.add(dz.mul(heel.z));
  const v = dz.sub(dx.mul(heel.z)).sub(u.pow2().mul(3.36)).add(grain.mul(0.006));
  const footprint = pixel.z.add(pixel.x.mul(heel.z.abs()));
  const edge = trace(v, 0.014, footprint).add(trace(v.add(0.016), 0.004, footprint).mul(0.52));
  const drag = edge.mul(fade(u, 0.094)).add(
    fade(v.add(0.013), 0.027)
      .mul(fade(u.sub(0.012), 0.062))
      .mul(0.35),
  );
  const rub = rolling.mul(0.84).add(drag).mul(grain.add(0.85).clamp(0.22, 1.14));
  return vec3(-0.257, 0.182, -0.254)
    .mul(rub)
    .add(vec3(0.045, -0.048, 0.059).mul(polish));
}

function kickplate(x: F, p: V, pixel: V, grain: F, shift: number) {
  const leaf = step(0.12, positionLocal.z.abs()).oneMinus();
  const jamb = step(12, p.z);
  const side = x.sign();
  const guard = p.z.sub(side.mul(0.646).add(5.572));
  const skirt = x.sub(side.mul(1.647));
  const panel = positionLocal.x.sub(side.mul(0.094).add(0.015));
  const u = mix(mix(guard, skirt, jamb), panel, leaf)
    .sub(mix(shift * 0.093, shift * 0.039, leaf))
    .add(jamb.mul(0.037));
  const scuff = p.y
    .sub(0.126 + shift * 0.016)
    .add(side.mul(0.016))
    .add(grain.mul(0.0025));
  const slope = mix(0.027, -0.064, leaf).add(side.mul(0.023));
  const v = scuff.sub(u.mul(slope)).sub(u.pow2().mul(0.073));
  const limit = fade(u.mul(mix(1, 2.14, leaf)), 0.313);
  const gap = fade(u.sub(0.023), 0.037).mul(-0.74).add(1);
  const scratch = trace(v, 0.0022, pixel.y)
    .mul(gap)
    .add(trace(v.add(0.0054).add(u.mul(0.014)), 0.0014, pixel.y).mul(fade(u.sub(0.054), 0.136)));
  const compressed = fade(v.sub(0.004), 0.015).mul(fade(u.add(0.038), 0.132));
  const grazing = fade(v.add(0.037).sub(u.mul(0.108)), 0.006)
    .mul(fade(u.sub(0.154), 0.115))
    .mul(side.mul(0.34).add(0.68));
  const contact = limit.mul(grain.mul(1.54).add(0.734).clamp(0.06, 1.07));
  return vec3(0.736, -0.117, 0.692)
    .mul(scratch.add(grazing.mul(0.526)))
    .add(vec3(0.144, 0.068, -0.183).mul(compressed))
    .mul(contact);
}

function lock(side: F, pixel: V, grain: F) {
  const q = positionLocal.xy.sub(vec2(side.mul(0.04), 1.21));
  const touch = q.x.add(0.012).mul(0.62).sub(q.y).smoothstep(-0.023, 0.039);
  const radius = q.length().sub(0.045);
  const lip = trace(radius, 0.0024, pixel.x.max(pixel.y));
  const contact = fade(radius.sub(0.002), 0.018).mul(touch).mul(grain.add(0.96).clamp(0.22, 1.13));
  const ring = vec3(0.18, -0.122, 0.26)
    .add(vec3(0.31, -0.034, 0.394).mul(lip))
    .mul(contact);
  const edge = trace(q.x.sub(side.mul(0.057)), 0.0047, pixel.x).mul(fade(q.y.add(0.028), 0.081));
  return ring.add(vec3(0.17, -0.091, 0.21).mul(edge));
}

function grip(p: V, n: V, grain: F, shift: number) {
  const side = p.x.sign();
  const z = p.z.add(shift * 0.136);
  const grasp = fade(z.sub(6.406).add(side.mul(0.127)), 0.37).add(
    fade(z.sub(4.73), 0.284).mul(0.67),
  );
  const top = n.y.sub(n.x.mul(side).mul(0.487)).smoothstep(-0.27, 0.974);
  const rubbed = grasp.mul(top).mul(grain.add(0.813).clamp(0.37, 1.12));
  return vec3(0.165, -0.073, 0.32).mul(rubbed);
}

export function passageWear(p: V, n: V, rough: F, id: string) {
  const shift = id === 'nadir' ? 1 : id === 'sky-gate' ? -1 : 0;
  return Fn(() => {
    const wear = vec3(0).toVar();
    const coat = attribute('coat', 'vec4');
    const grain = rough.sub(coat.x).mul(8.2).clamp(-0.49, 0.48).toVar();
    const pixel = positionLocal.fwidth().toVar();
    const x = p.x.abs();
    const leaf = positionLocal.z.abs();
    const plate = leaf.sub(0.0755).abs().lessThan(0.001);
    const guard = x.sub(1.7005).abs().lessThan(0.001).and(p.z.lessThan(7.62));
    const jamb = p.z.sub(12.824).abs().lessThan(0.001);
    const lane = p.x.sub(step(10, p.z).mul(station.liftX));
    const underfoot = p.y.abs().lessThan(0.001).or(p.y.sub(0.009).abs().lessThan(0.0005));
    If(
      underfoot.and(lane.abs().lessThan(1.34)).and(n.y.greaterThan(0.75)).and(p.z.lessThan(13.07)),
      () => {
        wear.assign(floor(lane, p.z, pixel, grain, shift));
      },
    )
      .ElseIf(plate.or(guard).or(jamb).and(p.y.sub(0.139).abs().lessThan(0.078)), () => {
        wear.assign(kickplate(lane, p, pixel, grain, shift));
      })
      .ElseIf(
        leaf.sub(0.092).abs().lessThan(0.011).and(p.y.sub(1.21).abs().lessThan(0.071)),
        () => {
          wear.assign(lock(lane.sign(), pixel, grain));
        },
      )
      .ElseIf(
        x
          .sub(1.667)
          .abs()
          .lessThan(0.027)
          .and(p.y.sub(0.746).abs().lessThan(0.027))
          .and(coat.z.sub(3).abs().lessThan(0.25)),
        () => {
          wear.assign(grip(p, n, grain, shift));
        },
      )
      .ElseIf(x.sub(1.7755).abs().lessThan(0.001).and(p.y.sub(1.02).abs().lessThan(0.15)), () => {
        const rest = p.z.sub(4.795 + shift * 0.109).add(p.x.sign().mul(0.126));
        const sweep = fade(rest, 0.287).mul(fade(p.y.sub(1.013).sub(rest.mul(0.253)), 0.078));
        wear.assign(vec3(-0.075, -0.084, 0.231).mul(sweep).mul(grain.add(0.704).clamp()));
      });
    return wear.mul(step(0.001, coat.w).oneMinus());
  })();
}
