# IBL prefilter

Generates Rhodonite IBL cubemaps from an equirectangular HDR file:

- `environment/` — the panorama converted to a cubemap (used for the background)
- `diffuse/` — the Lambertian irradiance cubemap
- `specular/` — the prefiltered specular mip chain (GGX)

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
--cube-size <n>      Environment and specular cubemap size (default 512)
--diffuse-size <n>   Diffuse irradiance cubemap size (default 256)
--sample-count <n>   Specular prefilter sample count (default 1024)
--skip-mips <n>      Specular levels skipped at the bottom (default 4)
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
specular/specular_<face>_<level>.RGB9_E5.PNG
```

`<face>` is `posx`, `negx`, `posy`, `negy`, `posz`, `negz`. Load all three with `isNamePosNeg: true` and
`hdriFormat: HdriFormat.RGB9_E5_PNG`.

## Specular mip mapping

For a 512px cubemap the chain has 10 levels. `--skip-mips 4` maps the roughness range 0..1 to levels 0..5
(`roughness = level / 5`) and bakes one extra level (level 6) at roughness 1.2 for filtering continuity. Levels
7..9 are box-filtered copies of level 6 so the cube texture chain is valid; the runtime shader does not sample
them. This matches `max(iblParameter.x - iblMipLevelSkip, 1)` in
`src/webgl/shaderity_shaders/common/iblDefinition.glsl` and
`src/webgpu/shaderity_shaders/common/iblDefinition.wgsl`, where `iblMipLevelSkip` comes from the cube texture.

If you change `--skip-mips`, pass the same value when loading the specular texture:

```typescript
const specular = await CubeTexture.loadFromUrl(engine, {
  baseUrl: '.../specular/specular',
  mipmapLevelNumber: 10,
  isNamePosNeg: true,
  hdriFormat: HdriFormat.RGB9_E5_PNG,
  iblMipLevelSkip: 4,
});
```

The default is 4. The environment and diffuse maps use the same `RGB9_E5_PNG` format (without
`iblMipLevelSkip`).

## Notes

- Input must be a Radiance `.hdr` equirectangular panorama.
- The RGB9_E5 PNGs use the hdrpng.js packed-word byte order. The Rhodonite loader repacks each word to the
  native `UNSIGNED_INT_5_9_9_9_REV` / `rgb9e5ufloat` layout before uploading.
- RGB9_E5 has a shared 5-bit exponent; components are clamped to its representable range (the encoder
  clamps at 32768 per channel). Use a wider-range format if the source has extremely bright pixels.
- `--diffuse-size 1024` reduces the cubemap C1 crease on very smooth gradients; the default 256 keeps the
  download small.
- The worker page can be opened manually at `/scripts/ibl-prefilter/index.html` for debugging.
