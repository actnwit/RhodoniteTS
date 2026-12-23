# Typed material schema

Status: steps 1 and 3 (glTF import, export and `KHR_animation_pointer`) of a staged redesign (2026-12), and the
material types of step 4: `PbrUber`, `ClassicUber`, `Flat`, `EnvConstant`, `EnvConstantScreenSpace`, the materials that
were built on `CustomMaterialContent` (post-processing, shadow map encoding, IBL baking and temporal anti-aliasing), the
materials that had their own `MaterialContent` classes (MatCap, the classic shadow map decoders, DepthEncode, ...) and
MToon 0.x / 1.0 are declared with a schema. Node-based materials build theirs at run time.

## Why

Before the schema, a material's parameters existed only as comments in the shader sources
(`uniform vec4 u_baseColorFactor; // initialValue=(1,1,1,1), ...` in GLSL and `// #param baseColorFactor: vec4<f32>; ...`
in WGSL). They were written twice, once per backend, and parsed at run time (`AbstractMaterialContent.doShaderReflection`).
As a result:

- `Material.setParameter(name: string, value: any)` (removed since) could not be typed, and it silently ignored
  unknown names.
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
- The shaders read a value parameter with a generated `get_<name>`. A name whose getter the engine's shaders already
  have (component members such as `lightDirection`, global properties such as `time`, functions of the shader sources)
  is an error of `defineMaterialType`: WGSL has no overloading and fails to compile, while GLSL accepts some of them.
  The names are a static list (`ReservedParamNames.ts`), since a material type is defined without an engine; its test
  compares the list with the getters the engine really has.
- `MaterialType.create(engine, { features })` returns `TypedMaterial<MaterialParamsOf<S, O>>`. A parameter of a feature
  enabled by the literal `true` is required in the type, a disabled one is absent, and one that depends on a run-time
  boolean, an engine check (`available`) or the backend is optional.
- Typed handles (`PbrUber.p.baseColorFactor`) and `setParam` / `getParam` write and read the material's memory directly.
  `setParam` bumps the state versions only when a value changes and never recomputes the fingerprint for values.
  `material.params` is a thin facade on top, with one accessor per parameter on a per-type prototype. It does not use
  a Proxy, because a scene can hold about 10k materials.
- Engine-owned parameters (`owner: 'engine'`: IBL cube maps, shadow maps, the back buffer, the sheen LUT) have no
  handles and do not appear in the types.
- `setParamByName` returns a `Result` with `UnknownParam | Absent | TypeMismatch`, for callers that get the name at
  run time (the editor, animation pointers) or do not know the material's type. It replaced `setParameter` (see
  "Migrating from the name-based API").
- `getParamByName(material, name)` reads a parameter by name and returns what `material.params.<name>` returns (a
  number, a boolean, a read-only math object view, `{ texture, sampler }`); a material without a schema is read the same
  way from its value objects. `bindAnimatedValue(material, name, animatedValue)` makes an animated value write into a
  parameter's memory, which `setParameter` did when it was given an animated value. It accepts the built-in
  animated values only (`AnimatedScalar`, `AnimatedVector2`, ...), whose values live in the math object the renderers
  read.
- Binding a texture never changes the alpha mode; the caller sets it (the glTF importer from the glTF `alphaMode`, which
  is OPAQUE when omitted). The removed `setTextureParameter` switched a material to `Blend` for a transparent base
  color texture. The engine code that kept that behavior in the first migration (the importer,
  `RHODONITE_materials_node` uniforms, `RenderPassHelper`, `BloomHelper`, the raymarching material copies) no longer
  does: the importer creates its textures without `autoDetectTransparency`, so the switch never fired there, and a
  full-screen pass should not become transparent because of its input.

## glTF bindings

Before, the glTF side of a parameter was written four times, by hand: the importer set every factor, texture,
`texCoord` and `KHR_texture_transform` property in about 600 lines of per-extension code; the exporter wrote them
back in about 900 lines with its own rules for omitting defaults and clamping; the importer derived
parameter names from `KHR_animation_pointer` strings with string heuristics; the exporter had its own
`MATERIAL_POINTER_SUFFIX_MAP` / `MATERIAL_TEXTURE_PATHS`. They disagreed: the exporter mapped `clearcoatNormalScale`,
which no material has, and both sides animated `anisotropyRotation` as a scalar although the material stores
`[cos, sin]`.

Now a parameter declares where it lives in a glTF material with `gltf` (`GltfParamBinding`): a JSON pointer relative
to the material object (`/pbrMetallicRoughness/baseColorFactor`; a texture parameter points to its textureInfo), with
an optional glTF `default`, an `encoding` (`angleToDirection` for the anisotropy rotation), the glTF range
(`minimum` / `exclusiveMinimum`, named as in the glTF JSON schemas) and `import: false` / `export: false` for
parameters the importer / exporter handles itself (`alphaCutoff`, which applies to alpha mode MASK only).

- `getGltfMaterialBindings(schema)` (`GltfMaterialBindings.ts`) builds the table once per schema: `byParam`,
  `byPointer`, and per binding the parent pointer, the default and whether `KHR_animation_pointer` can target it
  (floats stored as they are; not textures, the integer `texCoord` or encoded values). It rejects malformed or
  duplicated pointers.
- `getGltfMaterialBindingsOf(material)` returns the bindings of the material's type, or the PbrUber ones for a
  material without a schema (node-based materials). These read glTF parameters by the same names, as before.
- `importGltfMaterialParams` (`importer/GltfMaterialParamsImporter.ts`) replaces the per-extension importer code. It
  writes present properties, and the glTF default of an omitted property whose holding object exists (the factors of
  a present `KHR_materials_*` extension, the three `KHR_texture_transform` values, metallic/roughness). It writes by
  name, so a material without the parameter ignores it, as before. It applies `KHR_materials_unlit`, which skips the
  metallic-roughness, normal, occlusion and emissive textures. Binding a texture does not change the alpha mode; the
  importer sets it from the glTF `alphaMode`.
- `exportGltfMaterialParams` (`exporter/GltfMaterialParamsExporter.ts`) replaces the per-extension exporter code. It
  writes the textures (through the exporter's texture writer), then the values: encoded, rounded for integer kinds,
  clamped to `minimum`, dropped when not above `exclusiveMinimum` or not finite (for a vector, every component). A
  value equal to its binding's `default` is omitted, a value without a default is always written (`baseColorFactor`,
  `emissiveFactor`, `texCoord`, the normal scale and the occlusion strength). A property of a textureInfo is written only with its texture. Objects
  are created only for what is written into them, and every object created under an `extensions` object is reported
  as used. A material without lighting is written as `KHR_materials_unlit` (base color only, the importer's unlit
  values). `KHR_materials_dispersion` gets the `KHR_materials_volume` it requires. Materials without a schema export
  `diffuseColorFactor` / `diffuseColorTexture` as the base color. `exportGltfMaterialAlpha` writes the alpha mode,
  `alphaCutoff` (MASK only) and `doubleSided`, which the old exporter did not write at all.
- The importer's pointer animation and the exporter's pointer targets look the binding up by pointer / by parameter.
- Only the importer has a fallback for pointers without a binding: the parameter named after the property
  (`<texture>Transform<Offset|Scale|Rotation>` for a `KHR_texture_transform` property, else the last segment), for
  materials of other types and vendor extensions. The fallback is refused when that name is bound to another glTF
  property, so `/extensions/EXT_x/roughnessFactor` does not animate the core roughness factor.
- The exporter emits a material animation only for a parameter with an animatable binding; others are skipped with a
  warning. A vendor property must therefore declare a binding to round-trip.
- Before emitting a channel, the exporter makes sure the exported material contains the target: the material body
  omits glTF defaults, so it creates the missing extension objects (and adds them to `extensionsUsed`) and writes the
  property with the parameter's current value. A missing textureInfo cannot be created, so such a channel is skipped
  with a warning instead of pointing at nothing.
- Bindings accept only kinds with a glTF counterpart (numbers, booleans, `vec2`-`vec4`, textures) and no `solo`
  parameters, whose single value is shared by every material of the type. The importer checks each asset value against
  the binding's kind and skips invalid ones with a warning. It resolves a texture info that the loader did not link
  through its `index`, and leaves the fallback texture bound when the image is not loaded
  (`convertToRhodoniteObjectSimple`).

## Migrating from the name-based API

The steps for applications, with the other changes since v0.28.2, are in [`docs/MIGRATION.md`](../MIGRATION.md).

