import type { Engine } from '../../system/Engine';
import type { ISceneGraphEntity } from '../EntityHelper';
/**
 * Fits the orthographic shadow cameras of the directional lights to the bounds of the visible shadow casters and
 * receivers, and caches the merged bounds until the transforms or the SDF bounds change.
 *
 * Owned by `ShadowSystem`, which calls update() from its frame update and invalidate() from the raymarching
 * renderer.
 */
export declare class ShadowDirectionalAutoFit {
    private __engine;
    private __lastTransformUpdateCountForAutoFit;
    private __lastEntityCountForAutoFit;
    private __lastRaymarchingComponentCountForAutoFit;
    private __lastRaymarchingAABBVersionForAutoFit;
    private __lastAutoFitBounds;
    private static __tmpLightSpaceBounds;
    constructor(engine: Engine);
    update(entities: ISceneGraphEntity[]): void;
    /**
     * Resets the directional/spot shadow volume fitting cache, so the next frame recomputes
     * the volume (including the SDF bounds).
     */
    invalidate(): void;
    private __getRaymarchingComponentCount;
    private __mergeRaymarchingShadowBounds;
    private __applyAutoFitToDirectionalLights;
}
