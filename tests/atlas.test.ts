import { describe, expect, it } from 'vitest';
import {
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PerspectiveCamera,
  Quaternion,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { resolveCamera } from '@/config/camera-profiles';
import { flightEnvelope } from '@/config/flight-envelope';
import { DEFAULT_AIRCRAFT, FLEET } from '@/config/fleet.catalog';
import { GLOBAL_LANDMARKS } from '@/navigation';
import { approachPoint, atlasConditions, overflight } from '@/navigation/overflight';
import { defocus } from '@/camera/depth-of-field';
import { createCameraRig, type CameraRigUpdateInput } from '@/camera/camera-rig';
import { createGlobalGeoTransform, worldToGeo } from '@/world/geo-math';
import { encodeShoreDistance, SHORE_OFFSET } from '@/world/streaming/surface-tiles';
import { cityProjection, cityWindow } from '@/world/city/city-tiles';
import { SITE_BUILDERS } from '@/world/landmarks/landmark-models';
import { BRIDGES, gateSection, SITES, sitesNear } from '@/world/landmarks/landmark-sites';
import { CITY_STRIDE } from '@/world/city/city-geometry';

import {
  destinationArt,
  FEATURED_IDS,
  hasFlightImage,
  previewRank,
} from '@/navigation/flight-previews';
import { continentOf, CONTINENTS, OCEANS } from '@/navigation/world-tours.catalog';
import { facadeStyle, roofSpace } from '@/world/city/roof-detail';
import { midwayBasin } from '@/world/landmarks/hydrothermal';
import { detailProfile, tileLayout } from '@/world/streaming/tile-layout';

describe('Atlas previews', () => {
  it('ranks featured locations across all continents and oceans', () => {
    const places = GLOBAL_LANDMARKS.filter((place) => hasFlightImage(place.id)).toSorted(
      (a, b) => previewRank(a.id) - previewRank(b.id),
    );
    expect(places.map((place) => place.id)).toEqual(FEATURED_IDS);
    expect(new Set(places.map(continentOf))).toEqual(new Set(Object.keys(CONTINENTS)));
    for (const ocean of OCEANS)
      expect(
        places.some((place) => place.ocean === ocean),
        ocean,
      ).toBe(true);
    expect(previewRank('custom-coordinate')).toBeGreaterThan(previewRank(places.at(-1)!.id));
  });
  it('uses the catalog continent for previews and falls back to satellite imagery for searches', () => {
    expect(destinationArt('oahu-diamond-head')).toBe('atlas/oceania/oahu-diamond-head');
    expect(destinationArt('yellowstone-spring')).toBe('atlas/north-america/yellowstone-spring');
    const unfeatured = GLOBAL_LANDMARKS.filter(({ id }) => !hasFlightImage(id));
    for (const { id } of unfeatured) expect(destinationArt(id), id).toBeUndefined();
    expect(destinationArt('custom-coordinate')).toBeUndefined();
  });
  it('keeps the spring centred across different terrain origins and resolves its narrow footprint', () => {
    for (const origin of [
      { lat: 44.5, lon: -110.85 },
      { lat: 44.55, lon: -110.92 },
    ]) {
      const geo = createGlobalGeoTransform(origin.lat, origin.lon);
      const center = midwayBasin(origin);
      const point = worldToGeo(geo, center.x, center.y);
      expect(point.lat).toBeCloseTo(44.525075, 6);
      expect(point.lon).toBeCloseTo(-110.83818, 6);
      const macro = detailProfile(4000, 350);
      expect(tileLayout(geo, macro).detailColor).toBe(19);
      expect(macro.bias).toBe(0);
      expect(detailProfile(4000).zoom).toBeLessThan(macro.zoom);
      expect(tileLayout(createGlobalGeoTransform(79, 13), macro).detailColor).toBeLessThan(19);
    }
  });
});

function rigFlight(
  profile: CameraRigUpdateInput['profile'] = FLEET[DEFAULT_AIRCRAFT].camera,
  range = 7200,
) {
  const camera = new PerspectiveCamera(45, 1.72, 0.1, 200000);
  const rig = createCameraRig(profile);
  const inputs: CameraRigUpdateInput = {
    profile,
    camera,
    cameraMode: 'survey',
    dt: 1 / 60,
    elapsed: 0,
    turbScale: 0,
    inCloud: 0,
    aircraftPosition: new Vector3(0, 5000, 0),
    aircraftQuaternion: new Quaternion(),
    pilotEyeLocal: new Vector3(),
    yawRad: 0,
    pitchRad: 0,
    bankRightRad: 0,
    gLoadSmoothed: 1,
    throttle: 0.78,
    sampleTurbulence: () => 0,
    sampleElevation: () => 0,
  };
  rig.resetForRegion(0, false, { x: 0, z: -range, elevation: 215, fov: 14 });
  return { rig, inputs, camera, ac: inputs.aircraftPosition, frame: () => rig.update(inputs) };
}

describe('Chase camera', () => {
  it('crosses inverted flight without swinging the trailing camera at the bank wrap', () => {
    const { inputs, camera, frame, ac } = rigFlight();
    inputs.cameraMode = 'chase';
    inputs.bankRightRad = Math.PI - 0.001;
    frame();
    const before = camera.position.clone();
    const angle = camera.quaternion.clone();
    inputs.bankRightRad = -Math.PI + 0.001;
    for (let i = 0; i < 60; i++) frame();
    expect(camera.position.distanceTo(before) / before.distanceTo(ac)).toBeLessThan(0.001);
    expect(camera.quaternion.angleTo(angle)).toBeLessThan(0.001);
    inputs.dt = 0;
    frame();
    expect(camera.position.distanceTo(before) / before.distanceTo(ac)).toBeLessThan(0.001);
  });
  it.each(['sky-gate', 'corona', 'nadir'] as const)(
    'keeps the nearest visible point on %s through a turn and an origin shift',
    (id) => {
      const { rig, inputs, camera, ac, frame } = rigFlight(FLEET[id].camera);
      inputs.cameraMode = 'chase';
      rig.onCameraModeChanged('chase', inputs.profile);
      const exterior = new Group();
      inputs.exterior = exterior;
      frame();
      const get = () => rig.getView('chase', ac);
      const direction = camera.getWorldDirection(new Vector3());
      const centre = camera.position
        .clone()
        .sub(ac)
        .addScaledVector(direction, ac.distanceTo(camera.position));
      const expected = centre.clone().addScaledVector(direction, -23);
      const pane = new Mesh(new PlaneGeometry(200, 200), new MeshBasicMaterial());
      pane.quaternion.copy(camera.quaternion);
      const inner = pane.clone(),
        hidden = pane.clone();
      inner.position.copy(centre);
      pane.position.copy(expected);
      hidden.position.copy(centre).addScaledVector(direction, -46);
      hidden.visible = false;
      exterior.position.copy(ac);
      exterior.add(inner, pane, hidden);
      exterior.updateMatrixWorld();
      rig.inspect(0.98, 0.98);
      expect(get().pivot).toBeUndefined();
      rig.inspect(0, 0);
      const found = get().pivot!;
      expect(new Vector3().copy(found).distanceTo(expected)).toBeLessThan(0.001);
      const start = camera.position.clone();
      frame();
      expect(start.distanceTo(camera.position)).toBeLessThan(start.distanceTo(ac) * 0.005);
      inputs.dt = 0.05;
      for (let n = 0; n < 22; n++) frame();
      const selected = get();
      rig.inspect(0, 0);
      for (let n = 0; n < 12; n++) frame();
      expect(get().zoom).toBeLessThan(selected.zoom);
      rig.applyWheelZoom('chase', -6000);
      for (let n = 0; n < 30; n++) frame();
      expect(get().zoom * inputs.profile.formationSpanM).toBeCloseTo(3.2);
      const eye = camera.position.clone().sub(ac);
      const rotation = inputs.aircraftQuaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.71);
      ac.x -= 23000;
      ac.z += 3700;
      rig.shift(-23000, 3700);
      frame();
      expect(camera.position.distanceTo(eye.applyQuaternion(rotation).add(ac))).toBeLessThan(0.001);
      rig.applyPointerDrag('chase', 46, 10);
      rig.panChase(0.08, 0.05);
      expect(get().pivot).not.toEqual(found);
      const panned = get();
      rig.centerChase();
      expect(get().pivot).toBeUndefined();
      rig.resetForRegion(0, false, undefined, panned);
      frame();
      expect(get()).toEqual(panned);
      rig.onCameraModeChanged('chase', FLEET['sr22t'].camera);
      expect(get().pivot).toBeUndefined();
      pane.geometry.dispose();
      pane.material.dispose();
    },
  );

  it.each(['sky-gate', 'corona', 'nadir'] as const)(
    'keeps foreground railings in the reversed depth frustum on %s',
    (id) => {
      const { inputs, camera, frame } = rigFlight(FLEET[id].camera);
      Object.defineProperty(camera, 'reversedDepth', { value: true });
      for (const mode of ['chase', 'airToAir', 'valley', 'cockpit', 'chase'] as const) {
        inputs.cameraMode = mode;
        frame();
        expect(camera.near).toBeLessThan(0.1);
        const z = (d: number) =>
          Math.fround(new Vector3(0, 0, -d).applyMatrix4(camera.projectionMatrix).z);
        expect(z(0.12)).toBeLessThan(1);
        expect(z(0.12)).toBeGreaterThan(0);
        expect(z(2075)).toBeGreaterThan(z(2075.12));
      }
    },
  );
  it.each(Object.keys(FLEET))('orbits above and below %s, including a full turn', (id) => {
    const { camera: profile, motion } = FLEET[id as keyof typeof FLEET];
    const { rig, inputs, camera, frame, ac } = rigFlight(profile);
    const { minimumM, maximumM } = flightEnvelope(motion);
    ac.y = Math.min(maximumM, Math.max(ac.y, minimumM, profile.formationSpanM));
    inputs.cameraMode = 'chase';
    inputs.dt = 0;
    frame();
    const trailing = camera.position.clone();
    rig.applyPointerDrag('chase', (2 * Math.PI) / 0.0055, 0);
    frame();
    expect(camera.position.distanceTo(trailing)).toBeLessThan(1e-8);
    const radius = trailing.distanceTo(ac);
    if (radius > ac.y - 6) rig.applyWheelZoom('chase', -10000);
    for (const sign of [1, -1]) {
      rig.applyPointerDrag('chase', 345, sign * 10000);
      frame();
      const offset = camera.position.clone().sub(ac).normalize();
      expect(camera.position.distanceTo(ac) - camera.near).toBeGreaterThan(
        profile.formationSpanM * 0.55,
      );
      expect(sign * offset.y).toBeGreaterThan(0.999);
      expect(Math.hypot(offset.x, offset.z)).toBeGreaterThan(0.01);
      camera.updateMatrixWorld();
      const center = ac.clone().project(camera);
      expect(Math.hypot(center.x, center.y)).toBeLessThan(1e-6);
      rig.applyPointerDrag('chase', 0, -sign * 3);
      frame();
      expect(sign * camera.position.clone().sub(ac).normalize().y).toBeLessThan(sign * offset.y);
    }
    const bottom = ac.y + 4 * radius * camera.position.clone().sub(ac).normalize().y;
    rig.applyWheelZoom('chase', 10000);
    frame();
    expect(camera.position.y).toBeCloseTo(Math.max(6, bottom));
    if (bottom < 6) {
      rig.applyPointerDrag('chase', 0, 10000);
      frame();
    }
    expect(camera.position.distanceTo(ac)).toBeCloseTo(4 * radius);
    rig.centerChase();
    frame();
    expect(camera.position.distanceTo(trailing)).toBeLessThan(1e-8);
  });
  it('never cuts across the swept wings or rolls over on a fast drag at full magnification', () => {
    for (const fps of [30, 60, 120]) {
      const { rig, inputs, camera, frame, ac } = rigFlight(FLEET.vesper.camera);
      inputs.cameraMode = 'chase';
      inputs.dt = 1 / fps;
      inputs.bankRightRad = 1.03;
      inputs.pitchRad = -0.72;
      frame();
      const previous = new Quaternion();
      rig.applyWheelZoom('chase', -10000);
      for (const [dx, dy] of [
        [0, 900],
        [560, 0],
        [0, -1100],
        [0, 1100],
        [555, 0],
      ] as const) {
        rig.applyPointerDrag('chase', dx, dy);
        for (let i = 0; i < fps * 0.5; i++) {
          previous.copy(camera.quaternion);
          frame();
          expect(camera.position.distanceTo(ac) - camera.near).toBeGreaterThan(
            inputs.profile.formationSpanM * 0.55,
          );
          expect(previous.angleTo(camera.quaternion)).toBeLessThan(2.15);
        }
      }
      expect(camera.fov).toBeLessThan(30);
    }
  });
  it('uses axial depth for the near plane even when the centre of the aircraft is off screen', () => {
    const { rig, inputs, camera, frame } = rigFlight(FLEET.sr22t.camera);
    inputs.cameraMode = 'chase';
    inputs.dt = 0;
    rig.applyWheelZoom('chase', -10000);
    frame();
    const near = camera.near;
    rig.panChase(1.4, 0.1);
    frame();
    expect(camera.near).toBeCloseTo(near);
    expect(camera.near).toBeLessThan(1);
  });
  it('moves the image with a right drag at both zoom extremes and restores its composition', () => {
    const { rig, inputs, camera, frame, ac } = rigFlight(FLEET['a350-1000'].camera);
    inputs.cameraMode = 'chase';
    inputs.dt = 0;
    for (const delta of [-10000, 10000]) {
      rig.centerChase();
      rig.applyWheelZoom('chase', delta);
      rig.applyPointerDrag('chase', 300, -750);
      frame();
      const orientation = camera.quaternion.clone();
      rig.panChase(0.06, -0.045);
      frame();
      const position = camera.position.clone();
      camera.updateMatrixWorld();
      const p = ac.clone().project(camera);
      expect((p.x * camera.aspect) / 2).toBeCloseTo(0.06);
      expect(-p.y / 2).toBeCloseTo(-0.045);
      expect(camera.quaternion.angleTo(orientation)).toBeLessThan(1e-6);
      const saved = rig.getView('chase', ac);
      expect(saved.pan?.x).toBeGreaterThan(0);
      rig.centerChase();
      expect(rig.getView('chase', ac).pan).toBeUndefined();
      rig.resetForRegion(0, false, undefined, saved);
      frame();
      expect(camera.position.distanceTo(position)).toBeLessThan(1e-6);
    }
  });
});

