import { ShaderSemanticsClass } from '../../definitions/ShaderSemantics';
import type { Engine } from '../../system/Engine';
import { AbstractMaterialContent } from '../core/AbstractMaterialContent';
/**
 * Material content for furnace test rendering.
 * This material is used for testing PBR (Physically Based Rendering) materials
 * with controlled lighting conditions similar to a furnace test environment.
 */
export declare class FurnaceTestMaterialContent extends AbstractMaterialContent {
    static mode: ShaderSemanticsClass;
    static debugView: ShaderSemanticsClass;
    static g_type: ShaderSemanticsClass;
    static disable_fresnel: ShaderSemanticsClass;
    static f0: ShaderSemanticsClass;
    /**
     * Creates a new FurnaceTestMaterialContent instance.
     *
     * @param engine - The engine instance
     * @param materialName - The name identifier for this material
     */
    constructor(engine: Engine, materialName: string);
}
