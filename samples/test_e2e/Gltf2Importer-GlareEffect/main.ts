import Rn from '../../../dist/esmdev/index.js';

declare const window: any;
window.Rn = Rn;
// ---parameters---------------------------------------------------------------------------------------------

const uriGltf =
  // '../../../assets/gltf/glTF-Sample-Models/2.0/BoomBoxWithAxes/glTF/BoomBoxWithAxes.gltf';
  '../../../assets/gltf/glTF-Sample-Assets/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb';
const basePathIBL = '../../../assets/ibl/shanghai_bund';

const luminanceCriterion = 1.0;
const gaussianBlurLevelHighLuminance = 4;
const gaussianKernelSize = 10;
const gaussianVariance = 10;

//  ratio of the final drawing ([original image, glare level 0, glare level 1, glare level 2])
//  glare level N means the glare effect in size [2^(N-1) * original image size]
// const synthesizeCoefficient = [1.0, 1.0 / 5.0, 1.0 / 6.0, 1.0 / 10.0];
const synthesizeCoefficient = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0] as [number, number, number, number, number, number];
// ---main algorithm-----------------------------------------------------------------------------------------

// prepare memory
const rnCanvasElement = document.getElementById('world') as HTMLCanvasElement;
const engine = await Rn.Engine.init({
  backend: Rn.RenderBackend.WebGL2,
  canvas: rnCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
});

const assets = await Rn.defaultAssetLoader.load({
  environment: Rn.CubeTexture.loadFromUrl(engine, {
    baseUrl: `${basePathIBL}/environment/environment`,
    mipmapLevelNumber: 1,
    isNamePosNeg: true,
    hdriFormat: Rn.HdriFormat.RGB9_E5_PNG,
  }),
  specular: Rn.CubeTexture.loadFromUrl(engine, {
    baseUrl: `${basePathIBL}/specular/specular`,
    mipmapLevelNumber: 7,
    iblMipLevelSkip: 1,
    isNamePosNeg: true,
    hdriFormat: Rn.HdriFormat.RGB9_E5_PNG,
  }),
  diffuse: Rn.CubeTexture.loadFromUrl(engine, {
    baseUrl: `${basePathIBL}/diffuse/diffuse`,
    mipmapLevelNumber: 1,
    isNamePosNeg: true,
    hdriFormat: Rn.HdriFormat.RGB9_E5_PNG,
  }),
});

// import gltf2
const rootGroup = await createEntityGltf2(uriGltf);

// prepare cameras
const cameraComponentMain = createEntityMainCamera(rootGroup).getCamera();

// prepare renderPasses
const renderPassMain = await createRenderPassMain(cameraComponentMain, [rootGroup]);
createAndSetFramebuffer(renderPassMain, rnCanvasElement.width, rnCanvasElement.height, 1, {
  internalFormat: Rn.TextureFormat.RGBA16F,
});
renderPassMain.toClearColorBuffer = false;
renderPassMain.clearColor = Rn.Vector4.fromCopyArray([0.0, 0.0, 0.0, 1.0]);

const backgroundRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, createBackgroundMaterial());
backgroundRenderPass.cameraComponent = cameraComponentMain;
backgroundRenderPass.setFramebuffer(renderPassMain.getFramebuffer()!);

const bloomHelper = new Rn.Bloom(engine);
const { bloomExpression, bloomedRenderTarget } = bloomHelper.createBloomExpression({
  textureToBloom: renderPassMain.getFramebuffer().colorAttachments[0] as unknown as Rn.AbstractTexture,
  parameters: {
    luminanceCriterion,
    gaussianBlurLevelHighLuminance,
    gaussianKernelSize,
    gaussianVariance,
    synthesizeCoefficient,
  },
});

const materialGamma = Rn.MaterialHelper.createGammaCorrectionMaterial(engine);
const renderPassGamma = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
  engine,
  materialGamma,
  bloomedRenderTarget
);

// prepare expressions
const backgroundExpression = createExpression([backgroundRenderPass]);
const mainExpression = createExpression([renderPassMain]);
const gammaExpression = createExpression([renderPassGamma]);

