import { Group } from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import { withBaseUrl } from '@engine/core/asset-url';
import { DisposableBag } from '@engine/core/disposable';
import { ASSET_BASE } from '@/config/constants';
import { orbitalActivities } from '@/plugins/builtin/selene/activities';
import { createPark } from '@/plugins/builtin/skypark/activities';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { activityArt, activityArtIds } from '@/plugins/sdk/activity-art';

vi.mock('@/plugins/builtin/skypark/jump', () => ({ createJump: () => ({}) }));
vi.mock('@/plugins/builtin/selene/quarters', () => ({ createQuarters: () => ({}) }));

it('links each built-in activity to its own bundled photograph', ({ onTestFinished }) => {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const context: VehicleContext = {
    id: 'selene',
    bag,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
    sampleElevation: () => 0,
    lighting: { sunElevation: 15, sunAzimuth: 160 },
    reduceFlashes: () => false,
  };
  const layouts = { 'sky-gate': gate, corona, nadir };
  const park = (id: keyof typeof layouts) =>
    createPark({ ...context, id, layout: layouts[id] }, new Group()).action.status().experiences ??
    [];
  const shared = (id: keyof typeof layouts) =>
    park(id).filter((e) => e.id !== 'quarters' && e.id !== 'promenade' && e.id !== 'bridge');
  expect(shared('corona')).toEqual(shared('sky-gate'));
  expect(shared('nadir')).toEqual(shared('sky-gate'));
  const art = new Set<string>();
  for (const id of ['sky-gate', 'corona', 'nadir', 'selene'] as const) {
    const entries =
      id === 'selene'
        ? (orbitalActivities(context, new Group()).action.status().experiences ?? [])
        : park(id);
    const ids = entries.map((e) => e.id);
    expect(ids.includes('promenade')).toBe(id === 'nadir');
    expect(ids.includes('bridge')).toBe(id !== 'selene');
    expect(ids).toContain('elevator');
    expect(ids).toContain('quarters');
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of entries) {
      const key =
        (entry.id === 'quarters' || entry.id === 'bridge') && id !== 'selene'
          ? entry.id + '-' + id
          : entry.id;
      expect(entry.image, id + ' ' + entry.id).toBe(
        withBaseUrl(ASSET_BASE + '/' + activityArt(key)),
      );
      art.add(key);
    }
  }
  expect([...art].toSorted()).toEqual(activityArtIds.toSorted());
});
