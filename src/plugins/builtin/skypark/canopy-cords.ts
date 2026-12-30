import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicNodeMaterial,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import {
  cameraPosition,
  cameraProjectionMatrix,
  cross,
  length,
  modelWorldMatrixInverse,
  normalLocal,
  normalize,
  positionLocal,
  screenSize,
  smoothstep,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShipContext } from './spec';

const capacity = 2 * (2 * 5 * 3 + 7);

export function braid({ bag }: ShipContext) {
  const geometry = bag.track(new BufferGeometry());
  const positions = new BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(
    DynamicDrawUsage,
  );
  const axes = new BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(DynamicDrawUsage);
  const dye = new BufferAttribute(new Float32Array(capacity * 12), 3);
  const radius = new BufferAttribute(new Float32Array(capacity * 8), 2);
  const index: number[] = [];
  for (let i = 0; i < capacity * 4; i += 4) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  geometry.setIndex(index);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', axes);
  geometry.setAttribute('color', dye);
  geometry.setAttribute('uv', radius);
  const material = bag.track(
    new MeshBasicNodeMaterial({
      name: 'Braided suspension cords',
      side: DoubleSide,
      forceSinglePass: true,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    }),
  );
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.sub(positionLocal);
  const across = normalize(cross(normalLocal, eye).add(vec3(0.00001, 0.00001, 0)));
  const projection = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y);
  const halfWidth = length(eye).mul(1.62).div(projection).max(uv().y);
  material.positionNode = positionLocal.add(across.mul(halfWidth).mul(uv().x));
  const edge = smoothstep(0.26, 1, uv().x.abs()).oneMinus();
  material.opacityNode = uv().y.div(halfWidth).sqrt().mul(1.19).clamp().mul(edge);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Cascaded suspension and steering lines';
  mesh.frustumCulled = false;

  const axis = new Vector3();
  const color = new Color();
  let offset = 0;
  let sealed = false;
  function cord(a: Vector3, b: Vector3, width: number, tint: number) {
    axis.subVectors(b, a).normalize();
    if (!sealed) color.setHex(tint);
    for (let i = 0; i < 4; i++) {
      const p = i < 2 ? a : b;
      positions.setXYZ(offset, p.x, p.y, p.z);
      axes.setXYZ(offset, axis.x, axis.y, axis.z);
      if (!sealed) {
        dye.setXYZ(offset, color.r, color.g, color.b);
        radius.setXY(offset, i % 2 ? 1 : -1, width * 0.5);
      }
      offset++;
    }
  }
  function finish() {
    if (!sealed) geometry.setDrawRange(0, offset * 1.5);
    offset = 0;
    sealed = true;
    positions.needsUpdate = axes.needsUpdate = true;
  }
  return { mesh, cord, finish };
}