`Material.setParameter`, `getParameter`, `setTextureParameter`, `getTextureParameter` and
`setTextureParameterAsPromise` have been removed. `scripts/codemods/material-params.mjs` (also in the npm package)
rewrites the calls of a project with the types from the TypeScript 7 API (`typescript/unstable/sync`, so the project
needs `typescript` 7). Run it with the type declarations of a release that still has the methods (it recognizes a call
by the declaration of `Material`), then upgrade:

```sh
node node_modules/rhodonite/scripts/codemods/material-params.mjs --project tsconfig.json          # prints
node node_modules/rhodonite/scripts/codemods/material-params.mjs --project tsconfig.json --write  # rewrites
```

- A call on a typed material whose type always has the parameter, with a value of the parameter's type, becomes
  `material.params.name = value`. The `create*Material` factories return typed materials (`MaterialOfType<typeof
  PbrUber>`: the parameters of the features they enable from run-time options are optional), and `MaterialOfType`
  types a field that holds one.
- Any other call becomes `setParamByName(material, name, value)`: an untyped receiver (a `Material` field, any
  material of a primitive), a parameter only some materials have, a value of another type. Ignoring its result skips
  materials without the parameter, as `setParameter` did. So that it can replace `setParameter` everywhere, it also
  sets engine-owned parameters, takes a number for a `bool` and a boolean or a `Scalar` for a number, and writes by name, as
  before, the parameters of a material without a schema (node-based materials) and the parameters a material has but
  its schema does not declare (the uniforms reflected from shader chunks, such as `currentPrimitiveIdx`).
- `setTextureParameter` becomes `params.name = { texture, sampler }` or `setParamByName` the same way, except for the
  base color textures: `setTextureParameter` sets the alpha mode to Blend for a transparent texture, which the new API
  leaves to the caller.
- It uses `Rn.setParamByName` when the file imports the `Rn` namespace, and adds `import { setParamByName } from
  'rhodonite'` otherwise (`--import-from` changes the module; a path is imported relatively).
- An optional call (`material?.setParameter(...)`) becomes `if (material) { ... }` only when the receiver is a
  variable (a property or a getter could return another material the second time) and the call is a statement of its
  own in a block (as the unbraced body of an `if`, the guard could take the `else`).
- It lists, without changing them, the reads (`getParameter`, `getTextureParameter`: `getParamByName` returns plain
  values, not the value objects), animated values (`bindAnimatedValue`), `setTextureParameterAsPromise` (await the
  texture and pass the sampler it needs: it bound none, so WebGL2 sampled a 2D texture with linear clamp-to-edge,
  while a texture set without a sampler now gets linear repeat), the optional calls above, calls
  used as values, spread arguments, calls nested in the arguments of another rewritten call, and calls where the
  helper's name (`setParamByName`, or the `Rn` namespace) is shadowed or the file imports another `setParamByName`.
- Run it on a clean working tree. Each file is replaced atomically (written to a temporary file and renamed), and a
  file that changed after the codemod read it is skipped with a non-zero exit code (a save in the instant between that
  check and the rename is not detected, so no editor or generator should write the files meanwhile). `--exclude` skips paths that
  contain a text.

In this repository it rewrote 123 calls in `src` (6 to `params`: most receivers are `Material` fields) and 125 in
`samples` (46 to `params`). The rest was migrated by hand: the reads to `getParamByName` or `params` (the renderers,
which need the texture slot or the value object, use the internal `Material._getTextureBinding` and
`_getParameterValue`), the animated values to `bindAnimatedValue` (the animation system calls
`Material._bindAnimatedValue` every frame), and the texture calls to `setParamByName`. RhodoniteEditor2 was migrated
the same way (42 calls rewritten, 20 by hand), and the methods were removed after it. The tests that import the built
package call `setParamByName` and the internal `_getParameterValue` through local declarations, because CI
type-checks them against the tracked `dist`, which can predate them; they run against a fresh build.

## Other material types

`ClassicUber`, `Flat`, `EnvConstant` and `EnvConstantScreenSpace` (`helpers/materials/<Name>MaterialType.ts`) follow
`PbrUber`; their `create*Material` factories are wrappers with the same options that return typed materials
(`MaterialOfType<typeof ClassicUber>`; the parameters of features chosen by run-time options are optional). Definitions used by several
types live in `commonMaterialParams.ts`: the shadow map parameters (spread into a schema with a `shadow` feature), the
background parameters of the two environment materials, the inspector ranges and `gltfTextureInfo`.

- Their diffuse color is bound to the glTF base color (`diffuseColorFactor`, `diffuseColorTexture`, and for `Flat` the
  texture transform). Before, these materials had no schema and the exporter wrote the diffuse color through an alias;
  with a schema, their own bindings replace the PbrUber ones. The alias stays for the materials without a schema.
  The classic `diffuseColorTextureTransform` packs scale and offset into one `vec4`, which has no glTF counterpart.
- Everything these materials used to inherit from the PbrUber bindings by name is now bound in their own schemas:
  `alphaCutoff` (`gltfAlphaCutoff`, which the alpha writer and `KHR_animation_pointer` look up) and the classic
  `normalTexture`. A new material type must bind these itself; nothing falls back to PbrUber once it has a schema.
- The exporter writes the unlit fallback of the core material (`metallicFactor` 0) for every material without
  lighting, whether or not its type binds the metallic factor.
- Features without a define drive only the content flags (`skinning`, `morphing`): the classic and flat shaders always
  get `RN_IS_SKINNING`, as before.

The second part of step 4 moved the materials that were built on `CustomMaterialContent`: `DepthMomentEncode`,
`ParaboloidDepthMomentEncode`, `FXAA3Quality`, `GammaCorrection`, `PanoramaToCube`, `PrefilterIBL`, `ToneMapping`,
`GaussianBlurForEncodedDepth`, `GaussianBlurMaterial` (the `GaussianBlur` type; the name `GaussianBlur` is taken by
the blur helper class) and the internal `MotionVector` and `TemporalAAResolve`.

- A flag can be `true` instead of a feature name, for a material type whose materials are always lit, skinned or
  morphed: `ParaboloidDepthMomentEncode` is lit (it reads the light position) and `MotionVector` is skinned and morphed.
- `param.mat4` declares a single matrix (`previousViewProjectionMatrix`).
- `ToneMapping` declares the default operator `RN_USE_GT_TONEMAP` in `defines`;
  `ForwardRenderPipeline.setToneMappingType` replaces it on the material.
- `FXAA3Quality` and `GaussianBlurForEncodedDepth` have WebGL2 shaders only (`webgpu` shaders undefined), as before.
- `SummedAreaTable` (`createSummedAreaTableMaterial`) was removed instead of given a schema: its shader sampled a
  `sampler2DRect`, which GLSL ES 3.00 does not have, so it never compiled on WebGL2; it had no WebGPU shader and no
  test.

The third part moved the materials that had their own `MaterialContent` classes and declared their parameters in
code: `ColorGradingUsingLUTs`, `DepthEncode`, `DetectHighLuminance`, `EntityUIDOutput`, `FurnaceTest`, `MatCap`,
`ShadowMapDecodeClassic`, `SynthesizeHDR` and `VarianceShadowMapDecodeClassic`.

- A schema can name a `content` class: a `CustomMaterialContent` subclass with rendering hooks. `DepthEncode`,
  `ShadowMapDecodeClassic` and `VarianceShadowMapDecodeClassic` keep theirs, reduced to the per-material hook that sets
  the light camera values (`zNearInner`, `zFarInner`, `lightViewProjectionMatrix`, declared `owner: 'engine'`). The
  other six classes had no hooks and were removed (a breaking change of the exports).
