// src/foundation/materials/core/MaterialRenderState.ts
import { Blend } from "../../definitions/Blend.js";
var BLEND_VALUES = [
  Blend.EquationFuncAdd,
  Blend.Zero,
  Blend.One,
  Blend.SrcAlpha,
  Blend.OneMinusSrcAlpha,
  Blend.Min,
  Blend.Max
];
var BLEND_FACTORS = [Blend.Zero, Blend.One, Blend.SrcAlpha, Blend.OneMinusSrcAlpha];
var BLEND_OPERATIONS = [Blend.EquationFuncAdd, Blend.Min, Blend.Max];
var CULL_MODES = ["none", "back", "front"];
var DEPTH_COMPARES = [
  "never",
  "less",
  "equal",
  "less-equal",
  "greater",
  "not-equal",
  "greater-equal",
  "always"
];
var STENCIL_OPERATIONS = [
  "keep",
  "zero",
  "replace",
  "invert",
  "increment-clamp",
  "decrement-clamp",
  "increment-wrap",
  "decrement-wrap"
];
var WEBGL_STENCIL_OPERATIONS = [
  7680,
  // gl.KEEP
  0,
  // gl.ZERO
  7681,
  // gl.REPLACE
  5386,
  // gl.INVERT
  7682,
  // gl.INCR
  7683,
  // gl.DECR
  34055,
  // gl.INCR_WRAP
  34056
  // gl.DECR_WRAP
];
var STENCIL_FIELDS = [
  "compare",
  "passOp",
  "failOp",
  "depthFailOp",
  "readMask",
  "writeMask"
];
var DEFAULT_STENCIL = Object.freeze({
  compare: "always",
  passOp: "keep",
  failOp: "keep",
  depthFailOp: "keep",
  readMask: 255,
  writeMask: 255
});
function _getWebGLDepthFunc(depthCompare) {
  return 512 + DEPTH_COMPARES.indexOf(depthCompare);
}
function _getWebGLStencilOp(operation) {
  return WEBGL_STENCIL_OPERATIONS[STENCIL_OPERATIONS.indexOf(operation)];
}
function _isStencilUsed(stencil) {
  return stencil !== DEFAULT_STENCIL && !isSameStencil(stencil, DEFAULT_STENCIL);
}
function _isDrawOrderIndependent(renderState) {
  return renderState.depthWrite && (renderState.depthCompare === "less" || renderState.depthCompare === "less-equal") && !_isStencilUsed(renderState.stencil);
}
function _isColorWriteMaskFull(renderState) {
  const mask = renderState.colorWriteMask;
  return mask[0] && mask[1] && mask[2] && mask[3];
}
function _isSameColorWriteMask(a, b) {
  return a === b || a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}
