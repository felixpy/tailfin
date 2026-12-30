import { Break, float, Fn, If, Loop, mix, screenSize, texture, vec3, vec4 } from 'three/tsl';
import type { DataTexture, Node } from 'three/webgpu';
import type { AerialPerspectiveApplyFn, CloudShadowSampleFn } from '@/contracts';
import {
  BASE_COLOR_SIZE,
  BASE_DEM_SIZE,
  DETAIL_COLOR_SIZE,
  DETAIL_DEM_SIZE,
  MID_COLOR_SIZE,
  MID_DEM_SIZE,
} from '../world-constants';
import type { TerrainImagery } from './terrain-imagery';

type V = Node<'vec3'>;
type F = Node<'float'>;
type UV = Node<'vec2'>;

interface Ground extends TerrainImagery {
  applyAerialPerspective: AerialPerspectiveApplyFn;
  sampleCloudShadow: CloudShadowSampleFn;
  baseDemTex: DataTexture;
  midDemTex: DataTexture;
  detailDemTex: DataTexture;
}

export function terrainRefraction(ground: Ground, at: V, ray: V) {
  const { uniforms: u, samplers } = ground;
  const bounds = [u.uBaseBounds, u.uMidBounds, u.uDetailBounds] as const;
  const maps = [ground.baseDemTex, ground.midDemTex, ground.detailDemTex] as const;
  const scales = [BASE_DEM_SIZE, MID_DEM_SIZE, DETAIL_DEM_SIZE] as const;
  const uv = (xz: UV, layer: 0 | 1 | 2) => xz.sub(bounds[layer].xy).mul(bounds[layer].z);
  const sample = (xz: UV, layer: 0 | 1 | 2) => {
    const size = scales[layer];
    const coord = uv(xz, layer)
      .mul((size - 1) / size)
      .add(0.5 / size);
    return texture(maps[layer], coord).level(float(0));
  };
  const elevation = Fn(([xz]: [UV]) => {
    const h = float(0).toVar();
    const covers = (layer: 1 | 2) => {
      const offset = uv(xz, layer).sub(0.5).abs();
      return offset.x.max(offset.y).lessThan(0.426).and(bounds[layer].w.greaterThan(0.5));
    };
    If(covers(2), () => {
      h.assign(sample(xz, 2).x);
    })
      .ElseIf(covers(1), () => {
        h.assign(sample(xz, 1).x);
      })
      .Else(() => {
        h.assign(sample(xz, 0).x);
      });
    return h.max(0);
  });
  return Fn(() => {
    const curvature = ray.xz.dot(ray.xz).div(2 * 6371000);
    const fall = ray.y.negate().max(0.0001);
    const lower = at.y.max(1);
    const horizon = fall.pow2().sub(curvature.mul(lower).mul(4));
    const extent = lower
      .mul(2)
      .div(fall.add(horizon.max(0).sqrt()))
      .add(2)
      .min(118000);
    const gap = (run: F) =>
      at.y
        .add(ray.y.mul(run))
        .add(curvature.mul(run.pow2()))
        .sub(elevation(at.xz.add(ray.xz.mul(run))));
    const near = float(0).toVar();
    const far = extent.toVar();
    const above = lower.toVar();
    const below = float(0).toVar();
    Loop(9, ({ i }) => {
      const distance = extent.mul(float(i).add(1).div(9)).toVar();
      const delta = gap(distance).toVar();
      below.assign(delta);
      If(delta.lessThanEqual(0), () => {
        far.assign(distance);
        Break();
      });
      near.assign(distance);
      above.assign(delta);
    });
    const fraction = () => above.div(above.sub(below).max(0.0001)).clamp();
    Loop(5, () => {
      const test = mix(near, far, fraction().clamp(0.16, 0.84)).toVar();
      const delta = gap(test).toVar();
      If(delta.greaterThan(0), () => {
        near.assign(test);
        above.assign(delta);
      }).Else(() => {
        far.assign(test);
        below.assign(delta);
      });
    });
    const distance = mix(near, far, fraction()).toVar();
    const hit = at.add(ray.mul(distance)).toVar();
    const xz = hit.xz;
    const middle = samplers.computeMidWeightTSL(xz);
    const close = samplers.computeDetailWeightTSL(xz);
    const dem = mix(mix(sample(xz, 0), sample(xz, 1), middle), sample(xz, 2), close).toVar();
    const normal = vec3(dem.y, dem.yz.dot(dem.yz).oneMinus().max(0.02).sqrt(), dem.z).normalize();
    const footprint = distance.mul(2).div(screenSize.y.mul(fall.max(0.17)));
    const images = [ground.baseColorTex, ground.midColorTex, ground.detailColorTex] as const;
    const widths = [BASE_COLOR_SIZE, MID_COLOR_SIZE, DETAIL_COLOR_SIZE] as const;
    const pixel = (index: 0 | 1 | 2) => {
      const mip = footprint.mul(bounds[index].z).mul(widths[index]).max(1).log2();
      return texture(images[index], uv(xz, index).clamp()).level(mip).rgb;
    };
    const albedo = mix(mix(pixel(0), pixel(1), middle), pixel(2), close).toVar();
    const luma = albedo.dot(vec3(0.2126, 0.7152, 0.0722));
    const snow = luma.smoothstep(0.24, 0.52).mul(dem.x.smoothstep(820, 1520));
    const shadow = ground.sampleCloudShadow(xz, dem.x.max(0));
    const noon = u.uSunDir.y.smoothstep(0.3, 0.85);
    const direct = u.uSunColor
      .mul(normal.dot(u.uSunDir).max(0))
      .mul(shadow)
      .mul(noon.mul(-0.34).add(1.16));
    const fill = mix(u.uSkyColor, u.uHorizonColor, 0.23)
      .mul(normal.y.mul(0.49).add(0.51))
      .mul(snow.mul(0.51).add(0.8));
    const land = albedo.mul(direct).add(mix(albedo, albedo.sqrt().mul(0.61), 0.27).mul(fill));
    const ocean = mix(
      vec3(0.007, 0.054, 0.086).mul(u.uSkyColor),
      u.uHorizonColor,
      fall.oneMinus().pow(5),
    );
    const inland = dem.x.smoothstep(-1, 1);
    const surface = mix(ocean, land, inland);
    const color = ground.applyAerialPerspective(surface, hit);
    const inAtlas = uv(xz, 0).sub(0.5).abs();
    const confidence = inAtlas.x
      .max(inAtlas.y)
      .smoothstep(0.41, 0.5)
      .oneMinus()
      .mul(u.uBaseBounds.w)
      .mul(mix(u.uWaterVisible, u.uLandVisible, inland))
      .mul(below.smoothstep(0, 50).oneMinus())
      .mul(ray.y.negate().smoothstep(0, 0.02));
    return vec4(color, confidence);
  })();
}
