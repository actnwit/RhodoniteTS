import type { ISceneGraphEntity } from '../EntityHelper';

/**
 * Whether the entity can cast a shadow. The environment or background objects of the applications (the
 * 'background-assets' tag, as RhodoniteEditor2 uses it) are excluded so that they do not inflate the shadow volumes.
 */
export function isShadowCaster(entity: ISceneGraphEntity) {
  return entity.getTagValue('type') !== 'background-assets';
}

/** Whether the entity is a light (its own shadow map cameras are not shadow casters). */
export function isLightEntity(entity: ISceneGraphEntity) {
  try {
    const getLight = (entity as unknown as { getLight?: () => unknown }).getLight;
    return typeof getLight === 'function' && getLight.call(entity) != null;
  } catch {
    return false;
  }
}