- The textures and render passes these classes took as constructor arguments are bound by the `create*Material`
  factories after `create` (`bindInitialTexture`), which keeps the sampler the material used to start with: none for
  the render targets on WebGL2 (the texture's own settings), the shared clamp sampler for `DetectHighLuminance` and
  `SynthesizeHDR`, and the given sampler for the LUT and MatCap textures. The factories also do the other construction
  work (loading a texture from a URI, shrinking the depth render passes' viewports). Typed `create` alone does not bind
  the depth render pass of a shadow map decoder, whose content then keeps the values it has.
- `ShadowMapDecodeClassic` no longer declares `normalTexture`: its shader does not read it, and it shared slot 1 with
  `depthTexture`, which the schema rejects.
- The `zero` fallback texture (black with zero alpha) is the start of the unused `SynthesizeHDR` inputs.
- Shared definitions: `pointCloudParams`, `depthCameraPlaneParams`, `lightViewProjectionMatrixParam` and the
  `classicShadowDecodeFeatures` of the two decoders.

The fourth part moved MToon: `MToon1` (VRM 1.0, `VRMC_materials_mtoon`) and `MToon0x` (VRM 0.x). Both stay in the
`rhodonite/optional-materials` subpath with their factories.

- `MToon1` binds the `VRMC_materials_mtoon` properties (`export: false`: Rhodonite does not export VRM), so the glTF
  importer sets them and the hand-written `setupMToon1` of `ModelConverter` is gone. The core properties (base color,
  normal, emissive) were imported through the PbrUber bindings by name; they are now its own bindings. The string
  `outlineWidthMode` has no numeric glTF counterpart, so `createMToon1Material` sets it (before, `setupMToon1` did).
  Its `MToon1MaterialContent` had only the morphing hook that `CustomMaterialContent` provides, and was removed.
- VRM 0.x stores a material as Unity shader properties (`_Color`, `_OutlineWidthMode`, ...), not glTF properties, so
  `createMToon0xMaterial` maps them to the features (the outline, width, color, blend and debug modes; whether a
  normal map and an outline width texture exist), the parameters and the render state (blending, culling, depth
  write). `MToon0xMaterialContent` keeps the hooks that set the camera's up vector and the aspect ratio of screen space
  outlines; its constructor changed (a breaking change). Only `normalTexture` is a glTF binding: the PbrUber bindings
  used to import the glTF normal texture into it by name, before the VRM `_BumpMap` replaces it.
- The image-based lighting cube maps are shared with PbrUber (`iblEnvironmentTextureParams`).

## Verification

Step 3 compared the material parameters, alpha mode, culling and translucency that the old and the new importer set
for synthetic glTF materials: every extension with all properties, textures and transforms; extensions without
properties; textures without transforms; partial transforms; unlit; blend; minimal and empty materials. They were
identical. Two cases differ on purpose:

- An unlit material no longer gets the `KHR_texture_transform` of its (unused, unset) normal texture.
- A material without `pbrMetallicRoughness` now gets its occlusion texture and `KHR_materials_*` properties. The old
  importer read them only inside the `pbrMetallicRoughness` branch, so it enabled the features but dropped the values.
  Such a material with `KHR_materials_transmission` now also enables the transmission rendering
  (`rnLoaderOptions.transmission`).

`MaterialAnimationPointerRoundTrip.test.ts` imports a glTF with material pointer animations through the built
package and exports it again.

The exporter was compared the same way: 20 synthetic materials (every feature with non-default values, with and without
textures and transforms; initial values; glTF defaults; unlit; transmission or dispersion alone; values out of the glTF
range; partial specular, transforms and anisotropy; alpha MASK / BLEND; the classic material) written by the old and
the new exporter. Every texture resolves to the same image. The differences are intended:

- Values equal to their glTF default are omitted: metallic/roughness 1, identity `KHR_texture_transform` objects
  (the old exporter wrote one for every texture), and the default factors inside an extension. An extension whose
  values are all defaults and that has no texture is omitted, e.g. a `KHR_materials_volume` with thickness 0 and an
  infinite attenuation distance.
- Texture indices follow the schema order.
- An unlit material gets roughness 1 (omitted), as the importer sets, instead of the old `max(roughness, 0.5)`.
- `alphaCutoff` (alpha mode MASK) and `doubleSided` are written.

The PbrUber initial `attenuationDistance` (1e-6) is not the glTF default, so a material with the transmission feature
but no volume still exports a `KHR_materials_volume` holding only that distance, as before; with thickness 0 it has no
effect. `MaterialGltfRoundTrip.test.ts` exports a material with every glTF-bound value set and imports it back.

The step 4 material types were compared the same way as PbrUber in step 1 (below): every option combination of the four
factories on both backends, including the current parameter values. They are identical except for:

- the WebGPU flat material's `diffuseColorTexture` fallback, which was blue (the WGSL declaration differed from the
  GLSL one) and is now white, so an untextured flat material is no longer tinted blue on WebGPU;
- the type names of the environment materials, which now end with `_` like the others (`EnvConstant__...`);
- the parameter order of the WebGPU flat material (memory offsets), and `pointLightShadowMapUvScale` as for PbrUber.

The second part was compared the same way (both backends, the skinning and morphing combinations of the shadow map
encoders). The differences are:

- `PrefilterIBL`'s cube map had no fallback texture (the comment parser looked for a white cube texture, which does not
  exist); it now starts with the black cube texture;
- the type names of the full screen materials now end with `_` like the others;
- WebGPU textures declared in code (`GaussianBlur`, `TemporalAAResolve`) now start with the default sampler, like every
  schema texture; the passes set their own samplers;
- the inspector range of the textures declared in code (meaningless for textures), immutable initial values that are
  now mutable, and the order of `currentPrimitiveIdx` in the WebGL2 `MotionVector` material (memory offsets).

The third part was compared the same way (every option combination of the nine factories, with stand-in render passes
and textures; both backends for `DetectHighLuminance` and `SynthesizeHDR`). Defines, content flags and current values
are identical. The differences are:

- the type names that ended without `_` (`ColorGradingUsingLUTs`, `EntityUIDOutput`, `FurnaceTest`, `MatCap`,
  `SynthesizeHDR`) now end with it;
- `ShadowMapDecodeClassic` no longer declares `normalTexture` (above);
- the morphing variants of the two shadow map decoders declare `currentPrimitiveIdx` from the morphing shader chunk,
  as every `CustomMaterialContent` material does (the old classes did not reflect their shaders);
- the textures start with their fallback texture and get the given texture as their value (so `DepthEncode`'s
  `depthPow` starts at 1 and the factory sets its option), plus the texture ranges and mutable initial values as in
  the second part.

MToon was compared the same way (78 option combinations per backend: the feature flags, every blend, cull, outline
and debug mode of VRM 0.x, and the VRM 1.0 alpha modes, double sidedness and normal texture), including the content's
definitions and the render state. Defines, flags, blending, culling, depth write and current values are identical.
The differences are:

- the MToon 0.x fallback textures no longer get the first two samplers of the factory's `samplers` option (they are
  constant textures, so the sampler does not change what they sample); the importer binds the real textures with their
  samplers as before;
- `outlineColor` was a `vec3` with a `Vector4` value, and is a `Vector3` now;
- the MToon 1.0 factory sets `outlineWidthMode`, and `makeOutputSrgb` starts at true (the factory sets its option);
- the MToon 0.x initial values are the schema defaults, and the factory sets the VRM values; the WebGPU parameter order
  (memory offsets) follows the schema; `createMToon0xMaterial` no longer writes `debugMode` into the caller's
  `floatProperties`.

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
- Texture slots are assigned per variant in declaration order (see "Texture slots"), so reordering the textures of a
  schema renumbers them. That is harmless (nothing outside the material reads a fixed slot), but it changes the
  material dumps used to compare two versions.

- `shaders` is a factory called by `create`: the backend-gated shader imports must not be read at module top level.
- Single `i32` / `u32` values live in the float32 material data, so `setParam` accepts integers up to 2^24 only.
- WebGPU bind groups bind a sampler for every texture, so a WebGPU texture without `sampler` starts with `repeat`.
- Solo parameters (`solo: true`) are one value per material type; `MaterialRepository` carries that value into each
  new buffer view instead of resetting it to the initial value.

- A glTF binding with `default` writes that value on import whenever the object holding the property exists, and is
  omitted on export when the value equals it. Give a default only where glTF defines one for an omitted property, and
  declare it even when it equals the initial value: materials without a schema receive the same writes by name.
- Exported values come from float32 material memory, so the exporter treats a value as equal to the default when
  `|value - default| <= 1e-6 * max(1, |default|)`: relative for defaults above 1 (`iridescenceIor` 1.3 is stored as
  1.2999999523), absolute 1e-6 otherwise. A value within 1e-6 of a zero default is therefore omitted: a texture
  rotation of 5e-7 radians, or a dispersion of 5e-7.
- `KHR_materials_dispersion` requires `KHR_materials_volume`. The exporter adds it with the material body and again
  after creating an animation target (`addRequiredGltfExtensions`), since an animated dispersion that starts at the
  default 0 is omitted from the body.
- Omitting defaults makes `KHR_animation_pointer` targets disappear from the material body; the exporter's
  `__ensureMaterialAnimationTarget` writes them back for animated parameters.

## Structured texture parameters