describe('Camera mounts', () => {
  it('keeps the portrait focal plane sharp as the pilot seat and lens move', () => {
    const { inputs, rig, frame, camera, ac } = rigFlight(FLEET.vesper.camera);
    inputs.cameraMode = 'wing';
    const portrait = FLEET.vesper.camera.wing;
    if (portrait?.kind !== 'portrait') throw new Error('Missing portrait');
    const limits = new Vector2();
    for (const scale of [1, -1]) {
      inputs.pilotEyeLocal.set(0.14 * scale, 2, -1.03);
      inputs.dt = 0;
      rig.applyWheelZoom('wing', 254 * scale);
      frame();
      const target = new Vector3(...portrait.targetM).add(inputs.pilotEyeLocal).add(ac);
      expect(camera.focus).toBeCloseTo(camera.position.distanceTo(target));
      defocus(camera, portrait.fStop, limits);
      const depth =
        (camera.far * (camera.focus - camera.near)) / (camera.focus * (camera.far - camera.near));
      expect(limits.x + (limits.y - limits.x) * depth).toBeCloseTo(0, 9);
      expect(limits.y).toBeGreaterThan(0);
      expect(limits.x).toBeLessThan(0);
    }
    inputs.soloPortrait = { target: new Vector3(0, 1.5, -8), distanceM: 10.5 };
    rig.onCameraModeChanged('wing', inputs.profile);
    frame();
    expect(camera.focus).toBeCloseTo(10.5);
    expect(camera.position.distanceTo(inputs.soloPortrait.target.clone().add(ac))).toBeCloseTo(
      10.5,
    );
    expect(defocus(camera, undefined, limits).length()).toBe(0);
    camera.focus = 0;
    expect(defocus(camera, 2, limits).length()).toBe(0);
  });
  it('fits the loaded carrier on return to exterior views in portrait and landscape', () => {
    const outline = [
      new Vector3(-44.2, 3, 11),
      new Vector3(44.2, 3, 11),
      new Vector3(0, 0, -42),
      new Vector3(0, 0, 42),
      new Vector3(0, 18, 16),
      new Vector3(-15, 11, 40),
      new Vector3(15, 11, 40),
    ];
    for (const mode of ['chase', 'airToAir', 'valley'] as const) {
      for (const aspect of [390 / 844, 1, 1440 / 700, 16 / 9]) {
        const { inputs, camera, frame, ac } = rigFlight(FLEET['an-225'].camera);
        inputs.cameraMode = mode;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        frame();
        camera.updateMatrixWorld();
        for (const point of outline) {
          const { x, y } = point.clone().add(ac).project(camera);
          expect(Math.max(Math.abs(x), Math.abs(y)), mode).toBeLessThan(0.9);
        }
      }
    }
  });

  it.each([
    { profile: FLEET.sr22t.camera, pitch: -4.5, cockpit: 60, side: 50, x: -7.95, near: 3.2 },
    { profile: FLEET['a350-1000'].camera, pitch: -13, cockpit: 66, side: 58, x: -3.11, near: 0.18 },
  ])(
    'preserves the $cockpit° flight deck and the side mount through a camera cut',
    ({ profile, pitch, cockpit, side, x, near }) => {
      const { rig, inputs, camera, ac, frame } = rigFlight(profile);
      inputs.cameraMode = 'cockpit';
      frame();
      const expectedPitch = (pitch * Math.PI) / 180;
      expect(rig.getView('cockpit', ac).pitch).toBeCloseTo(expectedPitch);
      expect(camera.fov).toBe(cockpit);
      expect(camera.position.y - ac.y).toBeCloseTo(0.08);
      rig.setCockpitLook(19, 12);
      inputs.cameraMode = 'wing';
      rig.onCameraModeChanged('wing', profile);
      frame();
      expect(camera.position.x - ac.x).toBeCloseTo(x);
      expect(camera.fov).toBe(side);
      expect(camera.near).toBeCloseTo(near);
      rig.onCameraModeChanged('cockpit', profile);
      expect(rig.getView('cockpit', ac).pitch).toBeCloseTo(expectedPitch);
    },
  );

  it('uses chase framing when a saved mount is absent', () => {
    const profile = {
      ...FLEET[DEFAULT_AIRCRAFT].camera,
      cockpit: null,
      wing: null,
      landmarks: false,
    };
    const { rig, inputs, camera, frame } = rigFlight(profile);
    inputs.cameraMode = 'chase';
    frame();
    const chase = camera.position.clone();
    for (const mode of ['cockpit', 'wing', 'survey', 'formation'] as const) {
      expect(resolveCamera(profile, mode)).toBe('chase');
      rig.onCameraModeChanged(mode, profile);
      inputs.cameraMode = mode;
      frame();
      expect(camera.position.distanceTo(chase)).toBeLessThan(1e-9);
      expect(camera.fov).toBe(46);
    }
  });
});

