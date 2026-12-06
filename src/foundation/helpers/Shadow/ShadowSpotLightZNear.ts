import { LightComponent } from '../../components/Light/LightComponent';
import { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { LightType } from '../../definitions/LightType';
import type { Engine } from '../../system/Engine';
import type { ISceneGraphEntity } from '../EntityHelper';
import { isLightEntity, isShadowCaster } from './ShadowCasterFilter';

/**
 * Updates the automatic zNear of the spot lights' shadow cameras: the distance of the nearest shadow caster to the
 * light bounds the near plane (the SDF bounds and the world positions of the casters without a merged AABB are
 * included as conservative estimates).
 */
export function updateSpotLightShadowZNear(engine: Engine, entities: ISceneGraphEntity[]): void {
  const lightComponents = engine.componentRepository.getComponentsWithType(LightComponent) as LightComponent[];
  const spotLights = lightComponents.filter(
    lightComponent => lightComponent.type === LightType.Spot && lightComponent.enable && lightComponent.castShadow
  );
  if (spotLights.length === 0) {
    return;
  }

  const shadowCasters = entities.filter(entity => isShadowCaster(entity) && !isLightEntity(entity));

  for (const lightComponent of spotLights) {
    const lightPositionArray = lightComponent._lightPositionForGpu._v;
    const lightPosition = {
      x: lightPositionArray[0],
      y: lightPositionArray[1],
      z: lightPositionArray[2],
    };
    let nearestDistanceSquared = Number.MAX_VALUE;
    for (const entity of shadowCasters) {
      const sceneGraph = entity.getSceneGraph();
      const aabb = sceneGraph.worldMergedAABB;
      let distanceSquared: number;
      if (aabb != null && !aabb.isVanilla()) {
        const min = aabb.minPoint;
        const max = aabb.maxPoint;
        // A caster that encloses the light (for example a background sphere) does not bound
        // zNear: its surface can be far from the light even when its AABB contains it.
        if (
          min.x <= lightPosition.x &&
          lightPosition.x <= max.x &&
          min.y <= lightPosition.y &&
          lightPosition.y <= max.y &&
          min.z <= lightPosition.z &&
          lightPosition.z <= max.z
        ) {
          continue;
        }
        const dx =
          lightPosition.x < min.x ? min.x - lightPosition.x : lightPosition.x > max.x ? lightPosition.x - max.x : 0;
        const dy =
          lightPosition.y < min.y ? min.y - lightPosition.y : lightPosition.y > max.y ? lightPosition.y - max.y : 0;
        const dz =
          lightPosition.z < min.z ? min.z - lightPosition.z : lightPosition.z > max.z ? lightPosition.z - max.z : 0;
        distanceSquared = dx * dx + dy * dy + dz * dz;
      } else {
        // Procedural meshes can have a vanilla merged AABB. Their world position is still
        // a useful conservative bound: zNear stays at half the distance to the center.
        const position = sceneGraph.worldPosition;
        const dx = position.x - lightPosition.x;
        const dy = position.y - lightPosition.y;
        const dz = position.z - lightPosition.z;
        distanceSquared = dx * dx + dy * dy + dz * dz;
      }
      if (distanceSquared < nearestDistanceSquared) {
        nearestDistanceSquared = distanceSquared;
      }
    }

    // SDF entities are not part of the mesh caster entities, so their bounds are added
    // for the same nearest-distance estimate. Receivers are included as well because
    // they need to lie beyond the shadow camera's near plane.
    const raymarchingComponents = engine.componentRepository.getComponentsWithType(
      RaymarchingComponent
    ) as RaymarchingComponent[];
    for (const raymarchingComponent of raymarchingComponents) {
      const sceneGraph = raymarchingComponent.entity.tryToGetSceneGraph();
      if (sceneGraph == null || !sceneGraph.isVisible) {
        continue;
      }
      if (raymarchingComponent.entity.getTagValue('type') === 'background-assets') {
        continue;
      }
      const aabb = sceneGraph.worldMergedAABB;
      // Unbounded SDFs (SdBar / SdTube / SdRepeat) have a vanilla AABB; they keep the
      // conservative default zNear instead of a potentially wrong bound.
      if (aabb.isVanilla()) {
        continue;
      }
      const min = aabb.minPoint;
      const max = aabb.maxPoint;
      if (
        min.x <= lightPosition.x &&
        lightPosition.x <= max.x &&
        min.y <= lightPosition.y &&
        lightPosition.y <= max.y &&
        min.z <= lightPosition.z &&
        lightPosition.z <= max.z
      ) {
        continue;
      }
      const dx =
        lightPosition.x < min.x ? min.x - lightPosition.x : lightPosition.x > max.x ? lightPosition.x - max.x : 0;
      const dy =
        lightPosition.y < min.y ? min.y - lightPosition.y : lightPosition.y > max.y ? lightPosition.y - max.y : 0;
      const dz =
        lightPosition.z < min.z ? min.z - lightPosition.z : lightPosition.z > max.z ? lightPosition.z - max.z : 0;
      const distanceSquared = dx * dx + dy * dy + dz * dz;
      if (distanceSquared < nearestDistanceSquared) {
        nearestDistanceSquared = distanceSquared;
      }
    }

    let zNear = 0.1;
    if (lightComponent.range > 0 && Number.isFinite(nearestDistanceSquared)) {
      const rangeCap = Math.min(lightComponent.range * 0.05, 1.0);
      zNear = Math.max(0.01, Math.min(Math.sqrt(nearestDistanceSquared) * 0.5, rangeCap));
    }
    lightComponent._setShadowZNearForSpotLightAuto(zNear);
  }
}
