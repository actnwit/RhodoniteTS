import { toMatchImageSnapshot } from 'jest-image-snapshot';
import { expect, test } from 'vitest';

export const testFunc = async (browser, _url, expect) => {
  const page = await browser.newPage();
  await page.setDefaultNavigationTimeout(2000000);
  await page.goto('http://localhost:8082/samples/test_e2e/ColorGradingUsingLUTs');
  await page.setViewport({ width: 1000, height: 1000 });
  await page.waitForSelector('p#rendered', { timeout: 2000000 });
  const canvasElement = await page.$('#world');
  const image = await canvasElement.screenshot();
  expect(image).toMatchImageSnapshot();
  await page.goto('about:blank');
  await page.close();
};

export const consoleLog = async page => {
  page.on('console', async msg => {
    const lines = [];
    for (let i = 0; i < msg.args().length; i++) {
      const value = await msg.args()[i].jsonValue();
      lines.push(value);
    }
    console.log(lines.join('\n')); // comment out if you check the browser side console out
  });
};

const waitForExtraFrames = async (page, frameCount = 5) => {
  await page.evaluate(async count => {
    for (let i = 0; i < count; i++) {
      await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)));
    }
  }, frameCount);
};

// Pixel level sensitivity and failure threshold used when comparing screenshots
// with the stored snapshots. They mirror the defaults of jest-image-snapshot and
// make the tolerance explicit instead of relying on the library defaults.
const SNAPSHOT_PIXEL_THRESHOLD = 0.01;
const DEFAULT_FAILURE_THRESHOLD = 0;

// The reference images are generated in the CI environment (Ubuntu + Mesa
// llvmpipe/lavapipe, see config/e2e/Dockerfile). Runs on that platform compare
// against them. CI (ubuntu-24.04-arm, the same architecture as the container)
// compares strictly: the workflow does not set E2E_REFERENCE_FAILURE_THRESHOLD.
// If a hosted runner ever renders differently from the machine that generated
// the references, that variable raises the floor for the reference environment.
// Other platforms (macOS with a real GPU) render differently again and keep
// their own floor.
const IS_REFERENCE_ENVIRONMENT = process.env.E2E_REFERENCE_ENVIRONMENT !== '0' && process.platform === 'linux';
const REFERENCE_FAILURE_THRESHOLD = Number(process.env.E2E_REFERENCE_FAILURE_THRESHOLD ?? 0);
const NON_REFERENCE_FAILURE_THRESHOLD = Number(process.env.E2E_NON_REFERENCE_FAILURE_THRESHOLD ?? 2);

const resolveFailureThreshold = (threshold, noParam) => {
  const base = noParam ? DEFAULT_FAILURE_THRESHOLD : threshold;
  if (IS_REFERENCE_ENVIRONMENT) {
    return Math.max(base, REFERENCE_FAILURE_THRESHOLD);
  }
  return Math.max(base, NON_REFERENCE_FAILURE_THRESHOLD);
};

// Chromium only composites a WebGPU canvas on Linux when the GPU process has a
// GL context that can share memory with Vulkan ("WebGPU on Vulkan via GL
// interop"). That is why the E2E runner uses Mesa's llvmpipe + lavapipe on
// Linux (see vitest-puppeteer.config.js); with Chromium's default SwiftShader GL
// path the canvas stays blank and no shared-image backing can be created for it.
// Some environments still cannot provide that interop. When E2E_WEBGPU_SMOKE=1
// the WebGPU cases only verify that the sample reached its render loop instead
// of comparing screenshots.
const WEBGPU_SMOKE_ONLY = process.env.E2E_WEBGPU_SMOKE === '1';

/**
 * Collects page errors and warnings so a failed image comparison can explain
 * what the page did (for example a WebGL or shader error on the CI runner).
 */
const collectPageDiagnostics = page => {
  const messages = [];
  page.on('pageerror', error => messages.push(`[pageerror] ${error.message}`));
  page.on('console', message => {
    const type = message.type();
    if (type === 'error' || type === 'warning') {
      messages.push(`[console.${type}] ${message.text()}`);
    }
  });
  return messages;
};

const compareWithDiagnostics = (expect, image, threshold, noParam, diagnostics) => {
  try {
    matchCanvasImageSnapshot(expect, image, threshold, noParam);
  } catch (error) {
    if (diagnostics.length > 0) {
      throw new Error(`${error.message}\n\nPage diagnostics:\n${diagnostics.join('\n')}`);
    }
    throw error;
  }
};

/**
 * Returns true when the sample rendered through the WebGPU render backend.
 * A canvas that already owns a WebGPU context returns it from `getContext('webgpu')`,
 * while a canvas that owns a WebGL2 context returns null, so this detects the
 * rendering backend without knowing which sample is being tested.
 */
const isWebGpuCanvas = async page => {
  return page.evaluate(() => {
    const canvas = document.getElementById('world');
    return canvas != null && canvas.getContext('webgpu') != null;
  });
};

// jest-image-snapshot only rewrites snapshots that fail unless
// updatePassedSnapshot is set. `E2E_UPDATE_ALL_SNAPSHOTS=1` regenerates every
// reference image in the current environment (used by
// `config/e2e/run-in-docker.sh update`).
const UPDATE_ALL_SNAPSHOTS = process.env.E2E_UPDATE_ALL_SNAPSHOTS === '1';

