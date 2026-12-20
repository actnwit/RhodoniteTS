/**
 * @fileoverview Common utility methods for rendering operations.
 * This module provides shared functionality used across different rendering components.
 */

import type { Primitive } from '../geometry';
import type { Material } from '../materials/core/Material';

/**
 * Determines whether drawing should be skipped for a given material and primitive combination.
 *
 * This function checks if the material has a valid shader program for the specified primitive.
 * If no valid shader program is available (indicated by a UID of -1), drawing should be skipped
 * to avoid rendering errors. A material that reads more textures than the device allows is skipped too:
 * its WebGL2 program does not link (drawing would use the previously bound program), and its WebGPU
 * bind group layout is invalid (drawing would invalidate the whole command buffer).
 *
 * @param material - The material to check for shader program availability
 * @param primitive - The primitive that will be rendered with the material
 * @returns `true` if drawing should be skipped (no valid shader program), `false` otherwise
 *
 * @example
 * ```typescript
 * const shouldSkip = isSkipDrawing(myMaterial, myPrimitive);
 * if (!shouldSkip) {
 *   // Proceed with rendering
 *   renderPrimitive(myPrimitive, myMaterial);
 * }
 * ```
 */
export function isSkipDrawing(material: Material, primitive: Primitive) {
  if (material._isOverTextureLimit || material.getShaderProgramUid(primitive) === -1) {
    return true;
  }
  return false;
}
