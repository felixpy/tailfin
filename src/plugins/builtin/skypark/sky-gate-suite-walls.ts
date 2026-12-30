import { publicGallery } from './sky-gate-suite-hall';
import type { Node, Texture } from 'three/webgpu';
import { Break, Fn, If, Loop, dFdx, dFdy, float, mix, texture, vec2, vec3, vec4 } from 'three/tsl';
import { roomBounds } from './corona-room-plans';
import { joinery } from './corona-staterooms';
import { furniture } from './corona-furnishing';
import { bayWidth } from './sky-gate-cabins';
import type { ShipContext } from './spec';

type F = Node<'float'>;
type Pair = Node<'vec2'>;
type RGB = Node<'vec3'>;

interface Cabin {
  cells: Pair;
  pane: Pair;
  height: F;
  slope: Pair;
  depth: F;
  pixels: Pair;
  rise: F;
  seed: F;
  design: F;
  plan: F;
  lamps: RGB;
  sky: RGB;
  distant: RGB;
  sun: RGB;
  flowers: Texture;
}

export function cabinRoom(ctx: ShipContext, cabin: Cabin) {
  const { cells, pane, height, slope, depth, pixels, rise } = cabin;
  const { seed, plan, lamps, distant } = cabin;
  const atlas = texture(joinery(ctx));
  const spray = texture(cabin.flowers);
  const pixel = pixels.x.max(pixels.y).max(0.001);
  const gallery = publicGallery(ctx, cabin, atlas, pixel);
  const detail = pixel.smoothstep(0.083, 0.374).oneMinus();
  const sign = seed.lessThan(0.5).select(-1, 1);
  const shift = seed.mul(31.79).fract().sub(0.5).mul(0.82);
  const mirror = vec2(sign, 1);
  const scale = vec2(bayWidth, height);
  const origin = pane
    .mul(scale)
    .sub(vec2(bayWidth / 2, 0))
    .mul(mirror);
  const ray = slope.mul(scale).mul(mirror).div(5.8);
  const eye = origin.add(ray.mul(2.4)).sub(vec2(shift, 0));
  const end = depth.mul(5.8).sub(2.4);
  const point = eye.add(ray.mul(end));
  const local = vec3(point, end);
  const thickness = vec2(roomBounds.width, roomBounds.height);
  const view = eye.div(thickness).add(vec2(0.5, 0));
  const delta = ray.div(thickness);
  const textureScale = vec2(6, 3);
  const footprint = cells.mul(vec2(bayWidth, 1)).div(thickness).div(textureScale);
  const gradients = vec2(sign, rise.negate());
  const close = (dx: Pair, dy: Pair) => {
    const sun = cabin.sun.mul(vec3(sign, 1, 1));
    const toGlass = sun.xy.div(sun.z.max(0.062));
    const strength = sun.z.smoothstep(0.05, 0.32).mul(sun.y.smoothstep(0.014, 0.163));
    const track = 0.267;
    const shut = cabin.design.greaterThan(0.92);
    const drawn = vec2(18.71, 4.207).mul(seed).fract().pow2().mul(3.61);
    const gap = shut.select(vec2(-0.056), vec2(3.736).sub(drawn));
    const exposure = gap.x.add(gap.y).max(0).div(bayWidth);
    const sky = cabin.sky.mul(exposure.mul(0.617).add(0.542));
    const lit = { ...cabin, sky };
    const voile = cabin.design.mul(0.74).add(0.248);
    const opening = (x: F, h: F) => {
      const tie = h.div(height).clamp().mul(Math.PI).sin().mul(seed).mul(shut.select(0, 0.246));
      return gap.x.add(x).min(gap.y.sub(x)).add(tie);
    };
    const terrace = height.sub(5).abs().lessThan(0.26);
    const low = float(3.053).sub(toGlass.y.mul(0.64));
    const high = float(3.477).sub(toGlass.y.mul(0.07));
    const beam = (hit: RGB) => {
      const travel = hit.z.add(2.4);
      const light = hit.xy.add(toGlass.mul(travel));
      const across = light.x.add(shift);
      const u = across.abs();
      const clearance = height.sub(0.52).sub(light.y).sub(toGlass.y.mul(1.78));
      const cloth = light.sub(toGlass.mul(track));
      const slit = opening(cloth.x.add(shift), cloth.y);
      const jamb = slit.min(float(bayWidth / 2 - 0.19).sub(u));
      const edge = clearance.min(jamb).min(light.y.sub(0.084));
      const lintel = light.y.sub(2.48);
      const head = lintel.abs().sub(0.0345).max(u.sub(2.07));
      const stile = u.sub(2.05).abs();
      const post = u.min(terrace.select(stile, stile.max(lintel))).sub(0.04);
      const reach = across.add(toGlass.x.mul(0.355)).abs().sub(3.775);
      const shade = low.sub(light.y).max(light.y.sub(high)).max(reach);
      const clear = edge.min(head).min(post).min(terrace.select(shade, 1));
      const cut = clear.div(travel.mul(0.014).add(pixel).add(0.012));
      const diffuse = slit.sub(voile).smoothstep(-0.094, 0.094).mul(0.603).add(0.397);
      return vec3(1, 0.874, 0.711).mul(strength).mul(cut.smoothstep(-1, 1)).mul(diffuse);
    };
    const hanging = plan.equal(4);
    const sleeping = plan.equal(2).or(hanging);
    const collection = cells.floor().dot(vec2(0.462, 0.352)).add(cabin.design.mul(0.172)).fract();
    const panel = collection
      .lessThan(0.5)
      .select(collection.lessThan(0.25).select(0, 1), collection.lessThan(0.75).select(3, 5));
    const backing = sleeping.select(plan, panel);
    const trace = (z: F, row: F, art = false) => {
      let xy = view.add(delta.mul(z)),
        tileX = plan;
      const frame = xy.min(xy.oneMinus()).mul(thickness);
      let edge = frame.x.min(frame.y).min(end.sub(z).add(pixel.mul(0.62)));
      if (art) {
        const side = point.x.add(shift).greaterThan(bayWidth / 2 - 0.002);
        const shown = side.and(cabin.design.greaterThan(0.232));
        const lunar = backing.equal(0).or(backing.equal(2));
        const ratio = lunar.select(1.411, 1.72).add(seed.sub(0.5).mul(0.408));
        const print = vec2(end.sub(1.59).sub(collection.mul(0.587)), point.y.sub(1.674)).mul(ratio);
        const trim = lunar.select(vec2(0.466, 0.707), vec2(1.409, 0.631));
        const corner = lunar.select(vec2(0.895, 2.188), vec2(2.28, 2.183));
        const mat = trim.sub(print.abs());
        edge = shown.select(mat.x.min(mat.y).div(ratio), edge);
        xy = shown.select(print.add(corner).div(thickness), xy);
        tileX = shown.select(lunar.select(1, 0), backing);
      }
      const uv = xy.clamp(vec2(0.003, 0.004), vec2(0.997, 0.996));
      const tile = vec2(uv.x.add(tileX), row.add(uv.y.oneMinus()));
      const shot = atlas.sample(tile.div(textureScale)).grad(dx, dy);
      const coverage = shot.a.mul(edge.div(pixel).smoothstep(-0.6, 0.6));
      const light = sky.add(lamps.mul(shot.r.smoothstep(0.72, 0.96).mul(1.48).add(0.74)));
      return { rgb: shot.rgb.pow2().mul(light), coverage };
    };
    const study = plan.equal(1);
    const tiled = study.or(sleeping).select(1, 0);
    const direction = vec2(sun.x, sun.z.negate()).div(sun.y.max(0.09));
    const cast = local.xz.add(direction.mul(0.502));
    const seats = vec2(cast.x.abs().sub(1.156), cast.y.sub(1.294)).length();
    const centre = local.xz.sub(vec2(0, 0.825));
    const span = direction.dot(direction).max(0.001);
    const t = centre.dot(direction).negate().div(span).clamp(0, 0.51);
    const stemShade = centre.add(direction.mul(t)).length().sub(0.124);
    const discShade = cast.sub(vec2(0, 0.825)).length().sub(0.479);
    const occluder = discShade.min(stemShade).min(seats.sub(0.426));
    const shade = occluder.smoothstep(-0.062, 0.094).mul(0.89).add(0.11);
    const direct = beam(local);
    const sunlit = direct.mul(shade.max(tiled).max(local.y.smoothstep(0, 0.075)));
    const room = cabinShell(local, lit, shift, pixel, tiled, sunlit);
    const wall = trace(float(3.4), float(0), true);
    const matte = vec3(1.058, 1.013, 0.93).mul(wall.rgb.g);
    const finish = mix(wall.rgb, matte, seed.mul(0.61)).mul(0.796);
    const rear = mix(room, finish, wall.coverage);
    const fixtureDepth = hanging.select(2.704, sleeping.select(2.68, 2.528));
    const casework = trace(fixtureDepth, float(1));
    const mounted = eye.add(ray.mul(fixtureDepth));
    const right = mounted.x.sub(1.454).abs().min(mounted.x.sub(1.797).abs());
    const left = mounted.x.add(1.569).abs();
    const bedside = hanging.select(mounted.x.abs().sub(1.74).abs(), 1);
    const wire = plan
      .equal(0)
      .select(right, plan.equal(3).select(left.min(left.sub(0.335).abs()), bedside));
    const drop = wire
      .sub(0.009)
      .max(mounted.y.negate().add(roomBounds.height - 0.06))
      .max(fixtureDepth.sub(end));
    const brass = sky.add(lamps).mul(vec3(0.411, 0.236, 0.128));
    const socket = mix(brass, rear, drop.div(pixel).smoothstep(-0.59, 0.59));
    const cabinet = mix(socket, casework.rgb, casework.coverage);
    const chairs = trace(sleeping.select(0.74, study.select(0.58, 1.26)), float(2));
    const rendered = mix(cabinet, chairs.rgb, chairs.coverage);
    const lampDepth = study.select(1.322, hanging.select(fixtureDepth, 2.876));
    const lamp = trace(lampDepth, study.select(2, 1));
    const fixture = eye.add(ray.mul(lampDepth));
    const base = study.select(
      fixture.x.add(1.097).abs().lessThan(0.29).and(fixture.y.greaterThan(0.834)),
      fixture.x.abs().greaterThan(1.412).and(fixture.y.greaterThan(0.84)),
    );
    const furnished = furniture({
      pane: view,
      slope: delta.mul(3.4),
      depth: end.max(0).div(3.4),
      plan: end.greaterThan(0).select(plan, -1),
      mirror: float(1),
      pixel: pixel.mul(0.32),
      light: lamps.mul(0.71),
      daylight: sky.add(direct.mul(1.317)),
      rear: socket,
      middle: cabinet,
      furn: rendered,
      lampDepth,
      luminaire: vec4(lamp.rgb, base.select(lamp.coverage, 0)),
    });
    const tray = trace(float(0.825), float(2));
    const glass = eye.add(ray.mul(0.825));
    const table = plan.equal(0).select(0.568, 0.466);
    const baseY = glass.y.sub(table);
    const set = glass.x.abs().lessThan(0.32).and(baseY.greaterThan(0.017));
    const stem = vec2(glass.x.add(0.093), baseY.sub(0.309));
    const petal = stem.mul(1.25).add(vec2(0.5, 0)).clamp();
    const stamen = vec2(petal.x.add(plan.equal(0).select(1, 0)).mul(0.5), petal.y);
    const bloom = spray.sample(stamen).level(pixel.mul(200).max(1).log2().min(3));
    const open = plan.notEqual(3).and(end.greaterThan(0.825));
    const cover = open.and(petal.y.greaterThan(0)).select(bloom.a, 0);
    const cut = mix(tray.rgb, bloom.rgb.pow2().mul(sky.mul(1.49).add(lamps)), cover);
    const standing = trace(float(1.742), float(2));
    const post = eye.x.add(ray.x.mul(1.742)).greaterThan(1.647).and(plan.equal(3));
    const coverage = set.select(tray.coverage, 0).max(cover);
    const wallLamp = mix(cabinet, standing.rgb, post.select(standing.coverage, 0));
    const layer = vec4(mix(wallLamp, cut, coverage), coverage);
    const salon = lounge(eye, ray, end, lit, pixel, furnished, layer, sun, beam);
    const cloth = origin.add(ray.mul(track));
    return drapery(cloth, cabin, opening(cloth.x, cloth.y).negate(), voile, pixel, salon);
  };
  return Fn(() => {
    const result = distant.toVar();
    const dx = dFdx(footprint).mul(gradients).toVar();
    const dy = dFdy(footprint).mul(gradients).toVar();
    const weight = detail.toVar();
    If(weight.greaterThan(0).and(height.greaterThan(6.35)), () => {
      result.assign(mix(result, gallery(), weight));
    }).ElseIf(weight.greaterThan(0), () => {
      result.assign(mix(result, close(dx, dy), weight));
    });
    return result;
  })();
}

