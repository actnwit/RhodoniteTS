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

The lowest 4 mip levels are not used, and the bake writes one more level beyond the roughness range.
`CubeTexture.iblMipLevelSkip` defaults to 0 (the whole chain) for applications that predate this technique;
the assets and tools that use the mip skip set it to 4 (or 1 for the prefilter tool's compact output).

* The prefilter bake fills the top `mipLevelCount - skip` levels with roughness `mip / (usedMipLevelCount - 1)`,
  so the whole roughness range is remapped onto the baked levels, and then one extra level after that range at a
  roughness above 1.0. `skip` is the `iblMipLevelSkip` of the cube texture (4 for these mip-skip assets).
  See `samples/test_e2e/IBLfromHDR/main.ts` and the editor's `src/rnapp/ops/newPrefilteringOps.ts`.
* `getIBLRadianceGGX` in `src/webgl/shaderity_shaders/common/iblDefinition.glsl` and
  `src/webgpu/shaderity_shaders/common/iblDefinition.wgsl` uses
  `max(iblParameter.x - iblMipLevelSkip, 1)` as the mip count. `iblParameter.x` is the texture's mip level number
  and `iblMipLevelSkip` comes from the cube texture (4 for these mip-skip assets; 0 for the legacy default), so the same clamp works for pre-baked textures
  that still contain the bottom levels (the levels stay in memory but are never sampled) and for textures with
  fewer than five levels (the clamp keeps the LOD at 0).

Skipping 4 levels always leaves the smallest used face at 16x16 pixels, regardless of the base resolution, so the
same number works for 256, 512, 1024 and 2048 px cubemaps.

### One level beyond roughness 1.0

The top of the mapped range is where the remaining artifact shows: a 16x16 face is still small enough for the
cube face seams to be visible, and sampling exactly at the last mapped level gives the filtering a hard stop.
Following the glTF-Sample-Viewer implementation, the bake writes one more level after the mapped range at a
roughness above 1.0. With the 10-level chain this is level 6, filtered at `6 / 5 = 1.2`.

The shader still maps roughness 0..1 to levels 0..5 (`max(10 - 4, 1) = 6` levels with
`iblMipLevelSkip = 4`), so the extra level is never part of the roughness mapping. It gives the trilinear filtering at the top edge a blurrier continuation instead of
a clamped last level, which removes the streaks that survived the mip skip alone.

### Pre-baked environment maps

Environment maps that were baked before this change still contain all levels, and their level `i` was filtered at
roughness `i / (fullMipLevelCount - 1)`. For a texture loaded with `iblMipLevelSkip = 4`, the shader stops at
level `fullMipLevelCount - 5`, so for a 10-level map the maximum effective roughness is `5 / 9` (about 0.56);
rougher fragments are clamped to that level. This removes the artifact, but the top of the roughness range loses
its extra blur. Textures loaded with the default 0 keep the whole roughness range.

The bundled `assets/ibl/papermill` and `assets/ibl/shanghai_bund` specular maps (`.hdr` and `.RGBE.PNG`) and the
website's `wooden_lounge` specular maps (`.RGBE.PNG`) were re-baked on 2026-11-29 with the loops above. Levels 0-6
are filtered at `i / 5` (level 6 is the roughness 1.2 extra level), and levels 7-9 are kept as successive
box-filtered copies of level 6 so the 10-level file chain stays valid; the shader does not sample them. The
Wooden Lounge environment, diffuse and specular maps were regenerated from the original 2K equirectangular HDR
(`wooden_lounge_2k.hdr`), so the background and the IBL maps share one source and one orientation.

The `shanghai_bund` `.jpg` variants are still the old bake. They are LDR and were produced with a tone mapping that
the HDR outputs cannot reproduce exactly, so they were left as they are. They are still artifact free because of
the shader clamp, but their effective maximum roughness stays at `5 / 9`. Re-generate them from the new HDR output
if that matters for an LDR-only target.

The sheen specular path (`sheenIBL`) is unchanged: this note and the book technique it follows address the GGX
specular lobe. Its texture may have a different prefilter distribution, and its bottom levels have not shown the
same artifact.

### Diffuse irradiance maps

The diffuse term uses a separate irradiance cubemap and is not affected by the specular mip rules above. It can
still show a faint bright/dark crease where the cubemap faces meet when the irradiance gradient is very smooth;
this was visible on the high-roughness dielectric spheres of the PBR orbs demo even with shadows disabled and with
the specular contribution set to zero. The bundled `papermill` and `shanghai_bund` diffuse maps (`.hdr` and
`.RGBE.PNG`) were re-baked on 2026-11-29 from their decoded linear environment sources with the Lambertian
prefilter (256px faces, 2048 samples). The website's Wooden Lounge diffuse map was regenerated from the original
2K equirectangular HDR with the same prefilter, together with its environment and specular maps. The
`shanghai_bund` `.jpg` variants are still the old bake, for the same tone-mapping reason as its specular maps.

The remaining faint crease at a face boundary is the C1 discontinuity of bilinear cubemap filtering: the values
match across the face edges, but the interpolation basis changes. It is strongest on very smooth gradients. The
website's diffuse map is baked at 1024px, which shrinks the C1 crease below visibility; the bundled 256px maps can
be re-baked at the same resolution if needed.

### RGB9_E5 specular maps

A packed RGBE cubemap is bilinearly filtered as RGBA8 bytes, including the shared exponent, and only then decoded
in the shader. Filtering the exponent is not linear in radiance, so a smooth prefiltered reflection shows the RGBE
quantization as broad Mach bands in the shading. A dither applied after the decode does not remove them; a test
that quantizes the same values to RGBE but uploads the decoded floats is smooth, while the RGBA8 RGBE texture
bands.

`HdriFormat.RGB9_E5_PNG` selects an RGB9_E5 PNG cubemap. On WebGL2 the loader reads the hdrpng.js packed word from
each face (the word is stored as four RGBA8 bytes), repacks it to the native `UNSIGNED_INT_5_9_9_9_REV` layout and
uploads a native RGB9_E5 cube texture. On WebGPU it decodes the PNG faces with `PngDecoder` and uploads a native
`rgb9e5ufloat` cube texture with `queue.writeTexture`. RGB9_E5 uses 4 bytes per texel (the same as RGBA8) and the
hardware converts the shared-exponent values before filtering, so the filtering is linear in radiance and the
bands disappear without the memory cost of a float cubemap. The PBR orbs demo uses RGB9_E5 for the specular map;
the diffuse and environment maps stay RGBE to limit texture memory. The RGB9_E5 PNGs are generated from the
re-baked specular maps.

## Alternatives

* Allocate the render target with `mipLevelCount - 4` instead of keeping the full chain. This saves memory, but it
  changes the meaning of `mipmapLevelNumber` for every consumer and does nothing for environment maps that are
  already baked with a full chain (including the shipped RGBE cubemaps). The runtime clamp fixes those too.
* The prefilter tool's `--compact-mips` option writes only the baked levels (7 for a 512px cube with skip 4) and
  prints the matching loader values (`mipmapLevelNumber=7`, `iblMipLevelSkip=1`; the sheen chain uses the same
  physical count). The engine's WebGL cube textures use immutable `texStorage2D` and WebGPU uses `mipLevelCount`,
  so a truncated chain is complete; the full chain remains the default to keep the 10-level/4-skip contract and
  existing assets.
* Bake the bottom levels with more samples or a wider filter. This addresses the noise but not the cube face seam
  filtering of a 2x2 or 1x1 face, and it costs bake time.
