import * as T from 'three/webgpu';
import {
  float,
  modelViewMatrix,
  positionLocal,
  positionViewDirection,
  select,
  texture,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { cabinRadiance, type WindowLight } from './elevator-model-reflection';
import type { VehicleContext } from '@/plugins/sdk';
import type { ElevatorState } from './elevator-model';
import { captureStroke, lockTime } from './elevator-ride';
import { backPanel, frontPanel, gauge } from './elevator-model-trim';

const width = 1024,
  height = 512,
  header = 148;
const gold = '#ffcd81',
  ivory = '#fff1d8',
  mint = '#99efcf',
  ash = '#a49e91';
const ink = '#101416';
const sans = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';

function phase(state: ElevatorState) {
  if (state.arrived) return state.tripTime < lockTime ? 'DOCKING' : 'DOCKED';
  if (state.moving) return state.up ? 'ASCENDING' : 'DESCENDING';
  if (state.tripTime > 0) return state.doors > 0 ? 'CLOSING' : 'SEALED';
  return state.selected ? 'READY' : 'STANDBY';
}

function display(c: CanvasRenderingContext2D, state: ElevatorState, status: string) {
  const { altitude, speed, progress, selected, stop, up, remaining, arrived } = state;
  const name = selected ? stop.name.en.toUpperCase() : 'CHOOSE A PARK';
  const accent = status === 'DOCKED' ? mint : gold;
  const eta = String(remaining).padStart(2, '0') + ' s';
  function text(
    x: number,
    y: number,
    word: string,
    size: number,
    color: string,
    align: CanvasTextAlign = 'left',
  ) {
    c.fillStyle = color;
    c.font = '600 ' + size + 'px ' + sans;
    c.textAlign = align;
    c.fillText(word, x, y);
  }
  function reading(x: number, value: string, unit: string) {
    text(x, 292, value, 100, ivory);
    text(x + c.measureText(value).width + 17, 289, unit, 36, accent);
  }
  function rectangle(color: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  rectangle(ink, 0, 0, width, height + header);
  text(44, 74, selected ? stop.code : '—', 35, accent);
  text(212, 74, name, 42, ivory);
  text(980, 73, status, 32, accent, 'right');
  rectangle('#574b3c', 44, 110, 936, 2);

  text(41, 180, 'ALTITUDE', 28, ash);
  text(486, 180, 'SPEED', 28, ash);
  text(980, 180, 'ARRIVAL', 28, ash, 'right');
  reading(35, (altitude / 1000).toFixed(1), 'km');
  reading(478, Math.round(speed).toString(), 'm/s');
  text(980, 288, arrived ? '00 s' : eta, 66, ivory, 'right');

  const track = 928;
  rectangle('#514739', 48, 378, track, 5);
  rectangle(accent, 48, 378, track * progress, 5);
  for (let i = 0; i <= 40; i++) {
    const h = i % 10 === 0 ? 30 : 14;
    rectangle(i <= progress * 40 ? accent : ash, 47 + (track * i) / 40, 372 - h, 2, h);
  }
  rectangle(ivory, 42 + track * progress, 362, 12, 37);
  text(
    44,
    457,
    selected ? (state.distanceM / 1000).toFixed(1) + ' km to go' : 'No route selected',
    31,
    ash,
  );
  text(980, 457, Math.floor(progress * 100) + '%', 41, accent, 'right');

  const middle = height + 68;
  c.strokeStyle = accent;
  c.lineWidth = 8;
  c.beginPath();
  if (status === 'DOCKED') {
    c.moveTo(37, middle);
    c.lineTo(57, middle + 19);
    c.lineTo(94, middle - 20);
  } else {
    const dy = up ? -1 : 1;
    c.moveTo(64, middle - 29 * dy);
    c.lineTo(64, middle + 28 * dy);
    c.moveTo(38, middle + 5 * dy);
    c.lineTo(64, middle + 31 * dy);
    c.lineTo(90, middle + 5 * dy);
  }
  c.stroke();
  text(131, middle + 22, name, 60, ivory);
  text(980, middle + 22, arrived ? status : eta, arrived ? 46 : 64, accent, 'right');
  rectangle('#493f36', 40, height + 123, 944, 6);
  rectangle(accent, 40, height + 123, 944 * progress, 6);
}

function indicators(ctx: VehicleContext, cabin: T.Group) {
  const { x, y, z, segments } = gauge;
  const spacing = gauge.height / segments;
  const geometry = ctx.bag.track(new T.BoxGeometry(0.049, spacing - 0.006, 0.004));
  const material = ctx.bag.track(new T.MeshBasicMaterial({ fog: false }));
  const bank = ctx.bag.track(new T.InstancedMesh(geometry, material, 2 * segments));
  bank.name = 'Selene · altitude telltales';
  const transform = new T.Matrix4();
  const dark = new T.Color(0x483e34);
  const amber = new T.Color(0xffb260).multiplyScalar(1.53);
  const done = new T.Color(0x86ffdc).multiplyScalar(1.79);
  const tip = new T.Color(0xfff1c8).multiplyScalar(2.81);
  const dye = new T.Color();
  for (let i = 0; i < segments; i++) {
    const level = y + (i + 0.5 - segments / 2) * spacing;
    bank.setMatrixAt(2 * i, transform.makeTranslation(-x, level, z));
    bank.setMatrixAt(2 * i + 1, transform.makeTranslation(x, level, z));
  }
  cabin.add(bank);
  let previous = -1;
  return (state: ElevatorState) => {
    const count = state.selected ? Math.round(state.progress * (segments - 1)) + 1 : 0;
    const settled = captureStroke(state.tripTime);
    const level = count + 2 * segments * settled;
    if (level === previous) return;
    previous = level;
    for (let i = 0; i < segments; i++) {
      const step = state.up ? i : segments - 1 - i;
      dye.copy(step < count ? (step === count - 1 ? tip : amber) : dark).lerp(done, settled);
      bank.setColorAt(2 * i, dye);
      bank.setColorAt(2 * i + 1, dye);
    }
    bank.instanceColor!.needsUpdate = true;
  };
}

function coverGlass(map: T.Texture, windows: WindowLight) {
  const front = uv().y.lessThan(header / (height + header));
  const sign = select(front, float(-1), float(1));
  const y = select(front, float(frontPanel.y), float(backPanel.y));
  const z = select(front, float(frontPanel.z), float(backPanel.z));
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const origin = vec3(positionLocal.x.mul(sign), positionLocal.y.add(y), z);
  const reflected = vec3(eye.x.negate().mul(sign), eye.y.negate(), eye.z.mul(sign));
  const room = cabinRadiance(origin, reflected, float(0.168), float(0), windows);
  const depth = select(front, float(frontPanel.z + 2.109), float(1.604 - backPanel.z));
  const wall = origin.xy.add(reflected.xy.mul(depth.div(eye.z.max(0.07))));
  const jamb = select(front, float(1.483), float(0.808));
  const axis = wall.x.abs().sub(jamb);
  const falloff = wall.y
    .sub(select(front, float(1.707), float(1.16)))
    .abs()
    .smoothstep(0.63, 0.981)
    .oneMinus();
  const strip = axis
    .pow2()
    .mul(-97)
    .exp()
    .mul(falloff)
    .mul(vec3(0.67, 0.55, 0.36));
  const coating = eye.z.clamp().oneMinus().pow(5).mul(0.52).add(0.022);
  const radiance = room.add(strip).mul(coating);
  const gap = float(backPanel.width / 2)
    .sub(positionLocal.x.abs())
    .min(
      select(front, float(frontPanel.height / 2), float(backPanel.height / 2)).sub(
        positionLocal.y.abs(),
      ),
    );
  const mask = gap.smoothstep(0, 0.008);
  return texture(map).rgb.mul(coating.oneMinus()).mul(mask).add(radiance);
}

export function consolePanel(ctx: VehicleContext, cabin: T.Group, windows: WindowLight) {
  const progress = indicators(ctx, cabin);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height + header;
  const c = canvas.getContext('2d');
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const material = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Selene · cabin instruments',
      map,
      toneMapped: false,
      fog: false,
    }),
  );
  material.colorNode = coverGlass(map, windows);
  function panelFace(at: typeof backPanel, start: number, h: number) {
    const geometry = ctx.bag.track(new T.PlaneGeometry(at.width, at.height));
    const coords = geometry.getAttribute('uv');
    for (let i = 0; i < coords.count; i++)
      coords.setY(i, 1 - (start + h - coords.getY(i) * h) / canvas.height);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = at === frontPanel ? 'Selene · destination fascia' : material.name;
    mesh.rotation.y = at.z > 0 ? Math.PI : 0;
    mesh.position.set(0, at.y, at.z);
    cabin.add(mesh);
  }
  panelFace(backPanel, 0, height);
  panelFace(frontPanel, height, header);
  let last = -1,
    route = -1,
    previousPhase = '',
    seconds = -1;
  return (state: ElevatorState) => {
    progress(state);
    if (!c) return;
    const status = phase(state);
    const stop = state.selected ? state.destination : -2;
    if (
      route === stop &&
      previousPhase === status &&
      seconds === state.remaining &&
      state.tripTime >= last &&
      state.tripTime - last < 0.105
    )
      return;
    route = stop;
    previousPhase = status;
    seconds = state.remaining;
    last = state.tripTime;
    display(c, state, status);
    map.needsUpdate = true;
  };
}
