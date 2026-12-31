import { Euler, MathUtils, Vector3, type Group, type PerspectiveCamera } from 'three/webgpu';
import type { ExperienceView, LocalizedText, ActionPrompt } from '@/plugins/sdk';
import type { CapsuleFlight } from './capsule-flight';

const { smoothstep, lerp, clamp } = MathUtils;
const text = (en: string, cn: string, tw: string): LocalizedText => ({
  en,
  'zh-CN': cn,
  'zh-TW': tw,
});

export const capsuleViews: readonly ExperienceView[] = [
  { id: 1, label: text('Escort', '伴飞', '伴飛') },
  { id: 2, label: text('Cabin', '舱内', '艙內') },
  { id: 3, label: text('Overhead', '俯瞰', '俯瞰') },
];

const separate = text('Separation', '脱离母舰', '脫離母艦');
const brake = text('Deorbit burn', '离轨制动', '離軌制動');
const coast = text('Descent', '滑降', '滑降');
const entry = text('Atmospheric entry', '穿越大气层', '穿越大氣層');
const approachLabel = text('Approach', '接近乐园甲板', '接近樂園甲板');
const deployLabel = text('Deploy parachutes', '开伞', '開傘');
const opening = text('Inflating', '伞衣展开', '傘衣展開');
const guidance = text('Steer to deck centre', '对准甲板中心', '對準甲板中心');
const cushion = text('Landing burn', '缓冲着陆', '緩衝著陸');
const recovered = text(
  'Landed · Returning to quarters',
  '着陆成功 · 返回小屋',
  '著陸成功 · 返回小屋',
);

export function capsulePrompt(f: CapsuleFlight): ActionPrompt {
  const rate = Math.round(f.clock);
  const instruction = text(
    'W/S  Trim  ·  A/D  Bank  ·  Q/E  Yaw',
    'W/S  俯仰  ·  A/D  压坡  ·  Q/E  偏航',
    'W/S  俯仰  ·  A/D  壓坡  ·  Q/E  偏航',
  );
  let label: LocalizedText;
  let detail = instruction;
  if (f.landed) {
    label = recovered;
    const metrics = f.distance.toFixed(1) + ' m  ·  ' + f.landingSpeed.toFixed(1) + ' m/s';
    detail = text(
      (f.automatic ? 'Auto' : 'Manual') + ' canopy  ·  Miss ' + metrics,
      (f.automatic ? '自动' : '手动') + '开伞  ·  落点偏差 ' + metrics,
      (f.automatic ? '自動' : '手動') + '開傘  ·  落點偏差 ' + metrics,
    );
  } else if (f.deployed) {
    label = f.thrust > 0 ? cushion : f.chute < 1 ? opening : guidance;
    const arrow =
      f.distance < 1.5
        ? '◎'
        : ['←', '↖', '↑', '↗', '→', '↘', '↓', '↙'][
            (Math.round((4 * Math.atan2(f.offsetZ, f.offsetX)) / Math.PI) + 8) % 8
          ]!;
    const metrics = arrow + ' ' + Math.round(f.distance) + ' m';
    detail = text(
      'WASD  Steer  ·  Centre ' + metrics,
      'WASD  修正  ·  中心 ' + metrics,
      'WASD  修正  ·  中心 ' + metrics,
    );
  } else if (f.canDeploy) {
    label = deployLabel;
    detail = text('Backup at 790 m above deck', '距甲板 790 米自动开伞', '距甲板 790 公尺自動開傘');
  } else if (f.elapsed < 4) label = separate;
  else if (f.elapsed < 13) label = brake;
  else if (f.heat > 0.04) label = entry;
  else if (f.range > 50000) label = coast;
  else label = approachLabel;
  if (rate > 1)
    detail = text(
      'Time ×' + rate + '  ·  ' + detail.en,
      '时间加速 ×' + rate + '  ·  ' + detail['zh-CN'],
      '時間加速 ×' + rate + '  ·  ' + detail['zh-TW'],
    );
  return { label, detail, altitudeM: f.altitude, speedMps: f.speed, distanceM: f.range };
}