function cabinShell(p: RGB, cabin: Cabin, shift: F, pixel: F, tiled: F, sun: RGB) {
  const { height, lamps: light, sky, seed } = cabin;
  const gate = (d: F) => d.div(pixel).smoothstep(-0.55, 0.55);
  const { x, y, z } = p;
  const span = float(bayWidth / 2).sub(x.add(shift).abs());
  const head = height.sub(y);
  const depth = z.add(2.4);
  const back = z.negate().add(3.4);
  const side = span.lessThan(0.001);
  const ceil = head.lessThan(0.001);
  const az = side.select(z, x);
  const grid = az.mul(1.276).fract().sub(0.5).abs();
  const step = gate(grid.sub(0.483));
  const grain = az.mul(89).add(y.mul(0.917).sin().mul(3.8)).sin();
  const fine = pixel.smoothstep(0.008, 0.069).oneMinus();
  const joint = step.mul(0.58).oneMinus();
  const walnut = vec3(0.289, 0.131, 0.062).mul(grain.mul(fine).mul(0.094).add(1)).mul(joint);
  const cove = head.sub(0.222).abs();
  const glow = cove.mul(6.97).pow2().add(1).reciprocal();
  const foot = y.smoothstep(0.06, 0.235).mul(0.71).add(0.29);
  const jamb = x.add(3.076).abs().sub(0.47).max(y.sub(2.49));
  const recess = gate(jamb.abs().sub(0.037)).mul(0.88).add(0.12);
  const latch = x.add(2.757).abs().sub(0.082).max(y.sub(1.011).abs().sub(0.025));
  const plaster = mix(vec3(0.595, 0.533, 0.427), vec3(0.186, 0.261, 0.273), seed);
  const pier = gate(z.sub(0.413).abs().sub(0.196));
  const veneer = mix(walnut.mul(0.65), plaster, side.select(pier, gate(jamb)));
  const handle = side.select(0, gate(latch).oneMinus());
  const coating = mix(veneer.mul(side.select(1, recess)), vec3(0.698, 0.401, 0.152), handle);
  const edge = side.select(back, span);
  const dark = edge.smoothstep(0, 0.54).mul(0.578).add(0.422);
  const direct = light.mul(glow.mul(1.35).add(0.32)).add(sky.mul(0.49)).add(sun.mul(0.52));
  const surface = coating.mul(foot).mul(direct).mul(dark);
  const strip = gate(cove.sub(0.015)).oneMinus().mul(0.67);
  const lamp = vec2(z.sub(0.413), y.sub(1.781));
  const reach = lamp.mul(vec2(2.19, 1.12));
  const spill = reach.dot(reach).mul(2.754).add(1).reciprocal();
  const housing = lamp.x.abs().sub(0.092).max(lamp.y.abs().sub(0.29));
  const opal = gate(housing).oneMinus();
  const ring = gate(housing.abs().sub(0.033)).mul(0.752).add(0.248);
  const candle = light.mul(opal.mul(1.16).add(spill)).add(sky.mul(opal).mul(0.452));
  const walls = side.select(surface.add(candle).mul(ring), surface).add(light.mul(strip));
  const reveal = back.min(span).min(depth).smoothstep(0.003, 0.343);
  const spot = vec2(x.abs().sub(1.713), z.sub(0.347).abs().sub(1.26)).length();
  const scatter = spot.mul(3.195).pow2().add(1).reciprocal();
  const downlight = gate(spot.negate().add(0.079)).add(scatter.mul(0.273));
  const top = sky.add(light.mul(0.634)).mul(reveal.mul(0.154).add(0.123)).add(light.mul(downlight));
  const floor = cabinFloor(p, back, fine, pixel, light, sky.add(sun.mul(1.92)), tiled).mul(
    reveal.mul(0.61).add(0.39),
  );
  return y.lessThan(0.001).select(floor, ceil.select(top, walls));
}