A material-owned texture was declared as five parameters: the texture, `<base>TexcoordIndex` and
`<name>TransformScale` / `Offset` / `Rotation`. In `PbrUber`, 76 of the 133 parameters were these members of 19
textures; each texture repeated the same four entries with the same ranges and glTF pointers, and a caller set five
properties for what glTF calls one `textureInfo`.

### Schema

A texture declares its members with one option, and its glTF binding with the `textureInfo` path:

```ts
baseColorTexture: param.texture2d('white', {
  slot: 1,
  textureInfo: true, // adds the texture coordinate set and the KHR_texture_transform values
  gltf: '/pbrMetallicRoughness/baseColorTexture',
}),
```

`defineMaterialType` adds the member parameters after the texture (`expandTextureInfos`), with the names, kinds,
initial values, inspector ranges and glTF pointers (`<path>/texCoord`, `<path>/extensions/KHR_texture_transform/
{offset,scale,rotation}` with their glTF defaults, and the texture's `import` / `export` flags) the hand-written ones
had. `MaterialType.schema` is the expanded schema, so the glTF bindings, `setParamByName` and `getParamByName`, the
shader declarations, `KHR_animation_pointer` and the editor's rows see the members as before. The members follow the
texture's `when`; `textureInfo: { when }` gives them other features (`'always'` for none), which `normalTexture`
(the shader reads its texture coordinates for the tangent frame either way) and `thicknessTexture` (also read for
`transmission`) need. These features must include the texture's (checked when the type is declared): a texture
without its members would make a patch, or a view copied from another variant, fail on a missing member. A schema can be
declared again from the `schema.params` of another type, or a spread of it with
parameters added: the added definitions are recognized by identity (`generatedParamDefs`) and added again after their
texture, while a parameter of the application with a member's name is still an error. Handles exist for the declared
parameters only, but their `index` is the position in the expanded schema.

The 19 `PbrUber` textures and the `MToon1` base color and normal textures use it. A dump of the parameter definitions
before and after showed the same 141 / 48 parameters with the same options, except:

- WebGPU declares the texture coordinate set as `u32` for all of them; the three oldest `PbrUber` textures and the two
  `MToon1` ones used `f32`, and their WGSL reads were already wrapped in `u32(...)`.
- The members now follow their texture in the memory layout (the generated offsets follow).

The textures with only some of the members keep explicit parameters: the `MToon1` `VRMC_materials_mtoon` textures and
the emissive texture (a texture coordinate set only), and the `Flat` diffuse texture (scale and offset only).

### Typed API

`material.params.<texture>` takes a texture or the fields to change, flat and named as in glTF:

```ts
material.params.baseColorTexture = texture;                           // bound with a linear, repeating sampler
material.params.baseColorTexture = { texture, sampler, texCoord: 1 };
material.params.baseColorTexture = { offset: [0.5, 0] };              // the other fields keep their values
const view = getParam(material, PbrUber.p.baseColorTexture)!;          // a live TextureInfoView
view.rotation = 0.5;
```

- Omitted fields keep their values: the editor and the importer replace a texture without touching its transform, and
  resetting it would make a swap of the image move the mapping. The sampler is the exception: a texture given without
  a sampler gets a linear, repeating one, as a bare texture always did; a sampler given alone rebinds the current
  texture.
- Every field is validated before anything is written, and an unknown field is rejected (a misspelled `texcoord`
  would otherwise do nothing).
- Reading returns a `TextureInfoView`, created on access (no per-material object for the 10k-material case). Its
  getters read the current values; setting `texCoord`, `offset`, `scale` or `rotation` writes them. It has no own
  keys, so it can be given to another material as the fields to copy. A patch without any field is rejected
  (`TypeError`): spreading a view (`{ ...view }`) gives an empty object, and code that spread the
  `{ texture, sampler }` record the getter returned before must fail instead of silently keeping the old binding.
- `setParam` / `getParam` with the texture's handle (`TextureInfoParamHandle`, `textureInfo: true`) and
  `setParamByName` / `getParamByName` with its name do the same. The member names stay valid by name; they have no
  handles and are not properties of `params`.
- A TypeScript mapped type cannot give a property a read type and a different write type (accessor pairs with
  different types exist only in explicit declarations), so `params.<texture>` is typed by what it takes
  (`TextureInfoValue`). Typed reads go through `getParam`, which returns `TextureInfoView`.

Breaking: `material.params.<name>TransformScale` and the other members are no longer properties of `params`; set
`params.<texture> = { scale }` (or use `setParamByName` with the member name).

### Not in this step

- Color space metadata (which textures the shaders decode from sRGB) and a check of sRGB texture formats.
- Packing the transform into fewer GPU values (four reads per texture).

## Render state

### Problems (verified in code, 2026-12-19)

- `cullFace`, `cullFaceBack`, `cullFrontFaceCCW`, `colorWriteMask`, `zWriteWhenBlend` and `isTranslucent` were plain
  fields. Writing them did not recompute the string fingerprint or bump a version, but the WebGPU pipeline read the
  cull state and the color write mask, and the WebGL multi-draw key read the fingerprint.
- The glTF importer sets `cullFace` after `alphaMode`. A temporary unit test with that order: a double-sided and a
  single-sided material of one type ended with the same fingerprint and the same `pipelineStateVersion`, so the
  WebGPU pipeline key (`primitive fingerprint, material fingerprint, type, render pass, zWrite`) was the same for both
  and they could share one cached pipeline with one cull mode. The color write mask was not in the fingerprint at all.
- A cached WebGPU pipeline was valid when the drawing material's `pipelineStateVersion` equaled the version stored
  for the key, so two materials with the same key and different versions recreated the pipeline in turn.

### Design

- `material.renderState` (`MaterialRenderState`, created on first access) holds the fixed-function state:
  `cullMode: 'back' | 'front' | 'none'`, `frontFace: 'ccw' | 'cw'`, `colorWriteMask` (stored as a frozen copy),
  `blendColor` / `blendAlpha` (`{ srcFactor, dstFactor, operation }`, a patch keeps the omitted fields; with `Min` /
  `Max` the factors become `One`, the WebGPU rule the old setters applied), `depthWriteWhenBlend` and
  `alphaToCoverage`. Every setter validates its value (a `TypeError` leaves the state unchanged).
- `alphaMode` and `isTranslucent` stay on `Material` (glTF material properties that also choose the shader defines
  and the render queue); both are accessors now.
- Every change updates `Material._renderStateKey`, a number: the packed render state (27 bits), the alpha mode and the
  translucency. The state version and the pipeline state version are bumped only when the key changes. It replaces
  `calcFingerPrint` / `_getFingerPrint`.
- The WebGPU pipeline cache key is `primitive fingerprint, render pass, zWrite, shader program handle, render state
  key, pipeline layout, depth-only, depth compare`. The shader program handle changes when a program is recreated
  (handles are never reused), so the per-material version check is gone and materials with the same state share
  pipelines. The multi-draw key uses the render state key. The shader program key no longer contains the render
  state: the only state the shaders read is the alpha mode, whose definitions the backends append.
- WebGL keeps the culled face when culling is off (`cullMode: 'none'` does not touch `gl.cullFace`), as before.
- Breaking: the fields and methods above are removed from `Material` (`setBlendFuncFactor`,
  `setBlendFuncSeparateFactor`, `setBlendEquationMode` and the six blend getters too). `scripts/codemods/material-params.mjs`
  rewrites what keeps its meaning (`colorWriteMask`, `zWriteWhenBlend`, `alphaToCoverage`, `cullFace = false`,
  `cullFrontFaceCCW`, the blend getters and setters) and lists the rest: `cullFace = <other>` and `cullFaceBack`
  (the cull mode depends on both), in-place changes of the color write mask (now frozen), a mask that is not a
  four-element tuple, writes through destructuring, and `calcFingerPrint()`. A blend call whose receiver is not a
  variable or whose arguments may have side effects becomes a block that evaluates the receiver once and every
  argument before setting either channel, as the method did.
- The glTF importer turns culling off for a double-sided material and on for a single-sided one, keeping the face the
  material's factory chose (a VRM 0.x MToon material can cull the front faces).
- Not in this step: per-material depth test / compare, stencil, the primitive fingerprint. The depth compare and depth
  write came later ("Render state depth"); stencil is still to come.

## Texture slots

### Problems (verified in code, 2026-12-19)

- The schemas numbered texture slots by hand (`slot` and per-backend `webgl` / `webgpu` slot overrides): the PbrUber
  core textures 1-5, MToon 0.x 1-5 and 9-13, MToon 1.0 matcap / rim / emissive / outline width at 9-12 on WebGL2 and
  6-9 on WebGPU, the IBL cube maps at 6/7 on WebGL2 and 17/18 on WebGPU. The other textures took free slots in
  `AbstractMaterialContent.setShaderSemanticsInfoArray`. An application schema had to pick numbers that avoid both.
- Nothing needs fixed numbers: the shader declarations are generated from the schema, WebGL2 sets each sampler
  uniform to the slot (`uniform1i`) and WebGPU builds the bind group entries from it, both reading the material's
  slot. The only engine-reserved unit is WebGL2 unit 0 (the data texture). Unit 15, which the texture uploads and the
  multiview blit use, needs no reservation: `WebGLTextureUnitState` tracks those binds, so the next draw binds its
  texture again. (The multiview blit binds its source on the raw context, which left the tracker stale; its caller
  now makes the tracker forget that unit and its sampler first, and records the source afterwards.)

### Design

- `slot` is no longer an option of `param.texture2d` / `textureCube` / ... or of their `webgl` / `webgpu` overrides
  (breaking for application schemas that set it; deleting it is the migration).
- `create` numbers the textures of the variant from 1 in declaration order. A texture of a disabled feature takes no
  slot; a texture that only the other backend declares does, so every texture has the same slot on both backends.
  A variant with more than 31 textures (WebGL2 guarantees 32 combined units) throws when it is created.
- `setShaderSemanticsInfoArray` still gives free slots to textures with slot -1 (reflected and node-based materials).
  It also moves a texture whose slot an earlier texture (or the WebGL2 data texture, slot 0) uses to a free slot: a material type numbers its textures
  without knowing the textures reflected from its shaders (merged before them), so a custom shader that declares a
  texture at slot 1 would otherwise share it with the schema's first texture. Only that mixed case loses the equal
  slots on both backends. The reflected infos are cached and shared, so a texture whose slot changes gets a copy of
  its info.
- The duplicate fixed slot check of `defineMaterialType` is gone with the fixed slots.

### Verification

- A dump of 329 material variants (all built-in factories, the PbrUber features one by one and all together, the
  MToon 0.x / 1.0 option sets, both backends) built from `main` and from the branch differs in the texture slots only.
  The slots of each variant are unique, in declaration order, and equal on both backends. The largest slot stays 26
  (PbrUber with every feature on WebGL2); MToon 0.x now uses 1-12 instead of 1-18 with gaps.

### Not in this step

- Checking the number of textures per shader stage against the device limits: see "Texture limits per shader stage"
  below.

## Texture limits per shader stage

### Problems (measured in Chrome on macOS, 2026-12-21)

- WebGL2 guarantees 16 texture units per stage (`MAX_TEXTURE_IMAGE_UNITS`, `MAX_VERTEX_TEXTURE_IMAGE_UNITS`), and
  common devices report exactly 16. The data texture takes one in each stage, so a material can read 15. A PbrUber
  material reads 24 with every feature (26 with shadows); occlusion, emissive, clearcoat, volume, sheen and anisotropy
  together already read 16. Its program then fails to link, which is reported only when
  `Config.cgApiDebugConsoleOutput` is on; the draw uses the previously bound program, so the primitive renders with
  another material's shader.
- WebGPU binds each texture with its own sampler, visible to the vertex and fragment stages (the sheen environment
  cube map to the fragment stage only), so every texture counts in the fragment stage. The adapter reported
  `maxSampledTexturesPerShaderStage` 48 but `maxSamplersPerShaderStage` 16, and the device was requested with the
  default limits (16 for both). An over-limit material makes its bind group layout invalid, and with it the pipeline,
  the render bundle and the command buffer that draws it: nothing of the frame is drawn.
- The E2E container (Mesa llvmpipe / lavapipe) has higher limits, so CI cannot see either failure.

### Design

- `ICGAPIResourceRepository.getMaxMaterialTexturesPerShaderStage()` returns the textures a material can read per
  stage: the WebGL2 limits minus the data texture, the WebGPU sampled texture limit (samplers are shared, see
  "WebGPU sampler sharing" below; first the lower of the sampled texture and sampler limits).
- WebGPU requests the adapter's `maxSampledTexturesPerShaderStage` and `maxSamplersPerShaderStage`, so the limit is
  the device's own instead of the default 16 where the device allows more.
- `create` counts the textures of the variant per stage (the declared `stage` on WebGL2; every texture in the fragment
  stage on WebGPU) and compares the counts with the limits. An over-limit variant logs one error per engine and
  variant, naming the enabled features and the textures, and its materials get `Material._isOverTextureLimit`.
  `isSkipDrawing` skips them on both backends, so the rest of the frame is drawn (the WebGL2 drawer checks it for every
  primitive: a failed program has the invalid uid, which is also the initial last shader, so a check only on program
  changes let the first such primitive of a frame through). A buffer-less (full-screen) pass
  with such a material records no draw but is still reported as rendered: the frame renderers skip a pass that
  reported nothing until its sort result changes, which `setMaterial` does not do, and the WebGPU pass must still open
  its attachments (clear, MSAA resolve). Without a graphics API (`RenderBackend.None`) nothing is checked.
- WebGPU shares samplers between the textures of a material: see "WebGPU sampler sharing" below (and the next
  section for the textures a material declares).

## Texture features

### Problems (verified in code, 2026-12-21)

- A PbrUber feature declared and sampled every texture of its glTF extension, also when the glTF material had only
  factors: clearcoat always read three textures, sheen two (plus its LUT and environment). Most extension materials
  have one texture or none, so most of the textures that pushed a material over the limit above were the white
  fallbacks.

### Design

- A feature can refine another (`requires`, declared before it): it is disabled whenever that one is, at run time and
  in the types (`FeaturePresence` is the presence of the feature and of the one it requires, so the parameters of
  `clearcoatTexture` are absent without `clearcoat` even though `clearcoatTexture` is on by default).
- Each PbrUber extension texture is a feature of that name (`clearcoatTexture`, `sheenColorTexture`, ...), on by
  default and requiring its extension's feature, with a `RN_USE_<NAME>` define. The texture and its `textureInfo`
  parameters exist with that feature only. The shaders sample the texture inside the define and otherwise use the
  value of the fallback texture (1 for the white ones, the tangent-space normal (0, 0, 1), the anisotropy direction
  (1, 0) with strength 1), so a material created by an application (every texture feature on) renders as before. An
  imported material without the texture uses the exact values instead of the 8-bit fallback texels (the normal and
  anisotropy fallbacks store 127 or 128 for 0.5). Measured in Chrome on macOS (a sphere drawn with each pair of
  variants): no pixel changes for transmission, volume and diffuse transmission; at most 3/255 for iridescence,
  specular and anisotropy; with clearcoat and sheen, only the clearcoat normal fallback changes pixels (WebGL2 86
  pixels, at most 14/255; WebGPU 480 of 26668 pixels, at most 57/255).
  `thicknessTexture`'s `textureInfo` used to be declared with `transmission` too; nothing read it there.
- The glTF importer enables the texture features of the textures the glTF material has (`getGltfTextureFeatures`:
  a feature named after a texture parameter with a glTF binding, that requires another feature), the way it already
  chose `occlusion` and `emissive`. A factor-only clearcoat material reads no clearcoat texture. An application that
  binds an extension texture to an imported material that had none needs a material created with that feature
  (`createPbrUberMaterial(engine, { ..., features: { clearcoatTexture: true } })` or `PbrUber.create`).

## WebGPU sampler sharing

### Problems (measured in Chrome on macOS, 2026-12-21)

- WebGPU bound each texture with a sampler of its own (`@group(2) @binding(<texture slot>)`), so a material could
  read `min(maxSampledTexturesPerShaderStage, maxSamplersPerShaderStage)` textures: 16 on the Mac (48 sampled
  textures, 16 samplers). A PbrUber material with every extension reads 24 and was not drawn.
- The textures of a glTF material are almost always sampled the same way (repeat, linear mipmapped), and every
  texture bound without a sampler gets the same default one, so most of those samplers were identical.

### Design

- `Sampler._descriptorKey` identifies the sampling state (filters, wrap modes, anisotropy, comparison).
  `Material._getSamplerAssignment()` (`MaterialSamplerAssignment.ts`) gives each texture of the material a sampler
  binding in declaration order: textures whose samplers have the same key share one; the IBL cube maps
  (`diffuseEnvTexture`, `specularEnvTexture`, `sheenEnvTexture`) get one each, since their samplers come from the
  render pass environment at draw time. It is cached until a texture binding changes.
- The WGSL accessors declare the textures only. The shader program builder (`applyWgslSamplerAssignment`) appends
  `@group(2) @binding(i) var rnMaterialSampler<i>: sampler;` for each binding and replaces each texture's sampler name
  (`baseColorSampler`, ...) with the name of its binding, as a whole word, where it refers to the module-scope
  sampler: a function parameter or a local declared with such a name (in a custom shader, say) shadows it until the
  end of its block (a `for` initializer until the end of the loop) and is kept, as are struct members, so that two
  parameters whose textures share a binding never end up with the same name. Comments, which nest in WGSL, are
  skipped, and identifiers are read whole by WGSL's Unicode rules (XID_Start, XID_Continue). While an identifier of the module starts with `rnMaterialSampler`, underscores are added to the prefix, so
  that no declaration of a custom shader can capture a replaced reference. WGSL has no alias for a sampler (a `let`
  cannot hold one) and forbids two variables with the same group and binding, so the names are replaced in the source;
  module-scope declarations can follow their uses, so they are appended. The assignment key is part of the shader
  program cache key, so materials of one variant with the usual all-equal samplers still share a program.
- `WebGpuBindGroups` binds the samplers by the same assignment (the first texture of a binding provides its sampler;
  the layout visibility is the union of its textures'). A binding whose textures are all unbound gets the dummy cube
  map's sampler. `WebGpuSamplers.createTextureSampler` also returns one GPU sampler per descriptor (GPU samplers are
  immutable and never deleted), so equal samplers make equal bind groups.
- When a texture binding changes the assignment, `WebGpuStrategyBasic._needsShaderProgramSetup` sees that the
  programs were built with another key (`Material._shaderSamplerAssignmentKey`) and invalidates the programs of every
  primitive of the material. The key is compared before the readiness of the primitive at hand: the key belongs to the
  material, so if a primitive without a program were set up first, it would record the new key while the other
  primitives kept programs built with the old one, and those would be drawn with bind groups of the new assignment.
- A material whose assignment has more bindings than `maxSamplersPerShaderStage` (the IBL cube maps count, one each)
  logs an error once per variant and assignment and gets no program, so `isSkipDrawing` skips it; binding fewer
  distinct samplers later makes it drawable again. A pass that reports nothing drawn is not recorded again
  (`WebGpuFrameRenderer`), so a pass that skipped such a material is still reported as rendered: the binding change
  clears the render bundles and the pass is recorded again. The texture count is still checked at `create`, against
  `maxSampledTexturesPerShaderStage`.
- Shaders of `CustomMaterialContent` that declare their own samplers keep working: the WGSL reflection removes the
  `@group(2)` declarations from the source (as it did before), and the builder declares the bindings.
- WebGL2 is unchanged: a texture unit holds a texture and its sampler, so its limit is the texture units.
- Verified in Chrome on macOS: a PbrUber material with every extension (24 textures) is drawn with 5 sampler bindings
  (one shared material sampler, the default sampler of the unbound textures, the 3 IBL cube maps), and with 7 when its
  textures use 3 samplers; with 19 distinct samplers (22 bindings) it is skipped with the error, and drawn again after
  its textures are bound with one sampler. The E2E references do not change: equal samplers sample identically.

## Texture color spaces

### Problems (verified in code and in the specifications, 2026-12-19)

- Which textures are sRGB encoded was written only in the shaders: no texture uses an sRGB GPU format (the KTX2
  loader transcodes to non-sRGB formats), and the shaders decode the color textures with `srgbToLinear`. Three
  parameters disagreed with their specifications on both backends and nothing noticed: the PbrUber sheen color and
  diffuse transmission color textures were read as linear, and MToon 1.0 decoded `matcapFactor` (linear) instead of
  `matcapTexture` (sRGB). Fixed separately in #1945.
- The KTX2 loader computed whether the file is sRGB encoded from its data format descriptor and dropped it.

### Design

- `colorSpace: 'srgb' | 'linear'` on a texture parameter declares the transfer function its shader expects the RGB
  channels to be encoded with; it is copied into `ShaderSemanticsInfo.colorSpace`. PbrUber, MToon 0.x and MToon 1.0
  declare it for their glTF / VRM textures. A texture read from its alpha channel only (PbrUber specular, sheen
  roughness, diffuse transmission) declares none: alpha is linear in both, and glTF assets often pack such a texture
  with an sRGB color texture. Textures whose expectation is not defined (Classic, Flat, MatCap, post-processing
  inputs, engine-owned textures) declare none.
- `AbstractTexture.colorSpace` is the color space a texture is stored in, or undefined when it is not known. The KTX2
  loader sets it from the transfer function (`srgb` / `linear`, undefined for the others); applications set it for
  other textures. PNG / JPEG images carry no reliable marker. (With the sRGB texture formats option below, the glTF
  importer sets it for PNG / JPEG images from the slots that use them, so the check finds nothing in an imported glTF
  image; it still checks KTX2 textures, whose descriptor overrides the slots, and application textures.)
- `Material._setTextureBinding`, which every binding goes through, logs a warning when both are known and differ,
  once per texture and parameter name (a model binds the same texture to many materials). It does not throw, and it
  changes neither the upload nor the sampling: an asset with a mis-tagged texture still loads.

### Not in this step

- Uploading sRGB textures to sRGB GPU formats: see the next section.
- `CubeTexture.hdriFormat` (the environment maps) stays separate.

## sRGB texture formats

### Problems (verified in code, 2026-12-19)

- The shaders decode sRGB textures after sampling: bilinear, trilinear and anisotropic filtering, and the mipmaps
  generated by `generateMipmap` / the WebGPU mipmap generator, average the encoded values. Edges between contrasting
  texels and distant mip levels come out darker than the image.
- `srgbToLinear` and `linearToSrgb` were `pow(x, 2.2)` and `pow(x, 1/2.2)`, not the piecewise sRGB curves (they differ
  most in the darks).
- The first is fixed by storing sRGB data in sRGB formats (`SRGB8_ALPHA8` / `rgba8unorm-srgb` and the compressed sRGB
  variants): the sampler decodes each texel exactly, before filtering. The second by using the exact curves
  (IEC 61966-2-1) in `prerequisites.glsl` / `prerequisites.wgsl`, so the shader decode of textures kept in linear
  formats and the output encode (`outputSrgb`, tone mapping, gamma correction) match what the sampler does.

### Design

- The uploads choose an sRGB format for sRGB data (`Config.isSrgbTextureFormatEnabled` turned this on in the first
  step, by default in the second; the third removed the option and the shader paths without the flags): an image whose `colorSpace` is `'srgb'` when it is uploaded becomes `SRGB8_ALPHA8`; a
  KTX2 texture whose `colorSpace` is `'srgb'` when it is uploaded and whose descriptor also says sRGB is transcoded to
  the same format as before and uploaded as its sRGB variant
  (`CompressionTextureType.getSrgbVariant`: ASTC 4x4, BC1, BC3, BC7, ETC2; WebGL2 needs
  `WEBGL_compressed_texture_s3tc_srgb` for BC1 / BC3). A format without an sRGB variant (PVRTC, ETC1, the RGBA32
  fallback) keeps its format. `AbstractTexture.isSrgbFormat` records the result (also for an image uploaded with an
  explicit `SRGB8_ALPHA8` request).
  - The `colorSpace` set before the upload is the storage decision for both, not the KTX2 descriptor alone: a KTX2
    texture that an application loads without setting it, or that the importer leaves unknown, keeps the format whose
    sampler returns the encoded values, so the materials that sample it without knowing the format (`ClassicUber`,
    node-based materials) read what they read before.
- A texture is uploaded once, in one format. The decode is chosen per binding instead of per texture: for each texture
  parameter that declares `colorSpace: 'srgb'`, the material type adds a hidden `<texture>IsSrgbFormat` flag (an `f32`
  WebGL2 uniform, so it costs no data texture fetch), and
  `Material._setTextureBinding` sets the flag from the bound texture. The shaders call
  `srgbTexelToLinear(texel, flag)`, which decodes only when the flag is 0. So a texture stored in a linear format (an
  application texture of unknown color space, a format without an sRGB variant, an image used both ways) keeps being
  decoded by the shader, and the result is right either way.
  - Rejected: one GPU texture per color space use (WebGPU `viewFormats`, a second upload on WebGL2). It needs the image
    or the transcoded data kept for the second upload, doubles the memory of images used both ways on WebGL2, and does
    not cover formats without an sRGB variant, which still need the shader decode.
- A material bound to a texture is told each time the texture is uploaded (`AbstractTexture._addSrgbFormatListener`):
  its first upload when the material was bound before it (an application that binds first and loads after), and a
  later upload in another format (`generateTextureFromImage` again after changing `colorSpace`), so the flag never
  makes the shader decode an sRGB-format texture again. Each such upload also advances the binding state version, so
  WebGPU rebuilds the bind groups and re-records the render bundles that bound the former view: the flag and the view
  change together. The listener holds the material weakly, and is removed when the
  parameter binds another texture or when it finds that the material is gone or no longer binds the texture.
- The glTF importer sets the `colorSpace` of each image before uploading it (`getGltfImageColorSpaces`), from the
  texture parameters whose glTF bindings use it in the material type that it creates for each material (`PbrUber`, or
  `MToon1` for a `VRMC_materials_mtoon` material; the MToon module is loaded before the images for its schema):
  `'srgb'` when every use expects sRGB or declares no color space (alpha-only parameters: an sRGB format keeps alpha
  linear), `'linear'` when every use expects linear, unknown when it is used both ways or by a material whose type the
  importer does not know from its glTF bindings (node-based, a default material helper, VRM 0.x, glTF 1), or of
  every material when a loader extension is set (its hooks may replace the materials or sample the textures as they
  like, and `isNeededToUseThisMaterial` is evaluated only when the materials are created, so the classification does not
  call it). For such a
  material every texture reference in its JSON counts (any object with a numeric `index`, as the
  `RHODONITE_materials_node` texture uniforms), not only the schema pointers; the walk uses an explicit stack and visits
  each object once, and skips only the texture that the loader links into such a reference (the object at
  `textures[index]`). An unknown image keeps the linear format and the shader decode.
- VRM 0.x MToon binds the textures that `Vrm0xImporter._createTextures` creates per glTF texture, by the slots of
  `textureProperties`. Their color space comes from those slots (`getVrm0xMToonTextureColorSpaces`, with a table that
  a unit test keeps equal to the `colorSpace` of the `MToon0x` parameters), so that the importer does not load the MToon
  material type. They stay unclassified when another material may sample them: any loader extension (as
  above), or a default material helper when the model has materials that
  are not MToon (the helper receives the same textures).
- The `colorSpace` of an application texture stays undefined by default (stored as requested, decoded in the shader by
  the materials that expect sRGB data): a default of `'srgb'` would store normal and data maps in sRGB formats unless
  every application marked them `'linear'`, and would change what `ClassicUber` and node-based materials read. An
  application sets `'srgb'` on its color images for the sampler decode.
- A parameter that declares no color space reads the decoded values of an sRGB-format texture. The importer gives no
  sRGB format to the images such materials use; an application that sets `colorSpace = 'srgb'` on a texture it binds to
  such a material (`ClassicUber`, node-based materials) changes what the material reads.

### Verification

- `samples/test_e2e/SrgbTextureFormats` renders DamagedHelmet on both backends (in the first step, `?srgb=off`
  rendered it with the shader decode). Measured in Chrome on macOS: about 9-10% of the pixels change by more than 2/255, the mean
  difference is 0.6-0.9/255 and the image is slightly brighter, as expected from the exact curve and from filtering
  linear values; a double decode would darken it by far more.
- First step: the other E2E references did not change (the option was off).
- Second step (option on by default, exact curves): 74 of the 108 E2E reference images changed, regenerated in the CI
  container. Rendering every reference with the code of the first step in the container reproduces the old references
  (0.00% of the pixels differ, except five that were already stale: AnimationPointerUVs 2.55%, MatCap 1.15%, FXAA
  0.51%, texture-settings 0.19%, WebGpuGltf 0.01%, all within their thresholds). So the changes of this step are global:
  the mean channel difference is -0.2 to -6.3/255, darker in the shadows as expected from the exact encode (the largest
  are IridescentDishWithOlives -6.3, AnimationPointerUVs -3.8 and PointLightShadowMap -3.5). Two local differences come
  from the stale references, not from this step: the double-sided cell of texture-settings, whose old reference shows the
  back face culled (an earlier bug; the current code renders the check mark with the option either on or off), and the
  tree panels of AnimationPointerUVs.
- Third step (option removed, MToon images classified): only the five references of the samples that load
  `assets/vrm/test.vrm` (VRM 0.x, 15 MToon materials) changed: VRMImporter, VRMAnimation, GltfImporter and the two of
  MultiEngines, 0.21-0.26% of the pixels, mean channel difference +0.01 to +0.04/255, no pixel by more than 40/255 (the
  MToon color textures are now filtered as linear values). No E2E asset is VRM 1.0; a `VRMC_materials_mtoon` glTF
  built in the browser imports as `MToon1` with its base color and shade images in an sRGB format (flags 1) and its
  normal and shading shift images linear.

### Not in this step

- Cube maps (`CubeTexture.hdriFormat`).

## Render state depth

### Problems (verified in code, 2026-12-21)

- The depth state came from the render pass only (`isDepthTest`, `depthWriteMask`), with `less` hard-coded on both
  backends (WebGPU: `always` without the depth test, `less-equal` in and after the depth prepass). A material could
  only choose whether it writes depth when it is blended (`depthWriteWhenBlend`), so a gizmo drawn over everything or
  a decal that must not write depth needed a render pass of its own.

### Design

- `renderState.depthCompare` (the eight WebGPU `GPUCompareFunction` names, default `'less'`) and
  `renderState.depthWrite` (default true). A blended material writes depth only with `depthWriteWhenBlend` as well.
  The render pass has the last word: without the depth test every material draws with `'always'` and no depth
  writes, and `depthWriteMask = false` turns depth writes off.
- The render state key now has 31 bits of render state, then the alpha mode and the translucency: more than the 32
  bits of the bitwise operators, so the bits from 27 are added arithmetically (`2 ** n`). A key is still exact below
  2^53.
- WebGPU: the pipeline takes `depthWriteEnabled = zWrite && depthWrite` and `getDepthCompare(...)`. The depth prepass
  writes with `'less-equal'`, and the color pass after it compares a `'less'` material with `'less-equal'` so that
  it passes the depth the prepass wrote. Materials whose depth state is not the prepass's (`depthWrite = false`, or a
  compare other than `'less'` / `'less-equal'`) stay out of the prepass, like masked materials: a material that writes
  no depth would otherwise hide what is drawn behind it later, and a `'greater'` material would write depth where it
  draws nothing. Only the materials drawn in the prepass (`_isDrawnInDepthPrepass`) compare with `'less-equal'` in
  the color pass; the others keep their own compare, as without the prepass. The pipeline cache key holds the
  resolved depth write and compare: the render pass is in the key by its identity only, and its `isDepthTest` can
  change while it is reused.
