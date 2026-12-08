// src/webgl/shaders/nodes/EndShader.ts
import { RenderBackend } from "../../../foundation/definitions/RenderBackend.js";
import { ShaderNode } from "../../../foundation/definitions/ShaderNode.js";
import { StandardShaderPart } from "../StandardShaderPart.js";
var _EndShader = class _EndShader extends StandardShaderPart {
  /**
   * Private constructor to enforce singleton pattern.
   */
  constructor() {
    super();
  }
  /**
   * Gets the singleton instance of EndShader.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton EndShader instance
   */
  static getInstance() {
    if (!this.kj) {
      this.kj = new _EndShader();
    }
    return this.kj;
  }
  /**
   * Gets the vertex shader function definitions for position output.
   * Returns appropriate function definition based on the current render backend (WebGL/WebGPU).
   *
   * @returns Shader code string containing the outPosition function definition
   */
  getVertexShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
      fn outPosition(inPosition: vec4<f32>) {
        output.position = inPosition;
      }
      `;
    }
    return `
      void outPosition(in vec4 inPosition) {
        gl_Position = inPosition;
      }
      `;
  }
  /**
   * Gets the vertex shader body code.
   * Currently returns empty string as no additional vertex processing is needed.
   *
   * @returns Empty shader body string
   */
  get vertexShaderBody() {
    return `

    `;
  }
  /**
   * Gets the pixel/fragment shader function definitions for color output and discard.
   * Returns appropriate function definition based on the current render backend (WebGL/WebGPU).
   *
   * @returns Shader code string containing the outColor and conditionalDiscard function definitions
   */
  getPixelShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
      fn outColor(inColor: vec4<f32>) {
        rt0 = inColor;
      }
      `;
    }
    return `
      void outColor(in vec4 inColor) {
        rt0 = inColor;
      }
      `;
  }
  /**
   * Gets the pixel/fragment shader body code.
   * Currently returns empty string as no additional fragment processing is needed.
   *
   * @returns Empty shader body string
   */
  getPixelShaderBody() {
    return "";
  }
  /**
   * Gets the attribute names required by this shader part.
   * EndShader doesn't require any specific vertex attributes.
   *
   * @returns Empty array of attribute names
   */
  get attributeNames() {
    return [];
  }
  /**
   * Gets the vertex attribute semantics required by this shader part.
   * EndShader doesn't require any specific vertex attribute semantics.
   *
   * @returns Empty array of vertex attribute enums
   */
  get attributeSemantics() {
    return [];
  }
  /**
   * Gets the attribute compositions required by this shader part.
   * EndShader doesn't require any specific attribute compositions.
   *
   * @returns Empty array of composition type enums
   */
  get attributeCompositions() {
    return [];
  }
};
_EndShader.materialElement = ShaderNode.PBRShading;
var EndShader = _EndShader;
export {
  EndShader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvbm9kZXMvRW5kU2hhZGVyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi8uLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB7IFNoYWRlck5vZGUgfSBmcm9tICcuLi8uLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlck5vZGUnO1xuaW1wb3J0IHR5cGUgeyBWZXJ0ZXhBdHRyaWJ1dGVFbnVtIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9WZXJ0ZXhBdHRyaWJ1dGUnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBBdHRyaWJ1dGVOYW1lcyB9IGZyb20gJy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IFN0YW5kYXJkU2hhZGVyUGFydCB9IGZyb20gJy4uL1N0YW5kYXJkU2hhZGVyUGFydCc7XG5cbi8qKlxuICogRW5kU2hhZGVyIGNsYXNzIHByb3ZpZGVzIHRoZSBmaW5hbCBvdXRwdXQgZnVuY3Rpb25zIGZvciBib3RoIHZlcnRleCBhbmQgZnJhZ21lbnQgc2hhZGVycy5cbiAqIFRoaXMgY2xhc3MgaGFuZGxlcyB0aGUgZmluYWwgcG9zaXRpb24gb3V0cHV0IGluIHZlcnRleCBzaGFkZXJzIGFuZCBjb2xvciBvdXRwdXQgaW4gZnJhZ21lbnQgc2hhZGVycyxcbiAqIHN1cHBvcnRpbmcgYm90aCBXZWJHTCBhbmQgV2ViR1BVIHJlbmRlcmluZyBhcHByb2FjaGVzLlxuICpcbiAqIEBleHRlbmRzIFN0YW5kYXJkU2hhZGVyUGFydFxuICovXG5leHBvcnQgY2xhc3MgRW5kU2hhZGVyIGV4dGVuZHMgU3RhbmRhcmRTaGFkZXJQYXJ0IHtcbiAgc3RhdGljIF9faW5zdGFuY2U6IEVuZFNoYWRlcjtcbiAgcHVibGljIHN0YXRpYyByZWFkb25seSBtYXRlcmlhbEVsZW1lbnQgPSBTaGFkZXJOb2RlLlBCUlNoYWRpbmc7XG5cbiAgLyoqXG4gICAqIFByaXZhdGUgY29uc3RydWN0b3IgdG8gZW5mb3JjZSBzaW5nbGV0b24gcGF0dGVybi5cbiAgICovXG4gIHByaXZhdGUgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaW5nbGV0b24gaW5zdGFuY2Ugb2YgRW5kU2hhZGVyLlxuICAgKiBDcmVhdGVzIGEgbmV3IGluc3RhbmNlIGlmIG9uZSBkb2Vzbid0IGV4aXN0LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIEVuZFNoYWRlciBpbnN0YW5jZVxuICAgKi9cbiAgc3RhdGljIGdldEluc3RhbmNlKCk6IEVuZFNoYWRlciB7XG4gICAgaWYgKCF0aGlzLl9faW5zdGFuY2UpIHtcbiAgICAgIHRoaXMuX19pbnN0YW5jZSA9IG5ldyBFbmRTaGFkZXIoKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19pbnN0YW5jZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggc2hhZGVyIGZ1bmN0aW9uIGRlZmluaXRpb25zIGZvciBwb3NpdGlvbiBvdXRwdXQuXG4gICAqIFJldHVybnMgYXBwcm9wcmlhdGUgZnVuY3Rpb24gZGVmaW5pdGlvbiBiYXNlZCBvbiB0aGUgY3VycmVudCByZW5kZXIgYmFja2VuZCAoV2ViR0wvV2ViR1BVKS5cbiAgICpcbiAgICogQHJldHVybnMgU2hhZGVyIGNvZGUgc3RyaW5nIGNvbnRhaW5pbmcgdGhlIG91dFBvc2l0aW9uIGZ1bmN0aW9uIGRlZmluaXRpb25cbiAgICovXG4gIGdldFZlcnRleFNoYWRlckRlZmluaXRpb25zKGVuZ2luZTogRW5naW5lKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIHJldHVybiBgXG4gICAgICBmbiBvdXRQb3NpdGlvbihpblBvc2l0aW9uOiB2ZWM0PGYzMj4pIHtcbiAgICAgICAgb3V0cHV0LnBvc2l0aW9uID0gaW5Qb3NpdGlvbjtcbiAgICAgIH1cbiAgICAgIGA7XG4gICAgfVxuICAgIHJldHVybiBgXG4gICAgICB2b2lkIG91dFBvc2l0aW9uKGluIHZlYzQgaW5Qb3NpdGlvbikge1xuICAgICAgICBnbF9Qb3NpdGlvbiA9IGluUG9zaXRpb247XG4gICAgICB9XG4gICAgICBgO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBzaGFkZXIgYm9keSBjb2RlLlxuICAgKiBDdXJyZW50bHkgcmV0dXJucyBlbXB0eSBzdHJpbmcgYXMgbm8gYWRkaXRpb25hbCB2ZXJ0ZXggcHJvY2Vzc2luZyBpcyBuZWVkZWQuXG4gICAqXG4gICAqIEByZXR1cm5zIEVtcHR5IHNoYWRlciBib2R5IHN0cmluZ1xuICAgKi9cbiAgZ2V0IHZlcnRleFNoYWRlckJvZHkoKSB7XG4gICAgcmV0dXJuIGBcblxuICAgIGA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwvZnJhZ21lbnQgc2hhZGVyIGZ1bmN0aW9uIGRlZmluaXRpb25zIGZvciBjb2xvciBvdXRwdXQgYW5kIGRpc2NhcmQuXG4gICAqIFJldHVybnMgYXBwcm9wcmlhdGUgZnVuY3Rpb24gZGVmaW5pdGlvbiBiYXNlZCBvbiB0aGUgY3VycmVudCByZW5kZXIgYmFja2VuZCAoV2ViR0wvV2ViR1BVKS5cbiAgICpcbiAgICogQHJldHVybnMgU2hhZGVyIGNvZGUgc3RyaW5nIGNvbnRhaW5pbmcgdGhlIG91dENvbG9yIGFuZCBjb25kaXRpb25hbERpc2NhcmQgZnVuY3Rpb24gZGVmaW5pdGlvbnNcbiAgICovXG4gIGdldFBpeGVsU2hhZGVyRGVmaW5pdGlvbnMoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgcmV0dXJuIGBcbiAgICAgIGZuIG91dENvbG9yKGluQ29sb3I6IHZlYzQ8ZjMyPikge1xuICAgICAgICBydDAgPSBpbkNvbG9yO1xuICAgICAgfVxuICAgICAgYDtcbiAgICB9XG4gICAgcmV0dXJuIGBcbiAgICAgIHZvaWQgb3V0Q29sb3IoaW4gdmVjNCBpbkNvbG9yKSB7XG4gICAgICAgIHJ0MCA9IGluQ29sb3I7XG4gICAgICB9XG4gICAgICBgO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHBpeGVsL2ZyYWdtZW50IHNoYWRlciBib2R5IGNvZGUuXG4gICAqIEN1cnJlbnRseSByZXR1cm5zIGVtcHR5IHN0cmluZyBhcyBubyBhZGRpdGlvbmFsIGZyYWdtZW50IHByb2Nlc3NpbmcgaXMgbmVlZGVkLlxuICAgKlxuICAgKiBAcmV0dXJucyBFbXB0eSBzaGFkZXIgYm9keSBzdHJpbmdcbiAgICovXG4gIGdldFBpeGVsU2hhZGVyQm9keSgpIHtcbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYXR0cmlidXRlIG5hbWVzIHJlcXVpcmVkIGJ5IHRoaXMgc2hhZGVyIHBhcnQuXG4gICAqIEVuZFNoYWRlciBkb2Vzbid0IHJlcXVpcmUgYW55IHNwZWNpZmljIHZlcnRleCBhdHRyaWJ1dGVzLlxuICAgKlxuICAgKiBAcmV0dXJucyBFbXB0eSBhcnJheSBvZiBhdHRyaWJ1dGUgbmFtZXNcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVOYW1lcygpOiBBdHRyaWJ1dGVOYW1lcyB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBhdHRyaWJ1dGUgc2VtYW50aWNzIHJlcXVpcmVkIGJ5IHRoaXMgc2hhZGVyIHBhcnQuXG4gICAqIEVuZFNoYWRlciBkb2Vzbid0IHJlcXVpcmUgYW55IHNwZWNpZmljIHZlcnRleCBhdHRyaWJ1dGUgc2VtYW50aWNzLlxuICAgKlxuICAgKiBAcmV0dXJucyBFbXB0eSBhcnJheSBvZiB2ZXJ0ZXggYXR0cmlidXRlIGVudW1zXG4gICAqL1xuICBnZXQgYXR0cmlidXRlU2VtYW50aWNzKCk6IEFycmF5PFZlcnRleEF0dHJpYnV0ZUVudW0+IHtcbiAgICByZXR1cm4gW107XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYXR0cmlidXRlIGNvbXBvc2l0aW9ucyByZXF1aXJlZCBieSB0aGlzIHNoYWRlciBwYXJ0LlxuICAgKiBFbmRTaGFkZXIgZG9lc24ndCByZXF1aXJlIGFueSBzcGVjaWZpYyBhdHRyaWJ1dGUgY29tcG9zaXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBFbXB0eSBhcnJheSBvZiBjb21wb3NpdGlvbiB0eXBlIGVudW1zXG4gICAqL1xuICBnZXQgYXR0cmlidXRlQ29tcG9zaXRpb25zKCk6IEFycmF5PENvbXBvc2l0aW9uVHlwZUVudW0+IHtcbiAgICByZXR1cm4gW107XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFDQSxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLGtCQUFrQjtBQUkzQixTQUFTLDBCQUEwQjtBQVM1QixJQUFNLGFBQU4sTUFBTSxtQkFBa0IsbUJBQW1CO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPeEMsY0FBYztBQUNwQixVQUFNO0FBQUEsRUFDUjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsT0FBTyxjQUF5QjtBQUM5QixRQUFJLENBQUMsS0FBS0EsSUFBWTtBQUNwQixXQUFLQSxLQUFhLElBQUksV0FBVTtBQUFBLElBQ2xDO0FBQ0EsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDJCQUEyQixRQUFnQjtBQUN6QyxRQUFJLE9BQU8sWUFBWSx5QkFBeUIsY0FBYyxRQUFRO0FBQ3BFLGFBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLElBS1Q7QUFDQSxXQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLG1CQUFtQjtBQUNyQixXQUFPO0FBQUE7QUFBQTtBQUFBLEVBR1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDBCQUEwQixRQUFnQjtBQUN4QyxRQUFJLE9BQU8sWUFBWSx5QkFBeUIsY0FBYyxRQUFRO0FBQ3BFLGFBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLElBS1Q7QUFDQSxXQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxxQkFBcUI7QUFDbkIsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksaUJBQWlDO0FBQ25DLFdBQU8sQ0FBQztBQUFBLEVBQ1Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUkscUJBQWlEO0FBQ25ELFdBQU8sQ0FBQztBQUFBLEVBQ1Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLElBQUksd0JBQW9EO0FBQ3RELFdBQU8sQ0FBQztBQUFBLEVBQ1Y7QUFDRjtBQXJIYSxXQUVZLGtCQUFrQixXQUFXO0FBRi9DLElBQU0sWUFBTjsiLAogICJuYW1lcyI6IFsiX19pbnN0YW5jZSJdCn0K
