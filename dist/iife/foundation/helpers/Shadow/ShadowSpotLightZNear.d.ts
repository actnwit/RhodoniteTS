import type { Engine } from '../../system/Engine';
import type { ISceneGraphEntity } from '../EntityHelper';
/**
 * Updates the automatic zNear of the spot lights' shadow cameras: the distance of the nearest shadow caster to the
 * light bounds the near plane (the SDF bounds and the world positions of the casters without a merged AABB are
 * included as conservative estimates).
 */
export declare function updateSpotLightShadowZNear(engine: Engine, entities: ISceneGraphEntity[]): void;
