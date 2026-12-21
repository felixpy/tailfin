import { withBaseUrl } from '@engine/core/asset-url';
import { ASSET_BASE } from '@/config/constants';
import type { LiveryId } from '@/config/liveries.catalog';
import type { PaintRig, Surface } from '../../flight-livery';

/**
 * A350-1000 liveries are painted atlases in the model's own UV layout (handoff/MODEL.md):
 * body 2356×2048 (material Skin), wing 2048×2048 (Wing), gear 1024×1024 (Gear).
 * A livery without a wing or gear atlas keeps the model's baked ones.
 */
export interface LiveryImages {
  readonly body: CanvasImageSource;
  readonly wing?: CanvasImageSource;
  readonly gear?: CanvasImageSource;
}

type Art = { readonly body: string; readonly wing?: string; readonly gear?: string };
export const A350_LIVERY_DIR = 'aircraft/a350-1000/liveries';

/** Liveries with art files. The house livery is the one baked into the model and has no entry. */
export const A350_LIVERY_ART: { readonly [Id in LiveryId]?: Art } = {
  // Tailfin's factory A350 finish (Midnight Gold, N350FX) painted into our atlases; gear stays the model's own.
  'tailfin-original': { body: 'tailfin-original.body.webp', wing: 'tailfin-original.wing.webp' },
  'cathay-pacific': {
    body: 'cathay-pacific.body.webp',
    wing: 'cathay-pacific.wing.webp',
    gear: 'cathay-pacific.gear.webp',
  },
  delta: { body: 'delta.body.webp', wing: 'delta.wing.webp', gear: 'delta.gear.webp' },
  lufthansa: {
    body: 'lufthansa.body.webp',
    wing: 'lufthansa.wing.webp',
    gear: 'lufthansa.gear.webp',
  },
  'qatar-airways': {
    body: 'qatar-airways.body.webp',
    wing: 'qatar-airways.wing.webp',
    gear: 'qatar-airways.gear.webp',
  },
  'turkish-airlines': {
    body: 'turkish-airlines.body.webp',
    wing: 'turkish-airlines.wing.webp',
    gear: 'turkish-airlines.gear.webp',
  },
  // Tailfin's own factory finish (Midnight Gold with its creator marks) repainted onto this model's UV layout.
  // It has no gear paint, so the model's gear atlas is kept. The marks are baked in.
  midnight: { body: 'tailfin-original.body.webp', wing: 'tailfin-original.wing.webp' },
};

export const ATLAS = {
  body: { width: 2356, height: 2048 },
  wing: { width: 2048, height: 2048 },
  gear: { width: 1024, height: 1024 },
} as const;

async function bitmap(file: string): Promise<ImageBitmap> {
  const url = withBaseUrl(ASSET_BASE + '/' + A350_LIVERY_DIR + '/' + file);
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) throw new Error(`HTTP ${response.status} loading livery ${url}`);
  return createImageBitmap(await response.blob(), {
    imageOrientation: 'from-image',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
}

async function loadArt(art: Art): Promise<LiveryImages> {
  const [body, wing, gear] = await Promise.all([
    bitmap(art.body),
    art.wing ? bitmap(art.wing) : undefined,
    art.gear ? bitmap(art.gear) : undefined,
  ]);
  return { body, ...(wing && { wing }), ...(gear && { gear }) };
}

/** Every livery's atlases are decoded before the airframe is handed over, so painting stays synchronous. */
export async function liveryRig(house: LiveryImages): Promise<PaintRig> {
  const sets = new Map<LiveryId, LiveryImages>(
    await Promise.all(
      Object.entries(A350_LIVERY_ART).map(
        async ([id, art]) => [id as LiveryId, await loadArt(art)] as const,
      ),
    ),
  );
  const surface = (key: keyof typeof ATLAS): Surface => ({
    ...ATLAS[key],
    field: 'paint',
    draw(ctx, finish) {
      const { width, height } = ATLAS[key];
      const image = sets.get(finish.livery)?.[key] ?? house[key]!;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
    },
  });
  return {
    surfaces: new Map<string, Surface>([
      ['Skin', surface('body')],
      ['Wing', surface('wing')],
      ['Gear', surface('gear')],
    ]),
  };
}
