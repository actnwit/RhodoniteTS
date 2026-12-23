/**
 * The names a value parameter of a material type cannot have: Rhodonite's shaders already define `get_<name>`, and the
 * getter generated for the parameter would define it again.
 *
 * WGSL has no function overloading, so any of them fails to compile there. GLSL accepts the ones whose arguments
 * differ, but a material type that works on one backend only is not wanted, so they are reserved on both.
 *
 * `ReservedParamNames.test.ts` compares the list with the getters the engine really has: when it fails, update the
 * list.
 */
const reservedParamNames: ReadonlySet<string> = /* @__PURE__ */ new Set([
  // The members the components store in the GPU instance data
  'viewMatrix',
  'projectionMatrix',
  'viewPosition',
  'lightClusterViewInfo',
  'lightPosition',
  'lightDirection',
  'lightIntensity',
  'lightProperty',
  'worldMatrix',
  'normalMatrix',
  'isVisible',
  'isBillboard',
  'previousWorldMatrix',
  'boneDataLocation',
  'boneData',
  'previousBoneDataLocation',
  'previousBoneData',
  'boneDataInfo',
  'previousBoneDataInfo',
  // The properties of GlobalDataRepository
  'currentComponentSIDs',
  'iblParameter',
  'hdriFormat',
  'iblMipLevelSkip',
  'skinningMode',
  'lightNumber',
  'clusteredLightData',
  'ambientLightIntensity',
  'backBufferTextureSize',
  'vrState',
  'time',
  // The functions of the shader sources
  'instanceIds',
  'position',
  'previousMorphedPosition',
  'radiance',
  'radiance_sheen',
  'sample_from_backbuffer',
]);

/** Returns whether the shaders already define the getter (`get_<name>`) a value parameter of this name would have. */
export function isReservedParamName(name: string): boolean {
  return reservedParamNames.has(name);
}

/** The reserved names, for the test that compares them with the getters of the engine. */
export function _getReservedParamNames(): readonly string[] {
  return [...reservedParamNames];
}
