import { type Node } from 'three/webgpu';
import { float, Fn, If, mix, vec2, vec3, vec4 } from 'three/tsl';
import { roomBounds } from './corona-room-plans';
type F = Node<'float'>;
type V = Node<'vec3'>;
type UV = Node<'vec2'>;

export function liningDetails(hit: UV, pixel: F, base: V, light: V, day: V, plan: F, mirror: F) {
  const y = hit.y.mul(roomBounds.height);
  const x = hit.x.sub(0.5).abs().mul(roomBounds.width);
  const lod = pixel.smoothstep(0.005, 0.023).oneMinus();
  return Fn(() => {
    const out = base.toVar();
    If(plan.equal(2).and(lod.greaterThan(0)), () => {
      const aa = pixel.mul(2.28).max(0.0017);
      const inside = (edge: F) => edge.div(aa).smoothstep(-1, 1).oneMinus();
      const panel = inside(x.sub(1.756).abs().sub(0.363));
      const brass = x.sub(1.393).div(0.09075).fract().sub(0.5);
      const lobe = brass.abs().smoothstep(0.112, 0.211).oneMinus();
      const spec = brass.sub(0.091).abs().smoothstep(0.019, 0.131).oneMinus();
      const offset = vec2(x.sub(1.754), y.sub(1.483));
      const pool = offset.dot(offset).mul(2.37).add(0.59).reciprocal();
      const bounce = light.mul(pool).add(day.mul(0.43));
      const flute = mix(vec3(0.083, 0.046, 0.023), vec3(0.394, 0.261, 0.112), lobe).add(
        spec.mul(vec3(0.524, 0.376, 0.192)),
      );
      const groove = flute.mul(bounce).add(base.mul(0.251));
      out.assign(mix(out, groove, panel.mul(lod)));

      const seam = x.mod(0.269).sub(0.1345).abs();
      const roll = vec2(seam.sub(0.071), y.sub(1.056).abs().sub(0.69)).max(0).length();
      const edge = roll.smoothstep(0.029, 0.063);
      const piping = roll.sub(0.045).abs().smoothstep(0.002, 0.009).oneMinus();
      const head = inside(x.sub(1.345).max(y.sub(1.056).abs().sub(0.753)));
      const yarn = x.mul(282).add(y.mul(54).sin()).sin().mul(y.mul(194).cos());
      const velvet = base.mul(
        edge.mul(-0.519).add(piping.mul(0.222)).add(yarn.mul(0.084)).add(1.114),
      );
      out.assign(mix(out, velvet, head.mul(lod)));
      const local = x.sub(0.624);
      const height = y.sub(2.518);
      const frame = local.abs().sub(0.586).max(height.abs().sub(0.567));
      If(frame.lessThan(0.031), () => {
        const sign = hit.x.sub(0.5).sign().mul(mirror);
        const index = local.mul(sign).mul(42).add(21).floor().clamp(0, 41);
        const u = index.sub(20.5).div(42);
        const phase = sign.mul(0.624).add(u);
        const centre = phase.mul(5.22).sin().mul(0.177).sub(u.mul(11).cos().mul(0.022));
        const length = phase.mul(10).add(0.2).cos().mul(0.0715).add(0.236);
        const dx = local.mul(sign).sub(u);
        const dy = height.sub(centre).abs().sub(length);
        const crest = inside(dx.abs().sub(0.0095).max(dy));
        const depth = dx.mul(47).add(1.132);
        const gold = vec3(0.616, 0.416, 0.171);
        const green = vec3(0.044, 0.121, 0.133);
        const metal = index.mod(5).equal(0).select(gold, green).mul(depth);
        const canvas = vec3(0.508, 0.401, 0.299).mul(
          dy.smoothstep(-0.015, 0.037).mul(0.44).add(0.56),
        );
        const border = frame.add(0.017).abs().smoothstep(0.001, 0.01).mul(-0.452).add(0.993);
        const mat = mix(gold.mul(border), mix(canvas, metal, crest), inside(frame.add(0.026)));
        const mounted = mat.mul(light.mul(0.508).add(day.mul(0.916))).add(base.mul(0.108));
        out.assign(mix(out, mounted, inside(frame).mul(lod)));
      });
    });
    return out;
  })();
}

