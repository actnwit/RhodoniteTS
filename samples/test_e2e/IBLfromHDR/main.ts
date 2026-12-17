import Rn from '../../../dist/esmdev/index.js';
import { loadHDR } from '../../../vendor/hdrpngts.js';
import { getRenderBackend } from '../common/testHelpers.js';

declare const window: any;
declare const HDRImage: any;

const cubeMapSize = 512;

// Init Rhodonite
const renderBackend = getRenderBackend(Rn);
const engine = await Rn.Engine.init({
  backend: renderBackend,
  canvas: document.getElementById('world') as HTMLCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
});

// Load HDR image
const response = await fetch('../../../assets/hdr/near_the_river_02_1k.hdr');
const arrayBuffer = await response.arrayBuffer();
const data = await loadHDR(new Uint8Array(arrayBuffer));

// Create HDR texture
const hdrTexture = new Rn.Texture(engine);
hdrTexture.allocate({
  width: data.width,
  height: data.height,
  format: Rn.TextureFormat.RGBA32F,
});

const dataFloat = data.dataFloat;

const pixels = new Float32Array(data.width * data.height * 4);
for (let i = 0; i < data.width * data.height; i++) {
  pixels[i * 4] = dataFloat[i * 3];
  pixels[i * 4 + 1] = dataFloat[i * 3 + 1];
  pixels[i * 4 + 2] = dataFloat[i * 3 + 2];
  pixels[i * 4 + 3] = 1.0;
}

hdrTexture.loadImageToMipLevel({
  mipLevel: 0,
  xOffset: 0,
  yOffset: 0,
  width: data.width,
  height: data.height,
  rowSizeByPixel: data.width,
  data: pixels,
  type: Rn.ComponentType.Float,
});

// Create material
const panoramaToCubeMaterial = Rn.MaterialHelper.createPanoramaToCubeMaterial(engine);
panoramaToCubeMaterial.setParameter('cubeMapFaceId', 0);

// Create expression
const panoramaToCubeExpression = new Rn.Expression();

const [panoramaToCubeFramebuffer, panoramaToCubeRenderTargetCube] = Rn.RenderableHelper.createFrameBufferCubeMap(
  engine,
  {
    width: cubeMapSize,
    height: cubeMapSize,
    textureFormat: Rn.TextureFormat.RGBA32F,
    // mipLevelCount: 1,
  }
);

// Create renderPass and set hdrTexture to panoramaToCubeMaterial
const panoramaToCubeRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
  engine,
  panoramaToCubeMaterial,
  hdrTexture
);

panoramaToCubeRenderPass.toClearColorBuffer = false;
panoramaToCubeRenderPass.toClearDepthBuffer = false;
panoramaToCubeRenderPass.isDepthTest = false;
panoramaToCubeRenderPass.setFramebuffer(panoramaToCubeFramebuffer);
panoramaToCubeExpression.addRenderPasses([panoramaToCubeRenderPass]);

const prefilterIblMaterial = Rn.MaterialHelper.createPrefilterIBLMaterial(engine);
prefilterIblMaterial.setParameter('cubeMapFaceId', 0);

const prefilterIblExpression = new Rn.Expression();

const [diffuseIblFramebuffer, diffuseIblRenderTargetCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
  width: cubeMapSize,
  height: cubeMapSize,
  textureFormat: Rn.TextureFormat.RGBA32F,
  mipLevelCount: 1,
});
const [specularIblFramebuffer, specularIblRenderTargetCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
  width: cubeMapSize,
  height: cubeMapSize,
  textureFormat: Rn.TextureFormat.RGBA32F,
});
// This sample bakes with the mip-skip mapping below (the lowest 4 levels are not sampled).
specularIblRenderTargetCube.iblMipLevelSkip = 4;
const [sheenIblFramebuffer, sheenIblRenderTargetCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
  width: cubeMapSize,
  height: cubeMapSize,
  textureFormat: Rn.TextureFormat.RGBA32F,
});

const sampler = new Rn.Sampler(engine, {
  magFilter: Rn.TextureParameter.Linear,
  minFilter: Rn.TextureParameter.LinearMipmapLinear,
  wrapS: Rn.TextureParameter.ClampToEdge,
  wrapT: Rn.TextureParameter.ClampToEdge,
  wrapR: Rn.TextureParameter.ClampToEdge,
});
sampler.create();
const prefilterIblRenderPass = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
  engine,
  prefilterIblMaterial,
  panoramaToCubeRenderTargetCube,
  sampler
);

prefilterIblRenderPass.toClearColorBuffer = false;
prefilterIblRenderPass.toClearDepthBuffer = false;
prefilterIblRenderPass.isDepthTest = false;
prefilterIblRenderPass.setFramebuffer(diffuseIblFramebuffer);
prefilterIblExpression.addRenderPasses([prefilterIblRenderPass]);

// Render Loop
let count = 0;

