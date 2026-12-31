import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Point, ShipContext } from './spec';
import { coat } from './deck-coatings';
import { glazing, pressureGlass } from './deck-surfaces';

const up = new THREE.Vector3(0, 1, 0);

function block(w: number, h: number, d: number, bevel: number) {
  return bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d);
}

class Parts {
  private readonly vertices: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  private readonly uvs: number[] = [];

  constructor(
    private readonly material: THREE.Material,
    private readonly surface?: Parameters<typeof coat>[2],
    private readonly panelUV = false,
  ) {}

  add(hex: number, part: THREE.BufferGeometry) {
    const pos = part.getAttribute('position');
    const normal = part.getAttribute('normal');
    const coords = this.panelUV ? part.getAttribute('uv') : undefined;
    const { r, g, b } = new THREE.Color(hex);
    const offset = this.vertices.length / 3;
    for (let i = 0; i < pos.count; i++) {
      this.vertices.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (this.material.vertexColors) this.colors.push(r, g, b);
      if (coords) this.uvs.push(coords.getX(i), coords.getY(i));
    }
    if (part.index) {
      for (let i = 0; i < part.index.count; i++) this.indices.push(offset + part.index.getX(i));
    } else {
      for (let i = 0; i < pos.count; i++) this.indices.push(offset + i);
    }
    part.dispose();
  }

  box(hex: number, at: Point, w: number, h: number, d: number, bevel = 0) {
    this.add(hex, block(w, h, d, bevel).translate(...at));
  }

  beam(hex: number, from: Point, to: Point, width: number, height: number, bevel = 0) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const place = new THREE.Matrix4().lookAt(b, a, up).setPosition(a.clone().lerp(b, 0.5));
    this.add(hex, block(width, height, a.distanceTo(b), bevel).applyMatrix4(place));
  }

  rod(hex: number, from: Point, to: Point, radius: number, sides = 12) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const delta = b.clone().sub(a);
    const count = sides === 12 && radius > 0.024 ? 20 : sides;
    const cylinder = new THREE.CylinderGeometry(radius, radius, delta.length(), count);
    cylinder.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
    this.add(hex, cylinder.translate(...a.lerp(b, 0.5).toArray()));
  }

  pipe(hex: number, points: readonly Point[], radius: number) {
    const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    this.add(hex, new THREE.TubeGeometry(curve, points.length * 4, radius, 14));
  }

  bake(ctx: ShipContext, group: THREE.Group, shadows = true, surface = this.surface) {
    const finish =
      surface && this.material instanceof THREE.MeshStandardNodeMaterial
        ? { material: this.material, ...coat(ctx, this.material, surface) }
        : undefined;
    const geo = ctx.bag.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    if (this.colors.length)
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    if (this.uvs.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.name = this.material.name;
    mesh.castShadow = mesh.receiveShadow = shadows;
    group.add(mesh);
    return finish;
  }
}

export function deckFrame(ctx: ShipContext) {
  const { bag } = ctx;
  const finish = (name: string, roughness: number, metalness: number) =>
    bag.track(
      new THREE.MeshStandardNodeMaterial({ name, roughness, metalness, vertexColors: true }),
    );
  const bright = finish('Brushed rail fittings', 0.26, 0.68);
  const diode = bag.track(
    new THREE.MeshBasicNodeMaterial({ name: 'Deck lighting', vertexColors: true }),
  );
  diode.color.setScalar(3.8);

  const painted = new Parts(finish('Baked enamel', 0.34, 0.18), 'enamel');
  const graphite = new Parts(finish('Powder-coated alloy', 0.54, 0.33), 'frame');
  const steel = new Parts(bright, 'steel');
  let doors: Parts | undefined, glass: Parts | undefined;
  const lights = new Parts(diode);

  return {
    painted,
    graphite,
    steel,
    lights,
    get glass() {
      return (glass ??= new Parts(glazing(ctx), undefined, true));
    },
    get doors() {
      return (doors ??= new Parts(pressureGlass(ctx), undefined, true));
    },
    bake(group: THREE.Group) {
      const enamel = painted.bake(ctx, group);
      const grip = graphite.bake(ctx, group);
      const metal = steel.bake(ctx, group);
      doors?.bake(ctx, group);
      glass?.bake(ctx, group, false);
      lights.bake(ctx, group, false);
      return { enamel, grip, metal };
    },
  };
}
export type DeckFrame = ReturnType<typeof deckFrame>;
