import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUDIO_CREDITS, RECORDINGS } from '@/config/audio-profiles';
import { ASSET_BASE, CAMERA_SHOTS, CAMERA_MODE_BY_SHOT } from '@/config/constants';
import { DEFAULT_AIRCRAFT, FLEET, type AircraftDefinition } from '@/config/fleet.catalog';
import { WEATHER_OPTIONS } from '@/config/weather.presets';
import { GLOBAL_LANDMARKS } from '@/navigation';
import { destinationArt, FEATURED_IDS, weatherArt } from '@/navigation/flight-previews';
import { glbMetadata } from './glb';

const root = 'public' + ASSET_BASE + '/';
const file = (name: string) => readFileSync(root + name);
const fleet = Object.values(FLEET);
const artwork = new Set([
  ...fleet.flatMap(({ assets }) => Object.values(assets.textures)),
  ...fleet.map(({ art }) => art + '/hangar.webp'),
  ...fleet.filter(({ camera }) => camera.cockpit).map(({ art }) => art + '/cockpit.webp'),
  ...WEATHER_OPTIONS.map(({ id }) => weatherArt(id) + '.webp'),
  ...FEATURED_IDS.map((id) => destinationArt(id) + '.webp'),
]);
const recordings = new Set(Object.values(RECORDINGS));

describe('Flight assets', () => {
  it('matches every managed asset on disk to the runtime catalogs in both directions', () => {
    const expected = new Set([
      ...fleet.map(({ assets }) => assets.model),
      ...artwork,
      ...recordings,
      AUDIO_CREDITS,
    ]);
    const formats = new Set([...expected].map((name) => extname(name).toLowerCase()));
    const shipped = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((name) => formats.has(extname(name).toLowerCase()))
      .map((name) => name.replaceAll('\\', '/'));
    expect(new Set(shipped)).toEqual(expected);
  });
  it('keeps catalog identifiers stable and camera bindings complete', () => {
    const ids = GLOBAL_LANDMARKS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { lat, lon, recommendedAltM } of GLOBAL_LANDMARKS) {
      expect(Math.abs(lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(lon)).toBeLessThanOrEqual(180);
      expect(recommendedAltM).toBeGreaterThan(0);
    }
    for (const { id, mode } of CAMERA_SHOTS) expect(CAMERA_MODE_BY_SHOT[id]).toBe(mode);
    expect(new Set(CAMERA_SHOTS.map((c) => c.id)).size).toBe(CAMERA_SHOTS.length);
  });
  it('keeps models within a per-aircraft budget and validates every declared node', () => {
    expect(Object.hasOwn(FLEET, DEFAULT_AIRCRAFT)).toBe(true);
    for (const [id, definition] of Object.entries(FLEET)) {
      expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      const { assets, span, motion, camera, liveries }: AircraftDefinition = definition;
      const { model: name, requiredNodes: nodes, textures } = assets;
      expect(name, id).toMatch(/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.glb$/i);
      expect(new Set(nodes).size, id).toBe(nodes.length);
      expect(new Set(liveries).size, id).toBe(liveries.length);
      expect(
        [span, motion.cruiseKt, camera.formationSpanM].every((v) => Number.isFinite(v) && v > 0),
        id,
      ).toBe(true);
      const raw = file(name);
      let bytes = raw.length;
      for (const texture of new Set(Object.values(textures))) {
        expect(texture, id).toMatch(/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp$/i);
        bytes += file(texture).length;
      }
      expect(bytes, id).toBeLessThanOrEqual(10_000_000);
      expect(raw.toString('ascii', 0, 4)).toBe('glTF');
      expect(raw.readUInt32LE(4)).toBe(2);
      expect(raw.readUInt32LE(8)).toBe(raw.length);
      expect(raw.toString('ascii', 16, 20)).toBe('JSON');
      const doc = glbMetadata(raw);
      const names = new Set(doc.nodes.map((n) => n.name));
      expect(
        nodes.filter((n) => !names.has(n)),
        name,
      ).toEqual([]);
      expect(
        raw.length <= 512_000 || doc.extensionsUsed.includes('KHR_draco_mesh_compression'),
        name,
      ).toBe(true);
      expect(doc.buffers.every((buffer) => !buffer.uri)).toBe(true);
    }
  });
  it('ships valid WebP textures and previews for every featured location, aircraft and weather style', () => {
    for (const name of artwork) {
      const b = file(name);
      expect(b.toString('ascii', 0, 4), name).toBe('RIFF');
      expect(b.toString('ascii', 8, 12), name).toBe('WEBP');
      expect(b.readUInt32LE(4) + 8, name).toBe(b.length);
    }
  });
  it('credits each local recording', () => {
    const credits = file(AUDIO_CREDITS).toString();
    for (const name of recordings) {
      expect(file(name).length, name).toBeGreaterThan(1000);
      expect(credits, name).toContain(basename(name));
    }
  });
});
