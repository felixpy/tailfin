import type { ThreeWebGPUContext } from '@engine/three/ThreeWebGPUViewport';
import { createCameraMonitor } from './camera-monitor';
import { createContactShadow } from '@/camera/contact-shadow';
import { createWaterVolume } from '@/camera/water-volume';
import { defocus, farField } from '@/camera/depth-of-field';
import type { AtmosphereCloudsHandle, CameraMode } from '@/contracts';
import * as THREE from 'three/webgpu';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { fxaa } from 'three/examples/jsm/tsl/display/FXAANode.js';
import {
  convert,
  convertToTexture,
  max,
  mix,
  pass,
  renderOutput,
  screenSize,
  screenUV,
  uniform,
  vec2,
  vec4,
} from 'three/tsl';

export function terrainLens(camera: THREE.PerspectiveCamera, mode: CameraMode) {
  if (mode !== 'survey' && mode !== 'formation') return;
  return {
    distance: camera.focus,
    width: 2 * camera.focus * Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect),
  };
}

export function createFlightPipeline(ctx: ThreeWebGPUContext, atmosphere: AtmosphereCloudsHandle) {
  const { renderer, scene, camera, disposables } = ctx;
  const renderPipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const depthTexture = scenePass.renderTarget.depthTexture;
  if (renderer.reversedDepthBuffer && depthTexture) depthTexture.type = THREE.FloatType;
  const sceneColor = scenePass.getTextureNode('output');
  const depth = scenePass.getTextureNode('depth');
  const cloudComposite = atmosphere.createVolumetricCloudCompositeNode(sceneColor, depth, camera);
  const water = createWaterVolume(camera);
  const background = sceneColor.a.max(0);
  const contacts = createContactShadow(camera, depth);
  const shaded = contacts.apply(cloudComposite, water.boundary);
  const cloudTex = convertToTexture(water.apply(shaded, depth, background));
  const bloomPass = bloom(cloudTex, 0.14, 0.4, 1.55);
  renderPipeline.outputColorTransform = false;
  const output = renderOutput(
    vec4(cloudTex.rgb.add(bloomPass.rgb), 1),
    renderer.toneMapping,
    renderer.outputColorSpace,
  );
  const display = convertToTexture(vec4(output.rgb, cloudTex.a));
  const antialiased = convert(fxaa(display), 'vec4') as THREE.Node<'vec4'>;
  const mask = (x: number, y: number) => display.sample(screenUV.add(vec2(x, y).div(screenSize))).a;
  const silhouette = max(
    max(mask(-0.8, -0.8), mask(0.8, -0.8)),
    max(mask(-0.8, 0.8), mask(0.8, 0.8)),
  );
  const lens = uniform(new THREE.Vector2());
  const sharp = mix(display.rgb, antialiased.rgb, max(display.a, silhouette));
  const visibility = uniform(1);
  const image = farField(sharp, display, depth, background, lens);
  renderPipeline.outputNode = vec4(image.mul(visibility), 1);

  disposables.add(() => {
    display.dispose();
    bloomPass.dispose();
    cloudTex.dispose();
    scenePass.dispose();
    renderPipeline.dispose();
  });

  function drawOffscreen() {
    const target = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(target);
    }
  }
  return {
    drawOffscreen,
    monitor: createCameraMonitor(ctx, atmosphere),
    setWaterVolume: water.set,
    setContactShadow: contacts.set,
    render(blackout = 0) {
      visibility.value = 1 - THREE.MathUtils.clamp(blackout, 0, 1);
      renderPipeline.render();
    },
    setAperture(fStop?: number) {
      defocus(camera, fStop, lens.value, renderer.reversedDepthBuffer);
    },
  };
}
