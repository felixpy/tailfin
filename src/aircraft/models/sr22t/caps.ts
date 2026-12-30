import { Euler, Group, MathUtils, Vector3, type Object3D } from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import type { AircraftAction } from '../../runtime';
import type { LocalizedText } from '@/gameplay/aircraft-action';
import { deployment } from './caps-motion';
import { capsCamera } from './caps-camera';
import { capsRig } from './caps-rig';
import { propeller } from './caps-prop';

function text(en: string, zh: string, tw: string, ja: string, ko: string): LocalizedText {
  return { en, 'zh-CN': zh, 'zh-TW': tw, ja, ko };
}
const start = text('CAPS demo', '整机伞演示', '全機傘演示', 'CAPS デモ', 'CAPS 시연');
const end = text('Resume flight', '恢复飞行', '恢復飛行', '飛行に戻る', '비행 재개');
const extraction = text(
  'CAPS · Extraction',
  'CAPS · 抽出伞包',
  'CAPS · 抽出傘包',
  'CAPS · 引き出し',
  'CAPS · 사출',
);
const inflating = text(
  'CAPS · Inflation',
  'CAPS · 伞衣展开',
  'CAPS · 傘衣展開',
  'CAPS · 展開',
  'CAPS · 전개',
);
const slowing = text(
  'CAPS · Deceleration',
  'CAPS · 减速',
  'CAPS · 減速',
  'CAPS · 減速',
  'CAPS · 감속',
);
const descent = text(
  'CAPS · Suspended descent',
  'CAPS · 整机缓降',
  'CAPS · 全機緩降',
  'CAPS · 降下',
  'CAPS · 하강',
);

export function createCaps(
  carrier: Group,
  aircraft: Object3D,
  bag: DisposableBag,
  sampleElevation: (x: number, z: number) => number,
): AircraftAction {
  const world = new Group(),
    body = new Group();
  world.name = 'CAPS demonstration';
  body.name = 'Suspended aircraft';
  world.add(body);
  world.visible = false;
  const model = deployment(),
    lens = capsCamera();
  const attitude = new Euler(0, 0, 0, 'YXZ');
  let rig: ReturnType<typeof capsRig> | undefined;
  let shaft: ReturnType<typeof propeller> | undefined;
  let elapsed = 0,
    cut = false,
    airspeed = 0;
  const pilot = { position: world.position, velocity: new Vector3(), control() {} };
  function ground() {
    const h = sampleElevation(world.position.x, world.position.z);
    return Number.isFinite(h) ? Math.max(0, h) : 0;
  }
  function releaseView() {
    if (!world.visible) return;
    shaft?.restore();
    shaft = undefined;
    carrier.add(aircraft);
    world.visible = false;
    cut = true;
    elapsed = airspeed = 0;
    pilot.velocity.set(0, 0, 0);
    lens.reset();
  }
  function trigger() {
    if (world.visible) {
      releaseView();
      return true;
    }
    if (!rig) {
      rig = capsRig(bag);
      world.add(rig.root);
    }
    body.add(aircraft);
    shaft = propeller(aircraft);
    world.position.copy(carrier.position);
    world.position.y = Math.max(world.position.y, ground() + 108);
    attitude.setFromQuaternion(carrier.quaternion, 'YXZ');
    world.rotation.set(0, attitude.y, 0);
    body.rotation.set(attitude.x, 0, attitude.z, 'YXZ');
    model.sample(0, attitude.x, attitude.z);
    rig.animate(model.state);
    cut = world.visible = true;
    return true;
  }
  return {
    id: 'primary',
    world,
    trigger,
    releaseView,
    reset: releaseView,
    get following() {
      return world.visible;
    },
    get pilot() {
      return world.visible ? pilot : undefined;
    },
    get holdCarrier() {
      return world.visible;
    },
    get shadowFocus() {
      return world.visible ? world.position : undefined;
    },
    status() {
      const t = model.state.time;
      const phase =
        t < 1.48 ? 'extraction' : t < 4.84 ? 'inflation' : t < 10.55 ? 'deceleration' : 'descent';
      const detail = { extraction, inflation: inflating, deceleration: slowing, descent }[phase];
      return {
        phase: world.visible ? phase : 'cruise',
        following: world.visible,
        busy: false,
        elapsedSeconds: elapsed,
        prompt: world.visible ? { label: end, detail } : { label: start },
      };
    },
    step(dt, velocity, wind, camera) {
      if (world.visible && rig) {
        if (!airspeed) airspeed = MathUtils.clamp(velocity.length(), 37, 71);
        const steps = Math.max(1, Math.ceil(dt * 60));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          elapsed += h;
          model.sample(elapsed, attitude.x, attitude.z);
          const { brake, time: t } = model.state;
          const sink =
            MathUtils.smoothstep(t, 2.5, 6.61) *
            (8.12 + 8.1 * (1 - MathUtils.smoothstep(t, 6.9, 10.55)));
          pilot.velocity.set(0, -sink, -airspeed * (1 - brake)).applyQuaternion(world.quaternion);
          pilot.velocity.x += wind.x * brake;
          pilot.velocity.z += wind.z * brake;
          world.position.addScaledVector(pilot.velocity, h);
        }
        world.position.y = Math.max(world.position.y, ground() + 76);
        body.quaternion.copy(model.state.attitude);
        shaft?.frame(elapsed);
        rig.animate(model.state);
        lens.frame(camera, world, model.state, dt);
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    rebase(reproject) {
      if (!world.visible) return;
      const p = reproject(world.position.x, world.position.z);
      world.position.x = p.x;
      world.position.z = p.z;
    },
    orbit: lens.orbit,
    zoom: lens.zoom,
  };
}
