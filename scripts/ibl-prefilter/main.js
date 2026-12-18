// Browser worker for scripts/prefilter-ibl.mjs.
//
// Loads an equirectangular HDR, converts it to a linear float cubemap, bakes the diffuse irradiance map and the
// prefiltered specular mip chain with the Rhodonite prefilter material, and returns RGB9_E5 PNG bytes.
//
// The specular mip mapping matches the runtime shader (src/webgl|webgpu/shaderity_shaders/common/iblDefinition.*):
// the roughness range 0..1 maps to the top (fullLevels - skipMips) levels, and one extra level after that range
// is baked at a roughness above 1.0 for filtering continuity.
import Rn from '../../dist/esmdev/index.js';
import { loadHDR } from '../../vendor/hdrpngts.js';

const params = new URLSearchParams(location.search);
const HDR_URL = params.get('hdr') ?? './input.hdr';
const CUBE_SIZE = Number(params.get('cubeSize') ?? 512);
const DIFFUSE_SIZE = Number(params.get('diffuseSize') ?? 256);
// The prefilter material's sampleCount is an i32 parameter, which takes integers only.
const SAMPLE_COUNT = Math.trunc(Number(params.get('sampleCount') ?? 1024));
if (!Number.isFinite(SAMPLE_COUNT) || SAMPLE_COUNT < 1) {
  throw new Error(`sampleCount must be a positive integer, but '${params.get('sampleCount')}' was given.`);
}
const SKIP_MIPS = Number(params.get('skipMips') ?? 4);
const BAKE_SHEEN = params.get('sheen') !== '0';
const COMPACT_MIPS = params.get('compactMips') === '1';
const FULL_MIP_LEVELS = Math.floor(Math.log2(CUBE_SIZE)) + 1;
const MAPPED_MIP_LEVELS = Math.max(1, FULL_MIP_LEVELS - SKIP_MIPS);
const BAKED_MIP_LEVELS = Math.min(FULL_MIP_LEVELS, MAPPED_MIP_LEVELS + 1);
// Compact mode writes only the levels that were actually baked. The sheen chain must keep the same
// physical level count because sheenIBL uses the specular cube's mip count for its LOD.
const SPECULAR_MIP_LEVELS = COMPACT_MIPS ? BAKED_MIP_LEVELS : FULL_MIP_LEVELS;
const SHEEN_MIP_LEVELS = SPECULAR_MIP_LEVELS;
const SPECULAR_IBL_MIP_LEVEL_SKIP = SPECULAR_MIP_LEVELS - MAPPED_MIP_LEVELS;
const FACE_FILE_NAMES = ['posx', 'negx', 'posy', 'negy', 'posz', 'negz'];

const engine = await Rn.Engine.init({
  approach: Rn.ProcessApproach.WebGL2,
  canvas: document.getElementById('world'),
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Warn }),
});
const gl = engine.webglResourceRepository.currentWebGLContextWrapper.getRawContextAsWebGL2();
if (gl.getExtension('EXT_color_buffer_float') == null) {
  throw new Error('EXT_color_buffer_float is required to prefilter IBL textures.');
}

function readCubeFace(texture, level, face, baseSize) {
  const s = Math.max(1, baseSize >> level);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_CUBE_MAP_POSITIVE_X + face,
    texture,
    level
  );
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    throw new Error(`Readback framebuffer incomplete at level ${level} face ${face}: ${status}`);
  }
  const data = new Float32Array(s * s * 4);
  gl.readPixels(0, 0, s, s, gl.RGBA, gl.FLOAT, data);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  return data;
}

