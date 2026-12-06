import type { Engine } from '../../system/Engine';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';
/**
 * Material content class for rendering entity UID output.
 * This material is used to output unique identifiers for entities,
 * typically for picking or selection purposes.
 */
export declare class EntityUIDOutputMaterialContent extends AbstractMaterialContent {
    /**
     * Creates a new EntityUIDOutputMaterialContent instance.
     *
     * @param engine - The engine instance
     * @param materialName - The name of the material
     */
    constructor(engine: Engine, materialName: string);
}