function isSameStencil(a, b) {
  return a.compare === b.compare && a.passOp === b.passOp && a.failOp === b.failOp && a.depthFailOp === b.depthFailOp && a.readMask === b.readMask && a.writeMask === b.writeMask;
}
function checkStencilState(current, value) {
  if (value == null || typeof value !== "object") {
    throw new TypeError(`renderState.stencil needs { ${STENCIL_FIELDS.map((field) => `${field}?`).join(", ")} }.`);
  }
  for (const key of Object.keys(value)) {
    if (!STENCIL_FIELDS.includes(key)) {
      throw new TypeError(`renderState.stencil has no field '${key}' (${STENCIL_FIELDS.join(", ")}).`);
    }
  }
  const pick = (field) => value[field] === void 0 ? current[field] : value[field];
  const compare = pick("compare");
  if (!DEPTH_COMPARES.includes(compare)) {
    throw new TypeError(
      `renderState.stencil.compare must be one of ${DEPTH_COMPARES.map((name) => `'${name}'`).join(", ")}, but '${compare}' was given.`
    );
  }
  const passOp = pick("passOp");
  const failOp = pick("failOp");
  const depthFailOp = pick("depthFailOp");
  for (const [field, operation] of [
    ["passOp", passOp],
    ["failOp", failOp],
    ["depthFailOp", depthFailOp]
  ]) {
    if (!STENCIL_OPERATIONS.includes(operation)) {
      throw new TypeError(
        `renderState.stencil.${field} must be one of ${STENCIL_OPERATIONS.map((name) => `'${name}'`).join(", ")}, but '${operation}' was given.`
      );
    }
  }
  const readMask = pick("readMask");
  const writeMask = pick("writeMask");
  for (const [field, mask] of [
    ["readMask", readMask],
    ["writeMask", writeMask]
  ]) {
    if (!Number.isInteger(mask) || mask < 0 || mask > 255) {
      throw new TypeError(`renderState.stencil.${field} must be an integer from 0 to 255, but ${mask} was given.`);
    }
  }
  return Object.freeze({ compare, passOp, failOp, depthFailOp, readMask, writeMask });
}
var stencilKeyIds = /* @__PURE__ */ new Map();
function getStencilKeyId(stencil) {
  if (!_isStencilUsed(stencil)) {
    return 0;
  }
  const key = `${stencil.compare}|${stencil.passOp}|${stencil.failOp}|${stencil.depthFailOp}|${stencil.readMask}|${stencil.writeMask}`;
  let id = stencilKeyIds.get(key);
  if (id === void 0) {
    id = stencilKeyIds.size + 1;
    stencilKeyIds.set(key, id);
  }
  return id;
}
var DEFAULT_BLEND = Object.freeze({
  srcFactor: Blend.One,
  dstFactor: Blend.OneMinusSrcAlpha,
  operation: Blend.EquationFuncAdd
});
var ALL_CHANNELS = Object.freeze([true, true, true, true]);
function checkBlendComponent(name, current, value) {
  if (value == null || typeof value !== "object") {
    throw new TypeError(`renderState.${name} needs { srcFactor?, dstFactor?, operation? }.`);
  }
  for (const key of Object.keys(value)) {
    if (key !== "srcFactor" && key !== "dstFactor" && key !== "operation") {
      throw new TypeError(`renderState.${name} has no field '${key}' (srcFactor, dstFactor, operation).`);
    }
  }
  const operation = value.operation === void 0 ? current.operation : value.operation;
  if (!BLEND_OPERATIONS.includes(operation)) {
    throw new TypeError(`renderState.${name}.operation must be Blend.EquationFuncAdd, Blend.Min or Blend.Max.`);
  }
  let srcFactor = value.srcFactor === void 0 ? current.srcFactor : value.srcFactor;
  let dstFactor = value.dstFactor === void 0 ? current.dstFactor : value.dstFactor;
  for (const factor of [srcFactor, dstFactor]) {
    if (!BLEND_FACTORS.includes(factor)) {
      throw new TypeError(
        `renderState.${name} factors must be Blend.Zero, Blend.One, Blend.SrcAlpha or Blend.OneMinusSrcAlpha.`
      );
    }
  }
  if (operation === Blend.Min || operation === Blend.Max) {
    srcFactor = Blend.One;
    dstFactor = Blend.One;
  }
  return Object.freeze({ srcFactor, dstFactor, operation });
}
var MaterialRenderState = class {
  /** @internal Created by the material */
  constructor(owner) {
    this.zs = "back";
    this.As = "ccw";
    this.Bs = ALL_CHANNELS;
    this.xs = DEFAULT_BLEND;
    this.ys = DEFAULT_BLEND;
    this.Cs = "less";
    this.Ds = true;
    this.Es = false;
    this.Fs = false;
    this.Gs = DEFAULT_STENCIL;
    this.bs = 0;
    this.ws = owner;
  }
  /** Which faces are culled. Defaults to `'back'`. */
  get cullMode() {
    return this.zs;
  }
  set cullMode(value) {
    if (!CULL_MODES.includes(value)) {
      throw new TypeError(`renderState.cullMode must be 'back', 'front' or 'none', but '${value}' was given.`);
    }
    if (value !== this.zs) {
      this.zs = value;
      this.ws._onRenderStateChanged();
    }
  }
  /** The winding of the front faces. Defaults to `'ccw'`. */
  get frontFace() {
    return this.As;
  }
  set frontFace(value) {
    if (value !== "ccw" && value !== "cw") {
      throw new TypeError(`renderState.frontFace must be 'ccw' or 'cw', but '${value}' was given.`);
    }
    if (value !== this.As) {
      this.As = value;
      this.ws._onRenderStateChanged();
    }
  }
  /** Which color channels (R, G, B, A) are written. Defaults to all four. The returned array is frozen. */
  get colorWriteMask() {
    return this.Bs;
  }
  set colorWriteMask(value) {
    if (!Array.isArray(value) || value.length !== 4 || [0, 1, 2, 3].some((i) => typeof value[i] !== "boolean")) {
      throw new TypeError("renderState.colorWriteMask needs four booleans (R, G, B, A).");
    }
    const mask = this.Bs;
    if (value[0] !== mask[0] || value[1] !== mask[1] || value[2] !== mask[2] || value[3] !== mask[3]) {
      this.Bs = Object.freeze([value[0], value[1], value[2], value[3]]);
      this.ws._onRenderStateChanged();
    }
  }
  /**
   * The blending of the color channels. Setting it takes the fields to change (omitted ones are kept). Defaults to
   * premultiplied alpha: `{ srcFactor: Blend.One, dstFactor: Blend.OneMinusSrcAlpha, operation: Blend.EquationFuncAdd }`.
   */
  get blendColor() {
    return this.xs;
  }
  set blendColor(value) {
    const blend = checkBlendComponent("blendColor", this.xs, value);
    if (!isSameBlend(blend, this.xs)) {
      this.xs = blend;
      this.ws._onRenderStateChanged();
    }
  }
  /** The blending of the alpha channel, like {@link blendColor}. */
  get blendAlpha() {
    return this.ys;
  }
  set blendAlpha(value) {
    const blend = checkBlendComponent("blendAlpha", this.ys, value);
    if (!isSameBlend(blend, this.ys)) {
      this.ys = blend;
      this.ws._onRenderStateChanged();
    }
  }
  /** How a fragment's depth is compared with the stored depth. Defaults to `'less'`. */
  get depthCompare() {
    return this.Cs;
  }
  set depthCompare(value) {
    if (!DEPTH_COMPARES.includes(value)) {
      throw new TypeError(
        `renderState.depthCompare must be one of ${DEPTH_COMPARES.map((name) => `'${name}'`).join(", ")}, but '${value}' was given.`
      );
    }
    if (value !== this.Cs) {
      this.Cs = value;
      this.ws._onRenderStateChanged();
    }
  }
  /**
   * Whether the material writes depth. Defaults to true. A blended material writes depth only when
   * {@link depthWriteWhenBlend} is true as well.
   */
  get depthWrite() {
    return this.Ds;
  }
  set depthWrite(value) {
    if (typeof value !== "boolean") {
      throw new TypeError("renderState.depthWrite needs a boolean.");
    }
    if (value !== this.Ds) {
      this.Ds = value;
      this.ws._onRenderStateChanged();
    }
  }
  /** Whether a blended material writes depth (it is then drawn in the blend queue with depth writes). Defaults to false. */
  get depthWriteWhenBlend() {
    return this.Es;
  }
  set depthWriteWhenBlend(value) {
    if (typeof value !== "boolean") {
      throw new TypeError("renderState.depthWriteWhenBlend needs a boolean.");
    }
    if (value !== this.Es) {
      this.Es = value;
      this.ws._onRenderStateChanged();
    }
  }
  /**
   * Whether alpha to coverage is enabled. Defaults to false. The output alpha must not be fixed: some shaders set it to
   * 1 outside the blend mode, and a blended material with alpha to coverage may draw incorrectly.
   */
  get alphaToCoverage() {
    return this.Fs;
  }
  set alphaToCoverage(value) {
    if (typeof value !== "boolean") {
      throw new TypeError("renderState.alphaToCoverage needs a boolean.");
    }
    if (value !== this.Fs) {
      this.Fs = value;
      this.ws._onRenderStateChanged();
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
  get stencil() {
    return this.Gs;
  }
  set stencil(value) {
    const stencil = checkStencilState(this.Gs, value);
    if (!isSameStencil(stencil, this.Gs)) {
      this.Gs = _isStencilUsed(stencil) ? stencil : DEFAULT_STENCIL;
      this.bs = getStencilKeyId(stencil);
      this.ws._onRenderStateChanged();
    }
  }
  /**
   * The id of the stencil state in the material's render state key (0 for the default state).
   * @internal
   */
  get _stencilKeyId() {
    return this.bs;
  }
  /**
   * Packs the state into the low {@link RENDER_STATE_KEY_BITS} bits of the material's render state key.
   * @internal
   */
  _pack() {
    return packRenderState(
      this.zs,
      this.As,
      this.Bs,
      this.xs,
      this.ys,
      this.Es,
      this.Fs,
      this.Cs,
      this.Ds
    );
  }
};
function isSameBlend(a, b) {
  return a.srcFactor === b.srcFactor && a.dstFactor === b.dstFactor && a.operation === b.operation;
}
function packBlend(blend) {
  return BLEND_VALUES.indexOf(blend.srcFactor) | BLEND_VALUES.indexOf(blend.dstFactor) << 3 | BLEND_VALUES.indexOf(blend.operation) << 6;
}
function packRenderState(cullMode, frontFace, mask, blendColor, blendAlpha, depthWriteWhenBlend, alphaToCoverage, depthCompare, depthWrite) {
  let key = CULL_MODES.indexOf(cullMode);
  key |= (frontFace === "cw" ? 1 : 0) << 2;
  key |= ((mask[0] ? 1 : 0) | (mask[1] ? 2 : 0) | (mask[2] ? 4 : 0) | (mask[3] ? 8 : 0)) << 3;
  key |= packBlend(blendColor) << 7;
  key |= packBlend(blendAlpha) << 16;
  key |= (depthWriteWhenBlend ? 1 : 0) << 25;
  key |= (alphaToCoverage ? 1 : 0) << 26;
  return key + DEPTH_COMPARES.indexOf(depthCompare) * 2 ** 27 + (depthWrite ? 0 : 1) * 2 ** 30;
}
var RENDER_STATE_KEY_BITS = 31;
var defaultRenderStateBits;
function _getDefaultRenderStateBits() {
  defaultRenderStateBits != null ? defaultRenderStateBits : defaultRenderStateBits = packRenderState(
    "back",
    "ccw",
    ALL_CHANNELS,
    DEFAULT_BLEND,
    DEFAULT_BLEND,
    false,
    false,
    "less",
    true
  );
  return defaultRenderStateBits;
}
export {
  MaterialRenderState,
  RENDER_STATE_KEY_BITS,
  _getDefaultRenderStateBits,
  _getWebGLDepthFunc,
  _getWebGLStencilOp,
  _isColorWriteMaskFull,
  _isDrawOrderIndependent,
  _isSameColorWriteMask,
  _isStencilUsed
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxSZW5kZXJTdGF0ZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQmxlbmQsIHR5cGUgQmxlbmRFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQmxlbmQnO1xuXG4vKiogV2hpY2ggZmFjZXMgYXJlIGN1bGxlZDogdGhlIGJhY2sgZmFjZXMsIHRoZSBmcm9udCBmYWNlcywgb3Igbm9uZS4gKi9cbmV4cG9ydCB0eXBlIEN1bGxNb2RlID0gJ2JhY2snIHwgJ2Zyb250JyB8ICdub25lJztcblxuLyoqIFRoZSB3aW5kaW5nIG9mIHRoZSBmcm9udCBmYWNlcy4gKi9cbmV4cG9ydCB0eXBlIEZyb250RmFjZSA9ICdjY3cnIHwgJ2N3JztcblxuLyoqXG4gKiBUaGUgZGVwdGggdGVzdCBvZiBhIG1hdGVyaWFsOiBhIGZyYWdtZW50IHBhc3NlcyB3aGVuIGl0cyBkZXB0aCBjb21wYXJlcyB0byB0aGUgc3RvcmVkIGRlcHRoIHRoaXMgd2F5ICh0aGUgV2ViR1BVXG4gKiBgR1BVQ29tcGFyZUZ1bmN0aW9uYCBuYW1lcykuXG4gKi9cbmV4cG9ydCB0eXBlIERlcHRoQ29tcGFyZSA9XG4gIHwgJ25ldmVyJ1xuICB8ICdsZXNzJ1xuICB8ICdlcXVhbCdcbiAgfCAnbGVzcy1lcXVhbCdcbiAgfCAnZ3JlYXRlcidcbiAgfCAnbm90LWVxdWFsJ1xuICB8ICdncmVhdGVyLWVxdWFsJ1xuICB8ICdhbHdheXMnO1xuXG4vKipcbiAqIFRoZSBzdGVuY2lsIHRlc3Qgb2YgYSBtYXRlcmlhbDogYSBmcmFnbWVudCBwYXNzZXMgd2hlbiB0aGUgcmVuZGVyIHBhc3MncyBzdGVuY2lsIHJlZmVyZW5jZSwgbWFza2VkIHdpdGggdGhlIHJlYWRcbiAqIG1hc2ssIGNvbXBhcmVzIHRvIHRoZSBtYXNrZWQgc3RvcmVkIHZhbHVlIHRoaXMgd2F5ICh0aGUgV2ViR1BVIGBHUFVDb21wYXJlRnVuY3Rpb25gIG5hbWVzKS5cbiAqL1xuZXhwb3J0IHR5cGUgU3RlbmNpbENvbXBhcmUgPSBEZXB0aENvbXBhcmU7XG5cbi8qKiBXaGF0IGEgc3RlbmNpbCB0ZXN0IG91dGNvbWUgZG9lcyB0byB0aGUgc3RvcmVkIHZhbHVlICh0aGUgV2ViR1BVIGBHUFVTdGVuY2lsT3BlcmF0aW9uYCBuYW1lcykuICovXG5leHBvcnQgdHlwZSBTdGVuY2lsT3BlcmF0aW9uID1cbiAgfCAna2VlcCdcbiAgfCAnemVybydcbiAgfCAncmVwbGFjZSdcbiAgfCAnaW52ZXJ0J1xuICB8ICdpbmNyZW1lbnQtY2xhbXAnXG4gIHwgJ2RlY3JlbWVudC1jbGFtcCdcbiAgfCAnaW5jcmVtZW50LXdyYXAnXG4gIHwgJ2RlY3JlbWVudC13cmFwJztcblxuLyoqXG4gKiBUaGUgc3RlbmNpbCBzdGF0ZSBvZiBhIG1hdGVyaWFsLCB0aGUgc2FtZSBmb3IgZnJvbnQgYW5kIGJhY2sgZmFjZXMuIFRoZSByZWZlcmVuY2UgdmFsdWUgYmVsb25ncyB0byB0aGUgcmVuZGVyIHBhc3NcbiAqIChgUmVuZGVyUGFzcy5zdGVuY2lsUmVmZXJlbmNlYCkuXG4gKi9cbmV4cG9ydCB0eXBlIFN0ZW5jaWxTdGF0ZSA9IHtcbiAgLyoqIEhvdyB0aGUgbWFza2VkIHJlZmVyZW5jZSBjb21wYXJlcyB3aXRoIHRoZSBtYXNrZWQgc3RvcmVkIHZhbHVlLiBEZWZhdWx0cyB0byBgJ2Fsd2F5cydgLiAqL1xuICByZWFkb25seSBjb21wYXJlOiBTdGVuY2lsQ29tcGFyZTtcbiAgLyoqIFdoYXQgYSBmcmFnbWVudCB0aGF0IHBhc3NlcyB0aGUgc3RlbmNpbCBhbmQgdGhlIGRlcHRoIHRlc3QgZG9lcyB0byB0aGUgc3RvcmVkIHZhbHVlLiBEZWZhdWx0cyB0byBgJ2tlZXAnYC4gKi9cbiAgcmVhZG9ubHkgcGFzc09wOiBTdGVuY2lsT3BlcmF0aW9uO1xuICAvKiogV2hhdCBhIGZyYWdtZW50IHRoYXQgZmFpbHMgdGhlIHN0ZW5jaWwgdGVzdCBkb2VzIHRvIHRoZSBzdG9yZWQgdmFsdWUuIERlZmF1bHRzIHRvIGAna2VlcCdgLiAqL1xuICByZWFkb25seSBmYWlsT3A6IFN0ZW5jaWxPcGVyYXRpb247XG4gIC8qKiBXaGF0IGEgZnJhZ21lbnQgdGhhdCBwYXNzZXMgdGhlIHN0ZW5jaWwgdGVzdCBidXQgZmFpbHMgdGhlIGRlcHRoIHRlc3QgZG9lcy4gRGVmYXVsdHMgdG8gYCdrZWVwJ2AuICovXG4gIHJlYWRvbmx5IGRlcHRoRmFpbE9wOiBTdGVuY2lsT3BlcmF0aW9uO1xuICAvKiogVGhlIGJpdHMgb2YgdGhlIHJlZmVyZW5jZSBhbmQgdGhlIHN0b3JlZCB2YWx1ZSB0aGF0IGFyZSBjb21wYXJlZCAoMCB0byAyNTUpLiBEZWZhdWx0cyB0byAyNTUuICovXG4gIHJlYWRvbmx5IHJlYWRNYXNrOiBudW1iZXI7XG4gIC8qKiBUaGUgYml0cyBvZiB0aGUgc3RvcmVkIHZhbHVlIHRoYXQgdGhlIG9wZXJhdGlvbnMgd3JpdGUgKDAgdG8gMjU1KS4gRGVmYXVsdHMgdG8gMjU1LiAqL1xuICByZWFkb25seSB3cml0ZU1hc2s6IG51bWJlcjtcbn07XG5cbi8qKiBXaGljaCBjb2xvciBjaGFubmVscyAoUiwgRywgQiwgQSkgYSBtYXRlcmlhbCB3cml0ZXMuICovXG5leHBvcnQgdHlwZSBDb2xvcldyaXRlTWFzayA9IHJlYWRvbmx5IFtib29sZWFuLCBib29sZWFuLCBib29sZWFuLCBib29sZWFuXTtcblxuLyoqXG4gKiBUaGUgYmxlbmRpbmcgb2Ygb25lIGNoYW5uZWwgZ3JvdXAgKGNvbG9yIG9yIGFscGhhKTogYHJlc3VsdCA9IHNyYyAqIHNyY0ZhY3RvciA8b3BlcmF0aW9uPiBkc3QgKiBkc3RGYWN0b3JgLiBUaGVcbiAqIGZhY3RvcnMgYXJlIGBCbGVuZC5aZXJvYCwgYEJsZW5kLk9uZWAsIGBCbGVuZC5TcmNBbHBoYWAgYW5kIGBCbGVuZC5PbmVNaW51c1NyY0FscGhhYDsgdGhlIG9wZXJhdGlvbnMgYXJlXG4gKiBgQmxlbmQuRXF1YXRpb25GdW5jQWRkYCwgYEJsZW5kLk1pbmAgYW5kIGBCbGVuZC5NYXhgLiBXaXRoIGBNaW5gIG9yIGBNYXhgIHRoZSBmYWN0b3JzIGFyZSBgT25lYCAoYSBXZWJHUFUgcnVsZSkuXG4gKi9cbmV4cG9ydCB0eXBlIEJsZW5kQ29tcG9uZW50ID0ge1xuICByZWFkb25seSBzcmNGYWN0b3I6IEJsZW5kRW51bTtcbiAgcmVhZG9ubHkgZHN0RmFjdG9yOiBCbGVuZEVudW07XG4gIHJlYWRvbmx5IG9wZXJhdGlvbjogQmxlbmRFbnVtO1xufTtcblxuLyoqIFRoZSBvcmRpbmFsIG9mIGVhY2ggYEJsZW5kYCB2YWx1ZSBpbiB0aGUgcmVuZGVyIHN0YXRlIGtleSAoMyBiaXRzKS4gKi9cbmNvbnN0IEJMRU5EX1ZBTFVFUzogcmVhZG9ubHkgQmxlbmRFbnVtW10gPSBbXG4gIEJsZW5kLkVxdWF0aW9uRnVuY0FkZCxcbiAgQmxlbmQuWmVybyxcbiAgQmxlbmQuT25lLFxuICBCbGVuZC5TcmNBbHBoYSxcbiAgQmxlbmQuT25lTWludXNTcmNBbHBoYSxcbiAgQmxlbmQuTWluLFxuICBCbGVuZC5NYXgsXG5dO1xuY29uc3QgQkxFTkRfRkFDVE9SUzogcmVhZG9ubHkgQmxlbmRFbnVtW10gPSBbQmxlbmQuWmVybywgQmxlbmQuT25lLCBCbGVuZC5TcmNBbHBoYSwgQmxlbmQuT25lTWludXNTcmNBbHBoYV07XG5jb25zdCBCTEVORF9PUEVSQVRJT05TOiByZWFkb25seSBCbGVuZEVudW1bXSA9IFtCbGVuZC5FcXVhdGlvbkZ1bmNBZGQsIEJsZW5kLk1pbiwgQmxlbmQuTWF4XTtcbmNvbnN0IENVTExfTU9ERVM6IHJlYWRvbmx5IEN1bGxNb2RlW10gPSBbJ25vbmUnLCAnYmFjaycsICdmcm9udCddO1xuLyoqIEluIHRoZSBvcmRlciBvZiB0aGUgV2ViR0wgY29tcGFyaXNvbiBmdW5jdGlvbnMgKGBnbC5ORVZFUmAgKyBpbmRleCksIHdoaWNoIGlzIGFsc28gdGhlaXIgb3JkaW5hbCBpbiB0aGUga2V5LiAqL1xuY29uc3QgREVQVEhfQ09NUEFSRVM6IHJlYWRvbmx5IERlcHRoQ29tcGFyZVtdID0gW1xuICAnbmV2ZXInLFxuICAnbGVzcycsXG4gICdlcXVhbCcsXG4gICdsZXNzLWVxdWFsJyxcbiAgJ2dyZWF0ZXInLFxuICAnbm90LWVxdWFsJyxcbiAgJ2dyZWF0ZXItZXF1YWwnLFxuICAnYWx3YXlzJyxcbl07XG5cbmNvbnN0IFNURU5DSUxfT1BFUkFUSU9OUzogcmVhZG9ubHkgU3RlbmNpbE9wZXJhdGlvbltdID0gW1xuICAna2VlcCcsXG4gICd6ZXJvJyxcbiAgJ3JlcGxhY2UnLFxuICAnaW52ZXJ0JyxcbiAgJ2luY3JlbWVudC1jbGFtcCcsXG4gICdkZWNyZW1lbnQtY2xhbXAnLFxuICAnaW5jcmVtZW50LXdyYXAnLFxuICAnZGVjcmVtZW50LXdyYXAnLFxuXTtcbi8qKiBUaGUgV2ViR0wgb3BlcmF0aW9uIG9mIGVhY2ggc3RlbmNpbCBvcGVyYXRpb24sIGluIHRoZSBvcmRlciBvZiB7QGxpbmsgU1RFTkNJTF9PUEVSQVRJT05TfS4gKi9cbmNvbnN0IFdFQkdMX1NURU5DSUxfT1BFUkFUSU9OUzogcmVhZG9ubHkgbnVtYmVyW10gPSBbXG4gIDB4MWUwMCwgLy8gZ2wuS0VFUFxuICAweDAwMDAsIC8vIGdsLlpFUk9cbiAgMHgxZTAxLCAvLyBnbC5SRVBMQUNFXG4gIDB4MTUwYSwgLy8gZ2wuSU5WRVJUXG4gIDB4MWUwMiwgLy8gZ2wuSU5DUlxuICAweDFlMDMsIC8vIGdsLkRFQ1JcbiAgMHg4NTA3LCAvLyBnbC5JTkNSX1dSQVBcbiAgMHg4NTA4LCAvLyBnbC5ERUNSX1dSQVBcbl07XG5jb25zdCBTVEVOQ0lMX0ZJRUxEUzogcmVhZG9ubHkgKGtleW9mIFN0ZW5jaWxTdGF0ZSlbXSA9IFtcbiAgJ2NvbXBhcmUnLFxuICAncGFzc09wJyxcbiAgJ2ZhaWxPcCcsXG4gICdkZXB0aEZhaWxPcCcsXG4gICdyZWFkTWFzaycsXG4gICd3cml0ZU1hc2snLFxuXTtcblxuLyoqIEEgc3RlbmNpbCBzdGF0ZSB3aG9zZSB0ZXN0IGFsd2F5cyBwYXNzZXMgYW5kIHRoYXQgd3JpdGVzIG5vdGhpbmc6IHRoZSBzdGF0ZSBvZiBhIG1hdGVyaWFsIHdpdGhvdXQgc3RlbmNpbC4gKi9cbmNvbnN0IERFRkFVTFRfU1RFTkNJTDogU3RlbmNpbFN0YXRlID0gT2JqZWN0LmZyZWV6ZSh7XG4gIGNvbXBhcmU6ICdhbHdheXMnLFxuICBwYXNzT3A6ICdrZWVwJyxcbiAgZmFpbE9wOiAna2VlcCcsXG4gIGRlcHRoRmFpbE9wOiAna2VlcCcsXG4gIHJlYWRNYXNrOiAweGZmLFxuICB3cml0ZU1hc2s6IDB4ZmYsXG59KTtcblxuLyoqXG4gKiBUaGUgV2ViR0wgY29tcGFyaXNvbiBmdW5jdGlvbiBvZiBhIGRlcHRoIG9yIHN0ZW5jaWwgY29tcGFyZS5cbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgZnVuY3Rpb24gX2dldFdlYkdMRGVwdGhGdW5jKGRlcHRoQ29tcGFyZTogRGVwdGhDb21wYXJlKTogbnVtYmVyIHtcbiAgcmV0dXJuIDB4MDIwMCArIERFUFRIX0NPTVBBUkVTLmluZGV4T2YoZGVwdGhDb21wYXJlKTsgLy8gZ2wuTkVWRVIsIGdsLkxFU1MsIC4uLlxufVxuXG4vKipcbiAqIFRoZSBXZWJHTCBvcGVyYXRpb24gb2YgYSBzdGVuY2lsIG9wZXJhdGlvbi5cbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgZnVuY3Rpb24gX2dldFdlYkdMU3RlbmNpbE9wKG9wZXJhdGlvbjogU3RlbmNpbE9wZXJhdGlvbik6IG51bWJlciB7XG4gIHJldHVybiBXRUJHTF9TVEVOQ0lMX09QRVJBVElPTlNbU1RFTkNJTF9PUEVSQVRJT05TLmluZGV4T2Yob3BlcmF0aW9uKV07XG59XG5cbi8qKlxuICogV2hldGhlciBhIHN0ZW5jaWwgc3RhdGUgaGFzIGFuIGVmZmVjdDogaXRzIHRlc3QgY2FuIGZhaWwgb3IgaXQgY2FuIGNoYW5nZSB0aGUgc3RvcmVkIHZhbHVlLlxuICogQGludGVybmFsXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfaXNTdGVuY2lsVXNlZChzdGVuY2lsOiBTdGVuY2lsU3RhdGUpOiBib29sZWFuIHtcbiAgcmV0dXJuIHN0ZW5jaWwgIT09IERFRkFVTFRfU1RFTkNJTCAmJiAhaXNTYW1lU3RlbmNpbChzdGVuY2lsLCBERUZBVUxUX1NURU5DSUwpO1xufVxuXG4vKipcbiAqIFdoZXRoZXIgdGhlIGRyYXdzIHdpdGggdGhpcyBzdGF0ZSBsZWF2ZSB0aGUgc2FtZSByZXN1bHQgd2hhdGV2ZXIgdGhlaXIgb3JkZXIgYW1vbmcgZWFjaCBvdGhlcjogdGhleSB3cml0ZSBkZXB0aCBhbmRcbiAqIGNvbXBhcmUgd2l0aCBgJ2xlc3MnYCBvciBgJ2xlc3MtZXF1YWwnYCwgc28gdGhlIG5lYXJlc3Qgc3VyZmFjZSB3aW5zLCBhbmQgdXNlIG5vIHN0ZW5jaWwgKGEgc3RlbmNpbCB0ZXN0IHJlYWRzIHdoYXRcbiAqIHRoZSBkcmF3cyBiZWZvcmUgd3JvdGUpLiBUaGUgcmVuZGVyZXIgbWF5IHJlb3JkZXIgdGhlc2UgZHJhd3MgKG11bHRpLWRyYXcgYmF0Y2hpbmcpIGFuZCBkcmF3IHRoZW0gZGVwdGgtb25seSBmaXJzdFxuICogKHRoZSBXZWJHUFUgZGVwdGggcHJlcGFzcyk7IHRoZSBvdGhlcnMga2VlcCB0aGVpciBvcmRlci4gVGhlIGNvbG9ycyBvZiBzdWNoIGRyYXdzIGRlcGVuZCBvbiB0aGVpciBvcmRlciBvbmx5IHdoZW5cbiAqIHRoZWlyIGNvbG9yIHdyaXRlIG1hc2tzIGRpZmZlciAoc2VlIHtAbGluayBfaXNDb2xvcldyaXRlTWFza0Z1bGx9KS5cbiAqIEBpbnRlcm5hbFxuICovXG5leHBvcnQgZnVuY3Rpb24gX2lzRHJhd09yZGVySW5kZXBlbmRlbnQocmVuZGVyU3RhdGU6IE1hdGVyaWFsUmVuZGVyU3RhdGUpOiBib29sZWFuIHtcbiAgcmV0dXJuIChcbiAgICByZW5kZXJTdGF0ZS5kZXB0aFdyaXRlICYmXG4gICAgKHJlbmRlclN0YXRlLmRlcHRoQ29tcGFyZSA9PT0gJ2xlc3MnIHx8IHJlbmRlclN0YXRlLmRlcHRoQ29tcGFyZSA9PT0gJ2xlc3MtZXF1YWwnKSAmJlxuICAgICFfaXNTdGVuY2lsVXNlZChyZW5kZXJTdGF0ZS5zdGVuY2lsKVxuICApO1xufVxuXG4vKipcbiAqIFdoZXRoZXIgdGhlIGRyYXdzIHdpdGggdGhpcyBzdGF0ZSB3cml0ZSBldmVyeSBjb2xvciBjaGFubmVsLiBBIG5lYXJlciBkcmF3IHRoYXQgd3JpdGVzIHNvbWUgY2hhbm5lbHMgb25seSBrZWVwcyB0aGVcbiAqIG90aGVyIGNoYW5uZWxzIG9mIGEgZmFydGhlciBkcmF3IHdoZW4gdGhlIGZhcnRoZXIgb25lIGlzIGRyYXduIGZpcnN0IChkcmF3biBhZnRlciwgaXQgZmFpbHMgdGhlIGRlcHRoIHRlc3QpLCBzb1xuICogYW1vbmcgZHJhd3Mgd2hvc2UgY29sb3Igd3JpdGUgbWFza3MgZGlmZmVyLCB0aGUgb3JkZXIgb2YgdGhvc2UgdGhhdCBkbyBub3Qgd3JpdGUgZXZlcnkgY2hhbm5lbCBtYXR0ZXJzLlxuICogQGludGVybmFsXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfaXNDb2xvcldyaXRlTWFza0Z1bGwocmVuZGVyU3RhdGU6IE1hdGVyaWFsUmVuZGVyU3RhdGUpOiBib29sZWFuIHtcbiAgY29uc3QgbWFzayA9IHJlbmRlclN0YXRlLmNvbG9yV3JpdGVNYXNrO1xuICByZXR1cm4gbWFza1swXSAmJiBtYXNrWzFdICYmIG1hc2tbMl0gJiYgbWFza1szXTtcbn1cblxuLyoqIFdoZXRoZXIgdHdvIGNvbG9yIHdyaXRlIG1hc2tzIHdyaXRlIHRoZSBzYW1lIGNoYW5uZWxzLiBAaW50ZXJuYWwgKi9cbmV4cG9ydCBmdW5jdGlvbiBfaXNTYW1lQ29sb3JXcml0ZU1hc2soYTogQ29sb3JXcml0ZU1hc2ssIGI6IENvbG9yV3JpdGVNYXNrKTogYm9vbGVhbiB7XG4gIHJldHVybiBhID09PSBiIHx8IChhWzBdID09PSBiWzBdICYmIGFbMV0gPT09IGJbMV0gJiYgYVsyXSA9PT0gYlsyXSAmJiBhWzNdID09PSBiWzNdKTtcbn1cblxuZnVuY3Rpb24gaXNTYW1lU3RlbmNpbChhOiBTdGVuY2lsU3RhdGUsIGI6IFN0ZW5jaWxTdGF0ZSk6IGJvb2xlYW4ge1xuICByZXR1cm4gKFxuICAgIGEuY29tcGFyZSA9PT0gYi5jb21wYXJlICYmXG4gICAgYS5wYXNzT3AgPT09IGIucGFzc09wICYmXG4gICAgYS5mYWlsT3AgPT09IGIuZmFpbE9wICYmXG4gICAgYS5kZXB0aEZhaWxPcCA9PT0gYi5kZXB0aEZhaWxPcCAmJlxuICAgIGEucmVhZE1hc2sgPT09IGIucmVhZE1hc2sgJiZcbiAgICBhLndyaXRlTWFzayA9PT0gYi53cml0ZU1hc2tcbiAgKTtcbn1cblxuZnVuY3Rpb24gY2hlY2tTdGVuY2lsU3RhdGUoY3VycmVudDogU3RlbmNpbFN0YXRlLCB2YWx1ZTogUGFydGlhbDxTdGVuY2lsU3RhdGU+KTogU3RlbmNpbFN0YXRlIHtcbiAgaWYgKHZhbHVlID09IG51bGwgfHwgdHlwZW9mIHZhbHVlICE9PSAnb2JqZWN0Jykge1xuICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYHJlbmRlclN0YXRlLnN0ZW5jaWwgbmVlZHMgeyAke1NURU5DSUxfRklFTERTLm1hcChmaWVsZCA9PiBgJHtmaWVsZH0/YCkuam9pbignLCAnKX0gfS5gKTtcbiAgfVxuICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyh2YWx1ZSkpIHtcbiAgICBpZiAoIVNURU5DSUxfRklFTERTLmluY2x1ZGVzKGtleSBhcyBrZXlvZiBTdGVuY2lsU3RhdGUpKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGByZW5kZXJTdGF0ZS5zdGVuY2lsIGhhcyBubyBmaWVsZCAnJHtrZXl9JyAoJHtTVEVOQ0lMX0ZJRUxEUy5qb2luKCcsICcpfSkuYCk7XG4gICAgfVxuICB9XG4gIC8vIE9ubHkgYW4gb21pdHRlZCAodW5kZWZpbmVkKSBmaWVsZCBrZWVwcyBpdHMgdmFsdWU6IG51bGwgaXMgcmVqZWN0ZWQgbGlrZSBhbnkgb3RoZXIgaW52YWxpZCB2YWx1ZS5cbiAgY29uc3QgcGljayA9IDxLIGV4dGVuZHMga2V5b2YgU3RlbmNpbFN0YXRlPihmaWVsZDogSyk6IFN0ZW5jaWxTdGF0ZVtLXSA9PlxuICAgIHZhbHVlW2ZpZWxkXSA9PT0gdW5kZWZpbmVkID8gY3VycmVudFtmaWVsZF0gOiAodmFsdWVbZmllbGRdIGFzIFN0ZW5jaWxTdGF0ZVtLXSk7XG4gIGNvbnN0IGNvbXBhcmUgPSBwaWNrKCdjb21wYXJlJyk7XG4gIGlmICghREVQVEhfQ09NUEFSRVMuaW5jbHVkZXMoY29tcGFyZSkpIHtcbiAgICB0aHJvdyBuZXcgVHlwZUVycm9yKFxuICAgICAgYHJlbmRlclN0YXRlLnN0ZW5jaWwuY29tcGFyZSBtdXN0IGJlIG9uZSBvZiAke0RFUFRIX0NPTVBBUkVTLm1hcChuYW1lID0+IGAnJHtuYW1lfSdgKS5qb2luKCcsICcpfSwgYnV0ICcke2NvbXBhcmV9JyB3YXMgZ2l2ZW4uYFxuICAgICk7XG4gIH1cbiAgY29uc3QgcGFzc09wID0gcGljaygncGFzc09wJyk7XG4gIGNvbnN0IGZhaWxPcCA9IHBpY2soJ2ZhaWxPcCcpO1xuICBjb25zdCBkZXB0aEZhaWxPcCA9IHBpY2soJ2RlcHRoRmFpbE9wJyk7XG4gIGZvciAoY29uc3QgW2ZpZWxkLCBvcGVyYXRpb25dIG9mIFtcbiAgICBbJ3Bhc3NPcCcsIHBhc3NPcF0sXG4gICAgWydmYWlsT3AnLCBmYWlsT3BdLFxuICAgIFsnZGVwdGhGYWlsT3AnLCBkZXB0aEZhaWxPcF0sXG4gIF0gYXMgY29uc3QpIHtcbiAgICBpZiAoIVNURU5DSUxfT1BFUkFUSU9OUy5pbmNsdWRlcyhvcGVyYXRpb24pKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKFxuICAgICAgICBgcmVuZGVyU3RhdGUuc3RlbmNpbC4ke2ZpZWxkfSBtdXN0IGJlIG9uZSBvZiAke1NURU5DSUxfT1BFUkFUSU9OUy5tYXAobmFtZSA9PiBgJyR7bmFtZX0nYCkuam9pbignLCAnKX0sIGJ1dCAnJHtvcGVyYXRpb259JyB3YXMgZ2l2ZW4uYFxuICAgICAgKTtcbiAgICB9XG4gIH1cbiAgY29uc3QgcmVhZE1hc2sgPSBwaWNrKCdyZWFkTWFzaycpO1xuICBjb25zdCB3cml0ZU1hc2sgPSBwaWNrKCd3cml0ZU1hc2snKTtcbiAgZm9yIChjb25zdCBbZmllbGQsIG1hc2tdIG9mIFtcbiAgICBbJ3JlYWRNYXNrJywgcmVhZE1hc2tdLFxuICAgIFsnd3JpdGVNYXNrJywgd3JpdGVNYXNrXSxcbiAgXSBhcyBjb25zdCkge1xuICAgIGlmICghTnVtYmVyLmlzSW50ZWdlcihtYXNrKSB8fCBtYXNrIDwgMCB8fCBtYXNrID4gMHhmZikge1xuICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgcmVuZGVyU3RhdGUuc3RlbmNpbC4ke2ZpZWxkfSBtdXN0IGJlIGFuIGludGVnZXIgZnJvbSAwIHRvIDI1NSwgYnV0ICR7bWFza30gd2FzIGdpdmVuLmApO1xuICAgIH1cbiAgfVxuICByZXR1cm4gT2JqZWN0LmZyZWV6ZSh7IGNvbXBhcmUsIHBhc3NPcCwgZmFpbE9wLCBkZXB0aEZhaWxPcCwgcmVhZE1hc2ssIHdyaXRlTWFzayB9KTtcbn1cblxuLyoqXG4gKiBUaGUgaWRzIG9mIHRoZSBzdGVuY2lsIHN0YXRlcyAoYE1hdGVyaWFsLl9zdGVuY2lsS2V5SWRgKTogYSBzdGF0ZSBoYXMgMjggYml0cywgd2hpY2ggZG8gbm90IGZpdCBuZXh0IHRvIHRoZSBvdGhlcnMgaW5cbiAqIHRoZSBudW1lcmljIHJlbmRlciBzdGF0ZSBrZXkgYmVsb3cgMl41Mywgc28gdGhlIHN0ZW5jaWwgaGFzIGEga2V5IG9mIGl0cyBvd24uIFRoZSBkZWZhdWx0IHN0YXRlIGlzIDAuIElkcyBhcmUgbmV2ZXJcbiAqIHJldXNlZC5cbiAqL1xuY29uc3Qgc3RlbmNpbEtleUlkcyA9IG5ldyBNYXA8c3RyaW5nLCBudW1iZXI+KCk7XG5cbmZ1bmN0aW9uIGdldFN0ZW5jaWxLZXlJZChzdGVuY2lsOiBTdGVuY2lsU3RhdGUpOiBudW1iZXIge1xuICBpZiAoIV9pc1N0ZW5jaWxVc2VkKHN0ZW5jaWwpKSB7XG4gICAgcmV0dXJuIDA7XG4gIH1cbiAgY29uc3Qga2V5ID0gYCR7c3RlbmNpbC5jb21wYXJlfXwke3N0ZW5jaWwucGFzc09wfXwke3N0ZW5jaWwuZmFpbE9wfXwke3N0ZW5jaWwuZGVwdGhGYWlsT3B9fCR7c3RlbmNpbC5yZWFkTWFza318JHtzdGVuY2lsLndyaXRlTWFza31gO1xuICBsZXQgaWQgPSBzdGVuY2lsS2V5SWRzLmdldChrZXkpO1xuICBpZiAoaWQgPT09IHVuZGVmaW5lZCkge1xuICAgIGlkID0gc3RlbmNpbEtleUlkcy5zaXplICsgMTtcbiAgICBzdGVuY2lsS2V5SWRzLnNldChrZXksIGlkKTtcbiAgfVxuICByZXR1cm4gaWQ7XG59XG5cbi8qKiBQcmVtdWx0aXBsaWVkIGFscGhhLCBhcyB0aGUgUmhvZG9uaXRlIHNoYWRlcnMgb3V0cHV0IGl0LiAqL1xuY29uc3QgREVGQVVMVF9CTEVORDogQmxlbmRDb21wb25lbnQgPSBPYmplY3QuZnJlZXplKHtcbiAgc3JjRmFjdG9yOiBCbGVuZC5PbmUsXG4gIGRzdEZhY3RvcjogQmxlbmQuT25lTWludXNTcmNBbHBoYSxcbiAgb3BlcmF0aW9uOiBCbGVuZC5FcXVhdGlvbkZ1bmNBZGQsXG59KTtcbmNvbnN0IEFMTF9DSEFOTkVMUzogQ29sb3JXcml0ZU1hc2sgPSBPYmplY3QuZnJlZXplKFt0cnVlLCB0cnVlLCB0cnVlLCB0cnVlXSBhcyBjb25zdCk7XG5cbi8qKiBUaGUgcmVjZWl2ZXIgb2YgdGhlIGNoYW5nZXMgb2YgYSB7QGxpbmsgTWF0ZXJpYWxSZW5kZXJTdGF0ZX0gKHRoZSBtYXRlcmlhbCkuICovXG5pbnRlcmZhY2UgUmVuZGVyU3RhdGVPd25lciB7XG4gIF9vblJlbmRlclN0YXRlQ2hhbmdlZCgpOiB2b2lkO1xufVxuXG5mdW5jdGlvbiBjaGVja0JsZW5kQ29tcG9uZW50KG5hbWU6IHN0cmluZywgY3VycmVudDogQmxlbmRDb21wb25lbnQsIHZhbHVlOiBQYXJ0aWFsPEJsZW5kQ29tcG9uZW50Pik6IEJsZW5kQ29tcG9uZW50IHtcbiAgaWYgKHZhbHVlID09IG51bGwgfHwgdHlwZW9mIHZhbHVlICE9PSAnb2JqZWN0Jykge1xuICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYHJlbmRlclN0YXRlLiR7bmFtZX0gbmVlZHMgeyBzcmNGYWN0b3I/LCBkc3RGYWN0b3I/LCBvcGVyYXRpb24/IH0uYCk7XG4gIH1cbiAgZm9yIChjb25zdCBrZXkgb2YgT2JqZWN0LmtleXModmFsdWUpKSB7XG4gICAgaWYgKGtleSAhPT0gJ3NyY0ZhY3RvcicgJiYga2V5ICE9PSAnZHN0RmFjdG9yJyAmJiBrZXkgIT09ICdvcGVyYXRpb24nKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGByZW5kZXJTdGF0ZS4ke25hbWV9IGhhcyBubyBmaWVsZCAnJHtrZXl9JyAoc3JjRmFjdG9yLCBkc3RGYWN0b3IsIG9wZXJhdGlvbikuYCk7XG4gICAgfVxuICB9XG4gIC8vIE9ubHkgYW4gb21pdHRlZCAodW5kZWZpbmVkKSBmaWVsZCBrZWVwcyBpdHMgdmFsdWU6IG51bGwgaXMgcmVqZWN0ZWQgbGlrZSBhbnkgb3RoZXIgaW52YWxpZCB2YWx1ZS5cbiAgY29uc3Qgb3BlcmF0aW9uID0gdmFsdWUub3BlcmF0aW9uID09PSB1bmRlZmluZWQgPyBjdXJyZW50Lm9wZXJhdGlvbiA6IHZhbHVlLm9wZXJhdGlvbjtcbiAgaWYgKCFCTEVORF9PUEVSQVRJT05TLmluY2x1ZGVzKG9wZXJhdGlvbikpIHtcbiAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGByZW5kZXJTdGF0ZS4ke25hbWV9Lm9wZXJhdGlvbiBtdXN0IGJlIEJsZW5kLkVxdWF0aW9uRnVuY0FkZCwgQmxlbmQuTWluIG9yIEJsZW5kLk1heC5gKTtcbiAgfVxuICBsZXQgc3JjRmFjdG9yID0gdmFsdWUuc3JjRmFjdG9yID09PSB1bmRlZmluZWQgPyBjdXJyZW50LnNyY0ZhY3RvciA6IHZhbHVlLnNyY0ZhY3RvcjtcbiAgbGV0IGRzdEZhY3RvciA9IHZhbHVlLmRzdEZhY3RvciA9PT0gdW5kZWZpbmVkID8gY3VycmVudC5kc3RGYWN0b3IgOiB2YWx1ZS5kc3RGYWN0b3I7XG4gIGZvciAoY29uc3QgZmFjdG9yIG9mIFtzcmNGYWN0b3IsIGRzdEZhY3Rvcl0pIHtcbiAgICBpZiAoIUJMRU5EX0ZBQ1RPUlMuaW5jbHVkZXMoZmFjdG9yKSkge1xuICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihcbiAgICAgICAgYHJlbmRlclN0YXRlLiR7bmFtZX0gZmFjdG9ycyBtdXN0IGJlIEJsZW5kLlplcm8sIEJsZW5kLk9uZSwgQmxlbmQuU3JjQWxwaGEgb3IgQmxlbmQuT25lTWludXNTcmNBbHBoYS5gXG4gICAgICApO1xuICAgIH1cbiAgfVxuICBpZiAob3BlcmF0aW9uID09PSBCbGVuZC5NaW4gfHwgb3BlcmF0aW9uID09PSBCbGVuZC5NYXgpIHtcbiAgICAvLyBXZWJHUFUgcmVxdWlyZXMgdGhlIGZhY3RvcnMgb2YgbWluIGFuZCBtYXggdG8gYmUgb25lIChodHRwczovL3d3dy53My5vcmcvVFIvd2ViZ3B1LyNmcmFnbWVudC1zdGF0ZSkuXG4gICAgc3JjRmFjdG9yID0gQmxlbmQuT25lO1xuICAgIGRzdEZhY3RvciA9IEJsZW5kLk9uZTtcbiAgfVxuICByZXR1cm4gT2JqZWN0LmZyZWV6ZSh7IHNyY0ZhY3RvciwgZHN0RmFjdG9yLCBvcGVyYXRpb24gfSk7XG59XG5cbi8qKlxuICogVGhlIGZpeGVkLWZ1bmN0aW9uIHN0YXRlIGEgbWF0ZXJpYWwgZHJhd3Mgd2l0aCAoYG1hdGVyaWFsLnJlbmRlclN0YXRlYCk6IGN1bGxpbmcsIGNvbG9yIHdyaXRlIG1hc2ssIGJsZW5kaW5nLFxuICogdGhlIGRlcHRoIHRlc3QgYW5kIGRlcHRoIHdyaXRlcywgdGhlIHN0ZW5jaWwsIGFuZCBhbHBoYSB0byBjb3ZlcmFnZS4gRXZlcnkgcHJvcGVydHkgaXMgYW4gYWNjZXNzb3I6IHNldHRpbmcgb25lIHVwZGF0ZXMgdGhlXG4gKiBtYXRlcmlhbCdzIHJlbmRlciBzdGF0ZSBrZXksIHdoaWNoIHRoZSByZW5kZXJlcnMgdXNlIHRvIGNhY2hlIHRoZWlyIHBpcGVsaW5lcywgc28gdGhlIHN0YXRlIGlzIGFsd2F5cyBpbiBzeW5jLlxuICpcbiAqIGBgYHRzXG4gKiBtYXRlcmlhbC5yZW5kZXJTdGF0ZS5jdWxsTW9kZSA9ICdub25lJzsgLy8gZG91YmxlIHNpZGVkXG4gKiBtYXRlcmlhbC5yZW5kZXJTdGF0ZS5jb2xvcldyaXRlTWFzayA9IFt0cnVlLCB0cnVlLCBmYWxzZSwgZmFsc2VdO1xuICogbWF0ZXJpYWwucmVuZGVyU3RhdGUuYmxlbmRDb2xvciA9IHsgc3JjRmFjdG9yOiBCbGVuZC5TcmNBbHBoYSwgZHN0RmFjdG9yOiBCbGVuZC5PbmVNaW51c1NyY0FscGhhIH07XG4gKiBtYXRlcmlhbC5yZW5kZXJTdGF0ZS5kZXB0aENvbXBhcmUgPSAnYWx3YXlzJzsgLy8gZHJhd24gb3ZlciBldmVyeXRoaW5nIChlLmcuIGEgZ2l6bW8pXG4gKiBtYXRlcmlhbC5yZW5kZXJTdGF0ZS5zdGVuY2lsID0geyBjb21wYXJlOiAnZXF1YWwnIH07IC8vIGRyYXduIHdoZXJlIHRoZSBzdGVuY2lsIGhvbGRzIHRoZSBwYXNzJ3MgcmVmZXJlbmNlXG4gKiBgYGBcbiAqXG4gKiBUaGUgYmxlbmQgc3RhdGUgYXBwbGllcyB0byBtYXRlcmlhbHMgd2hvc2UgYGFscGhhTW9kZWAgaXMgYEFscGhhTW9kZS5CbGVuZGAuIFRoZSByZW5kZXIgcGFzcyBoYXMgdGhlIGxhc3Qgd29yZCBvblxuICogZGVwdGg6IGEgcGFzcyB3aXRob3V0IHRoZSBkZXB0aCB0ZXN0IChgaXNEZXB0aFRlc3QgPSBmYWxzZWApIGRyYXdzIGV2ZXJ5IG1hdGVyaWFsIHdpdGggYCdhbHdheXMnYCBhbmQgbm8gZGVwdGhcbiAqIHdyaXRlcywgYW5kIGEgcGFzcyB3aXRoIGBkZXB0aFdyaXRlTWFzayA9IGZhbHNlYCB3cml0ZXMgbm8gZGVwdGguXG4gKi9cbmV4cG9ydCBjbGFzcyBNYXRlcmlhbFJlbmRlclN0YXRlIHtcbiAgcHJpdmF0ZSBfX293bmVyOiBSZW5kZXJTdGF0ZU93bmVyO1xuICBwcml2YXRlIF9fY3VsbE1vZGU6IEN1bGxNb2RlID0gJ2JhY2snO1xuICBwcml2YXRlIF9fZnJvbnRGYWNlOiBGcm9udEZhY2UgPSAnY2N3JztcbiAgcHJpdmF0ZSBfX2NvbG9yV3JpdGVNYXNrOiBDb2xvcldyaXRlTWFzayA9IEFMTF9DSEFOTkVMUztcbiAgcHJpdmF0ZSBfX2JsZW5kQ29sb3I6IEJsZW5kQ29tcG9uZW50ID0gREVGQVVMVF9CTEVORDtcbiAgcHJpdmF0ZSBfX2JsZW5kQWxwaGE6IEJsZW5kQ29tcG9uZW50ID0gREVGQVVMVF9CTEVORDtcbiAgcHJpdmF0ZSBfX2RlcHRoQ29tcGFyZTogRGVwdGhDb21wYXJlID0gJ2xlc3MnO1xuICBwcml2YXRlIF9fZGVwdGhXcml0ZSA9IHRydWU7XG4gIHByaXZhdGUgX19kZXB0aFdyaXRlV2hlbkJsZW5kID0gZmFsc2U7XG4gIHByaXZhdGUgX19hbHBoYVRvQ292ZXJhZ2UgPSBmYWxzZTtcbiAgcHJpdmF0ZSBfX3N0ZW5jaWw6IFN0ZW5jaWxTdGF0ZSA9IERFRkFVTFRfU1RFTkNJTDtcbiAgcHJpdmF0ZSBfX3N0ZW5jaWxLZXlJZCA9IDA7XG5cbiAgLyoqIEBpbnRlcm5hbCBDcmVhdGVkIGJ5IHRoZSBtYXRlcmlhbCAqL1xuICBjb25zdHJ1Y3Rvcihvd25lcjogUmVuZGVyU3RhdGVPd25lcikge1xuICAgIHRoaXMuX19vd25lciA9IG93bmVyO1xuICB9XG5cbiAgLyoqIFdoaWNoIGZhY2VzIGFyZSBjdWxsZWQuIERlZmF1bHRzIHRvIGAnYmFjaydgLiAqL1xuICBnZXQgY3VsbE1vZGUoKTogQ3VsbE1vZGUge1xuICAgIHJldHVybiB0aGlzLl9fY3VsbE1vZGU7XG4gIH1cblxuICBzZXQgY3VsbE1vZGUodmFsdWU6IEN1bGxNb2RlKSB7XG4gICAgaWYgKCFDVUxMX01PREVTLmluY2x1ZGVzKHZhbHVlKSkge1xuICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgcmVuZGVyU3RhdGUuY3VsbE1vZGUgbXVzdCBiZSAnYmFjaycsICdmcm9udCcgb3IgJ25vbmUnLCBidXQgJyR7dmFsdWV9JyB3YXMgZ2l2ZW4uYCk7XG4gICAgfVxuICAgIGlmICh2YWx1ZSAhPT0gdGhpcy5fX2N1bGxNb2RlKSB7XG4gICAgICB0aGlzLl9fY3VsbE1vZGUgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19vd25lci5fb25SZW5kZXJTdGF0ZUNoYW5nZWQoKTtcbiAgICB9XG4gIH1cblxuICAvKiogVGhlIHdpbmRpbmcgb2YgdGhlIGZyb250IGZhY2VzLiBEZWZhdWx0cyB0byBgJ2NjdydgLiAqL1xuICBnZXQgZnJvbnRGYWNlKCk6IEZyb250RmFjZSB7XG4gICAgcmV0dXJuIHRoaXMuX19mcm9udEZhY2U7XG4gIH1cblxuICBzZXQgZnJvbnRGYWNlKHZhbHVlOiBGcm9udEZhY2UpIHtcbiAgICBpZiAodmFsdWUgIT09ICdjY3cnICYmIHZhbHVlICE9PSAnY3cnKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGByZW5kZXJTdGF0ZS5mcm9udEZhY2UgbXVzdCBiZSAnY2N3JyBvciAnY3cnLCBidXQgJyR7dmFsdWV9JyB3YXMgZ2l2ZW4uYCk7XG4gICAgfVxuICAgIGlmICh2YWx1ZSAhPT0gdGhpcy5fX2Zyb250RmFjZSkge1xuICAgICAgdGhpcy5fX2Zyb250RmFjZSA9IHZhbHVlO1xuICAgICAgdGhpcy5fX293bmVyLl9vblJlbmRlclN0YXRlQ2hhbmdlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBXaGljaCBjb2xvciBjaGFubmVscyAoUiwgRywgQiwgQSkgYXJlIHdyaXR0ZW4uIERlZmF1bHRzIHRvIGFsbCBmb3VyLiBUaGUgcmV0dXJuZWQgYXJyYXkgaXMgZnJvemVuLiAqL1xuICBnZXQgY29sb3JXcml0ZU1hc2soKTogQ29sb3JXcml0ZU1hc2sge1xuICAgIHJldHVybiB0aGlzLl9fY29sb3JXcml0ZU1hc2s7XG4gIH1cblxuICBzZXQgY29sb3JXcml0ZU1hc2sodmFsdWU6IENvbG9yV3JpdGVNYXNrKSB7XG4gICAgLy8gRXZlcnkgaW5kZXggaXMgcmVhZCwgc28gdGhhdCBhIGhvbGUgb2YgYSBzcGFyc2UgYXJyYXkgKHdoaWNoIGBzb21lYCBza2lwcykgaXMgcmVqZWN0ZWQgdG9vLlxuICAgIGlmICghQXJyYXkuaXNBcnJheSh2YWx1ZSkgfHwgdmFsdWUubGVuZ3RoICE9PSA0IHx8IFswLCAxLCAyLCAzXS5zb21lKGkgPT4gdHlwZW9mIHZhbHVlW2ldICE9PSAnYm9vbGVhbicpKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdyZW5kZXJTdGF0ZS5jb2xvcldyaXRlTWFzayBuZWVkcyBmb3VyIGJvb2xlYW5zIChSLCBHLCBCLCBBKS4nKTtcbiAgICB9XG4gICAgY29uc3QgbWFzayA9IHRoaXMuX19jb2xvcldyaXRlTWFzaztcbiAgICBpZiAodmFsdWVbMF0gIT09IG1hc2tbMF0gfHwgdmFsdWVbMV0gIT09IG1hc2tbMV0gfHwgdmFsdWVbMl0gIT09IG1hc2tbMl0gfHwgdmFsdWVbM10gIT09IG1hc2tbM10pIHtcbiAgICAgIHRoaXMuX19jb2xvcldyaXRlTWFzayA9IE9iamVjdC5mcmVlemUoW3ZhbHVlWzBdLCB2YWx1ZVsxXSwgdmFsdWVbMl0sIHZhbHVlWzNdXSBhcyBjb25zdCk7XG4gICAgICB0aGlzLl9fb3duZXIuX29uUmVuZGVyU3RhdGVDaGFuZ2VkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBibGVuZGluZyBvZiB0aGUgY29sb3IgY2hhbm5lbHMuIFNldHRpbmcgaXQgdGFrZXMgdGhlIGZpZWxkcyB0byBjaGFuZ2UgKG9taXR0ZWQgb25lcyBhcmUga2VwdCkuIERlZmF1bHRzIHRvXG4gICAqIHByZW11bHRpcGxpZWQgYWxwaGE6IGB7IHNyY0ZhY3RvcjogQmxlbmQuT25lLCBkc3RGYWN0b3I6IEJsZW5kLk9uZU1pbnVzU3JjQWxwaGEsIG9wZXJhdGlvbjogQmxlbmQuRXF1YXRpb25GdW5jQWRkIH1gLlxuICAgKi9cbiAgZ2V0IGJsZW5kQ29sb3IoKTogQmxlbmRDb21wb25lbnQge1xuICAgIHJldHVybiB0aGlzLl9fYmxlbmRDb2xvcjtcbiAgfVxuXG4gIHNldCBibGVuZENvbG9yKHZhbHVlOiBQYXJ0aWFsPEJsZW5kQ29tcG9uZW50Pikge1xuICAgIGNvbnN0IGJsZW5kID0gY2hlY2tCbGVuZENvbXBvbmVudCgnYmxlbmRDb2xvcicsIHRoaXMuX19ibGVuZENvbG9yLCB2YWx1ZSk7XG4gICAgaWYgKCFpc1NhbWVCbGVuZChibGVuZCwgdGhpcy5fX2JsZW5kQ29sb3IpKSB7XG4gICAgICB0aGlzLl9fYmxlbmRDb2xvciA9IGJsZW5kO1xuICAgICAgdGhpcy5fX293bmVyLl9vblJlbmRlclN0YXRlQ2hhbmdlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBUaGUgYmxlbmRpbmcgb2YgdGhlIGFscGhhIGNoYW5uZWwsIGxpa2Uge0BsaW5rIGJsZW5kQ29sb3J9LiAqL1xuICBnZXQgYmxlbmRBbHBoYSgpOiBCbGVuZENvbXBvbmVudCB7XG4gICAgcmV0dXJuIHRoaXMuX19ibGVuZEFscGhhO1xuICB9XG5cbiAgc2V0IGJsZW5kQWxwaGEodmFsdWU6IFBhcnRpYWw8QmxlbmRDb21wb25lbnQ+KSB7XG4gICAgY29uc3QgYmxlbmQgPSBjaGVja0JsZW5kQ29tcG9uZW50KCdibGVuZEFscGhhJywgdGhpcy5fX2JsZW5kQWxwaGEsIHZhbHVlKTtcbiAgICBpZiAoIWlzU2FtZUJsZW5kKGJsZW5kLCB0aGlzLl9fYmxlbmRBbHBoYSkpIHtcbiAgICAgIHRoaXMuX19ibGVuZEFscGhhID0gYmxlbmQ7XG4gICAgICB0aGlzLl9fb3duZXIuX29uUmVuZGVyU3RhdGVDaGFuZ2VkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqIEhvdyBhIGZyYWdtZW50J3MgZGVwdGggaXMgY29tcGFyZWQgd2l0aCB0aGUgc3RvcmVkIGRlcHRoLiBEZWZhdWx0cyB0byBgJ2xlc3MnYC4gKi9cbiAgZ2V0IGRlcHRoQ29tcGFyZSgpOiBEZXB0aENvbXBhcmUge1xuICAgIHJldHVybiB0aGlzLl9fZGVwdGhDb21wYXJlO1xuICB9XG5cbiAgc2V0IGRlcHRoQ29tcGFyZSh2YWx1ZTogRGVwdGhDb21wYXJlKSB7XG4gICAgaWYgKCFERVBUSF9DT01QQVJFUy5pbmNsdWRlcyh2YWx1ZSkpIHtcbiAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoXG4gICAgICAgIGByZW5kZXJTdGF0ZS5kZXB0aENvbXBhcmUgbXVzdCBiZSBvbmUgb2YgJHtERVBUSF9DT01QQVJFUy5tYXAobmFtZSA9PiBgJyR7bmFtZX0nYCkuam9pbignLCAnKX0sIGJ1dCAnJHt2YWx1ZX0nIHdhcyBnaXZlbi5gXG4gICAgICApO1xuICAgIH1cbiAgICBpZiAodmFsdWUgIT09IHRoaXMuX19kZXB0aENvbXBhcmUpIHtcbiAgICAgIHRoaXMuX19kZXB0aENvbXBhcmUgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19vd25lci5fb25SZW5kZXJTdGF0ZUNoYW5nZWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciB0aGUgbWF0ZXJpYWwgd3JpdGVzIGRlcHRoLiBEZWZhdWx0cyB0byB0cnVlLiBBIGJsZW5kZWQgbWF0ZXJpYWwgd3JpdGVzIGRlcHRoIG9ubHkgd2hlblxuICAgKiB7QGxpbmsgZGVwdGhXcml0ZVdoZW5CbGVuZH0gaXMgdHJ1ZSBhcyB3ZWxsLlxuICAgKi9cbiAgZ2V0IGRlcHRoV3JpdGUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19kZXB0aFdyaXRlO1xuICB9XG5cbiAgc2V0IGRlcHRoV3JpdGUodmFsdWU6IGJvb2xlYW4pIHtcbiAgICBpZiAodHlwZW9mIHZhbHVlICE9PSAnYm9vbGVhbicpIHtcbiAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ3JlbmRlclN0YXRlLmRlcHRoV3JpdGUgbmVlZHMgYSBib29sZWFuLicpO1xuICAgIH1cbiAgICBpZiAodmFsdWUgIT09IHRoaXMuX19kZXB0aFdyaXRlKSB7XG4gICAgICB0aGlzLl9fZGVwdGhXcml0ZSA9IHZhbHVlO1xuICAgICAgdGhpcy5fX293bmVyLl9vblJlbmRlclN0YXRlQ2hhbmdlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBXaGV0aGVyIGEgYmxlbmRlZCBtYXRlcmlhbCB3cml0ZXMgZGVwdGggKGl0IGlzIHRoZW4gZHJhd24gaW4gdGhlIGJsZW5kIHF1ZXVlIHdpdGggZGVwdGggd3JpdGVzKS4gRGVmYXVsdHMgdG8gZmFsc2UuICovXG4gIGdldCBkZXB0aFdyaXRlV2hlbkJsZW5kKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLl9fZGVwdGhXcml0ZVdoZW5CbGVuZDtcbiAgfVxuXG4gIHNldCBkZXB0aFdyaXRlV2hlbkJsZW5kKHZhbHVlOiBib29sZWFuKSB7XG4gICAgaWYgKHR5cGVvZiB2YWx1ZSAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdyZW5kZXJTdGF0ZS5kZXB0aFdyaXRlV2hlbkJsZW5kIG5lZWRzIGEgYm9vbGVhbi4nKTtcbiAgICB9XG4gICAgaWYgKHZhbHVlICE9PSB0aGlzLl9fZGVwdGhXcml0ZVdoZW5CbGVuZCkge1xuICAgICAgdGhpcy5fX2RlcHRoV3JpdGVXaGVuQmxlbmQgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19vd25lci5fb25SZW5kZXJTdGF0ZUNoYW5nZWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogV2hldGhlciBhbHBoYSB0byBjb3ZlcmFnZSBpcyBlbmFibGVkLiBEZWZhdWx0cyB0byBmYWxzZS4gVGhlIG91dHB1dCBhbHBoYSBtdXN0IG5vdCBiZSBmaXhlZDogc29tZSBzaGFkZXJzIHNldCBpdCB0b1xuICAgKiAxIG91dHNpZGUgdGhlIGJsZW5kIG1vZGUsIGFuZCBhIGJsZW5kZWQgbWF0ZXJpYWwgd2l0aCBhbHBoYSB0byBjb3ZlcmFnZSBtYXkgZHJhdyBpbmNvcnJlY3RseS5cbiAgICovXG4gIGdldCBhbHBoYVRvQ292ZXJhZ2UoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX19hbHBoYVRvQ292ZXJhZ2U7XG4gIH1cblxuICBzZXQgYWxwaGFUb0NvdmVyYWdlKHZhbHVlOiBib29sZWFuKSB7XG4gICAgaWYgKHR5cGVvZiB2YWx1ZSAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdyZW5kZXJTdGF0ZS5hbHBoYVRvQ292ZXJhZ2UgbmVlZHMgYSBib29sZWFuLicpO1xuICAgIH1cbiAgICBpZiAodmFsdWUgIT09IHRoaXMuX19hbHBoYVRvQ292ZXJhZ2UpIHtcbiAgICAgIHRoaXMuX19hbHBoYVRvQ292ZXJhZ2UgPSB2YWx1ZTtcbiAgICAgIHRoaXMuX19vd25lci5fb25SZW5kZXJTdGF0ZUNoYW5nZWQoKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVGhlIHN0ZW5jaWwgdGVzdCBhbmQgdGhlIG9wZXJhdGlvbnMgb24gdGhlIHN0b3JlZCB2YWx1ZSwgdGhlIHNhbWUgZm9yIGZyb250IGFuZCBiYWNrIGZhY2VzLiBTZXR0aW5nIGl0IHRha2VzIHRoZVxuICAgKiBmaWVsZHMgdG8gY2hhbmdlIChvbWl0dGVkIG9uZXMgYXJlIGtlcHQpLiBEZWZhdWx0cyB0byBhIHRlc3QgdGhhdCBhbHdheXMgcGFzc2VzIGFuZCB3cml0ZXMgbm90aGluZzpcbiAgICogYHsgY29tcGFyZTogJ2Fsd2F5cycsIHBhc3NPcDogJ2tlZXAnLCBmYWlsT3A6ICdrZWVwJywgZGVwdGhGYWlsT3A6ICdrZWVwJywgcmVhZE1hc2s6IDI1NSwgd3JpdGVNYXNrOiAyNTUgfWAuXG4gICAqIFRoZSByZWZlcmVuY2UgdmFsdWUgaXMgdGhlIHJlbmRlciBwYXNzJ3MgKGBSZW5kZXJQYXNzLnN0ZW5jaWxSZWZlcmVuY2VgKS5cbiAgICpcbiAgICogVGhlIHN0ZW5jaWwgaGFzIGFuIGVmZmVjdCBvbmx5IG9uIGEgdGFyZ2V0IHdpdGggYSBzdGVuY2lsIGJ1ZmZlcjogYSBmcmFtZWJ1ZmZlciB3aG9zZSBkZXB0aCBhdHRhY2htZW50IGhhcyBhXG4gICAqIHN0ZW5jaWwgZm9ybWF0LCBvciB0aGUgY2FudmFzIG9mIGFuIGVuZ2luZSBjcmVhdGVkIHdpdGggYEVuZ2luZS5pbml0KHsgc3RlbmNpbDogdHJ1ZSB9KWAuIEVsc2V3aGVyZSB0aGUgbWF0ZXJpYWxcbiAgICogZHJhd3MgYXMgaWYgaXRzIHN0ZW5jaWwgdGVzdCBwYXNzZWQuIEEgbWF0ZXJpYWwgdGhhdCB1c2VzIHRoZSBzdGVuY2lsIGlzIGRyYXduIGluIGl0cyBzb3J0ZWQgb3JkZXIgKGl0IGlzIG5vdFxuICAgKiByZW9yZGVyZWQgZm9yIGJhdGNoaW5nIG5vciBkcmF3biBpbiB0aGUgV2ViR1BVIGRlcHRoIHByZXBhc3MpOiBhIHN0ZW5jaWwgdGVzdCByZWFkcyB3aGF0IHRoZSBkcmF3cyBiZWZvcmUgd3JvdGUuXG4gICAqXG4gICAqIGBgYHRzXG4gICAqIG1hc2sucmVuZGVyU3RhdGUuc3RlbmNpbCA9IHsgcGFzc09wOiAncmVwbGFjZScgfTsgICAgICAgIC8vIHdyaXRlcyB0aGUgcmVmZXJlbmNlIHdoZXJlIGl0IGlzIGRyYXduXG4gICAqIG1hc2tlZC5yZW5kZXJTdGF0ZS5zdGVuY2lsID0geyBjb21wYXJlOiAnZXF1YWwnIH07ICAgICAgIC8vIGRyYXduIG9ubHkgdGhlcmVcbiAgICogYGBgXG4gICAqL1xuICBnZXQgc3RlbmNpbCgpOiBTdGVuY2lsU3RhdGUge1xuICAgIHJldHVybiB0aGlzLl9fc3RlbmNpbDtcbiAgfVxuXG4gIHNldCBzdGVuY2lsKHZhbHVlOiBQYXJ0aWFsPFN0ZW5jaWxTdGF0ZT4pIHtcbiAgICBjb25zdCBzdGVuY2lsID0gY2hlY2tTdGVuY2lsU3RhdGUodGhpcy5fX3N0ZW5jaWwsIHZhbHVlKTtcbiAgICBpZiAoIWlzU2FtZVN0ZW5jaWwoc3RlbmNpbCwgdGhpcy5fX3N0ZW5jaWwpKSB7XG4gICAgICB0aGlzLl9fc3RlbmNpbCA9IF9pc1N0ZW5jaWxVc2VkKHN0ZW5jaWwpID8gc3RlbmNpbCA6IERFRkFVTFRfU1RFTkNJTDtcbiAgICAgIHRoaXMuX19zdGVuY2lsS2V5SWQgPSBnZXRTdGVuY2lsS2V5SWQoc3RlbmNpbCk7XG4gICAgICB0aGlzLl9fb3duZXIuX29uUmVuZGVyU3RhdGVDaGFuZ2VkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBpZCBvZiB0aGUgc3RlbmNpbCBzdGF0ZSBpbiB0aGUgbWF0ZXJpYWwncyByZW5kZXIgc3RhdGUga2V5ICgwIGZvciB0aGUgZGVmYXVsdCBzdGF0ZSkuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgZ2V0IF9zdGVuY2lsS2V5SWQoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3N0ZW5jaWxLZXlJZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBQYWNrcyB0aGUgc3RhdGUgaW50byB0aGUgbG93IHtAbGluayBSRU5ERVJfU1RBVEVfS0VZX0JJVFN9IGJpdHMgb2YgdGhlIG1hdGVyaWFsJ3MgcmVuZGVyIHN0YXRlIGtleS5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcGFjaygpOiBudW1iZXIge1xuICAgIHJldHVybiBwYWNrUmVuZGVyU3RhdGUoXG4gICAgICB0aGlzLl9fY3VsbE1vZGUsXG4gICAgICB0aGlzLl9fZnJvbnRGYWNlLFxuICAgICAgdGhpcy5fX2NvbG9yV3JpdGVNYXNrLFxuICAgICAgdGhpcy5fX2JsZW5kQ29sb3IsXG4gICAgICB0aGlzLl9fYmxlbmRBbHBoYSxcbiAgICAgIHRoaXMuX19kZXB0aFdyaXRlV2hlbkJsZW5kLFxuICAgICAgdGhpcy5fX2FscGhhVG9Db3ZlcmFnZSxcbiAgICAgIHRoaXMuX19kZXB0aENvbXBhcmUsXG4gICAgICB0aGlzLl9fZGVwdGhXcml0ZVxuICAgICk7XG4gIH1cbn1cblxuZnVuY3Rpb24gaXNTYW1lQmxlbmQoYTogQmxlbmRDb21wb25lbnQsIGI6IEJsZW5kQ29tcG9uZW50KTogYm9vbGVhbiB7XG4gIHJldHVybiBhLnNyY0ZhY3RvciA9PT0gYi5zcmNGYWN0b3IgJiYgYS5kc3RGYWN0b3IgPT09IGIuZHN0RmFjdG9yICYmIGEub3BlcmF0aW9uID09PSBiLm9wZXJhdGlvbjtcbn1cblxuZnVuY3Rpb24gcGFja0JsZW5kKGJsZW5kOiBCbGVuZENvbXBvbmVudCk6IG51bWJlciB7XG4gIHJldHVybiAoXG4gICAgQkxFTkRfVkFMVUVTLmluZGV4T2YoYmxlbmQuc3JjRmFjdG9yKSB8XG4gICAgKEJMRU5EX1ZBTFVFUy5pbmRleE9mKGJsZW5kLmRzdEZhY3RvcikgPDwgMykgfFxuICAgIChCTEVORF9WQUxVRVMuaW5kZXhPZihibGVuZC5vcGVyYXRpb24pIDw8IDYpXG4gICk7XG59XG5cbmZ1bmN0aW9uIHBhY2tSZW5kZXJTdGF0ZShcbiAgY3VsbE1vZGU6IEN1bGxNb2RlLFxuICBmcm9udEZhY2U6IEZyb250RmFjZSxcbiAgbWFzazogQ29sb3JXcml0ZU1hc2ssXG4gIGJsZW5kQ29sb3I6IEJsZW5kQ29tcG9uZW50LFxuICBibGVuZEFscGhhOiBCbGVuZENvbXBvbmVudCxcbiAgZGVwdGhXcml0ZVdoZW5CbGVuZDogYm9vbGVhbixcbiAgYWxwaGFUb0NvdmVyYWdlOiBib29sZWFuLFxuICBkZXB0aENvbXBhcmU6IERlcHRoQ29tcGFyZSxcbiAgZGVwdGhXcml0ZTogYm9vbGVhblxuKTogbnVtYmVyIHtcbiAgbGV0IGtleSA9IENVTExfTU9ERVMuaW5kZXhPZihjdWxsTW9kZSk7IC8vIDIgYml0c1xuICBrZXkgfD0gKGZyb250RmFjZSA9PT0gJ2N3JyA/IDEgOiAwKSA8PCAyO1xuICBrZXkgfD0gKChtYXNrWzBdID8gMSA6IDApIHwgKG1hc2tbMV0gPyAyIDogMCkgfCAobWFza1syXSA/IDQgOiAwKSB8IChtYXNrWzNdID8gOCA6IDApKSA8PCAzOyAvLyA0IGJpdHNcbiAga2V5IHw9IHBhY2tCbGVuZChibGVuZENvbG9yKSA8PCA3OyAvLyA5IGJpdHNcbiAga2V5IHw9IHBhY2tCbGVuZChibGVuZEFscGhhKSA8PCAxNjsgLy8gOSBiaXRzXG4gIGtleSB8PSAoZGVwdGhXcml0ZVdoZW5CbGVuZCA/IDEgOiAwKSA8PCAyNTtcbiAga2V5IHw9IChhbHBoYVRvQ292ZXJhZ2UgPyAxIDogMCkgPDwgMjY7XG4gIC8vIFRoZSBiaXRzIGZyb20gMjcgYXJlIGFkZGVkIGFyaXRobWV0aWNhbGx5OiBhIGtleSBnb2VzIGJleW9uZCB0aGUgMzIgYml0cyBvZiB0aGUgYml0d2lzZSBvcGVyYXRvcnMuXG4gIHJldHVybiBrZXkgKyBERVBUSF9DT01QQVJFUy5pbmRleE9mKGRlcHRoQ29tcGFyZSkgKiAyICoqIDI3ICsgKGRlcHRoV3JpdGUgPyAwIDogMSkgKiAyICoqIDMwOyAvLyAzICsgMSBiaXRzXG59XG5cbi8qKlxuICogVGhlIG51bWJlciBvZiBiaXRzIG9mIHRoZSBtYXRlcmlhbCdzIHJlbmRlciBzdGF0ZSBrZXkgdGhhdCB7QGxpbmsgTWF0ZXJpYWxSZW5kZXJTdGF0ZX0gcGFja3M7IHRoZSBtYXRlcmlhbCBhZGRzIGl0c1xuICogb3duIHN0YXRlIGFib3ZlIHRoZW0uXG4gKiBAaW50ZXJuYWxcbiAqL1xuZXhwb3J0IGNvbnN0IFJFTkRFUl9TVEFURV9LRVlfQklUUyA9IDMxO1xuXG5sZXQgZGVmYXVsdFJlbmRlclN0YXRlQml0czogbnVtYmVyIHwgdW5kZWZpbmVkO1xuXG4vKipcbiAqIFRoZSBwYWNrZWQgc3RhdGUgb2YgYSBtYXRlcmlhbCB0aGF0IGhhcyBub3QgY3JlYXRlZCBpdHMgcmVuZGVyIHN0YXRlICh0aGUgZGVmYXVsdHMpLlxuICogQGludGVybmFsXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfZ2V0RGVmYXVsdFJlbmRlclN0YXRlQml0cygpOiBudW1iZXIge1xuICBkZWZhdWx0UmVuZGVyU3RhdGVCaXRzID8/PSBwYWNrUmVuZGVyU3RhdGUoXG4gICAgJ2JhY2snLFxuICAgICdjY3cnLFxuICAgIEFMTF9DSEFOTkVMUyxcbiAgICBERUZBVUxUX0JMRU5ELFxuICAgIERFRkFVTFRfQkxFTkQsXG4gICAgZmFsc2UsXG4gICAgZmFsc2UsXG4gICAgJ2xlc3MnLFxuICAgIHRydWVcbiAgKTtcbiAgcmV0dXJuIGRlZmF1bHRSZW5kZXJTdGF0ZUJpdHM7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxhQUE2QjtBQXlFdEMsSUFBTSxlQUFxQztBQUFBLEVBQ3pDLE1BQU07QUFBQSxFQUNOLE1BQU07QUFBQSxFQUNOLE1BQU07QUFBQSxFQUNOLE1BQU07QUFBQSxFQUNOLE1BQU07QUFBQSxFQUNOLE1BQU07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Q3JDO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxJQUFJLGdCQUF3QjtBQUMxQixXQUFPLEtBQUtEO0FBQUEsRUFDZDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxRQUFnQjtBQUNkLFdBQU87QUFBQSxNQUNMLEtBQUtWO0FBQUEsTUFDTCxLQUFLQztBQUFBLE1BQ0wsS0FBS0M7QUFBQSxNQUNMLEtBQUtDO0FBQUEsTUFDTCxLQUFLQztBQUFBLE1BQ0wsS0FBS0c7QUFBQSxNQUNMLEtBQUtDO0FBQUEsTUFDTCxLQUFLSDtBQUFBLE1BQ0wsS0FBS0M7QUFBQSxJQUNQO0FBQUEsRUFDRjtBQUNGO0FBRUEsU0FBUyxZQUFZLEdBQW1CLEdBQTRCO0FBQ2xFLFNBQU8sRUFBRSxjQUFjLEVBQUUsYUFBYSxFQUFFLGNBQWMsRUFBRSxhQUFhLEVBQUUsY0FBYyxFQUFFO0FBQ3pGO0FBRUEsU0FBUyxVQUFVLE9BQStCO0FBQ2hELFNBQ0UsYUFBYSxRQUFRLE1BQU0sU0FBUyxJQUNuQyxhQUFhLFFBQVEsTUFBTSxTQUFTLEtBQUssSUFDekMsYUFBYSxRQUFRLE1BQU0sU0FBUyxLQUFLO0FBRTlDO0FBRUEsU0FBUyxnQkFDUCxVQUNBLFdBQ0EsTUFDQSxZQUNBLFlBQ0EscUJBQ0EsaUJBQ0EsY0FDQSxZQUNRO0FBQ1IsTUFBSSxNQUFNLFdBQVcsUUFBUSxRQUFRO0FBQ3JDLFVBQVEsY0FBYyxPQUFPLElBQUksTUFBTTtBQUN2QyxXQUFTLEtBQUssQ0FBQyxJQUFJLElBQUksTUFBTSxLQUFLLENBQUMsSUFBSSxJQUFJLE1BQU0sS0FBSyxDQUFDLElBQUksSUFBSSxNQUFNLEtBQUssQ0FBQyxJQUFJLElBQUksT0FBTztBQUMxRixTQUFPLFVBQVUsVUFBVSxLQUFLO0FBQ2hDLFNBQU8sVUFBVSxVQUFVLEtBQUs7QUFDaEMsVUFBUSxzQkFBc0IsSUFBSSxNQUFNO0FBQ3hDLFVBQVEsa0JBQWtCLElBQUksTUFBTTtBQUVwQyxTQUFPLE1BQU0sZUFBZSxRQUFRLFlBQVksSUFBSSxLQUFLLE1BQU0sYUFBYSxJQUFJLEtBQUssS0FBSztBQUM1RjtBQU9PLElBQU0sd0JBQXdCO0FBRXJDLElBQUk7QUFNRyxTQUFTLDZCQUFxQztBQUNuRCxxRkFBMkI7QUFBQSxJQUN6QjtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsRUFDRjtBQUNBLFNBQU87QUFDVDsiLAogICJuYW1lcyI6IFsiX19jdWxsTW9kZSIsICJfX2Zyb250RmFjZSIsICJfX2NvbG9yV3JpdGVNYXNrIiwgIl9fYmxlbmRDb2xvciIsICJfX2JsZW5kQWxwaGEiLCAiX19kZXB0aENvbXBhcmUiLCAiX19kZXB0aFdyaXRlIiwgIl9fZGVwdGhXcml0ZVdoZW5CbGVuZCIsICJfX2FscGhhVG9Db3ZlcmFnZSIsICJfX3N0ZW5jaWwiLCAiX19zdGVuY2lsS2V5SWQiLCAiX19vd25lciJdCn0K
