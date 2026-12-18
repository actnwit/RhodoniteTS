import EntityUIDOutputSingleShaderFragment_ from '../../../webgl/shaderity_shaders/EntityUIDOutputSingleShader/EntityUIDOutputSingleShader.frag';
import EntityUIDOutputSingleShaderVertex_ from '../../../webgl/shaderity_shaders/EntityUIDOutputSingleShader/EntityUIDOutputSingleShader.vert';
import { defineMaterialType } from '../../materials/schema/defineMaterialType';
import { pointCloudParams } from './commonMaterialParams';

// Shaders of a backend excluded at build time (see src/backendFlags.d.ts) are dropped by the bundler.
const EntityUIDOutputSingleShaderVertex =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? EntityUIDOutputSingleShaderVertex_ : undefined;
const EntityUIDOutputSingleShaderFragment =
  typeof __RN_WEBGL__ === 'undefined' || __RN_WEBGL__ ? EntityUIDOutputSingleShaderFragment_ : undefined;

/**
 * The material type that writes the entity UID of each pixel (for picking). WebGL2 only.
 *
 * ```ts
 * const material = EntityUIDOutput.create(engine);
 * ```
 */
export const EntityUIDOutput = /* @__PURE__ */ defineMaterialType({
  name: 'EntityUIDOutput',
  // A factory, so the gated shaders are read when a material is created and never at module top level.
  shaders: () => ({
    webgl: { vertex: EntityUIDOutputSingleShaderVertex, pixel: EntityUIDOutputSingleShaderFragment },
    webgpu: { vertex: undefined, pixel: undefined },
  }),
  // Every material is skinned, so that skinned meshes are picked where they are drawn.
  defines: ['RN_IS_SKINNING'],
  features: {},
  flags: { skinning: true },
  params: {
    ...pointCloudParams,
  },
});

/** The EntityUIDOutput material type's schema type. */
export type EntityUIDOutputMaterialType = typeof EntityUIDOutput;
