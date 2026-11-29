// Prefilters an equirectangular HDR file into Rhodonite IBL cubemaps.
//
// The browser worker in scripts/ibl-prefilter/ uses the engine's panorama-to-cube and prefilter materials (the
// same shaders as the runtime IBL) and returns the encoded faces. This driver starts the sample server if needed,
// runs the worker in headless Chrome, and writes the PNG files.
//
// Output (one directory per texture, face names posx/negx/posy/negy/posz/negz):
//   environment/environment_<face>_0.RGB9_E5.PNG
//   diffuse/diffuse_<face>_0.RGB9_E5.PNG
//   sheen/sheen_<face>_<level>.RGB9_E5.PNG
//   specular/specular_<face>_<level>.RGB9_E5.PNG
//
// Usage:
//   pnpm prefilter-ibl --input path/to/foo.hdr --output path/to/ibl [--diffuse-size 1024]
//
// The specular mapping matches the runtime shader: roughness 0..1 maps to the top (full mip levels - skipMips)
// levels, and one extra level above roughness 1.0 is written for filtering continuity. The default skipMips is 4.
// When loading the result, use HdriFormat.RGB9_E5_PNG and the loader values printed by the tool.
// Full mode uses the full mip count and iblMipLevelSkip = skipMips; compact mode prints its reduced
// mip count and the matching skip.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import puppeteer from 'puppeteer';
import launchConfig from '../vitest-puppeteer.config.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKER_DIR = path.join(PROJECT_ROOT, 'scripts/ibl-prefilter');
const FACE_FILE_NAMES = ['posx', 'negx', 'posy', 'negy', 'posz', 'negz'];

