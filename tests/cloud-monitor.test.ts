// @vitest-environment jsdom
import * as T from 'three/webgpu';
import { texture, vec3 } from 'three/tsl';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createAtmosphereUniforms, MARCH_ITERS } from '@/atmosphere/atmosphere-uniforms';
import { buildMonitorCloudNode } from '@/atmosphere/clouds/cloud-monitor';
import { createGlazingPanorama } from '@/atmosphere/clouds/cloud-panorama';
import { buildCloudRaymarchMaterial } from '@/atmosphere/clouds/cloud-raymarch-shader';
import { createCloudVolume } from '@/atmosphere/clouds/cloud-volume';
import { createSkyPalette } from '@/atmosphere/sky-shader';
import { WEATHER_STYLES } from '@/config/weather.presets';

function compilable(builder: T.WGSLNodeBuilder): builder is T.WGSLNodeBuilder & {
  build(): void;
  fragmentShader: string;
  uniforms: { fragment: { node: unknown; value: unknown; name: string }[] };
} {
  return 'build' in builder && typeof builder.build === 'function';
}

function monitor(reversedDepthBuffer: boolean) {
  const renderer = new T.WebGPURenderer({
    canvas: document.createElement('canvas'),
    reversedDepthBuffer,
  });
  const camera = new T.PerspectiveCamera(57, 16 / 9, 0.2, 350_000);
  const u = createAtmosphereUniforms({
    sunDirection: new T.Vector3(0, 1, 0),
    palette: createSkyPalette(),
    initStyle: WEATHER_STYLES['golden-cumulus'],
    initCoverage: 0.6,
    initWeather: 'golden-cumulus',
    initCamMode: 'cockpit',
    initSpawnX: 0,
    initSpawnZ: 0,
    initAltMeters: 10_000,
    weatherTexture: new T.DataTexture(),
    noise3DTexture: new T.Data3DTexture(),
    detail3DTexture: new T.Data3DTexture(),
  });
  const volume = createCloudVolume(u);
  const depth = new T.DepthTexture(512, 288, T.FloatType);
  const scene = new T.RenderTarget(512, 288, { type: T.HalfFloatType, depthTexture: depth });
  const material = new T.NodeMaterial();
  onTestFinished(() => {
    vi.restoreAllMocks();
    scene.dispose();
    material.dispose();
    volume.dispose();
    u.noise3DTexture.dispose();
    u.detail3DTexture.dispose();
    u.weatherTexture.dispose();
    return renderer.dispose();
  });
  const errors = vi.spyOn(console, 'error');
  material.fragmentNode = buildMonitorCloudNode(u, volume, scene.texture, depth, camera);
  vi.spyOn(renderer, 'hasFeature').mockReturnValue(false);
  Reflect.deleteProperty(renderer, '_bindings');
  function compile(pass: T.NodeMaterial) {
    const quad = new T.QuadMesh(pass);
    const builder = new T.WGSLNodeBuilder(quad, renderer);
    builder.camera = quad.camera;
    if (!compilable(builder)) throw new Error('Missing shader builder');
    builder.build();
    expect(errors).not.toHaveBeenCalled();
    return { shader: builder.fragmentShader, bindings: builder.uniforms.fragment };
  }
  return {
    ...compile(material),
    compile,
    renderer,
    camera,
    volume,
    u,
    scene,
    depth,
  };
}

function glazing() {
  const fixture = monitor(true);
  const { renderer, u, volume, compile } = fixture;
  const panorama = createGlazingPanorama(u, volume);
  onTestFinished(() => panorama.dispose());
  function pane(ray: T.Node<'vec3'>) {
    const glass = new T.NodeMaterial();
    onTestFinished(() => glass.dispose());
    glass.fragmentNode = panorama.sample(ray, vec3(0.1, 0.3, 0.5));
    const { bindings, shader } = compile(glass);
    const textures = bindings.map((b) => b.value).filter((v) => v instanceof T.Texture);
    const inputs = bindings.map((b) => b.node);
    const request = inputs.find(
      (n): n is T.UniformNode<'float'> =>
        n instanceof T.UniformNode &&
        typeof n.value === 'number' &&
        n.updateType === T.NodeUpdateType.RENDER,
    );
    if (!request) throw new Error('Missing glazing update');
    return { textures, inputs, request, shader };
  }
  const glass = pane(vec3(0.6, 0, 0.8));
  const frame = new T.NodeFrame();
  frame.renderer = renderer;
  const draw = vi.spyOn(renderer, 'render').mockImplementation(() => {});
  function read(request = glass.request, camera?: T.PerspectiveCamera) {
    if (camera) frame.camera = camera;
    frame.renderId++;
    frame.updateNode(request);
    return request.value;
  }
  return { ...fixture, pane, glass, panorama, read, draw, update: () => panorama.update(renderer) };
}

