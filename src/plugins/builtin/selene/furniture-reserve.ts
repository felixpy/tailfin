import * as THREE from 'three/webgpu';
import { bone, brass, gunmetal, half, ink, orange, rubber, zinc, type Kit } from './furniture-kit';
import type { Mark } from './furniture-graphics';
import { crystal } from './furniture-instruments';

function reserveGauge(k: Kit, mark: Mark, angle: number) {
  k.at([-0.087, 1.431, 0.086], [0, 0, 0], () => {
    k.round(gunmetal, [0, 0, 0], 0.061, 0.046, 'alloy', 'z');
    k.round(zinc, [0, 0, 0.024], 0.062, 0.007, 'alloy', 'z', 0.059);
    k.round(rubber, [0, 0, 0.027], 0.056, 0.004, 'matte', 'z');
    mark('gauge', [0, 0, 0.0298], 0.104);
    const ring = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.059, 0.022),
        new THREE.Vector2(0.061, 0.023),
        new THREE.Vector2(0.061, 0.035),
        new THREE.Vector2(0.0602, 0.037),
        new THREE.Vector2(0.058, 0.0381),
        new THREE.Vector2(0.054, 0.0376),
        new THREE.Vector2(0.0527, 0.036),
        new THREE.Vector2(0.0523, 0.034),
        new THREE.Vector2(0.0523, 0.026),
      ],
      58,
    );
    k.part(ring.rotateX(half), zinc, 'chrome');
    k.part(new THREE.TorusGeometry(0.0523, 0.0015, 6, 52).translate(0, 0, 0.034), rubber, 'rubber');
    k.part(new THREE.TorusGeometry(0.058, 0.00085, 6, 52).translate(0, 0, 0.0379), brass, 'alloy');
    k.part(crystal(), 0xffffff, 'glass');
    for (const x of [-0.023, 0.023]) {
      k.round(0x7f735d, [x, -0.014, 0.03], 0.00185, 0.0008, 'alloy', 'z', 0.0017, 12);
      k.box(ink, [x, -0.014, 0.0305], [0.0022, 0.0005, 0.0002], 0, 'matte');
    }
    k.at([0, 0, 0.032], [0, 0, angle], () => {
      k.box(0x7f3727, [0, 0.014, 0], [0.002, 0.056, 0.0013], 0, 'paint');
      k.box(0xce4129, [0, 0.01, 0.0006], [0.0031, 0.047, 0.001], 0, 'paint');
      k.round(0x692515, [0, -0.013, 0.0006], 0.0034, 0.0016, 'paint', 'z', 0.003, 12);
    });
    k.round(gunmetal, [0, 0, 0.032], 0.005, 0.005, 'alloy', 'z');
    k.round(brass, [0, 0, 0.034], 0.0026, 0.002, 'alloy', 'z');
  });
}

