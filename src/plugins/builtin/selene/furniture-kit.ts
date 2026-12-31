import * as THREE from 'three/webgpu';
import {
  normalLocal,
  normalMap,
  normalView,
  positionLocal,
  positionViewDirection,
  vec3,
  vertexColor,
} from 'three/tsl';
import { benchContact, berthContact } from './furniture-contact';
import { instrumentGlass } from './furniture-instruments';
import { fibres } from './furniture-fibres';
import { polished as counterFinish } from './furniture-workshop';
import { cabinFinish } from '@/plugins/sdk/orbital/room-finish';
import { berthLight } from '@/plugins/sdk/orbital/room-light';
import { cabinPanel } from '@/plugins/sdk/orbital/room-parts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleContext } from '@/plugins/sdk';

type Bag = VehicleContext['bag'];
export type Point = [number, number, number];
export const half = Math.PI / 2;
export const ink = 0x10171c,
  rubber = 0x242a2e,
  gunmetal = 0x47515a,
  zinc = 0xa6aca8,
  orange = 0xe56430,
  bone = 0xd7cba9,
  brass = 0xbb8e58,
  white = 0xffd5a3,
  aqua = 0x6bede6;

export function prng(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function artwork(
  bag: Bag,
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const t = bag.track(new THREE.CanvasTexture(canvas));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function surfaces(ctx: VehicleContext, contact: THREE.Node<'float'>, bedding: THREE.Node<'float'>) {
  const { bag } = ctx;
  const shell = cabinFinish(ctx);
  const clearcoat = counterFinish(ctx, contact);
  const metal = bag.track(shell.clone());
  metal.name = 'Selene · work surfaces and fittings';
  metal.colorNode = (shell.colorNode as THREE.Node<'vec3'>).mul(contact);
  metal.emissiveNode = (shell.emissiveNode as THREE.Node<'vec3'>).mul(contact);
  const random = prng(541);
  const size = 256;
  const warp = Float32Array.from({ length: size }, () => random() - 0.5);
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const step = (x + ((y & 31) < 16 ? y : -y)) & 255;
      const twill = Math.cos((step * Math.PI) / 2);
      const yarn = warp[x]! * 0.64 + warp[(y + 31) & 255]! * 0.78 + (random() - 0.5) * 0.76;
      const i = (y * size + x) * 4;
      data[i] = 207 + 25 * twill + 38 * yarn + warp[step]! * 24;
      data[i + 1] = 128 + 45 * yarn;
      data[i + 2] = 128 + 16 * twill + 12 * yarn;
      data[i + 3] = 128 + 18 * Math.sin((step * Math.PI) / 2) * (y % 32 < 16 ? 1 : -1) + 9 * yarn;
    }
  const weave = bag.track(new THREE.DataTexture(new Uint8Array(data.buffer), size, size));
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.anisotropy = 4;
  weave.magFilter = THREE.LinearFilter;
  weave.minFilter = THREE.LinearMipmapLinearFilter;
  weave.generateMipmaps = true;
  weave.needsUpdate = true;
  const fabric = bag.track(
    new THREE.MeshStandardNodeMaterial({ name: 'Selene · woven upholstery', metalness: 0.01 }),
  );
  const { pigment, relief, roughness } = fibres(ctx, weave);
  const tint = vertexColor().rgb.mul(pigment).mul(contact).mul(bedding);
  fabric.normalNode = normalMap(vec3(relief, 1));
  fabric.roughnessNode = roughness;
  const { ao, scatter } = berthLight(ctx);
  const lamp = vec3(-2.955, 1.279, -1.493).sub(positionLocal);
  const exposure = normalLocal.normalize().dot(lamp.normalize()).max(0);
  const shade = vec3(0.18, 0.098, 0.045).mul(exposure).div(lamp.dot(lamp).add(0.18));
  fabric.aoNode = ao;
  const rim = normalView.dot(positionViewDirection).abs().clamp().oneMinus().pow(3);
  fabric.colorNode = tint.mul(ao);
  const incident = scatter.add(shade).mul(ao);
  const fuzz = tint.sqrt().mul(rim).mul(0.128).mul(incident.min(1));
  fabric.emissiveNode = tint.mul(incident).add(fuzz);
  const pool = artwork(bag, 128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.35, 'rgba(255,255,255,.64)');
    grad.addColorStop(0.72, 'rgba(255,255,255,.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
  });
  return {
    glass: instrumentGlass(ctx),
    paint: metal,
    alloy: metal,
    matte: metal,
    glaze: clearcoat,
    coffee: clearcoat,
    rubber: metal,
    chrome: metal,
    anodised: metal,
    laminate: clearcoat,
    fabric,
    lit: bag.track(new THREE.MeshBasicMaterial({ vertexColors: true })),
    shade: bag.track(
      new THREE.MeshBasicMaterial({
        map: pool,
        color: 0x030406,
        depthWrite: false,
        transparent: true,
        opacity: 0.68,
        vertexColors: true,
      }),
    ),
    wash: bag.track(
      new THREE.MeshBasicMaterial({
        map: pool,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      }),
    ),
  };
}

