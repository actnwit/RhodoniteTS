import { expect, test } from 'vitest';
import { testCheckWindowRendered } from '../common/testFunc';

const baseUrl = 'http://localhost:8082/samples/test_e2e/SrgbTextureFormats';

for (const mode of ['webgl2', 'webgpu']) {
  test(`regression test SrgbTextureFormats ${mode}`, async () => {
    await testCheckWindowRendered(browser, `${baseUrl}?mode=${mode}`, expect, 0.01);
  });
}
