import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { riders, vehicles } from '@/plugins/catalog';
import { catalogModule } from '../scripts/catalog-module.mjs';
import { assemble, requiredMedia, sources, validateMedia } from '../scripts/build-with-plugins.mjs';

it('allows a code-only traffic package without a dummy assets folder', async ({
  onTestFinished,
}) => {
  const { root } = await fixture(onTestFinished);
  await assemble(root, sources(['northern-pass=tests/fixtures/northern-pass']));
  const {
    module: { extensions },
  } = await catalogModule(root, 'plugins/extensions.ts');
  const [pack] = extensions;
  expect(pack.formations.staircase.slot(1, 2, 100)).toEqual([100, -40, 75]);
  expect(pack.worldEvents['north-patrol'].encounter({ lat: 63, altitudeM: 8100 }).vehicle).toBe(
    'c-17',
  );
  expect(
    pack.trafficProviders['south-coast'].sample({ lat: 63.5, lon: -19.2, elapsed: 0 }),
  ).toHaveLength(1);
  await validateMedia(root, extensions);
});

it.each([
  [[], 'node scripts/build-with-plugins.mjs'],
  [['../gliders=./source'], 'node scripts/build-with-plugins.mjs'],
  [['wyverns=./pack'], 'Duplicate package wyverns'],
  [['crew=../one', 'crew=../two'], 'Duplicate package crew'],
])('rejects empty, unsafe or conflicting plugin names %j', (args, error) => {
  expect(() => sources(args)).toThrow(error);
});

async function fixture(onTestFinished) {
  const tmp = await mkdtemp(join(tmpdir(), 'tailfin-plugins-'));
  onTestFinished(() => rm(tmp, { recursive: true, force: true }));
  const root = join(tmp, 'host');
  async function pack(id) {
    const dir = join(tmp, id);
    await mkdir(join(dir, 'src'), { recursive: true });
    await mkdir(join(dir, 'assets/skin'), { recursive: true });
    await writeFile(join(dir, 'src/manifest.ts'), "export default { id: '" + id + "' };");
    await writeFile(join(dir, 'assets/skin/hangar.webp'), id);
    return id + '=' + dir;
  }
  return { tmp, root, pack };
}

it('stages multiple checkouts in argument order without replacing either source', async ({
  onTestFinished,
}) => {
  const { root, pack, tmp } = await fixture(onTestFinished);
  const args = [await pack('gliders'), await pack('crew')];
  await assemble(root, sources(args));
  const catalog = await readFile(join(root, 'src/plugins/extensions.ts'), 'utf8');
  expect(catalog).toContain("import pack0 from './builtin/gliders/manifest'");
  expect(catalog).toContain('[pack0, pack1] as const');
  for (const id of ['gliders', 'crew']) {
    expect(await readFile(join(root, 'src/plugins/builtin', id, 'manifest.ts'), 'utf8')).toBe(
      await readFile(join(tmp, id, 'src/manifest.ts'), 'utf8'),
    );
    expect(
      await readFile(join(root, 'public/assets/plugins', id, 'skin/hangar.webp'), 'utf8'),
    ).toBe(id);
  }
});

it('rejects links and unrelated files in the packaged asset tree', async ({ onTestFinished }) => {
  const { tmp, root, pack } = await fixture(onTestFinished);
  const crew = await pack('crew');
  await symlink(join(tmp, 'crew/src/manifest.ts'), join(tmp, 'crew/assets/alias.glb'));
  await expect(assemble(root, sources([crew]))).rejects.toThrow('Unexpected package file');
  const other = await pack('gliders');
  await writeFile(join(tmp, 'gliders/assets/track.js'), '');
  await expect(assemble(root, sources([other]))).rejects.toThrow('Unexpected package file');
});

it('checks the decoded scene for every entry sharing one model', async () => {
  const model = 'plugins/wyverns/vesper.glb';
  const fly = (joint) => ({
    assets: { model, requiredNodes: [joint] },
    art: 'plugins/wyverns/vesper',
    camera: { cockpit: {} },
  });
  const pack = {
    vehicles: { first: fly('Skull'), second: fly('Seat') },
    riders: {
      guide: {
        assets: { model: 'plugins/astronaut/astronaut.glb', requiredNodes: ['Nape'] },
        covers: { first: 'plugins/astronaut/vesper' },
      },
    },
  };
  await validateMedia('.', [pack]);
  pack.vehicles.second = fly('LostAnchor');
  await expect(validateMedia('.', [pack])).rejects.toThrow(model + ' is missing LostAnchor');
});

it('requires both views of a pairing whether the vehicle or the rider supplies them', () => {
  const { covers } = requiredMedia([{ vehicles, riders }]);
  for (const prefix of ['plugins/wyverns/vesper/pilot', 'plugins/astronaut/vesper']) {
    expect(covers).toContain(prefix + '.webp');
    expect(covers).toContain(prefix + '-saddle.webp');
    for (const key of ['rime', 'verdigris']) {
      expect(covers).toContain(prefix + '-' + key + '.webp');
      expect(covers).toContain(prefix + '-' + key + '-saddle.webp');
      expect(covers).toContain('plugins/wyverns/vesper/hangar-' + key + '-saddle.webp');
    }
  }
});

it('rejects a missing or mislabeled packaged image before building the site', async ({
  onTestFinished,
}) => {
  const { root } = await fixture(onTestFinished);
  const pack = {
    vehicles: {},
    riders: { guide: { assets: { model: 'a.glb', requiredNodes: [] }, covers: { kite: 'kite' } } },
  };
  await mkdir(join(root, 'public/assets'), { recursive: true });
  const model = join(root, 'public/assets/a.glb');
  await writeFile(model, 'invalid');
  await expect(validateMedia(root, [pack])).rejects.toThrow('Invalid GLB a.glb');
  await writeFile(model, await readFile('public/assets/plugins/astronaut/astronaut.glb'));
  await expect(validateMedia(root, [pack])).rejects.toThrow('kite.webp');
  await writeFile(join(root, 'public/assets/kite.webp'), 'invalid');
  await expect(validateMedia(root, [pack])).rejects.toThrow('Invalid WebP kite.webp');
});

it('resolves value imports from the staged SDK in external manifests', async ({
  onTestFinished,
}) => {
  const { tmp, root, pack } = await fixture(onTestFinished);
  const arg = await pack('crew');
  await mkdir(join(root, 'src/plugins/sdk'), { recursive: true });
  await writeFile(
    join(root, 'src/plugins/sdk/biped-joints.ts'),
    "export const bipedJoints = ['Fitted'];",
  );
  await writeFile(
    join(tmp, 'crew/src/manifest.ts'),
    "import { bipedJoints } from '@/plugins/sdk/biped-joints'; export default {id:'crew',joints:bipedJoints};",
  );
  await assemble(root, sources([arg]));
  const { module } = await catalogModule(root, 'plugins/extensions.ts');
  expect(module.extensions).toEqual([{ id: 'crew', joints: ['Fitted'] }]);
});
