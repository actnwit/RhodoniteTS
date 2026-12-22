import { expect, test } from 'vitest';
import { RenderPass } from './RenderPass';

/** A render pass with the stencil state only: the constructor creates materials, whose shaders a unit test does not load. */
function createRenderPass() {
  const renderPass = Object.create(RenderPass.prototype) as RenderPass;
  Object.assign(renderPass, { __stencilReference: 0 });
  return renderPass;
}

test('the stencil reference takes an integer from 0 to 255 and rejects anything else', () => {
  const renderPass = createRenderPass();
  expect(renderPass.stencilReference).toBe(0);
  renderPass.stencilReference = 255;
  expect(renderPass.stencilReference).toBe(255);
  for (const value of [-1, 256, 1.5, Number.NaN, '1' as unknown as number]) {
    expect(() => {
      renderPass.stencilReference = value;
    }).toThrow(TypeError);
    expect(renderPass.stencilReference).toBe(255);
  }
});
