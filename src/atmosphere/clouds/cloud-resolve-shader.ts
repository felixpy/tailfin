import {
  abs,
  clamp,
  dot,
  exp,
  float,
  floor,
  Fn,
  getViewPosition,
  If,
  isBackgroundDepth,
  length,
  log2,
  luminance,
  max,
  min,
  mix,
  normalize,
  pow,
  screenUV,
  smoothstep,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type * as THREE from 'three/webgpu';
import { MAX_CLOUD_DIST, type AtmosphereUniforms } from '../atmosphere-uniforms';

const rgbToYCoCg = (c: THREE.Node<'vec3'>) =>
  vec3(
    dot(c, vec3(0.25, 0.5, 0.25)),
    dot(c, vec3(0.5, 0.0, -0.5)),
    dot(c, vec3(-0.25, 0.5, -0.25)),
  );

const ycocgToRGB = (c: THREE.Node<'vec3'>) =>
  vec3(c.x.add(c.y).sub(c.z), c.x.add(c.z), c.x.sub(c.y).sub(c.z));

const clipHistoryToAABB = Fn(
  ([history, boxMin, boxMax]: [THREE.Node<'vec3'>, THREE.Node<'vec3'>, THREE.Node<'vec3'>]) => {
    const center = boxMax.add(boxMin).mul(0.5);
    const extents = boxMax.sub(boxMin).mul(0.5).add(1e-6);
    const offset = history.sub(center);
    const unit = abs(offset.div(extents));
    const maxAxis = max(unit.x, max(unit.y, unit.z));
    return maxAxis.greaterThan(1.0).select(center.add(offset.div(maxAxis)), history);
  },
);

export function buildCloudResolveMaterial(
  resolveMaterial: THREE.NodeMaterial,
  sharedContext: THREE.NodeMaterial['contextNode'],
  u: AtmosphereUniforms,
  rawCloudTexNode: THREE.TextureNode,
  rawMetaTexNode: THREE.TextureNode,
  prevAccumTexNode: THREE.TextureNode,
  sceneDepthNode: THREE.Node<'float'>,
): void {
  // Collapse the two positive cubic weights into a hardware bilinear tap.
  // Retaining the negative side lobes prevents repeated reprojection from
  // smearing high-frequency wisps as the camera moves.
  const history = Fn(([uv]: [THREE.Node<'vec2'>]) => {
    const p = uv.mul(u.uResolveResolution);
    const corner = floor(p.sub(0.5)).add(0.5);
    const f = p.sub(corner).toConst();
    const w0 = f.mul(-0.5).mul(f.oneMinus()).mul(f.oneMinus());
    const w3 = f.mul(f).mul(-0.5).mul(f.oneMinus());
    const w12 = w0.add(w3).oneMinus().toConst();
    const w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5));
    const center = corner.add(w2.div(w12)).toConst();
    const sample = (xy: THREE.Node<'vec2'>) =>
      prevAccumTexNode.sample(xy.div(u.uResolveResolution)).level(float(0));
    const wc = w12.x.mul(w12.y);
    const neighbors = sample(vec2(corner.x.sub(1), center.y))
      .mul(w0.x.mul(w12.y))
      .add(sample(vec2(corner.x.add(2), center.y)).mul(w3.x.mul(w12.y)))
      .add(sample(vec2(center.x, corner.y.sub(1))).mul(w0.y.mul(w12.x)))
      .add(sample(vec2(center.x, corner.y.add(2))).mul(w3.y.mul(w12.x)));
    return max(vec4(0), sample(center).mul(wc).add(neighbors).div(w12.x.add(w12.y).sub(wc)));
  });

  const resolveFn = Fn(() => {
    const uvCoord = screenUV.toConst();
    const invRes = u.uCloudInvResolution.toConst();

    const rawPixel = uvCoord.mul(u.uCloudResolution).sub(u.uCloudSubpixel).toConst();
    const center = floor(rawPixel).add(0.5).toConst();
    const depth = float(sceneDepthNode).toConst();
    const sceneDist = isBackgroundDepth(depth)
      .select(float(MAX_CLOUD_DIST), length(getViewPosition(uvCoord, depth, u.uCamProjInv)))
      .toConst();
    const centerLogDist = log2(sceneDist.add(1)).toConst();
    const fgBypass = smoothstep(float(4.6), float(6.0), centerLogDist).toConst();
    const temporalReady = u.uHistoryValid.mul(float(1).sub(u.uMotionFactor.mul(0.6)));
    const sharpness = mix(float(1.39), float(2.88), temporalReady).toConst();

    const karisScale = (rgb: THREE.Node<'vec3'>) =>
      float(1.0).div(luminance(rgb).mul(0.35).add(1.0));
    const invKarisRGB = (scaled: THREE.Node<'vec3'>) =>
      scaled.div(max(float(0.05), float(1.0).sub(luminance(scaled).mul(0.35))));
    const m1 = vec3(0).toVar();
    const m2 = vec3(0).toVar();
    const minT = float(1).toVar();
    const maxT = float(0).toVar();
    const minLogD = centerLogDist.toVar();
    const maxLogD = centerLogDist.toVar();
    const spatialAccum = vec4(0).toVar();
    const spatialWeight = float(0).toVar();
    const hitKmAccum = float(0).toVar();
    const hitKmWeight = float(0).toVar();
    const validWeight = float(0).toVar();

    const offsets: readonly (readonly [number, number])[] = [
      [-1, -1],
      [0, -1],
      [1, -1],
      [-1, 0],
      [0, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ];

    for (const [ox, oy] of offsets) {
      const tapCenter = center.add(vec2(ox, oy)).toConst();
      const tapUV = tapCenter.mul(invRes).toConst();
      const tap = rawCloudTexNode.sample(tapUV).level(float(0)).toConst();
      const tapMeta = rawMetaTexNode.sample(tapUV).level(float(0)).toConst();
      const tapLogD = tapMeta.y;
      const diff = abs(centerLogDist.sub(tapLogD)).toConst();
      const depthSim = exp(diff.mul(-4.6)).toConst();
      const valid = smoothstep(float(0.3), float(1.3), diff).oneMinus().toConst();
      const offset = tapCenter.sub(rawPixel);
      const radiusSq = dot(offset, offset).toConst();
      const w = depthSim.mul(exp(sharpness.mul(radiusSq).negate()));
      spatialAccum.addAssign(tap.mul(w));
      spatialWeight.addAssign(w);
      const wHit = depthSim.div(radiusSq.add(0.54));
      hitKmAccum.addAssign(tapMeta.x.mul(wHit));
      hitKmWeight.addAssign(wHit);
      const tapY = rgbToYCoCg(tap.rgb.mul(karisScale(tap.rgb))).toConst();
      m1.addAssign(tapY.mul(valid));
      m2.addAssign(tapY.mul(tapY).mul(valid));
      validWeight.addAssign(valid);
      minT.assign(min(minT, valid.greaterThan(0.05).select(tap.a, float(1))));
      maxT.assign(max(maxT, valid.greaterThan(0.05).select(tap.a, float(0))));
      minLogD.assign(min(minLogD, tapLogD));
      maxLogD.assign(max(maxLogD, tapLogD));
    }

    const hitDistM = hitKmAccum
      .div(max(hitKmWeight, float(0.0001)))
      .mul(1000)
      .toConst();
    const count = max(validWeight, float(0.001)).toConst();
    const meanY = m1.div(count).toConst();
    const varY = max(vec3(0), m2.div(count).sub(meanY.mul(meanY))).toConst();
    const denoisedCurr = spatialWeight
      .greaterThan(0.00008)
      .select(spatialAccum.div(max(spatialWeight, float(0.00008))), vec4(0, 0, 0, 1))
      .toConst();

    const result = denoisedCurr.toVar();

    If(
      validWeight
        .greaterThan(0.85)
        .and(u.uHistoryValid.greaterThan(0.5))
        .and(fgBypass.greaterThan(0)),
      () => {
        const viewPosMid = getViewPosition(uvCoord, float(0.5), u.uCamProjInv).toConst();
        const rdView = normalize(viewPosMid).toConst();
        const rdWorld = normalize(u.uCamWorld.mul(vec4(rdView, float(0.0))).xyz).toConst();
        // Noise is evaluated at p + windOffset. The same parcel was upwind at
        // p + deltaOffset in the previous frame.
        const worldCloudPos = u.uCameraPos
          .add(rdWorld.mul(hitDistM))
          .add(vec3(u.uWindAdvectStep.x, float(0.0), u.uWindAdvectStep.y))
          .toConst();

        const prevClip = u.uPrevViewProj.mul(vec4(worldCloudPos, float(1.0))).toConst();
        const validClipW = prevClip.w.greaterThan(0.0001);
        const ndcXY = prevClip.xy.div(max(abs(prevClip.w), float(0.0001)));
        const prevUV = vec2(ndcXY.x.mul(0.5).add(0.5), float(0.5).sub(ndcXY.y.mul(0.5))).toConst();

        const inBounds = validClipW
          .and(prevUV.x.greaterThan(0.002))
          .and(prevUV.x.lessThan(0.998))
          .and(prevUV.y.greaterThan(0.002))
          .and(prevUV.y.lessThan(0.998));

        If(inBounds, () => {
          const stdY = pow(varY.add(1e-7), float(0.5)).toConst();

          const depthEdgeSpan = maxLogD.sub(minLogD).toConst();
          const nearEdgeMask = smoothstep(float(5.8), float(9.2), minLogD).oneMinus().toConst();
          const isFgDepthEdge = smoothstep(float(0.32), float(1.0), depthEdgeSpan)
            .mul(nearEdgeMask)
            .toConst();

          const flashRelax = clamp(
            max(u.uLightningIntensity, u.uStrobePulse.mul(u.uLocalInCloud)),
            float(0.0),
            float(1.0),
          );
          const gamma = mix(
            float(1.88),
            float(0.75),
            max(isFgDepthEdge, flashRelax.mul(0.55)),
          ).toConst();
          const boxMinY = meanY.sub(stdY.mul(gamma)).toConst();
          const boxMaxY = meanY.add(stdY.mul(gamma)).toConst();

          const prev = history(prevUV).toConst();
          const prevKS = karisScale(prev.rgb).toConst();
          const prevY = rgbToYCoCg(prev.rgb.mul(prevKS)).toConst();
          const clippedY = clipHistoryToAABB(prevY, boxMinY, boxMaxY).toConst();
          const clippedRGB = max(vec3(0.0), invKarisRGB(ycocgToRGB(clippedY))).toConst();
          const tSlack = float(0.015).mul(float(1.0).sub(isFgDepthEdge));
          const clippedT = clamp(
            prev.a,
            max(float(0.0), minT.sub(tSlack)),
            min(float(1.0), maxT.add(tSlack)),
          ).toConst();

          const imcLiveMotion = u.uLocalInCloud.mul(0.18);
          const pixelDelta = center.sub(rawPixel);
          const confidence = smoothstep(float(0.02), float(0.42), dot(pixelDelta, pixelDelta));
          const baseAlpha = mix(
            confidence.mul(0.075).add(0.858),
            float(0.72),
            max(u.uMotionFactor, imcLiveMotion),
          );
          const edgeAlpha = baseAlpha.mul(mix(float(1.0), float(0.26), isFgDepthEdge));
          const temporalAlpha = edgeAlpha
            .mul(fgBypass)
            .mul(flashRelax.mul(0.41).oneMinus())
            .toConst();

          result.assign(
            vec4(
              mix(denoisedCurr.rgb, clippedRGB, temporalAlpha),
              mix(denoisedCurr.a, clippedT, temporalAlpha),
            ),
          );
        });
      },
    );

    return result;
  });

  resolveMaterial.contextNode = sharedContext;
  resolveMaterial.fragmentNode = resolveFn();
  resolveMaterial.needsUpdate = true;
}