- WebGL: the queues of a render pass set whether depth may be written (`setDepthWriteAllowed`; the blend queue
  without depth writes and a pass with `depthWriteMask = false` forbid it) instead of calling `gl.depthMask`, and
  every draw applies `allowed && depthWrite` and its `depthFunc` through a cache (`setDepthState`). It runs on every
  draw, not only when the material changes, because the allowed writes change between queues while the material may
  stay the same. The pass's mask is set before the first queue, so it holds also when the opaque queue is not drawn.
  The end of a pass restores `depthMask(true)` and `gl.LESS` for other renderers, and a depth clear restores them
  first (`clearFrameBuffer`): the depth mask masks the clear, and a pass whose draw threw has not restored it.
- Buffer-less draws have no render queue, so on both backends they apply the blend opt-in themselves
  (`Material._isQueueDepthWritable`: a blended material writes depth only with `depthWriteWhenBlend`).
- Draw order: draws that write depth and compare with `'less'` / `'less-equal'` (`_isDrawOrderIndependent`) pass or
  fail the depth test the same way in any order where their depths differ; where two are equal, the first (`'less'`)
  or the last (`'less-equal'`) wins, and in a pass without the depth test (every draw compares with `'always'`) the
  order decides everything. The colors can still depend on the order when the color write masks differ: a nearer
  draw that writes red only keeps the green and blue of a farther draw that writes every channel only if the farther
  one is drawn first; drawn after, it fails the depth test and those channels keep what was there before. Only these
  draws may be reordered: the WebGL2 multi-draw reorder of the opaque range groups draws by material only between
  draws whose depth state depends on the order, which keep their place. So does a draw that does not write every
  channel (`_isColorWriteMaskFull`) when the range has draws with other masks; draws that all write the same channels
  (the moments of a point light shadow map) are still reordered. The WebGPU depth prepass leaves out both, and a
  render pass with an opaque draw that does not write every channel runs no prepass at all: the channels it does not
  write keep the color of a farther draw before it only where that draw passed, and the prepass depth of a draw after
  it, between the two, would make that draw fail. The other order-dependent opaque draws see the prepass depth of the
  draws after them too, so a `'greater'` or `'equal'` draw, or one without depth writes, may pass or fail differently
  than without the prepass. As every opaque draw of such a pass writes every channel, that changes no color: wherever
  the prepass depth of a later draw decides, that draw is nearer and writes every channel over them later (the opaque
  queue does not blend), so these draws do not stop the prepass of their pass.
  The sorted draw order of a pass is computed again when a material's order dependence or color write mask changes
  (`MaterialRepository._drawOrderVersion`) and when a material override of the pass changes (`setMaterial`,
  `setMaterialForPrimitive`, the buffer-less setters, or a collected `setMaterialForPrimitive` override, which is held
  weakly and noticed by a `FinalizationRegistry`, since replaying a bundle reads no material) and when the pass's
  `isDepthTest` or `depthWriteMask` changes (`RenderPass._drawStateVersion`). Such a change also counts as a changed
  sort result, so WebGPU records the pass's render bundles again instead of replaying the previous materials and
  pipelines. Both backends draw the opaque range from its end
  to its start, so a later render queue draws earlier there: an opaque draw that has to come after others goes in a
  later render pass.
