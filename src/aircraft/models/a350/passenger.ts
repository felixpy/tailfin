import { Group, type Object3D, type PerspectiveCamera } from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import type { FlightSettings, FlightTelemetry } from '@/contracts';
import type { AircraftAction } from '../../runtime';
import { passengerWindow } from './passenger-window';
import { duration, passengerCamera } from './passenger-camera';
import { contrails } from './contrails';

const start = {
  en: 'Window to wingtip',
  'zh-CN': '舷窗到翼尖',
  'zh-TW': '舷窗到翼尖',
  ja: '窓から翼端へ',
  ko: '창가에서 날개 끝까지',
  fr: 'Du hublot au bout de l’aile',
  de: 'Vom Fenster zur Flügelspitze',
  es: 'De la ventanilla al ala',
  'pt-BR': 'Da janela à ponta da asa',
  it: 'Dal finestrino all’ala',
  nl: 'Van raam naar vleugeltip',
  pl: 'Od okna do końca skrzydła',
  ru: 'От окна к законцовке крыла',
};
const close = {
  en: 'Return to flight',
  'zh-CN': '返回飞行',
  'zh-TW': '返回飛行',
  ja: 'フライトに戻る',
  ko: '비행으로 돌아가기',
  fr: 'Reprendre le vol',
  de: 'Zurück zum Flug',
  es: 'Volver al vuelo',
  'pt-BR': 'Voltar ao voo',
  it: 'Torna al volo',
  nl: 'Terug naar de vlucht',
  pl: 'Powrót do lotu',
  ru: 'Вернуться к полёту',
};

export function passengerSequence(
  root: Object3D,
  body: Object3D,
  bag: DisposableBag,
  params: Readonly<FlightSettings>,
  ground: (x: number, z: number) => number,
) {
  const world = new Group();
  world.name = 'A350 · atmospheric wake';
  const port = passengerWindow(root, body, bag);
  const lens = passengerCamera(root, ground);
  const trails = contrails(root, world, bag);
  let active = false,
    cut = false,
    cabin = false,
    time = 0;
  let camera: PerspectiveCamera | undefined;
  const wind = { x: 0, z: 0 };
  function release() {
    if (active) cut = true;
    active = false;
    cabin = false;
    port.set(false);
    lens.reset();
    time = 0;
  }
  const action: AircraftAction = {
    id: 'primary',
    manualView: true,
    world,
    get following() {
      return active;
    },
    status() {
      return {
        busy: false,
        following: active,
        elapsedSeconds: time,
        phase: active ? (cabin ? 'window' : time < 13 ? 'wing' : 'formation') : 'cruise',
        prompt: { label: active ? close : start },
      };
    },
    trigger() {
      if (active) release();
      else {
        active = cut = cabin = true;
        time = 0;
        lens.reset();
      }
      return true;
    },
    step(dt, _velocity, air, eye) {
      wind.x = air.x;
      wind.z = air.z;
      camera = eye;
      if (active) {
        time += Math.max(0, dt);
        if (time >= duration - 1e-8) release();
        else {
          cabin = lens.frame(time, dt, eye);
          port.set(cabin, time, params.sunElevation);
        }
      }
      const changed = cut;
      cut = false;
      return changed;
    },
    rebase: trails.rebase,
    releaseView: release,
    orbit: lens.orbit,
    zoom: lens.zoom,
    prepare(draw) {
      if (active) return;
      const saved: Object3D[] = [];
      try {
        port.surround.visible = true;
        port.surround.traverse((node) => {
          if (node.frustumCulled) {
            node.frustumCulled = false;
            saved.push(node);
          }
        });
        draw();
      } finally {
        for (const node of saved) node.frustumCulled = true;
        port.surround.visible = false;
      }
    },
    reset() {
      release();
      trails.reset();
      camera = undefined;
      cut = false;
    },
  };
  return {
    action,
    atmosphere(f: FlightTelemetry, dt: number) {
      if (camera) trails.update(f, dt, camera, wind, params.sunElevation, params.cloudCoverage);
    },
    preparePreview(model: Object3D) {
      for (const name of ['Fuselage', 'Doors_windows_and_ports']) {
        const part = model.getObjectByName(name);
        if (part) part.visible = true;
      }
    },
  };
}
