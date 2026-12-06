import type { ShaderNodeJson } from '../../../types/ShaderNodeJson';
import type { AbstractShaderNode } from './AbstractShaderNode';
/**
 * A texture that a `Texture2D` node of a JSON shader graph samples.
 */
export interface ShaderNodeTextureInfo {
    name: string;
    stage: string;
    defaultTexture: string;
}
/**
 * Constructs concrete shader node instances from a JSON shader graph definition.
 * This function deserializes the JSON representation into actual shader node objects,
 * setting up their properties, connections, and default values based on the JSON data.
 * Nodes of unknown types are skipped.
 *
 * @param json - JSON object containing the complete shader graph definition with nodes and connections
 * @returns Object containing node instances record and array of texture names used
 */
export declare function constructShaderNodesFromJson(json: ShaderNodeJson): {
    nodeInstances: Record<string, AbstractShaderNode>;
    textureInfos: ShaderNodeTextureInfo[];
};
