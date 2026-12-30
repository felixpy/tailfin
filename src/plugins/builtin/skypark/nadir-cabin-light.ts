import {
  cameraPosition,
  normalWorld,
  normalView,
  modelViewMatrix,
  positionViewDirection,
  positionWorld,
  reflect,
  dFdx,
  dFdy,
  float,
  fwidth,
  mix,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { MeshStandardNodeMaterial, Node, Texture } from 'three/webgpu';
import type { ShipContext } from './spec';
import { suiteDepth } from './suite-depth';
import { joineryTiles } from './nadir-salon';
import { bandCoverage, stripCoverage } from './strip-coverage';
import { ceramicReturn } from './nadir-coatings';

type Float = Node<'float'>;

function plan(cells: Node<'vec2'>) {
  const suites = cells.y.greaterThanEqual(16);
  const at = cells.x.mod(20);
  const narrow = at.floor().equal(17);
  const west = at.lessThan(15);
  const last = at.lessThan(17).select(15, at.floor().min(18));
  const origin = suites.select(west.select(at.div(3).floor().mul(3), last), at.floor());
  const width = suites.select(west.select(3, narrow.select(1, 2)), 1);
  const x = at.sub(origin);
  const pane = vec2(x.div(width), cells.y.fract());
  const address = vec2(cells.x.floor().sub(x.floor()), cells.y.floor());
  const code = address.dot(vec2(0.71731, 0.31807)).fract();
  return { suites, width, pane, x, code };
}

function door(x: Float, y: Float, width: Float, flip: Node<'bool'>, pixel: Node<'vec2'>) {
  const dx = flip.select(width.sub(x), x).mul(3);
  const upright = (d: Float, half: number) => bandCoverage(d, float(half), pixel.x);
  const rail = (d: Float, half: number) => bandCoverage(d, float(half), pixel.y);
  const spacing = pixel.x.div(1.252);
  const latch = dx.sub(1.5).abs().mul(1.252);
  const top = y.sub(2.328);
  const rim = stripCoverage(dx, float(0.058 / 1.252), spacing)
    .max(rail(y.sub(0.079), 0.079))
    .max(rail(y.sub(2.801), 0.048));
  const leaf = upright(latch.sub(0.527), 0.028)
    .mul(top.smoothstep(0, 0.038).oneMinus())
    .max(rail(top, 0.029).mul(latch.smoothstep(0.55, 0.573).oneMinus()));
  const pull = upright(dx.sub(1.176).mul(1.252), 0.019).mul(rail(y.sub(1.136), 0.196));
  const trim = leaf.max(pull);
  const catchLight = stripCoverage(dx.sub(0.022 / 1.252), float(0.016 / 1.252), spacing).max(
    rail(y.sub(0.153), 0.01),
  );
  return { frame: rim.max(trim), trim: trim.add(catchLight).clamp() };
}

function drapes(x: Float, width: Float, y: Float, gain: Float, pixel: Float) {
  const left = gain.mul(12.317).fract();
  const right = gain.mul(5.618).fract();
  const fold = x.mul(3.757);
  const shear = y.mul(2.32).sin().mul(0.0047);
  const edge = fold.add(shear).add(left);
  const pleat = edge
    .mul(28.55)
    .sin()
    .mul(0.185)
    .add(edge.mul(45.6).sin().mul(0.074))
    .add(edge.mul(13.3).cos().mul(0.114));
  const light = mix(vec3(0.21, 0.19, 0.164), vec3(0.351, 0.332, 0.301), right);
  const length = y
    .smoothstep(0, 0.24)
    .mul(y.smoothstep(2.641, 3.44).oneMinus().mul(0.67).add(0.33));
  const ripple = mix(0, pleat, pixel.smoothstep(0.061, 0.19).oneMinus());
  const tint = light.mul(ripple.add(0.812)).mul(length);
  const tie = y.mul(1.666).sin().mul(0.032);
  const shade = x
    .sub(left.pow2().mul(width).mul(0.29))
    .min(width.sub(x).sub(right.pow2().mul(width).mul(0.271)))
    .sub(0.068)
    .mul(3.756)
    .add(tie);
  const opacity = shade.div(pixel).smoothstep(-0.52, 0.52).oneMinus().mul(0.858);
  return { tint, opacity };
}

export function cabinLight(
  cabin: MeshStandardNodeMaterial,
  backdrop: Texture,
  grille: Texture,
  reflectSky: ShipContext['reflectSky'],
  grazing: Node<'float'>,
  service: Node<'float'>,
) {
  const front = texture(grille);
  const cells = uv().yx.mul(vec2(32, 8));
  const { suites, width, x, pane, code } = plan(cells);
  const ratio = suites.select(1.228, 0.944);
  const mast = modelViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  const right = normalView.cross(mast).normalize();
  const up = right.cross(normalView);
  const incoming = positionViewDirection.negate();
  const incidence = incoming.dot(normalView).abs().max(0.05);
  const opticalSlope = vec2(incoming.dot(right), incoming.dot(up)).div(incidence);
  const { reveal, wall, slope, depth, hit, back } = suiteDepth(
    cells,
    vec2(ratio.div(width), ratio.mul(1.037)),
    pane,
    opticalSlope,
  );
  const spanPixel = fwidth(cells).max(0.0001);
  const footprint = spanPixel.length();
  const far = footprint.smoothstep(0.057, 0.309);
  const pixel = spanPixel.mul(vec2(3.756, 3.8));
  const roomCode = mix(code, 0.5, spanPixel.x.div(width).max(spanPixel.y).smoothstep(0.22, 0.5));
  const gain = code.mul(15.247).fract();
  const flip = code.mul(8.913).fract().lessThan(0.5);
  const atlas = texture(backdrop);
  const { margin, span, stride } = joineryTiles;
  const dx = dFdx(cells);
  const dy = dFdy(cells);
  function plane(layer: number, distance: number) {
    const ray = pane.add(slope.mul(distance)).clamp();
    const local = ray.x.mul(width).min(width.sub(0.0001));
    const segment = local.floor();
    const mirror = code.mul(5.49).add(segment.mul(0.537)).fract().lessThan(0.5);
    const choice = code.add(segment.mul(0.3941)).fract().mul(4).floor();
    const room = choice.add(choice.greaterThanEqual(2).select(choice.sub(1), 0));
    const at = local.fract();
    const st = vec2(mirror.select(at.oneMinus(), at), ray.y.oneMinus());
    const scale = vec2(mirror.select(-span[0], span[0]), -span[1]);
    const tile = vec2(room.mul(stride[0]), layer * stride[1]);
    const sample = atlas
      .sample(
        st
          .mul(vec2(...span))
          .add(tile)
          .add(vec2(...margin)),
      )
      .grad(dx.mul(scale), dy.mul(scale));
    const visible = depth.sub(distance).div(footprint).smoothstep(-0.56, 0.46);
    return { light: sample.rgb, mask: sample.a.mul(visible) };
  }
  const lining = plane(0, 1);
  const desk = plane(1, 0.778);
  const couch = plane(2, 0.362);
  const side = hit.x.min(hit.x.oneMinus()).smoothstep(0.006, 0.086).oneMinus();
  const joints = depth.mul(9).fract().sub(0.5).abs().smoothstep(0.44, 0.483);
  const cove = hit.y.sub(0.898).div(0.051).pow2().add(1).reciprocal().mul(side);
  const led = vec3(1, 0.703, 0.429);
  const wallLight = wall.mul(joints.mul(-0.47).add(1)).add(led.mul(cove).mul(0.257));
  const farWall = mix(wallLight, lining.light, back.mul(lining.mask));
  const middle = mix(farWall, desk.light, desk.mask);
  const image = mix(middle, couch.light, couch.mask);
  const switchOn = mix(gain.mul(0.726).add(0.36).mul(gain.smoothstep(0.151, 0.232)), 0.48, far);
  const lit = service.mul(switchOn);
  const skylight = service.oneMinus().mul(vec3(0.545, 0.633, 0.722));
  const light = skylight.add(
    mix(led, vec3(1, 0.909, 0.766), roomCode)
      .mul(lit)
      .mul(1.217),
  );
  const curtains = drapes(
    x.add(slope.x.mul(width).mul(0.071)),
    width,
    pane.y.mul(3.8),
    gain,
    pixel.x,
  );
  const leaf = door(x, pane.y.mul(3.8), width, flip, pixel);
  const coverage = suites.select(
    mix(leaf.frame.oneMinus(), 0.88, far),
    mix(front.a.smoothstep(0.42, 0.953), front.a, far),
  );
  const view = mix(image.mul(reveal), curtains.tint, curtains.opacity);
  const diffuse = mix(vec3(0.14, 0.124, 0.097), vec3(0.263, 0.188, 0.122), front.r);
  const transmitted = mix(view, diffuse, far).mul(light).mul(coverage).mul(suites.select(0.731, 1));
  const bronze = mix(vec3(0.067, 0.071, 0.09), vec3(0.298, 0.189, 0.112), leaf.trim);
  cabin.colorNode = mix(bronze, vec3(0.009, 0.015, 0.022), coverage);
  cabin.metalnessNode = mix(0.73, 0.04, coverage);
  cabin.roughnessNode = mix(0.308, 0.116, coverage);
  const envelope = vertexColor().r.mul(0.39).add(0.61);
  const viewRay = cameraPosition.sub(positionWorld).normalize();
  const unresolved = spanPixel.y.smoothstep(0.08, 0.5);
  const transom = mix(pane.y.smoothstep(0.719, 0.749), 1 - (0.719 + 0.749) / 2, unresolved);
  const tilt = transom.mul(0.132).add(roomCode.mul(0.022)).add(0.048);
  const axis = normalWorld.sub(vec3(0, suites.select(tilt, 0), 0)).normalize();
  const ray = reflect(viewRay.negate(), axis);
  const fresnel = axis.dot(viewRay).clamp().oneMinus().pow(4);
  const f0 = vec3(0.126, 0.166, 0.184);
  const glass = f0.add(f0.oneMinus().mul(fresnel));
  const sky = reflectSky?.(positionWorld, ray).clamp(0, 7.97) ?? vec3(0);
  const gallery = sky.mul(glass);
  const aperture = pane.y.smoothstep(0, 0.246).mul(pane.y.smoothstep(0.61, 0.9).oneMinus());
  const opening = mix(aperture, (0.61 + 0.9 - 0.246) / 2, unresolved);
  const bounce = suites.select(opening.mul(0.722).add(0.872), float(0.958));
  const exterior = gallery.mul(coverage.mul(0.945).add(0.055)).mul(bounce);
  const scatter = suites.select(ceramicReturn(service, 0.28 / 3.8), vec3(0));
  cabin.emissiveNode = exterior.add(transmitted.mul(grazing.oneMinus()).mul(envelope)).add(scatter);
}