/**
 * Compares a canvas screenshot with the stored snapshot using the shared pixel
 * threshold and failure threshold policy (including the software-rendering
 * tolerance). Test files that take screenshots themselves should use this
 * instead of calling `toMatchImageSnapshot` directly.
 */
/**
 * Keeps the snapshot name stable across Vitest retries.
 *
 * jest-image-snapshot derives the default identifier from a per-test assertion counter. A Vitest
 * retry increments that counter, so the retry would look for a `-2` snapshot instead of the
 * committed `-1` reference. In CI (which refuses to write new snapshots) that turns every first
 * failure into a fatal "New snapshot was not written" error and makes `retry: 1` useless.
 * Every E2E test currently takes one screenshot, so always use the first snapshot name.
 */
const stableSnapshotIdentifier = ({ defaultIdentifier, counter }) => {
  const counterSuffix = `-${counter}`;
  const base = defaultIdentifier.endsWith(counterSuffix)
    ? defaultIdentifier.slice(0, -counterSuffix.length)
    : defaultIdentifier;
  return `${base}-1-snap`;
};

export const matchCanvasImageSnapshot = (expect, image, threshold = 0, noParam = false) => {
  expect.extend({ toMatchImageSnapshot });
  expect(image).toMatchImageSnapshot({
    customDiffConfig: { threshold: SNAPSHOT_PIXEL_THRESHOLD },
    customSnapshotIdentifier: stableSnapshotIdentifier,
    failureThreshold: resolveFailureThreshold(threshold, noParam),
    failureThresholdType: 'percent',
    updatePassedSnapshot: UPDATE_ALL_SNAPSHOTS,
  });
};

export const testCheckWindowRendered = async (browser, url, expect, threshold, noParam = false, consoleOn = false) => {
  expect.extend({ toMatchImageSnapshot });
  const page = await browser.newPage();
  const diagnostics = collectPageDiagnostics(page);
  await page.setDefaultNavigationTimeout(2000000);
  await page.goto(url);
  if (consoleOn) {
    this.consoleLog(page);
  }
  await page.setViewport({ width: 1000, height: 1000 });
  await page.waitForFunction(
    () => {
      return window._rendered;
    },
    { timeout: 2000000 }
  );
  // Samples set `_rendered` on the second frame, so let a few extra frames pass to
  // make sure the screenshot captures a fully converged image.
  await waitForExtraFrames(page);

  if (WEBGPU_SMOKE_ONLY && (await isWebGpuCanvas(page))) {
    // The canvas cannot be captured on a GPU-less Linux host, so assert that the
    // sample reached its render loop instead of comparing pixels.
    const state = await page.evaluate(() => ({ rendered: window._rendered === true }));
    expect(state.rendered).toBe(true);
    console.warn(
      `[E2E] Skipped image comparison for ${url}: WebGPU canvases cannot be captured on this platform (set E2E_WEBGPU_SMOKE=0 on a machine with a real GPU to compare screenshots).`
    );
    await page.close();
    return;
  }

  const canvasElement = await page.$('#world');
  const image = await canvasElement.screenshot();
  compareWithDiagnostics(expect, image, threshold, noParam, diagnostics);

  await page.close();
};

export const testCheckPtoDocument = async (browser, url, expect, threshold, noParam = false, consoleOn = false) => {
  const page = await browser.newPage();
  const diagnostics = collectPageDiagnostics(page);
  await page.setDefaultNavigationTimeout(2000000);
  await page.goto(url);
  if (consoleOn) {
    this.consoleLog(page);
  }
  await page.setViewport({ width: 1000, height: 1000 });
  await page.waitForSelector('p#rendered', { timeout: 2000000 });
  // Samples set `p#rendered` on the first frame and may still be converging
  // (camera damping, IBL setup, ...), so wait a few frames like
  // testCheckWindowRendered does before taking the screenshot.
  await waitForExtraFrames(page);
  const canvasElement = await page.$('#world');
  const image = await canvasElement.screenshot();
  compareWithDiagnostics(expect, image, threshold, noParam, diagnostics);

  await page.close();
};

export const defineTest = (name, mode, errorThreshold) => {
  const url = `http://localhost:8082/samples/test_e2e/${name}?mode=${mode}`;
  test(`${name} ${mode}`, async () => {
    await testCheckWindowRendered(browser, url, expect, errorThreshold, true);
  });
};

export const doTests = (name, modes, errorThreshold = 0.03) => {
  for (const mode of modes) {
    defineTest(name, mode, errorThreshold);
  }
};

export const defineGltfTest = (name, mode, gltfName, gltfFormat, errorThreshold) => {
  const url = `http://localhost:8082/samples/test_e2e/${name}?mode=${mode}&gltf=${gltfName}&gltfformat=${gltfFormat}`;
  test(`${name} ${gltfName} ${mode}`, async () => {
    await testCheckWindowRendered(browser, url, expect, errorThreshold, true);
  });
};

export const doGltfTests = (name, modes, gltfInfo, errorThreshold = 0.03) => {
  for (const gltf of gltfInfo) {
    for (const mode of modes) {
      defineGltfTest(name, mode, gltf.name, gltf.format, errorThreshold);
    }
  }
};