export function createCapsuleView() {
  const aim = new Vector3();
  const rotation = new Euler(0, 0, 0, 'YXZ');
  let view = 1,
    azimuth = 0,
    elevation = 0,
    zoom = 1;
  let cut = false;
  function select(id: number) {
    if (!capsuleViews.some((item) => item.id === id)) return false;
    view = id;
    azimuth = elevation = 0;
    zoom = 1;
    cut = true;
    return true;
  }
  return {
    get id() {
      return view;
    },
    select,
    orbit(dx: number, dy: number) {
      const rate = view === 2 ? 0.0033 * zoom : 0.004;
      azimuth -= dx * rate;
      elevation = clamp(elevation + (view === 2 ? -1 : 1) * dy * rate, -1.4, 1.4);
    },
    zoom(delta: number) {
      zoom = clamp(
        zoom * Math.exp(delta * 0.0012),
        view === 2 ? 0.54 : 0.67,
        view === 2 ? 1.18 : 3.8,
      );
    },
    frame(
      camera: PerspectiveCamera,
      world: Group,
      model: Group,
      eye: Vector3,
      f: CapsuleFlight,
      quiet: boolean,
    ) {
      const t = f.elapsed;
      const descent = smoothstep(t, 2, 18);
      const approach = 1 - smoothstep(f.range, 2000, 27000);
      const reveal = (1 - smoothstep(f.range, 4000, 15300)) * smoothstep(f.range, 900, 2900);
      const flare = 1 - smoothstep(f.range, 5, 135);
      const silk = f.extraction * (1 - flare);
      const anticipation = 1 - smoothstep(f.range, 2300, 3800);
      const shake = quiet
        ? 0
        : 0.0023 * f.heat +
          0.004 * (1 - f.chute) * f.extraction +
          (f.landed ? 0.011 * Math.exp(-f.touchdown * 9) : 0);
      let fov: number;
      if (view === 2) {
        const terminal = f.chute * (1 - smoothstep(f.range, 65, 460));
        camera.position
          .copy(eye)
          .applyQuaternion(model.quaternion)
          .applyQuaternion(world.quaternion);
        rotation.set(
          clamp(-0.202 - terminal * 0.114 + elevation, -1.45, 1.45) + shake * Math.sin(t * 46),
          azimuth,
          0,
          'YXZ',
        );
        camera.quaternion
          .setFromEuler(rotation)
          .premultiply(model.quaternion)
          .premultiply(world.quaternion);
        camera.focus = 1.3 - terminal * 0.48;
        fov = (70 - 8 * terminal) * zoom;
      } else {
        const overhead = view === 3;
        const departure = 1 - smoothstep(t, 3, 14);
        const underSleeve = 1 - smoothstep(t, 0.72, 2.1);
        const bearing =
          azimuth +
          (overhead
            ? 0
            : lerp(2.55 - 0.78 * descent, 1.75, departure) -
              1.16 * approach +
              0.35 * flare -
              0.57 * silk);
        const angle = clamp(
          elevation +
            (overhead
              ? 1.16 - 0.56 * underSleeve
              : 0.072 -
                0.028 * departure +
                0.205 * descent +
                0.23 * approach -
                0.074 * silk +
                0.89 * reveal),
          -1.4,
          1.54,
        );
        const side =
          9.3 +
          1.3 * departure +
          1.8 * descent +
          2.9 * f.heat +
          9.5 * reveal +
          4 * anticipation * (1 - flare) +
          (44 - 7 * f.chute) * silk;
        const distance = overhead ? Math.min(18, (12.6 + 5.4 * anticipation) * zoom) : side * zoom;
        const radial = distance * Math.cos(angle);
        const y = overhead ? -0.4 : (17.2 - 2.4 * f.chute) * silk;
        const offset = overhead ? 0 : 0.49 * departure * zoom;
        aim
          .set(
            offset * Math.cos(bearing),
            y + (overhead ? 0 : 0.21 * departure),
            overhead ? 1.68 * anticipation : 1.72 * f.heat - offset * Math.sin(bearing),
          )
          .applyQuaternion(world.quaternion);
        camera.position
          .set(
            radial * Math.sin(bearing),
            Math.max(-f.range - 0.7, distance * Math.sin(angle) + y),
            radial * Math.cos(bearing),
          )
          .applyQuaternion(world.quaternion);
        camera.lookAt(aim);
        camera.rotateZ(shake * Math.sin(39 * t));
        camera.focus = camera.position.length();
        fov = overhead ? 54 + 16 * flare : lerp(46, 51, silk) + 1.5 * departure + 10 * reveal;
      }
      const aspect = Math.max(1, (view === 2 ? 1.34 : 1.22) / Math.max(0.54, camera.aspect));
      const vertical = (360 * Math.atan(Math.tan((fov * Math.PI) / 360) * aspect)) / Math.PI;
      const near = view === 2 ? 0.023 : 0.17;
      const far = view === 2 ? 48000 : 360000;
      if (camera.fov !== vertical || camera.near !== near || camera.far !== far) {
        camera.near = near;
        camera.far = far;
        camera.fov = vertical;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      const changed = cut;
      cut = false;
      return changed;
    },
  };
}
