import { Vector3, Vector4, type Node } from 'three/webgpu';
import { Break, float, Fn, If, Loop, mix, uniformArray, vec2, vec3 } from 'three/tsl';

import { roomPlans, finishes, roomBounds } from './corona-room-plans';
const { bed, study } = roomPlans;
const { oak, linen, teal, gold, stone, baseplate } = finishes;
type F = Node<'float'>;
type V = Node<'vec3'>;
type UV = Node<'vec2'>;

interface Room {
  fineJoinery?: boolean;
  pane: UV;
  slope: UV;
  depth: F;
  plan: F;
  mirror: F;
  pixel: F;
  light: V;
  daylight: V;
  rear: V;
  middle: V;
  furn: V;
  lampDepth: F;
  luminaire: Node<'vec4'>;
}

export function furniture({
  fineJoinery = false,
  pane,
  slope,
  depth,
  plan,
  mirror,
  pixel,
  light,
  daylight,
  rear,
  middle,
  furn,
  lampDepth,
  luminaire,
}: Room) {
  const pieces = [...bed, ...study];
  if (fineJoinery) {
    pieces[2] = [0, 0.509, 1.76, 2.378, 0.212, 2.218, 0.082, linen];
    pieces[3] = [0, 0.584, 1.733, 2.651, 0.318, 2.334, 0.129, linen];
    pieces.splice(4, 2);
  }
  const bedCount = pieces.length - study.length;
  const centers = uniformArray<'vec4'>(
    pieces.map(([x, y, z, , , , , m]) => new Vector4(x, y, z, m)),
    'vec4',
  );
  const extents = uniformArray<'vec4'>(
    pieces.map(([, , , w, h, d, r]) => new Vector4(w / 2, h / 2, d / 2, r)),
    'vec4',
  );
  const hues = uniformArray<'vec3'>(
    [
      [0.248, 0.112, 0.051],
      [0.029, 0.022, 0.021],
      [0.407, 0.288, 0.191],
      [0.782, 0.698, 0.568],
      [0.029, 0.148, 0.164],
      [0.472, 0.105, 0.049],
      [0.791, 0.517, 0.209],
      [0.607, 0.508, 0.369],
    ].map(([r, g, b]) => new Vector3(r, g, b)),
    'vec3',
  );
  const sleeping = plan.equal(2).or(plan.equal(4));
  const selected = sleeping.or(plan.equal(1));
  const origin = vec3(
    pane.x.sub(0.5).mul(mirror).mul(roomBounds.width),
    pane.y.mul(roomBounds.height),
    0,
  );
  const ray = vec3(
    slope.mul(vec2(mirror.mul(roomBounds.width), roomBounds.height)).div(roomBounds.depth),
    1,
  );
  const lod = pixel.smoothstep(0.021, 0.049).oneMinus();
  return Fn(() => {
    const result = furn.toVar();
    If(selected.and(lod.greaterThan(0)), () => {
      const eye = origin.toVar();
      const dir = ray.toVar();
      const edge = depth.mul(roomBounds.depth).toVar();
      const floor = eye.add(dir.mul(edge)).toVar();
      const back = sleeping.select(rear, middle).toVar();
      If(floor.y.lessThan(0.007), () => {
        const p = floor.xz;
        const inset = sleeping.select(
          vec2(p.x.abs().sub(1.17), p.y.sub(1.837).abs().sub(1.21)),
          vec2(p.x.add(0.202).abs().sub(1.044), p.y.sub(1.249).abs().sub(0.314)),
        );
        const legs = sleeping.select(
          vec2(p.x.abs().sub(1.754).abs().sub(0.32), p.y.sub(2.932).abs().sub(0.241)),
          vec2(p.x.sub(0.244).abs().sub(0.311).abs(), p.y.sub(0.543).abs().sub(0.291).abs()),
        );
        const foot = sleeping.select(
          vec2(p.x.abs().sub(0.911).abs().sub(0.026), p.y.sub(0.373).abs().sub(0.159)),
          vec2(p.x.add(0.202).abs().sub(1.034).abs().sub(0.042), p.y.sub(1.249).abs().sub(0.3)),
        );
        const contact = foot.max(0).length().mul(12).pow2().add(1).reciprocal();
        const fade = inset.max(0).length().mul(4.1).add(1).reciprocal();
        const corner = legs.max(0).length().mul(18).pow2().add(1).reciprocal();
        const ao = fade.mul(0.592).oneMinus().mul(corner.max(contact).mul(0.852).oneMinus());
        const binding = p.x.abs().sub(1.597).abs().smoothstep(0.004, 0.016);
        const weft = p.y.mul(234).sin().mul(p.x.mul(149).cos()).mul(0.08).add(1);
        const carpet = mix(vec3(0.31, 0.188, 0.086), vec3(0.205, 0.154, 0.123), binding);
        const toe = p.y.smoothstep(2.18, 3.3).mul(0.687).oneMinus();
        back.assign(carpet.mul(light.add(daylight)).mul(ao).mul(toe).mul(weft));
      });
      const lampVisible = luminaire.a.greaterThan(0.1);
      const limit = lampVisible.select(lampDepth, edge).toVar();
      back.assign(mix(back, luminaire.rgb, luminaire.a));
      const colour = vec3(0).toVar();
      const n = vec3(0, 1, 0).toVar();
      const local = vec3(0).toVar();
      const hit = vec3(0).toVar();
      const span = vec3(1).toVar();
      const cloth = float(0).toVar();
      const coverage = float(0).toVar();
      const mat = float(0).toVar();
      const counterpane = fineJoinery ? float(0).toVar() : undefined;
      const first = sleeping.select(0, bedCount).toUint();
      const maxSteps = Math.max(study.length, bedCount);
      const count = sleeping.select(bedCount, study.length);
      const safe = dir.add(0.000001).sign().div(dir.abs().max(0.00001)).toVar();
      const aa = pixel.mul(1.98).clamp(0.002, 0.034).toVar();
      If(eye.y.min(floor.y).lessThan(1.562), () => {
        Loop(maxSteps, ({ i }) => {
          If(float(i).lessThan(count), () => {
            const key = i.toUint().add(first);
            const item = centers.element(key).toVar();
            const bounds = extents.element(key).toVar();
            const size = bounds.xyz;
            const pad = bounds.w.lessThan(0);
            const round = item.w.equal(baseplate);
            If(round.and(plan.equal(4)), () => {
              item.z.assign(2.704);
            });
            const drape = sleeping.and(float(i).equal(3));
            let half = size.add(pad.select(vec3(0.054, 0.061, 0.143), vec3(0))).add(aa);
            if (fineJoinery) half = half.add(drape.select(vec3(0, 0.192, 0.053), vec3(0)));
            const t = item.xyz.sub(eye).mul(safe);
            const reach = half.mul(safe.abs());
            const a = t.sub(reach);
            const b = t.add(reach);
            const near = a.x.max(a.y).max(a.z);
            const far = b.x.min(b.y).min(b.z);
            If(near.lessThan(far.min(limit)), () => {
              const advance = near.toVar();
              const normal = vec3(0, 1, 0).toVar();
              const delta = vec3(0).toVar();
              const distance = float(0).toVar();
              const passes = fineJoinery ? drape.select(8, 5).toInt().toVar() : 5;
              Loop(passes, () => {
                const q = eye.add(dir.mul(advance)).sub(item.xyz).toVar();
                const fold = fineJoinery ? vec3(0).toVar() : undefined;
                if (fold)
                  If(drape, () => {
                    const skirt = q.x.abs().sub(1.04).max(0);
                    const drop = skirt.pow2().mul(1.74);
                    const overhang = q.z.add(item.z).toVar();
                    const wave = q.x.mul(9.64).add(overhang.mul(5.63));
                    const crease = q.x.mul(21.2).sub(overhang.mul(3.28));
                    const dz = skirt.mul(3.48).mul(q.x.sign());
                    const depthSlope = q.x.mul(5.37).cos().mul(0.10203).sub(dz.mul(0.168));
                    q.z.addAssign(q.x.mul(5.37).sin().mul(0.019).sub(drop.mul(0.168)));
                    const clothZ = q.z.add(item.z);
                    const cuff = clothZ.sub(1.571);
                    const crown = cuff.abs().smoothstep(0, 0.254).oneMinus().mul(0.014);
                    const fraction = cuff.abs().div(0.254).saturate();
                    const fall = fraction
                      .mul(fraction.oneMinus())
                      .mul((6 * 0.014) / 0.254)
                      .mul(cuff.sign());
                    const ease = q.x.abs().sub(0.814).div(0.423).saturate();
                    const relief = q.x.abs().smoothstep(0.814, 1.237).oneMinus();
                    const endSlope = ease
                      .mul(ease.oneMinus())
                      .mul(-6 / 0.423)
                      .mul(q.x.sign());
                    const wrinkles = wave.sin().mul(0.011).add(crease.sin().mul(0.005)).sub(crown);
                    fold.assign(
                      vec3(
                        wave
                          .cos()
                          .mul(0.10604)
                          .add(crease.cos().mul(0.106))
                          .add(depthSlope.mul(fall))
                          .mul(relief)
                          .add(endSlope.mul(wrinkles))
                          .add(dz),
                        depthSlope,
                        wave.cos().mul(0.06193).sub(crease.cos().mul(0.0164)).add(fall).mul(relief),
                      ),
                    );
                    q.y.addAssign(drop.add(wrinkles.mul(relief)));
                  });
                const tilt = bounds.w.negate();
                const side = item.x.sign();
                const u = q.x.sub(q.y.mul(side).mul(0.061));
                const v = q.y.add(q.x.mul(side).mul(0.061));
                const raised = v.add(q.z.mul(tilt));
                const axis = q.z.sub(v.mul(tilt)).add(q.x.mul(side).mul(0.065));
                const radial = vec3(q.xz.length(), q.y, 0);
                const p = pad.select(vec3(u, raised, axis), round.select(radial, q)).toVar();
                const uv = p.xy.div(size.xy).clamp(-1, 1);
                const pinch = uv.yx.pow2().oneMinus().mul(0.085).oneMinus();
                const bulge = uv.x
                  .pow2()
                  .oneMinus()
                  .mul(uv.y.pow2().oneMinus())
                  .max(0.0001)
                  .sqrt()
                  .mul(0.589)
                  .add(0.411);
                const loft = vec3(pinch, bulge);
                const corner = pad.select(size.mul(loft), size);
                const rad = pad.select(size.z.mul(0.285), bounds.w);
                const point = p.abs().sub(corner).add(rad);
                const w = point.max(0);
                const d = w.length().add(point.x.max(point.y).max(point.z).min(0)).sub(rad);
                const raw = w.add(0.00001).normalize().mul(p.sign());
                const outside = q.xz.div(q.xz.length().max(0.00001)).mul(raw.x);
                const mapped = fold
                  ? raw.add(vec3(fold.x.mul(raw.y).add(fold.y.mul(raw.z)), 0, fold.z.mul(raw.y)))
                  : raw;
                const normalBox = round.select(vec3(outside.x, raw.y, outside.y), mapped);
                const face = vec3(uv.mul(vec2(0.924, 0.971)), normalBox.z.mul(0.857)).normalize();
                const blend = pad.select(mix(normalBox, face, 0.719), normalBox);
                normal.assign(blend.normalize());
                distance.assign(d);
                delta.assign(p);
                const speed = dir.dot(normalBox).negate().max(0.214);
                const shift = d.div(speed);
                advance.addAssign(
                  fineJoinery ? drape.select(shift.clamp(-0.075, 0.47), shift) : shift,
                );
                If(distance.abs().lessThan(0.00001), () => {
                  Break();
                });
              });
              If(advance.lessThan(far.add(aa).min(limit)).and(distance.lessThan(aa)), () => {
                limit.assign(advance);
                n.assign(normal);
                local.assign(delta);
                span.assign(size);
                mat.assign(round.select(gold, item.w));
                cloth.assign(pad.select(1, 0));
                const opaque = distance.smoothstep(0, aa).oneMinus();
                coverage.assign(fineJoinery ? coverage.max(opaque) : opaque);
                counterpane?.assign(drape.select(1, 0));
                hit.assign(eye.add(dir.mul(advance)));
                colour.assign(hues.element(mat.toUint()).xyz);
              });
            });
          });
        });
      });
      If(coverage.greaterThan(0), () => {
        const p = hit;
        const u = local.div(span);
        const clothEdge = u.xy.abs().x.max(u.xy.abs().y);
        const glow = sleeping.select(
          vec3(p.x.abs().sub(1.754).mul(p.x.sign()), p.y.sub(1.31), p.z.sub(2.876)),
          p.sub(vec3(-1.097, 1.247, 1.322)),
        );
        const toLamp = glow.negate().normalize();
        const lamp = toLamp
          .dot(n)
          .max(0)
          .mul(0.885)
          .add(0.117)
          .div(glow.dot(glow).mul(3.94).add(0.388));
        const sun = n.dot(vec3(-0.392, 0.83, -0.397)).max(0);
        const rise = n.y.max(0);
        const sheen = rise.mul(0.392).sub(n.z.mul(0.223)).add(0.364);
        const side = n.x.abs().mul(0.187).oneMinus();
        const indirect = daylight.mul(sun.mul(0.758).add(0.407)).mul(side);
        const fill = p.y.mul(-0.71).add(1.594).max(0.14);
        const indirectWarm = light.mul(sheen.mul(0.619).add(lamp.mul(1.547)).add(fill.mul(0.059)));
        const bounce = light.mul(n.y.mul(0.351).add(0.803)).mul(sleeping.select(0.249, 0.092));
        const low = p.y.smoothstep(0.011, 0.676).mul(0.492).add(0.499);
        const ao = sleeping.select(
          p.z.sub(2.881).abs().smoothstep(0.063, 0.957).mul(0.211).add(0.769),
          p.z.sub(0.54).abs().smoothstep(0.052, 0.414).mul(0.143).add(0.857),
        );
        const lampRadius = glow.xz.length();
        const base = lampRadius.smoothstep(0.14, 0.24).mul(0.831).add(0.169);
        const tableShadow = mat
          .equal(gold)
          .select(1, mix(1, base, glow.y.add(0.463).abs().smoothstep(0.054, 0.18).oneMinus()));
        const backPress = p.y.sub(0.738).smoothstep(0, 0.221).mul(0.49).add(0.43);
        const press = p.x.abs().smoothstep(0.029, 0.47).mul(0.166).add(0.78);
        const ridge = p.z.sub(2.039).min(0).abs();
        const pool = p.x.abs().sub(0.342).max(0);
        const bedShadow = vec2(pool, ridge).length().smoothstep(0.044, 0.389).mul(0.59).add(0.41);
        const contact = cloth
          .mul(backPress.mul(press).sub(1))
          .add(1)
          .mul(tableShadow)
          .mul(
            sleeping.and(fineJoinery ? cloth.equal(0) : p.y.lessThan(0.804)).select(bedShadow, 1),
          );
        const shelf = vec2(p.x.sub(0.39).abs().sub(0.224), p.z.sub(1.269).abs().sub(0.161))
          .max(0)
          .length();
        const bookShadow = sleeping
          .not()
          .and(p.y.lessThan(0.815))
          .select(shelf.smoothstep(0, 0.125).mul(0.61).add(0.39), 1);
        const grain = p.x.add(p.y.mul(2.49)).mul(319).sin().mul(p.z.add(p.y).mul(145).sin());
        const cu = u.x.mul(13.2).add(u.y.mul(16.8)).add(mat.mul(1.623));
        const ripple = cu.sin().mul(u.x.mul(8.2).sub(u.y.mul(5.1)).cos());
        const crease = clothEdge.smoothstep(0.491, 0.969);
        const fabric = u.y
          .mul(0.194)
          .add(u.x.mul(p.x.sign()).mul(0.11))
          .add(1.235)
          .mul(crease.mul(0.2).oneMinus());
        const pin = crease.mul(ripple).mul(0.158).add(1);
        const contour = clothEdge.sub(0.831).abs().smoothstep(0.008, 0.028).mul(0.178).add(0.827);
        const jacquard = p.x
          .mul(164)
          .add(p.z.mul(126))
          .sin()
          .mul(p.x.mul(133).sub(p.z.mul(79)).sin());
        const yarn = jacquard.mul(0.089).add(1);
        const fold = p.x.mul(24).add(p.z.mul(6.77)).add(p.x.mul(6.72).sin().mul(2.9));
        const weft = fold
          .sin()
          .mul(p.z.mul(11.4).add(p.x.mul(10.18)).cos())
          .mul(0.049)
          .add(1);
        const turn = p.z.sub(1.306).abs().sub(0.067).abs().smoothstep(0.004, 0.016);
        const weave = turn.mul(0.6).add(0.4);
        const seam = mat
          .equal(linen)
          .and(cloth.equal(0))
          .select(u.y.sub(0.663).abs().smoothstep(0.011, 0.058).mul(0.204).add(0.823), 1);
        const strip = mat
          .equal(teal)
          .and(sleeping)
          .select(mix(vec3(0.734, 0.553, 0.295), colour, weave), colour);
        const timber = p.z
          .mul(197)
          .add(p.x.mul(20).sin().mul(3.68))
          .sin()
          .mul(0.087)
          .add(p.z.mul(53).add(p.x.mul(1.758)).sin().mul(0.095))
          .add(0.985);
        const fleck = mat.equal(oak).select(timber.mul(1.345), yarn.mul(weft));
        const stitch = mix(seam, pin.mul(contour).mul(fabric), cloth)
          .mul(grain.mul(0.052).add(1))
          .mul(fleck);
        const uplight = n.y.max(0).mul(0.91).add(0.182);
        const feather = vec2(p.x.abs().sub(0.606).abs().sub(0.472), p.z.sub(2.447).abs().sub(0.24))
          .max(0)
          .length();
        const tuck = feather.smoothstep(0.02, 0.184).mul(0.642).add(0.358);
        const around = sleeping
          .and(fineJoinery ? cloth.equal(0) : p.y.lessThan(0.755))
          .select(tuck, 1);
        const neck = p.y.sub(0.77).abs().smoothstep(0.018, 0.414).mul(0.26).add(0.74);

        const cast = vec2(p.x.abs().sub(1.68), p.z.sub(2.641))
          .length()
          .smoothstep(0.261, 1.48)
          .oneMinus();
        const lift = cast.mul(0.447).add(1).mul(neck).mul(around);
        const wrap = rise.mul(0.164).add(0.836).mul(contact.mul(bookShadow));
        const brass = mat.equal(gold).select(0.288, 0);
        const welt = vec2(u.x.abs().sub(0.793), u.y.abs().sub(0.86)).max(0).length();
        const thread = welt.sub(0.071).abs().smoothstep(0.005, 0.026).mul(-0.23).add(1.23);
        const threadwork = mat.equal(teal).and(sleeping.not()).select(thread, 1);
        const shade = indirectWarm
          .add(indirect)
          .add(bounce)
          .mul(ao)
          .mul(low)
          .mul(stitch)
          .mul(wrap)
          .mul(lift)
          .mul(threadwork)
          .add(light.mul(brass).mul(uplight));

        const albedo = plan
          .equal(4)
          .and(mat.equal(teal))
          .select(vec3(0.381, 0.112, 0.058), strip);
        const highlight = dir
          .normalize()
          .negate()
          .add(toLamp)
          .normalize()
          .dot(n)
          .max(0)
          .pow(28)
          .mul(lamp);
        const gloss = mat
          .equal(oak)
          .or(mat.equal(stone))
          .select(0.319, mat.equal(gold).select(0.718, 0.033));
        let shaded = albedo.mul(shade).add(light.mul(gloss.mul(highlight)));
        if (counterpane) {
          const drape = p.x.abs().smoothstep(1.079, 1.313).mul(0.3).oneMinus();
          const tension = p.x
            .mul(9.64)
            .add(p.z.mul(5.63))
            .cos()
            .mul(0.067)
            .add(p.x.mul(21.2).sub(p.z.mul(3.28)).cos().mul(0.057))
            .add(1);
          const band = local.z.add(1.733 - 1.064).abs();
          const hem = band.smoothstep(0.352, 0.362).oneMinus().mul(counterpane);
          const selvage = band.sub(0.298).abs().smoothstep(0.004, 0.012).oneMinus();
          const dye = plan.equal(4).select(vec3(0.381, 0.112, 0.058), vec3(0.029, 0.148, 0.164));
          const undercut = band.sub(0.36).abs().smoothstep(0, 0.026).oneMinus().mul(0.247);
          const runner = mix(albedo, mix(dye, vec3(0.711, 0.518, 0.252), selvage), hem).mul(
            undercut.mul(counterpane).oneMinus(),
          );
          const piping = u.y.add(0.26).abs().smoothstep(0.014, 0.063).mul(0.29).add(0.71);
          const quilt = runner.mul(shade).mul(tension).mul(drape).mul(piping);
          const cover = mat.equal(linen).or(mat.equal(teal)).and(cloth.equal(0));
          const handle = vec2(
            p.x.abs().sub(1.754).abs().sub(0.095).max(0),
            p.y.sub(0.519),
          ).length();
          const front = p.x.abs().sub(1.754).abs().sub(0.322).max(p.y.sub(0.438).abs().sub(0.281));
          const rebate = front.abs().min(p.y.sub(0.369).abs());
          const bead = rebate
            .smoothstep(0.003, 0.008)
            .mul(0.8)
            .add(0.23)
            .add(rebate.sub(0.012).abs().smoothstep(0, 0.005).oneMinus().mul(0.37));
          const pull = handle.smoothstep(0.006, 0.063).mul(0.517).add(0.483);
          const moulding = mat
            .equal(oak)
            .and(p.x.abs().greaterThan(1.351))
            .and(n.z.lessThan(-0.924));
          shaded = sleeping.select(
            cover.select(quilt, moulding.select(shaded.mul(bead).mul(pull), shaded)),
            shaded,
          );
        }

        back.assign(mix(back, shaded, coverage));
      });
      result.assign(mix(furn, back, lod));
    });
    return result;
  })();
}
