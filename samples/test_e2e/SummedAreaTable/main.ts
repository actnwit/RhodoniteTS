import Rn from '../../../dist/esmdev/index.js';

// import Rn from '../../../dist/cjs';

declare const window: any;

let _framebuffer: Rn.FrameBuffer;
let _renderPassMain: Rn.RenderPass;

// Init Rhodonite
const engine = await initRn();

// Main Camera
const cameraEntity = Rn.createCameraControllerEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 1000.0;
cameraComponent.setFovyAndChangeFocalLength(20.0);
cameraComponent.aspect = 1.0;

// Assets
const assets = await Rn.defaultAssetLoader.load({
  mainExpression: Rn.GltfImporter.importFromUrl(
    engine,
    '../../../assets/gltf/glTF-Sample-Assets/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb',
    {
      cameraComponent: cameraComponent,
    }
  ),
  environment: Rn.CubeTexture.loadFromUrl(engine, {
    baseUrl: './../../../assets/ibl/papermill/environment/environment',
    mipmapLevelNumber: 1,
    isNamePosNeg: true,
    hdriFormat: Rn.HdriFormat.RGB9_E5_PNG,
  }),
  diffuse: Rn.CubeTexture.loadFromUrl(engine, {
    baseUrl: './../../../assets/ibl/papermill/diffuse/diffuse',
    mipmapLevelNumber: 1,
    isNamePosNeg: true,
    hdriFormat: Rn.HdriFormat.RGB9_E5_PNG,
  }),
  specular: Rn.CubeTexture.loadFromUrl(engine, {
    baseUrl: './../../../assets/ibl/papermill/specular/specular',
    mipmapLevelNumber: 7,
    iblMipLevelSkip: 1,
    isNamePosNeg: true,
    hdriFormat: Rn.HdriFormat.RGB9_E5_PNG,
  }),
});

// expressions
const expressions: Rn.Expression[] = [];

// Background Env Cube Map Expression
const backgroundRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, createBackgroundMaterial());
backgroundRenderPass.cameraComponent = cameraComponent;
const backgroundExpression = new Rn.Expression();
backgroundExpression.addRenderPasses([backgroundRenderPass]);
expressions.push(backgroundExpression);

// setup the Main RenderPass
await createMainExpression(expressions);

// setup the SAT RenderPass
// createSat(expressions);

// lighting
await setIBL();

// Render Loop
engine.startRenderLoop(() => {
  engine.process(expressions);
});

async function initRn() {
  const canvas = document.getElementById('world') as HTMLCanvasElement;
  const engine = await Rn.Engine.init({
    approach: Rn.ProcessApproach.WebGL2,
    canvas,
    webglOption: { antialias: false },
    config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
  });
  return engine;
}

function _createSat(expressions: Rn.Expression[]) {
  const expressionSat = new Rn.Expression();
  const materialSat = Rn.MaterialHelper.createSummedAreaTableMaterial(engine);
  const renderPassSat = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, materialSat);
  expressionSat.addRenderPasses([renderPassSat]);
  expressions.push(expressionSat);
}

async function createMainExpression(expressions: Rn.Expression[]) {
  expressions.push(assets.mainExpression);

  // cameraController
  const mainRenderPass = assets.mainExpression.renderPasses[0];
  const mainCameraControllerComponent = cameraEntity.getCameraController();
  const controller = mainCameraControllerComponent.controller as Rn.OrbitCameraController;
  controller.setTarget(mainRenderPass.sceneTopLevelGraphComponents[0].entity);
}

function createBackgroundMaterial() {
  const backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine);
  const sampler = new Rn.Sampler(engine, {
    magFilter: Rn.TextureParameter.Linear,
    minFilter: Rn.TextureParameter.Linear,
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
  });
  backgroundMaterial.setTextureParameter('colorEnvTexture', assets.environment, sampler);
  backgroundMaterial.setParameter('envHdriFormat', Rn.HdriFormat.RGB9_E5_PNG.index);
  return backgroundMaterial;
}

async function setIBL() {
  // Get all meshRenderComponents and set IBL cube maps to them
  const meshRendererComponents = engine.componentRepository.getComponentsWithType(
    Rn.MeshRendererComponent
  ) as Rn.MeshRendererComponent[];
  for (const meshRendererComponent of meshRendererComponents) {
    await meshRendererComponent.setIBLCubeMap(assets.diffuse, assets.specular);
  }
}