- E2E sample `RenderStateDepth` (both backends, depth prepass on): a sphere with `'always'` is drawn over a wall, one
  with `'greater'` only where it is behind the wall, and one without depth writes lets a sphere behind it, drawn in a
  later pass, show through. With the prepass exclusion removed, the sphere without depth writes hides the later one
  on WebGPU (checked in the browser).

### Not in this step

- Stencil: see "Render state stencil".

## Render state stencil

### Problems (verified in code and in the WebGPU specification, 2026-12-22)

- A material could not use the stencil. The canvas had none on either backend (WebGPU: `depth32float`; WebGL: the
  context attribute `stencil` defaults to false), WebGPU ignored `FrameBuffer.depthStencilAttachment` (its
  `attach*` methods are empty and the passes read `depthAttachment` only) and gave its depth attachments no stencil
  ops, and the WebGL `setDepthAttachment` attached a depth-stencil texture to `DEPTH_ATTACHMENT`, without its
  stencil.
- A WebGPU render bundle cannot set the stencil reference: `setStencilReference` is a method of the render pass
  encoder, and a bundle draws with the reference the pass has when it is executed.

### Design

- `renderState.stencil`: `{ compare, passOp, failOp, depthFailOp, readMask, writeMask }` (the `GPUCompareFunction` and
  `GPUStencilOperation` names, masks 0 to 255), the same for front and back faces (WebGPU has one pair of masks for
  both, and WebGL requires the same reference and masks for both). Setting it takes the fields to change. The default
  (`'always'`, `'keep'` everywhere, masks 255) is a state without effect (`_isStencilUsed`); setting it back restores
  the key of a material without stencil.
