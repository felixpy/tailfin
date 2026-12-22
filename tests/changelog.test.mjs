import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, onTestFinished } from 'vitest';

const script = join(import.meta.dirname, '../scripts/changelog.mjs');
const prepareScript = join(import.meta.dirname, '../scripts/prepare-release.mjs');
const baseline = '# Changes\n\n## Unreleased\n\n<!-- commits:start -->\n\n<!-- commits:end -->\n';

function repository(initial = 'chore: initial commit') {
  const root = mkdtempSync(join(tmpdir(), 'tailfin-changelog-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'main');
  const env = {
    PATH: process.env.PATH,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Pilot',
    GIT_AUTHOR_EMAIL: 'pilot@example.com',
    GIT_COMMITTER_NAME: 'Pilot',
    GIT_COMMITTER_EMAIL: 'pilot@example.com',
    GIT_COMMITTER_DATE: '2026-06-10T15:30:00Z',
  };
  const options = { cwd, env, encoding: 'utf8', stdio: 'pipe' };
  execFileSync('git', ['init', '-q', '-b', 'main', cwd], { env });
  const git = (...args) => execFileSync('git', args, options).trim();
  const commit = (title, date = '2026-06-10T15:30:00Z') => {
    env.GIT_COMMITTER_DATE = date;
    git('commit', '-q', '--allow-empty', '-m', title);
    return git('rev-parse', 'HEAD');
  };
  const write = (text) => writeFileSync(join(cwd, 'CHANGELOG.md'), text);
  const read = () => readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8');
  const run = (...args) => execFileSync(process.execPath, [script, ...args], options);
  const prepare = (...args) => execFileSync(process.execPath, [prepareScript, ...args], options);
  const manifest = join(cwd, 'package.json');
  const version = () => JSON.parse(readFileSync(manifest, 'utf8')).version;
  writeFileSync(manifest, '{"version":"0.1.0"}\n');
  write(baseline);
  git('add', 'CHANGELOG.md', 'package.json');
  commit(initial);
  return { root, cwd, read, write, commit, run, git, options, prepare, version };
}

it('leaves the initial build to the handwritten notes and records the next feature', () => {
  const { commit, read, run } = repository('feat: introduce the simulator');
  run();
  expect(read()).toBe(baseline);
  commit('feat: add a new destination');
  run();
  expect(read()).toContain('### Features\n\n- add a new destination');
  expect(read()).not.toContain('introduce the simulator');
});

it('groups by type and links each user-facing change once, preserving existing notes', () => {
  const { commit, read, write, run } = repository();
  const old = '\n## 0.0.1\n\n- Handwritten notes\n';
  write(baseline + old);
  const hash = commit('feat(camera): add wing view');
  commit('docs: explain controls');
  commit('fix(docs): update contributor portraits');
  commit('refactor!: change input mapping');
  commit('fix(audio): restore cabin sound');
  commit('chore: remove format\n\nBREAKING CHANGE: import older files first');
  commit('perf: cache map tiles', '2026-06-10T19:30:00-07:00');
  const preview = run('--dry-run');
  expect(read()).toBe(baseline + old);
  expect(preview).toContain('### Performance\n\n- cache map tiles');
  expect(preview).toContain('### Breaking changes');
  expect(preview).toContain('change input mapping');
  expect(preview).toContain('remove format');
  expect(preview).toContain('### Features\n\n- **camera** · add wing view');
  expect(preview).toContain('github.com/felixpy/tailfin/commit/' + hash);
  expect(preview).toContain('### Fixes\n\n- **audio** · restore cabin sound');
  expect(preview).not.toMatch(/explain controls|initial commit|import older|portraits/);
  expect(preview.match(/\/commit\//g)).toHaveLength(5);
  run();
  expect(read()).toBe(preview);
  commit('chore: update changelog');
  run();
  expect(read()).toBe(preview);
  expect(read().endsWith(old)).toBe(true);
});

it('skips merges and maintenance while retaining the original change and its revert', () => {
  const { git, commit, run, read } = repository();
  commit('test: improve coverage');
  run();
  expect(read()).toBe(baseline);
  git('switch', '-qc', 'wing');
  const hash = commit('feat: add camera');
  git('switch', '-q', 'main');
  git('merge', '--no-ff', '-qm', 'feat: merge camera branch', 'wing');
  commit('Revert "feat: add camera"\n\nThis reverts commit ' + hash + '.');
  run();
  expect(read()).not.toContain('merge camera branch');
  expect(read()).toContain('### Reverts\n\n- feat: add camera');
  expect(read().match(/\/commit\//g)).toHaveLength(2);
});

it('treats commit titles as untrusted text and keeps consecutive runs stable', () => {
  const { commit, run, read } = repository();
  commit('fix(a*b): 修复 ![foo](file) <img src="bad"> @anyone <!-- commits:end -->');
  run();
  const result = read();
  expect(result).toContain('修复');
  expect(result).not.toMatch(/!\[foo\]|<img|@anyone|a\*b/);
  run();
  expect(read()).toBe(result);
});

it('refuses to overwrite handwritten notes if generation markers are damaged', () => {
  const { write, run, read } = repository();
  write(baseline + '<!-- commits:end -->');
  expect(() => run()).toThrow(/one pair of commit markers/);
  expect(read()).toBe(baseline + '<!-- commits:end -->');
  write(baseline.replace('## Unreleased', '## Unreleased\n\n## 0.0.1'));
  expect(() => run()).toThrow(/Keep commit markers/);
});

it('rejects a partial history before replacing previous entries', () => {
  const { git, commit, cwd, root, options } = repository();
  commit('feat: new view');
  const shallow = join(root, 'shallow');
  git('clone', '-q', '--depth=1', pathToFileURL(cwd).href, shallow);
  expect(() => execFileSync(process.execPath, [script], { ...options, cwd: shallow })).toThrow(
    /full Git history/,
  );
  expect(readFileSync(join(shallow, 'CHANGELOG.md'), 'utf8')).toBe(baseline);
});

it('limits drafts to changes since the latest reachable stable release, including beta work', () => {
  const { git, commit, run } = repository();
  commit('feat: old plane');
  git('tag', 'v0.1.0');
  git('switch', '-qc', 'other');
  commit('feat: parallel development');
  git('tag', 'v8.0.0');
  git('switch', '-q', 'main');
  commit('feat: add hangar');
  git('tag', 'v0.2.0-beta.1');
  commit('fix: restore clouds');
  const preview = run('--dry-run');
  expect(preview).toContain('add hangar');
  expect(preview).toContain('restore clouds');
  expect(preview).not.toMatch(/old plane|parallel development/);
});

it('previews and promotes only curated notes for the first release, without changing Git', () => {
  const { git, commit, run, write, read, prepare, version } = repository();
  const hash = commit('feat: implementation details');
  const highlights = '### Highlights\n\n- Fly above the Alps.';
  write(baseline.replace('<!-- commits:start -->', highlights + '\n\n<!-- commits:start -->'));
  run();
  const before = read();
  const preview = prepare('0.1.0', '--dry-run');
  expect(read()).toBe(before);
  expect(preview).toBe(baseline + '\n## 0.1.0\n\n' + highlights + '\n');
  prepare('0.1.0');
  expect(read()).toBe(preview);
  expect(version()).toBe('0.1.0');
  expect(git('rev-parse', 'HEAD')).toBe(hash);
  expect(git('tag', '--list')).toBe('');
});

it('prepares a beta and a stable release without rewriting history or dropping old notes', () => {
  const { commit, git, read, prepare, version } = repository();
  git('tag', 'v0.1.0');
  commit('feat: add flight view');
  prepare('0.2.0-beta.1');
  const beta = read().slice(baseline.length);
  expect(beta).toContain('## 0.2.0-beta.1');
  expect(version()).toBe('0.2.0-beta.1');
  git('add', 'CHANGELOG.md', 'package.json');
  commit('chore(release): prepare beta');
  git('tag', 'v0.2.0-beta.1');
  commit('fix: avoid clipping');
  prepare('0.2.0');
  expect(read().endsWith(beta)).toBe(true);
  expect(read().slice(0, -beta.length)).toMatch(/## 0.2.0[^]*add flight view[^]*avoid clipping/);
  expect(version()).toBe('0.2.0');
});

it('increments package versions and fails safely on stale drafts, downgrades and existing tags', () => {
  const { commit, git, read, prepare, version, run } = repository();
  expect(() => prepare('patch')).toThrow(/Write release notes/);
  commit('feat: add a route');
  run();
  commit('fix: fix the turn');
  const stale = read();
  expect(() => prepare('patch')).toThrow(/refresh the draft/);
  expect(read()).toBe(stale);
  run();
  prepare('minor');
  expect(version()).toBe('0.2.0');
  const old = read();
  git('tag', 'v0.3.0');
  expect(() => prepare('minor')).toThrow(/Tag already exists/);
  expect(() => prepare('0.1.0')).toThrow(/newer/);
  expect(() => prepare('1.0.0-beta.0')).toThrow(/release version/);
  expect(() => prepare('1.0.0-beta.256')).toThrow(/255/);
  expect(() => prepare('1.65536.0')).toThrow(/65535/);
  expect(read()).toBe(old);
  expect(version()).toBe('0.2.0');
});

it('compares beta versions numerically even when no stable release exists', () => {
  const { commit, git, read, prepare, version } = repository();
  commit('feat: first preview');
  prepare('0.1.0-beta.2');
  git('tag', 'v0.1.0-beta.2');
  git('tag', 'v0.1.0-beta.9');
  const old = read();
  expect(() => prepare('0.1.0-beta.3')).toThrow(/newer/);
  expect(read()).toBe(old);
  prepare('0.1.0-beta.10');
  expect(version()).toBe('0.1.0-beta.10');
  expect(read().endsWith(old.slice(baseline.length))).toBe(true);
});
