import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { json } from 'node:stream/consumers';
import { pathToFileURL } from 'node:url';

function members(pages) {
  const people = new Map();
  for (const page of pages) {
    for (const user of page) {
      if (user.type !== 'User') continue;
      const { id, login, contributions } = user;
      assert(Number.isSafeInteger(id) && id > 0 && Number.isSafeInteger(contributions));
      assert.match(login, /^[a-zA-Z0-9-]+$/, 'Invalid login');
      people.set(id, { id, login, contributions });
    }
  }
  assert(people.size, 'No contributors found. Keeping the published gallery.');
  return [...people.values()].toSorted((a, b) => b.contributions - a.contributions || a.id - b.id);
}

function layout(count) {
  const [size, gap] = count > 150 ? [24, 2] : count > 50 ? [48, 3] : [64, 5];
  const step = size + gap;
  const columns = Math.min(count, Math.floor((830 - gap) / step));
  const width = columns * step + gap;
  const height = Math.ceil(count / columns) * step + gap;
  return { size, gap, step, columns, width, height };
}

function avatarUrl(id, pixels) {
  return `https://avatars.githubusercontent.com/u/${id}?s=${pixels}`;
}

async function avatar(user, pixels, request) {
  const response = await request(avatarUrl(user.id, pixels), {
    signal: AbortSignal.timeout(15_000),
    redirect: 'error',
  });
  assert(response.ok, `Avatar for ${user.login} returned ${response.status}`);
  const mime = response.headers.get('content-type')?.split(';')[0];
  assert(
    ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime),
    'Invalid avatar type',
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  assert(bytes.length > 0 && bytes.length < 1_000_000, 'Invalid avatar size');
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

const avatars =
  'https://raw.githubusercontent.com/felixpy/tailfin/refs/heads/codex/contributors/avatars';

export function insertProfiles(source, links) {
  const start = '<!-- contributors:start -->';
  const end = '<!-- contributors:end -->';
  const from = source.indexOf(start);
  const to = source.indexOf(end);
  assert(
    from >= 0 && to > from && source.lastIndexOf(start) === from && source.lastIndexOf(end) === to,
    'Expected exactly one contributor block',
  );
  return source.slice(0, from + start.length) + '\n\n' + links + '\n\n' + source.slice(to);
}

export async function gallery(pages, request = fetch) {
  const users = members(pages);
  const { size, gap, step, columns, width, height } = layout(users.length);
  const r = size / 2;
  const clip = `<defs><clipPath id="circle"><circle cx="${r}" cy="${r}" r="${r}"/></clipPath></defs>`;
  const images = [];
  // GitHub embeds the banner as an image, so each avatar must be self-contained.
  for (let i = 0; i < users.length; i += 6) {
    const batch = users.slice(i, i + 6);
    images.push(...(await Promise.all(batch.map((user) => avatar(user, size * 2, request)))));
  }
  const files = new Map();
  const portraits = users.map(({ id, login }, i) => {
    const x = gap + (i % columns) * step;
    const y = gap + Math.floor(i / columns) * step;
    const portrait = `<title>@${login}</title><image width="${size}" height="${size}" clip-path="url(#circle)" href="${images[i]}"/>`;
    files.set(
      `${id}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${clip}${portrait}</svg>\n`,
    );
    return `  <g transform="translate(${x} ${y})">${portrait}</g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title>Tailfin contributors</title>
  ${clip}
${portraits.join('\n')}
</svg>
`;
  // A change in commit rankings should not open a README update.
  const links = users
    .toSorted((a, b) => a.id - b.id)
    .map(
      ({ id, login }) =>
        `<a href="https://github.com/${login}"><img src="${avatars}/${id}.svg" width="${size}" height="${size}" alt="@${login}" title="@${login}"></a>`,
    )
    .join('\n');
  const profiles = users.map(
    ({ id, login }) =>
      `<a href="https://github.com/${login}"><img src="avatars/${id}.svg" width="40" height="40" alt=""> @${login}</a>`,
  );
  const readme = `# Tailfin contributors

Thank you for contributing to [Tailfin](https://github.com/felixpy/tailfin).

${profiles.join('\n\n')}
`;
  return { svg, files, links, readme, count: users.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { svg, files, links, readme, count } = await gallery(await json(process.stdin));
  const dir = process.argv[2] ?? 'exports/contributors';
  await mkdir(join(dir, 'site'), { recursive: true });
  for (const filename of ['README.md', 'README.zh-CN.md']) {
    const source = await readFile(filename, 'utf8');
    await writeFile(join(dir, 'site', filename), insertProfiles(source, links));
  }
  await mkdir(join(dir, 'avatars'), { recursive: true });
  for (const [filename, portrait] of files) {
    await writeFile(join(dir, 'avatars', filename), portrait);
  }
  await writeFile(join(dir, 'contributors.svg'), svg);
  await writeFile(join(dir, 'README.md'), readme);
  console.log(`Rendered ${count} contributors in ${dir}`);
}
