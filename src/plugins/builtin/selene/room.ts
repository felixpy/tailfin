import * as THREE from 'three/webgpu';
import { positionWorld, uniform, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleContext } from '@/plugins/sdk';
import { roomGrid } from '@/plugins/sdk/orbital/room-grid';
import { Parts } from '@/plugins/sdk/orbital/room-parts';
import { shell } from './room-shell';
import { observationGlass, observationPort } from './room-port';
import { aft } from './room-hatch';
import { markings } from './room-markings';

function blower(ctx: VehicleContext) {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const blade = new THREE.Shape();
    blade.moveTo(0.071, -0.038);
    blade.quadraticCurveTo(0.23, -0.008, 0.391, -0.12);
    blade.quadraticCurveTo(0.445, -0.056, 0.422, 0.049);
    blade.bezierCurveTo(0.324, 0.115, 0.153, 0.073, 0.067, 0.022);
    blade.closePath();
    const g = new THREE.ExtrudeGeometry(blade, {
      depth: 0.008,
      bevelEnabled: false,
      curveSegments: 6,
    });
    g.rotateX(-0.114).rotateZ(i * Math.PI * 0.25);
    blades.push(g);
  }
  const geometry = ctx.bag.track(mergeGeometries(blades));
  for (const blade of blades) blade.dispose();
  const material = ctx.bag.track(
    new THREE.MeshStandardMaterial({
      name: 'Selene · recirculation vanes',
      metalness: 0.32,
      roughness: 0.45,
      color: 0x697780,
      emissive: 0x232b2e,
    }),
  );
  const fan = new THREE.Mesh(geometry, material);
  fan.name = material.name;
  fan.receiveShadow = true;
  fan.position.set(2.156, 1.447, 3.1);
  return fan;
}

function berthKey(ctx: VehicleContext, root: THREE.Group) {
  const sun = ctx.bag.track(new THREE.DirectionalLight(roomGrid.solar.tint, 0));
  sun.name = 'Selene · solar port';
  sun.target.position.set(0, 1.45, 0);
  sun.position.set(...roomGrid.key).add(sun.target.position);
  const inverse = new THREE.Matrix4();
  const local = uniform(inverse).onRenderUpdate(() => inverse.copy(root.matrixWorld).invert());
  const cut = local.mul(vec4(positionWorld, 1)).z.smoothstep(3.21, 3.64).oneMinus();
  const solar = new THREE.Color();
  const key = uniform(solar).onRenderUpdate(() =>
    solar.copy(sun.color).multiplyScalar(sun.intensity),
  );
  Object.assign(sun, { colorNode: key.mul(cut) });
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.set(1024, 1024);
  Object.assign(shadow.camera, { near: 4, far: 21, left: -5, right: 5, bottom: -5, top: 5 });
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias = 0.0036;
  shadow.bias = -0.000085;
  shadow.radius = 2;
  const overhead = ctx.bag.track(new THREE.SpotLight(0xffd799, 6.4, 5.56, 1.081, 0.77, 2));
  overhead.name = 'Selene · ceiling diffuser';
  overhead.position.set(0, 2.88, 1.4);
  overhead.target.position.set(0, 0.8, 0.6);
  const fill = ctx.bag.track(new THREE.HemisphereLight(0xffeee0, 0xb6c9da, 0.36));
  fill.name = 'Selene · bulkhead return';
  root.add(sun, sun.target, overhead, overhead.target, fill);
  return () => {
    const illuminated = THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -14, 6);
    sun.intensity = roomGrid.solar.intensity * illuminated;
  };
}

export function createRoom(ctx: VehicleContext, furniture: THREE.Group) {
  const root = new THREE.Group();
  root.name = 'Selene · berth C08';
  const build = new Parts();
  shell(build);
  observationPort(build);
  aft(build);
  const fan = blower(ctx);
  const meshes = build.meshes(ctx);
  meshes[0]!.castShadow = meshes[0]!.receiveShadow = true;
  root.add(...meshes);
  root.add(fan, markings(ctx));
  root.add(observationGlass(ctx, [root, furniture]));
  const light = berthKey(ctx, root);
  light();
  const reading = ctx.bag.track(new THREE.SpotLight(0xffd49a, 1.12, 1.19, 0.695, 0.67, 2));
  reading.position.set(-2.955, 1.276, -1.493);
  reading.target.position.set(-2.853, 0.67, -1.295);
  reading.name = 'Selene · reading lamp';
  const task = ctx.bag.track(new THREE.SpotLight(0xffe2b8, 2.76, 2.12, 1.02, 0.68, 2));
  task.position.set(2.873, 1.756, -0.609);
  task.target.position.set(2.98, 0.88, -0.817);
  task.name = 'Selene · task lamp';
  const workshop = ctx.bag.track(new THREE.SpotLight(0xc3e8f7, 1.78, 1.82, 1.064, 0.72, 2));
  workshop.name = 'Selene · inspection lamp';
  workshop.position.set(2.823, 1.851, 1.214);
  workshop.target.position.set(3.13, 1.253, 1.298);
  const shelf = ctx.bag.track(new THREE.SpotLight(0xffdbaf, 0.557, 1.05, 1.06, 0.74, 2));
  shelf.name = 'Selene · provisions light';
  shelf.position.set(-2.812, 2.104, 1.923);
  shelf.target.position.set(-2.98, 1.632, 1.916);
  for (const spot of [task, workshop]) {
    spot.castShadow = true;
    spot.shadow.camera.near = 0.061;
    spot.shadow.mapSize.set(512, 512);
    spot.shadow.normalBias = 0.0019;
    spot.shadow.bias = -0.000068;
    spot.shadow.radius = 3;
  }
  root.add(
    reading,
    reading.target,
    task,
    task.target,
    workshop,
    workshop.target,
    shelf,
    shelf.target,
  );
  return {
    root,
    animate(dt: number) {
      light();
      fan.rotation.z = (fan.rotation.z + dt * 1.62) % (Math.PI * 2);
    },
  };
}
