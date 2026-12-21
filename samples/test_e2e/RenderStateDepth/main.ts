import Rn from '../../../dist/esmdev/index.js';

declare const window: any;

// Draws a gray wall, then spheres with per-material depth state (renderState.depthCompare / depthWrite):
//  - red (default 'less'), behind the wall and below its edge: only the part below the wall shows.
//  - green ('always'), behind the wall: drawn over it.
//  - blue ('greater'), behind the wall and above its edge: only the part over the wall shows.
//  - yellow (depthWrite = false) in front of the wall, then magenta behind it in a later pass: magenta shows through.
// The WebGPU depth prepass is on: a material whose depth state differs from the prepass's must stay out of it.
const params = new URLSearchParams(window.location.search);
const mode = params.get('mode') ?? 'webgl2';

const info = document.getElementById('info') as HTMLParagraphElement;
info.textContent = `mode=${mode}`;

const engine = await Rn.Engine.init({
  backend: mode === 'webgpu' ? Rn.RenderBackend.WebGPU : Rn.RenderBackend.WebGL2,
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, isDepthPrepassEnabled: true }),
});

function flatMaterial(r: number, g: number, b: number) {
  const material = Rn.createFlatMaterial(engine, { isSkinning: false });
  material.params.diffuseColorFactor = Rn.Vector4.fromCopy4(r, g, b, 1);
  return material;
}

function sphere(material: Rn.Material, x: number, y: number, z: number) {
  const entity = Rn.createSphere(engine, { radius: 0.45, widthSegments: 32, heightSegments: 16, material });
  entity.localPosition = Rn.Vector3.fromCopy3(x, y, z);
  return entity;
}

const wall = Rn.createPlane(engine, { width: 4, height: 2, direction: 'xy', material: flatMaterial(0.5, 0.5, 0.5) });

const red = sphere(flatMaterial(1, 0, 0), -1.4, -1, -1);
const greenMaterial = flatMaterial(0, 1, 0);
greenMaterial.renderState.depthCompare = 'always';
const green = sphere(greenMaterial, -0.3, 0, -1);
const blueMaterial = flatMaterial(0, 0, 1);
blueMaterial.renderState.depthCompare = 'greater';
const blue = sphere(blueMaterial, 0.8, 1, -1);
const yellowMaterial = flatMaterial(1, 1, 0);
yellowMaterial.renderState.depthWrite = false;
const yellow = sphere(yellowMaterial, 1.3, -0.2, 1);
const magenta = sphere(flatMaterial(1, 0, 1), 1.6, -0.4, 0.5);

const cameraEntity = Rn.createCameraEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 100;
cameraComponent.setFovyAndChangeFocalLength(45);
cameraComponent.aspect = 1;
cameraEntity.localPosition = Rn.Vector3.fromCopy3(0, 0, 6);

// Each pass draws after the previous one, so the depth tests of the spheres see the wall (and yellow is drawn before
// magenta) whatever the sort order within a pass.
function renderPass(entities: Rn.ISceneGraphEntity[], clear: boolean) {
  const pass = new Rn.RenderPass(engine);
  pass.clearColor = Rn.Vector4.fromCopyArray([0.15, 0.15, 0.2, 1]);
  pass.toClearColorBuffer = clear;
  pass.toClearDepthBuffer = clear;
  pass.cameraComponent = cameraComponent;
  pass.addEntities(entities);
  return pass;
}

const expression = new Rn.Expression();
expression.addRenderPasses([
  renderPass([wall], true),
  renderPass([red, green, blue, yellow], false),
  renderPass([magenta], false),
]);

let count = 0;
engine.startRenderLoop(() => {
  if (count > 0) {
    window._rendered = true;
  }
  engine.process([expression]);
  count++;
});
