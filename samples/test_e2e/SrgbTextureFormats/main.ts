import Rn from '../../../dist/esmdev/index.js';

declare const window: any;

// Renders DamagedHelmet with Config.isSrgbTextureFormatEnabled: its base color and emissive images are stored in an
// sRGB format (decoded by the sampler), its normal and metallic-roughness images in a linear one.
// ?srgb=off renders it with the shader decoding instead, for comparison.
const params = new URLSearchParams(window.location.search);
const mode = params.get('mode') ?? 'webgl2';
const isSrgbTextureFormatEnabled = params.get('srgb') !== 'off';

const info = document.getElementById('info') as HTMLParagraphElement;
info.textContent = `mode=${mode} srgb=${isSrgbTextureFormatEnabled ? 'on' : 'off'}`;

const engine = await Rn.Engine.init({
  backend: mode === 'webgpu' ? Rn.RenderBackend.WebGPU : Rn.RenderBackend.WebGL2,
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info, isSrgbTextureFormatEnabled }),
});

const gltfModel = await Rn.Gltf2Importer.importFromUrl(
  '../../../assets/gltf/glTF-Sample-Assets/Models/DamagedHelmet/glTF/DamagedHelmet.gltf',
  { defaultMaterialHelperArgumentArray: [{ isSkinning: false, isMorphing: false }] }
);
const rootGroup = await Rn.ModelConverter.convertToRhodoniteObject(engine, gltfModel);
rootGroup.localEulerAngles = Rn.Vector3.fromCopy3(0, -0.6, 0);

// Camera
const cameraEntity = Rn.createCameraEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 100;
cameraComponent.setFovyAndChangeFocalLength(45);
cameraComponent.aspect = 1;
cameraEntity.localPosition = Rn.Vector3.fromCopy3(0, 0, 3.2);

// Light
const lightEntity = Rn.createLightEntity(engine);
lightEntity.getLight().type = Rn.LightType.Directional;
lightEntity.getLight().intensity = 4;
lightEntity.localEulerAngles = Rn.Vector3.fromCopy3(-Math.PI / 5, Math.PI / 6, 0);

const expression = new Rn.Expression();
const renderPass = new Rn.RenderPass(engine);
renderPass.clearColor = Rn.Vector4.fromCopyArray([0.2, 0.2, 0.2, 1]);
renderPass.toClearColorBuffer = true;
renderPass.toClearDepthBuffer = true;
renderPass.cameraComponent = cameraComponent;
renderPass.addEntities([rootGroup]);
expression.addRenderPasses([renderPass]);

let count = 0;
engine.startRenderLoop(() => {
  if (count > 0) {
    window._rendered = true;
  }
  engine.process([expression]);
  count++;
});
