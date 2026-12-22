import { expect, test } from 'vitest';
import type { Primitive } from '../geometry/Primitive';
import type { Material } from '../materials/core/Material';
import { RenderPass } from './RenderPass';

/** A render pass with the override state only: the constructor creates materials, whose shaders a unit test does not load. */
function createRenderPass() {
  const renderPass = Object.create(RenderPass.prototype) as RenderPass;
  Object.assign(renderPass, {
    __primitiveMaterial: new Map(),
    _drawStateVersion: 0,
    __isDepthTest: true,
    __depthWriteMask: true,
  });
  return renderPass;
}

test('a changed material override invalidates the sorted draw order, setting the same one does not', () => {
  const renderPass = createRenderPass();
  const materialA = {} as Material;
  const materialB = {} as Material;
  const primitive = { objectUID: 1 } as unknown as Primitive;
  const version = () => renderPass._drawStateVersion;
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
  expect(renderPass._drawStateVersion).toBe(1);
  renderPass.setBufferLessFullScreenRendering(materialA);
  expect(renderPass._drawStateVersion).toBe(1);
  renderPass.setBufferLessRendering(renderPass._primitiveModeForBufferLessRendering, 3, materialB);
  expect(renderPass._drawStateVersion).toBe(2);
  expect(renderPass.material).toBe(materialB);
});

test('a collected primitive override falls back to the primitive material and is recorded once', () => {
  const renderPass = createRenderPass();
  const ownMaterial = {} as Material;
  const primitive = { objectUID: 1, material: ownMaterial } as unknown as Primitive;
  renderPass.setMaterialForPrimitive({} as Material, primitive);
  const version = renderPass._drawStateVersion;
  // What a WeakRef returns once the runtime collected its target.
  (renderPass as unknown as { __primitiveMaterial: Map<number, { deref(): undefined }> }).__primitiveMaterial.set(1, {
    deref: () => undefined,
  });

  expect(renderPass.getAppropriateMaterial(primitive)).toBe(ownMaterial);
  expect(renderPass._drawStateVersion).toBe(version + 1);
  expect(renderPass.getAppropriateMaterial(primitive)).toBe(ownMaterial);
  expect(renderPass._drawStateVersion).toBe(version + 1);
});

test('a changed depth test or depth write mask is recorded, setting the same value is not', () => {
  const renderPass = createRenderPass();
  renderPass.isDepthTest = true;
  renderPass.depthWriteMask = true;
  expect(renderPass._drawStateVersion).toBe(0);
  renderPass.isDepthTest = false;
  expect(renderPass._drawStateVersion).toBe(1);
  expect(renderPass.isDepthTest).toBe(false);
  renderPass.depthWriteMask = false;
  expect(renderPass._drawStateVersion).toBe(2);
  expect(renderPass.depthWriteMask).toBe(false);
});

test('the collection of a primitive override is recorded without a material lookup, unless it was replaced', () => {
  const renderPass = createRenderPass();
  const primitive = { objectUID: 1 } as unknown as Primitive;
  renderPass.setMaterialForPrimitive({} as Material, primitive);
  const overrides = (renderPass as unknown as { __primitiveMaterial: Map<number, { deref(): unknown }> })
    .__primitiveMaterial;
  const heldValue = { renderPassRef: new WeakRef(renderPass), primitiveObjectUID: 1 };
  const version = renderPass._drawStateVersion;

  // Replaced by a live material before the old one was collected: nothing to record.
  RenderPass._onOverrideCollected(heldValue);
  expect(renderPass._drawStateVersion).toBe(version);

  // What the WeakRef returns once the runtime collected the override.
  overrides.set(1, { deref: () => undefined });
  RenderPass._onOverrideCollected(heldValue);
  expect(renderPass._drawStateVersion).toBe(version + 1);
  expect(overrides.has(1)).toBe(false);
});