function cabinFloor(p: RGB, back: F, fine: F, pixel: F, light: RGB, sky: RGB, tiled: F) {
  const { x, z } = p;
  const inset = x.abs().sub(1.853).max(z.sub(1.191).abs().sub(1.675));
  const seam = inset.add(0.079).abs().div(pixel.add(0.018)).smoothstep(0.1, 1);
  const weave = x.mul(204).sin().mul(z.mul(151).cos()).mul(fine).mul(0.106).add(1);
  const rug = mix(vec3(0.509, 0.295, 0.115), vec3(0.219, 0.212, 0.188), seam).mul(weave);
  const board = x.mul(5.34).fract().sub(0.5).abs().smoothstep(0.453, 0.497);
  const wood = vec3(0.36, 0.234, 0.144).mul(board.mul(fine).mul(0.334).oneMinus());
  const floor = mix(rug, wood, inset.div(pixel).smoothstep(-0.51, 0.51).max(tiled));
  const { at } = seatFrame(p);
  const foot = at.abs().sub(vec2(0.327, 0.29)).length();
  const penumbra = at.length().smoothstep(0.204, 0.872);
  const table = vec2(x, z.sub(0.825)).length().sub(0.283);
  const ao = foot.min(table).smoothstep(0.007, 0.118).mul(0.864).add(0.136);
  const unit = vec2(x.abs().sub(2.076), z.sub(2.784).abs().sub(0.339)).max(0).length();
  const contact = unit.smoothstep(0.01, 0.317).mul(0.783).add(0.217);
  const falloff = back.smoothstep(0.026, 2.28).mul(0.31).add(0.69);
  const glow = light.mul(0.547).add(sky.mul(falloff));
  return floor
    .mul(glow)
    .mul(ao.max(tiled))
    .mul(contact)
    .mul(penumbra.mul(0.68).add(0.32).max(tiled));
}

