import Rn from '../../../dist/esmdev/index.js';
import { getProcessApproach } from '../common/testHelpers.js';

declare const window: any;

// Ambient lights (LightType.Ambient) add a uniform diffuse term to every lit material.
// The scene has two ambient lights (their sum is applied), a disabled ambient light (ignored) and a directional
// light from the upper left, so the right side of every object is lit only by the ambient lights.
//
// Top row:    PBR (rough dielectric, smooth dielectric, clearcoat, metal), Classic (Lambert, Blinn)
// Bottom row: the same materials in other colors
//
// The metal spheres receive no ambient light (an ambient light has no specular term), so their unlit side is black.

const p = document.createElement('p');
document.body.appendChild(p);

const engine = await Rn.Engine.init({
  approach: getProcessApproach(Rn),
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({
    cgApiDebugConsoleOutput: true,
    logLevel: Rn.LogLevel.Info,
  }),
});
window.Rn = Rn;
window.engine = engine;

// ---- Lights ----
const createAmbientLight = (color: [number, number, number], intensity: number, enable = true) => {
  const entity = Rn.createLightEntity(engine);
  const light = entity.getLight();
  light.type = Rn.LightType.Ambient;
  light.color = Rn.Vector3.fromCopy3(color[0], color[1], color[2]);
  light.intensity = intensity;
  light.enable = enable;
  return entity;
};
createAmbientLight([0.3, 0.35, 0.45], 1);
createAmbientLight([0.1, 0.05, 0.0], 1);
createAmbientLight([1, 0, 0], 10, false); // disabled: must not tint the scene

const directionalLight = Rn.createLightEntity(engine);
directionalLight.getLight().type = Rn.LightType.Directional;
directionalLight.getLight().intensity = 0.8;
directionalLight.getLight().color = Rn.Vector3.fromCopy3(1.0, 0.95, 0.85);
directionalLight.localEulerAngles = Rn.Vector3.fromCopy3(-0.6, -1.2, 0);

// ---- Objects ----
const createPbrMaterial = (
  color: [number, number, number],
  metallic: number,
  roughness: number,
  isClearcoat = false
) => {
  const material = Rn.MaterialHelper.createPbrUberMaterial(engine, {
    isLighting: true,
    isSkinning: false,
    isMorphing: false,
    isClearcoat,
  });
  material.setParameter('baseColorFactor', Rn.Vector4.fromCopy4(color[0], color[1], color[2], 1));
  material.setParameter('metallicFactor', metallic);
  material.setParameter('roughnessFactor', roughness);
  if (isClearcoat) {
    material.setParameter('clearcoatFactor', 1.0);
    material.setParameter('clearcoatRoughnessFactor', 0.1);
  }
  return material;
};

const createClassicMaterial = (color: [number, number, number], shadingModel: number) => {
  const material = Rn.MaterialHelper.createClassicUberMaterial(engine, {
    isLighting: true,
    isSkinning: false,
  });
  material.setParameter('diffuseColorFactor', Rn.Vector4.fromCopy4(color[0], color[1], color[2], 1));
  material.setParameter('shadingModel', shadingModel);
  material.setParameter('shininess', 40);
  return material;
};

const rows: [number, number, number][] = [
  [0.9, 0.9, 0.9],
  [0.9, 0.45, 0.2],
];
const entities: Rn.ISceneGraphEntity[] = [];
rows.forEach((color, row) => {
  const materials = [
    createPbrMaterial(color, 0.0, 0.8),
    createPbrMaterial(color, 0.0, 0.2),
    createPbrMaterial(color, 0.0, 0.5, true),
    createPbrMaterial(color, 1.0, 0.3),
    createClassicMaterial(color, Rn.ShadingModel.Lambert.index),
    createClassicMaterial(color, Rn.ShadingModel.BlinnPhong.index),
  ];
  materials.forEach((material, column) => {
    const entity = Rn.MeshHelper.createSphere(engine, {
      radius: 0.45,
      widthSegments: 40,
      heightSegments: 30,
      material,
    });
    entity.localPosition = Rn.Vector3.fromCopy3((column - 2.5) * 1.1, 0.6 - row * 1.2, 0);
    entities.push(entity);
  });
});

// ---- Camera and rendering ----
const cameraEntity = Rn.createCameraEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 100;
cameraComponent.setFovyAndChangeFocalLength(40);
cameraComponent.aspect = 1;
cameraEntity.localPosition = Rn.Vector3.fromCopy3(0, 0, 10);

const renderPass = new Rn.RenderPass(engine);
renderPass.clearColor = Rn.Vector4.fromCopy4(0.0, 0.0, 0.0, 1);
renderPass.toClearColorBuffer = true;
renderPass.toClearDepthBuffer = true;
renderPass.cameraComponent = cameraComponent;
renderPass.addEntities(entities);
const expression = new Rn.Expression();
expression.addRenderPasses([renderPass]);

let count = 0;
engine.startRenderLoop(() => {
  if (count > 0 && !window._rendered) {
    // doTests() waits for window._rendered
    window._rendered = true;
    p.id = 'rendered';
    p.textContent = 'Rendered.';
  }
  engine.process([expression]);
  count++;
});
