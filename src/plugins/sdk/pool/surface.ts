import { planarReflection } from '@engine/three/planar-reflection';
import {
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Vector3,
  CustomBlending,
  OneFactor,
  ZeroFactor,
  OneMinusSrcAlphaFactor,
  Matrix3,
} from 'three/webgpu';
import { poolPrecision } from './precision';
import { bindFloorRipples } from './shell-bed';
import { waveField } from './ripples';
import { entryWater } from './entry-water';
import {
  abs,
  exp,
  float,
  Fn,
  If,
  min,
  mix,
  positionLocal,
  screenUV,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  viewportSharedTexture,
} from 'three/tsl';
import { aperture, clubOpening } from './shell-caustic';
import { windowTop } from './shell-dimensions';
import { orbitalKey } from './irradiance-sources';
import { waterPaths } from './optics';
import { nearOptics } from './near-optics';
import { floatContact, type SurfaceGear } from './float-contact';
import { laminateResponse } from './shell-laminate';
import { portDistance, crossingRange } from './lens-port';
import { wetDeck } from './wet-deck';
import { laneOptics } from './lane-optics';
import { apertureOptics } from './aperture-optics';
import { practicalReturn, windowReturn, sunGlitter } from './surface-light';
import { lampVolume } from './shell-lamp-volume';
import type { VehicleContext } from '../index';

import { waterDatum as waterLevel } from './pool-entry';
export { waterLevel };
const normalTransmission = 1 - laminateResponse(0).reflected;

