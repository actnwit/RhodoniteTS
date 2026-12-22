import { expect, test } from 'vitest';
import type { Primitive } from '../geometry/Primitive';
import type { Material } from '../materials/core/Material';
import { RenderPass } from './RenderPass';

test('a changed material override invalidates the sorted draw order, setting the same one does not', () => {
  // The constructor creates materials, whose shaders a unit test does not load: only the override state is set up.
  const renderPass = Object.create(RenderPass.prototype) as RenderPass;
  Object.assign(renderPass, { __primitiveMaterial: new Map(), _materialOverrideVersion: 0 });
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
