import Rn from '../../../dist/esmdev/index.js';
import { getRenderBackend } from '../common/testHelpers.js';
import { Toon } from './ToonMaterialType.js';

declare const window: any;

// Shows how an application defines its own material type (ToonMaterialType.ts) and sets its parameters with types.
// Three spheres: the default parameters, changed parameters with a texture, and the variant with the rim feature.

const engine = await Rn.Engine.init({
  backend: getRenderBackend(Rn),
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true }),
});

// Write `rim: false` although it is the default: without `strictNullChecks` (as in the tsconfig of these samples),
// TypeScript cannot tell an omitted feature from an enabled one, so `params` would also list the rim parameters.
const defaultMaterial = Toon.create(engine, { features: { rim: false } });

const patternMaterial = Toon.create(engine, { features: { rim: false } });
// A vector parameter takes an array, a typed array or a Rhodonite vector.
patternMaterial.params.baseColor = [1.0, 0.75, 0.2];
patternMaterial.params.shadeColor = Rn.Vector3.fromCopy3(0.6, 0.15, 0.1);
patternMaterial.params.toonLightDirection = [-1, 1, 1];
patternMaterial.params.patternTexture = await createStripeTexture();
// The same with the handle of the parameter, for code that receives the parameter to set.
Rn.setParam(patternMaterial, Toon.p.steps, 4);

const rimMaterial = Toon.create(engine, { features: { rim: true } });
rimMaterial.params.baseColor = [0.3, 0.6, 1.0];
rimMaterial.params.shadeColor = [0.1, 0.15, 0.5];
rimMaterial.params.steps = 3;
rimMaterial.params.rimColor = [1.0, 0.95, 0.6];
rimMaterial.params.rimPower = 1.5;

const spheres = [defaultMaterial, patternMaterial, rimMaterial].map((material, i) => {
  const sphere = Rn.createSphere(engine, { radius: 0.9, widthSegments: 64, heightSegments: 32, material });
  sphere.localPosition = Rn.Vector3.fromCopy3((i - 1) * 2, 0, 0);
  return sphere;
});

const cameraEntity = Rn.createCameraEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.1;
cameraComponent.zFar = 100;
cameraComponent.setFovyAndChangeFocalLength(30);
cameraComponent.aspect = 1;
cameraEntity.localPosition = Rn.Vector3.fromCopy3(0, 0, 13);

const renderPass = new Rn.RenderPass(engine);
renderPass.clearColor = Rn.Vector4.fromCopy4(0.15, 0.15, 0.2, 1);
renderPass.toClearColorBuffer = true;
renderPass.toClearDepthBuffer = true;
renderPass.cameraComponent = cameraComponent;
renderPass.addEntities(spheres);
const expression = new Rn.Expression();
expression.addRenderPasses([renderPass]);

let count = 0;
engine.startRenderLoop(() => {
  if (count > 0) {
    window._rendered = true;
  }
  engine.process([expression]);
  count++;
});

/** Creates a texture of white and light gray horizontal stripes. */
async function createStripeTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const value = Math.floor(y / 4) % 2 === 0 ? 255 : 190;
    for (let x = 0; x < size; x++) {
      data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  const texture = new Rn.Texture(engine);
  texture.allocate({ width: size, height: size, mipLevelCount: 1, format: Rn.TextureFormat.RGBA8 });
  await texture.loadImageToMipLevel({
    mipLevel: 0,
    xOffset: 0,
    yOffset: 0,
    width: size,
    height: size,
    rowSizeByPixel: size,
    data,
    type: Rn.ComponentType.UnsignedByte,
  });
  return texture;
}

/**
 * Mistakes that TypeScript reports. The function is only type-checked, never called: `pnpm build-samples` fails if one
 * of these lines stops being an error.
 */
export function _typeErrors() {
  // @ts-expect-error The material type has no such parameter.
  defaultMaterial.params.baseColour = [1, 0, 0];
  // @ts-expect-error A vec3 parameter does not take a number.
  defaultMaterial.params.baseColor = 1;
  // @ts-expect-error The rim parameters do not exist without the rim feature.
  defaultMaterial.params.rimPower = 2;
}
