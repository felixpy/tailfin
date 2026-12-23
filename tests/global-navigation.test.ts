import { flightEnvelope } from '@/config/flight-envelope';
import { LIGHT_CRUISE } from '@/config/flight-profiles';
import { flybyLink, sharedFlyby } from '@/navigation/flyby-link';
import { countryName } from '@/navigation/landmark-search';
import { overflight } from '@/navigation/overflight';
import { continentOf, CONTINENTS, OCEANS } from '@/navigation/world-tours.catalog';
import {
  buildCompactLocationTag,
  buildRegionTeleportInput,
  formatAltitudeLevelMeters,
  LANDMARK_ID_TO_REGION,
  REGION_TO_LANDMARK_ID,
  resolveInitialLocationMeta,
  formatLatLon,
  GLOBAL_LANDMARKS,
  landmarkToLocationResult,
  haversineDistanceKm,
  parseCoordinates,
  pickRandomFlight,
  searchGlobalPlaces,
  searchLocalLandmarks,
} from '@/navigation';
import {
  computeAltitudeMode,
  computeClimbThrottleOffset,
  computeEffectiveAltitudeTarget,
  computeFlightPathPitchRad,
  computeMsaFloorM,
  computeTargetVerticalSpeedMps,
  damp,
  headingDegFromYaw,
  RAD_TO_DEG,
  snapTargetAltitudeM,
  yawRadFromHeadingDeg,
} from '@/simulation/flight-atmosphere';
import { afterEach, describe, expect, it, vi } from 'vitest';

const legacy = flightEnvelope({});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Sharing flybys', () => {
  it('round-trips every catalog entry without unrelated session data', () => {
    for (const site of GLOBAL_LANDMARKS) {
      const link = flybyLink('http://localhost:5173/?clean=1&source=private#album', {
        kind: 'place',
        place: landmarkToLocationResult(site),
      });
      expect(link).toBe('http://localhost:5173/?flight=tf:version=1;landmark=' + site.id);
      expect(sharedFlyby(new URL(link))).toMatchObject({ kind: 'place', place: { id: site.id } });
    }
  });

  it('rejects ambiguous and unknown destinations', () => {
    const site = 'tf:version=1;landmark=petra';
    for (const search of [
      '?flight',
      '?flight=' + site + '&flight=' + site,
      '?flight=tf:version=1;landmark=constructor',
      '?flight=tf:version=1;landmark=coord-45-17',
    ]) {
      expect(sharedFlyby({ search })).toBeNull();
    }
  });
});

