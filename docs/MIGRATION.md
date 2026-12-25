# Migrating from v0.28.2

When upgrading from v0.29.0, only [From v0.29.0 to v0.30.0](#from-v0290-to-v0300) applies.

This guide covers the changes since v0.28.2 that need changes in an application, or that change what it renders or
exports. The material parameters, the fixed-function state of materials and the image-based lighting have new APIs, and
the old ones are removed. Colors also change slightly, because sRGB textures are now decoded by the GPU and the sRGB
transfer functions are exact.

Applications need no change when they set no material parameters, do not change the render state of materials
(culling such as `material.cullFace`, the color write mask, blending, depth writes, alpha to coverage), use
`ForwardRenderPipeline` for image-based lighting, do not use the removed materials and classes, and do not compare
screenshots.

Suggested order:

1. While the project still depends on v0.28.2, run the codemod ([below](#1-run-the-codemod-before-upgrading)). It
   rewrites most material parameter calls and render state fields.
2. Upgrade, then change by hand what the codemod lists and what it does not cover: the reads of parameters, animated
   values, transparent base color textures, image-based lighting and the removed classes.
3. Check the rendering and the exported glTF files, and regenerate screenshot references
   ([Rendering changes](#rendering-changes), [glTF import and export](#gltf-import-and-export)).

## 1. Run the codemod before upgrading

`scripts/codemods/material-params.mjs` rewrites the calls of the removed material methods and fields. It reads the
types of the project with the TypeScript 7 API, and recognizes a call by the declaration of `Material`, so it must run
while the project still uses a release that has the old methods (v0.28.2).

- The project needs `typescript` 7 (`typescript/unstable/sync`). If it uses an older version, install 7 for the run.
- Run it on a clean working tree, so that `git diff` shows the changes and `git checkout` undoes them. No editor or
  generator should write the files during the run.
- The script imports `typescript` from the `node_modules` of the directories above it, so it must be inside the
  project. A copy outside the project fails with `ERR_MODULE_NOT_FOUND`.

Take the script from the package of the new release, without installing it, into a new temporary directory inside the
project, so that no file of the project is overwritten:

```sh
dir=$(mktemp -d ./rhodonite-codemod.XXXXXX)
npm pack rhodonite@<new version> --pack-destination "$dir"
tar -xzf "$dir"/rhodonite-*.tgz -C "$dir" package/scripts/codemods/material-params.mjs
script="$dir/package/scripts/codemods/material-params.mjs"
skip=$(basename "$dir") # keeps the codemod out of the temporary directory

node "$script" --project tsconfig.json --exclude "$skip"          # prints what it would change
node "$script" --project tsconfig.json --exclude "$skip" --write  # rewrites the files

# Then upgrade and remove the temporary directory.
npm install rhodonite@<new version>
rm -r "$dir"
```

Options: `--import-from <module>` (where `setParamByName` is imported from, default `rhodonite`), `--exclude <text>`
(skips the paths that contain the text; repeatable), and a list of files (default: every source file of the project).

What it does:

- `material.setParameter(name, value)` and `setTextureParameter(name, texture, sampler)` become
  `material.params.<name> = value` (or `{ texture, sampler }`) when the material is typed, its type always has the
  parameter and the value fits. Every other call becomes `setParamByName(material, name, value)`. With v0.28.2 the
  factories return `Material`, so most calls become `setParamByName`; you can change them to `params` after the upgrade.
- It adds `import { setParamByName } from 'rhodonite'` to the files that call it. (It uses `Rn.setParamByName`
  instead when the file's `Rn` import already has that function, which is not the case with v0.28.2.)
- The render state fields (`cullFace = false`, `cullFrontFaceCCW`, `colorWriteMask`, `zWriteWhenBlend`,
  `alphaToCoverage`, the blend getters) and the blend methods become reads and writes of `material.renderState`
  ([Render state](#render-state)).
- It lists, without changing them, the calls to change by hand: reads (`getParameter`, `getTextureParameter`),
  animated values, base color textures (`setTextureParameter` also set the alpha mode), `setTextureParameterAsPromise`,
  `cullFace = <anything but false>` and `cullFaceBack`, in-place changes of the color write mask, `calcFingerPrint()`,
  calls used as values, and a few other forms where the meaning could change. Each entry says what to use instead.

Example (a v0.28.2 project, after `--write`):

```ts
// before
material.setParameter('metallicFactor', 0.25);
material.setTextureParameter('normalTexture', texture, sampler);
material.cullFace = false;

// after
setParamByName(material, 'metallicFactor', 0.25);
setParamByName(material, 'normalTexture', { texture: texture, sampler: sampler });
material.renderState.cullMode = 'none';
```

## Material parameters

`Material.setParameter`, `getParameter`, `setTextureParameter`, `getTextureParameter` and
`setTextureParameterAsPromise` are removed.

| v0.28.2 | Now |
| --- | --- |
| `material.setParameter(name, value)` | `material.params.<name> = value` (typed material) or `setParamByName(material, name, value)` |
| `material.setTextureParameter(name, texture, sampler)` | `material.params.<name> = { texture, sampler }` or `setParamByName(material, name, { texture, sampler })` |
| `material.getParameter(name)` / `getTextureParameter(name)` | `material.params.<name>` or `getParamByName(material, name)` (plain values and `{ texture, sampler }`, not the value objects) |
| `material.setParameter(name, animatedValue)` | `bindAnimatedValue(material, name, animatedValue)` |
| `material.setTextureParameterAsPromise(name, promise)` | await the texture, then set the parameter with the sampler it needs |

### Typed materials

The `create*Material` factories (and `MaterialHelper.create*Material`) return typed materials. Their `params` has a
property per parameter, typed by the parameter's kind; the parameters of features that an option enables at run time
are optional:

```ts
const material = Rn.MaterialHelper.createPbrUberMaterial(engine, {});
material.params.roughnessFactor = 0.5;
material.params.baseColorFactor = [1, 0, 0, 1];
material.params.normalTexture = { texture, sampler };
```

The material types are also exported (`Rn.PbrUber`, `Rn.ClassicUber`, `Rn.Flat`, `Rn.MatCap`, ...; `MToon0x` and
`MToon1` from `rhodonite/optional-materials`), with `create(engine, { features })` and handles (`Rn.PbrUber.p.<name>`)
for `setParam` / `getParam`.

### Parameters by name

`setParamByName` replaces `setParameter` where the material's type is not known statically (a `Material` field, any
material of a primitive) or the name is known only at run time. It returns a `Result` instead of throwing; ignoring it
skips the materials without the parameter, as `setParameter` did:

```ts
const result = setParamByName(material, 'metallicFactor', 0.25);
if (result.isErr()) {
  console.warn(result.getRnError().error.kind); // 'UnknownParam' | 'Absent' | 'TypeMismatch'
}
```

It also accepts what `setParameter` accepted: a number for a `bool` parameter, a boolean or a `Scalar` for a number, the
parameters of node-based materials and the uniforms of shader chunks.

### Textures

- **Binding a texture no longer changes the alpha mode.** `setTextureParameter` switched the material to `Blend` when a
  transparent texture (created with `autoDetectTransparency`) was bound to `baseColorTexture` or
  `diffuseColorTexture`. Set it yourself: `material.alphaMode = Rn.AlphaMode.Blend`. Imported glTF materials are not
  affected (they take the alpha mode from glTF).
- A texture set without a sampler gets the shared linear / repeat sampler. `setTextureParameterAsPromise` bound none,
  so on WebGL2 a 2D texture was sampled with linear / clamp-to-edge. Pass that sampler if you relied on it.
- The texture coordinate set and the `KHR_texture_transform` of a glTF texture are set through the texture parameter:
  `material.params.baseColorTexture = { scale: [2, 2] }` (the fields `texture`, `sampler`, `texCoord`, `offset`,
  `scale`, `rotation`; omitted ones are kept). The names of v0.28.2 still work with `setParamByName` / `getParamByName`
  (`baseColorTextureTransformScale`, `baseColorTexcoordIndex`, ...). `getParam(material, Rn.PbrUber.p.baseColorTexture)`
  returns a live view of these fields.

## Render state

The fixed-function state moved to `material.renderState`. `alphaMode` and `isTranslucent` stay on `Material`.

| v0.28.2 | Now |
| --- | --- |
| `material.cullFace = false` | `material.renderState.cullMode = 'none'` |
| `material.cullFace = true` with `cullFaceBack` true / false | `material.renderState.cullMode = 'back'` / `'front'` |
| `material.cullFrontFaceCCW = true` / `false` | `material.renderState.frontFace = 'ccw'` / `'cw'` |
| `material.colorWriteMask = mask` | `material.renderState.colorWriteMask = mask` (stored as a frozen copy: assign a new array instead of changing elements) |
| `material.zWriteWhenBlend` | `material.renderState.depthWriteWhenBlend` |
| `material.alphaToCoverage` | `material.renderState.alphaToCoverage` |
| `material.setBlendFuncFactor(src, dst)` | `material.renderState.blendColor = material.renderState.blendAlpha = { srcFactor: src, dstFactor: dst }` |
| `material.setBlendFuncSeparateFactor(src, dst, srcAlpha, dstAlpha)` | `blendColor = { srcFactor: src, dstFactor: dst }` and `blendAlpha = { srcFactor: srcAlpha, dstFactor: dstAlpha }` |
| `material.setBlendEquationMode(mode, modeAlpha)` | `blendColor = { operation: mode }` and `blendAlpha = { operation: modeAlpha ?? mode }` |
| `blendFuncSrcFactor`, `blendEquationMode` and the other blend getters | `material.renderState.blendColor.srcFactor`, `.operation`, ... |
| `material.calcFingerPrint()` | remove the call: the render state key is updated by every setter |

`blendColor` and `blendAlpha` take a patch: omitted fields keep their values. The factors and operations are `Rn.Blend`
values (`Blend` is now exported from the package root; v0.28.2 did not export it). With `Min` or `Max` the factors
become `One`, as before. Invalid values throw a `TypeError` and leave the state unchanged.

```ts
material.renderState.blendColor = { srcFactor: Rn.Blend.SrcAlpha, dstFactor: Rn.Blend.OneMinusSrcAlpha };
```

## Image-based lighting

The IBL cube maps and their settings moved from the mesh renderers and the materials to an `Environment` that a render
pass draws with. In v0.28.2 entities that shared a material all drew with the IBL values of one of them, and WebGL2
could draw with the cube maps of another entity.

**Applications that use `ForwardRenderPipeline`** (`setIBLTextures`, `setDiffuseIBLContribution`,
`setSpecularIBLContribution`, `setIBLRotation`) need no change. `getEnvironment()` returns its environment.

**Applications with their own render passes:**

| v0.28.2 | Now |
| --- | --- |
| `meshRenderer.setIBLCubeMap(diffuse, specular, sheen)` | `renderPass.environment = new Rn.Environment(engine, { diffuse, specular, sheen })` |
| `meshRenderer.diffuseCubeMapContribution` / `specularCubeMapContribution` | `environment.diffuseContribution` / `specularContribution` |
| `meshRenderer.rotationOfCubeMap` | `environment.rotation` |
| `meshRenderer.diffuseCubeMap` / `specularCubeMap` / `sheenCubeMap` | `environment.diffuseCubeMap` / `specularCubeMap` / `sheenCubeMap`; replace them with `environment.setCubeMaps(...)` |
| the material parameters `iblParameter`, `hdriFormat`, `iblMipLevelSkip` | removed: the HDRI format and the mip levels are read from the cube textures |
| `meshRenderer.calcFingerPrint()` / `getFingerPrint()` / `getFingerPrintId()` | removed |

```ts
const environment = new Rn.Environment(engine, { diffuse: diffuseCube, specular: specularCube });
renderPass.environment = environment;
environment.specularContribution = 0.5;
```

- Every material drawn by a render pass uses the environment of the pass. To light entities with different
  environments, draw them in different render passes.
- An environment takes a slot of a table in the GPU data (`Config.maxEnvironmentNumber`, default 32, including the
  empty environment of slot 0). Creating more throws; call `environment.destroy()` to free a slot, or raise the limit.

## Removed materials and classes

| Removed | Use |
| --- | --- |
| `createSummedAreaTableMaterial`, `MaterialHelper.createSummedAreaTableMaterial` | none: the material did not compile on WebGL2 (its shader used `sampler2DRect`) and had no WebGPU shader |
| `ColorGradingUsingLUTsMaterialContent`, `DetectHighLuminanceMaterialContent`, `EntityUIDOutputMaterialContent`, `FurnaceTestMaterialContent`, `MatCapMaterialContent`, `SynthesizeHdrMaterialContent`, `MToon1MaterialContent` | the `create*Material` factories (`createColorGradingUsingLUTsMaterial`, `createMatCapMaterial`, `createMToon1Material`, ...) |
| `new MToon0xMaterialContent(...)`, its static semantics constants and `setMaterialParameters` | `createMToon0xMaterial` (it no longer requires the `samplers` option) |

The type names of several materials changed (`material.materialTypeName`; they now end with `_`). Do not compare them
with fixed strings.

## Rendering changes

Rendered colors change slightly. Regenerate screenshot references after the upgrade.

- **Exact sRGB transfer functions.** `srgbToLinear` / `linearToSrgb` in the shaders are the piecewise IEC 61966-2-1
  curves instead of `pow(x, 2.2)` / `pow(x, 1 / 2.2)`. The output encode (`outputSrgb`, tone mapping, gamma correction)
  changes the most: the image gets darker in the shadows (in the Rhodonite E2E samples, a mean channel difference of
  0.2 to 6.3 / 255).
- **sRGB textures in sRGB formats.** A texture whose `colorSpace` is `'srgb'` when it is uploaded is stored in an sRGB
  format (`SRGB8_ALPHA8` / `rgba8unorm-srgb`, or the sRGB variant of a KTX2 format), so the GPU decodes it before
  filtering and mipmapping. The other textures are decoded in the shader, after filtering, as before.
- **Which textures are sRGB.** The glTF and VRM importers set the `colorSpace` of each image from the material slots
  that use it (`PbrUber`, MToon 0.x and 1.0). An image used both as color and as data, or by a material the importer
  cannot classify (a loader extension, a default material helper, node-based materials), stays unknown. The KTX2 loader
  sets it from the file. **Application textures** stay `undefined` and render as before; set `'srgb'` before loading an
  image that holds colors, so that it is filtered as linear values:

  ```ts
  const texture = new Rn.Texture(engine);
  texture.colorSpace = 'srgb';
  await texture.generateTextureFromUrl(url);
  ```

  Binding a texture to a parameter that expects the other color space (for example an `'srgb'` texture as a normal map)
  logs a warning, once per texture and parameter.
- **Corrected textures.** The PbrUber `sheenColorTexture` and `diffuseTransmissionColorTexture` are decoded from sRGB,
  and MToon 1.0 decodes `matcapTexture` instead of `matcapFactor`, as their specifications say. Assets with these
  textures render differently (the sheen of a sheen color texture is less saturated).
- **Custom shaders.** The `correspondenceBetweenLinearAndSrgb` shader chunks are removed; use `srgbToLinear` /
  `linearToSrgb`.

## glTF import and export

- **Export:** values equal to their glTF default are omitted (metallic and roughness factors of 1, identity
  `KHR_texture_transform`, default extension factors, and extensions whose values are all defaults and that have no
  textures). `alphaCutoff` (for `MASK`) and `doubleSided` are now exported. An unlit material exports roughness 1 (omitted)
  instead of `max(roughness, 0.5)`. Texture indices follow the order of the material's parameters.
- **Import:** a material without `pbrMetallicRoughness` now gets its occlusion texture and `KHR_materials_*` values.
  An unlit material no longer receives the `KHR_texture_transform` of its unused normal texture. A material declares
  only the `KHR_materials_*` textures the glTF material has (each is a PbrUber feature, e.g. `clearcoatTexture`), so
  `material.params.clearcoatTexture` of an imported clearcoat material without that texture does not exist; to bind
  one, create the material with the feature (`createPbrUberMaterial(engine, { isClearcoat: true })` enables every
  texture of the extension).
- **`KHR_animation_pointer`:** `anisotropyRotation` is no longer animated or exported as a scalar target (it wrote an
  angle into a `[cos, sin]` parameter); it is skipped with a warning.

## From v0.29.0 to v0.30.0

Most applications need no change.

- **Reserved parameter names.** `defineMaterialType` throws when the name of a value parameter (not a texture) is one
  whose getter `get_<name>` Rhodonite's shaders already define, such as `lightDirection`, `worldMatrix` or `time`. Such
  a material type did not compile on WebGPU, but some of the names worked on WebGL2. Rename the parameter in the
  schema, in the shaders (`get_<name>`) and where it is set. The list is in
  `src/foundation/materials/schema/ReservedParamNames.ts`.
- **Render queue.** `Primitive.setRenderQueue` takes integers from 0 to 1023 instead of 0 to 7. Values above 7 were
  clamped to 7 and are now distinct, and 7 is no longer the largest value: use `Primitive.maxRenderQueue` to draw a
  blended primitive last among those of its translucency type. Do not rely on the queue for the draw order of opaque
  primitives (see the next item). A value that is not an integer in the range logs a warning. In the sort key
  (`setSortKey`),
  `PrimitiveSortKey_BitLength_RenderQueue` is 10 and `PrimitiveSortKey_BitOffset_TranslucencyType` moved accordingly;
  use the constants instead of numbers.
- **Draw order of opaque primitives.** Only blended primitives are sorted by view depth. The opaque primitives of a mesh
  that also has blended ones were too; with the same sort key, they are now sorted in the order they were collected in.
  This is not always the final draw order: WebGPU draws the sorted opaque primitives from the last to the first, and
  WebGL2 with multi-draw regroups them.
- **WebGPU render bundles.** `createRenderBundleEncoder`, `renderWithRenderBundle`,
  `renderWithRenderBundleAndKeepRenderPass`, `finishRenderBundleEncoder` and
  `finishRenderBundleEncoderAndKeepRenderPass` of `WebGpuResourceRepository` are removed. The engine uses
  `beginRenderBundleFrame` and `renderWithRenderBundles` instead. Only code that drives the WebGPU backend directly is
  affected.
