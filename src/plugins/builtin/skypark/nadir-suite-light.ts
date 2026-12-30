import {
  Fn,
  If,
  float,
  fwidth,
  mix,
  modelViewMatrix,
  normalView,
  output,
  positionViewDirection,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { MeshStandardNodeMaterial, Node } from 'three/webgpu';
import { bandCoverage } from './strip-coverage';

const low = 0.168;
const base = 0.456;
const step = 0.121;

export function cabinLamp(light: number, lounge: boolean) {
  const sleeping = !lounge && light % 5 < 2;
  const cool = light % 7 === 5;
  const power = sleeping ? low : base + step * (light % 4);
  const digit = (sleeping ? 0 : 1 + (light % 4)) + (cool ? 5 : 0);
  return { light, sleeping, power, cool, digit };
}

type Lamp = ReturnType<typeof cabinLamp>;

export function pairedLamps(left: Lamp, right: Lamp, lounge: boolean) {
  return -(1 + left.digit * 10 + right.digit + (lounge ? 100 : 0));
}

function transmitted(lamps: Node<'float'>, pixel: Node<'vec2'>, service: Node<'float'>) {
  const pane = uv();
  const digit = pane.x.lessThan(0).select(lamps.div(10).floor(), lamps).mod(10);
  const grade = digit.mod(5);
  const power = grade.equal(0).select(low, grade.sub(1).mul(step).add(base));
  const lamp = digit.lessThan(5).select(vec3(1, 0.664, 0.356), vec3(0.694, 0.847, 1));
  const height = lamps.greaterThanEqual(100).select(7.6, 3.8);
  const up = modelViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  const eye = positionViewDirection;
  const slope = vec2(normalView.cross(up).dot(eye), up.dot(eye)).div(normalView.dot(eye).max(0.05));
  const rear = vec2(pane.x, pane.y.negate().sub(8)).sub(slope.mul(5.43));
  const visible = bandCoverage(rear.x.mul(pane.x.sign()).sub(3.76), float(3.62), pixel.x);
  const cove = bandCoverage(height.sub(rear.y).sub(0.755), float(0.275), pixel.y).mul(visible);
  const wall = vec3(0.178, 0.118, 0.077);
  return wall.add(lamp.mul(cove).mul(0.57)).mul(power).mul(service.mul(0.315).add(0.644));
}

export function suiteGlass(
  glass: MeshStandardNodeMaterial,
  color: Node<'vec3'>,
  service: Node<'float'>,
  crossing: Node<'float'>,
) {
  const tint = vertexColor().rgb;
  const suite = tint.r.lessThan(0);
  glass.vertexColors = false;
  glass.colorNode = color.mul(suite.select(vec3(1), tint));
  glass.outputNode = Fn(() => {
    const pixel = fwidth(uv()).toVar();
    const result = output.toVar();
    If(suite.and(pixel.y.greaterThan(0.124)), () => {
      const lamps = tint.r.negate().round().sub(1);
      const light = transmitted(lamps, pixel, service);
      const filter = pixel.y.smoothstep(0.124, 0.657).mul(0.71).mul(crossing);
      const blocked = output.a.oneMinus().mul(filter);
      const alpha = output.a.add(blocked);
      result.assign(vec4(mix(output.rgb, light, blocked.div(alpha.max(0.0001))), alpha));
    });
    return result;
  })();
}