export function createSurface(ctx: VehicleContext, shaft = false, gear?: SurfaceGear) {
  const { bag } = ctx;
  const material = bag.track(
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: ZeroFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    }),
  );
  material.contextNode = poolPrecision();
  material.forceSinglePass = true;
  const sheet = new PlaneGeometry(7.605, 15.005, 118, 208);
  const deck = shaft ? undefined : wetDeck(ctx, sheet, waterLevel);
  const geometry = bag.track(deck?.geometry ?? sheet);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Infinity basin · surface';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, waterLevel, -1.5);
  mesh.renderOrder = 2;
  const entry = entryWater(ctx);
  const { clock, wake, previous } = entry;
  const lens = uniform(new Vector3(0, 100, 0));
  const swimmer = uniform(new Vector3(0, 0, 100));
  if (!shaft) bindFloorRipples(ctx, clock, wake);
  const plane = new Matrix3();
  const sunlight = uniform(new Vector3());
  const orbital = ctx.id === 'selene';
  const inside = uniform(0);
  const daylight = orbital ? float(1) : sunlight.z.smoothstep(-0.156, 0.326);
  const bottom = shaft ? 1.478 : orbital ? 5.378 : 1.378;
  const p = vec2(positionLocal.x, positionLocal.y.negate().sub(1.5));
  const ripples = waveField(p, clock, wake, previous);
  const displaced = deck ? mix(entry.concentrate(p), p, deck.onDeck) : p;
  const shift = displaced.sub(p);
  const deflection = deck ? deck.onDeck.oneMinus().mul(entry.level(displaced)) : ripples.altitude;
  const clearance = vec3(displaced.x, 0, displaced.y).sub(lens).length().smoothstep(0.072, 0.245);
  material.positionNode = positionLocal.add(
    vec3(shift.x, shift.y.negate(), deflection.mul(clearance)),
  );
  const edge = min(abs(p.x).sub(3.8).abs(), abs(p.y.add(1.5)).sub(7.5).abs());
  const film = smoothstep(float(0), float(0.024), edge).oneMinus();
  const ridge = vec2(
    p.x.sign().mul(abs(p.x).sub(3.8).abs().mul(-97).exp()),
    p.y
      .add(1.5)
      .sign()
      .mul(abs(p.y.add(1.5)).sub(7.5).abs().mul(-97).exp()),
  );
  const gap = positionLocal.xy.abs().sub(vec2(3.8, 7.5)).abs();
  const filmContact = gear?.length ? floatContact(gear, clock, inside) : undefined;
  const slope = ripples.slope
    .add(deck ? entry.pressure(p).xy : vec2(0))
    .mul(orbital || shaft ? 0.92 : 1)
    .mul(gap.smoothstep(0, 0.065))
    .add(ridge.mul(0.16))
    .add(filmContact?.xy ?? vec2(0))
    .toConst();
  const paths = waterPaths(slope, inside, bottom, orbital ? 14.5 : 6.824, shaft, deck?.lift);
  const mirror = bag.track(
    planarReflection({ resolutionScale: 0.82, bounces: false, generateMipmaps: true }),
  );
  mesh.add(mirror.target);
  deck?.setup(mesh, mirror.target);
  mirror.uvNode = deck ? mix(paths.reflection, screenUV.flipX(), deck.onDeck) : paths.reflection;
  if (deck) mirror.biasNode = deck.bias.sub(deck.onDeck.oneMinus().mul(0.91));
  const aperturePath =
    deck && !orbital
      ? apertureOptics(ctx, paths, bottom, inside.oneMinus().mul(deck.onDeck.oneMinus()), daylight)
      : undefined;
  const beyond = aperturePath?.sample ?? paths.refracted;
  const sampleUV = deck ? mix(beyond, screenUV, deck.onDeck) : beyond;
  const lane =
    deck && !orbital ? laneOptics(ctx, paths, sampleUV, deck.onDeck, mirror.rgb) : undefined;
  const capture = lane?.capture ?? viewportSharedTexture(sampleUV);
  const foreground = deck
    ? nearOptics(
        paths,
        sampleUV,
        inside.add(deck.onDeck),
        swimmer,
        orbital,
        capture.value,
        filmContact?.w,
      )
    : undefined;
  const raw = lane?.through ?? capture;
  const through = foreground?.resolve(raw) ?? raw;
  const cover = foreground?.cover ?? float(0);
  const bed = lane && aperturePath?.resolve({ ...lane, through }, cover);
  const path = mix(
    foreground?.path ?? paths.path,
    lane?.path ?? paths.path,
    lane?.cover ?? float(0),
  );
  const absorption = orbital || shaft ? vec3(-0.283, -0.105, -0.072) : vec3(-0.536, -0.172, -0.111);
  const transmission = exp(absorption.mul(path));
  const scatter = (orbital || shaft ? vec3(0.007, 0.102, 0.147) : vec3(0.009, 0.287, 0.367))
    .mul(path.mul(-0.063).exp())
    .mul(daylight.mul(0.78).add(0.22));
  const submergedLight = mix(scatter, bed?.color ?? through.rgb, transmission);
  const returned = mix(scatter, mirror.rgb, transmission.pow2().mul(paths.roomReturn));
  const hidden = paths.hidden
    .mul(cover.oneMinus())
    .mul((lane?.cover ?? float(0)).oneMinus())
    .mul((bed?.frame ?? float(0)).oneMinus());
  const lamp = deck
    ? Fn(() => {
        const light = vec3(0).toVar();
        If(inside.add(deck.onDeck).lessThan(0.5), () => {
          const axis = vec3(1, 1, -1);
          light.assign(lampVolume(positionLocal.xzy.mul(axis), paths.passed.xzy.mul(axis), path));
        });
        return light;
      })()
    : vec3(0);
  const beneath = mix(submergedLight, returned, hidden).add(
    orbital || shaft ? lamp : lamp.mul(1.92),
  );
  const toWindow = orbital ? paths.reflected.y : paths.reflected.x.negate();
  const run = (orbital ? float(8.32).sub(positionLocal.y) : positionLocal.x.add(7.16)).div(
    toWindow.max(0.001),
  );
  const hit = paths.reflected.mul(run).add(positionLocal);
  const sky = orbital
    ? aperture(hit.x, hit.z.add(waterLevel), windowTop(14.5))
        .smoothstep(-0.038, 0.05)
        .mul(toWindow.smoothstep(0.01, 0.14))
    : clubOpening(
        positionLocal.xzy.mul(vec3(1, 1, -1)).add(vec3(0, waterLevel, -1.5)),
        paths.reflected.xzy.mul(vec3(1, 1, -1)),
      ).clearance.smoothstep(-0.031, 0.041);
  const glint = paths.reflected.sub(sunlight).length().toConst();
  const core = sunGlitter(glint);
  const lobe = exp(glint.mul(glint).mul(-256)).mul(0.81);
  const brilliance = core
    .add(lobe)
    .mul(sky)
    .mul(inside.oneMinus())
    .mul(smoothstep(float(0), float(0.065), sunlight.z));
  const room = lane?.reflection ?? mirror.rgb;
  const exposed = inside
    .oneMinus()
    .mul((deck?.onDeck ?? float(0)).oneMinus())
    .mul((lane?.returned ?? float(0)).oneMinus());
  const outside = windowReturn(room, sky, glint, daylight, orbital);
  const lit = practicalReturn(outside, paths.reflected, sky, orbital);
  const specular = mix(room, lit, exposed).add(vec3(1, 0.868, 0.657).mul(brilliance));
  const lip = paths.rim.mul(exposed);
  const stone = Fn(() => {
    const result = vec3(0).toVar();
    If(lip.greaterThan(0), () => {
      result.assign(texture(capture.value, paths.rimUv).level(float(0)).rgb);
    });
    return result;
  })();
  const reflection = orbital || shaft ? paths.reflectance : paths.reflectance.mul(0.963).add(0.037);
  const occ = filmContact?.z.oneMinus() ?? float(1);
  const water = mix(beneath, mix(specular, stone, lip), reflection)
    .add(film.mul(0.009))
    .mul(occ);
  const side = deck
    ? Fn(() => {
        const own = float(1).toVar();
        If(lens.y.abs().lessThan(crossingRange).and(deck.onDeck.lessThan(0.5)), () => {
          const ray = paths.eye.xzy.mul(vec3(-1, -1, 1));
          const h = portDistance(lens.add(vec3(0, 0, 1.5)), ray, clock);
          own.assign(h.mul(inside.mul(-2).add(1)).smoothstep(-0.0015, 0.0015));
        });
        return own;
      })().toConst()
    : float(1);
  const direct = deck
    ? Fn(() => {
        const color = vec3(water).toVar();
        If(side.lessThan(1), () => {
          const view = texture(capture.value, screenUV).level(float(0));
          color.assign(mix(view.rgb, water, side));
        });
        return color;
      })()
    : water;
  material.colorNode = deck
    ? mix(direct, deck.coat(through.rgb, mirror.rgb, paths.eye.z), deck.onDeck)
    : water;
  const clear = orbital || shaft ? transmission.g : transmission.r;
  const mask = reflection.oneMinus().mul(clear).mul(hidden.oneMinus());
  const pane = through.a
    .smoothstep(0.005, 0.42)
    .mul(through.a.smoothstep(normalTransmission, 1).oneMinus());
  const cloud =
    orbital || shaft
      ? float(1)
      : mix(paths.cloud.mul(pane).mul(bed?.cloud ?? float(1)), float(1), inside);
  const unobstructed = cover.max(lane?.cover ?? float(0)).oneMinus();
  const opacity = mask.mul(cloud).mul(unobstructed).mul(occ).oneMinus();
  material.opacityNode = deck ? deck.opacity(opacity.mul(side), paths.eye.z) : opacity;
  return {
    mesh,
    trace: deck?.trace,
    disturb(x: number, z: number) {
      previous.value.copy(wake.value);
      wake.value.set(x, z, 0);
    },
    animate(dt: number, submerged: boolean, eye?: Vector3, focus?: Vector3) {
      if (eye) lens.value.set(eye.x, eye.y - waterLevel, eye.z);
      if (focus) swimmer.value.set(focus.x, -focus.z - 1.5, focus.y - waterLevel);
      else swimmer.value.set(0, 0, 100);
      clock.value += dt;
      wake.value.z = Math.min(90, wake.value.z + dt);
      previous.value.z = Math.min(90, previous.value.z + dt);
      mesh.updateWorldMatrix(true, false);
      if (orbital) sunlight.value.set(orbitalKey[0], -orbitalKey[2], orbitalKey[1]).normalize();
      else {
        const el = (ctx.lighting.sunElevation * Math.PI) / 180;
        const az = (ctx.lighting.sunAzimuth * Math.PI) / 180;
        plane.setFromMatrix4(mesh.matrixWorld).transpose();
        sunlight.value
          .set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az))
          .applyMatrix3(plane)
          .normalize();
      }
      mirror.target.rotation.x = submerged ? Math.PI : 0;
      inside.value = submerged ? 1 : 0;
    },
  };
}