function drapery(cloth: Pair, cabin: Cabin, distance: F, voile: F, pixel: F, room: RGB) {
  const { height, seed, lamps: light, sky } = cabin;
  const h = cloth.y.div(height).clamp();
  const sheer = distance.add(voile);
  const panel = distance.div(pixel).smoothstep(-0.63, 0.63);
  const coverage = sheer.div(pixel).smoothstep(-0.63, 0.63);
  const gather = distance.mul(7.61).add(seed.mul(5.32)).sin();
  const phase = distance.mul(h.mul(3.92).add(29.77)).add(gather.mul(1.486));
  const warp = phase.add(h.mul(4.23).cos().mul(distance.add(0.182)));
  const fold = warp.sin().mul(0.237).sub(warp.mul(2).cos().mul(0.072));
  const threads = warp.mul(4.11).cos().mul(0.061).add(cloth.x.mul(578).sin().mul(0.036));
  const weave = threads.mul(pixel.smoothstep(0.002, 0.012).oneMinus()).add(gather.mul(0.079));
  const weft = fold.mul(pixel.smoothstep(0.01, 0.066).oneMinus()).add(weave).add(0.93);
  const hem = distance
    .sub(0.037)
    .abs()
    .div(pixel.add(0.008))
    .smoothstep(0, 1)
    .mul(0.284)
    .add(0.716);
  const shade = cloth.y.min(height.sub(cloth.y)).smoothstep(0.019, 0.483).mul(0.561).add(0.439);
  const drape = mix(vec3(0.655, 0.574, 0.463), vec3(0.181, 0.239, 0.251), seed.mul(7.21).fract());
  const linen = mix(vec3(0.798, 0.734, 0.61), drape, panel);
  const wrap = distance.mul(3.714).pow2().add(1).reciprocal();
  const curtain = linen
    .mul(weft)
    .mul(hem)
    .mul(shade)
    .mul(sky.add(light.mul(wrap.mul(0.543).add(0.276))));
  const veil = warp.sin().mul(0.077).add(0.385);
  return mix(room, curtain, mix(veil, panel, panel).mul(coverage));
}