- The reference is the render pass's (`RenderPass.stencilReference`, default 0), not the material's: WebGPU sets it on
  the pass encoder when the pass begins or is merged into the open encoder, executing the bundles batched for the
  previous reference first, so the bundles are unchanged. A per-material reference would need the bundles split at
  every change of reference with `setStencilReference` between them. Draws that need other references go in other
  passes. A render pass keeps its open encoder only while it targets the same attachment views: retargeted to another
  framebuffer in the same frame, it begins a new encoder, so that its reference is not set on the previous target.
- Opt-in stencil buffer: `Engine.init({ stencil: true })` gives the canvas one (WebGPU: the system depth texture
  becomes `'depth32float-stencil8'` where the adapter has the feature, or `'depth24plus-stencil8'`; the feature is
  requested whenever the adapter has it, so that framebuffers can use `Depth32FStencil8` without the canvas stencil;
  the pipelines, the bundle descriptors and the WebXR projection layer read the format from
  `WebGpuDeviceWrapper.systemDepthFormat`; WebGL: the context attribute `stencil: true`). The default stays
  `depth32float` without stencil, so the other samples are unchanged. A framebuffer gets a stencil with a depth
  attachment of a depth-stencil format (`createFrameBuffer({ depthTextureFormat: TextureFormat.Depth24Stencil8 })`):
  WebGPU already takes the format from the texture, and WebGL now attaches such a texture or renderbuffer to
  `DEPTH_STENCIL_ATTACHMENT` (`IRenderable._internalFormat`), which sets the stencil attachment as well: replacing it
  with a depth-only buffer detaches that stencil, unless a stencil or depth-stencil attachment set after it owns the
  stencil. `FrameBuffer.resize` does not attach again the stencil and depth-stencil attachments that such a depth
  buffer set after them replaced (it only resizes them), so that it stays the stencil, and a depth-only buffer that
  later replaces it leaves the framebuffer without a stencil, as before the resize. `depthStencilAttachment` stays ignored on WebGPU: the shadow system's texture arrays use
  it, and drawing them with that depth buffer would change their rendering.
