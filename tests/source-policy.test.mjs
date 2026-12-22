import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { uiCopyIssues } from '../scripts/ui-copy.mjs';
import {
  assertAcyclic,
  checkFlightImport,
  checkPresentationImport,
  checkStorageAccess,
  checkUiControl,
  isValueImport,
} from '../scripts/source-boundaries.mjs';

const parse = (code) => ts.createSourceFile('Example.tsx', code, ts.ScriptTarget.Latest, true);
function scan(code, check) {
  function visit(node) {
    check(node);
    ts.forEachChild(node, visit);
  }
  visit(parse(code));
}

describe('UI copy review', () => {
  it.each([
    '<Button>Resume flight</Button>',
    '<Button aria-label="恢复飞行" />',
    '<Input placeholder={"飛行場"} />',
    '<Panel title={loading ? t("status.loading") : "Ready"} />',
    '<p>{open && "Close"}</p>',
    '<Button>{`Visit ${name}`}</Button>',
    '<span>{`${time} hours`}</span>',
    '<Toggle detail={value ?? "Unknown state"} />',
    '<img alt="Vue aérienne" />',
  ])('rejects a visible literal in %s', (code) => {
    expect(uiCopyIssues(parse(code))).toHaveLength(1);
  });
  it('allows data, keys, translated values, aviation codes, real units and credits', () => {
    const jsx =
      '<Button className="lead" title={t("button.fly")} onClick={()=>pick("sky-clear")}><kbd>K</kbd><kbd>Space</kbd><kbd>Shift + Space</kbd><kbd>1</kbd>{speed} kt <span>QNH</span><span>AGL</span><span>V/S</span> {t("atlas.fly")}</Button>';
    expect(uiCopyIssues(parse(jsx))).toEqual([]);
  });
});

describe('UI controls', () => {
  it.each([
    '<button>{label}</button>',
    '<input type="range" />',
    '<select />',
    '<textarea />',
    '<div role="button" />',
    '<span role={"switch"} />',
    'document.createElement("input")',
    'React.createElement("button")',
    'createElement("textarea")',
  ])('directs %s to the SDK', (code) => {
    expect(() => scan('const view =\n' + code, checkUiControl)).toThrow(
      /Example\.tsx:2 .*@ui-sdk\/react/,
    );
  });
  it('allows shared controls, semantic markup and non-control factories', () => {
    const code = `
      <dialog><form><Button role="button"><kbd>G</kbd></Button><Toggle />
        <UI.Input /><a href={url} /><p role="alert">{message}</p>
      </form></dialog>;
      document.createElement('canvas');
      querySelector('button');
    `;
    expect(() => scan(code, checkUiControl)).not.toThrow();
  });
});

describe('Module policy', () => {
  it.each([
    'localStorage.getItem("key")',
    'window.sessionStorage.setItem("key","")',
    'indexedDB.open("app")',
    'globalThis.caches.keys()',
    'window["localStorage"]',
  ])('keeps raw storage inside its adapters (%s)', (code) => {
    const check = (file) => scan(code, (node) => checkStorageAccess(file, node));
    expect(() => check('src/ui/Menu.tsx')).toThrow('typed store');
    expect(() => check('src/platform/storage/test.ts')).not.toThrow();
  });
  it.each([
    ['import type { Flight } from "./flight"', false],
    ['import { type Flight } from "./flight"', false],
    ['export type { Flight } from "./flight"', false],
    ['export { type Flight } from "./flight"', false],
    ['export { Flight } from "./flight"', true],
    ['import "./flight"', true],
    ['import {} from "./flight"', true],
    ['export {} from "./flight"', true],
    ['export * from "./flight"', true],
    ['import { step, type Flight } from "./flight"', true],
  ])('classifies %s', (code, runtime) => {
    expect(isValueImport(parse(code).statements[0])).toBe(runtime);
  });
  it('reports the cycle without unrelated entry points', () => {
    const graph = new Map([
      ['entry', ['a', 'b']],
      ['a', ['b']],
      ['b', ['c']],
    ]);
    expect(() => assertAcyclic(graph)).not.toThrow();
    graph.set('c', ['a']);
    expect(() => assertAcyclic(graph)).toThrow('Circular runtime dependency a → b → c → a');
  });
  it('keeps domain state locale-neutral and non-English packs lazy', () => {
    const pack = 'src/i18n/messages/ko.ts';
    expect(() => checkPresentationImport('src/navigation/search.ts', pack, false)).toThrow(
      'domain code',
    );
    expect(() => checkPresentationImport('src/i18n/catalog.ts', pack, true)).toThrow(
      'eagerly loads',
    );
    expect(() => checkPresentationImport('src/i18n/catalog.ts', pack, false)).not.toThrow();
    expect(() =>
      checkPresentationImport('src/i18n/messages/ja.ts', 'src/i18n/places/ko.ts', true),
    ).toThrow('bypasses');
    expect(() => checkPresentationImport(pack, 'src/i18n/places/ko.ts', true)).not.toThrow();
  });
});

describe('Simulation dependencies', () => {
  const module = 'src/aircraft/models/sample/assemble.ts';
  const plugin = 'src/plugins/builtin/glider/vehicle.ts';
  it.each([
    ['src/gameplay/course.ts', 'three/webgpu'],
    ['src/simulation/solver.ts', 'react'],
    ['src/simulation/solver.ts', 'src/simulation/flight-input.ts'],
    ['src/gameplay/session.ts', 'src/app/create-flight.ts'],
    ['src/ui/Hangar.tsx', module],
    [plugin, 'src/aircraft/registry.ts'],
    [plugin, 'src/plugins/builtin/parachute/rider.ts'],
    ['src/ui/Hangar.tsx', plugin],
    ['src/plugins/catalog.ts', plugin],
  ])('rejects %s → %s', (from, to) => {
    expect(() => checkFlightImport(from, to)).toThrow(from);
  });

  it.each([
    ['src/simulation/solver.ts', 'src/config/flight-profiles.ts'],
    ['src/simulation/solver.ts', 'src/engine/core/math.ts'],
    ['src/gameplay/course.ts', 'src/gameplay/session.ts'],
    ['src/aircraft/registry.ts', module],
    [plugin, 'src/plugins/builtin/glider/motion.ts'],
    [plugin, 'src/plugins/sdk/index.ts'],
    [plugin, 'three/webgpu'],
    ['src/plugins/catalog.ts', 'src/plugins/builtin/glider/manifest.ts'],
    ['src/simulation/flight-dynamics.ts', 'three/webgpu'],
    ['src/simulation/adapters/rotor-scene.ts', 'three/webgpu'],
    ['src/simulation/camera-adapter.ts', 'three/webgpu'],
  ])('allows %s → %s', (from, to) => {
    expect(() => checkFlightImport(from, to)).not.toThrow();
  });
});
