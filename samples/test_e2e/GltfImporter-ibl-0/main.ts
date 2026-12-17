import Rn from '../../../dist/esmdev/index.js';

const p = document.createElement('p');
document.body.appendChild(p);

const engine = await Rn.Engine.init({
  backend: Rn.RenderBackend.WebGL2,
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
});

// camera
const cameraEntity = Rn.createCameraControllerEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 1000.0;
cameraComponent.setFovyAndChangeFocalLength(20.0);
cameraComponent.aspect = 1.0;

const assets = await Rn.defaultAssetLoader.load({
  mainExpression: Rn.GltfImporter.importFromUrl(
    engine,
    '../../../assets/gltf/glTF-Sample-Assets/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb',
    {
      cameraComponent: cameraComponent,
    },
    (obj: Rn.RnPromiseCallbackObj) => {
      // this callback won't be called
      console.log(`loading items: ${obj.resolvedNum} / ${obj.promiseAllNum}`);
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
const expressions = [];

// env
const backgroundRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, createBackgroundMaterial());
backgroundRenderPass.cameraComponent = cameraComponent;
const backgroundExpression = new Rn.Expression();
backgroundExpression.addRenderPasses([backgroundRenderPass]);
expressions.push(backgroundExpression);

expressions.push(assets.mainExpression);

// cameraController
const mainRenderPass = assets.mainExpression.renderPasses[0];
const mainCameraControllerComponent = cameraEntity.getCameraController();
const controller = mainCameraControllerComponent.controller as Rn.OrbitCameraController;
controller.setTarget(mainRenderPass.sceneTopLevelGraphComponents[0].entity);

// lighting
await setIBL();

let count = 0;

engine.startRenderLoop(() => {
  if (count > 0) {
    p.id = 'rendered';
    p.textContent = 'Rendered.';
  }

  engine.process(expressions);

  count++;
});

function createBackgroundMaterial() {
  const backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine);
  const sampler = new Rn.Sampler(engine, {
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
    minFilter: Rn.TextureParameter.Linear,
    magFilter: Rn.TextureParameter.Linear,
  });
  backgroundMaterial.setTextureParameter('colorEnvTexture', assets.environment, sampler);
  backgroundMaterial.setParameter('envHdriFormat', Rn.HdriFormat.RGB9_E5_PNG.index);
  return backgroundMaterial;
}

async function setIBL() {
  // The render passes draw with this image-based lighting environment.
  const environment = new Rn.Environment(engine, { diffuse: assets.diffuse, specular: assets.specular });
  for (const expression of expressions) {
    for (const renderPass of expression.renderPasses) {
      renderPass.environment = environment;
    }
  }
}
