# Specular IBL: skipping the lowest mip levels

## Problem

Specular IBL maps the perceptual roughness of a fragment to a mip level of the prefiltered specular cubemap:

```text
lod = perceptualRoughness * (mipCount - 1)
```

With the usual 512 px base cubemap, the mip chain has 10 levels and the lowest four are 8x8, 4x4, 2x2 and 1x1
pixels per face. At high roughness the shader samples those levels, and they show visible streaks and grid-like
banding on smooth surfaces. The lowest levels are too small to be filtered well across cube face seams, and the
GGX prefilter at that size can not average enough directions to be noise free.

The artifact appears only for some environment maps and material parameters, but it does not depend on the
material alone: it becomes visible whenever the roughness-to-LOD mapping reaches the bottom of the chain.

## Change

The lowest 4 mip levels are not used.

* The prefilter bake fills only the top `mipLevelCount - 4` levels. The roughness passed to the bake material is
  `mip / (usedMipLevelCount - 1)`, so the whole roughness range is remapped onto the baked levels.
  See `samples/test_e2e/IBLfromHDR/main.ts` and the editor's `src/rnapp/ops/newPrefilteringOps.ts`.
* `getIBLRadianceGGX` in `src/webgl/shaderity_shaders/common/iblDefinition.glsl` and
  `src/webgpu/shaderity_shaders/common/iblDefinition.wgsl` uses `max(iblParameter.x - 4, 1)` as the mip count.
  `iblParameter.x` is the texture's mip level number, so the same clamp works for pre-baked textures that still
  contain the bottom levels (the levels stay in memory but are never sampled) and for textures with fewer than
  five levels (the clamp keeps the LOD at 0).

Skipping 4 levels always leaves the smallest used face at 16x16 pixels, regardless of the base resolution, so the
same number works for 256, 512, 1024 and 2048 px cubemaps.

### Pre-baked environment maps

Environment maps that were baked before this change still contain all levels, and their level `i` was filtered at
roughness `i / (fullMipLevelCount - 1)`. The shader now stops at level `fullMipLevelCount - 5`, so for a 10-level
map the maximum effective roughness is `5 / 9` (about 0.56); rougher fragments are clamped to that level. This
removes the artifact, but the top of the roughness range loses its extra blur.

The bundled `assets/ibl/papermill` and `assets/ibl/shanghai_bund` specular maps (`.hdr` and `.RGBE.PNG`) and the
website's `wooden_lounge` specular maps (`.RGBE.PNG`) were re-baked on 2026-11-29 with the loops above, so their
level `i` is filtered at `i / 5` and the full roughness range maps to the top 6 levels. Levels 6-9 are kept as
successive box-filtered copies of level 5 so the 10-level file chain stays valid; the shader does not sample them.

The `shanghai_bund` `.jpg` variants are still the old bake. They are LDR and were produced with a tone mapping that
the HDR outputs cannot reproduce exactly, so they were left as they are. They are still artifact free because of
the shader clamp, but their effective maximum roughness stays at `5 / 9`. Re-generate them from the new HDR output
if that matters for an LDR-only target.

The sheen specular path (`sheenIBL`) is unchanged: this note and the book technique it follows address the GGX
specular lobe. Its texture may have a different prefilter distribution, and its bottom levels have not shown the
same artifact.

## Alternatives

* Allocate the render target with `mipLevelCount - 4` instead of keeping the full chain. This saves memory, but it
  changes the meaning of `mipmapLevelNumber` for every consumer and does nothing for environment maps that are
  already baked with a full chain (including the shipped RGBE cubemaps). The runtime clamp fixes those too.
* Bake the bottom levels with more samples or a wider filter. This addresses the noise but not the cube face seam
  filtering of a 2x2 or 1x1 face, and it costs bake time.
