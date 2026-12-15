import { expect, it } from 'vitest';
import { gallery } from '../scripts/contributors.mjs';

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