describe('Global coordinate parser', () => {
  it('parses decimal pairs with comma, whitespace, and negative hemispheres', () => {
    const guilin = parseCoordinates('24.778, 110.496');
    expect(guilin).not.toBeNull();
    expect(guilin!.lat).toBeCloseTo(24.778, 6);
    expect(guilin!.lon).toBeCloseTo(110.496, 6);
    expect(guilin!.polarClamped).toBe(false);

    const spaceSep = parseCoordinates('24.778 110.496');
    expect(spaceSep!.lat).toBeCloseTo(24.778, 6);
    expect(spaceSep!.lon).toBeCloseTo(110.496, 6);

    const sydney = parseCoordinates('-33.8568, 151.2153');
    expect(sydney!.lat).toBeCloseTo(-33.8568, 6);
    expect(sydney!.lon).toBeCloseTo(151.2153, 6);

    const rio = parseCoordinates('-22.9519 -43.2105');
    expect(rio!.lat).toBeCloseTo(-22.9519, 6);
    expect(rio!.lon).toBeCloseTo(-43.2105, 6);
  });

  it('parses N/S/E/W suffixed and prefixed coordinates', () => {
    const everest = parseCoordinates('27.988°N 86.925°E');
    expect(everest).not.toBeNull();
    expect(everest!.lat).toBeCloseTo(27.988, 6);
    expect(everest!.lon).toBeCloseTo(86.925, 6);

    const sf = parseCoordinates('37.82N, 122.46W');
    expect(sf).not.toBeNull();
    expect(sf!.lat).toBeCloseTo(37.82, 6);
    expect(sf!.lon).toBeCloseTo(-122.46, 6);

    const prefixed = parseCoordinates('S 22.95, W 43.21');
    expect(prefixed).not.toBeNull();
    expect(prefixed!.lat).toBeCloseTo(-22.95, 6);
    expect(prefixed!.lon).toBeCloseTo(-43.21, 6);

    const swapped = parseCoordinates('122.46W 37.82N');
    expect(swapped).not.toBeNull();
    expect(swapped!.lat).toBeCloseTo(37.82, 6);
    expect(swapped!.lon).toBeCloseTo(-122.46, 6);
  });

  it('parses DMS coordinates with ASCII and Unicode prime symbols', () => {
    const fuji = parseCoordinates(`35°21'38"N 138°43'39"E`);
    expect(fuji).not.toBeNull();
    expect(fuji!.lat).toBeCloseTo(35 + 21 / 60 + 38 / 3600, 6);
    expect(fuji!.lon).toBeCloseTo(138 + 43 / 60 + 39 / 3600, 6);

    const unicodeDms = parseCoordinates('33° 51′ 24.5″ S, 151° 12′ 55″ E');
    expect(unicodeDms).not.toBeNull();
    expect(unicodeDms!.lat).toBeCloseTo(-(33 + 51 / 60 + 24.5 / 3600), 5);
    expect(unicodeDms!.lon).toBeCloseTo(151 + 12 / 60 + 55 / 3600, 5);
  });

  it('parses space-separated coordinates with leading hemispheres', () => {
    const newYork = { lat: 40 + 42.767 / 60, lon: -(74 + 0.366 / 60) };
    for (const input of [
      `N 40° 42.767' W 074° 00.366'`,
      'N 40° 42.767 W 074° 00.366',
      `W 074° 00.366' N 40° 42.767'`,
      `N 40° 42' 46.02" W 74° 0' 21.96"`,
      'N 40.712783 W 74.0061',
    ]) {
      const parsed = parseCoordinates(input);
      expect(parsed, input).not.toBeNull();
      expect(parsed!.lat, input).toBeCloseTo(newYork.lat, 5);
      expect(parsed!.lon, input).toBeCloseTo(newYork.lon, 5);
    }
  });

  it('reads a typographic minus as a negative sign', () => {
    expect(parseCoordinates('−22.9519, −43.2105')).toMatchObject({ lat: -22.9519, lon: -43.2105 });
  });

  it('keeps the sign of a negative-zero DMS degree', () => {
    const parsed = parseCoordinates(`-0°30'00", -0°30'00"`);
    expect(parsed).not.toBeNull();
    expect(parsed!.lat).toBeCloseTo(-0.5, 6);
    expect(parsed!.lon).toBeCloseTo(-0.5, 6);
  });

  it('falls back to the raw label for non-region country codes', () => {
    expect(countryName('JP')).toBe('Japan');
    expect(countryName('WGS84')).toBe('WGS84');
    expect(countryName('WGS84', true)).toBe('WGS84');
  });

  it('does not resolve overflight tables through Object.prototype', () => {
    for (const id of ['toString', 'constructor', 'hasOwnProperty']) {
      const place = { ...GLOBAL_LANDMARKS[0]!, id };
      for (const lens of [undefined, 6, 7] as const) {
        const plan = overflight(place, lens);
        expect(Number.isFinite(plan.lat), id).toBe(true);
        expect(Number.isFinite(plan.lon), id).toBe(true);
        expect(Number.isFinite(plan.target!.fov), id).toBe(true);
        expect(Number.isFinite(plan.target!.x), id).toBe(true);
        expect(Number.isFinite(plan.target!.z), id).toBe(true);
      }
    }
  });

  it('clamps polar coordinates beyond ±85° and rejects invalid inputs', () => {
    const northPole = parseCoordinates('88.5, 12.0');
    expect(northPole).not.toBeNull();
    expect(northPole!.polarClamped).toBe(true);
    expect(northPole!.lat).toBe(85);
    expect(northPole!.lon).toBe(12);

    const southPole = parseCoordinates('-89.2, -45');
    expect(southPole!.polarClamped).toBe(true);
    expect(southPole!.lat).toBe(-85);

    const invalidInputs = [
      '',
      'Guilin',
      '24.778',
      '95, 110',
      '-91, 0',
      '24, 185',
      `35°75'00"N 138°00'00"E`,
      `35°20'65"N 138°00'00"E`,
      '27.98N 86.92N',
      '12.3.4, 56.7',
      'abc, def',
    ];
    for (const raw of invalidInputs) {
      expect(parseCoordinates(raw)).toBeNull();
    }
    expect(formatLatLon(37.82, -122.46)).toBe('37.820°N 122.460°W');
  });
});

