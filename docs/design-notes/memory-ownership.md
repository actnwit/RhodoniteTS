# CPU geometry memory ownership

Code: `src/foundation/core/MemoryManager.ts` (`createBufferOnDemand`), `src/foundation/memory/Buffer.ts`
Test: `src/foundation/core/MemoryManager.test.ts`. Issue: #1846.

## What the layer map is for

`MemoryManager` registers buffers per `BufferUse` as numbered layers (`__buffers`,
`getLayerCountOfTheBufferUsage`). The layer index is part of the GPU data layout: the byte offset of a
`GPUInstanceData` buffer or a `GPUVertexData` morph buffer is computed with
`getByteOffsetOfExistingBuffers(bufferUse, layer)`, and the WebGL2 / WebGPU strategies build the data textures
from `getBuffers(bufferUse)`. Those layers must keep their index for the engine's lifetime because the offsets
are baked into the generated shader code and the texture layout (see [webgl-data-texture.md](./webgl-data-texture.md)).

## What changed (2026-11-30)

`createBufferOnDemand()` used to register every buffer it created as a new layer, including `CPUGeneric`
buffers. `CPUGeneric` is the CPU-side storage of a primitive's vertex / index data
(`Primitive.copyVertexData`, `convertToUnindexedGeometry`, the computed normal / tangent / barycentric
attributes in `Mesh`, and the glTF importer fallbacks). Nothing ever released a layer (`destroy()` drops all of
them), so the map held a strong reference to the vertex data of every primitive ever created. A game that
spawns and destroys meshes grew the layer count without bound: the reporter measured one layer per
`copyVertexData` call, 10 layers at t=1s and 66 at t=10s in a 500 ms spawn/destroy repro, and 246 to 309
layers in 8 s of play (issue #1846).

Now only buffer uses that take part in the GPU layout (`GPUInstanceData`, `GPUVertexData`) are registered as
layers. Any other use is returned unregistered: the buffer is owned by the `BufferView`s / `Accessor`s created
from it, so the garbage collector reclaims it together with the primitive. No explicit release API is needed.

## Rejected alternatives

- **Release a layer on destroy.** `MeshComponent._destroy` may delete the GPU vertex data while the CPU data
  must survive: a mesh can be shared between components and re-attached later, and the GPU buffers are
  re-created from the accessors. Removing a layer would also shift the layer offsets of every later buffer,
  which the shader constants and the data texture layout assume are fixed, so only `CPUGeneric` could be
  removed — and ownership by reference already expresses exactly when that is safe.
- **Keep the layer but hold it weakly.** The layer count would still grow for the whole session, and a weak
  entry inside a layout-bearing map is a trap for any code that walks the layers.

## Notes for future changes

- If a new `BufferUse` must be addressable by layer, add it to `MemoryManager.__isLayerAddressedBufferUse`.
- `printMemoryUsage()`, `dumpBuffer()` and `readFloat32Array()` only see registered layers, so they no longer
  list `CPUGeneric` buffers. That is intended: `CPUGeneric` buffers are per-object storage, not a pool.
- `Primitive` has no `destroy()`; the CPU data is reclaimed with the primitive. Do not add a strong reference
  to such a buffer from `MemoryManager` or from a static table.