export function lampProfile(
  origin: UV,
  dir: UV,
  plan: F,
  light: V,
  day: V,
  pixel: F,
  limit: F,
  atlas: Node<'vec4'>,
  z: F,
) {
  const hi = plan.equal(2).and(pixel.lessThan(0.023));
  const vessel = Fn(() => {
    const result = atlas.toVar();
    const center = origin.add(dir.mul(z));
    const nearest = center.x.abs().sub(1.754);
    If(hi.and(nearest.abs().lessThan(0.5)), () => {
      const side = center.x.sign();
      const x = nearest.mul(side);
      const aa = pixel.mul(2.21).max(0.0012);
      const inset = (r: F) => r.div(aa).smoothstep(-1, 1).oneMinus();
      const one = dir.x.pow2().add(1);
      const cylinder = (radius: F) => {
        const disc = radius.pow2().mul(one).sub(x.pow2());
        return disc.max(0).sqrt().add(x.mul(dir.x)).div(one);
      };
      const profile = (y: F) =>
        y.sub(1.008).div(0.15).pow2().oneMinus().max(0).sqrt().mul(0.102).add(0.032);
      const radius = profile(center.y);
      const front = cylinder(radius);
      const high = center.y.sub(front.mul(dir.y));
      const under = high.sub(0.883);
      const bodyRadius = profile(high);
      const barrel = bodyRadius.mul(one.sqrt());
      const rim = nearest.abs().sub(barrel);
      const shoulder = inset(rim.max(under.negate()).max(high.sub(1.167)));
      const stem = inset(nearest.abs().sub(0.024).max(center.y.sub(1.209).abs().sub(0.085)));
      const trim = high
        .sub(0.898)
        .abs()
        .min(high.sub(1.144).abs())
        .smoothstep(0.009, 0.021)
        .oneMinus();
      const glint = x.div(barrel).add(0.282).abs().smoothstep(0, 0.15).oneMinus();
      const glimmer = glint.mul(high.sub(1.088).abs().smoothstep(0.004, 0.046).oneMinus());
      const edgeGlint = x
        .div(barrel)
        .sub(0.79)
        .abs()
        .smoothstep(0.012, 0.13)
        .oneMinus()
        .mul(high.smoothstep(0.926, 1.143));
      const reflection = vec3(0.867, 0.825, 0.702).mul(glimmer.add(edgeGlint.mul(0.461)));
      const lacquer = vec3(0.024, 0.115, 0.108)
        .mul(high.smoothstep(0.89, 1.11).mul(0.981).add(0.25))
        .add(reflection);
      const gold = vec3(0.718, 0.447, 0.197).mul(glint.mul(1.69).add(0.417));
      const base = mix(lacquer, gold, trim.max(stem)).mul(light.add(day.mul(1.187)));
      const approach = cylinder(float(0.233));
      const y = center.y.sub(approach.mul(dir.y));
      const extent = float(0.243).sub(y.sub(1.261).mul(0.168)).clamp(0.178, 0.247);
      const edge = nearest.abs().sub(extent.mul(one.sqrt()));
      const yTop = center.y.sub(1.598);
      const yBottom = center.y.sub(1.261);
      const cover = inset(
        edge
          .max(yTop.sub(approach.mul(dir.y.abs())))
          .max(yBottom.negate().sub(approach.mul(dir.y.abs()))),
      );
      const border = y.sub(1.275).abs().min(y.sub(1.582).abs());
      const brass = border.smoothstep(0.003, 0.012).oneMinus();
      const textile = nearest.mul(278).sin().mul(0.037).add(1);
      const halo = edge.smoothstep(-0.203, 0).oneMinus();
      const linen = vec3(1, 0.768, 0.496).mul(textile).mul(halo.mul(0.823).add(1.297));
      const top = cover.mul(inset(y.sub(1.598).negate()));
      const weave = linen.mul(top.mul(0.216).oneMinus());
      const glowing = mix(weave, gold, brass).mul(light).add(day.mul(0.493));
      const frontZ = z.sub(cover.greaterThan(0.1).select(approach, front));
      const opacity = cover
        .max(stem)
        .max(shoulder)
        .mul(inset(frontZ.sub(limit)));
      const blend = pixel.smoothstep(0.007, 0.023).oneMinus();
      result.assign(mix(result, vec4(mix(base, glowing, cover), opacity), blend));
    });
    return result;
  })();
  return vessel;
}