describe('Global landmarks catalog & hybrid search', () => {
  it('validates catalog integrity across continents', () => {
    const regions = new Set(GLOBAL_LANDMARKS.map((place) => place.region));
    expect(regions.size).toBeGreaterThanOrEqual(195);
    expect(new Set(GLOBAL_LANDMARKS.map(continentOf))).toEqual(new Set(Object.keys(CONTINENTS)));
    for (const ocean of OCEANS)
      expect(GLOBAL_LANDMARKS.some((lm) => lm.ocean === ocean)).toBe(true);
    for (const codes of Object.values(CONTINENTS))
      for (const code of codes.split(' ')) expect(regions.has(code), code).toBe(true);
    expect(searchLocalLandmarks('巴西').map((item) => item.region)).toContain('BR');
    expect(searchLocalLandmarks('Eiffel Tower')[0]?.id).toBe('paris-seine');

    const ids = new Set<string>();
    for (const lm of GLOBAL_LANDMARKS) {
      expect(ids.has(lm.id)).toBe(false);
      ids.add(lm.id);
      expect(lm.lat).toBeGreaterThanOrEqual(-85);
      expect(lm.lat).toBeLessThanOrEqual(85);
      expect(lm.lon).toBeGreaterThanOrEqual(-180);
      expect(lm.lon).toBeLessThanOrEqual(180);
      expect(lm.headingDeg).toBeGreaterThanOrEqual(0);
      expect(lm.headingDeg).toBeLessThan(360);
      expect(lm.recommendedAltM).toBeGreaterThanOrEqual(legacy.minimumM);
      expect(lm.recommendedAltM).toBeLessThanOrEqual(legacy.maximumM);
      expect(lm.recommendedAltM % legacy.stepM).toBe(0);
    }
  });

  it('matches Chinese aliases, English names, ICAO codes, and fuzzy substrings', () => {
    expect(searchLocalLandmarks('桂林')[0]?.id).toBe('guilin-yangshuo');
    expect(searchLocalLandmarks('富士山')[0]?.id).toBe('mount-fuji');
    expect(searchLocalLandmarks('珠穆朗玛峰')[0]?.id).toBe('mount-everest');
    for (const query of [
      '泉眼',
      '大棱镜泉',
      '大棱镜温泉',
      '黄石大棱镜温泉',
      'Grand Prismatic Spring',
    ]) {
      expect(searchLocalLandmarks(query)[0]?.id, query).toBe('yellowstone-spring');
    }
    expect(searchLocalLandmarks('KSFO')[0]?.id).toBe('golden-gate-sf-bay');
    expect(searchLocalLandmarks('everest')[0]?.id).toBe('mount-everest');
    expect(searchLocalLandmarks('tokyo')[0]?.id).toBe('tokyo-bay');
    expect(searchLocalLandmarks('LSZS')[0]?.id).toBe('jungfrau-swiss-alps');
    expect(searchLocalLandmarks('yosmte').some((item) => item.id === 'yosemite')).toBe(true);
  });

  it('returns coordinate results directly and degrades cleanly when offline', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    const coordHits = await searchGlobalPlaces('24.778, 110.496');
    expect(coordHits[0]?.source).toBe('coordinate');
    expect(coordHits[0]?.lat).toBeCloseTo(24.778, 5);
    expect(fetchSpy).not.toHaveBeenCalled();

    const offlineHits = await searchGlobalPlaces('桂林');
    expect(offlineHits.length).toBeGreaterThan(0);
    expect(offlineHits[0]?.id).toBe('guilin-yangshuo');
    expect(offlineHits[0]?.source).toBe('landmark');
  });

  it('discards malformed Photon rows without hiding adjacent destinations', async () => {
    const geo = { coordinates: [8.4, 49] };
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        features: [
          null,
          {},
          { geometry: geo, properties: { name: ['Unexpected array'] } },
          { geometry: { coordinates: [null, ''] }, properties: { name: 'Missing point' } },
          {
            geometry: geo,
            properties: { name: '  Karlsruhe ', countrycode: {}, country: 'Germany', osm_id: 12 },
          },
        ],
      }),
    );
    const results = await searchGlobalPlaces('Neue Karlsruhe', undefined, () => []);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      source: 'photon',
      name: 'Karlsruhe',
      lon: 8.4,
      lat: 49,
      subtitle: 'Germany',
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('deduplicates Photon results within 5 km and falls back to Nominatim', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          features: [
            {
              geometry: { coordinates: [110.498, 24.779] },
              properties: { osm_id: 1, name: 'Yangshuo County', countrycode: 'CN' },
            },
            {
              geometry: { coordinates: [110.29, 25.27] },
              properties: { osm_id: 2, name: 'Guilin City Center', countrycode: 'CN' },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const photonHits = await searchGlobalPlaces('Guilin');
    expect(photonHits[0]?.id).toBe('guilin-yangshuo');
    expect(photonHits.some((r) => r.name === 'Yangshuo County')).toBe(false);
    expect(photonHits.some((r) => r.name === 'Guilin City Center' && r.source === 'photon')).toBe(
      true,
    );

    fetchMock.mockRejectedValueOnce(new Error('photon down')).mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          { name: 'Broken row', lat: '', lon: null, display_name: {} },
          {
            place_id: 99,
            lat: '49.2583',
            lon: '4.0317',
            name: 'Reims',
            display_name: 'Reims, Grand Est, France',
          },
        ]),
        { status: 200 },
      ),
    );

    vi.spyOn(Date, 'now').mockReturnValue(123000);
    const nominatimHits = await searchGlobalPlaces('Reims');
    expect(nominatimHits.some((r) => r.name === 'Reims' && r.source === 'nominatim')).toBe(true);
    fetchMock.mockClear().mockRejectedValue(new Error('offline'));
    expect(await searchGlobalPlaces(' reims ')).toEqual(nominatimHits);
    expect(fetchMock).not.toHaveBeenCalled();
    await searchGlobalPlaces('Abbeville');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('photon.komoot.io');
    vi.mocked(Date.now).mockReturnValue(124001);
    await searchGlobalPlaces('Abbeville');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toContain('nominatim.openstreetmap.org');
    expect(haversineDistanceKm(24.778, 110.496, 24.779, 110.498)).toBeLessThan(1);
  });
});

