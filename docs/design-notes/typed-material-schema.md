# Typed material schema

Status: step 1 of a staged redesign (2026-12). `PbrUber` is the only material type declared with a schema; the
other materials still declare their parameters in shader comments.

## Why

Before the schema, a material's parameters existed only as comments in the shader sources
(`uniform vec4 u_baseColorFactor; // initialValue=(1,1,1,1), ...` in GLSL and `// #param baseColorFactor: vec4<f32>; ...`
in WGSL). They were written twice, once per backend, and parsed at run time (`AbstractMaterialContent.doShaderReflection`).
As a result:

- `Material.setParameter(name: string, value: any)` cannot be typed, and it silently ignores unknown names.
- The two backends drifted apart: different texture coordinate index types, different environment cube map slots, and
  WebGL2-only parameters. Nobody noticed, because nothing compared them.
- Which parameters exist for which shader variant depended on `#ifdef RN_USE_*` blocks around the comments, and the
  mapping from creation options to defines was written by hand in `createPbrUberMaterial`.

## Design

`defineMaterialType({ name, shaders, defines, features, params, flags })` (in `src/foundation/materials/schema/`)
is the single source:

- `param.*` builders (`f32`, `vec4`, `texture2d`, `f32Array`, ...) describe a parameter's kind, initial value, the
  inspector range, the stage, and `when` (the features whose shader code declares it). Per-backend overrides
  (`webgl: {...}`, `webgpu: {...}`) keep the legacy drift explicit instead of hiding it in two shader files.
- `MaterialSemantics.ts` turns the definitions into `ShaderSemanticsInfo`. These are passed to `CustomMaterialContent`
  as `additionalShaderSemanticInfo`, so the existing declaration and accessor generators
  (`ShaderPropertyAccessorGLSL/WGSL`), the memory layout (`MaterialRepository`) and the inspector work unchanged.
  The shader files no longer contain the material declarations. Chunk uniforms such as `u_currentPrimitiveIdx` in
  `morphVariables.glsl` are still reflected.
- `MaterialType.create(engine, { features })` returns `TypedMaterial<MaterialParamsOf<S, O>>`. A parameter of a feature
  enabled by the literal `true` is required in the type, a disabled one is absent, and one that depends on a run-time
  boolean, an engine check (`available`) or the backend is optional.
- Typed handles (`PbrUber.p.baseColorFactor`) and `setParam` / `getParam` write and read the material's memory directly.
  `setParam` bumps the state versions only when a value changes and never recomputes the fingerprint for values.
  `material.params` is a thin facade on top, with one accessor per parameter on a per-type prototype. It does not use
  a Proxy, because a scene can hold about 10k materials.
- Engine-owned parameters (`owner: 'engine'`: IBL cube maps, shadow maps, the back buffer, the sheen LUT) have no
  handles and do not appear in the types.
- `setParamByName` returns a `Result` with `NotTyped | UnknownParam | Absent | TypeMismatch`, for callers that get
  the name at run time (the editor, animation pointers).
- Texture parameters set through the typed API never switch the alpha mode. `setTextureParameter` still does this for
  compatibility.

## Verification

Step 1 must be invisible: `createPbrUberMaterial` became a wrapper over `PbrUber.create`.

- A temporary test dumped every `ShaderSemanticsInfo` of the old reflection for 55 feature combinations per backend:
  the defaults, all on, all off, each feature toggled from each of these, and volume + transmission.
- It compared them with the schema's output field by field: kind, stage, range, flags, initial values, texture slots
  and samplers, defines (as a set) and content flags. They were identical. The only difference is that
  `pointLightShadowMapUvScale` now starts as a `MutableScalar` instead of an immutable `Scalar`.
- The order of the infos changed, so the memory offsets of the parameters changed. They are generated from the same
  list, so this is consistent.
- The strict Docker E2E run confirms that the rendering is pixel-identical.

## Pitfalls

- The `param.*` builders must return `O & { kind, ... }`, not `ParamDef & O`. Otherwise `when` is the intersection of
  `string | readonly string[]` with the literal, `infer` widens it to `string`, and every feature parameter becomes
  optional.
- Texture slots without `slot` are assigned by `setShaderSemanticsInfoArray` in declaration order. Keep the shadow
  textures last, so the slots match the old auto-assignment (WebGL2 8..26, WebGPU 6..16 then 19..26, skipping the
  environment cube maps at 17/18).

- `shaders` is a factory called by `create`: the backend-gated shader imports must not be read at module top level.
- Single `i32` / `u32` values live in the float32 material data, so `setParam` accepts integers up to 2^24 only.
- WebGPU bind groups bind a sampler for every texture, so a WebGPU texture without `sampler` starts with `repeat`.
- Solo parameters (`solo: true`) are one value per material type; `MaterialRepository` carries that value into each
  new buffer view instead of resetting it to the initial value.

## Next steps

Drive the glTF importer, exporter and `KHR_animation_pointer` mapping from the schema. Then move the other materials
over, add a codemod for the name-based calls, and remove the untyped API in a major release.