function downsampleFace(src, width, height) {
  const nw = Math.max(1, width >> 1);
  const nh = Math.max(1, height >> 1);
  const dst = new Float32Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const sx = Math.min(width - 1, x * 2 + dx);
          const sy = Math.min(height - 1, y * 2 + dy);
          const i = (sy * width + sx) * 4;
          r += src[i];
          g += src[i + 1];
          b += src[i + 2];
          a += src[i + 3];
          count++;
        }
      }
      const o = (y * nw + x) * 4;
      dst[o] = r / count;
      dst[o + 1] = g / count;
      dst[o + 2] = b / count;
      dst[o + 3] = a / count;
    }
  }
  return dst;
}

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// hdrpng.js RGB9_E5 PNG layout: R[31:23], G[22:14], B[13:5], E[4:0], stored as four RGBA8 bytes (little-endian).
function encodeRgb9E5Face(data, size) {
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const r = Math.min(32768, data[i * 4]);
    const g = Math.min(32768, data[i * 4 + 1]);
    const b = Math.min(32768, data[i * 4 + 2]);
    const maxColor = Math.max(r, g, b);
    let sharedExponent = Math.max(-16, Math.floor(Math.log2(maxColor))) + 16;
    let denom = 2 ** (sharedExponent - 24);
    // Renormalize when the largest component rounds to the top of the 9-bit mantissa range. The
    // rounded value is 511 for 510.5..511.5 and 512 for 511.5..512; 512 does not fit in 9 bits,
    // and its shifted field would corrupt the packed word, so promote both cases to the next
    // exponent (the guard previously matched only 511).
    if (Math.floor(maxColor / denom + 0.5) >= 511) {
      denom *= 2;
      sharedExponent += 1;
    }
    const r9 = Math.floor(r / denom + 0.5);
    const g9 = Math.floor(g / denom + 0.5);
    const b9 = Math.floor(b / denom + 0.5);
    const word = ((r9 << 23) + (g9 << 14) + (b9 << 5) + (sharedExponent | 0)) >>> 0;
    out[i * 4] = word & 255;
    out[i * 4 + 1] = (word >>> 8) & 255;
    out[i * 4 + 2] = (word >>> 16) & 255;
    out[i * 4 + 3] = (word >>> 24) & 255;
  }
  return out;
}

