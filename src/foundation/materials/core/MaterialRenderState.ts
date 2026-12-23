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

/**
 * The stencil test of a material: a fragment passes when the render pass's stencil reference, masked with the read
 * mask, compares to the masked stored value this way (the WebGPU `GPUCompareFunction` names).
 */
export type StencilCompare = DepthCompare;

/** What a stencil test outcome does to the stored value (the WebGPU `GPUStencilOperation` names). */
export type StencilOperation =
  | 'keep'
  | 'zero'
  | 'replace'
  | 'invert'
  | 'increment-clamp'
  | 'decrement-clamp'
  | 'increment-wrap'
  | 'decrement-wrap';

/**
 * The stencil state of a material, the same for front and back faces. The reference value belongs to the render pass
 * (`RenderPass.stencilReference`).
 */
export type StencilState = {
  /** How the masked reference compares with the masked stored value. Defaults to `'always'`. */
  readonly compare: StencilCompare;
  /** What a fragment that passes the stencil and the depth test does to the stored value. Defaults to `'keep'`. */
  readonly passOp: StencilOperation;
  /** What a fragment that fails the stencil test does to the stored value. Defaults to `'keep'`. */
  readonly failOp: StencilOperation;
  /** What a fragment that passes the stencil test but fails the depth test does. Defaults to `'keep'`. */
  readonly depthFailOp: StencilOperation;
  /** The bits of the reference and the stored value that are compared (0 to 255). Defaults to 255. */
  readonly readMask: number;
  /** The bits of the stored value that the operations write (0 to 255). Defaults to 255. */
  readonly writeMask: number;
};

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

const STENCIL_OPERATIONS: readonly StencilOperation[] = [
  'keep',
  'zero',
  'replace',
  'invert',
  'increment-clamp',
  'decrement-clamp',
  'increment-wrap',
  'decrement-wrap',
];
/** The WebGL operation of each stencil operation, in the order of {@link STENCIL_OPERATIONS}. */
const WEBGL_STENCIL_OPERATIONS: readonly number[] = [
  0x1e00, // gl.KEEP
  0x0000, // gl.ZERO
  0x1e01, // gl.REPLACE
  0x150a, // gl.INVERT
  0x1e02, // gl.INCR
  0x1e03, // gl.DECR
  0x8507, // gl.INCR_WRAP
  0x8508, // gl.DECR_WRAP
];
const STENCIL_FIELDS: readonly (keyof StencilState)[] = [
  'compare',
  'passOp',
  'failOp',
  'depthFailOp',
  'readMask',
  'writeMask',
];

/** A stencil state whose test always passes and that writes nothing: the state of a material without stencil. */
const DEFAULT_STENCIL: StencilState = Object.freeze({
  compare: 'always',
  passOp: 'keep',
  failOp: 'keep',
  depthFailOp: 'keep',
  readMask: 0xff,
  writeMask: 0xff,
});

/**
 * The WebGL comparison function of a depth or stencil compare.
 * @internal
 */
export function _getWebGLDepthFunc(depthCompare: DepthCompare): number {
  return 0x0200 + DEPTH_COMPARES.indexOf(depthCompare); // gl.NEVER, gl.LESS, ...
}

/**
 * The WebGL operation of a stencil operation.
 * @internal
 */
export function _getWebGLStencilOp(operation: StencilOperation): number {
  return WEBGL_STENCIL_OPERATIONS[STENCIL_OPERATIONS.indexOf(operation)];
}

/**
 * Whether a stencil state has an effect: its test can fail or it can change the stored value.
 * @internal
 */
export function _isStencilUsed(stencil: StencilState): boolean {
  return stencil !== DEFAULT_STENCIL && !isSameStencil(stencil, DEFAULT_STENCIL);
}

/**
 * Whether the draws with this state leave the same result whatever their order among each other: they write depth and
 * compare with `'less'` or `'less-equal'`, so the nearest surface wins, and use no stencil (a stencil test reads what
 * the draws before wrote). The renderer may reorder these draws (multi-draw batching) and draw them depth-only first
 * (the WebGPU depth prepass); the others keep their order. The colors of such draws depend on their order only when
 * their color write masks differ (see {@link _isColorWriteMaskFull}).
 * @internal
 */
export function _isDrawOrderIndependent(renderState: MaterialRenderState): boolean {
  return (
    renderState.depthWrite &&
    (renderState.depthCompare === 'less' || renderState.depthCompare === 'less-equal') &&
    !_isStencilUsed(renderState.stencil)
  );
}

/**
 * Whether the draws with this state write every color channel. A nearer draw that writes some channels only keeps the
 * other channels of a farther draw when the farther one is drawn first (drawn after, it fails the depth test), so
 * among draws whose color write masks differ, the order of those that do not write every channel matters.
 * @internal
 */
export function _isColorWriteMaskFull(renderState: MaterialRenderState): boolean {
  const mask = renderState.colorWriteMask;
  return mask[0] && mask[1] && mask[2] && mask[3];
}

/** Whether two color write masks write the same channels. @internal */
export function _isSameColorWriteMask(a: ColorWriteMask, b: ColorWriteMask): boolean {
  return a === b || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]);
}

function isSameStencil(a: StencilState, b: StencilState): boolean {
  return (
    a.compare === b.compare &&
    a.passOp === b.passOp &&
    a.failOp === b.failOp &&
    a.depthFailOp === b.depthFailOp &&
    a.readMask === b.readMask &&
    a.writeMask === b.writeMask
  );
}

