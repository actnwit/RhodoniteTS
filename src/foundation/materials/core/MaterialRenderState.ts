import { Blend, type BlendEnum } from '../../definitions/Blend';

/** Which faces are culled: the back faces, the front faces, or none. */
export type CullMode = 'back' | 'front' | 'none';

/** The winding of the front faces. */
export type FrontFace = 'ccw' | 'cw';

/**
 * The depth test of a material: a fragment passes when its depth compares to the stored depth this way (the WebGPU
 * `GPUCompareFunction` names).
 */
export type DepthCompare =
  | 'never'
  | 'less'
  | 'equal'
  | 'less-equal'
  | 'greater'
  | 'not-equal'
  | 'greater-equal'
  | 'always';

/** Which color channels (R, G, B, A) a material writes. */
export type ColorWriteMask = readonly [boolean, boolean, boolean, boolean];

/**
 * The blending of one channel group (color or alpha): `result = src * srcFactor <operation> dst * dstFactor`. The
 * factors are `Blend.Zero`, `Blend.One`, `Blend.SrcAlpha` and `Blend.OneMinusSrcAlpha`; the operations are
 * `Blend.EquationFuncAdd`, `Blend.Min` and `Blend.Max`. With `Min` or `Max` the factors are `One` (a WebGPU rule).
 */
export type BlendComponent = {
  readonly srcFactor: BlendEnum;
  readonly dstFactor: BlendEnum;
  readonly operation: BlendEnum;
};

/** The ordinal of each `Blend` value in the render state key (3 bits). */
const BLEND_VALUES: readonly BlendEnum[] = [
  Blend.EquationFuncAdd,
  Blend.Zero,
  Blend.One,
  Blend.SrcAlpha,
  Blend.OneMinusSrcAlpha,
  Blend.Min,
  Blend.Max,
];
const BLEND_FACTORS: readonly BlendEnum[] = [Blend.Zero, Blend.One, Blend.SrcAlpha, Blend.OneMinusSrcAlpha];
const BLEND_OPERATIONS: readonly BlendEnum[] = [Blend.EquationFuncAdd, Blend.Min, Blend.Max];
const CULL_MODES: readonly CullMode[] = ['none', 'back', 'front'];
/** In the order of the WebGL comparison functions (`gl.NEVER` + index), which is also their ordinal in the key. */
const DEPTH_COMPARES: readonly DepthCompare[] = [
  'never',
  'less',
  'equal',
  'less-equal',
  'greater',
  'not-equal',
  'greater-equal',
  'always',
];

/**
 * The WebGL comparison function of a depth compare.
 * @internal
 */
export function _getWebGLDepthFunc(depthCompare: DepthCompare): number {
  return 0x0200 + DEPTH_COMPARES.indexOf(depthCompare); // gl.NEVER, gl.LESS, ...
}

/**
 * Whether the draws with this depth state leave the same result whatever their order among each other: they write
 * depth and compare with `'less'` or `'less-equal'`, so the nearest surface wins. The renderer may reorder these draws
 * (multi-draw batching) and draw them depth-only first (the WebGPU depth prepass); the others keep their order.
 * @internal
 */
export function _isDepthOrderIndependent(renderState: MaterialRenderState): boolean {
  return renderState.depthWrite && (renderState.depthCompare === 'less' || renderState.depthCompare === 'less-equal');
}

/** Premultiplied alpha, as the Rhodonite shaders output it. */
const DEFAULT_BLEND: BlendComponent = Object.freeze({
  srcFactor: Blend.One,
  dstFactor: Blend.OneMinusSrcAlpha,
  operation: Blend.EquationFuncAdd,
});
const ALL_CHANNELS: ColorWriteMask = Object.freeze([true, true, true, true] as const);

/** The receiver of the changes of a {@link MaterialRenderState} (the material). */
interface RenderStateOwner {
  _onRenderStateChanged(): void;
}

function checkBlendComponent(name: string, current: BlendComponent, value: Partial<BlendComponent>): BlendComponent {
  if (value == null || typeof value !== 'object') {
    throw new TypeError(`renderState.${name} needs { srcFactor?, dstFactor?, operation? }.`);
  }
  for (const key of Object.keys(value)) {
    if (key !== 'srcFactor' && key !== 'dstFactor' && key !== 'operation') {
      throw new TypeError(`renderState.${name} has no field '${key}' (srcFactor, dstFactor, operation).`);
    }
  }
  // Only an omitted (undefined) field keeps its value: null is rejected like any other invalid value.
  const operation = value.operation === undefined ? current.operation : value.operation;
  if (!BLEND_OPERATIONS.includes(operation)) {
    throw new TypeError(`renderState.${name}.operation must be Blend.EquationFuncAdd, Blend.Min or Blend.Max.`);
  }
  let srcFactor = value.srcFactor === undefined ? current.srcFactor : value.srcFactor;
  let dstFactor = value.dstFactor === undefined ? current.dstFactor : value.dstFactor;
  for (const factor of [srcFactor, dstFactor]) {
    if (!BLEND_FACTORS.includes(factor)) {
      throw new TypeError(
        `renderState.${name} factors must be Blend.Zero, Blend.One, Blend.SrcAlpha or Blend.OneMinusSrcAlpha.`
      );
    }
  }
  if (operation === Blend.Min || operation === Blend.Max) {
    // WebGPU requires the factors of min and max to be one (https://www.w3.org/TR/webgpu/#fragment-state).
    srcFactor = Blend.One;
    dstFactor = Blend.One;
  }
  return Object.freeze({ srcFactor, dstFactor, operation });
}

