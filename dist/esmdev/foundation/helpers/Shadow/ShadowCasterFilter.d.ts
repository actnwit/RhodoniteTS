import type { ISceneGraphEntity } from '../EntityHelper';
/**
 * Whether the entity can cast a shadow. The environment or background objects of the applications (the
 * 'background-assets' tag, as RhodoniteEditor2 uses it) are excluded so that they do not inflate the shadow volumes.
 */
export declare function isShadowCaster(entity: ISceneGraphEntity): boolean;
/** Whether the entity is a light (its own shadow map cameras are not shadow casters). */
export declare function isLightEntity(entity: ISceneGraphEntity): boolean;