describe('Regional destinations', () => {
  it.each(['swiss-alps', 'norwegian-fjords', 'sf-bay', 'open-ocean'] as const)(
    'keeps the %s menu, map position and telemetry tied to one ID',
    (region) => {
      const id = REGION_TO_LANDMARK_ID[region];
      const site = GLOBAL_LANDMARKS.find((entry) => entry.id === id)!;
      const destination = buildRegionTeleportInput(region);
      const meta = resolveInitialLocationMeta(region);
      expect(LANDMARK_ID_TO_REGION[id]).toBe(region);
      expect(destination).toMatchObject({
        id,
        label: site.name,
        lat: site.lat,
        lon: site.lon,
        headingDeg: site.headingDeg,
      });
      expect(meta).toEqual({
        activeLocationId: id,
        locationLabel: site.name,
        locationTag: destination.regionTag,
      });
      expect(meta.locationTag).not.toMatch(/undefined|null/);
    },
  );
  it('formats custom coordinates, tags and altitude readouts without changing instrument units', () => {
    const loc = { lat: 1, lon: -2, label: '  grand teton  ' };
    expect(buildCompactLocationTag({ ...loc, regionTag: '  us  ' }, 1, -2)).toBe('US');
    expect(buildCompactLocationTag(loc, 1, -2)).toBe('GRAND TETON');
    expect(buildCompactLocationTag({ ...loc, label: ' ' }, 1, -2)).toBe('01.0°N 002.0°W');
    expect(formatAltitudeLevelMeters(4000)).toBe('13,100 FT');
    expect(formatAltitudeLevelMeters(4000, (n) => n.toLocaleString('de'))).toBe('13.100 FT');
    expect(formatAltitudeLevelMeters(12000)).toBe('FL394');
  });
});
describe('Random global flight', () => {
  it('chooses the first and last valid landmarks at the limits of the random source', () => {
    expect(pickRandomFlight(undefined, () => 0).landmark.id).toBe(GLOBAL_LANDMARKS[0]!.id);
    expect(pickRandomFlight(undefined, () => 1).landmark.id).toBe(GLOBAL_LANDMARKS.at(-1)!.id);
  });
  it('excludes current landmark and produces bounded jittered spawns', () => {
    const first = GLOBAL_LANDMARKS[0]!;
    let seed = 0.13;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    for (let i = 0; i < 40; i += 1) {
      const pick = pickRandomFlight(first.id, rng);
      expect(pick.landmark.id).not.toBe(first.id);
      expect(pick.lat).toBeGreaterThanOrEqual(-85);
      expect(pick.lat).toBeLessThanOrEqual(85);
      expect(pick.lon).toBeGreaterThanOrEqual(-180);
      expect(pick.lon).toBeLessThanOrEqual(180);
      expect(pick.headingDeg).toBeGreaterThanOrEqual(0);
      expect(pick.headingDeg).toBeLessThan(360);
      expect(
        haversineDistanceKm(pick.landmark.lat, pick.landmark.lon, pick.lat, pick.lon),
      ).toBeLessThan(4);
    }
  });
});