async function bake() {
  // 1. Load the equirectangular HDR into a float texture.
  const response = await fetch(HDR_URL);
  if (!response.ok) {
    throw new Error(`Failed to load HDR ${HDR_URL}: ${response.status}`);
  }
  const hdr = loadHDR(new Uint8Array(await response.arrayBuffer()));
  const width = hdr.width;
  const height = hdr.height;
  const pixels = new Float32Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = hdr.dataFloat[i * 3];
    pixels[i * 4 + 1] = hdr.dataFloat[i * 3 + 1];
    pixels[i * 4 + 2] = hdr.dataFloat[i * 3 + 2];
    pixels[i * 4 + 3] = 1;
  }
  const hdrTexture = new Rn.Texture(engine);
  hdrTexture.allocate({ width, height, format: Rn.TextureFormat.RGBA32F });
  await hdrTexture.loadImageToMipLevel({
    mipLevel: 0,
    xOffset: 0,
    yOffset: 0,
    width,
    height,
    rowSizeByPixel: width,
    data: pixels,
    type: Rn.ComponentType.Float,
  });

  // 2. Panorama to a linear float cube with a full mip chain (the prefilter source).
  const panoMaterial = Rn.MaterialHelper.createPanoramaToCubeMaterial(engine);
  panoMaterial.params.cubeMapFaceId = 0;
  const panoExpression = new Rn.Expression();
  const [panoFramebuffer, environmentCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
    width: CUBE_SIZE,
    height: CUBE_SIZE,
    textureFormat: Rn.TextureFormat.RGBA32F,
  });
  const panoPass = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
    engine,
    panoMaterial,
    hdrTexture
  );
  panoPass.toClearColorBuffer = false;
  panoPass.toClearDepthBuffer = false;
  panoPass.isDepthTest = false;
  panoPass.setFramebuffer(panoFramebuffer);
  panoExpression.addRenderPasses([panoPass]);
  for (let face = 0; face < 6; face++) {
    panoMaterial.params.cubeMapFaceId = face;
    panoFramebuffer.setColorAttachmentCubeAt(0, face, 0, environmentCube);
    engine.process([panoExpression]);
  }
  environmentCube.generateMipmaps();
  environmentCube.setIsTextureReady();

  const environmentTexture = engine.webglResourceRepository.getWebGLResource(
    environmentCube._textureResourceUid
  );
  const environmentFaces = [];
  for (let face = 0; face < 6; face++) {
    environmentFaces.push(
      toBase64(encodeRgb9E5Face(readCubeFace(environmentTexture, 0, face, CUBE_SIZE), CUBE_SIZE))
    );
  }

  const sampler = new Rn.Sampler(engine, {
    magFilter: Rn.TextureParameter.Linear,
    minFilter: Rn.TextureParameter.LinearMipmapLinear,
    wrapS: Rn.TextureParameter.ClampToEdge,
    wrapT: Rn.TextureParameter.ClampToEdge,
    wrapR: Rn.TextureParameter.ClampToEdge,
  });
  sampler.create();

  // 3. Specular: map roughness 0..1 to the top (FULL_MIP_LEVELS - SKIP_MIPS) levels, plus one level above 1.0.
  const specularMaterial = Rn.MaterialHelper.createPrefilterIBLMaterial(engine);
  specularMaterial.params.cubeMapFaceId = 0;
  specularMaterial.params.distributionType = 1;
  specularMaterial.params.sampleCount = SAMPLE_COUNT;
  const specularExpression = new Rn.Expression();
  const [specularFramebuffer, specularCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
    width: CUBE_SIZE,
    height: CUBE_SIZE,
    textureFormat: Rn.TextureFormat.RGBA32F,
  });
  const specularPass = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
    engine,
    specularMaterial,
    environmentCube,
    sampler
  );
  specularPass.toClearColorBuffer = false;
  specularPass.toClearDepthBuffer = false;
  specularPass.isDepthTest = false;
  specularPass.setFramebuffer(specularFramebuffer);
  specularExpression.addRenderPasses([specularPass]);
  for (let level = 0; level < BAKED_MIP_LEVELS; level++) {
    const roughness =
      MAPPED_MIP_LEVELS > 1 ? level / (MAPPED_MIP_LEVELS - 1) : level === 0 ? 0 : 1;
    specularMaterial.params.roughness = roughness;
    const s = Math.max(1, CUBE_SIZE >> level);
    for (let face = 0; face < 6; face++) {
      specularMaterial.params.cubeMapFaceId = face;
      specularFramebuffer.setColorAttachmentCubeAt(0, face, level, specularCube);
      specularPass.setViewport(Rn.Vector4.fromCopy4(0, 0, s, s));
      engine.process([specularExpression]);
    }
  }
  specularCube.setIsTextureReady();

  const specularTexture = engine.webglResourceRepository.getWebGLResource(specularCube._textureResourceUid);
  const specularLevels = [];
  for (let level = 0; level < BAKED_MIP_LEVELS; level++) {
    const faces = [];
    for (let face = 0; face < 6; face++) {
      faces.push(readCubeFace(specularTexture, level, face, CUBE_SIZE));
    }
    specularLevels.push(faces);
  }
  // In full mode keep the file chain valid with downsamples. Compact mode stops at the baked levels.
  if (!COMPACT_MIPS) {
    for (let level = BAKED_MIP_LEVELS; level < FULL_MIP_LEVELS; level++) {
      const prev = specularLevels[level - 1];
      const s = Math.max(1, CUBE_SIZE >> (level - 1));
      const faces = [];
      for (let face = 0; face < 6; face++) {
        faces.push(downsampleFace(prev[face], s, s));
      }
      specularLevels.push(faces);
    }
  }
  const specular = [];
  for (let level = 0; level < SPECULAR_MIP_LEVELS; level++) {
    const s = Math.max(1, CUBE_SIZE >> level);
    const faces = [];
    for (let face = 0; face < 6; face++) {
      faces.push(toBase64(encodeRgb9E5Face(specularLevels[level][face], s)));
    }
    specular.push(faces);
  }

  // 4. Sheen: the runtime samples this with the sheen roughness over the same physical level count as
  // the specular cube (Charlie distribution).
  let sheen = null;
  if (BAKE_SHEEN) {
    const sheenMaterial = Rn.MaterialHelper.createPrefilterIBLMaterial(engine);
    sheenMaterial.params.cubeMapFaceId = 0;
    sheenMaterial.params.distributionType = 2;
    sheenMaterial.params.sampleCount = SAMPLE_COUNT;
    const sheenExpression = new Rn.Expression();
    const [sheenFramebuffer, sheenCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
      width: CUBE_SIZE,
      height: CUBE_SIZE,
      textureFormat: Rn.TextureFormat.RGBA32F,
    });
    const sheenPass = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      engine,
      sheenMaterial,
      environmentCube,
      sampler
    );
    sheenPass.toClearColorBuffer = false;
    sheenPass.toClearDepthBuffer = false;
    sheenPass.isDepthTest = false;
    sheenPass.setFramebuffer(sheenFramebuffer);
    sheenExpression.addRenderPasses([sheenPass]);
    for (let level = 0; level < SHEEN_MIP_LEVELS; level++) {
      const roughness = SHEEN_MIP_LEVELS > 1 ? level / (SHEEN_MIP_LEVELS - 1) : 0;
      sheenMaterial.params.roughness = roughness;
      const s = Math.max(1, CUBE_SIZE >> level);
      for (let face = 0; face < 6; face++) {
        sheenMaterial.params.cubeMapFaceId = face;
        sheenFramebuffer.setColorAttachmentCubeAt(0, face, level, sheenCube);
        sheenPass.setViewport(Rn.Vector4.fromCopy4(0, 0, s, s));
        engine.process([sheenExpression]);
      }
    }
    sheenCube.setIsTextureReady();

    const sheenTexture = engine.webglResourceRepository.getWebGLResource(sheenCube._textureResourceUid);
    sheen = [];
    for (let level = 0; level < SHEEN_MIP_LEVELS; level++) {
      const s = Math.max(1, CUBE_SIZE >> level);
      const faces = [];
      for (let face = 0; face < 6; face++) {
        faces.push(toBase64(encodeRgb9E5Face(readCubeFace(sheenTexture, level, face, CUBE_SIZE), s)));
      }
      sheen.push(faces);
    }
  }

  // 5. Diffuse irradiance (Lambertian).
  const diffuseMaterial = Rn.MaterialHelper.createPrefilterIBLMaterial(engine);
  diffuseMaterial.params.cubeMapFaceId = 0;
  diffuseMaterial.params.distributionType = 0;
  diffuseMaterial.params.sampleCount = Math.max(1024, SAMPLE_COUNT);
  const diffuseExpression = new Rn.Expression();
  const [diffuseFramebuffer, diffuseCube] = Rn.RenderableHelper.createFrameBufferCubeMap(engine, {
    width: DIFFUSE_SIZE,
    height: DIFFUSE_SIZE,
    textureFormat: Rn.TextureFormat.RGBA32F,
    mipLevelCount: 1,
  });
  const diffusePass = Rn.RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
    engine,
    diffuseMaterial,
    environmentCube,
    sampler
  );
  diffusePass.toClearColorBuffer = false;
  diffusePass.toClearDepthBuffer = false;
  diffusePass.isDepthTest = false;
  diffusePass.setFramebuffer(diffuseFramebuffer);
  diffusePass.setViewport(Rn.Vector4.fromCopy4(0, 0, DIFFUSE_SIZE, DIFFUSE_SIZE));
  diffuseExpression.addRenderPasses([diffusePass]);
  for (let face = 0; face < 6; face++) {
    diffuseMaterial.params.cubeMapFaceId = face;
    diffuseFramebuffer.setColorAttachmentCubeAt(0, face, 0, diffuseCube);
    engine.process([diffuseExpression]);
  }
  diffuseCube.setIsTextureReady();
  const diffuseTexture = engine.webglResourceRepository.getWebGLResource(diffuseCube._textureResourceUid);
  const diffuseFaces = [];
  for (let face = 0; face < 6; face++) {
    diffuseFaces.push(toBase64(encodeRgb9E5Face(readCubeFace(diffuseTexture, 0, face, DIFFUSE_SIZE), DIFFUSE_SIZE)));
  }

  return {
    cubeSize: CUBE_SIZE,
    diffuseSize: DIFFUSE_SIZE,
    fullMipLevels: FULL_MIP_LEVELS,
    mappedMipLevels: MAPPED_MIP_LEVELS,
    bakedMipLevels: BAKED_MIP_LEVELS,
    specularMipLevels: SPECULAR_MIP_LEVELS,
    specularIblMipLevelSkip: SPECULAR_IBL_MIP_LEVEL_SKIP,
    sheenMipLevels: SHEEN_MIP_LEVELS,
    compactMips: COMPACT_MIPS,
    sampleCount: SAMPLE_COUNT,
    environment: environmentFaces,
    diffuse: diffuseFaces,
    specular,
    sheen,
  };
}

window.bake = bake;
window.__prefilterReady = true;
