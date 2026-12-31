import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { DisposableBag } from '@engine/core/disposable';
import { portY as center, portZ } from './passenger-camera';

type Section = readonly [
  x: number,
  halfWidth: number,
  halfHeight: number,
  corner: number,
  tint: number,
];
const sections: readonly Section[] = [
  [2.761, 1.185, 0.891, 0.202, 0xbeb7ad],
  [2.771, 0.384, 0.487, 0.172, 0xdcd7cd],
  [2.779, 0.261, 0.356, 0.192, 0xe6e3dc],
  [2.788, 0.239, 0.339, 0.186, 0xd5cfc2],
  [2.799, 0.227, 0.325, 0.179, 0x9d9485],
  [2.803, 0.225, 0.323, 0.179, 0x554f4b],
  [2.805, 0.223, 0.321, 0.178, 0x564e41],
  [2.799, 0.222, 0.32, 0.177, 0xb4a58b],
  [2.797, 0.218, 0.316, 0.175, 0xe2dbcb],
  [2.796, 0.212, 0.31, 0.172, 0xf1eee6],
  [2.798, 0.206, 0.303, 0.169, 0xeeeae0],
  [2.805, 0.201, 0.291, 0.168, 0xe3dfd9],
  [2.822, 0.193, 0.28, 0.165, 0xe2dfd6],
  [2.846, 0.18, 0.259, 0.157, 0xe6e5dc],
  [2.879, 0.164, 0.239, 0.144, 0xc2bfb6],
  [2.885, 0.162, 0.236, 0.143, 0x98999a],
  [2.887, 0.161, 0.235, 0.141, 0x474945],
  [2.894, 0.159, 0.233, 0.14, 0x3a3e3e],
  [2.896, 0.158, 0.232, 0.139, 0xabb1b5],
  [2.899, 0.154, 0.228, 0.137, 0xe3e3de],
  [2.907, 0.15, 0.223, 0.134, 0xe8e9e4],
  [2.919, 0.146, 0.219, 0.131, 0xb9c2c8],
  [2.925, 0.143, 0.216, 0.129, 0x49565b],
  [2.93, 0.139, 0.213, 0.126, 0x273139],
  [2.935, 0.136, 0.211, 0.124, 0x52606a],
  [2.961, 0.135, 0.21, 0.123, 0xbcc6cb],
];

function liner() {
  const vertices: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const color = new THREE.Color();
  const count = 4 * 21;
  for (const [k, [x, w, h, r, tint]] of sections.entries()) {
    for (let j = 0; j < count; j++) {
      const quarter = Math.floor(j / 21);
      const theta = ((quarter + (j % 21) / 20) * Math.PI) / 2;
      const z = (quarter === 0 || quarter === 3 ? w - r : r - w) + Math.cos(theta) * r;
      const y = (quarter < 2 ? h - r : r - h) + Math.sin(theta) * r;
      const offset = (y * y + 2 * y * center) / 6.09;
      vertices.push(x - offset, y, z);
      uv.push(9.5 * z, 9.5 * y);
      const bounce = Math.max(0, k - 9) / 16;
      color.setHex(tint).multiplyScalar(0.79 - (0.16 * y) / h + bounce * 0.17);
      colors.push(color.r, color.g, color.b);
      if (!k) continue;
      const a = (k - 1) * count + j,
        b = (k - 1) * count + ((j + 1) % count);
      indices.push(a, b, a + count, a + count, b, b + count);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function grain() {
  const data = new Uint8Array(128 * 128 * 4);
  let seed = 871;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const g = 232 + 22 * (seed / 2147483647);
    data[i] = data[i + 1] = data[i + 2] = g;
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, 128, 128);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function passengerWindow(root: THREE.Object3D, body: THREE.Object3D, bag: DisposableBag) {
  const surround = new THREE.Group();
  surround.name = 'A350 · starboard window';
  surround.position.set(-0.054, center, portZ);
  root.add(surround);
  const stipple = bag.track(grain());
  const lining = bag.track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: stipple,
      roughness: 0.72,
      metalness: 0.035,
      envMapIntensity: 0.43,
      emissive: 0x645646,
    }),
  );
  const panel = new THREE.Mesh(bag.track(liner()), lining);
  surround.add(panel);
  const edge = bag.track(
    new THREE.MeshStandardMaterial({
      color: 0xc3bba9,
      roughness: 0.48,
      metalness: 0.17,
      emissive: 0x1b1813,
    }),
  );
  const seal = bag.track(new THREE.MeshStandardMaterial({ color: 0x383b3e, roughness: 0.69 }));
  const ivory = bag.track(
    new THREE.MeshStandardMaterial({ color: 0xe2e1da, roughness: 0.53, emissive: 0x222326 }),
  );
  function part(
    base: THREE.Object3D,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    d: number,
    h: number,
    w: number,
    r: number,
  ) {
    const mesh = new THREE.Mesh(bag.track(new RoundedBoxGeometry(d, h, w, 2, r)), material);
    mesh.position.set(x, y, z);
    base.add(mesh);
    return mesh;
  }
  const blind = new THREE.Group();
  blind.position.set(2.9, 0, 0);
  surround.add(blind);
  part(blind, ivory, 0, 0.197, 0, 0.008, 0.394, 0.324, 0.0037);
  part(blind, edge, -0.001, 0, 0, 0.012, 0.012, 0.33, 0.0046);
  part(blind, seal, 0.001, -0.0047, 0, 0.006, 0.0048, 0.329, 0.0017);
  for (const side of [-1, 1]) {
    const points = Array.from({ length: 19 }, (_, i) => {
      const y = 0.094 * (i - 9);
      return new THREE.Vector3(2.773 - (y * y + 2 * center * y) / 6.09, y, side * 0.337);
    });
    const line = new THREE.CatmullRomCurve3(points);
    surround.add(new THREE.Mesh(bag.track(new THREE.TubeGeometry(line, 48, 0.00147, 6)), edge));
  }
  const bleedHole = new THREE.Mesh(bag.track(new THREE.RingGeometry(0.0011, 0.00215, 20)), seal);
  bleedHole.position.set(2.946, -0.183, 0);
  bleedHole.rotation.y = -Math.PI / 2;
  surround.add(bleedHole);
  const shell = body.getObjectByName('Fuselage')!;
  const ports = body.getObjectByName('Doors_windows_and_ports')!;
  function set(inside: boolean, time = 0, sun = 18) {
    shell.visible = ports.visible = !inside;
    surround.visible = inside;
    if (!inside) return;
    const raised = THREE.MathUtils.smoothstep(time, 0.16, 2.08);
    blind.position.y = 0.132 + 0.096 * raised;
    blind.visible = raised < 1;
    lining.emissiveIntensity = 0.135 + 0.48 * THREE.MathUtils.smoothstep(sun, -5, 22);
  }
  set(false);
  return { set, surround };
}