function seatFrame(p: RGB) {
  const right = p.x.greaterThan(0);
  const c = right.select(0.8504, 0.95233);
  const s = right.select(0.52609, 0.30506);
  const rotation = vec2(c, s);
  const offset = vec2(p.x.abs().sub(1.156), p.z.sub(right.select(1.24, 1.37)));
  const at = vec2(offset.dot(rotation), offset.dot(vec2(s.negate(), c)));
  return { c, s, at, right };
}

function lounge(
  eye: Pair,
  ray: Pair,
  end: F,
  cabin: Cabin,
  pixel: F,
  furnished: RGB,
  tray: Node<'vec4'>,
  daylight: RGB,
  beam: (p: RGB) => RGB,
) {
  const { plan, sky, lamps } = cabin;
  const close = pixel.smoothstep(0.024, 0.066).oneMinus();
  const visible = plan.equal(0).or(plan.equal(3)).or(plan.equal(5));
  const first = vec3(eye, 0);
  const dir = vec3(ray, 1);
  const last = first.add(dir.mul(end));
  const tableHeight = plan.equal(0).select(0.568, 0.466);
  return Fn(() => {
    const result = furnished.toVar();
    const edge = end.min(1.968).toVar();
    const still = tray.toVar();
    const blend = visible.select(close, 0);
    result.assign(mix(result, still.rgb, blend));
    If(
      visible
        .and(close.greaterThan(0))
        .and(edge.greaterThan(0.28))
        .and(eye.y.min(last.y).lessThan(1.12)),
      () => {
        const dz = dir.length().reciprocal().toVar();
        const t = float(0.294).toVar();
        const aa = pixel.mul(0.21).clamp(0.00038, 0.007).toVar();
        const step = float(1).toVar();
        const surface = vec3(0, 1, 0).toVar();
        const mat = float(0).toVar();
        const limit = still.a.greaterThan(0.45).select(0.825, edge);
        const coverage = float(0).toVar();
        const hit = vec3(0).toVar();
        Loop(32, () => {
          If(t.greaterThan(limit), () => {
            Break();
          });
          const p = first.add(dir.mul(t)).toVar();
          const { c, s, at } = seatFrame(p);
          const x = at.x;
          const y = p.y;
          const z = at.y;
          step.assign(10);
          const select = (normal: RGB, d: F, finish: number) => {
            const better = d.lessThan(step).toVar();
            mat.assign(better.select(finish, mat));
            surface.assign(better.select(normal, surface));
            step.assign(d.min(step));
          };
          const box = (q: RGB, size: RGB, r: number, finish: number) => {
            const inner = size.sub(r);
            const bevel = q.sub(q.clamp(inner.negate(), inner));
            const len = bevel.length().max(0.00001);
            const n = bevel.div(len);
            const normal = vec3(
              n.x.mul(c).sub(n.z.mul(s)).mul(p.x.sign()),
              n.y,
              n.x.mul(s).add(n.z.mul(c)),
            );
            select(normal, len.sub(r), finish);
          };
          box(vec3(x, y.sub(0.414), z), vec3(0.36, 0.0845, 0.383), 0.078, 0);
          const arm = x.sub(x.sign().mul(0.327));
          const support = z.sub(z.sign().mul(0.29));
          const tilt = y.sub(0.713);
          const rear = z.sub(0.306).sub(tilt.mul(0.16));
          box(vec3(arm, y.sub(0.572), z), vec3(0.064, 0.149, 0.354), 0.061, 0);
          box(vec3(x, tilt, rear), vec3(0.375, 0.3285, 0.0945), 0.092, 0);
          box(vec3(arm, y.sub(0.228), support), vec3(0.0295, 0.228, 0.0295), 0.009, 1);
          box(vec3(x, y.sub(0.328), z), vec3(0.345, 0.0125, 0.352), 0.009, 2);
          const center = vec2(p.x, p.z.sub(0.825));
          const radius = center.length().max(0.00001);
          const disc = (height: F, half: F, width: number, r: number, finish: number) => {
            const q = vec2(
              radius.sub(width - r).max(0),
              height.sub(height.clamp(half.negate().add(r), half.sub(r))),
            );
            const len = q.length().max(0.00001);
            const normal = vec3(
              center.x.mul(q.x).div(radius),
              q.y,
              center.y.mul(q.x).div(radius),
            ).div(len);
            select(normal, len.sub(r), finish);
          };
          const shaft = tableHeight.mul(0.5);
          disc(y.sub(0.02), float(0.02), 0.291, 0.008, 2);
          disc(y.sub(shaft).add(0.007), shaft.sub(0.036), 0.113, 0.009, 1);
          disc(y.sub(tableHeight).add(0.015), float(0.032), 0.493, 0.011, 3);
          If(step.lessThan(aa), () => {
            coverage.assign(1);
            hit.assign(p);
            Break();
          });
          t.addAssign(step.mul(dz));
        });
        const { at, right } = seatFrame(hit);
        const seat = right.select(vec3(0.296, 0.129, 0.073), vec3(0.066, 0.152, 0.165));
        const velvet = mix(seat, vec3(0.718, 0.614, 0.484), cabin.seed.mul(0.852));
        const grain = at.x.mul(147).sin().mul(hit.y.mul(205).sin()).mul(0.077).add(1);
        const fillet = hit.y.sub(tableHeight).add(0.028).abs().smoothstep(0.007, 0.012);
        const brass = vec3(0.641, 0.361, 0.124);
        const vase = hit.xz.sub(vec2(-0.093, 0.825)).length().sub(0.055);
        const book = hit.xz.sub(vec2(0.176, 0.804)).abs().sub(vec2(0.112, 0.147)).max(0).length();
        const contact = book.min(vase).smoothstep(0, 0.095).mul(0.544).add(0.456);
        const quartz = mix(brass, vec3(0.639, 0.553, 0.446), fillet).mul(contact);
        const albedo = mat
          .equal(0)
          .select(
            velvet,
            mat.equal(1).select(vec3(0.268, 0.117, 0.046), mat.equal(2).select(brass, quartz)),
          );
        const sun = surface.dot(vec3(-0.424, 0.758, -0.49)).max(0);
        const lamp = surface.y.mul(0.507).add(0.76);
        const incidence = surface.dot(dir).mul(dz).abs().clamp();
        const sheen = incidence.oneMinus().pow2().mul(mat.equal(2).select(0.154, 0.045));
        const onto = at.x.abs().sub(0.271).abs().min(at.y.sub(0.221).abs());
        const cushion = onto.smoothstep(0.004, 0.102).mul(0.413).add(0.587);
        const shade = hit.y
          .smoothstep(0.012, 0.584)
          .mul(0.559)
          .add(0.441)
          .mul(mat.equal(0).select(cushion, 1));
        const lighting = lamps.mul(lamp).add(sky.mul(sun.mul(0.821).add(0.48)));
        const key = surface.dot(vec3(daylight.xy, daylight.z.negate())).max(0);
        const fill = lighting.add(beam(hit).mul(key).mul(1.51));
        const shaded = fill.mul(albedo.mul(grain).add(sheen)).mul(shade);
        result.assign(mix(result, shaded, coverage.mul(blend)));
      },
    );
    return result;
  })();
}
