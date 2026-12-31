import { NEARBY_DATUM } from './city-geometry';
import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  color,
  dot,
  float,
  floor,
  Fn,
  fract,
  fwidth,
  max,
  mix,
  mod,
  normalGeometry,
  normalWorld,
  normalize,
  positionGeometry,
  positionWorld,
  pow,
  reflect,
  round,
  smoothstep,
  texture,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import type { AerialPerspectiveApplyFn, CloudShadowSampleFn } from '@/contracts';
import { DETAIL_COLOR_SIZE } from '../world-constants';
import { MANSARD } from './roof-profiles';
import { windowReveals } from './window-reveals';
import type { CityShadows } from './city-shadows';
import type { TerrainImagery } from '../terrain/terrain-imagery';
import { hash21TSL, vnoise2TSL } from '../terrain/terrain-geometry';

export interface CityLighting extends TerrainImagery {
  applyAerialPerspective: AerialPerspectiveApplyFn;
  sampleCloudShadow: CloudShadowSampleFn;
}

export function createCityMaterial(params: CityLighting, shadows: CityShadows) {
  const u = params.uniforms;
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  material.positionNode = shadows.position;
  material.colorNode = Fn(() => {
    const wp = positionWorld;
    const view = normalize(cameraPosition.sub(wp));
    const site = varying(attribute('aSite', 'vec4')).setInterpolation('flat', 'first');
    const custom = site.w.greaterThan(1);
    const faceNormal = varying(normalGeometry).setInterpolation('flat', 'first');
    const normal = normalize(custom.select(normalWorld, faceNormal)).toConst();
    const tagged = site.w.lessThan(0);
    const datum = site.z.greaterThan(NEARBY_DATUM).select(site.z.sub(NEARBY_DATUM), site.z);
    const equipment = tagged.and(positionGeometry.y.greaterThan(datum.add(0.13)));
    const rgb = tagged.select(site.w.negate().sub(1), site.w);
    const paint = mod(floor(round(rgb).div(vec3(65536, 256, 1))), vec3(256))
      .div(255)
      .toVar();
    const accented = site.z.lessThan(-1.5);
    const patina = pow(paint, vec3(2.2))
      .mul(accented.select(float(0.38), float(1)))
      .mul(vnoise2TSL(positionGeometry.xz.mul(0.24)).mul(0.29).add(0.86));
    const seed = custom
      .select(float(0.273), tagged.select(hash21TSL(floor(site.xy)), fract(site.w)))
      .toVar();
    const height = max(datum, float(1));
    const roof = custom.select(
      max(float(0), normal.y),
      smoothstep(float(0.01), float(0.16), normal.y),
    );
    const relative = clamp(positionGeometry.y.div(height), float(0), float(1));
    const glazing = custom.select(
      smoothstep(float(0.025), float(0.21), paint.b.sub(paint.r)),
      max(
        smoothstep(float(18), float(126), height)
          .mul(seed.mul(0.55).add(0.43))
          .mul(tagged.select(float(0.77), float(1))),
        tagged.select(
          smoothstep(float(0.04), float(0.22), paint.b.sub(paint.r)).mul(0.8),
          float(0),
        ),
      ),
    );
    const blocks = fract(seed.mul(719.63));
    const masonry = mix(color('#624637'), color('#e9d5b4'), blocks);
    const concrete = mix(masonry, color('#aaa598'), fract(seed.mul(5.9)));
    const stone = tagged.select(mix(concrete, patina, float(0.79)), concrete);
    const glass = mix(color('#101e24'), color('#638297'), fract(seed.mul(2.52)));
    const coord = vec2(
      dot(positionGeometry.xz.sub(site.xy), vec2(normal.z, normal.x.negate())),
      positionGeometry.y,
    );
    const ordinary = custom.not().and(equipment.not());
    const normalY = MANSARD.setback / Math.hypot(MANSARD.rise, MANSARD.setback);
    const rooflight = ordinary
      .and(abs(normal.y.sub(normalY)).lessThan(0.001))
      .and(height.greaterThan(16))
      .and(height.lessThanEqual(30))
      .and(fract(seed.mul(13.79)).lessThan(0.74))
      .toConst();
    const attic = rooflight.select(float(1), float(0)).toConst();
    const fenestration = max(roof.oneMinus(), attic);
    const windows = windowReveals(
      ordinary.and(roof.lessThan(0.01)).or(rooflight),
      attic,
      coord,
      normal,
      view,
      u.uSunDir,
      height,
      seed,
      glazing,
    );
    const cadence = fract(seed.mul(83.51));
    const moduleWidth = mix(float(3.5), float(6.85), cadence);
    const floorHeight = mix(float(3.18), float(4.46), fract(seed.mul(19.83)));
    const rooms = coord
      .div(vec2(moduleWidth, floorHeight))
      .add(vec2(seed.mul(29), 0))
      .toVar();
    const facade = vnoise2TSL(coord.mul(vec2(0.13, 0.036)).add(seed.mul(21)));
    const lampGrid = hash21TSL(floor(rooms));
    const cover = fwidth(rooms).toVar();
    const visibility = smoothstep(float(0.6), float(2.5), max(cover.x, cover.y)).oneMinus().toVar();
    const bevel = abs(fract(rooms).sub(0.5));
    const trim = smoothstep(float(0.33), float(0.47), max(bevel.x, bevel.y));
    const apron = smoothstep(float(0.235), float(0.38), bevel.y);
    const frame = mix(max(trim, apron), trim, glazing);
    const blind = mix(float(0.17), float(0.61), lampGrid);
    const panes = mix(blind, float(1.28), frame);
    const light = mix(float(0.77), panes, visibility);
    const transfer = windows.transfer.mul(cadence);
    const crown = height.sub(positionGeometry.y);
    const coping = smoothstep(float(0.14), float(0.39), crown);
    const base = smoothstep(float(0.0), float(3.2), positionGeometry.y);
    const masonryFace = mix(stone, glass, glazing.mul(0.65)).mul(windows.seal);
    const glazingFace = mix(color('#243640'), glass, float(0.48)).mul(windows.illumination);
    const albedo = mix(masonryFace, glazingFace, windows.glass)
      .mul(facade.mul(0.22).add(0.89))
      .mul(transfer.mul(-0.42).add(1))
      .mul(base.mul(0.46).add(0.54))
      .mul(coping.mul(-0.17).add(1.17));
    const midUV = wp.xz.sub(u.uMidBounds.xy).mul(u.uMidBounds.z);
    const nearUV = wp.xz.sub(u.uDetailBounds.xy).mul(u.uDetailBounds.z);
    const footprint = fwidth(nearUV).toVar();
    const detailLevel = max(footprint.x, footprint.y).mul(DETAIL_COLOR_SIZE).max(1.32).log2();
    const photo = mix(
      texture(params.midColorTex, midUV).level(float(0)).rgb,
      texture(params.detailColorTex, nearUV).level(detailLevel).rgb,
      params.samplers.computeDetailWeightTSL(wp.xz),
    );
    const parapet = vnoise2TSL(positionGeometry.xz.mul(0.11).add(seed.mul(34)));
    const membrane = mix(color('#686663'), color('#c1bfb5'), fract(seed.mul(54.9)));
    const roofTone = mix(stone, membrane, float(0.75)).mul(parapet.mul(0.68).add(0.66));
    const slate = mix(
      color('#525e66'),
      color('#934d35'),
      smoothstep(float(0.01), float(0.16), photo.r.sub(photo.g)),
    );
    const pitched = smoothstep(float(0.09), float(0.28), normal.y).mul(
      smoothstep(float(0.975), float(0.999), normal.y).oneMinus(),
    );
    const seamCoord = coord.x.mul(1.67);
    const seamWidth = fwidth(seamCoord).toVar();
    const seam = smoothstep(
      float(0.017),
      float(0.045).add(seamWidth),
      abs(fract(seamCoord).sub(0.5)),
    )
      .oneMinus()
      .mul(smoothstep(float(0.05), float(0.36), seamWidth).oneMinus());
    const metal = slate.mul(seam.mul(-0.32).add(1)).mul(parapet.mul(0.28).add(0.86));
    const sheet = mix(photo, mix(roofTone, metal, pitched), glazing.mul(0.17).add(0.57));
    const roofGlass = windows.glass.mul(attic);
    const top = mix(sheet.mul(mix(float(1), windows.seal, attic)), glazingFace, roofGlass);
    const curtain = patina.mul(mix(float(1), light.mul(facade.mul(0.55).add(0.7)), glazing));
    const vents = positionGeometry.y.mul(9.6);
    const ventWidth = fwidth(vents).toVar();
    const vent = smoothstep(float(0.08), float(0.25).add(ventWidth), abs(fract(vents).sub(0.5)))
      .oneMinus()
      .mul(smoothstep(float(0.18), float(0.83), ventWidth).oneMinus())
      .mul(roof.oneMinus());
    const plant = patina
      .mul(vent.mul(-0.57).add(0.81))
      .mul(smoothstep(float(0.1), float(0.68), positionGeometry.y.sub(height)).mul(0.28).add(0.72));
    const face = custom.select(curtain, equipment.select(plant, mix(albedo, top, roof))).toVar();
    const sun = clamp(params.sampleCloudShadow(wp.xz, wp.y), float(0.2), float(1)).mul(
      shadows.building(wp, normal),
    );
    const direct = max(dot(normal, u.uSunDir), float(0)).mul(sun);
    const bounce = custom.select(
      mix(
        float(0.85),
        smoothstep(float(-125), float(795), positionGeometry.y).mul(0.73).add(0.32),
        glazing,
      ),
      mix(float(0.21), float(0.96), relative),
    );
    const sky = mix(u.uHorizonColor, u.uSkyColor, float(0.61))
      .mul(bounce)
      .mul(roof.mul(0.36).add(0.5));
    const lit = face.mul(sky.add(u.uSunColor.mul(direct))).toVar();
    const pane = reflect(view.negate(), normal);
    const alignment = max(float(0), dot(pane, u.uSunDir));
    const glint = pow(alignment, float(156)).mul(sun).mul(1.5);
    const fringe = pow(abs(dot(normal, view)).oneMinus(), float(4));
    const streets = wp.xz.add(
      pane.xz.mul(
        clamp(positionGeometry.y.div(max(float(0.12), pane.y.negate())), float(3), float(380)),
      ),
    );
    const roadUV = streets.sub(u.uDetailBounds.xy).mul(u.uDetailBounds.z);
    const road = texture(params.detailColorTex, roadUV).level(float(1.6)).rgb;
    const streetLight = mix(
      mix(stone, glass, float(0.68)),
      road,
      params.samplers.computeDetailWeightTSL(streets).mul(0.81),
    );
    const urban = streetLight.mul(sky.add(u.uSunColor.mul(0.27))).mul(1.41);
    const reflected = mix(
      urban,
      mix(u.uHorizonColor, u.uSkyColor, max(pane.y, float(0))),
      smoothstep(float(-0.72), float(-0.03), pane.y).mul(0.53).add(0.065),
    )
      .mul(fringe.mul(0.38).add(0.19))
      .mul(bounce);
    lit.addAssign(
      reflected
        .add(u.uSunColor.mul(glint))
        .mul(
          equipment.select(
            float(0),
            custom.select(
              glazing.mul(mix(float(0.74), frame.mul(0.82).oneMinus(), visibility)),
              windows.glass.mul(glazing.mul(0.58).add(0.56)),
            ),
          ),
        )
        .mul(fenestration)
        .mul(facade.mul(0.63).add(0.66)),
    );
    const sheetSpecular = pow(alignment, float(41))
      .mul(0.24)
      .mul(sun)
      .mul(pitched)
      .mul(roofGlass.oneMinus())
      .mul(custom.select(float(0), float(1)));
    lit.addAssign(u.uSunColor.mul(sheetSpecular));
    const dusk = smoothstep(float(-0.126), float(0.03), u.uSunDir.y).oneMinus();
    const brightness = mix(
      facade.mul(0.19),
      smoothstep(float(0.63), float(0.99), lampGrid).mul(0.54).add(0.016),
      visibility,
    );
    const lamps = mix(vec3(1, 0.56, 0.26), vec3(0.71, 0.85, 1), blocks)
      .mul(custom.select(brightness, windows.lamps))
      .mul(fenestration)
      .mul(bounce);
    const interior = equipment.select(
      vec3(0),
      lamps.mul(custom.select(mix(float(0.91), frame.mul(0.72).oneMinus(), visibility), float(1))),
    );
    const flood = accented.select(float(3.2), float(0.095));
    lit.addAssign(custom.select(patina.mul(flood).add(interior.mul(glazing)), interior).mul(dusk));
    lit.addAssign(face.mul(u.uLightningFlash).mul(0.34));
    return params.applyAerialPerspective(lit, wp);
  })();
  return material;
}