const { values } = parseArgs({
  options: {
    input: { type: 'string' },
    output: { type: 'string' },
    'cube-size': { type: 'string', default: '512' },
    'diffuse-size': { type: 'string', default: '256' },
    'sample-count': { type: 'string', default: '1024' },
    'skip-mips': { type: 'string', default: '4' },
    'compact-mips': { type: 'boolean', default: false },
    'no-sheen': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(`Usage: node scripts/prefilter-ibl.mjs --input <equirect.hdr> --output <dir> [options]

Options:
  --cube-size <n>      Environment, specular and sheen cubemap size (default 512)
  --diffuse-size <n>   Diffuse irradiance cubemap size (default 256)
  --sample-count <n>   Prefilter sample count for specular/sheen (default 1024; diffuse uses at least 1024)
  --skip-mips <n>      Specular levels skipped at the bottom (default 4)
  --compact-mips       Write only the baked specular/sheen levels (smaller output)
  --no-sheen           Do not write the sheen cubemap
`);
  process.exit(0);
}

const input = values.input;
const output = values.output;
if (input == null || output == null) {
  console.error('Both --input and --output are required. Use --help for usage.');
  process.exit(1);
}
if (!fs.existsSync(input)) {
  console.error(`Input HDR not found: ${input}`);
  process.exit(1);
}
if (!fs.existsSync(path.join(PROJECT_ROOT, 'dist/esmdev/index.js'))) {
  console.error('dist/esmdev is not built. Run `pnpm build-esm-dev` (or `pnpm build`) first.');
  process.exit(1);
}

const cubeSize = Number(values['cube-size']);
const diffuseSize = Number(values['diffuse-size']);
const sampleCount = Number(values['sample-count']);
const skipMips = Number(values['skip-mips']);
const compactMips = values['compact-mips'];
const bakeSheen = !values['no-sheen'];
if (![cubeSize, diffuseSize, sampleCount, skipMips].every(Number.isFinite) || cubeSize < 1 || diffuseSize < 1) {
  console.error('Invalid numeric option.');
  process.exit(1);
}

// --- PNG writer (RGBA8, no external dependency) ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}
function writeRgbaPng(file, width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(file, png);
}

async function isServerReady() {
  try {
    const res = await fetch('http://localhost:8082/samples/index.html');
    return res.ok;
  } catch {
    return false;
  }
}
async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    if (await isServerReady()) return;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('The sample server did not start on port 8082.');
}

const tempName = `input-${process.pid}-${Date.now()}.hdr`;
const tempInput = path.join(WORKER_DIR, tempName);

let browser = null;
let server = null;
try {
  fs.copyFileSync(input, tempInput);
  browser = await puppeteer.launch(launchConfig.launch);
  if (!(await isServerReady())) {
    server = spawn('node', ['server.js'], { cwd: PROJECT_ROOT, stdio: 'ignore' });
    await waitForServer();
  }

  const page = await browser.newPage();
  page.on('pageerror', error => console.error('[page]', error));
  page.on('console', message => {
    if (message.type() === 'error') console.error('[page]', message.text());
  });
  const query = new URLSearchParams({
    hdr: tempName,
    cubeSize: String(cubeSize),
    diffuseSize: String(diffuseSize),
    sampleCount: String(sampleCount),
    skipMips: String(skipMips),
    compactMips: compactMips ? '1' : '0',
    sheen: bakeSheen ? '1' : '0',
  });
  await page.goto(`http://localhost:8082/scripts/ibl-prefilter/index.html?${query.toString()}`, {
    waitUntil: 'networkidle0',
  });
  await page.waitForFunction('window.__prefilterReady === true');
  console.log('prefiltering...');
  const start = Date.now();
  const result = await page.evaluate(() => window.bake());
  console.log(`baked in ${((Date.now() - start) / 1000).toFixed(1)}s`);

  const environmentDir = path.join(output, 'environment');
  const diffuseDir = path.join(output, 'diffuse');
  const specularDir = path.join(output, 'specular');
  const sheenDir = path.join(output, 'sheen');
  fs.mkdirSync(environmentDir, { recursive: true });
  fs.mkdirSync(diffuseDir, { recursive: true });
  fs.mkdirSync(specularDir, { recursive: true });
  if (bakeSheen) {
    fs.mkdirSync(sheenDir, { recursive: true });
  }

  for (let face = 0; face < 6; face++) {
    writeRgbaPng(
      path.join(environmentDir, `environment_${FACE_FILE_NAMES[face]}_0.RGB9_E5.PNG`),
      result.cubeSize,
      result.cubeSize,
      Buffer.from(result.environment[face], 'base64')
    );
    writeRgbaPng(
      path.join(diffuseDir, `diffuse_${FACE_FILE_NAMES[face]}_0.RGB9_E5.PNG`),
      result.diffuseSize,
      result.diffuseSize,
      Buffer.from(result.diffuse[face], 'base64')
    );
  }

  let fileCount = 12;
  for (let level = 0; level < result.specularMipLevels; level++) {
    const s = Math.max(1, result.cubeSize >> level);
    for (let face = 0; face < 6; face++) {
      writeRgbaPng(
        path.join(specularDir, `specular_${FACE_FILE_NAMES[face]}_${level}.RGB9_E5.PNG`),
        s,
        s,
        Buffer.from(result.specular[level][face], 'base64')
      );
      fileCount++;
    }
  }
  if (result.sheen != null) {
    for (let level = 0; level < result.sheenMipLevels; level++) {
      const s = Math.max(1, result.cubeSize >> level);
      for (let face = 0; face < 6; face++) {
        writeRgbaPng(
          path.join(sheenDir, `sheen_${FACE_FILE_NAMES[face]}_${level}.RGB9_E5.PNG`),
          s,
          s,
          Buffer.from(result.sheen[level][face], 'base64')
        );
        fileCount++;
      }
    }
  }

  console.log(
    `done: ${fileCount} files in ${output} (cube ${result.cubeSize}, diffuse ${result.diffuseSize}, ` +
      `specular levels 0..${result.specularMipLevels - 1}, roughness mapped to 0..${result.mappedMipLevels - 1}` +
      `${result.sheen != null ? ', sheen levels 0..' + (result.sheenMipLevels - 1) : ''})`
  );
  console.log(
    `loader: specular mipmapLevelNumber=${result.specularMipLevels}, ` +
      `iblMipLevelSkip=${result.specularIblMipLevelSkip}` +
      `${result.sheen != null ? `; sheen mipmapLevelNumber=${result.sheenMipLevels}` : ''}`
  );
  if (result.bakedMipLevels > result.mappedMipLevels && result.mappedMipLevels > 1) {
    console.log(
      `extra specular level ${result.mappedMipLevels} is baked at roughness ` +
        `${(result.mappedMipLevels / (result.mappedMipLevels - 1)).toFixed(3)}`
    );
  }
} finally {
  if (browser != null) {
    await browser.close();
  }
  fs.rmSync(tempInput, { force: true });
  if (server != null) {
    server.kill();
  }
}