type Finish = keyof ReturnType<typeof surfaces>;
const finishPairs: Partial<Record<Finish, readonly [number, number]>> = {
  alloy: [0.278, 0.78],
  chrome: [0.188, 0.966],
  anodised: [0.317, 0.632],
  rubber: [0.532, 0.013],
  matte: [0.705, 0.029],
  glaze: [0.134, 0.013],
  coffee: [0.069, 0.003],
  laminate: [0.355, 0.038],
};
export class Kit {
  private readonly materials;
  private readonly contact;
  readonly bedding;
  private readonly batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private frame = new THREE.Matrix4();
  readonly root = new THREE.Group();
  readonly bag: Bag;
  constructor(ctx: VehicleContext) {
    this.bag = ctx.bag;
    this.contact = benchContact(ctx);
    const bed = berthContact(ctx);
    this.bedding = bed.develop;
    this.materials = surfaces(ctx, this.contact.shade, bed.shade);
  }

  get linen() {
    return this.materials.fabric;
  }
  at([x, y, z]: Point, angles: Point, fn: () => void, depthScale = 1) {
    const parent = this.frame;
    this.frame = parent.clone().multiply(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(...angles, 'YXZ'))
        .setPosition(x, y, z)
        .scale(new THREE.Vector3(1, 1, depthScale)),
    );
    fn();
    this.frame = parent;
  }

  part(
    g: THREE.BufferGeometry,
    col: number,
    style: Finish | THREE.Material = 'paint',
    level = 1,
    panel = false,
  ) {
    const mat = typeof style === 'string' ? this.materials[style] : style;
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv');
    if (!g.index) {
      const order = new Uint32Array(p.count);
      for (let i = 0; i < p.count; i++) order[i] = i;
      g.setIndex(new THREE.BufferAttribute(order, 1));
    }
    const c = new THREE.Color(col).multiplyScalar(level);
    const colors = new Float32Array(p.count * 3);
    const tint = g.getAttribute('color');
    const solid = mat === this.materials.paint || mat === this.materials.glaze;
    const tex = solid || style === 'fabric';
    const finish = solid ? new Float32Array(p.count * 2) : undefined;
    const [roughness, metalness] = (typeof style === 'string' && finishPairs[style]) || [
      0.445, 0.26,
    ];
    const scale =
      style === 'fabric'
        ? 5.2
        : mat === this.materials.glaze
          ? 1.48
          : style === 'rubber'
            ? 3.84
            : style === 'chrome'
              ? 3.15
              : 2.07;
    const hold = g instanceof THREE.TubeGeometry && g.parameters.radius >= 0.0078;
    const turned = g instanceof THREE.LatheGeometry || g instanceof THREE.CylinderGeometry;
    const surfaceUV = (() => {
      const turn = (width: number, height: number) => (i: number) =>
        uv.setXY(i, uv.getX(i) * scale * width, uv.getY(i) * scale * height);
      if (g instanceof THREE.CylinderGeometry) {
        const { radiusTop, radiusBottom, height, radialSegments, heightSegments } = g.parameters;
        const sideCount = (radialSegments + 1) * (heightSegments + 1);
        const wrap = turn(Math.PI * (radiusTop + radiusBottom), height);
        const top = turn(2 * radiusTop, 2 * radiusTop);
        const bottom = turn(2 * radiusBottom, 2 * radiusBottom);
        const end = sideCount + (radiusTop > 0 ? 2 * radialSegments + 1 : 0);
        return (i: number) => (i < sideCount ? wrap(i) : i < end ? top(i) : bottom(i));
      }
      if (g instanceof THREE.LatheGeometry) {
        const arc: number[] = [];
        let radius = 0;
        let length = 0;
        let last: THREE.Vector2 | undefined;
        for (const point of g.parameters.points) {
          radius = Math.max(point.x, radius);
          if (last) length += point.distanceTo(last);
          arc.push(length);
          last = point;
        }
        return (i: number) =>
          uv.setXY(i, uv.getX(i) * 2 * Math.PI * radius * scale, arc[i % arc.length]! * scale);
      }
      if (g instanceof THREE.TorusGeometry)
        return turn(g.parameters.arc * g.parameters.radius, 2 * Math.PI * g.parameters.tube);
      if (g instanceof THREE.TubeGeometry)
        return turn(g.parameters.path.getLength(), 2 * Math.PI * g.parameters.radius);
      return;
    })();
    for (let i = 0; i < p.count; i++) {
      if (finish) {
        finish[2 * i] = roughness;
        finish[2 * i + 1] = metalness;
      }
      let value = 1;
      if (tex) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const u = Math.abs(n.getX(i)),
          v = Math.abs(n.getY(i)),
          w = Math.abs(n.getZ(i));
        const grip = hold
          ? THREE.MathUtils.smoothstep(0.5 - Math.abs(uv.getX(i) - 0.5), 0.08, 0.28)
          : 0;
        const wheel =
          turned && style === 'rubber' ? u * (0.5 + 0.5 * Math.cos(63.1 * x + 26.2 * y)) : 0;
        if (surfaceUV) surfaceUV(i);
        else if (panel) uv.setXY(i, (uv.getX(i) * scale) / 1.3, (uv.getY(i) * scale) / 1.3);
        else uv.setXY(i, (u > v && u > w ? z : x) * scale, (v > u && v > w ? z : y) * scale);
        const edge = panel ? 1 - Math.max(u, v, w) : 0;
        if (finish && mat === this.materials.paint) {
          const stock = THREE.MathUtils.smoothstep(edge, 0.04, 0.28);
          const polished =
            stock *
            (0.42 + 0.28 * Math.sin(x * 42 + z * 47 - y * 35) + 0.17 * Math.sin(y * 138 + z * 151));
          const wear = Math.max(polished, grip * 0.91, wheel);
          const highlight = style === 'rubber' || style === 'matte' ? 0.14 : 0.077;
          finish[2 * i] = Math.max(0.142, roughness - highlight * wear);
          if (style === 'paint') finish[2 * i + 1] = metalness + 0.127 * polished;
          value = 1 + polished * 0.34 + grip * 0.19 + wheel * 0.085;
        }
      }
      colors[i * 3] = c.r * value * (tint?.getX(i) ?? 1);
      colors[i * 3 + 1] = c.g * value * (tint?.getY(i) ?? 1);
      colors[i * 3 + 2] = c.b * value * (tint?.getZ(i) ?? 1);
    }
    if (mat === this.materials.fabric)
      g.setAttribute('cloth', new THREE.BufferAttribute(new Float32Array(2 * p.count), 2));
    if (finish) g.setAttribute('finish', new THREE.BufferAttribute(finish, 2));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.applyMatrix4(this.frame);
    const batch = this.batches.get(mat) ?? [];
    batch.push(g);
    this.batches.set(mat, batch);
  }

  box(col: number, at: Point, [w, h, d]: Point, r = 0, style: Finish = 'paint') {
    const bevel = Math.min(r, 0.47 * Math.min(w, h, d));
    const { g } = cabinPanel(at, [w, h, d], bevel);
    this.part(g, col, style, 1, true);
  }
  led(col: number, at: Point, size: Point, power = 2.2) {
    this.part(new THREE.BoxGeometry(...size).translate(...at), col, 'lit', power);
  }
  round(
    col: number,
    at: Point,
    r: number,
    h: number,
    style: Finish = 'alloy',
    axis: 'y' | 'x' | 'z' = 'y',
    top = r,
    steps = r > 0.04 ? 44 : 24,
  ) {
    const g = new THREE.CylinderGeometry(top, r, h, steps);
    if (axis === 'z') g.rotateX(half);
    if (axis === 'x') g.rotateZ(-half);
    this.part(g.translate(...at), col, style);
  }
  wire(col: number, pts: Point[], r: number, style: Finish = 'matte', segments = 18) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    this.part(
      new THREE.TubeGeometry(curve, segments, r, style === 'alloy' || style === 'glaze' ? 14 : 8),
      col,
      style,
    );
  }
  pool(at: Point, w: number, h: number, col = 0, vertical = false, power = 1) {
    const plane = new THREE.PlaneGeometry(w, h);
    if (!vertical) plane.rotateX(-half);
    this.part(plane.translate(...at), col || 0xffffff, col ? 'wash' : 'shade', power);
  }

  finish() {
    for (const [mat, parts] of this.batches) {
      const combined = this.bag.track(mergeGeometries(parts));
      const mesh = new THREE.Mesh(combined, mat);
      mesh.receiveShadow =
        mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshStandardNodeMaterial;
      mesh.castShadow = mesh.receiveShadow && !mat.alphaTest;
      this.root.add(mesh);
      for (const g of parts) g.dispose();
    }
    this.contact.develop(this.root);
    this.batches.clear();
    return this.root;
  }
}