it('tracks the external lens and the same weather field without any pilot history', () => {
  const { camera, bindings, u, scene, depth } = monitor(true);
  camera.position.set(4200, 8900, -2100);
  camera.lookAt(0, 0, 0);
  camera.fov = 31;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const values = bindings.map((binding) => binding.value);
  expect(values).toContain(camera.matrixWorld);
  expect(values).toContain(camera.projectionMatrixInverse);
  expect(values).toContain(depth);
  expect(values).toContain(scene.texture);
  const inputs = bindings.map((binding) => binding.node);
  for (const shared of [u.uCloudsEnabled, u.uWindOffset, u.uCloudFlow, u.uLightDir])
    expect(inputs).toContain(shared);
  for (const pilot of [
    u.uCamWorld,
    u.uCamProjInv,
    u.uPrevViewProj,
    u.uHistoryValid,
    u.uTemporalJitter,
    u.uCloudInvResolution,
    u.uResolveResolution,
  ])
    expect(inputs).not.toContain(pilot);
});

it('shares one 2D probe across panes without binding a raymarch to either pane', () => {
  const { pane, glass, u, renderer, read, draw, update } = glazing();
  const side = pane(vec3(-1, 0, 0));
  expect(side.request).toBe(glass.request);
  for (const { textures, inputs, shader } of [glass, side]) {
    expect(shader.match(/texture_2d</g)).toHaveLength(1);
    expect(shader).not.toMatch(/NaN|undefined|texture_3d|texture_depth_2d/);
    expect(textures).toHaveLength(1);
    expect(textures[0]).toBe(glass.textures[0]);
    expect(inputs).toContain(u.uCloudsEnabled);
    expect(inputs).not.toContain(u.uCameraPos);
  }
  draw.mockImplementation(() => {
    const target = renderer.getRenderTarget();
    if (!target) throw new Error('Probe rendered to screen');
    expect(target.width * target.height).toBeLessThanOrEqual(768 * 216);
    expect(target.texture).toBe(glass.textures[0]);
    expect(target.depthBuffer).toBe(false);
    expect(target.texture.type).toBe(T.HalfFloatType);
    expect(target.texture.wrapS).toBe(T.RepeatWrapping);
    expect(target.texture.generateMipmaps).toBe(false);
  });
  expect(read()).toBe(0);
  expect(read(side.request)).toBe(0);
  update();
  expect(draw).toHaveBeenCalledOnce();
  expect(read(side.request)).toBe(1);
});

it('isolates monitor, panorama and main lenses while reusing the cloud volume', () => {
  const {
    compile,
    u,
    volume,
    camera,
    depth,
    scene,
    bindings: monitorBindings,
    glass,
    read,
    draw,
    update,
  } = glazing();
  read();
  update();
  const quad = draw.mock.calls[0]?.[0];
  if (!(quad instanceof T.QuadMesh) || !(quad.material instanceof T.NodeMaterial))
    throw new Error('Missing glazing probe');
  const probe = compile(quad.material);
  expect(probe.shader).not.toMatch(/NaN|undefined/);
  const probeValues = probe.bindings.map((b) => b.value);
  const probeInputs = probe.bindings.map((b) => b.node);
  const fields = monitorBindings
    .map((b) => b.value)
    .filter((v) => v instanceof T.Texture && v !== scene.texture && v !== depth);
  expect(fields).toHaveLength(5);
  expect(probeValues.filter((v) => v instanceof T.Texture)).toHaveLength(fields.length);
  for (const field of fields) expect(probeValues).toContain(field);
  for (const shared of [u.uCameraPos, u.uWindOffset, u.uCloudFlow, u.uLightDir])
    expect(probeInputs).toContain(shared);
  for (const pilot of [
    u.uCamWorld,
    u.uCamProjInv,
    u.uPrevViewProj,
    u.uHistoryValid,
    u.uTemporalJitter,
  ])
    expect(probeInputs).not.toContain(pilot);
  expect(probeValues).not.toContain(camera.matrixWorld);
  expect(probeValues).not.toContain(camera.projectionMatrixInverse);
  const main = new T.NodeMaterial();
  const pilotDepth = new T.DepthTexture(1024, 576, T.FloatType);
  const pilotTarget = new T.RenderTarget(1024, 576, { depthTexture: pilotDepth });
  const ranks = new T.DataTexture();
  onTestFinished(() => {
    main.dispose();
    pilotTarget.dispose();
    ranks.dispose();
  });
  buildCloudRaymarchMaterial(main, null, u, texture(pilotDepth), () => vec3(1), ranks, volume);
  const { shader, bindings } = compile(main);
  for (const pass of [monitorBindings, probe.bindings, bindings]) {
    expect(pass.map((b) => b.node)).not.toContain(glass.request);
    expect(pass.map((b) => b.value)).not.toContain(glass.textures[0]);
  }
  const inputs = bindings.map((binding) => binding.node);
  for (const shared of [u.uCamWorld, u.uCamProjInv, u.uTemporalJitter])
    expect(inputs).toContain(shared);
  const values = bindings.map((binding) => binding.value);
  for (const field of fields) expect(values).toContain(field);
  expect(values).toContain(pilotDepth);
  expect(values).not.toContain(depth);
  expect(values).not.toContain(scene.texture);
  expect(values).not.toContain(camera.matrixWorld);
  expect(values).not.toContain(camera.projectionMatrixInverse);
  expect(shader).toContain('< ' + MARCH_ITERS + ';');
});

