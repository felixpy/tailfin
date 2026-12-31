import * as THREE from 'three/webgpu';
import {
  color,
  convert,
  mix,
  normalLocal,
  positionLocal,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pressureGlass, type GlassLight } from '@/plugins/sdk/pressure-glass';
import { identity } from './cockpit-hardware';
import type { ShipContext } from './spec';

export const mullions = {
  'sky-gate': { foot: 2680, top: 2820, forward: 647, aft: 647 * 0.81 },
  corona: { foot: 3280, top: 2640, forward: 518, aft: 518 * 0.81 },
  nadir: { foot: 3010, top: 3180, forward: 813, aft: -519 },
};

function sealDistance({ id }: ShipContext) {
  const { foot, top, forward, aft } = mullions[id];
  const { x, y, z } = positionLocal;
  const post = y
    .add(1.212)
    .mul((top - foot) / 2803)
    .add(foot * 0.001);
  const windshield = y
    .add(1.1015)
    .min(y.negate().add(1.5065))
    .min(x.abs().negate().add(5.734))
    .min(x.abs().sub(post).abs().sub(0.102));
  const slope = y.add(0.99).div(2570);
  const wing = y
    .add(0.873)
    .min(y.negate().add(1.422))
    .min(z.add(5.4035))
    .min(z.negate().sub(0.4625))
    .min(z.add(4.033).sub(slope.mul(forward)).abs().sub(0.129))
    .min(z.add(2.103).sub(slope.mul(aft)).abs().sub(0.101));
  return mix(wing, windshield, normalLocal.z.abs()).max(0);
}

interface Incident {
  map: THREE.DataTexture;
  power: THREE.Node<'vec3'>;
  angle: THREE.Node<'float'>;
}

function laminate(mat: THREE.MeshBasicNodeMaterial, edge: THREE.Node<'float'>, source: Incident) {
  if (!mat.colorNode || !mat.opacityNode) return;
  const reflected = convert(mat.colorNode, 'vec3') as THREE.Node<'vec3'>;
  const alpha = convert(mat.opacityNode, 'float') as THREE.Node<'float'>;
  const { x, y, z } = positionLocal;
  const surface = vec2(mix(z, x, normalLocal.z.abs()), y);
  const marks = texture(source.map, surface.mul(0.465));
  const film = marks.r.sub(0.5).mul(1.3).add(marks.g.mul(0.65)).add(marks.a).add(0.68);
  const lobe = source.angle.pow(66);
  const glare = source.power.mul(lobe).mul(film).mul(0.115);
  const frit = edge.smoothstep(0.014, 0.046).oneMinus().mul(0.48);
  const shade = y.smoothstep(1.02, 1.55).mul(0.13);
  const coverage = mix(alpha, 1, frit.add(shade));
  const rim = vec3(0.006, 0.011, 0.014)
    .mul(frit)
    .add(vec3(0.026, 0.052, 0.068).mul(shade));
  mat.opacityNode = coverage;
  mat.colorNode = reflected.mul(alpha).add(rim).add(glare).div(coverage);
}

export function pressureWindows(ctx: ShipContext, root: THREE.Group, incident: Incident) {
  const panes = [
    new THREE.PlaneGeometry(11.7, 2.705).translate(0, 0.19, -5.534),
    ...[-1, 1].map((s) =>
      new THREE.PlaneGeometry(5.076, 2.37)
        .rotateY((-s * Math.PI) / 2)
        .translate(s * 5.928, 0.269, -2.933),
    ),
  ];
  const geometry = ctx.bag.track(mergeGeometries(panes));
  for (const pane of panes) pane.dispose();

  const brightness = uniform(1);
  const light = color(identity[ctx.id].lamp).mul(brightness);
  const edge = sealDistance(ctx);
  const glass = pressureGlass(ctx, {
    name: 'Bridge · pressure windows',
    thickness: 0.035,
    edge,
    exterior: false,
    room: { min: [-5.95, -1.65, -5.54], max: [5.95, 1.94, 2.31] },
    lights: [-4.01, -1.55, 1.55, 4.01].map((x): GlassLight => {
      const twin = Math.abs(x) < 2 ? ctx.id !== 'nadir' : ctx.id === 'nadir';
      return {
        center: [x, 1.723, -1.301],
        u: [twin ? 0.092 : 0.043, 0, 0],
        v: [0, 0, 3.36],
        color: light,
        emission(uv) {
          const axial = uv.y.sub(0.5).mul(6.72 / 1.76);
          const end = axial.fract().sub(0.5).abs().smoothstep(0.35, 0.44).oneMinus();
          const spine = uv.x.sub(0.5).abs().smoothstep(0.02, 0.16);
          const flux = twin ? end.mul(spine.mul(0.74).add(0.26)) : end;
          return vec3(flux, flux, flux);
        },
      };
    }),
  });
  laminate(glass, edge, incident);
  const windows = new THREE.Mesh(geometry, glass);
  windows.name = 'Bridge · windscreen and side glazing';
  root.add(windows);
  return (daylight: number) => {
    brightness.value = 0.15 + 0.59 * daylight;
  };
}