describe('Landmark tracking', () => {
  it('uses daylight and leaves a clear line of sight for narrow landmark shots', () => {
    for (const site of GLOBAL_LANDMARKS) {
      for (const lens of [6, 7] as const) {
        const plan = overflight(site, lens);
        const light = atlasConditions(plan);
        expect(light.sunElevation).toBeGreaterThan(0);
        expect(light.sunElevation).toBeLessThanOrEqual(65);
        expect(light.sunAzimuth).toBeGreaterThanOrEqual(0);
        expect(light.sunAzimuth).toBeLessThan(360);
      }
    }
    expect(
      atlasConditions({ lat: 67.93, lon: 13.08, id: 'lofoten-islands', label: 'Lofoten' }),
    ).toMatchObject({ weather: 'sky-clear', sunElevation: 20, sunAzimuth: 120 });
  });
  it('keeps narrow-angle landmark shots clear of clouds', () => {
    const closeUps = GLOBAL_LANDMARKS.flatMap((site) => [
      overflight(site, 6),
      overflight(site, 7),
    ]).filter((plan) => plan.target!.fov < 24);
    expect(closeUps.length).toBeGreaterThan(0);
    for (const plan of closeUps)
      expect(atlasConditions(plan).weather, plan.label).toBe('sky-clear');
  });
  it('places every destination ahead of the flight within optical range', () => {
    for (const site of GLOBAL_LANDMARKS) {
      const plan = overflight(site);
      const { x, z, fov } = plan.target!;
      const heading = (site.headingDeg * Math.PI) / 180;
      expect(x * Math.sin(heading) - z * Math.cos(heading), site.name).toBeGreaterThan(1000);
      expect(Math.hypot(x, z), site.name).toBeLessThan(16000);
      expect(fov).toBeGreaterThan(0);
      const center = worldToGeo(createGlobalGeoTransform(plan.lat, plan.lon), x, z);
      expect(Math.abs(center.lat - site.lat), site.name).toBeLessThan(0.02);
      expect(Math.abs(center.lon - site.lon), site.name).toBeLessThan(0.02);
    }
    expect(approachPoint(0, -179.999, 90, 4400).lon).toBeGreaterThan(179);
  });
  it('starts the wide mountain and city flybys at their high-altitude filming positions', () => {
    for (const [id, altitude] of Object.entries({
      'mount-everest': 12000,
      'paris-seine': 7000,
      'pyramids-of-giza': 7000,
      'new-york-manhattan': 8000,
    })) {
      const place = GLOBAL_LANDMARKS.find((site) => site.id === id)!;
      const fly = overflight(place, 7);
      expect(fly.recommendedAltM).toBe(altitude);
      expect(fly.frameDestination).toBe(true);
    }
  });

  it('leaves room for the summit on the high Everest approach', () => {
    const place = GLOBAL_LANDMARKS.find((site) => site.id === 'mount-everest')!;
    const { x, z, fov, elevation } = overflight(place, 7).target!;
    expect(Math.hypot(x, z)).toBeGreaterThan(13_000);
    expect(fov).toBeGreaterThan(48);
    expect(elevation).toBeLessThan(6_000);
  });
  it('keeps both subjects in the frame through magnification, rotation and a floating origin shift', () => {
    for (const aspect of [390 / 844, 1440 / 700, 16 / 9]) {
      for (const { camera: profile } of Object.values(FLEET)) {
        if (resolveCamera(profile, 'formation') !== 'formation') continue;
        const range = Math.max(7200, profile.formationSpanM);
        const { rig, inputs, camera, ac, frame } = rigFlight(profile, range);
        inputs.cameraMode = 'formation';
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        rig.onCameraModeChanged('formation', profile);
        const goal = new Vector3(0, 215 - range ** 2 / 12_742_000, -range);
        const project = () => {
          frame();
          camera.updateMatrixWorld();
          const aircraft = ac.clone().project(camera);
          const target = goal.clone().project(camera);
          expect(camera.position.distanceTo(ac) - camera.near).toBeGreaterThan(
            profile.formationSpanM * 0.55,
          );
          const sightline = goal.clone().sub(camera.position).normalize();
          const clearance = ac.clone().sub(camera.position).cross(sightline).length();
          expect(clearance).toBeGreaterThan(profile.formationSpanM * 0.5);
          for (const v of [aircraft, target]) {
            expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(0.55);
            expect(Math.abs(v.z)).toBeLessThan(1);
          }
          return { aircraft, target };
        };
        const initial = project();
        const frustum = new Frustum().setFromProjectionMatrix(
          new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        );
        for (const plane of frustum.planes) {
          expect(plane.distanceToPoint(ac)).toBeGreaterThan(profile.formationSpanM * 0.5);
        }
        expect(initial.aircraft.distanceTo(initial.target)).toBeGreaterThan(0.45);
        rig.applyWheelZoom('formation', -6600);
        rig.applyPointerDrag('formation', 130, -70);
        const moved = project();
        expect(camera.fov).toBe(3.5);
        expect(initial.aircraft.distanceTo(moved.aircraft)).toBeGreaterThan(0.1);
        const delta = new Vector3(26000, 0, 17500);
        rig.shift(delta.x, delta.z);
        ac.sub(delta);
        goal.sub(delta);
        const shifted = project();
        expect(shifted.aircraft.distanceTo(moved.aircraft)).toBeLessThan(1e-6);
        expect(shifted.target.distanceTo(moved.target)).toBeLessThan(1e-6);
        rig.onCameraModeChanged('cockpit', profile);
        rig.onCameraModeChanged('formation', profile);
        expect(project().aircraft.distanceTo(initial.aircraft)).toBeLessThan(1e-6);
      }
    }
  });
  it('keeps the camera outside the hull and the landmark in focus at close range', () => {
    const { camera: profile, motion } = FLEET['sky-gate'];
    const range = profile.formationSpanM * 0.63;
    const { rig, inputs, camera, ac, frame } = rigFlight(profile, range);
    ac.y = flightEnvelope(motion).minimumM;
    inputs.cameraMode = 'formation';
    const goal = new Vector3(0, 215 - range ** 2 / 12_742_000, -range);
    for (const delta of [0, 10000, -10000]) {
      rig.applyWheelZoom('formation', delta);
      frame();
      camera.updateMatrixWorld();
      const target = goal.clone().project(camera);
      expect(Math.hypot(target.x, target.y)).toBeLessThan(0.55);
      expect(Math.abs(target.z)).toBeLessThan(1);
      expect(-goal.clone().applyMatrix4(camera.matrixWorldInverse).z).toBeCloseTo(camera.focus, 4);
      expect(camera.position.distanceTo(ac) - camera.near).toBeGreaterThan(
        profile.formationSpanM * 0.55,
      );
      const direction = goal.clone().sub(camera.position).normalize();
      expect(ac.clone().sub(camera.position).cross(direction).length()).toBeGreaterThan(
        profile.formationSpanM * 0.5,
      );
    }
    rig.applyPointerDrag('formation', 0, -10000);
    frame();
    camera.updateMatrixWorld();
    expect(camera.position.y).toBeGreaterThanOrEqual(6);
    expect(-goal.clone().applyMatrix4(camera.matrixWorldInverse).z).toBeCloseTo(camera.focus, 4);
  });
  it('keeps the destination on-axis across origin shifts and restores the photographed view', () => {
    const { rig, ac, camera, frame } = rigFlight();
    frame();
    expect(
      camera
        .getWorldDirection(new Vector3())
        .angleTo(new Vector3(0, 215 - 7200 ** 2 / 12_742_000, -7200).sub(ac)),
    ).toBeLessThan(0.0001);
    rig.applyWheelZoom('survey', -8000);
    rig.applyPointerDrag('survey', 15, 3);
    frame();
    expect(camera.fov).toBe(3.5);
    const aim = camera.quaternion.clone();
    const view = rig.getView('survey', ac);
    rig.shift(15370, -9033);
    ac.x -= 15370;
    ac.z += 9033;
    frame();
    expect(rig.getView('survey', ac)).toEqual(view);
    expect(camera.quaternion.angleTo(aim)).toBeLessThan(0.0001);
    ac.set(0, 5000, 0);
    rig.resetForRegion(0, false, undefined, view);
    frame();
    expect(camera.quaternion.angleTo(aim)).toBeLessThan(0.0001);
    rig.onCameraModeChanged('chase', FLEET[DEFAULT_AIRCRAFT].camera);
    rig.resetForRegion(0);
    expect(rig.getView('chase', ac).target).toBeUndefined();
  });
  it('never flips as the subject moves through the nadir or leaves the tracking range', () => {
    const { ac, inputs, camera, frame } = rigFlight();
    frame();
    let motion = 0;
    const before = new Quaternion();
    for (let i = 1; i < 3300; i++) {
      ac.z = -10 * i;
      ac.x = Math.sin(i / 43) * 1.7;
      inputs.yawRad = Math.cos(i / 104) * 0.002;
      before.copy(camera.quaternion);
      frame();
      motion = Math.max(motion, before.angleTo(camera.quaternion));
    }
    expect(motion).toBeLessThan(0.08);
    expect(camera.fov).toBe(26);
  });
});