export function reserve(k: Kit, mark: Mark, x: number, col: number) {
  k.at([x, 0.131, 0.332], [0, 0, 0], () => {
    k.round(gunmetal, [0, 0.029, 0], 0.209, 0.05, 'alloy', 'y', 0.205, 32);
    k.round(ink, [0, 0.069, 0], 0.197, 0.138, 'matte', 'y', 0.197, 32);
    const profile = [
      [0.181, 0.064],
      [0.181, 0.142],
      [0.181, 0.25],
      [0.181, 0.503],
      [0.181, 0.891],
      [0.181, 0.935],
      [0.181, 1.01],
      [0.181, 1.026],
      [0.181, 1.151],
      [0.179, 1.182],
      [0.168, 1.217],
      [0.151, 1.244],
      [0.129, 1.268],
      [0.104, 1.288],
      [0.075, 1.301],
      [0.057, 1.307],
    ];
    const vessel = new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      56,
    );
    const p = vessel.getAttribute('position');
    const shade = new THREE.BufferAttribute(new Float32Array(3 * p.count), 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const gap = Math.min(Math.abs(y - 0.184), Math.abs(y - 0.971));
      const land = THREE.MathUtils.smoothstep(gap, 0.03, 0.075);
      const top = THREE.MathUtils.smoothstep(y, 1.28, 1.309);
      const c = (0.42 + 0.58 * land) * (1 - top * 0.69);
      shade.setXYZ(i, c, c, c);
    }
    vessel.setAttribute('color', shade);
    k.part(vessel, col);
    k.round(ink, [0, 1.309, 0], 0.065, 0.01, 'rubber', 'y', 0.064, 42);
    k.round(zinc, [0, 1.333, 0], 0.06, 0.043, 'alloy', 'y', 0.06, 44);
    k.round(zinc, [0, 1.315, 0], 0.0615, 0.005, 'chrome', 'y', 0.061, 44);
    k.round(0x62696b, [0, 1.345, 0], 0.0604, 0.003, 'anodised', 'y', 0.0604, 44);
    k.round(0x97805a, [0, 1.36, 0], 0.04, 0.009, 'alloy', 'y', 0.039, 30);
    k.round(ink, [0, 1.363, 0], 0.036, 0.004, 'rubber', 'y', 0.036, 24);
    k.round(brass, [0, 1.391, 0], 0.033, 0.073, 'alloy');
    k.round(brass, [0.039, 1.393, 0], 0.028, 0.116, 'alloy', 'x');
    k.round(brass, [0.0835, 1.393, 0], 0.031, 0.014, 'alloy', 'x', 0.032);
    k.round(rubber, [0.0925, 1.393, 0], 0.03, 0.004, 'matte', 'x');
    k.box(gunmetal, [0.124, 1.646, -0.182], [0.094, 0.1, 0.028], 0.006);
    k.round(zinc, [0.124, 1.646, -0.151], 0.03, 0.042, 'alloy', 'z', 0.03, 8);
    k.round(brass, [0.124, 1.646, -0.127], 0.023, 0.014, 'alloy', 'z');
    k.round(zinc, [0.096, 1.393, 0], 0.035, 0.004, 'alloy', 'x', 0.04, 6);
    k.round(zinc, [0.107, 1.393, 0], 0.04, 0.018, 'alloy', 'x', 0.04, 6);
    k.round(zinc, [0.118, 1.393, 0], 0.04, 0.004, 'alloy', 'x', 0.035, 6);
    k.round(brass, [0.124, 1.393, 0], 0.023, 0.022, 'alloy', 'x');
    k.round(0x987b54, [0.064, 1.393, 0], 0.034, 0.023, 'alloy', 'x', 0.034, 6);
    k.round(brass, [0.047, 1.393, 0], 0.03, 0.009, 'chrome', 'x', 0.031);
    k.round(0x45484a, [0.14, 1.393, 0], 0.017, 0.024, 'anodised', 'x', 0.015);
    k.round(zinc, [0.15, 1.393, 0], 0.016, 0.004, 'chrome', 'x', 0.016);
    k.round(0x7e877d, [0.124, 1.646, -0.106], 0.0195, 0.029, 'anodised', 'z', 0.017);
    k.round(0xab915e, [0.124, 1.646, -0.094], 0.0195, 0.006, 'chrome', 'z', 0.018);
    for (const dx of [-1, 1])
      for (const dy of [-1, 1])
        k.round(
          zinc,
          [0.124 + dx * 0.036, 1.646 + dy * 0.038, -0.168],
          0.0047,
          0.003,
          'alloy',
          'z',
          0.004,
          8,
        );
    k.round(gunmetal, [0, 1.353, 0], 0.052, 0.017, 'alloy', 'y', 0.044, 8);
    k.round(rubber, [0, 1.432, 0], 0.059, 0.023, 'matte');
    k.round(0x653126, [0, 1.444, 0], 0.055, 0.004, 'anodised', 'y', 0.052, 42);
    k.box(ink, [0, 1.457, 0], [0.009, 0.0009, 0.0018], 0, 'matte');
    k.box(bone, [0, 1.45, 0.033], [0.003, 0.0016, 0.021], 0, 'matte');
    k.round(orange, [0, 1.445, 0], 0.048, 0.009, 'paint', 'y', 0.044);
    k.round(gunmetal, [0, 1.45, 0], 0.017, 0.003, 'alloy');
    k.round(zinc, [0, 1.454, 0], 0.011, 0.006, 'alloy', 'y', 0.01, 6);
    k.wire(
      brass,
      [
        [-0.02, 1.393, 0],
        [-0.073, 1.394, 0],
        [-0.087, 1.426, 0.021],
        [-0.087, 1.431, 0.079],
      ],
      0.015,
      'alloy',
      14,
    );
    reserveGauge(k, mark, x > 0.8 ? -0.533 : -0.921);
    for (let i = 0; i < 12; i++) {
      k.at([0, 1.432, 0], [0, (i * Math.PI) / 6, 0], () => {
        k.box(0x97442a, [0, 0, 0.055], [0.016, 0.026, 0.013], 0.0045, 'rubber');
      });
    }
    for (const y of [0.184, 0.971]) {
      k.round(rubber, [0, y, 0], 0.193, 0.073, 'matte', 'y', 0.193, 52);
      k.round(zinc, [0, y, 0], 0.196, 0.039, 'alloy', 'y', 0.196, 52);
      k.box(zinc, [0, y, 0.198], [0.113, 0.061, 0.025], 0.008, 'alloy');
      k.box(ink, [0, y, 0.212], [0.07, 0.032, 0.008], 0.004, 'rubber');
      k.box(gunmetal, [0, y, 0.217], [0.063, 0.021, 0.007], 0.003, 'anodised');
      k.round(zinc, [0.017, y, 0.221], 0.006, 0.002, 'chrome', 'z', 0.005, 8);
      k.box(bone, [-0.014, y, 0.221], [0.017, 0.003, 0.001], 0, 'matte');
      for (const s of [-1, 1]) {
        k.round(gunmetal, [s * 0.045, y, 0.212], 0.006, 0.004, 'alloy', 'z', 0.006, 10);
        k.round(ink, [s * 0.045, y, 0.2142], 0.003, 0.001, 'matte', 'z', 0.003, 6);
      }
      k.box(gunmetal, [0, y, -0.186], [0.193, 0.069, 0.155], 0.015);
    }
    k.round(bone, [0, 1.1, 0], 0.182, 0.086, 'paint', 'y', 0.182, 56);
    k.round(bone, [0, 0.291, 0], 0.182, 0.02, 'paint', 'y', 0.182, 56);
    k.at([0, 0.788, 0], [0, x > 0.8 ? -0.195 : 0.084, 0], () => {
      mark('reserve', [0, 0, 0.1822], 0.146, 0, false, 0.1822);
    });
    k.wire(
      ink,
      [
        [0.102, 1.393, 0],
        [0.151, 1.393, 0],
        [0.194, 1.429, -0.016],
        [0.175, 1.536, -0.06],
        [0.131, 1.627, -0.078],
        [0.124, 1.646, -0.097],
        [0.124, 1.646, -0.14],
      ],
      0.014,
      'rubber',
      42,
    );
  });
}
