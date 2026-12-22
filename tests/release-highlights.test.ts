import { expect, it } from 'vitest';
import { releaseHighlights } from '@/platform/release';

it('extracts only hand-written highlights for one exact release, including previews', () => {
  const changelog = [
    '# Changelog',
    '## Unreleased',
    '### Highlights',
    '- Upcoming',
    '<!-- commits:start -->',
    '- An automatically generated commit',
    '<!-- commits:end -->',
    '## 0.1.0-beta.1',
    '### Highlights',
    '- Preview',
    '## 0.1.0',
    '### Highlights',
    '- First',
    '- Second',
    '### Compatibility',
    '- Requirements',
  ].join('\r\n');
  expect(releaseHighlights(changelog, 'Unreleased')).toEqual(['Upcoming']);
  expect(releaseHighlights(changelog, '0.1.0-beta.1')).toEqual(['Preview']);
  expect(releaseHighlights(changelog, '0.1.0')).toEqual(['First', 'Second']);
  expect(releaseHighlights(changelog, '0.1.1')).toEqual([]);
});
