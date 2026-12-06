import { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import type { RaymarchingShadowPassProvider, ShadowSystem } from '../../helpers/Shadow/ShadowSystem';
import type { Material } from '../../materials/core/Material';
import { Vector3 } from '../../math/Vector3';
import type { Engine } from '../../system/Engine';
import type { AbstractTexture } from '../../textures/AbstractTexture';
import type { CubeTexture } from '../../textures/CubeTexture';
import type { Sampler } from '../../textures/Sampler';
import { Expression } from '../Expression';
import { RenderPass } from '../RenderPass';
/** Cached world AABB of one SDF component (invalidated by version or world matrix). */
export type RaymarchingAabb = {
    min: Vector3;
    max: Vector3;
};
/** The IBL environment of the pipeline, applied to the raymarching PBR materials. */
export type RaymarchingIblEnvironment = {
    diffuse?: CubeTexture;
    specular?: CubeTexture;
    sheen?: CubeTexture;
    rotation: number;
    diffuseContribution: number;
    specularContribution: number;
};
/**
 * The pipeline state that the raymarching renderer reads. {@link ForwardRenderPipeline} implements it.
 */
export interface RaymarchingRendererHost {
    /** Size of the main render target in pixels, used for the scissor rectangles of the SDFs. */
    getRenderTargetSize(): {
        width: number;
        height: number;
    };
    /** The shadow system, if shadows are enabled. */
    getShadowSystem(): ShadowSystem | undefined;
    /** Points a buffer-less full-screen pass at the pipeline's main render targets. */
    configurePassTargets(renderPass: RenderPass): void;
    /** The current IBL environment. */
    getIblEnvironment(): RaymarchingIblEnvironment;
    /** The resolved scene color that transmission samples, or undefined if there is none. */
    getBackBuffer(): {
        texture: AbstractTexture;
        sampler: Sampler;
    } | undefined;
    /** Rebuilds the frame's expression order, if the pipeline is set up. */
    requestExpressionRebuild(): void;
}
/**
 * Renders the raymarching (SDF) objects for {@link ForwardRenderPipeline}.
 *
 * It owns the raymarching materials (one per component, or the legacy merged material),
 * their buffer-less full-screen passes, the SDF shadow caster materials and passes that
 * the ShadowSystem renders, and the per-frame updates of all of them (world matrices,
 * AABB clipping, scissor rectangles, IBL and back buffer bindings, shadow parameters).
 * The pipeline decides where its expression runs in the frame.
 */
export declare class RaymarchingRenderer {
    private __engine;
    private __host;
    /** IBL state already applied to each material (by material object UID). */
    private __iblStates;
    /** Per-component raymarching materials and their buffer-less full-screen passes. */
    private __componentMaterials;
    private __componentPasses;
    /** SID of the first per-component pass (it applies the per-frame shared material setup). */
    private __firstComponentPassSID;
    /** Cached world AABBs of the SDFs, used for ray interval clipping and scissors. */
    private __aabbCache;
    private __expression?;
    /** The pass of the legacy merged material. */
    private __legacyRenderPass?;
    /** The merged SDF graph of the shadow-casting components. */
    private __shadowJson?;
    private __shadowRegularMaterial?;
    /** Point light paraboloid shadow materials, one front/back pair per shadow slot. */
    private __shadowPointSlots;
    /** Whether the SDF shadow casters are split per component (mirrors the visible materials). */
    private __isComponentShadowMode;
    /** Per-component regular (spot / directional) SDF shadow caster materials. */
    private __componentShadowRegularMaterials;
    /** Per shadow slot, per component paraboloid front/back SDF shadow caster materials. */
    private __componentShadowPointSlots;
    constructor(engine: Engine, host: RaymarchingRendererHost);
    /**
     * Drops the passes and shadow caster materials that reference the pipeline's render targets
     * and shadow maps, when the pipeline destroys its resources. The visible materials are kept:
     * the component materials stay assigned, and the pipeline reassigns the legacy material.
     */
    resetResources(): void;
    /**
     * Creates the legacy merged raymarching pass for the pipeline's current render targets.
     * The new pass has no material: the pipeline reassigns it with {@link setLegacyMaterial}
     * after a resize.
     */
    setupLegacyPass(): void;
    /**
     * Per-frame setup of the legacy merged raymarching pass.
     *
     * The merged material evaluates every component's graph in one distance function,
     * so the object id and world matrix uniforms are postfixed with the component SID,
     * and the march is clipped to the union of all component AABBs.
     *
     * @param renderPass - The legacy raymarching pass
     */
    private __prepareLegacyPass;
    /** Implements {@link ForwardRenderPipeline.setRaymarchingMaterial}. */
    setLegacyMaterial(material: Material): void;
    /** Implements {@link ForwardRenderPipeline.getRaymarchingMaterial}. */
    getLegacyMaterial(): Material | undefined;
    /** Implements {@link ForwardRenderPipeline.setRaymarchingComponentMaterial}. */
    setComponentMaterial(component: RaymarchingComponent, material: Material): void;
    /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentMaterial}. */
    getComponentMaterial(component: RaymarchingComponent): Material | undefined;
    /** Implements {@link ForwardRenderPipeline.removeRaymarchingComponentMaterial}. */
    removeComponentMaterial(component: RaymarchingComponent): void;
    /** All raymarching materials the pipeline manages (legacy or per component). */
    getAllMaterials(): Material[];
    /**
     * Whether a raymarching material shades with transmission, which means it
     * samples the scene color behind the SDF.
     *
     * Only then does the raymarching expression have to run after the opaque
     * expressions. Without transmission it keeps its legacy position before them,
     * so blended meshes that are drawn in the opaque expression (the pipeline may be
     * configured with isTransmission: false) keep blending over the SDF.
     */
    isTransmissionEnabled(): boolean;
    /**
     * Builds the raymarching expression from the current materials.
     *
     * With per-component materials, the expression contains one buffer-less pass per
     * component (component SID order), composited by the depth test. Otherwise the
     * legacy merged pass is used. The expression is empty while no raymarching material
     * is assigned.
     */
    buildExpression(): Expression;
    /**
     * Creates or updates the buffer-less render pass of each component that owns a
     * raymarching material, in component SID order. Components without a material are
     * skipped, and stale passes are dropped.
     */
    private __getComponentPasses;
    /**
     * Per-frame setup of one component's raymarching pass: its world matrix, the world
     * AABB used for ray interval clipping, and the scissor rectangle on the screen.
     *
     * The world matrix and the AABB are sampled together so the clip interval matches
     * the transform the shader uses, including on backends that upload material values
     * one frame later.
     *
     * @param componentSID - The SID of the component rendered by the pass
     */
    private __prepareComponentPass;
    /**
     * Returns the conservative world AABB of a component's SDF, caching it until the
     * component's AABB version or world matrix changes.
     *
     * @param component - The SDF component
     *
     * @internal
     */
    _getCachedAabb(component: RaymarchingComponent): RaymarchingAabb | null;
    /**
     * Projects a world AABB to a screen-space scissor rectangle.
     *
     * Returns undefined (render the whole target) when the bounds are unbounded or
     * when any corner is behind the camera, where a naive projection is invalid.
     *
     * @param aabb - The world AABB of the SDF
     *
     * @internal
     */
    _calcScissorRect(aabb: RaymarchingAabb | null): {
        x: number;
        y: number;
        width: number;
        height: number;
    } | undefined;
    /**
     * The raymarching components in a deterministic (component SID) order.
     */
    private __getSortedComponents;
    /**
     * Applies the pipeline's IBL environment to every raymarching PBR material.
     *
     * The raymarching draw is buffer-less and has no mesh renderer component, so
     * the IBL parameters that material contents normally read from the mesh
     * renderer are set on the material here instead.
     */
    applyIbl(): void;
    /**
     * Applies the pipeline's IBL environment to one raymarching material.
     * @param material - The raymarching material
     */
    private __applyIblToMaterial;
    /**
     * Binds the resolved scene color to every raymarching material for transmission.
     *
     * This is the same reference texture the transmission materials of the transparent
     * pass sample. The raymarching expression is rendered after the opaque expressions,
     * so the texture holds the current frame. Materials without the semantic ignore the
     * call, and an identical binding is a no-op, so this is safe to run every frame.
     */
    private __applyBackBufferTexture;
    /** Implements {@link ForwardRenderPipeline.refreshRaymarchingShadowMaterial}. */
    refreshShadowMaterials(): void;
    /** Implements {@link ForwardRenderPipeline.getRaymarchingShadowMaterial}. */
    getShadowMaterial(): Material | undefined;
    /** Implements {@link ForwardRenderPipeline.getRaymarchingComponentShadowMaterial}. */
    getComponentShadowMaterial(component: RaymarchingComponent): Material | undefined;
    /**
     * Provider of the SDF shadow caster passes handed to the ShadowSystem.
     */
    getShadowPassProvider(): RaymarchingShadowPassProvider;
    /**
     * Returns the paraboloid shadow caster material pair for a shadow slot, creating it on
     * first use. A pair per slot is needed because the light index and the far plane are
     * material parameters, which WebGPU uploads once per frame.
     */
    private __getShadowPointMaterials;
    private __setShadowPointFarPlane;
    /**
     * Returns the paraboloid caster material pair of one component for a shadow slot,
     * creating it on first use.
     *
     * @param shadowSlot - The shadow slot of the point light
     * @param lightComponentSID - The light component SID stored as `lightIndex`
     * @param farPlane - The far plane of the point light shadow
     * @param component - The SDF component rendered into the shadow map
     */
    private __getComponentShadowPointMaterials;
    private __updateShadowPointFarPlane;
    private __createShadowPasses;
    /**
     * Creates one buffer-less SDF shadow caster pass with the given material.
     *
     * @param material - The component's (or merged) shadow caster material
     * @param params - The shadow map variant request
     */
    private __createShadowPass;
    /**
     * Copies the graph parameters (uniform values, textures) and the current transforms
     * from the visible raymarching materials to the SDF shadow caster materials.
     *
     * With per-component visible materials, each component's caster materials are its
     * own (same semantic names, no postfixing): their uniforms/textures are copied from
     * that component's visible material and the component's world matrix is set on them.
     * Otherwise the legacy merged casters are fed from the merged visible material.
     *
     * This runs once per frame BEFORE Engine.process: WebGPU uploads material values in the
     * prerender stage, so updating them only in a render pass hook would leave the shadow
     * passes one frame behind. setParameter / setTextureParameter return early for identical
     * values, so the copy is cheap.
     */
    syncShadowMaterialParameters(): void;
    /**
     * Per-component variant of the shadow caster parameter sync: copies each component's
     * visible uniforms/textures to its own caster materials (their names match) and sets
     * the component's world matrix and world AABB, which the shadow shader uses for the
     * distance scale and the ray interval.
     */
    private __syncComponentShadowMaterialParameters;
}