- The stencil state has a key of its own, `Material._stencilKeyId`: an interned id next to the numeric render state key
  (a stencil state has 28 bits, which do not fit below 2^53 with the 34 bits of the rest). Folding the id into the
  numeric key would make it inexact once enough distinct states were interned, since ids are never reused. The WebGPU
  pipeline key and the multi-draw key hold both keys, and the WebGL draw-state cache compares the id.
- WebGPU: a pipeline applies the stencil only where the depth format has a stencil aspect (`hasStencilAspect`); WebGPU
  requires the default stencil state elsewhere, so the material draws as if its test passed, as on WebGL without a
  stencil buffer, and a warning is logged once (also for a framebuffer without a depth buffer). Depth attachments with a stencil aspect get `stencilLoadOp` (`'clear'`
  with `toClearStencilBuffer`, `'load'` otherwise) and `stencilStoreOp`; the others get none, which WebGPU requires.
  Stencil clears are deferred and merged like the color and depth clears, but a pending stencil clear is not deferred
  to the next frame with a lone depth clear. A stencil clear of a target without a stencil (a framebuffer without a
  depth attachment, a depth format without a stencil aspect, the canvas without `stencil: true`) is dropped when it is
  requested, so that it neither keeps a depth clear of the canvas from being deferred nor reaches the canvas depth
  buffer through the immediate clear of an MSAA pass.
- WebGL: every draw applies its material's stencil state through the cache (`setStencilState`; the test disabled and
  the mask 255 without stencil), with the pass's reference (`setStencilReference`). The end of a pass and a stencil
  clear restore the defaults (`resetStencilState`): the stencil write mask also masks the clear.
- Draw order: a draw that uses the stencil is order dependent (`_isDrawOrderIndependent` is false), since its test
  reads what the draws before wrote: the multi-draw reorder keeps its place and the WebGPU depth prepass leaves it out
  (the prepass would write depth where the stencil test fails). A render pass with an opaque draw that uses the stencil
  runs no prepass at all: its stencil ops depend on the depth of the draws before it (`depthFailOp`, or a `passOp`
  that runs only where the depth test passes), which the prepass would write ahead of it, so its stencil would differ.
  The translucent and blended draws come after every opaque draw anyway. Within a pass the sort order still decides which of
  two stencil draws comes first, so a mask and what it masks go in separate passes.
- E2E sample `RenderStateStencil` (both backends, the canvas with `stencil: true` and a framebuffer with a
  `Depth24Stencil8` depth attachment, depth prepass on): an invisible sphere writes 2, a green plane drawn with
  `'equal'` and reference 2 shows a disc, and a red plane with reference 0 fills the rest, behind a gray cube without
  stencil.

### Not in this step

- Different front and back face stencil states, and a reference per material (see above).
- The stencil of `FrameBuffer.depthStencilAttachment` on WebGPU.

## Next steps

The untyped API is removed, textures declare their glTF `textureInfo`, the render state has a numeric key, texture
slots are assigned by the schema, and texture parameters declare their color space. sRGB textures are stored in sRGB
formats (the importers classify the images of `PbrUber` and MToon materials) and the sRGB transfer functions are exact. What is left of the plan: the items listed under "Not in this step"
of the structured textures, the render state, the texture slots and the sRGB texture formats.
