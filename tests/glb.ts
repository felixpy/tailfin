import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { ASSET_BASE } from '@/config/constants';
import { FLEET, type AircraftId } from '@/config/fleet.catalog';
import { parseGlb } from '../scripts/parse-glb.mjs';

export async function loadTestModel(id: AircraftId) {
  const { model, textures } = FLEET[id].assets;
  const base = 'public' + ASSET_BASE;
  const path = resolve(base, model);
  const images = new Set(Object.values(textures).map((file) => resolve(base, file)));
  return parseGlb(await readFile(path), async (uri) => {
    const image = resolve(dirname(path), decodeURIComponent(uri));
    if (!images.has(image)) throw new Error(id + ': undeclared texture ' + uri);
    return readFile(image);
  });
}

export function glbMetadata(raw: Buffer) {
  return JSON.parse(raw.toString('utf8', 20, 20 + raw.readUInt32LE(12))) as {
    nodes: { name?: string; translation?: number[]; extras?: Record<string, unknown> }[];
    extensionsUsed: string[];
    buffers: { uri?: string }[];
  };
}
