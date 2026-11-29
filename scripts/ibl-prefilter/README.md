# IBL prefilter

Generates Rhodonite IBL cubemaps from an equirectangular HDR file:

- `environment/` — the panorama converted to a cubemap (used for the background)
- `diffuse/` — the Lambertian irradiance cubemap
- `specular/` — the prefiltered specular mip chain (GGX)
- `sheen/` — the Charlie-prefiltered sheen mip chain (full chain by default; compact with `--compact-mips`)

The prefilter uses the engine's shaders in headless Chrome, so the result matches what the runtime samples.
All maps are written as RGB9_E5 PNGs. `HdriFormat.RGB9_E5_PNG` loads them as native `RGB9_E5` /
`rgb9e5ufloat` textures (4 bytes per texel, filtered in linear radiance), which avoids the Mach bands that
packed RGBE filtering produces on smooth gradients.

## Usage

Build the development ESM bundle first (the worker imports `dist/esmdev`):

```bash
pnpm build-esm-dev
pnpm prefilter-ibl --input path/to/equirect.hdr --output path/to/ibl
```

Options:

```text
--cube-size <n>      Environment, specular and sheen cubemap size (default 512)
--diffuse-size <n>   Diffuse irradiance cubemap size (default 256)
--sample-count <n>   Prefilter sample count for specular/sheen (default 1024; diffuse uses at least 1024)
--skip-mips <n>      Specular levels skipped at the bottom (default 4)
--compact-mips       Write only the baked specular/sheen levels (smaller output)
--no-sheen           Do not write the sheen cubemap
```

Example with the Wooden Lounge 2K HDR:

```bash
pnpm prefilter-ibl \
  --input ~/Downloads/wooden_lounge_2k.hdr \
  --output public/demos/assets/ibl/wooden_lounge \
  --diffuse-size 1024
```

The driver starts `node server.js` on port 8082 if it is not already running, and stops it afterwards. It copies
the input HDR into this directory only while it runs and deletes it on exit.

## Output

```
environment/environment_<face>_0.RGB9_E5.PNG
diffuse/diffuse_<face>_0.RGB9_E5.PNG
sheen/sheen_<face>_<level>.RGB9_E5.PNG
specular/specular_<face>_<level>.RGB9_E5.PNG
```

`<face>` is `posx`, `negx`, `posy`, `negy`, `posz`, `negz`. Load them with `isNamePosNeg: true` and
`hdriFormat: HdriFormat.RGB9_E5_PNG`.

## Specular mip mapping

In the default full mode, a 512px cubemap has a 10-level chain. `--skip-mips 4` maps the roughness range 0..1
to levels 0..5 (`roughness = level / 5`) and bakes one extra level (level 6) at roughness 1.2 for filtering
continuity. Levels 7..9 are box-filtered copies of level 6 so the full chain is present; the runtime shader
does not sample them. This matches `max(iblParameter.x - iblMipLevelSkip, 1)` in
`src/webgl/shaderity_shaders/common/iblDefinition.glsl` and
`src/webgpu/shaderity_shaders/common/iblDefinition.wgsl`, where `iblMipLevelSkip` comes from the cube texture.

`CubeTexture.iblMipLevelSkip` defaults to 0 (sample the whole chain) so applications that predate the mip-skip
technique keep their behavior. The maps from this tool were baked with the skip, so pass the matching loader
values explicitly. For the full default (512px, skip 4):

```typescript
const specular = await CubeTexture.loadFromUrl(engine, {
  baseUrl: '.../specular/specular',
  mipmapLevelNumber: 10,
  isNamePosNeg: true,
  hdriFormat: HdriFormat.RGB9_E5_PNG,
  iblMipLevelSkip: 4,
});
```

### Compact output

`--compact-mips` writes only the baked levels and omits the downsampled tail. For 512px with skip 4 this is 7
levels (42 files) instead of 10 (60 files). **The loader values differ from full mode**; use the values printed
at the end of the run:

```text
loader: specular mipmapLevelNumber=7, iblMipLevelSkip=1; sheen mipmapLevelNumber=7
```

```typescript
const specular = await CubeTexture.loadFromUrl(engine, {
  baseUrl: '.../specular/specular',
  mipmapLevelNumber: 7,
  isNamePosNeg: true,
  hdriFormat: HdriFormat.RGB9_E5_PNG,
  iblMipLevelSkip: 1,
});
```

The effective roughness mapping is unchanged: levels 0..5 for roughness 0..1 plus level 6 for filtering
continuity. The shader computes `mipCount = max(7 - 1, 1) = 6`. The engine's WebGL cube textures use immutable
`texStorage2D` and WebGPU uses `mipLevelCount`, so the truncated chain is complete; the tail levels can simply
be omitted. Do not reuse the full-mode `mipmapLevelNumber=10 / iblMipLevelSkip=4` values with compact output.

For other cube sizes or skip values, use the `loader:` line printed by the tool. The environment and diffuse
maps use the same `RGB9_E5_PNG` format (without `iblMipLevelSkip`).

## Sheen mip mapping

The sheen cubemap uses the engine's Charlie prefilter (`distributionType = 2`) and maps roughness 0..1 over
its mip chain (`roughness = level / (levelCount - 1)`), matching `sheenIBL` in
`src/webgl/shaderity_shaders/common/iblDefinition.glsl` and the WGSL version. In full mode it uses the full
chain; with `--compact-mips` it uses the same compact level count as specular (7 for 512px/skip 4), with
roughness 0..1 mapped over those levels. It does not use the specular mip skip.

The runtime samples the sheen cube only for materials compiled with sheen (for example `KHR_materials_sheen`)
when the mesh renderer has a sheen cube map; otherwise it deliberately falls back to the specular cube. The
shader decodes the sheen cube with the **specular** HDRI format and uses the **specular** mip count for its LOD,
so load the sheen cube with the same `hdriFormat` and the same physical `mipmapLevelNumber` as the specular
cube (full chain in full mode, compact count in compact mode). This tool writes both as RGB9_E5. Load it with
the level count printed by the tool (10 in full mode, 7 in compact mode for 512px/skip 4):

```typescript
const sheen = await CubeTexture.loadFromUrl(engine, {
  baseUrl: '.../sheen/sheen',
  mipmapLevelNumber: 10, // full mode; use 7 with --compact-mips (512px/skip 4)
  isNamePosNeg: true,
  hdriFormat: HdriFormat.RGB9_E5_PNG,
});

meshRendererComponent.setIBLCubeMap(diffuse, specular, sheen);
```

Use `--no-sheen` if the scene has no sheen materials.

## Notes

- Input must be a Radiance `.hdr` equirectangular panorama.
- The RGB9_E5 PNGs use the hdrpng.js packed-word byte order. The Rhodonite loader repacks each word to the
  native `UNSIGNED_INT_5_9_9_9_REV` / `rgb9e5ufloat` layout before uploading.
- RGB9_E5 has a shared 5-bit exponent; components are clamped to its representable range (the encoder
  clamps at 32768 per channel). Use a wider-range format if the source has extremely bright pixels.
- `--diffuse-size 1024` reduces the cubemap C1 crease on very smooth gradients; the default 256 keeps the
  download small.
- The sheen bake uses the same cube size as the specular chain and adds `6 * levelCount` files.
- Use a fresh output directory when switching between full and compact output; the tool does not delete old
  level files from a previous run.
- The worker page can be opened manually at `/scripts/ibl-prefilter/index.html` for debugging.