/**
 * The fixed-function state a material draws with (`material.renderState`): culling, color write mask, blending,
 * the depth test and depth writes, and alpha to coverage. Every property is an accessor: setting one updates the
 * material's render state key, which the renderers use to cache their pipelines, so the state is always in sync.
 *
 * ```ts
 * material.renderState.cullMode = 'none'; // double sided
 * material.renderState.colorWriteMask = [true, true, false, false];
 * material.renderState.blendColor = { srcFactor: Blend.SrcAlpha, dstFactor: Blend.OneMinusSrcAlpha };
 * material.renderState.depthCompare = 'always'; // drawn over everything (e.g. a gizmo)
 * ```
 *
 * The blend state applies to materials whose `alphaMode` is `AlphaMode.Blend`. The render pass has the last word on
 * depth: a pass without the depth test (`isDepthTest = false`) draws every material with `'always'` and no depth
 * writes, and a pass with `depthWriteMask = false` writes no depth.
 */
export class MaterialRenderState {
  private __owner: RenderStateOwner;
  private __cullMode: CullMode = 'back';
  private __frontFace: FrontFace = 'ccw';
  private __colorWriteMask: ColorWriteMask = ALL_CHANNELS;
  private __blendColor: BlendComponent = DEFAULT_BLEND;
  private __blendAlpha: BlendComponent = DEFAULT_BLEND;
  private __depthCompare: DepthCompare = 'less';
  private __depthWrite = true;
  private __depthWriteWhenBlend = false;
  private __alphaToCoverage = false;

  /** @internal Created by the material */
  constructor(owner: RenderStateOwner) {
    this.__owner = owner;
  }

  /** Which faces are culled. Defaults to `'back'`. */
  get cullMode(): CullMode {
    return this.__cullMode;
  }

  set cullMode(value: CullMode) {
    if (!CULL_MODES.includes(value)) {
      throw new TypeError(`renderState.cullMode must be 'back', 'front' or 'none', but '${value}' was given.`);
    }
    if (value !== this.__cullMode) {
      this.__cullMode = value;
      this.__owner._onRenderStateChanged();
    }
  }

  /** The winding of the front faces. Defaults to `'ccw'`. */
  get frontFace(): FrontFace {
    return this.__frontFace;
  }

  set frontFace(value: FrontFace) {
    if (value !== 'ccw' && value !== 'cw') {
      throw new TypeError(`renderState.frontFace must be 'ccw' or 'cw', but '${value}' was given.`);
    }
    if (value !== this.__frontFace) {
      this.__frontFace = value;
      this.__owner._onRenderStateChanged();
    }
  }

  /** Which color channels (R, G, B, A) are written. Defaults to all four. The returned array is frozen. */
  get colorWriteMask(): ColorWriteMask {
    return this.__colorWriteMask;
  }

  set colorWriteMask(value: ColorWriteMask) {
    // Every index is read, so that a hole of a sparse array (which `some` skips) is rejected too.
    if (!Array.isArray(value) || value.length !== 4 || [0, 1, 2, 3].some(i => typeof value[i] !== 'boolean')) {
      throw new TypeError('renderState.colorWriteMask needs four booleans (R, G, B, A).');
    }
    const mask = this.__colorWriteMask;
    if (value[0] !== mask[0] || value[1] !== mask[1] || value[2] !== mask[2] || value[3] !== mask[3]) {
      this.__colorWriteMask = Object.freeze([value[0], value[1], value[2], value[3]] as const);
      this.__owner._onRenderStateChanged();
    }
  }

  /**
   * The blending of the color channels. Setting it takes the fields to change (omitted ones are kept). Defaults to
   * premultiplied alpha: `{ srcFactor: Blend.One, dstFactor: Blend.OneMinusSrcAlpha, operation: Blend.EquationFuncAdd }`.
   */
  get blendColor(): BlendComponent {
    return this.__blendColor;
  }

  set blendColor(value: Partial<BlendComponent>) {
    const blend = checkBlendComponent('blendColor', this.__blendColor, value);
    if (!isSameBlend(blend, this.__blendColor)) {
      this.__blendColor = blend;
      this.__owner._onRenderStateChanged();
    }
  }

  /** The blending of the alpha channel, like {@link blendColor}. */
  get blendAlpha(): BlendComponent {
    return this.__blendAlpha;
  }

  set blendAlpha(value: Partial<BlendComponent>) {
    const blend = checkBlendComponent('blendAlpha', this.__blendAlpha, value);
    if (!isSameBlend(blend, this.__blendAlpha)) {
      this.__blendAlpha = blend;
      this.__owner._onRenderStateChanged();
    }
  }

