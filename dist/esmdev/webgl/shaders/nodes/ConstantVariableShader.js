// src/webgl/shaders/nodes/ConstantVariableShader.ts
import { ComponentType } from "../../../foundation/definitions/ComponentType.js";
import { RenderBackend } from "../../../foundation/definitions/RenderBackend.js";
import { StandardShaderPart } from "../StandardShaderPart.js";
var ConstantVariableShader = class extends StandardShaderPart {
  /**
   * Creates a new ConstantVariableShader instance.
   *
   * @param __functionName - The name of the generated shader function
   * @param __compositionType - The composition type (scalar, vec2, vec3, vec4, etc.) of the constant
   * @param __componentType - The component type (float, int, bool) of the constant
   */
  constructor(__functionName, __compositionType, __componentType) {
    super();
    this.sF = __functionName;
    this.zt = __compositionType;
    this.Bt = __componentType;
    this.tF = "";
  }
  /**
   * Sets the constant value that will be output by the generated shader function.
   * The value is converted to the appropriate GLSL/WGSL string representation based on the component type.
   *
   * @param value - The vector value to be used as the constant. The number of components used
   *                depends on the composition type specified in the constructor.
   *
   * @example
   * ```typescript
   * // For a Vec3 float constant
   * shader.setConstantValue(Vector3.fromCopyArray([1.0, 0.5, 0.0]));
   *
   * // For a scalar int constant
   * shader.setConstantValue(Scalar.fromCopyNumber(42));
   *
   * // For a boolean constant
   * shader.setConstantValue(Scalar.fromCopyNumber(1)); // true
   * ```
   */
  setConstantValue(value) {
    let constant = "";
    if (this.Bt.isFloatingPoint()) {
      constant = value.glslStrAsFloat;
    } else if (this.Bt.isInteger()) {
      constant = value.glslStrAsInt;
    } else if (this.Bt.isUnsignedInteger()) {
      constant = value.glslStrAsUint;
    } else if (this.Bt === ComponentType.Bool) {
      constant = value.x ? "true" : "false";
    }
    this.tF = constant;
  }
  /**
   * Generates the vertex shader function definition that outputs the constant value.
   * The generated function takes an output parameter and assigns the constant value to it.
   *
   * @returns The GLSL or WGSL function definition string for the vertex shader,
   *          depending on the current render backend (WebGL or WebGPU).
   *
   * @example
   * Generated GLSL:
   * ```glsl
   * void getConstantColor(out vec3 outValue) {
   *   outValue = vec3(1.0, 0.5, 0.0);
   * }
   * ```
   *
   * Generated WGSL:
   * ```wgsl
   * fn getConstantColor(outValue: ptr<function, vec3<f32>>) {
   *   *outValue = vec3<f32>(1.0, 0.5, 0.0);
   * }
   * ```
   */
  getVertexShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
      fn ${this.sF}(
        outValue: ptr<function, ${this.zt.toWGSLType(this.Bt)}>) {
        *outValue = ${this.tF};
      }
      `;
    }
    return `
      void ${this.sF}(
        out ${this.zt.getGlslStr(this.Bt)} outValue) {
        outValue = ${this.tF};
      }
      `;
  }
  /**
   * Generates the pixel shader function definition that outputs the constant value.
   * This is identical to the vertex shader definition as constant values are the same
   * regardless of shader stage.
   *
   * @returns The GLSL or WGSL function definition string for the pixel shader,
   *          depending on the current render backend (WebGL or WebGPU).
   *
   * @example
   * Generated GLSL:
   * ```glsl
   * void getConstantColor(out vec3 outValue) {
   *   outValue = vec3(1.0, 0.5, 0.0);
   * }
   * ```
   *
   * Generated WGSL:
   * ```wgsl
   * fn getConstantColor(outValue: ptr<function, vec3<f32>>) {
   *   *outValue = vec3<f32>(1.0, 0.5, 0.0);
   * }
   * ```
   */
  getPixelShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
      fn ${this.sF}(
        outValue: ptr<function, ${this.zt.toWGSLType(this.Bt)}>) {
        *outValue = ${this.tF};
      }
      `;
    }
    return `
      void ${this.sF}(
        out ${this.zt.getGlslStr(this.Bt)} outValue) {
        outValue = ${this.tF};
      }
      `;
  }
  /**
   * Returns the attribute names required by this shader part.
   * Since this is a constant variable shader that doesn't use any vertex attributes,
   * it returns an empty array.
   *
   * @returns An empty array as no vertex attributes are needed for constant values.
   */
  get attributeNames() {
    return [];
  }
  /**
   * Returns the vertex attribute semantics required by this shader part.
   * Since this is a constant variable shader that doesn't use any vertex attributes,
   * it returns an empty array.
   *
   * @returns An empty array as no vertex attribute semantics are needed for constant values.
   */
  get attributeSemantics() {
    return [];
  }
  /**
   * Returns the attribute compositions required by this shader part.
   * Since this is a constant variable shader that doesn't use any vertex attributes,
   * it returns an empty array.
   *
   * @returns An empty array as no attribute compositions are needed for constant values.
   */
  get attributeCompositions() {
    return [];
  }
};
export {
  ConstantVariableShader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvbm9kZXMvQ29uc3RhbnRWYXJpYWJsZVNoYWRlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ29tcG9uZW50VHlwZSwgdHlwZSBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uLy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgdHlwZSB7IENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi8uLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgVmVydGV4QXR0cmlidXRlRW51bSB9IGZyb20gJy4uLy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgSVZlY3RvciB9IGZyb20gJy4uLy4uLy4uL2ZvdW5kYXRpb24vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQXR0cmlidXRlTmFtZXMgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBTdGFuZGFyZFNoYWRlclBhcnQgfSBmcm9tICcuLi9TdGFuZGFyZFNoYWRlclBhcnQnO1xuXG4vKipcbiAqIEEgc2hhZGVyIHBhcnQgdGhhdCBnZW5lcmF0ZXMgY29uc3RhbnQgdmFyaWFibGUgZnVuY3Rpb25zIGZvciBib3RoIHZlcnRleCBhbmQgcGl4ZWwgc2hhZGVycy5cbiAqIFRoaXMgY2xhc3MgY3JlYXRlcyBHTFNML1dHU0wgZnVuY3Rpb25zIHRoYXQgb3V0cHV0IGNvbnN0YW50IHZhbHVlcyBvZiBzcGVjaWZpZWQgY29tcG9zaXRpb24gYW5kIGNvbXBvbmVudCB0eXBlcy5cbiAqXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgY29uc3RhbnRTaGFkZXIgPSBuZXcgQ29uc3RhbnRWYXJpYWJsZVNoYWRlcihcbiAqICAgJ2dldENvbnN0YW50Q29sb3InLFxuICogICBDb21wb3NpdGlvblR5cGUuVmVjMyxcbiAqICAgQ29tcG9uZW50VHlwZS5GbG9hdFxuICogKTtcbiAqIGNvbnN0YW50U2hhZGVyLnNldENvbnN0YW50VmFsdWUoVmVjdG9yMy5mcm9tQ29weUFycmF5KFsxLjAsIDAuNSwgMC4wXSkpO1xuICogYGBgXG4gKi9cbmV4cG9ydCBjbGFzcyBDb25zdGFudFZhcmlhYmxlU2hhZGVyIGV4dGVuZHMgU3RhbmRhcmRTaGFkZXJQYXJ0IHtcbiAgcHJpdmF0ZSBfX2NvbnN0YW50VmFsdWVTdHIgPSAnJztcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBDb25zdGFudFZhcmlhYmxlU2hhZGVyIGluc3RhbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gX19mdW5jdGlvbk5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgZ2VuZXJhdGVkIHNoYWRlciBmdW5jdGlvblxuICAgKiBAcGFyYW0gX19jb21wb3NpdGlvblR5cGUgLSBUaGUgY29tcG9zaXRpb24gdHlwZSAoc2NhbGFyLCB2ZWMyLCB2ZWMzLCB2ZWM0LCBldGMuKSBvZiB0aGUgY29uc3RhbnRcbiAgICogQHBhcmFtIF9fY29tcG9uZW50VHlwZSAtIFRoZSBjb21wb25lbnQgdHlwZSAoZmxvYXQsIGludCwgYm9vbCkgb2YgdGhlIGNvbnN0YW50XG4gICAqL1xuICBjb25zdHJ1Y3RvcihcbiAgICBwcml2YXRlIF9fZnVuY3Rpb25OYW1lOiBzdHJpbmcsXG4gICAgcHJpdmF0ZSBfX2NvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlRW51bSxcbiAgICBwcml2YXRlIF9fY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZUVudW1cbiAgKSB7XG4gICAgc3VwZXIoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBjb25zdGFudCB2YWx1ZSB0aGF0IHdpbGwgYmUgb3V0cHV0IGJ5IHRoZSBnZW5lcmF0ZWQgc2hhZGVyIGZ1bmN0aW9uLlxuICAgKiBUaGUgdmFsdWUgaXMgY29udmVydGVkIHRvIHRoZSBhcHByb3ByaWF0ZSBHTFNML1dHU0wgc3RyaW5nIHJlcHJlc2VudGF0aW9uIGJhc2VkIG9uIHRoZSBjb21wb25lbnQgdHlwZS5cbiAgICpcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHZlY3RvciB2YWx1ZSB0byBiZSB1c2VkIGFzIHRoZSBjb25zdGFudC4gVGhlIG51bWJlciBvZiBjb21wb25lbnRzIHVzZWRcbiAgICogICAgICAgICAgICAgICAgZGVwZW5kcyBvbiB0aGUgY29tcG9zaXRpb24gdHlwZSBzcGVjaWZpZWQgaW4gdGhlIGNvbnN0cnVjdG9yLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIC8vIEZvciBhIFZlYzMgZmxvYXQgY29uc3RhbnRcbiAgICogc2hhZGVyLnNldENvbnN0YW50VmFsdWUoVmVjdG9yMy5mcm9tQ29weUFycmF5KFsxLjAsIDAuNSwgMC4wXSkpO1xuICAgKlxuICAgKiAvLyBGb3IgYSBzY2FsYXIgaW50IGNvbnN0YW50XG4gICAqIHNoYWRlci5zZXRDb25zdGFudFZhbHVlKFNjYWxhci5mcm9tQ29weU51bWJlcig0MikpO1xuICAgKlxuICAgKiAvLyBGb3IgYSBib29sZWFuIGNvbnN0YW50XG4gICAqIHNoYWRlci5zZXRDb25zdGFudFZhbHVlKFNjYWxhci5mcm9tQ29weU51bWJlcigxKSk7IC8vIHRydWVcbiAgICogYGBgXG4gICAqL1xuICBzZXRDb25zdGFudFZhbHVlKHZhbHVlOiBJVmVjdG9yKSB7XG4gICAgbGV0IGNvbnN0YW50ID0gJyc7XG4gICAgaWYgKHRoaXMuX19jb21wb25lbnRUeXBlLmlzRmxvYXRpbmdQb2ludCgpKSB7XG4gICAgICBjb25zdGFudCA9IHZhbHVlLmdsc2xTdHJBc0Zsb2F0O1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX2NvbXBvbmVudFR5cGUuaXNJbnRlZ2VyKCkpIHtcbiAgICAgIGNvbnN0YW50ID0gdmFsdWUuZ2xzbFN0ckFzSW50O1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX2NvbXBvbmVudFR5cGUuaXNVbnNpZ25lZEludGVnZXIoKSkge1xuICAgICAgY29uc3RhbnQgPSB2YWx1ZS5nbHNsU3RyQXNVaW50O1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX2NvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuQm9vbCkge1xuICAgICAgY29uc3RhbnQgPSB2YWx1ZS54ID8gJ3RydWUnIDogJ2ZhbHNlJztcbiAgICB9XG4gICAgdGhpcy5fX2NvbnN0YW50VmFsdWVTdHIgPSBjb25zdGFudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdGhlIHZlcnRleCBzaGFkZXIgZnVuY3Rpb24gZGVmaW5pdGlvbiB0aGF0IG91dHB1dHMgdGhlIGNvbnN0YW50IHZhbHVlLlxuICAgKiBUaGUgZ2VuZXJhdGVkIGZ1bmN0aW9uIHRha2VzIGFuIG91dHB1dCBwYXJhbWV0ZXIgYW5kIGFzc2lnbnMgdGhlIGNvbnN0YW50IHZhbHVlIHRvIGl0LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgR0xTTCBvciBXR1NMIGZ1bmN0aW9uIGRlZmluaXRpb24gc3RyaW5nIGZvciB0aGUgdmVydGV4IHNoYWRlcixcbiAgICogICAgICAgICAgZGVwZW5kaW5nIG9uIHRoZSBjdXJyZW50IHJlbmRlciBiYWNrZW5kIChXZWJHTCBvciBXZWJHUFUpLlxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBHZW5lcmF0ZWQgR0xTTDpcbiAgICogYGBgZ2xzbFxuICAgKiB2b2lkIGdldENvbnN0YW50Q29sb3Iob3V0IHZlYzMgb3V0VmFsdWUpIHtcbiAgICogICBvdXRWYWx1ZSA9IHZlYzMoMS4wLCAwLjUsIDAuMCk7XG4gICAqIH1cbiAgICogYGBgXG4gICAqXG4gICAqIEdlbmVyYXRlZCBXR1NMOlxuICAgKiBgYGB3Z3NsXG4gICAqIGZuIGdldENvbnN0YW50Q29sb3Iob3V0VmFsdWU6IHB0cjxmdW5jdGlvbiwgdmVjMzxmMzI+Pikge1xuICAgKiAgICpvdXRWYWx1ZSA9IHZlYzM8ZjMyPigxLjAsIDAuNSwgMC4wKTtcbiAgICogfVxuICAgKiBgYGBcbiAgICovXG4gIGdldFZlcnRleFNoYWRlckRlZmluaXRpb25zKGVuZ2luZTogRW5naW5lKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIHJldHVybiBgXG4gICAgICBmbiAke3RoaXMuX19mdW5jdGlvbk5hbWV9KFxuICAgICAgICBvdXRWYWx1ZTogcHRyPGZ1bmN0aW9uLCAke3RoaXMuX19jb21wb3NpdGlvblR5cGUudG9XR1NMVHlwZSh0aGlzLl9fY29tcG9uZW50VHlwZSl9Pikge1xuICAgICAgICAqb3V0VmFsdWUgPSAke3RoaXMuX19jb25zdGFudFZhbHVlU3RyfTtcbiAgICAgIH1cbiAgICAgIGA7XG4gICAgfVxuICAgIHJldHVybiBgXG4gICAgICB2b2lkICR7dGhpcy5fX2Z1bmN0aW9uTmFtZX0oXG4gICAgICAgIG91dCAke3RoaXMuX19jb21wb3NpdGlvblR5cGUuZ2V0R2xzbFN0cih0aGlzLl9fY29tcG9uZW50VHlwZSl9IG91dFZhbHVlKSB7XG4gICAgICAgIG91dFZhbHVlID0gJHt0aGlzLl9fY29uc3RhbnRWYWx1ZVN0cn07XG4gICAgICB9XG4gICAgICBgO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB0aGUgcGl4ZWwgc2hhZGVyIGZ1bmN0aW9uIGRlZmluaXRpb24gdGhhdCBvdXRwdXRzIHRoZSBjb25zdGFudCB2YWx1ZS5cbiAgICogVGhpcyBpcyBpZGVudGljYWwgdG8gdGhlIHZlcnRleCBzaGFkZXIgZGVmaW5pdGlvbiBhcyBjb25zdGFudCB2YWx1ZXMgYXJlIHRoZSBzYW1lXG4gICAqIHJlZ2FyZGxlc3Mgb2Ygc2hhZGVyIHN0YWdlLlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgR0xTTCBvciBXR1NMIGZ1bmN0aW9uIGRlZmluaXRpb24gc3RyaW5nIGZvciB0aGUgcGl4ZWwgc2hhZGVyLFxuICAgKiAgICAgICAgICBkZXBlbmRpbmcgb24gdGhlIGN1cnJlbnQgcmVuZGVyIGJhY2tlbmQgKFdlYkdMIG9yIFdlYkdQVSkuXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIEdlbmVyYXRlZCBHTFNMOlxuICAgKiBgYGBnbHNsXG4gICAqIHZvaWQgZ2V0Q29uc3RhbnRDb2xvcihvdXQgdmVjMyBvdXRWYWx1ZSkge1xuICAgKiAgIG91dFZhbHVlID0gdmVjMygxLjAsIDAuNSwgMC4wKTtcbiAgICogfVxuICAgKiBgYGBcbiAgICpcbiAgICogR2VuZXJhdGVkIFdHU0w6XG4gICAqIGBgYHdnc2xcbiAgICogZm4gZ2V0Q29uc3RhbnRDb2xvcihvdXRWYWx1ZTogcHRyPGZ1bmN0aW9uLCB2ZWMzPGYzMj4+KSB7XG4gICAqICAgKm91dFZhbHVlID0gdmVjMzxmMzI+KDEuMCwgMC41LCAwLjApO1xuICAgKiB9XG4gICAqIGBgYFxuICAgKi9cbiAgZ2V0UGl4ZWxTaGFkZXJEZWZpbml0aW9ucyhlbmdpbmU6IEVuZ2luZSkge1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICByZXR1cm4gYFxuICAgICAgZm4gJHt0aGlzLl9fZnVuY3Rpb25OYW1lfShcbiAgICAgICAgb3V0VmFsdWU6IHB0cjxmdW5jdGlvbiwgJHt0aGlzLl9fY29tcG9zaXRpb25UeXBlLnRvV0dTTFR5cGUodGhpcy5fX2NvbXBvbmVudFR5cGUpfT4pIHtcbiAgICAgICAgKm91dFZhbHVlID0gJHt0aGlzLl9fY29uc3RhbnRWYWx1ZVN0cn07XG4gICAgICB9XG4gICAgICBgO1xuICAgIH1cbiAgICByZXR1cm4gYFxuICAgICAgdm9pZCAke3RoaXMuX19mdW5jdGlvbk5hbWV9KFxuICAgICAgICBvdXQgJHt0aGlzLl9fY29tcG9zaXRpb25UeXBlLmdldEdsc2xTdHIodGhpcy5fX2NvbXBvbmVudFR5cGUpfSBvdXRWYWx1ZSkge1xuICAgICAgICBvdXRWYWx1ZSA9ICR7dGhpcy5fX2NvbnN0YW50VmFsdWVTdHJ9O1xuICAgICAgfVxuICAgICAgYDtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBhdHRyaWJ1dGUgbmFtZXMgcmVxdWlyZWQgYnkgdGhpcyBzaGFkZXIgcGFydC5cbiAgICogU2luY2UgdGhpcyBpcyBhIGNvbnN0YW50IHZhcmlhYmxlIHNoYWRlciB0aGF0IGRvZXNuJ3QgdXNlIGFueSB2ZXJ0ZXggYXR0cmlidXRlcyxcbiAgICogaXQgcmV0dXJucyBhbiBlbXB0eSBhcnJheS5cbiAgICpcbiAgICogQHJldHVybnMgQW4gZW1wdHkgYXJyYXkgYXMgbm8gdmVydGV4IGF0dHJpYnV0ZXMgYXJlIG5lZWRlZCBmb3IgY29uc3RhbnQgdmFsdWVzLlxuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZU5hbWVzKCk6IEF0dHJpYnV0ZU5hbWVzIHtcbiAgICByZXR1cm4gW107XG4gIH1cblxuICAvKipcbiAgICogUmV0dXJucyB0aGUgdmVydGV4IGF0dHJpYnV0ZSBzZW1hbnRpY3MgcmVxdWlyZWQgYnkgdGhpcyBzaGFkZXIgcGFydC5cbiAgICogU2luY2UgdGhpcyBpcyBhIGNvbnN0YW50IHZhcmlhYmxlIHNoYWRlciB0aGF0IGRvZXNuJ3QgdXNlIGFueSB2ZXJ0ZXggYXR0cmlidXRlcyxcbiAgICogaXQgcmV0dXJucyBhbiBlbXB0eSBhcnJheS5cbiAgICpcbiAgICogQHJldHVybnMgQW4gZW1wdHkgYXJyYXkgYXMgbm8gdmVydGV4IGF0dHJpYnV0ZSBzZW1hbnRpY3MgYXJlIG5lZWRlZCBmb3IgY29uc3RhbnQgdmFsdWVzLlxuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZVNlbWFudGljcygpOiBBcnJheTxWZXJ0ZXhBdHRyaWJ1dGVFbnVtPiB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGF0dHJpYnV0ZSBjb21wb3NpdGlvbnMgcmVxdWlyZWQgYnkgdGhpcyBzaGFkZXIgcGFydC5cbiAgICogU2luY2UgdGhpcyBpcyBhIGNvbnN0YW50IHZhcmlhYmxlIHNoYWRlciB0aGF0IGRvZXNuJ3QgdXNlIGFueSB2ZXJ0ZXggYXR0cmlidXRlcyxcbiAgICogaXQgcmV0dXJucyBhbiBlbXB0eSBhcnJheS5cbiAgICpcbiAgICogQHJldHVybnMgQW4gZW1wdHkgYXJyYXkgYXMgbm8gYXR0cmlidXRlIGNvbXBvc2l0aW9ucyBhcmUgbmVlZGVkIGZvciBjb25zdGFudCB2YWx1ZXMuXG4gICAqL1xuICBnZXQgYXR0cmlidXRlQ29tcG9zaXRpb25zKCk6IEFycmF5PENvbXBvc2l0aW9uVHlwZUVudW0+IHtcbiAgICByZXR1cm4gW107XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHFCQUE2QztBQUV0RCxTQUFTLHFCQUFxQjtBQUs5QixTQUFTLDBCQUEwQjtBQWdCNUIsSUFBTSx5QkFBTixjQUFxQyxtQkFBbUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVTdELFlBQ1UsZ0JBQ0EsbUJBQ0EsaUJBQ1I7QUFDQSxVQUFNO0FBSkUsU0FBQUEsS0FBQTtBQUNBLFNBQUFDLEtBQUE7QUFDQSxTQUFBQyxLQUFBO0FBWlYsU0FBUUMsS0FBcUI7QUFBQSxFQWU3QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFxQkEsaUJBQWlCLE9BQWdCO0FBQy9CLFFBQUksV0FBVztBQUNmLFFBQUksS0FBS0QsR0FBZ0IsZ0JBQWdCLEdBQUc7QUFDMUMsaUJBQVcsTUFBTTtBQUFBLElBQ25CLFdBQVcsS0FBS0EsR0FBZ0IsVUFBVSxHQUFHO0FBQzNDLGlCQUFXLE1BQU07QUFBQSxJQUNuQixXQUFXLEtBQUtBLEdBQWdCLGtCQUFrQixHQUFHO0FBQ25ELGlCQUFXLE1BQU07QUFBQSxJQUNuQixXQUFXLEtBQUtBLE9BQW9CLGNBQWMsTUFBTTtBQUN0RCxpQkFBVyxNQUFNLElBQUksU0FBUztBQUFBLElBQ2hDO0FBQ0EsU0FBS0MsS0FBcUI7QUFBQSxFQUM1QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUF3QkEsMkJBQTJCLFFBQWdCO0FBQ3pDLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsYUFBTztBQUFBLFdBQ0YsS0FBS0gsRUFBYztBQUFBLGtDQUNJLEtBQUtDLEdBQWtCLFdBQVcsS0FBS0MsRUFBZSxDQUFDO0FBQUEsc0JBQ25FLEtBQUtDLEVBQWtCO0FBQUE7QUFBQTtBQUFBLElBR3pDO0FBQ0EsV0FBTztBQUFBLGFBQ0UsS0FBS0gsRUFBYztBQUFBLGNBQ2xCLEtBQUtDLEdBQWtCLFdBQVcsS0FBS0MsRUFBZSxDQUFDO0FBQUEscUJBQ2hELEtBQUtDLEVBQWtCO0FBQUE7QUFBQTtBQUFBLEVBRzFDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBeUJBLDBCQUEwQixRQUFnQjtBQUN4QyxRQUFJLE9BQU8sWUFBWSx5QkFBeUIsY0FBYyxRQUFRO0FBQ3BFLGFBQU87QUFBQSxXQUNGLEtBQUtILEVBQWM7QUFBQSxrQ0FDSSxLQUFLQyxHQUFrQixXQUFXLEtBQUtDLEVBQWUsQ0FBQztBQUFBLHNCQUNuRSxLQUFLQyxFQUFrQjtBQUFBO0FBQUE7QUFBQSxJQUd6QztBQUNBLFdBQU87QUFBQSxhQUNFLEtBQUtILEVBQWM7QUFBQSxjQUNsQixLQUFLQyxHQUFrQixXQUFXLEtBQUtDLEVBQWUsQ0FBQztBQUFBLHFCQUNoRCxLQUFLQyxFQUFrQjtBQUFBO0FBQUE7QUFBQSxFQUcxQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTQSxJQUFJLGlCQUFpQztBQUNuQyxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVNBLElBQUkscUJBQWlEO0FBQ25ELFdBQU8sQ0FBQztBQUFBLEVBQ1Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsSUFBSSx3QkFBb0Q7QUFDdEQsV0FBTyxDQUFDO0FBQUEsRUFDVjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2Z1bmN0aW9uTmFtZSIsICJfX2NvbXBvc2l0aW9uVHlwZSIsICJfX2NvbXBvbmVudFR5cGUiLCAiX19jb25zdGFudFZhbHVlU3RyIl0KfQo=
