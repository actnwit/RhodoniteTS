import Rn from '../../../dist/esmdev/index.js';

declare const window: any;

window.Rn = Rn;

const engine = await Rn.Engine.init({
  backend: Rn.RenderBackend.WebGPU,
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
});

const assets = await Rn.defaultAssetLoader.load({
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

let count = 0;

const response = await Rn.Gltf2Importer.importFromUrl(
  '../../../assets/gltf/glTF-Sample-Assets/Models/FlightHelmet/glTF/FlightHelmet.gltf'
);
//---------------------------
const rootGroup = await Rn.ModelConverter.convertToRhodoniteObject(engine, response);
//rootGroup.getTransform().localPosition = Rn.Vector3.fromCopyArray([1.0, 0, 0]);
rootGroup.getTransform().localEulerAngles = Rn.Vector3.fromCopyArray([0, 1.0, 0.0]);

// CameraComponent
const cameraEntity = Rn.createCameraControllerEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
// cameraComponent.type = Rn.CameraTyp]e.Orthographic;
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 1000;
cameraComponent.setFovyAndChangeFocalLength(45);
cameraComponent.aspect = 1;
cameraEntity.getTransform().localPosition = Rn.Vector3.fromCopyArray([0.0, 0, 0.5]);
const cameraControllerComponent = cameraEntity.getCameraController();
cameraControllerComponent.controller.setTarget(rootGroup);
(cameraControllerComponent.controller as Rn.OrbitCameraController).autoUpdate = false;

// Light
const light = Rn.createLightEntity(engine);
light.getLight().type = Rn.LightType.Directional;

// renderPass
const renderPass = new Rn.RenderPass(engine);
renderPass.clearColor = Rn.Vector4.fromCopy4(0.5, 0.5, 0.5, 1.0);
// renderPass.toClearColorBuffer = true;
renderPass.toClearDepthBuffer = true;
renderPass.addEntities([rootGroup]);
renderPass.cameraComponent = cameraComponent;

// expression
const expressions = [];
const backgroundRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPass(engine, createBackgroundMaterial());
backgroundRenderPass.cameraComponent = cameraComponent;
const backgroundExpression = new Rn.Expression();
backgroundExpression.addRenderPasses([backgroundRenderPass]);
expressions.push(backgroundExpression);
const expression = new Rn.Expression();
expression.addRenderPasses([renderPass]);
expressions.push(expression);

// lighting
await setIBL();

let startTime = Date.now();
let startTimeForPerformanceNow = 0;
const draw = () => {
  if (count > 0) {
    window._rendered = true;
  }

  if (window.isAnimating) {
    Rn.AnimationComponent.setIsAnimating(engine, true);
    const date = new Date();
    const _rotation = 0.001 * (date.getTime() - startTime);
    //rotationVec3._v[0] = 0.1;
    //rotationVec3._v[1] = rotation;
    //rotationVec3._v[2] = 0.1;
    const time = (date.getTime() - startTime) / 1000;
    Rn.AnimationComponent.setGlobalTime(engine, time);
    if (time > Rn.AnimationComponent.getEndInputValue(engine)) {
      startTime = date.getTime();
    }
  } else {
    Rn.AnimationComponent.setIsAnimating(engine, false);
  }

  //      console.log(date.getTime());
  engine.process(expressions);

  const t0 = Rn.Engine.timeAtProcessBegin;
  const t1 = Rn.Engine.timeAtProcessEnd;
  const msec = t1 - t0;
  const sec = msec / 1000;
  const virtualFps = 1.0 / sec;
  const duration = t1 - startTimeForPerformanceNow;
  if (duration > 1000) {
    console.log(`draw time: ${msec} msec, virtual fps: ${virtualFps} fps`);
    startTimeForPerformanceNow = t1;
  }

  count++;
  requestAnimationFrame(draw);
};

draw();

window.exportGltf2 = () => {
  Rn.Gltf2Exporter.export(engine, 'Rhodonite');
};

function createBackgroundMaterial() {
  const backgroundMaterial = Rn.MaterialHelper.createEnvConstantScreenSpaceMaterial(engine);
  const sampler = new Rn.Sampler(engine, {
    minFilter: Rn.TextureParameter.Linear,
    magFilter: Rn.TextureParameter.Linear,
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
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