const renderIBL = () => {
  panoramaToCubeRenderPass.setFramebuffer(panoramaToCubeFramebuffer);

  for (let i = 0; i < 6; i++) {
    panoramaToCubeMaterial.setParameter('cubeMapFaceId', i);
    panoramaToCubeFramebuffer.setColorAttachmentCubeAt(0, i, 0, panoramaToCubeRenderTargetCube);
    engine.process([panoramaToCubeExpression]);
  }

  panoramaToCubeRenderTargetCube.generateMipmaps();

  // Diffuse IBL
  prefilterIblRenderPass.setFramebuffer(diffuseIblFramebuffer);
  prefilterIblMaterial.setParameter('distributionType', 0);

  for (let i = 0; i < 6; i++) {
    prefilterIblMaterial.setParameter('cubeMapFaceId', i);
    diffuseIblFramebuffer.setColorAttachmentCubeAt(0, i, 0, diffuseIblRenderTargetCube);
    engine.process([prefilterIblExpression]);
    diffuseIblRenderTargetCube.setIsTextureReady();
  }

  // Specular IBL
  {
    prefilterIblRenderPass.setFramebuffer(specularIblFramebuffer);
    prefilterIblMaterial.setParameter('distributionType', 1);

    // The lowest 4 mip levels (8x8, 4x4, 2x2 and 1x1 pixels per face) produce visible streaks and
    // banding at high roughness, so the shader never samples them. The roughness range 0..1 maps to
    // the top levels, and one extra level after that range is baked at a roughness above 1.0 so the
    // filtering at the top edge stays continuous (glTF-Sample-Viewer trick).
    // See src/webgl/shaderity_shaders/common/iblDefinition.glsl.
    const fullMipLevelCount = Math.floor(Math.log2(cubeMapSize)) + 1;
    const roughnessMappedMipLevelCount = Math.max(1, fullMipLevelCount - 4);
    const bakedMipLevelCount = Math.min(fullMipLevelCount, roughnessMappedMipLevelCount + 1);
    for (let i = 0; i < bakedMipLevelCount; i++) {
      const roughness = roughnessMappedMipLevelCount > 1 ? i / (roughnessMappedMipLevelCount - 1) : 0;
      prefilterIblMaterial.setParameter('roughness', roughness);
      for (let face = 0; face < 6; face++) {
        prefilterIblMaterial.setParameter('cubeMapFaceId', face);
        specularIblFramebuffer.setColorAttachmentCubeAt(0, face, i, specularIblRenderTargetCube);
        prefilterIblRenderPass.setViewport(Rn.Vector4.fromCopy4(0, 0, cubeMapSize >> i, cubeMapSize >> i));
        engine.process([prefilterIblExpression]);
      }
    }
    specularIblRenderTargetCube.setIsTextureReady();
  }

  // Sheen IBL
  {
    prefilterIblRenderPass.setFramebuffer(sheenIblFramebuffer);
    prefilterIblMaterial.setParameter('distributionType', 2);

    const mipLevelCount = Math.floor(Math.log2(cubeMapSize)) + 1;
    for (let i = 0; i < mipLevelCount; i++) {
      const roughness = i / (mipLevelCount - 1);
      prefilterIblMaterial.setParameter('roughness', roughness);
      for (let face = 0; face < 6; face++) {
        prefilterIblMaterial.setParameter('cubeMapFaceId', face);
        sheenIblFramebuffer.setColorAttachmentCubeAt(0, face, i, sheenIblRenderTargetCube);
        prefilterIblRenderPass.setViewport(Rn.Vector4.fromCopy4(0, 0, cubeMapSize >> i, cubeMapSize >> i));
        engine.process([prefilterIblExpression]);
      }
    }
    sheenIblRenderTargetCube.setIsTextureReady();
  }
};

// camera
const cameraEntity = Rn.createCameraControllerEntity(engine, true);
const cameraComponent = cameraEntity.getCamera();
cameraComponent.zNear = 0.001;
cameraComponent.zFar = 100.0;
cameraComponent.setFovyAndChangeFocalLength(20.0);
cameraComponent.aspect = 1.0;

const expressions = [];

const mainExpression = await Rn.GltfImporter.importFromUrl(
  engine,
  '../../../assets/gltf/glTF-Sample-Assets/Models/ToyCar/glTF-Binary/ToyCar.glb',
  {
    cameraComponent: cameraComponent,
  },
  (obj: Rn.RnPromiseCallbackObj) => {
    // this callback won't be called
    console.log(`loading items: ${obj.resolvedNum} / ${obj.promiseAllNum}`);
  }
);
expressions.push(mainExpression);

// cameraController
const mainRenderPass = mainExpression.renderPasses[0];
const mainCameraControllerComponent = cameraEntity.getCameraController();
const controller = mainCameraControllerComponent.controller as Rn.OrbitCameraController;
controller.setTarget(mainRenderPass.sceneTopLevelGraphComponents[0].entity);

renderIBL();

// The render passes draw with this image-based lighting environment.
const environment = new Rn.Environment(engine, {
  diffuse: diffuseIblRenderTargetCube as any,
  specular: specularIblRenderTargetCube as any,
  sheen: sheenIblRenderTargetCube as any,
});
for (const expression of expressions) {
  for (const renderPass of expression.renderPasses) {
    renderPass.environment = environment;
  }
}

engine.startRenderLoop(() => {
  if (!window._rendered && count > 0) {
    window._rendered = true;
    const p = document.createElement('p');
    p.setAttribute('id', 'rendered');
    p.textContent = 'Rendered.';
    document.body.appendChild(p);
  }

  engine.process(expressions);
  // Rn.Engine.process([debugExpression]);

  count++;
});
