import { expect, test } from 'vitest';
import { testCheckWindowRendered } from '../common/testFunc';

const baseUrl = 'http://localhost:8082/samples/test_e2e/RenderStateStencil';

for (const mode of ['webgl2', 'webgpu']) {
  for (const target of ['canvas', 'framebuffer']) {
    test(`regression test RenderStateStencil ${mode} ${target}`, async () => {
      await testCheckWindowRendered(browser, `${baseUrl}?mode=${mode}&target=${target}`, expect, 0.01);
    });
  }
}