const expressions = [backgroundExpression, mainExpression, bloomExpression, gammaExpression];

// set ibl textures
await setIBLTexture();

// draw
draw(expressions, 0);

// ---functions-----------------------------------------------------------------------------------------

async function createEntityGltf2(uriGltf: string) {
  const gltf2JSON = await Rn.Gltf2Importer.importFromUrl(uriGltf, {
    defaultMaterialHelperArgumentArray: [{ makeOutputSrgb: false }],
  });

  const rootGroup = await Rn.ModelConverter.convertToRhodoniteObject(engine, gltf2JSON);
  return rootGroup;
}

function createBackgroundMaterial() {
  const backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine, {
    makeOutputSrgb: false,
  });
  const sampler = new Rn.Sampler(engine, {
    magFilter: Rn.TextureParameter.Linear,
    minFilter: Rn.TextureParameter.Linear,
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
  });
  backgroundMaterial.setParameter('envHdriFormat', Rn.HdriFormat.RGB9_E5_PNG.index);
  backgroundMaterial.setTextureParameter('colorEnvTexture', assets.environment, sampler);
  return backgroundMaterial;
}

function createEntityMainCamera(entityCameraTarget: Rn.ISceneGraphEntity) {
  const entityCamera = Rn.createCameraControllerEntity(engine, true);
  const cameraControllerComponent = entityCamera.getCameraController();
  const controller = cameraControllerComponent.controller;
  controller.setTarget(entityCameraTarget);

  return entityCamera as Rn.ICameraEntity;
}

async function createRenderPassMain(cameraComponent: Rn.CameraComponent, entityRenderTargets: Rn.ISceneGraphEntity[]) {
  const renderPass = new Rn.RenderPass(engine);
  renderPass.tryToSetUniqueName('renderPassMain', true);
  renderPass.toClearColorBuffer = true;
  renderPass.cameraComponent = cameraComponent;
  renderPass.addEntities(entityRenderTargets);
  return renderPass;
}

function createAndSetFramebuffer(
  renderPass: Rn.RenderPass,
  resolutionWidth: number,
  resolutionHeight: number,
  textureNum: number,
  property: {
    level?: number | undefined;
    internalFormat?: Rn.TextureParameterEnum | undefined;
    format?: Rn.PixelFormatEnum | undefined;
    type?: Rn.ComponentTypeEnum | undefined;
    magFilter?: Rn.TextureParameterEnum | undefined;
    minFilter?: Rn.TextureParameterEnum | undefined;
    wrapS?: Rn.TextureParameterEnum | undefined;
    wrapT?: Rn.TextureParameterEnum | undefined;
    createDepthBuffer?: boolean | undefined;
    isMSAA?: boolean | undefined;
  }
) {
  const framebuffer = Rn.RenderableHelper.createFrameBuffer(engine, {
    width: resolutionWidth,
    height: resolutionHeight,
    textureNum,
    textureFormats: [property.internalFormat],
    createDepthBuffer: true,
  });
  renderPass.setFramebuffer(framebuffer);
  return framebuffer;
}

function createExpression(renderPasses: Rn.RenderPass[]) {
  const expression = new Rn.Expression();
  expression.addRenderPasses(renderPasses);
  return expression;
}

async function setIBLTexture() {
  // The render passes draw with this image-based lighting environment.
  const environment = new Rn.Environment(engine, { diffuse: assets.diffuse, specular: assets.specular });
  for (const expression of expressions) {
    for (const renderPass of expression.renderPasses) {
      renderPass.environment = environment;
    }
  }
}

function draw(expressions: Rn.Expression[], loopCount: number, pElem?: HTMLElement) {
  // for e2e-test
  if (pElem === undefined && loopCount > 0) {
    pElem = document.createElement('p');
    pElem.setAttribute('id', 'rendered');
    pElem.textContent = 'Rendered.';
    document.body.appendChild(pElem);
  }

  engine.process(expressions);
  requestAnimationFrame(draw.bind(null, expressions, loopCount + 1, pElem));
}
