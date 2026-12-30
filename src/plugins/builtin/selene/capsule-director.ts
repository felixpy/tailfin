import * as T from 'three/webgpu';
import { float, mix, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import { shieldDepth } from './capsule-flight';
import type { CapsuleReadings } from './capsule-model';

const width = 512,
  height = 240;
const up = new T.Vector3(0, 1, 0);

class DeckPass extends T.PassNode {
  override setSize() {
    super.setSize(width, height);
  }
}

export function frameDirector(
  camera: T.PerspectiveCamera,
  deck: T.Vector3,
  attitude: T.Quaternion,
) {
  const clearance = Math.max(0, -deck.y - shieldDepth);
  const range = Math.hypot(deck.x, deck.z);
  const half =
    Math.max(34 + T.MathUtils.smoothstep(clearance, 3, 128) * 35, range * 1.15 + 18) +
    32 * T.MathUtils.smoothstep(clearance, 128, 1320);
  const eye = Math.max(43, clearance);
  camera.position.set(-deck.x, eye, -deck.z);
  camera.up.set(0, 0, -1).applyQuaternion(attitude).setY(0).normalize();
  camera.lookAt(-deck.x, 0, -deck.z);
  camera.fov = 2 * Math.atan(half / eye) * T.MathUtils.RAD2DEG;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return height / (2 * half);
}

export function createDirector(ctx: VehicleContext, deck: T.Group) {
  const camera = new T.PerspectiveCamera(60, width / height, 0.25, 3700);
  const target = new T.Scene();
  const ship = deck.clone();
  ship.position.set(0, 0, 0);
  ship.visible = true;
  const sourceShadow = deck.getObjectByName('Selene · landing shadow');
  const shadow = ship.getObjectByName('Selene · landing shadow');
  const ambient = new T.HemisphereLight(0xe0f0ff, 0x658099, 1.22);
  const sun = new T.DirectionalLight(0xffeed9, 2.32);
  target.background = new T.Color(0x8ea6b8);
  target.add(ship, ambient, sun, sun.target);
  const pass = new DeckPass(T.PassNode.COLOR, target, camera, { samples: 0 });
  pass.name = 'Selene · deck-relative optics';
  ctx.bag.add(() => pass.dispose());
  const image = pass.getTextureNode().sample(uv().flipY()).rgb;
  const p = uv().sub(0.5).mul(vec2(width, height)).abs();
  const axis = p.x.min(p.y);
  const along = p.x.max(p.y);
  const mark = axis.max(along.sub(19).abs().sub(7));
  const dark = mark.smoothstep(2.5, 4.5).oneMinus();
  const light = mark.smoothstep(0.9, 2.6).oneMinus();
  const lens = float(1).sub(uv().sub(0.5).dot(uv().sub(0.5)).mul(0.43));
  const scene = image.mul(vec3(1.02, 1.12, 1.22)).mul(lens);
  const feed = ctx.bag.track(
    new T.MeshBasicNodeMaterial({ name: 'Selene · deck monitor', toneMapped: false }),
  );
  feed.colorNode = mix(mix(scene, vec3(0.004, 0.012, 0.021), dark), vec3(0.78, 1.28, 1.42), light);
  const face = ctx.bag.track(new T.PlaneGeometry((0.676 * width) / 1024, (0.172 * height) / 260));
  const screen = new T.Mesh(face, feed);
  screen.position.z = 0.0168;
  screen.visible = false;
  screen.name = feed.name;
  function update(state: CapsuleReadings, attitude: T.Quaternion) {
    screen.visible = (state.chute > 0 || state.landed) && state.range < 1600;
    if (!screen.visible) return false;
    frameDirector(camera, deck.position, attitude);
    const elevation = ctx.lighting.sunElevation * T.MathUtils.DEG2RAD;
    const azimuth = ctx.lighting.sunAzimuth * T.MathUtils.DEG2RAD;
    const daylight = Math.max(0, Math.sin(elevation));
    sun.position
      .set(
        Math.sin(azimuth) * Math.cos(elevation),
        daylight,
        -Math.cos(azimuth) * Math.cos(elevation),
      )
      .applyAxisAngle(up, -(state.course ?? 0));
    sun.intensity = 1.1 + daylight * 1.77;
    if (shadow && sourceShadow) {
      shadow.visible = sourceShadow.visible;
      shadow.position.copy(sourceShadow.position).add(deck.position).setY(0.012);
      shadow.scale.copy(sourceShadow.scale);
    }
    return true;
  }
  return { screen, update };
}