describe('Coastlines and city geometry', () => {
  it('distinguishes tagged facade colours from deterministic fallback seeds', () => {
    expect(facadeStyle('#000000', 0.22)).toBe(-1);
    expect(facadeStyle('  #FfFfFf  ', 0.22)).toBe(-16777216);
    expect(facadeStyle(' SILVER ', 0.22)).toBe(-(0xcbd0d2 + 1));
    for (const tag of ['__proto__', 'constructor', '#abcd', null, 41])
      expect(facadeStyle(tag, 0.22)).toBe(0.22);
  });
  it('aligns rooftop equipment with the longest edge and rejects overhangs in concave courtyards', () => {
    const shape = [0, 0, 6, 0, 6, 15, 0, 15, 0, 0];
    const result = roofSpace(shape, 4, 7.5);
    expect(result.radius).toBeCloseTo(2);
    expect(result.angle).toBeCloseTo(Math.PI / 2);
    expect(roofSpace([0, 0, 10, 0, 10, 2, 2, 2, 2, 10, 0, 10], 3, 3).radius).toBe(0);
    expect(roofSpace(shape, 6, 7.5).radius).toBe(0);
  });
  it('propagates bank distance in metres in both directions and never across the tile border', () => {
    const size = 9;
    const data = new Uint8ClampedArray(size * size * 4).fill(255);
    const at = (x: number, y: number) => (x + y * size) * 4;
    encodeShoreDistance(data, size, 90);
    expect(data.every((v) => v === 255)).toBe(true);
    data[at(4, 4)] = 0;
    encodeShoreDistance(data, size, 90);
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        expect(data[at(4, 4) + 3]).toBe(SHORE_OFFSET);
        expect(data[at(4 + 4 * dx, 4) + 3]).toBe(SHORE_OFFSET + 40);
        expect(data[at(4 + dx, 4 + dy) + 3]).toBe(SHORE_OFFSET + 14);
        expect(data[at(4 + dx, 4 + dy) + 1]).toBe(255);
        expect(data[at(4 + dx, 4 + dy) + 2]).toBe(255);
      }
    }
  });
  it('orders local blocks by distance, wrapping only the tile identifier', () => {
    const projection = cityProjection(10, 179.999)!;
    const tiles = cityWindow(projection, 0, 0);
    const d = tiles.map(({ x, z, meters }) => Math.hypot(x + meters / 2, z + meters / 2));
    expect(tiles).toHaveLength(13);
    expect(d).toEqual(d.toSorted((a, b) => a - b));
    expect(new Set(tiles.map((v) => v.key)).size).toEqual(tiles.length);
    expect(tiles.some((t) => t.key.startsWith('14/0/') && t.x > 0)).toBe(true);
    expect(cityProjection(82, 1)).toBeNull();
  });
  it('keeps the Golden Gate approaches aligned with US 101 and clears both anchorages', () => {
    const half = BRIDGES.gate.span / 2;
    for (const sign of [-1, 1]) {
      const [dx, , dz] = gateSection(sign * half);
      expect(sign * dx).toBeGreaterThan(52);
      expect(sign * dz).toBeGreaterThan(1340);
      const left = new Vector3(...gateSection(sign * half, -13.5));
      const right = new Vector3(...gateSection(sign * half, 13.5));
      expect(right.distanceTo(left)).toBeCloseTo(27, 4);
    }
    const { vertices, indices } = SITE_BUILDERS.gate();
    const { angle } = BRIDGES.gate;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const point = (i: number) => {
      const v = new Vector3().fromArray(vertices, CITY_STRIDE * indices[i]!);
      return new Vector3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
    };
    const abutments = [false, false];
    let blocked = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const tri = [point(i), point(i + 1), point(i + 2)];
      for (const p of tri) if (Math.abs(p.z) > 1355 && p.y > 48) abutments[p.z > 0 ? 1 : 0] = true;
      if (tri.every((p) => p.x < -9.4) || tri.every((p) => p.x > 9.4)) continue;
      if (!tri.some((p) => Math.abs(p.z) > 940 && Math.abs(p.z) < 1120)) continue;
      if (
        tri.some((p) => {
          const h = p.y - gateSection(p.z)[1];
          return h > 0.2 && h < 5;
        })
      )
        blocked++;
    }
    expect(abutments).toEqual([true, true]);
    expect(blocked).toBe(0);
  });
  it('anchors authored structures at their surveyed coordinates with valid face normals and indices', () => {
    for (const id of Object.keys(SITES) as (keyof typeof SITES)[]) {
      const [lat, lon] = SITES[id];
      expect(sitesNear(lat, lon, 1)[0]).toMatchObject({ id, x: 0, z: 0 });
      const { vertices, indices } = SITE_BUILDERS[id]();
      expect(vertices.every(Number.isFinite), id).toBe(true);
      expect(indices.length % 3, id).toBe(0);
      expect(
        indices.every((i) => i < vertices.length / CITY_STRIDE),
        id,
      ).toBe(true);
      const a = new Vector3(),
        b = new Vector3(),
        c = new Vector3();
      let zeros = 0;
      for (let i = 0; i < indices.length; i += 3) {
        a.fromArray(vertices, indices[i]! * CITY_STRIDE);
        b.fromArray(vertices, indices[i + 1]! * CITY_STRIDE);
        c.fromArray(vertices, indices[i + 2]! * CITY_STRIDE);
        if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-10) zeros++;
      }
      expect(zeros, id).toBe(0);
      let largestError = 0;
      for (let i = 0; i < vertices.length; i += CITY_STRIDE) {
        largestError = Math.max(largestError, Math.abs(1 - a.fromArray(vertices, i + 3).length()));
      }
      expect(largestError, id).toBeLessThan(0.0001);
    }
  });
});
