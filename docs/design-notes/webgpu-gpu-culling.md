# WebGPU GPU culling and compute skinning

Code: `src/webgpu/gpuDriven/WebGpuGpuCulling.ts`, `src/webgpu/gpuDriven/GpuCullingRegistry.ts`, `src/webgpu/resources/RangeAllocator.ts`,
`src/webgpu/gpuDriven/WebGpuVertexDeformer.ts`, `src/webgpu/gpuDriven/GpuDeformRegistry.ts`, the draw and bundle-cache code in
`src/webgpu/resources/WebGpuResourceRepository.ts`, and `MeshRendererComponent._isGpuCullingActive`.
Switches: `Config.isGpuCullingEnabled` and `Config.isComputeSkinningEnabled` (both default `true`, WebGPU only).
Samples: `WebGpuGpuCulling`, `WebGpuSkinnedGpuCulling`.

## Design

The design follows the object-culling pattern of toji.dev's "Render Bundles" article. Culling is frustum-only.

- Each frame, one compute pass culls the instances against the render pass camera's frustum. It is submitted
  before the frame's render commands in `flush()`.
- The pass writes the visible instances and the instance counts for `drawIndexedIndirect`.
- The render bundles record the indirect draws. So a moving camera no longer forces bundle re-recording, and the
  instances of an instanced mesh are culled one by one.
- The compacted visible-instance buffer has the same layout as the variation VBO (uint32x4 SIDs) and is bound to
  vertex slot 0. No shader changes are needed, and `firstInstance` stays 0, so the `indirect-first-instance`
  feature is not required.
- `GpuCullingRegistry` manages the instance and chunk ranges with `RangeAllocator`. Group and draw slots are owned
  by bundle keys and released only after submit. On overflow, the buffers grow ×2, the registry resets and the
  bundles are cleared.
- `RangeAllocator` hands out a `RangeHandle` per range (offset, size, slot and generation). The registries release
  ranges through the handle, so a stale, double or foreign handle (including one issued by the allocator a table
  reset replaced) is rejected instead of corrupting the free ranges; the numeric offset is only read for the GPU
  tables while the handle is live.
- A culled mesh still records its draw with zero instances, so its pipeline and bind groups are still set.

### Four passes, 64-instance chunks

The first version used one workgroup per group. That serialised a 10k-instance mesh: the cull pass took 1.31 ms of
GPU time. The current version splits the instances into 64-instance chunks (`CHUNK_SIZE`) and runs four passes in
one compute pass:

1. `cullChunks`: each chunk tests its instances and compacts the visible ones within its own slots.
2. `prefixGroups`: one invocation per group sums its chunks' counts in order.
3. `scatter`: each chunk copies its visible instances to the group's output range.
4. `finalize`: writes each indirect draw's instance count.

The cull pass dropped to 0.066 ms. The passes preserve order and use no atomics, so the output is deterministic,
which blending and the E2E screenshots need.

### Measurements

Measured on 2026-11-21: Chromium on Apple Metal, 10k instanced cubes plus 500 unique spheres, with an orbiting
camera.

- `engine.process` went from 8.9 ms to 5.1 ms.
- No bundle was re-recorded while orbiting. With CPU culling, the bundles were re-recorded every time the visible
  set changed.
- Pixel A/B against CPU culling: 0 px difference on 12 WebGPU samples.

### Bug found on the way

The change detection of the sort compared only the blend range. A swapped opaque primitive could therefore reuse a
stale bundle. It now compares the opaque range too (`RenderPass._isOpaquePartChanged` and `_isBlendPartChanged`).

## Compute skinning and morphing

With `isComputeSkinningEnabled`, skinned and morphed meshes are culled on the GPU too.

- Once per frame, `WebGpuVertexDeformer` applies the blend shapes and then the skinning to every instance.
- The deformed vertices (local space, two vec4s each) go to a storage buffer at group 0, binding 4.
- `instanceIds.w` holds the deformed base + 1, and routes the vertex shader's `processGeometry` to read the
  deformed data. `w = 0` falls back to vertex-shader skinning.
- Each primitive's offset is passed in `UniformDrawParameters.deformedVertexOffset`.
- The deform pass also writes each instance's AABB with ordered-float atomics (`encodeOrderedFloat` in
  `GpuDeformRegistry.ts`). The cull pass reads it for the instances flagged DEFORMED.
- The bone decoding is shared with the vertex shaders in `common/boneDecode.wgsl`.
- The CPU approximation test is kept only for `SkeletalComponent._isCulled`.

Draws that are not GPU culled (for example when the culling tables are full, or in a multi-view pass) keep the
vertex-shader deformation. The A/B against vertex-shader skinning showed 0–10 px differences, with a max diff of
≤3 except one silhouette pixel.

When TAA is on, the motion vector shader re-deforms from the vertex attributes, on the compute-skinning path too
(see [temporal-aa.md](./temporal-aa.md)).

## Driver workaround: the compute deformation on the Adreno 740

On the Meta Quest 3 / Quest 3S (Adreno 740) and its built-in browser, `project_polly.glb` lost one of its two
morphing eye meshes with the compute deformation on, while the same mesh rendered correctly with
`Config.isComputeSkinningEnabled = false` and on WebGL2. The bone data type made no difference, so the failure
is in the compute deformation path (deform compute or reading its result), not in the bone encoding.

The browser exposes no driver version, so the workaround is keyed on the GPU names it does reveal:
`GPUAdapter.info` when the browser fills it, otherwise the unmasked renderer of a throwaway WebGL context
(`Adreno (TM) 740` on Chrome for Android and the Quest browser). `Engine.init` turns
`isComputeSkinningEnabled` off when a name matches `computeDeformationBrokenGpuPatterns`
(`src/foundation/system/GpuDriverWorkarounds.ts`). **Only an observed failure is listed**, so that the
workaround does not take the feature away from GPUs that render correctly; adding a GPU is a one-line change
after reproducing the failure on it. The skinned and morphing meshes then keep the CPU culling and the vertex
shader deformation, while the other meshes keep the GPU culling and the indirect draws.
`Config.isComputeSkinningWorkaroundEnabled = false` opts out, and the matched name is stored in
`EngineState.computeSkinningWorkaroundGpu` so applications can show what was applied.

## How to A/B a WebGPU sample without editing it

Intercept the sample's `main.js` with Playwright's `page.route`, and wrap `Rn.Engine.init` to force the config flag
and expose the engine (`window.__engine`). Then diff the screenshots with `pixelmatch`. See
[performance-measurement.md](./performance-measurement.md).
