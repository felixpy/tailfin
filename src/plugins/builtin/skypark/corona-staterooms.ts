import * as THREE from 'three/webgpu';
import {
  dFdx,
  cameraPosition,
  normalWorld,
  positionWorld,
  normalize,
  reflect,
  float,
  dFdy,
  mix,
  fwidth,
  texture,
  uv,
  uniform,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { ShipContext } from './spec';
import { roomBounds } from './corona-room-plans';
import { furniture } from './corona-furnishing';
import { liningDetails, lampProfile } from './corona-room-relief';
import { suiteDepth } from './suite-depth';
import { finishMap } from './corona-texel';

const rollerThreshold = 0.869;
const gapBase = 0.159;
const gapRange = 0.251;
const gapSplit = 0.167;
const transom = 0.715;

function windows(ctx: ShipContext) {
  const frac = (x: number) => x - Math.floor(x);
  return finishMap(ctx, 576, 384, (x, y) => {
    const u = x / 12,
      v = y / 12;
    const seed = frac(Math.floor(u) * 0.37621 + Math.floor(v) * 0.73201);
    const split = frac(seed * 16.347);
    const occupant = frac(seed * 8.173);
    const lit = THREE.MathUtils.smoothstep(occupant, 0.17, 0.37) * (occupant * 0.75 + 0.25);
    const lounge = v >= 26;
    const opening = frac(u),
      height = frac(v);
    const center = Math.abs(opening - 0.5);
    const gathered = Math.abs(opening - 0.5 + (split - 0.5) * 0.675);
    const blind =
      occupant > rollerThreshold
        ? height > split * 0.49 + 0.489
        : gathered > seed * gapRange + split * gapSplit + gapBase;
    const cloth = blind && !lounge;
    const trim =
      center > 0.443 || Math.abs(height - 0.713) < 0.042 || height < 0.064 || height > 0.92;
    const trans = trim ? 0.197 : 1;
    const ambient = cloth ? 0.32 : 0.149;
    const width = Math.abs(center - 0.352);
    const lamp = Math.max(0, 1 - Math.hypot(width, height - 0.384) * 8.8);
    const cove = height > 0.71 && center < 0.38 && height < 0.882;
    const level = lounge ? Math.max(0.71, lit) : lit;
    const light = cloth ? 0.215 * (1 - height * 0.58) : 0.061 + (cove ? 0.123 : 0.0) + lamp * 1.51;
    const upper = THREE.MathUtils.clamp((height - transom) * 12 + 0.5, 0, 1);
    return [level * light * trans * 2.18, ambient * trans, seed, upper];
  });
}

export function joinery({ bag }: ShipContext) {
  if (import.meta.env.SSR) return bag.track(new THREE.Texture());
  const canvas = document.createElement('canvas');
  canvas.width = 2304;
  canvas.height = 960;
  const paint = canvas.getContext('2d');
  const map = bag.track(new THREE.CanvasTexture(canvas));
  map.name = 'Corona · stateroom joinery';
  map.flipY = false;
  map.anisotropy = 4;
  if (!paint) return map;
  paint.fillStyle = '#7b5845';
  paint.fillRect(0, 0, canvas.width, 320);
  const stop = new AbortController();
  bag.add(() => stop.abort());
  async function load() {
    const response = await fetch(new URL('./corona-rooms.webp', import.meta.url), {
      signal: stop.signal,
    });
    if (!response.ok || bag.isDisposed) return;
    const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
    try {
      if (bag.isDisposed) return;
      paint?.drawImage(image, 0, 0);
      map.needsUpdate = true;
    } finally {
      image.close();
    }
  }
  void load().catch(() => undefined);
  return map;
}

export function staterooms(ctx: ShipContext) {
  const atlas = texture(joinery(ctx));
  const material = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Corona · suites',
      envMapIntensity: 0.32,
      metalness: 0.09,
    }),
  );
  const day = uniform(1).onRenderUpdate(() =>
    THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -8, 17),
  );
  const cells = uv().mul(vec2(6, 32));
  const { wall, back, reveal, slope, depth, hit } = suiteDepth(cells, vec2(0.743, 0.893));
  const pixel = fwidth(cells).length().max(0.001);
  const close = pixel.smoothstep(0.056, 0.245).oneMinus();
  const pane = cells.fract();
  const bay = cells.floor();
  const lounge = cells.y.mod(32).greaterThanEqual(26).select(1, 0);
  const seed = bay.dot(vec2(0.37621, 0.73201)).fract();
  const occupant = seed.mul(8.173).fract();
  const intensity = occupant
    .smoothstep(0.17, 0.37)
    .mul(occupant.mul(0.75).add(0.25))
    .max(lounge.mul(0.71));
  const tint = mix(vec3(1, 0.565, 0.236), vec3(1, 0.81, 0.573), seed);
  const paint = vertexColor().rgb;
  const sky = vec3(0.186, 0.236, 0.291).mul(day);
  const tile = vec2(6, 3);
  const footprint = cells.div(tile);
  const offsetPlan = bay.y.mod(4).mul(5).add(bay.y.div(12).floor().mul(2));
  const plan = bay.x.add(bay.x.div(6).floor().mul(2)).add(offsetPlan).add(4).mod(6);
  const mirror = seed.mul(29.32).fract().lessThan(0.5);
  const orientation = vec2(mirror.select(-1, 1), -1);
  const dx = dFdx(footprint).mul(orientation);
  const dy = dFdy(footprint).mul(orientation);
  const trace = (z: THREE.Node<'float'>, layer: THREE.Node<'float'>) => {
    const p = pane.add(slope.mul(z)).clamp(0.005, 0.995);
    const st = vec2(plan.add(mirror.select(p.x.oneMinus(), p.x)), p.y.oneMinus().add(layer));
    const scene = atlas.sample(st.div(tile)).grad(dx, dy);
    const radiance = scene.rgb.pow2();
    const task = scene.r.smoothstep(0.73, 0.978);
    const indirect = radiance.mul(sky).mul(1.47);
    const direct = radiance.mul(tint).mul(intensity).mul(task.mul(1.63).add(0.693));
    const clipped = depth.sub(z).div(pixel).smoothstep(-0.5, 0.5);
    return { light: indirect.add(direct), coverage: scene.a.mul(clipped) };
  };
  const rear = trace(float(1), float(0));
  const middle = trace(float(0.755), float(1));
  const front = trace(float(0.336), float(2));
  const cove = hit.y.sub(0.902).abs().div(pixel.add(0.049)).smoothstep(0.09, 1).oneMinus();
  const spill = tint.mul(cove.mul(0.323).add(0.112)).mul(intensity).mul(depth).mul(close);
  const height = hit.y.min(hit.y.oneMinus());
  const lining = height.smoothstep(0.003, 0.019);
  const channel = depth.mul(8).fract().sub(0.5).abs();
  const reeding = channel.smoothstep(0.367, 0.486).mul(pixel.smoothstep(0.007, 0.074).oneMinus());
  const brass = mix(vec3(0.733, 0.475, 0.288), vec3(0.363, 0.249, 0.132), reeding);
  const side = lining.mul(hit.x.min(hit.x.oneMinus()).smoothstep(0, 0.067).oneMinus());
  const sheen = mix(vec3(1), brass, side);
  const overhead = hit.y.sub(0.385).abs().mul(1.26);
  const radial = vec2(depth.sub(0.758), overhead).length();
  const bounce = radial.mul(5.3).pow2().add(1).reciprocal().mul(side).mul(intensity).mul(0.224);
  const under = depth.sub(0.336).abs().min(depth.sub(0.755).abs()).smoothstep(0.003, 0.141);
  const rug = hit.x
    .min(hit.x.oneMinus())
    .smoothstep(0.041, 0.167)
    .mul(hit.y.smoothstep(0, 0.05).oneMinus());
  const toe = mix(1, under.mul(0.627).add(0.371), rug);
  const corners = wall.mul(day).add(spill).add(tint.mul(bounce)).mul(sheen).mul(toe);
  const rearWall = liningDetails(
    hit,
    pixel,
    rear.light,
    tint.mul(intensity),
    sky,
    plan,
    orientation.x,
  );
  const inner = mix(corners, rearWall, back);
  const cabinet = mix(inner, middle.light, middle.coverage);
  const shell = mix(cabinet, front.light, front.coverage);
  const writing = plan.equal(1);
  const hanging = plan.equal(4);
  const lampDepth = writing.select(1.322, hanging.select(2.704, 2.876));
  const fraction = lampDepth.div(roomBounds.depth);
  const pic = trace(fraction, writing.select(2, 1));
  const xy = pane.add(slope.mul(fraction));
  const x = xy.x.sub(0.5).mul(orientation.x).mul(roomBounds.width);
  const y = xy.y.mul(roomBounds.height);
  const lamp = writing.select(
    x.add(1.097).abs().lessThan(0.288).and(y.greaterThan(0.835)),
    x
      .abs()
      .greaterThan(1.419)
      .and(y.greaterThan(hanging.select(0.842, 0.871))),
  );
  const size = vec2(roomBounds.width, roomBounds.height);
  const luminaire = lampProfile(
    pane.sub(vec2(0.5, 0)).mul(size),
    slope.mul(size).div(roomBounds.depth),
    plan,
    tint.mul(intensity),
    sky,
    pixel,
    depth.mul(roomBounds.depth),
    vec4(pic.light, lamp.select(pic.coverage, 0)),
    lampDepth,
  );
  const furnished = furniture({
    fineJoinery: true,
    pane,
    slope,
    depth,
    plan,
    mirror: orientation.x,
    pixel,
    light: tint.mul(intensity).mul(0.724),
    daylight: sky.mul(1.47),
    rear: inner,
    middle: cabinet,
    furn: shell,
    lampDepth,
    luminaire,
  });

  const inside = furnished.mul(paint).mul(reveal);
  const split = seed.mul(16.347).fract();
  const offset = split.sub(0.5).mul(0.675);
  const gathered = pane.x.sub(0.5).add(offset).abs();
  const gap = seed.mul(gapRange).add(split.mul(gapSplit)).add(gapBase);
  const roller = occupant.greaterThan(rollerThreshold);
  const fabricEdge = roller.select(pane.y.sub(split.mul(0.49).add(0.489)), gathered.sub(gap));
  const cloth = fabricEdge.sub(lounge).div(pixel).smoothstep(-0.5, 0.5);
  const pleats = roller.select(
    pane.y.mul(171),
    pane.x.mul(split.mul(66).add(77)).add(seed.mul(7)).add(pane.y.mul(2).cos().mul(0.36)),
  );
  const fall = pleats
    .sin()
    .add(pleats.mul(2).cos().mul(0.29))
    .mul(pixel.smoothstep(0.006, 0.037).oneMinus());
  const shade = pane.y.oneMinus().smoothstep(0, 0.289).mul(0.52).add(0.43);
  const fabric = mix(vec3(0.6, 0.493, 0.37), vec3(0.285, 0.364, 0.378), seed)
    .mul(sky.add(tint.mul(intensity).mul(0.48)))
    .mul(paint)
    .mul(fall.mul(roller.select(0.198, 0.43)).add(1))
    .mul(shade);
  const frame = pane.min(pane.oneMinus());
  const center = pane.x.sub(0.5).abs().max(pane.y.sub(0.713));
  const rail = pane.y.sub(0.713).abs().min(center);
  const joint = rail.min(frame.x.sub(0.008)).min(frame.y.sub(0.016));
  const hardware = pane.x.sub(0.473).abs().sub(0.004).max(pane.y.sub(0.283).abs().sub(0.069));
  const latch = hardware.negate().div(pixel).smoothstep(-0.5, 0.5);
  const gasket = joint.sub(0.011).div(pixel).smoothstep(-0.5, 0.5);
  const lip = joint.sub(0.011).abs().sub(0.0025).div(pixel).smoothstep(-0.5, 0.5).oneMinus();
  const railColor = mix(
    vec3(0.027, 0.034, 0.036),
    vec3(0.46, 0.307, 0.148),
    lip.max(latch).mul(close),
  );
  const glazing = mix(0.825, gasket.mul(latch.oneMinus()), close);
  const perspective = slope.x.abs().smoothstep(0.2, 1.1);
  const city = windows(ctx);
  city.uvNode = cells.div(vec2(48, 32));
  const casement = mix(city.a, pane.y.smoothstep(transom - 0.01, transom + 0.01), close);
  const view = normalize(cameraPosition.sub(positionWorld));
  const tilt = casement
    .mul(0.153)
    .add(mix(city.b, seed, close).mul(0.029))
    .add(0.052);
  const axis = normalize(normalWorld.sub(vec3(0, tilt, 0)));
  const ray = reflect(view.negate(), axis);
  const skyLight = ctx.reflectSky?.(positionWorld, ray).clamp(0, 6) ?? vec3(0);
  const grazing = axis.dot(view).saturate().oneMinus().pow(4);
  const f0 = vec3(0.094, 0.117, 0.135);
  const coat = f0.add(f0.oneMinus().mul(grazing));
  const reflectance = mix(0.736, 1.465, perspective).add(casement.mul(0.454));
  const reflectionColor = skyLight
    .mul(coat)
    .mul(reflectance)
    .mul(pixel.smoothstep(0.16, 0.72).mul(-0.41).add(1));
  const evening = mix(vec3(1, 0.524, 0.242), vec3(1, 0.802, 0.528), city.b);
  const distance = evening.mul(city.r).mul(0.65).add(sky.mul(city.g).mul(0.629)).mul(paint);
  const indoors = mix(distance, mix(inside, fabric, cloth), close)
    .mul(day.mul(0.273).add(1))
    .mul(casement.mul(0.393).oneMinus())
    .mul(coat.mul(0.69).oneMinus());
  material.colorNode = mix(railColor, vec3(0.014, 0.026, 0.034), glazing).mul(paint);
  material.emissiveNode = indoors.add(reflectionColor).mul(glazing);
  material.roughnessNode = glazing
    .mul(-0.123)
    .add(0.315)
    .add(pixel.smoothstep(0.017, 0.32).mul(0.254));
  material.aoNode = reveal;
  return material;
}
