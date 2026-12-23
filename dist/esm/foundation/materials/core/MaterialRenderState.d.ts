import { type BlendEnum } from '../../definitions/Blend';
/** Which faces are culled: the back faces, the front faces, or none. */
export type CullMode = 'back' | 'front' | 'none';
/** The winding of the front faces. */
export type FrontFace = 'ccw' | 'cw';
/**
 * The depth test of a material: a fragment passes when its depth compares to the stored depth this way (the WebGPU
 * `GPUCompareFunction` names).
 */
export type DepthCompare = 'never' | 'less' | 'equal' | 'less-equal' | 'greater' | 'not-equal' | 'greater-equal' | 'always';
/**
 * The stencil test of a material: a fragment passes when the render pass's stencil reference, masked with the read
 * mask, compares to the masked stored value this way (the WebGPU `GPUCompareFunction` names).
 */
export type StencilCompare = DepthCompare;
/** What a stencil test outcome does to the stored value (the WebGPU `GPUStencilOperation` names). */
export type StencilOperation = 'keep' | 'zero' | 'replace' | 'invert' | 'increment-clamp' | 'decrement-clamp' | 'increment-wrap' | 'decrement-wrap';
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
/**
 * The WebGL comparison function of a depth or stencil compare.
 * @internal
 */
export declare function _getWebGLDepthFunc(depthCompare: DepthCompare): number;
/**
 * The WebGL operation of a stencil operation.
 * @internal
 */
export declare function _getWebGLStencilOp(operation: StencilOperation): number;
/**
 * Whether a stencil state has an effect: its test can fail or it can change the stored value.
 * @internal
 */
export declare function _isStencilUsed(stencil: StencilState): boolean;
/**
 * Whether the draws with this state leave the same result whatever their order among each other: they write depth and
 * compare with `'less'` or `'less-equal'`, so the nearest surface wins, and use no stencil (a stencil test reads what
 * the draws before wrote). The renderer may reorder these draws (multi-draw batching) and draw them depth-only first
 * (the WebGPU depth prepass); the others keep their order. The colors of such draws depend on their order only when
 * their color write masks differ (see {@link _isColorWriteMaskFull}).
 * @internal
 */
export declare function _isDrawOrderIndependent(renderState: MaterialRenderState): boolean;
/**
 * Whether the draws with this state write every color channel. A nearer draw that writes some channels only keeps the
 * other channels of a farther draw when the farther one is drawn first (drawn after, it fails the depth test), so
 * among draws whose color write masks differ, the order of those that do not write every channel matters.
 * @internal
 */
export declare function _isColorWriteMaskFull(renderState: MaterialRenderState): boolean;
/** Whether two color write masks write the same channels. @internal */
export declare function _isSameColorWriteMask(a: ColorWriteMask, b: ColorWriteMask): boolean;
/** The receiver of the changes of a {@link MaterialRenderState} (the material). */
interface RenderStateOwner {
    _onRenderStateChanged(): void;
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
export declare class MaterialRenderState {
    private __owner;
    private __cullMode;
    private __frontFace;
    private __colorWriteMask;
    private __blendColor;
    private __blendAlpha;
    private __depthCompare;
    private __depthWrite;
    private __depthWriteWhenBlend;
    private __alphaToCoverage;
    private __stencil;
    private __stencilKeyId;
    /** @internal Created by the material */
    constructor(owner: RenderStateOwner);
    /** Which faces are culled. Defaults to `'back'`. */
    get cullMode(): CullMode;
    set cullMode(value: CullMode);
    /** The winding of the front faces. Defaults to `'ccw'`. */
    get frontFace(): FrontFace;
    set frontFace(value: FrontFace);
    /** Which color channels (R, G, B, A) are written. Defaults to all four. The returned array is frozen. */
    get colorWriteMask(): ColorWriteMask;
    set colorWriteMask(value: ColorWriteMask);
    /**
     * The blending of the color channels. Setting it takes the fields to change (omitted ones are kept). Defaults to
     * premultiplied alpha: `{ srcFactor: Blend.One, dstFactor: Blend.OneMinusSrcAlpha, operation: Blend.EquationFuncAdd }`.
     */
    get blendColor(): BlendComponent;
    set blendColor(value: Partial<BlendComponent>);
    /** The blending of the alpha channel, like {@link blendColor}. */
    get blendAlpha(): BlendComponent;
    set blendAlpha(value: Partial<BlendComponent>);
    /** How a fragment's depth is compared with the stored depth. Defaults to `'less'`. */
    get depthCompare(): DepthCompare;
    set depthCompare(value: DepthCompare);
    /**
     * Whether the material writes depth. Defaults to true. A blended material writes depth only when
     * {@link depthWriteWhenBlend} is true as well.
     */
    get depthWrite(): boolean;
    set depthWrite(value: boolean);
    /** Whether a blended material writes depth (it is then drawn in the blend queue with depth writes). Defaults to false. */
    get depthWriteWhenBlend(): boolean;
    set depthWriteWhenBlend(value: boolean);
    /**
     * Whether alpha to coverage is enabled. Defaults to false. The output alpha must not be fixed: some shaders set it to
     * 1 outside the blend mode, and a blended material with alpha to coverage may draw incorrectly.
     */
    get alphaToCoverage(): boolean;
    set alphaToCoverage(value: boolean);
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
    get stencil(): StencilState;
    set stencil(value: Partial<StencilState>);
    /**
     * The id of the stencil state in the material's render state key (0 for the default state).
     * @internal
     */
    get _stencilKeyId(): number;
    /**
     * Packs the state into the low {@link RENDER_STATE_KEY_BITS} bits of the material's render state key.
     * @internal
     */
    _pack(): number;
}
/**
 * The number of bits of the material's render state key that {@link MaterialRenderState} packs; the material adds its
 * own state above them.
 * @internal
 */
export declare const RENDER_STATE_KEY_BITS = 31;
/**
 * The packed state of a material that has not created its render state (the defaults).
 * @internal
 */
export declare function _getDefaultRenderStateBits(): number;
export {};