describe('Dynamic altitude preselect, MSA protection & climb/descent kinematics', () => {
  it('retains the v1 plugin defaults when an envelope is omitted', () => {
    expect(snapTargetAltitudeM(4000, legacy)).toBe(4000);
    expect(snapTargetAltitudeM(12000, legacy)).toBe(12000);
    expect(snapTargetAltitudeM(6490, legacy)).toBe(6000);
    expect(snapTargetAltitudeM(6510, legacy)).toBe(7000);
    expect(snapTargetAltitudeM(1200, legacy)).toBe(4000);
    expect(snapTargetAltitudeM(19000, legacy)).toBe(12000);
    expect(snapTargetAltitudeM(Number.NaN, legacy)).toBe(12000);
  });

  it('enforces MSA terrain clearance floor over Mount Everest and high alpine peaks', () => {
    expect(computeMsaFloorM(0, legacy)).toBe(4000);
    expect(computeMsaFloorM(2800, legacy)).toBe(4000);
    expect(computeMsaFloorM(4158, legacy)).toBe(6000);
    expect(computeMsaFloorM(8848, legacy)).toBe(10000);
    expect(computeMsaFloorM(11500, legacy)).toBe(12500);

    const everestLow = computeEffectiveAltitudeTarget(4000, 8848, legacy);
    expect(everestLow.selectedAltM).toBe(4000);
    expect(everestLow.msaFloorM).toBe(10000);
    expect(everestLow.effectiveTargetAltM).toBe(10000);
    expect(everestLow.msaActive).toBe(true);

    const everestHigh = computeEffectiveAltitudeTarget(12000, 8848, legacy);
    expect(everestHigh.effectiveTargetAltM).toBe(12000);
    expect(everestHigh.msaActive).toBe(false);

    const coastalLow = computeEffectiveAltitudeTarget(4000, 120, legacy);
    expect(coastalLow.effectiveTargetAltM).toBe(4000);
    expect(coastalLow.msaActive).toBe(false);
  });

  it('computes smooth climb/descent vertical speed, realistic pitch, throttle, and capture flare', () => {
    const { envelope: limits, pitch } = LIGHT_CRUISE;
    expect(computeTargetVerticalSpeedMps(4000, 12000, limits)).toBe(limits.climbMps);
    expect(computeTargetVerticalSpeedMps(12000, 4000, limits)).toBe(-limits.descentMps);

    const flareVs = computeTargetVerticalSpeedMps(12000 - limits.captureM / 2, 12000, limits);
    expect(flareVs).toBeGreaterThan(0);
    expect(flareVs).toBeLessThan(limits.climbMps);

    const climbPitchDeg =
      computeFlightPathPitchRad(limits.climbMps, 100, pitch, limits) * RAD_TO_DEG;
    const descentPitchDeg =
      computeFlightPathPitchRad(-limits.descentMps, 100, pitch, limits) * RAD_TO_DEG;
    expect(climbPitchDeg).toBeGreaterThanOrEqual(6);
    expect(climbPitchDeg).toBeLessThanOrEqual(9);
    expect(descentPitchDeg).toBeLessThanOrEqual(-4);
    expect(descentPitchDeg).toBeGreaterThanOrEqual(-7);

    expect(computeClimbThrottleOffset(limits.climbMps, limits)).toBeCloseTo(0.12, 6);
    expect(computeClimbThrottleOffset(-limits.descentMps, limits)).toBeCloseTo(-0.15, 6);

    expect(computeAltitudeMode(4000, 12000, 200)).toBe('CLB');
    expect(computeAltitudeMode(12000, 4000, -200)).toBe('DES');
    expect(computeAltitudeMode(12000, 12000, 0)).toBe('ALT');

    let alt = limits.cruiseM - 800;
    let vs = 0;
    const dt = 1 / 60;
    for (let step = 0; step < 60 * 55; step += 1) {
      vs = damp(vs, computeTargetVerticalSpeedMps(alt, limits.cruiseM, limits), 1.65, dt);
      alt += vs * dt;
    }
    expect(alt).toBeCloseTo(limits.cruiseM, 2);

    for (const heading of [0, 44, 90, 180, 270, 335]) {
      expect(headingDegFromYaw(yawRadFromHeadingDeg(heading))).toBeCloseTo(heading, 6);
    }
  });
});
