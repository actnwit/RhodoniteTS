import { LightComponent } from '../../components/Light/LightComponent';
import { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { TransformComponent } from '../../components/Transform';
import { LightType } from '../../definitions/LightType';
import { AABB } from '../../math/AABB';
import { Matrix44 } from '../../math/Matrix44';
import type { Engine } from '../../system/Engine';
import type { ISceneGraphEntity } from '../EntityHelper';

/**
 * Fits the orthographic shadow cameras of the directional lights to the bounds of the visible shadow casters and
 * receivers, and caches the merged bounds until the transforms or the SDF bounds change.
 *
 * Owned by `ShadowSystem`, which calls update() from its frame update and invalidate() from the raymarching
 * renderer.
 */
export class ShadowDirectionalAutoFit {
  private __engine: Engine;
  private __lastTransformUpdateCountForAutoFit = -1;
  private __lastEntityCountForAutoFit = -1;
  private __lastRaymarchingComponentCountForAutoFit = -1;
  private __lastRaymarchingAABBVersionForAutoFit = -1;
  private __lastAutoFitBounds = new AABB();
  private static __tmpLightSpaceBounds = new AABB();

  constructor(engine: Engine) {
    this.__engine = engine;
  }

  update(entities: ISceneGraphEntity[]) {
    const transformUpdateCount = TransformComponent.getUpdateCount(this.__engine);
    const raymarchingComponentCount = this.__getRaymarchingComponentCount();
    const raymarchingAABBVersion = RaymarchingComponent.getAABBVersion(this.__engine);
    if (
      transformUpdateCount === this.__lastTransformUpdateCountForAutoFit &&
      entities.length === this.__lastEntityCountForAutoFit &&
      raymarchingComponentCount === this.__lastRaymarchingComponentCountForAutoFit &&
      raymarchingAABBVersion === this.__lastRaymarchingAABBVersionForAutoFit
    ) {
      // Reuse the cached bounds; the per-light fit still follows light transforms.
      this.__applyAutoFitToDirectionalLights(this.__lastAutoFitBounds);
      return;
    }

    // Filter out non-mesh / invisible entities to avoid environment/background objects inflating bounds.
    // If the application uses a 'background-assets' tag (as RhodoniteEditor2 does), exclude them as well.
    const candidates = entities.filter(entity => {
      const sg = entity.getSceneGraph();
      if (!sg.isVisible) {
        return false;
      }
      const mesh = entity.tryToGetMesh();
      if (mesh == null || mesh.mesh == null) {
        return false;
      }
      if (typeof (entity as any).matchTag === 'function') {
        if ((entity as any).matchTag('type', 'background-assets')) {
          return false;
        }
      }
      return true;
    });

    const targets = candidates.length > 0 ? candidates : entities;

    const merged = new AABB();
    for (const entity of targets) {
      const aabb = entity.getSceneGraph().worldMergedAABBWithSkeletal;
      merged.mergeAABB(aabb);
    }

    // SDF entities are not mesh entities, so their bounds are added separately (the
    // scene graph AABB already contains the SDF bounds). Receivers are included as well:
    // they need to lie inside the light frustum for the shadow map lookup.
    this.__mergeRaymarchingShadowBounds(merged);

    if (merged.isVanilla()) {
      return;
    }

    this.__lastTransformUpdateCountForAutoFit = transformUpdateCount;
    this.__lastEntityCountForAutoFit = entities.length;
    this.__lastRaymarchingComponentCountForAutoFit = raymarchingComponentCount;
    this.__lastRaymarchingAABBVersionForAutoFit = raymarchingAABBVersion;
    this.__lastAutoFitBounds.copyComponents(merged);

    this.__applyAutoFitToDirectionalLights(this.__lastAutoFitBounds);
  }

  /**
   * Resets the directional/spot shadow volume fitting cache, so the next frame recomputes
   * the volume (including the SDF bounds).
   */
  invalidate() {
    this.__lastTransformUpdateCountForAutoFit = -1;
    this.__lastRaymarchingAABBVersionForAutoFit = -1;
  }

  private __getRaymarchingComponentCount() {
    const components = this.__engine.componentRepository.getComponentsWithType(
      RaymarchingComponent
    ) as RaymarchingComponent[];
    return components.length;
  }

  private __mergeRaymarchingShadowBounds(merged: AABB) {
    const components = this.__engine.componentRepository.getComponentsWithType(
      RaymarchingComponent
    ) as RaymarchingComponent[];
    for (const component of components) {
      const sceneGraph = component.entity.tryToGetSceneGraph();
      if (sceneGraph == null || !sceneGraph.isVisible) {
        continue;
      }
      if (component.entity.getTagValue('type') === 'background-assets') {
        continue;
      }
      const aabb = sceneGraph.worldMergedAABBWithSkeletal;
      if (!aabb.isVanilla()) {
        merged.mergeAABB(aabb);
      }
    }
  }

  private __applyAutoFitToDirectionalLights(bounds: AABB) {
    const areaMargin = 1.15;
    const nearFarMargin = 1.25;

    // Called every frame: iterate the internal array instead of allocating a filtered copy.
    const lightComponents = this.__engine.componentRepository._getComponents(LightComponent) as
      | (LightComponent | undefined)[]
      | undefined;
    if (lightComponents == null) {
      return;
    }
    for (let i = 0; i < lightComponents.length; i++) {
      const lightComponent = lightComponents[i];
      if (lightComponent == null) continue;
      if (!(lightComponent.enable && lightComponent.castShadow)) continue;
      if (lightComponent.type !== LightType.Directional) continue;

      const lightEntity = lightComponent.entity as unknown as ISceneGraphEntity;
      const lightWorldMatrix = lightEntity.getSceneGraph().matrixInner;
      const inverseLightMatrix = Matrix44.invert(lightWorldMatrix);
      AABB.multiplyMatrixTo(inverseLightMatrix, bounds, ShadowDirectionalAutoFit.__tmpLightSpaceBounds);
      const lightSpaceBounds = ShadowDirectionalAutoFit.__tmpLightSpaceBounds;
      const min = lightSpaceBounds.minPoint;
      const max = lightSpaceBounds.maxPoint;

      // The light camera looks along its local -Z, so the distance from the camera is -z.
      const depthNear = Math.max(-max.z, 0);
      const depthFar = Math.max(-min.z, depthNear + 1e-3);
      const zNear = Math.max(depthNear / nearFarMargin, 0.01);
      const zFar = Math.max(depthFar * nearFarMargin, zNear + 0.01);

      // The orthographic projection is square and symmetric around the light's view axis.
      const halfExtent = Math.max(Math.abs(min.x), Math.abs(max.x), Math.abs(min.y), Math.abs(max.y), 1.0);
      const areaSize = halfExtent * areaMargin;

      lightComponent.shadowAreaSizeForDirectionalLight = areaSize;
      lightComponent.shadowZNearForDirectionalLight = zNear;
      // The camera sync uses range for zFar.
      lightComponent.range = zFar;
    }
  }
}
