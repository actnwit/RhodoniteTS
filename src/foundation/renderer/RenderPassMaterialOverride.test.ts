import { expect, test } from 'vitest';
import type { Primitive } from '../geometry/Primitive';
import type { Material } from '../materials/core/Material';
import { RenderPass } from './RenderPass';

/** A render pass with the override state only: the constructor creates materials, whose shaders a unit test does not load. */
function createRenderPass() {
  const renderPass = Object.create(RenderPass.prototype) as RenderPass;
  Object.assign(renderPass, { __primitiveMaterial: new Map(), _materialOverrideVersion: 0 });
  return renderPass;
}

test('a changed material override invalidates the sorted draw order, setting the same one does not', () => {
  const renderPass = createRenderPass();
  const materialA = {} as Material;
  const materialB = {} as Material;
  const primitive = { objectUID: 1 } as unknown as Primitive;
  const version = () => renderPass._materialOverrideVersion;
  const start = version();

  renderPass.setMaterial(materialA);
  expect(version()).toBe(start + 1);
  renderPass.setMaterial(materialA);
  expect(version()).toBe(start + 1);
  renderPass.setMaterial(materialB);
  expect(version()).toBe(start + 2);

  renderPass.setMaterialForPrimitive(materialA, primitive);
  expect(version()).toBe(start + 3);
  renderPass.setMaterialForPrimitive(materialA, primitive);
  expect(version()).toBe(start + 3);
  renderPass.setMaterialForPrimitive(materialB, primitive);
  expect(version()).toBe(start + 4);
  expect(renderPass.getAppropriateMaterial(primitive)).toBe(materialB);
});

test('the buffer-less setters record a changed material like setMaterial', () => {
  const renderPass = createRenderPass();
  const materialA = {} as Material;
  const materialB = {} as Material;
  renderPass.setBufferLessFullScreenRendering(materialA);
  expect(renderPass._materialOverrideVersion).toBe(1);
  renderPass.setBufferLessFullScreenRendering(materialA);
  expect(renderPass._materialOverrideVersion).toBe(1);
  renderPass.setBufferLessRendering(renderPass._primitiveModeForBufferLessRendering, 3, materialB);
  expect(renderPass._materialOverrideVersion).toBe(2);
  expect(renderPass.material).toBe(materialB);
});

test('a collected primitive override falls back to the primitive material and is recorded once', () => {
  const renderPass = createRenderPass();
  const ownMaterial = {} as Material;
  const primitive = { objectUID: 1, material: ownMaterial } as unknown as Primitive;
  renderPass.setMaterialForPrimitive({} as Material, primitive);
  const version = renderPass._materialOverrideVersion;
  // What a WeakRef returns once the runtime collected its target.
  (renderPass as unknown as { __primitiveMaterial: Map<number, { deref(): undefined }> }).__primitiveMaterial.set(1, {
    deref: () => undefined,
  });

  expect(renderPass.getAppropriateMaterial(primitive)).toBe(ownMaterial);
  expect(renderPass._materialOverrideVersion).toBe(version + 1);
  expect(renderPass.getAppropriateMaterial(primitive)).toBe(ownMaterial);
  expect(renderPass._materialOverrideVersion).toBe(version + 1);
});
