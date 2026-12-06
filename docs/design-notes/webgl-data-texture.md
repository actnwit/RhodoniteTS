# WebGL2 data texture (GPU instance data)

Code: `src/webgl/strategy/WebGLStrategyWebGL2.ts` (`__createAndUpdateDataTextureInner`, `$load`, `deleteDataTexture`).
Sample: `DataTextureInstancedDrawing`. Related: [webgl-multidraw.md](./webgl-multidraw.md) (the instance SID /
remap rows are appended to the same texture), [clustered-forward.md](./clustered-forward.md) (the light cluster
tables are ordinary GPU instance data).

## What it does

In WebGL2 mode every per-instance value (transforms, component members, material properties, the light cluster
tables) lives in CPU-side `GPUInstanceData` buffers and is uploaded to one RGBA32F texture, which the shaders read
with `texelFetch`. The texture is `MAX_TEXTURE_SIZE` texels wide and texel `n` holds the bytes `16n .. 16n + 15`.

## Why the texture is allocated at the full reserved capacity

Each `GPUInstanceData` layer is a pool allocated up front (128 MB for layer 0 with the default
`bufferSizeDivisionRatiosForGPUInstanceDataUsage`). The texture reserves the whole capacity of every layer
(rounded up to rows), then the morph target data, then the instance SID / remap rows.

The height must not follow `takenSizeInByte`: shader offsets are byte offsets computed from the memory layout
(`MemoryManager.getByteOffsetOfExistingBuffers` + the buffer view offset), and later allocations (new entities,
bone data of a `SkeletalComponent`, light clusters) write further into the pool. A texture sized to the bytes in
use at creation would leave every later allocation outside the texture. Do not size it from the used bytes.

## Uploads stay proportional to the bytes in use

The texture storage is created with `texStorage2D` (WebGL zero-fills it) and only the bytes in use are uploaded:

- each instance data layer from 0 to `takenSizeInByte` (earlier layers are full when a later layer exists, so the
  old "full `byteLength` for every non-last layer" rule uploaded the same bytes),
- the morph target (`GPUVertexData`) buffers in full,
- the light cluster ranges through their dirty-range path (the generic update upload excludes them; the create
  upload covers them), and the SID / remap rows through their own dirty flags.

This matters because recreating the texture used to copy `MAX_TEXTURE_SIZE² × 16 × ratio` bytes on the CPU
(128 MB at the defaults) and upload all of them, even for a scene holding a few hundred KB of data.

## When the texture is recreated

- the number of `GPUInstanceData` layers changes,
- a mesh setup adds morph target data (`$load`; the morph buffers change the layout after the instance data),
- the SID table outgrows its reserved rows,
- the texture does not exist yet (first `prerender`, after `deleteDataTexture`).

A mesh setup that only adds instance data keeps the texture: the regular row-range update of `prerender` uploads
the new bytes. This is what makes spawning entities cheap. Before, `$load` deleted the texture for every new mesh.

## Measurements (2026-11-30)

The repro of issue #1845: ~300 mesh entities, one box destroyed and a new random-size box created every 500 ms,
default layer ratios, `MAX_TEXTURE_SIZE = 16384`. Measured with Chrome for Testing 155 headless on macOS arm64
(SwiftShader). The issue's own numbers on a real GPU show the same behavior (48–107 ms per 128 MB upload).
`texSubImage2D` was wrapped, so the numbers are the uploads the GPU received.

| | 12 s run |
|---|---|
| Before | 21–23 uploads of 134,742,016 B (128 MB), 26–99 ms each, one per new mesh |
| After | 0 uploads over 4 MB; the per-frame row-range updates are below 0.1 ms |

Dynamic morph test (import an AnimatedMorphCube after the texture exists): the recreate uploads the instance data
in use (~292 KB as two rows) plus the 1,728 B of morph data, and the morphed cube renders.

## Pitfalls

- **Keep the SID base rows in sync.** They are computed from the texture height before the SID rows
  (`dataRows`). If a recreate changes `dataRows`, the rows move; `createTexStorage2D` starts zeroed, so
  `markAllDirty()` re-uploads both SID regions.
- **Do not rely on the unused tail.** Shaders never read past `takenSizeInByte` of a layer or past the morph
  data, which is why skipping those bytes is safe.
