import { withBaseUrl } from '@engine/core/asset-url';
import { ASSET_BASE } from '@/config/constants';
import { RECORDINGS } from '@/config/audio-profiles';

export function recording(name: keyof typeof RECORDINGS) {
  const cache = new WeakMap<AudioContext, { clip?: AudioBuffer; retry: number }>();
  return function connect(ctx: AudioContext) {
    let entry = cache.get(ctx);
    if (!entry) {
      entry = { retry: 0 };
      cache.set(ctx, entry);
    }
    const state = entry;
    function take() {
      if (
        !(ctx.currentTime < state.retry) &&
        typeof window !== 'undefined' &&
        typeof fetch === 'function'
      ) {
        state.retry = Infinity;
        void fetch(withBaseUrl(ASSET_BASE + '/' + RECORDINGS[name]), { cache: 'no-cache' })
          .then(async (r) => (r.ok ? ctx.decodeAudioData(await r.arrayBuffer()) : undefined))
          .catch(() => undefined)
          .then((clip) => {
            if (clip) state.clip = clip;
            else state.retry = ctx.currentTime + 3;
          });
      }
      return state.clip;
    }
    take();
    return take;
  };
}