function checkStencilState(current: StencilState, value: Partial<StencilState>): StencilState {
  if (value == null || typeof value !== 'object') {
    throw new TypeError(`renderState.stencil needs { ${STENCIL_FIELDS.map(field => `${field}?`).join(', ')} }.`);
  }
  for (const key of Object.keys(value)) {
    if (!STENCIL_FIELDS.includes(key as keyof StencilState)) {
      throw new TypeError(`renderState.stencil has no field '${key}' (${STENCIL_FIELDS.join(', ')}).`);
    }
  }
  // Only an omitted (undefined) field keeps its value: null is rejected like any other invalid value.
  const pick = <K extends keyof StencilState>(field: K): StencilState[K] =>
    value[field] === undefined ? current[field] : (value[field] as StencilState[K]);
  const compare = pick('compare');
  if (!DEPTH_COMPARES.includes(compare)) {
    throw new TypeError(
      `renderState.stencil.compare must be one of ${DEPTH_COMPARES.map(name => `'${name}'`).join(', ')}, but '${compare}' was given.`
    );
  }
  const passOp = pick('passOp');
  const failOp = pick('failOp');
  const depthFailOp = pick('depthFailOp');
  for (const [field, operation] of [
    ['passOp', passOp],
    ['failOp', failOp],
    ['depthFailOp', depthFailOp],
  ] as const) {
    if (!STENCIL_OPERATIONS.includes(operation)) {
      throw new TypeError(
        `renderState.stencil.${field} must be one of ${STENCIL_OPERATIONS.map(name => `'${name}'`).join(', ')}, but '${operation}' was given.`
      );
    }
  }
  const readMask = pick('readMask');
  const writeMask = pick('writeMask');
  for (const [field, mask] of [
    ['readMask', readMask],
    ['writeMask', writeMask],
  ] as const) {
    if (!Number.isInteger(mask) || mask < 0 || mask > 0xff) {
      throw new TypeError(`renderState.stencil.${field} must be an integer from 0 to 255, but ${mask} was given.`);
    }
  }
  return Object.freeze({ compare, passOp, failOp, depthFailOp, readMask, writeMask });
}

/**
 * The ids of the stencil states (`Material._stencilKeyId`): a state has 28 bits, which do not fit next to the others in
 * the numeric render state key below 2^53, so the stencil has a key of its own. The default state is 0. Ids are never
 * reused.
 */
const stencilKeyIds = new Map<string, number>();

function getStencilKeyId(stencil: StencilState): number {
  if (!_isStencilUsed(stencil)) {
    return 0;
  }
  const key = `${stencil.compare}|${stencil.passOp}|${stencil.failOp}|${stencil.depthFailOp}|${stencil.readMask}|${stencil.writeMask}`;
  let id = stencilKeyIds.get(key);
  if (id === undefined) {
    id = stencilKeyIds.size + 1;
    stencilKeyIds.set(key, id);
  }
  return id;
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
 * the depth test and depth writes, the stencil, and alpha to coverage. Every property is an accessor: setting one updates the
 * material's render state key, which the renderers use to cache their pipelines, so the state is always in sync.
 *
 * ```ts
 * material.renderState.cullMode = 'none'; // double sided
 * material.renderState.colorWriteMask = [true, true, false, false];
 * material.renderState.blendColor = { srcFactor: Blend.SrcAlpha, dstFactor: Blend.OneMinusSrcAlpha };
 * material.renderState.depthCompare = 'always'; // drawn over everything (e.g. a gizmo)
 * material.renderState.stencil = { compare: 'equal' }; // drawn where the stencil holds the pass's reference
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
  private __stencil: StencilState = DEFAULT_STENCIL;
  private __stencilKeyId = 0;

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
   * The stencil test and the operations on the stored value, the same for front and back faces. Setting it takes the
   * fields to change (omitted ones are kept). Defaults to a test that always passes and writes nothing:
   * `{ compare: 'always', passOp: 'keep', failOp: 'keep', depthFailOp: 'keep', readMask: 255, writeMask: 255 }`.
   * The reference value is the render pass's (`RenderPass.stencilReference`).
   *
   * The stencil has an effect only on a target with a stencil buffer: a framebuffer whose depth attachment has a
   * stencil format, or the canvas of an engine created with `Engine.init({ stencil: true })`. Elsewhere the material
   * draws as if its stencil test passed. A material that uses the stencil is drawn in its sorted order (it is not
   * reordered for batching nor drawn in the WebGPU depth prepass): a stencil test reads what the draws before wrote.
   *
   * ```ts
   * mask.renderState.stencil = { passOp: 'replace' };        // writes the reference where it is drawn
   * masked.renderState.stencil = { compare: 'equal' };       // drawn only there
   * ```
   */
  get stencil(): StencilState {
    return this.__stencil;
  }

  set stencil(value: Partial<StencilState>) {
    const stencil = checkStencilState(this.__stencil, value);
    if (!isSameStencil(stencil, this.__stencil)) {
      this.__stencil = _isStencilUsed(stencil) ? stencil : DEFAULT_STENCIL;
      this.__stencilKeyId = getStencilKeyId(stencil);
      this.__owner._onRenderStateChanged();
    }
  }

  /**
   * The id of the stencil state in the material's render state key (0 for the default state).
   * @internal
   */
  get _stencilKeyId(): number {
    return this.__stencilKeyId;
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