  /** How a fragment's depth is compared with the stored depth. Defaults to `'less'`. */
  get depthCompare(): DepthCompare {
    return this.__depthCompare;
  }

  set depthCompare(value: DepthCompare) {
    if (!DEPTH_COMPARES.includes(value)) {
      throw new TypeError(
        `renderState.depthCompare must be one of ${DEPTH_COMPARES.map(name => `'${name}'`).join(', ')}, but '${value}' was given.`
      );
    }
    if (value !== this.__depthCompare) {
      this.__depthCompare = value;
      this.__owner._onRenderStateChanged();
    }
  }

  /**
   * Whether the material writes depth. Defaults to true. A blended material writes depth only when
   * {@link depthWriteWhenBlend} is true as well.
   */
  get depthWrite(): boolean {
    return this.__depthWrite;
  }

  set depthWrite(value: boolean) {
    if (typeof value !== 'boolean') {
      throw new TypeError('renderState.depthWrite needs a boolean.');
    }
    if (value !== this.__depthWrite) {
      this.__depthWrite = value;
      this.__owner._onRenderStateChanged();
    }
  }

  /** Whether a blended material writes depth (it is then drawn in the blend queue with depth writes). Defaults to false. */
  get depthWriteWhenBlend(): boolean {
    return this.__depthWriteWhenBlend;
  }

  set depthWriteWhenBlend(value: boolean) {
    if (typeof value !== 'boolean') {
      throw new TypeError('renderState.depthWriteWhenBlend needs a boolean.');
    }
    if (value !== this.__depthWriteWhenBlend) {
      this.__depthWriteWhenBlend = value;
      this.__owner._onRenderStateChanged();
    }
  }

  /**
   * Whether alpha to coverage is enabled. Defaults to false. The output alpha must not be fixed: some shaders set it to
   * 1 outside the blend mode, and a blended material with alpha to coverage may draw incorrectly.
   */
  get alphaToCoverage(): boolean {
    return this.__alphaToCoverage;
  }

  set alphaToCoverage(value: boolean) {
    if (typeof value !== 'boolean') {
      throw new TypeError('renderState.alphaToCoverage needs a boolean.');
    }
    if (value !== this.__alphaToCoverage) {
      this.__alphaToCoverage = value;
      this.__owner._onRenderStateChanged();
    }
  }

  /**
   * Packs the state into the low {@link RENDER_STATE_KEY_BITS} bits of the material's render state key.
   * @internal
   */
  _pack(): number {
    return packRenderState(
      this.__cullMode,
      this.__frontFace,
      this.__colorWriteMask,
      this.__blendColor,
      this.__blendAlpha,
      this.__depthWriteWhenBlend,
      this.__alphaToCoverage,
      this.__depthCompare,
      this.__depthWrite
    );
  }
}

function isSameBlend(a: BlendComponent, b: BlendComponent): boolean {
  return a.srcFactor === b.srcFactor && a.dstFactor === b.dstFactor && a.operation === b.operation;
}

function packBlend(blend: BlendComponent): number {
  return (
    BLEND_VALUES.indexOf(blend.srcFactor) |
    (BLEND_VALUES.indexOf(blend.dstFactor) << 3) |
    (BLEND_VALUES.indexOf(blend.operation) << 6)
  );
}

function packRenderState(
  cullMode: CullMode,
  frontFace: FrontFace,
  mask: ColorWriteMask,
  blendColor: BlendComponent,
  blendAlpha: BlendComponent,
  depthWriteWhenBlend: boolean,
  alphaToCoverage: boolean,
  depthCompare: DepthCompare,
  depthWrite: boolean
): number {
  let key = CULL_MODES.indexOf(cullMode); // 2 bits
  key |= (frontFace === 'cw' ? 1 : 0) << 2;
  key |= ((mask[0] ? 1 : 0) | (mask[1] ? 2 : 0) | (mask[2] ? 4 : 0) | (mask[3] ? 8 : 0)) << 3; // 4 bits
  key |= packBlend(blendColor) << 7; // 9 bits
  key |= packBlend(blendAlpha) << 16; // 9 bits
  key |= (depthWriteWhenBlend ? 1 : 0) << 25;
  key |= (alphaToCoverage ? 1 : 0) << 26;
  // The bits from 27 are added arithmetically: a key goes beyond the 32 bits of the bitwise operators.
  return key + DEPTH_COMPARES.indexOf(depthCompare) * 2 ** 27 + (depthWrite ? 0 : 1) * 2 ** 30; // 3 + 1 bits
}

/**
 * The number of bits of the material's render state key that {@link MaterialRenderState} packs; the material adds its
 * own state above them.
 * @internal
 */
export const RENDER_STATE_KEY_BITS = 31;

let defaultRenderStateBits: number | undefined;

/**
 * The packed state of a material that has not created its render state (the defaults).
 * @internal
 */
export function _getDefaultRenderStateBits(): number {
  defaultRenderStateBits ??= packRenderState(
    'back',
    'ccw',
    ALL_CHANNELS,
    DEFAULT_BLEND,
    DEFAULT_BLEND,
    false,
    false,
    'less',
    true
  );
  return defaultRenderStateBits;
}
