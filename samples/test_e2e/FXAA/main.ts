import Rn from '../../../dist/esmdev/index.js';

declare const window: any;

const frame = new Rn.Frame();
const expressionWithFXAA = new Rn.Expression();
const expressionWithOutFXAA = new Rn.Expression();
let activeExpression: Rn.Expression;
let framebuffer: Rn.FrameBuffer;
let renderPassMain: Rn.RenderPass;
let backgroundRenderPass: Rn.RenderPass;
let backgroundMaterial: Rn.Material;

const canvas = document.getElementById('world') as HTMLCanvasElement;
const engine = await Rn.Engine.init({
  backend: Rn.RenderBackend.WebGL2,
  canvas,
  webglOption: { antialias: false },
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
});

// setup the Main RenderPass
renderPassMain = await setupRenderPassMain();
framebuffer = Rn.RenderableHelper.createFrameBuffer(engine, {
  width: canvas.clientWidth,
  height: canvas.clientHeight,
  textureNum: 1,
  textureFormats: [Rn.TextureFormat.RGBA8],
  createDepthBuffer: true,
});
// renderPassMain.setFramebuffer(framebuffer);
backgroundRenderPass.setFramebuffer(framebuffer);

// setup the FXAA RenderPass
const renderPassFxaa = await setupRenderPassFxaa(
  // framebuffer.getColorAttachedRenderTargetTexture(0),
  frame.getColorAttachmentFromInputOf(expressionWithFXAA)
);

// register renderPasses to expressions
expressionWithFXAA.addRenderPasses([backgroundRenderPass, renderPassMain, renderPassFxaa]);
expressionWithOutFXAA.addRenderPasses([backgroundRenderPass, renderPassMain]);

frame.addExpression(expressionWithFXAA, {
  outputs: [
    {
      renderPass: {
        index: 1,
      },
      frameBuffer: framebuffer,
    },
  ],
  inputRenderPasses: [renderPassMain],
});

frame.resolve();

activeExpression = expressionWithFXAA;

let startTime = Date.now();
let count = 0;

engine.startRenderLoop(() => {
  if (count > 0) {
    window._rendered = true;
  }
  if (window.isAnimating) {
    const date = new Date();
    const time = (date.getTime() - startTime) / 1000;
    Rn.AnimationComponent.setGlobalTime(engine, time);
    if (time > Rn.AnimationComponent.getEndInputValue(engine)) {
      startTime = date.getTime();
    }
  }

  engine.process(frame);
  count++;
});

async function setupRenderPassMain() {
  const modelMaterial = Rn.MaterialHelper.createClassicUberMaterial(engine);
  const planeEntity = Rn.createMeshEntity(engine);
  const planePrimitive = new Rn.Plane(engine);
  planePrimitive.generate({
    width: 2,
    height: 2,
    uSpan: 1,
    vSpan: 1,
    isUVRepeat: false,
    flipTextureCoordinateY: false,
    material: modelMaterial,
  });
  const planeMeshComponent = planeEntity.getMesh();
  const planeMesh = new Rn.Mesh(engine);
  planeMesh.addPrimitive(planePrimitive);
  planeMeshComponent.setMesh(planeMesh);
  planeEntity.getTransform().localEulerAngles = Rn.Vector3.fromCopyArray([Math.PI / 2, 0, Math.PI / 3]);
  const environmentCubeTexture = new Rn.CubeTexture(engine);
  {
    const response = await fetch('../../../assets/images/cubemap_test.basis');
    const buffer = await response.arrayBuffer();
    const uint8Array = new Uint8Array(buffer);
    environmentCubeTexture.loadTextureImagesFromBasis(uint8Array);
    environmentCubeTexture.hdriFormat = Rn.HdriFormat.LDR_SRGB;
  }
  const samplerSphere = new Rn.Sampler(engine, {
    magFilter: Rn.TextureParameter.Linear,
    minFilter: Rn.TextureParameter.LinearMipmapLinear,
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
  });
  backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine);
  Rn.setParamByName(backgroundMaterial, 'colorEnvTexture', { texture: environmentCubeTexture, sampler: samplerSphere });
  Rn.setParamByName(backgroundMaterial, 'envHdriFormat', Rn.HdriFormat.LDR_SRGB.index);
  // Camera
  const cameraEntity = Rn.createCameraControllerEntity(engine, true);
  const cameraComponent = cameraEntity.getCamera();
  cameraComponent.zNear = 0.1;
  cameraComponent.zFar = 1000;
  cameraComponent.setFovyAndChangeFocalLength(90);
  cameraComponent.aspect = 1;
  cameraEntity.getTransform().localPosition = Rn.Vector3.fromCopyArray([0.0, 0, 0.5]);
  // CameraComponent
  const cameraControllerComponent = cameraEntity.getCameraController();
  const controller = cameraControllerComponent.controller as Rn.OrbitCameraController;
  controller.setTarget(planeEntity);
  // renderPass
  const renderPass = new Rn.RenderPass(engine);
  renderPass.toClearColorBuffer = false;
  renderPass.addEntities([planeEntity]);

  backgroundRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, backgroundMaterial);
  backgroundRenderPass.cameraComponent = cameraComponent;

  return renderPass;
}

function setupRenderPassFxaa(renderable: Promise<Rn.AbstractTexture>) {
  const fxaaMaterial = Rn.MaterialHelper.createFXAA3QualityMaterial(engine);
  const renderPassFxaa = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, fxaaMaterial);
  // A render target texture: sample it with linear filtering, clamped at the edges.
  const sampler = new Rn.Sampler(engine, {
    magFilter: Rn.TextureParameter.Linear,
    minFilter: Rn.TextureParameter.Linear,
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
  });
  renderable.then(texture => {
    fxaaMaterial.params.baseColorTexture = { texture, sampler };
  });

  return renderPassFxaa;
}

window.toggleFXAA = () => {
  const toggleButton = document.getElementById('toggleFXAAButton') as HTMLElement;
  if (activeExpression === expressionWithFXAA) {
    activeExpression = expressionWithOutFXAA;
    renderPassMain.setFramebuffer(undefined as any);
    backgroundRenderPass.setFramebuffer(undefined as any);
    (toggleButton.firstChild as ChildNode).textContent = 'Now FXAA Off';
  } else {
    activeExpression = expressionWithFXAA;
    renderPassMain.setFramebuffer(framebuffer);
    backgroundRenderPass.setFramebuffer(framebuffer);
    (toggleButton.firstChild as ChildNode).textContent = 'Now FXAA On';
  }
  frame.clearExpressions();
  frame.addExpression(activeExpression);
};
