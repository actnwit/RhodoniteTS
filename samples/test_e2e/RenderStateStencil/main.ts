import Rn from '../../../dist/esmdev/index.js';

declare const window: any;

// Masks the drawing with the stencil (renderState.stencil and RenderPass.stencilReference):
//  - pass 1 clears the stencil to 0 and draws an invisible sphere (no color, no depth) that replaces it with 2.
//  - pass 2 (reference 2) draws a green plane where the stencil equals 2 (a green disc) and a gray cube without
//    stencil on the left.
//  - pass 3 (reference 0) draws a red plane where the stencil equals 0 (around the disc); the cube hides it.
// `target=canvas` draws to the canvas of an engine created with `stencil: true`; `target=framebuffer` draws to a
// framebuffer with a Depth24Stencil8 depth attachment, then copies it to the canvas. The WebGPU depth prepass is on:
// the materials with stencil must stay out of it.
const params = new URLSearchParams(window.location.search);
const mode = params.get('mode') ?? 'webgl2';
const target = params.get('target') ?? 'canvas';

const info = document.getElementById('info') as HTMLParagraphElement;
info.textContent = `mode=${mode} target=${target}`;

const engine = await Rn.Engine.init({
  backend: mode === 'webgpu' ? Rn.RenderBackend.WebGPU : Rn.RenderBackend.WebGL2,
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, isDepthPrepassEnabled: true }),
  stencil: target === 'canvas',
});

function flatMaterial(r: number, g: number, b: number) {
  const material = Rn.createFlatMaterial(engine, { isSkinning: false });
  material.params.diffuseColorFactor = Rn.Vector4.fromCopy4(r, g, b, 1);
  return material;
}

const maskMaterial = flatMaterial(1, 1, 1);
maskMaterial.renderState.colorWriteMask = [false, false, false, false];
maskMaterial.renderState.depthWrite = false;
maskMaterial.renderState.stencil = { passOp: 'replace' };
const mask = Rn.createSphere(engine, { radius: 1.2, widthSegments: 48, heightSegments: 24, material: maskMaterial });

const greenMaterial = flatMaterial(0, 0.8, 0.2);
greenMaterial.renderState.stencil = { compare: 'equal' };
const green = Rn.createPlane(engine, { width: 4, height: 4, direction: 'xy', material: greenMaterial });

const cube = Rn.createCube(engine, {
  widthVector: Rn.Vector3.fromCopy3(0.6, 0.6, 0.6),
  material: flatMaterial(0.6, 0.6, 0.6),
});
cube.localPosition = Rn.Vector3.fromCopy3(-1, 0, 0.5);
cube.localEulerAngles = Rn.Vector3.fromCopy3(0.4, 0.6, 0);

const redMaterial = flatMaterial(0.9, 0.1, 0.1);
redMaterial.renderState.stencil = { compare: 'equal' };
const red = Rn.createPlane(engine, { width: 4, height: 4, direction: 'xy', material: redMaterial });

const cameraEntity = Rn.createCameraEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 100;
cameraComponent.setFovyAndChangeFocalLength(45);
cameraComponent.aspect = 1;
cameraEntity.localPosition = Rn.Vector3.fromCopy3(0, 0, 6);

const framebuffer =
  target === 'framebuffer'
    ? Rn.RenderableHelper.createFrameBuffer(engine, {
        width: 600,
        height: 600,
        textureNum: 1,
        textureFormats: [Rn.TextureFormat.RGBA8],
        createDepthBuffer: true,
        depthTextureFormat: Rn.TextureFormat.Depth24Stencil8,
      })
    : undefined;

function renderPass(entities: Rn.ISceneGraphEntity[], stencilReference: number, clear: boolean) {
  const pass = new Rn.RenderPass(engine);
  pass.clearColor = Rn.Vector4.fromCopyArray([0.15, 0.15, 0.2, 1]);
  pass.toClearColorBuffer = clear;
  pass.toClearDepthBuffer = clear;
  pass.toClearStencilBuffer = clear;
  pass.stencilReference = stencilReference;
  pass.cameraComponent = cameraComponent;
  pass.addEntities(entities);
  if (framebuffer != null) {
    pass.setFramebuffer(framebuffer);
  }
  return pass;
}

const renderPasses = [renderPass([mask], 2, true), renderPass([green, cube], 2, false), renderPass([red], 0, false)];
if (framebuffer != null) {
  renderPasses.push(
    Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      engine,
      Rn.MaterialHelper.createGammaCorrectionMaterial(engine),
      framebuffer.colorAttachments[0] as Rn.RenderTargetTexture
    )
  );
}
const expression = new Rn.Expression();
expression.addRenderPasses(renderPasses);

let count = 0;
engine.startRenderLoop(() => {
  if (count > 0) {
    window._rendered = true;
  }
  engine.process([expression]);
  count++;
});
