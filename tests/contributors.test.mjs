import { expect, it } from 'vitest';
import { gallery, insertProfiles } from '../scripts/contributors.mjs';

function person(id, contributions = 1) {
  return { id, login: `pilot-${id}`, contributions, type: 'User' };
}

function avatar(url) {
  return new Response(url, { headers: { 'content-type': 'image/png' } });
}

it('includes contributors across pages, skipping bots and duplicate users', async () => {
  const first = person(1);
  const second = person(2, 3);
  const result = await gallery(
    [
      [first, { ...person(3), type: 'Bot' }],
      [first, second],
    ],
    avatar,
  );
  expect(result.count).toBe(2);
  expect(result.svg).toContain('width="143" height="74"');
  expect(result.svg).toContain('translate(5 5)"><title>@pilot-2');
  expect(result.svg).toContain('translate(74 5)"><title>@pilot-1');
  expect(result.svg.match(/href="data:image\/png;base64,/g)).toHaveLength(2);
  expect(result.svg).not.toContain('avatars.githubusercontent.com');
  expect(result.readme).toContain('href="https://github.com/pilot-2"');
  expect(result.readme).not.toContain('pilot-3');
});

it('keeps publication stable when counts change without changing rank', async () => {
  const before = await gallery([[person(2), person(1)]], avatar);
  const after = await gallery([[person(1, 2), person(2)]], avatar);
  expect(after).toEqual(before);
});

it('wraps a full row without dropping the last contributor', async () => {
  const users = Array.from({ length: 12 }, (_, i) => person(i + 1));
  const { svg } = await gallery([users], avatar);
  expect(svg).toContain('height="143"');
  expect(svg).toContain('translate(5 74)"><title>@pilot-12');
});

it('fails before publishing an empty, unsafe or incomplete gallery', async () => {
  await expect(gallery([[]], avatar)).rejects.toThrow('No contributors');
  await expect(gallery([[{ ...person(1), login: 'bad"><tag' }]], avatar)).rejects.toThrow(
    'Invalid login',
  );
  const users = [[person(1)]];
  await expect(gallery(users, () => new Response(null, { status: 503 }))).rejects.toThrow('503');
  await expect(gallery(users, () => new Response('<svg/>'))).rejects.toThrow('Invalid avatar type');
});

it('gives each profile a separately linked, round portrait with a stable asset URL', async () => {
  const first = await gallery([[person(2, 3), person(1)]], avatar);
  const updated = await gallery([[person(1, 4), person(2)]], () => avatar('new picture'));
  expect(updated.links).toBe(first.links);
  expect(updated.files.get('1.svg')).not.toBe(first.files.get('1.svg'));
  expect(first.files.size).toBe(2);
  for (const id of [1, 2]) {
    const link = first.links.split('\n')[id - 1];
    expect(link).toContain(`<a href="https://github.com/pilot-${id}"><img`);
    expect(link).toContain(`/avatars/${id}.svg"`);
    expect(link).toContain(`alt="@pilot-${id}"`);
    expect(first.files.get(`${id}.svg`)).toContain('clip-path="url(#circle)"');
    expect(first.files.get(`${id}.svg`)).toContain('href="data:image/png;base64,');
  }
});

it('leaves avatar height intrinsic to avoid GitHub’s tinted image placeholder', async () => {
  const { links, readme } = await gallery([[person(1)]], avatar);
  for (const markup of [links, readme]) {
    expect(markup).toContain(' width="');
    expect(markup).not.toContain(' height="');
  }
});

it('updates names, additions and removals without rewriting the surrounding copy', async () => {
  const previous = await gallery([[person(1), person(2)]], avatar);
  const next = await gallery([[{ ...person(1), login: 'renamed' }, person(3)]], avatar);
  const block = (links) =>
    `Intro\n<!-- contributors:start -->\n\n${links}\n\n<!-- contributors:end -->\n尾声`;
  const text = insertProfiles(block(previous.links), next.links);
  expect(text).toBe(block(next.links));
  expect(insertProfiles(text, next.links)).toBe(text);
  expect(text).toContain('github.com/renamed');
  expect(text).toContain('avatars/1.svg');
  expect(text).toContain('github.com/pilot-3');
  expect(text).not.toContain('pilot-2');
  for (const invalid of ['', text + text, '<!-- contributors:end --><!-- contributors:start -->']) {
    expect(() => insertProfiles(invalid, next.links)).toThrow('exactly one contributor block');
  }
});