it('draws only on demand while clouds are active and waits between stable updates', () => {
  const { read, draw, update, u, panorama } = glazing();
  update();
  expect(draw).not.toHaveBeenCalled();
  expect(read()).toBe(0);
  update();
  expect(draw).toHaveBeenCalledOnce();
  u.uElapsed.value = 0.13;
  expect(read()).toBe(1);
  update();
  u.uElapsed.value = 0.14;
  update();
  expect(draw).toHaveBeenCalledOnce();
  read();
  update();
  expect(draw).toHaveBeenCalledTimes(2);
  panorama.reset();
  u.uCloudsEnabled.value = 0;
  expect(read()).toBe(0);
  update();
  u.uCloudsEnabled.value = 1;
  update();
  expect(draw).toHaveBeenCalledTimes(2);
  expect(read()).toBe(0);
  update();
  expect(draw).toHaveBeenCalledTimes(3);
});

it('resolves glass at room scale without reallocating on every zoom step', () => {
  const { renderer, draw, read, update, camera, glass } = glazing();
  const widths: number[] = [];
  draw.mockImplementation(() => {
    const target = renderer.getRenderTarget()!;
    expect(target.texture).toBe(glass.textures[0]);
    widths.push(target.width);
  });
  function zoom(height: number) {
    camera.focus = height * camera.projectionMatrix.elements[5] * 0.5;
    read(glass.request, camera);
    update();
  }
  zoom(900);
  zoom(41);
  zoom(12);
  zoom(33);
  zoom(43);
  zoom(65);
  expect(widths).toEqual([768, 2304, 768]);
});

it('refreshes early for substantial motion, sun changes and time reversal', () => {
  const { read, draw, update, u } = glazing();
  function visit() {
    read();
    update();
    return draw.mock.calls.length;
  }
  u.uElapsed.value = 1;
  expect(visit()).toBe(1);
  u.uCameraPos.value.x += 39;
  expect(visit()).toBe(1);
  u.uCameraPos.value.x += 2;
  expect(visit()).toBe(2);
  u.uLightDir.value.set(0.005, 1, 0).normalize();
  expect(visit()).toBe(2);
  u.uLightDir.value.set(0.02, 1, 0).normalize();
  expect(visit()).toBe(3);
  u.uElapsed.value = 0.99;
  expect(visit()).toBe(4);
});

it('restores the caller after an interrupted probe and retries without exposing an empty map', () => {
  const { renderer, scene, read, draw, update } = glazing();
  renderer.setRenderTarget(scene, 0, 1);
  renderer.setClearColor(0x4499bb, 0.25);
  renderer.autoClear = false;
  draw.mockImplementationOnce(() => {
    throw new Error('Interrupted probe');
  });
  read();
  expect(update).toThrow('Interrupted probe');
  expect(renderer.getRenderTarget()).toBe(scene);
  expect(renderer.getActiveMipmapLevel()).toBe(1);
  expect(renderer.getClearAlpha()).toBe(0.25);
  expect(renderer.autoClear).toBe(false);
  renderer.setRenderTarget(null);
  expect(read()).toBe(0);
  update();
  expect(draw).toHaveBeenCalledTimes(2);
  expect(renderer.getRenderTarget()).toBeNull();
  expect(read()).toBe(1);
});

it('resolves turbulent edges from the humidity field and revisits the first cloudy interval', () => {
  const { shader, bindings, u } = monitor(true);
  const detail = bindings.find((binding) => binding.value === u.detail3DTexture);
  if (!detail) throw new Error('Missing cloud erosion texture');
  const taps = new RegExp('texture(?:Load|SampleLevel)\\(\\s*' + detail.name + ',', 'g');
  expect(shader.match(taps)?.length).toBeGreaterThanOrEqual(3);
  expect(shader).toMatch(/\bcontinue;/);
  expect(shader.match(/for \(/g)).toHaveLength(1);
  expect(Number(shader.match(/i < (\d+);/)?.[1])).toBeLessThanOrEqual(36);
});

it.each([true, false])('clips the cloud march to opaque depth (reversed %s)', (reversed) => {
  const { shader } = monitor(reversed);
  expect(shader).not.toMatch(/NaN|undefined/);
  expect(shader).toMatch(reversed ? /\w+ <= 0\.0/ : /\w+ >= 1\.0/);
  expect(shader).toMatch(/= length\( \w+ \)/);
  expect(shader).toMatch(/min\( \w+, \( \w+ - \w+ \) \)/);
  expect(shader).toMatch(/output\.color = vec4<f32>\( \w+, 1\.0 \)/);
  expect(shader.match(/texture_depth_2d/g)).toHaveLength(1);
  expect(shader.match(/texture_2d</g)).toHaveLength(1);
  expect(shader.match(/texture_3d</g)).toHaveLength(5);
});
