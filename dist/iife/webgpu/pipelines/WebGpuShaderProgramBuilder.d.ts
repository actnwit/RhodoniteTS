import type { getShaderPropertyFuncOfGlobalDataRepository, getShaderPropertyFuncOfMaterial } from '../../foundation/definitions/ShaderSemantics';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import type { Engine } from '../../foundation/system/Engine';
import type { CGAPIResourceHandle } from '../../types/CommonTypes';
/**
 * Creates a complete shader program for WebGPU rendering.
 * This function handles the WebGPU-specific shader compilation pipeline including:
 * - WGSL shader template processing
 * - Material property embedding
 * - Pragma preprocessing with Shaderity
 * - WebGPU-specific definitions and configurations
 *
 * @internal Called from WebGpuStrategyBasic
 * @param engine - The engine instance
 * @param material - The material containing shader templates and properties
 * @param primitive - The geometric primitive that defines vertex attributes
 * @param componentDataAccessMethodDefinitionsForVertexShader - method definitions for component data access for vertex shader
 * @param componentDataAccessMethodDefinitionsForPixelShader - method definitions for component data access for pixel shader
 * @param propertySetterOfGlobalDataRepository - Function for setting shader properties of global data repository
 * @param propertySetterOfMaterial - Function for setting shader properties of material
 * @param morphedPositionGetter - Function to get the morphed position
 * @returns The handle to the created shader program
 */
export declare function _createWebGpuShaderProgram(engine: Engine, material: Material, primitive: Primitive, componentDataAccessMethodDefinitionsForVertexShader: string, componentDataAccessMethodDefinitionsForPixelShader: string, propertySetterOfGlobalDataRepository: getShaderPropertyFuncOfGlobalDataRepository, propertySetterOfMaterial: getShaderPropertyFuncOfMaterial, morphedPositionGetter: string): CGAPIResourceHandle;
