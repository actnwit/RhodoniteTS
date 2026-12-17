import Rn from '../../../dist/esmdev/index.js';

// ---parameters---------------------------------------------------------------------------------------------

const uriGltf = '../../../assets/gltf/glTF-Sample-Assets/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb';
const basePathIBL = '../../../assets/ibl/shanghai_bund';

// ---main algorithm-----------------------------------------------------------------------------------------

// prepare memory
const rnCanvasElement = document.getElementById('world') as HTMLCanvasElement;
const engine = await Rn.Engine.init({
  backend: Rn.RenderBackend.WebGL2,
  canvas: rnCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, isUboEnabled: false }),
});

// when "RenderBackend.WebGL2" is specified,
// we need to specify the following setting in order to avoid the error
//  "Too many temporary registers required to compile shader".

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

// prepare cameras
const entityMainCamera = createEntityMainCamera();

// prepare renderPasses
const renderPassMain = await createRenderPassMain(uriGltf, entityMainCamera);
createAndSetFrameBufferAndMSAAFramebuffer(renderPassMain, rnCanvasElement.width);

const backgroundRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, createBackgroundMaterial());
backgroundRenderPass.cameraComponent = entityMainCamera.getCamera();
backgroundRenderPass.setFramebuffer(renderPassMain.getFramebuffer()!);
backgroundRenderPass.setResolveFramebuffer(renderPassMain.getResolveFramebuffer()!);

const materialGamma = Rn.MaterialHelper.createGammaCorrectionMaterial(engine);
const renderPassGamma = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
  engine,
  materialGamma,
  renderPassMain.getResolveFramebuffer().colorAttachments[0] as Rn.RenderTargetTexture
);

const expression = new Rn.Expression();
expression.addRenderPasses([backgroundRenderPass, renderPassMain, renderPassGamma]);

// set ibl textures
await setIBLTexture([expression]);

// draw
draw([expression], 0);

// ---functions-----------------------------------------------------------------------------------------

function createEntityMainCamera() {
  const entityCamera = Rn.createCameraControllerEntity(engine, true);
  const cameraComponent = entityCamera.getCamera();
  cameraComponent.setFovyAndChangeFocalLength(30);

  return entityCamera;
}

async function createRenderPassMain(uriGltf: string, entityCamera: Rn.ICameraEntity) {
  const entityRootGroup = await createEntityGltf2(uriGltf);

  const renderPass = new Rn.RenderPass(engine);
  renderPass.cameraComponent = entityCamera.getCamera();
  renderPass.addEntities([entityRootGroup]);

  const cameraController = entityMainCamera.getCameraController();
  const controller = cameraController.controller;
  controller.setTarget(entityRootGroup);

  return renderPass;
}

function createBackgroundMaterial() {
  const backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine, {
    makeOutputSrgb: false,
  });
  backgroundMaterial.setParameter('envHdriFormat', Rn.HdriFormat.RGB9_E5_PNG.index);
  const sampler = new Rn.Sampler(engine, {
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
    minFilter: Rn.TextureParameter.Linear,
    magFilter: Rn.TextureParameter.Linear,
  });
  backgroundMaterial.setTextureParameter('colorEnvTexture', assets.environment, sampler);
  return backgroundMaterial;
}

async function createEntityGltf2(uriGltf: string) {
  const gltf2JSON = await Rn.Gltf2Importer.importFromUrl(uriGltf, {
    defaultMaterialHelperArgumentArray: [{ makeOutputSrgb: false }],
  });
  const entityRootGroup = await Rn.ModelConverter.convertToRhodoniteObject(engine, gltf2JSON);
  return entityRootGroup;
}

function createAndSetFrameBufferAndMSAAFramebuffer(renderPass: Rn.RenderPass, resolutionFramebuffer: number) {
  const framebuffer = Rn.RenderableHelper.createFrameBufferMSAA(engine, {
    width: resolutionFramebuffer,
    height: resolutionFramebuffer,
    colorBufferNum: 1,
    colorFormats: [Rn.TextureFormat.RGBA8],
    sampleCountMSAA: 4,
    depthBufferFormat: Rn.TextureFormat.Depth32F,
  });
  renderPass.setFramebuffer(framebuffer);

  const framebufferMSAA = Rn.RenderableHelper.createFrameBuffer(engine, {
    width: resolutionFramebuffer,
    height: resolutionFramebuffer,
    textureNum: 1,
    textureFormats: [Rn.TextureFormat.RGBA8],
    createDepthBuffer: false,
  });
  renderPass.setResolveFramebuffer(framebufferMSAA);
}

async function setIBLTexture(expressions: Rn.Expression[]) {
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
