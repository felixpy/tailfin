// @vitest-environment jsdom
import * as T from 'three/webgpu';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createViewportRenderer } from '@engine/three/viewport-renderer';

it('requests reversed depth at construction and composes only rigid camera transforms on the CPU', () => {
  const renderer = createViewportRenderer({
    canvas: document.createElement('canvas'),
    antialias: true,
  });
  const plane = new T.PlaneGeometry();
  const material = new T.MeshBasicNodeMaterial();
  const panel = new T.Mesh(plane, material);
  const row = new T.InstancedMesh(plane, material, 2);
  const camera = new T.PerspectiveCamera();
  onTestFinished(() => {
    vi.restoreAllMocks();
    plane.dispose();
    row.dispose();
    material.dispose();
    return renderer.dispose();
  });
  expect(renderer.reversedDepthBuffer).toBe(true);
  expect(renderer.backend).toMatchObject({ parameters: { reversedDepthBuffer: true } });
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
  Reflect.deleteProperty(renderer, '_bindings');
  function compilable(
    builder: T.WGSLNodeBuilder,
  ): builder is T.WGSLNodeBuilder & { build(): void; vertexShader: string } {
    return 'build' in builder && typeof builder.build === 'function';
  }
  function vertex(mesh: T.Mesh) {
    const builder = new T.WGSLNodeBuilder(mesh, renderer);
    builder.camera = camera;
    if (!compilable(builder)) throw new Error('Missing shader builder');
    builder.build();
    return builder.vertexShader;
  }
  expect(vertex(panel)).toContain('highpModelViewMatrix');
  expect(vertex(row)).not.toContain('highpModelViewMatrix');
});
