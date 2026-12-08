// src/foundation/materials/nodes/SplitVectorShaderNode.ts
import SplitVectorShaderityObjectGLSL_ from "../../../webgl/shaderity_shaders/nodes/SplitVector.glsl.js";
import SplitVectorShaderityObjectWGSL_ from "../../../webgpu/shaderity_shaders/nodes/SplitVector.wgsl.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { AbstractShaderNode } from "../core/AbstractShaderNode.js";
var SplitVectorShaderityObjectGLSL = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? SplitVectorShaderityObjectGLSL_ : void 0;
var SplitVectorShaderityObjectWGSL = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? SplitVectorShaderityObjectWGSL_ : void 0;
var SplitVectorShaderNode = class extends AbstractShaderNode {
  /**
   * Creates a new SplitVectorShaderNode instance.
   * Sets up input and output connections for vector splitting operations.
   *
   * @param componentType - The component type (Float, Int, or UnsignedInt). Defaults to Float.
   *
   * Inputs:
   * - xyzw: Vec4 input for 4-component vectors
   * - xyz: Vec3 input for 3-component vectors
   * - xy: Vec2 input for 2-component vectors
   *
   * Outputs:
   * - xyz: Vec3 output (first 3 components)
   * - xy: Vec2 output (first 2 components)
   * - zw: Vec2 output (last 2 components of vec4)
   * - x, y, z, w: Individual scalar components
   */
  constructor(componentType = ComponentType.Float) {
    super("splitVector", {
      codeGLSL: SplitVectorShaderityObjectGLSL.code,
      codeWGSL: SplitVectorShaderityObjectWGSL.code
    });
    this.Bt = componentType;
    this.cs.push({
      compositionType: CompositionType.Vec4,
      componentType,
      name: "xyzw"
    });
    this.cs.push({
      compositionType: CompositionType.Vec3,
      componentType,
      name: "xyz"
    });
    this.cs.push({
      compositionType: CompositionType.Vec2,
      componentType,
      name: "xy"
    });
    this.fs.push({
      compositionType: CompositionType.Vec3,
      componentType,
      name: "xyz"
    });
    this.fs.push({
      compositionType: CompositionType.Vec2,
      componentType,
      name: "xy"
    });
    this.fs.push({
      compositionType: CompositionType.Vec2,
      componentType,
      name: "zw"
    });
    this.fs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "x"
    });
    this.fs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "y"
    });
    this.fs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "z"
    });
    this.fs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "w"
    });
  }
  /**
   * Gets the derivative shader function name based on the connected input type and component type.
   * For WebGPU, returns specialized function names (splitVectorXYZW, splitVectorXYZ, splitVectorXY)
   * based on which input is connected, with type suffix (I32, U32) for non-float types.
   * For WebGL, returns the base function name.
   *
   * @returns The appropriate shader function name for the current input connection and render backend
   * @throws {Error} When no valid input connection is found in WebGPU mode
   */
  getShaderFunctionNameDerivative(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      let typeSuffix = "";
      if (this.Bt === ComponentType.Int) {
        typeSuffix = "I32";
      } else if (this.Bt === ComponentType.UnsignedInt) {
        typeSuffix = "U32";
      }
      for (const inputConnection of this.inputConnections) {
        if (inputConnection != null) {
          if (inputConnection.inputNameOfThis === "xyzw") {
            return `${this.es}XYZW${typeSuffix}`;
          }
          if (inputConnection.inputNameOfThis === "xyz") {
            return `${this.es}XYZ${typeSuffix}`;
          }
          if (inputConnection.inputNameOfThis === "xy") {
            return `${this.es}XY${typeSuffix}`;
          }
        }
      }
      throw new Error("Not implemented");
    }
    return this.es;
  }
  /**
   * Generates shader code for calling the split vector function with appropriate input and output handling.
   * Creates dummy variables for unused outputs and maps connected outputs to their proper variable names.
   * Handles differences between WebGL/GLSL and WebGPU/WGSL syntax, including reference parameters for WebGPU.
   *
   * @param i - The index of the current shader node call
   * @param shaderNode - The shader node instance (unused in this implementation)
   * @param functionName - The name of the shader function to call
   * @param varInputNames - Array of input variable names for each call
   * @param varOutputNames - Array of output variable names for each call
   * @returns The generated shader code string for the function call
   */
  /**
   * Generates shader code for calling the split vector function.
   * ShaderGraphResolver already orders varOutputNames to match output socket order and generates
   * dummy variables for unconnected outputs, so we simply use them directly.
   * This node only needs custom handling for selecting the correct input (xyzw, xyz, or xy).
   *
   * @param engine - The engine instance
   * @param i - The index of the current shader node call
   * @param _shaderNode - The shader node instance (unused in this implementation)
   * @param functionName - The name of the shader function to call
   * @param varInputNames - Array of input variable names for each call
   * @param varOutputNames - Array of output variable names for each call (already ordered by ShaderGraphResolver)
   * @returns The generated shader code string for the function call
   */
  makeCallStatement(engine, i, _shaderNode, functionName, varInputNames, varOutputNames) {
    let str = "";
    if (varInputNames[i].length > 0 && varOutputNames[i].length > 0) {
      let inputIndex = 0;
      for (let j = 0; j < this.inputConnections.length; j++) {
        if (this.inputConnections[j] != null) {
          inputIndex = j;
          break;
        }
      }
      const outputArguments = [...varOutputNames[i]];
      if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
        for (let j = 0; j < outputArguments.length; j++) {
          outputArguments[j] = `&${outputArguments[j]}`;
        }
      }
      str += `${functionName}(`;
      const inputName = varInputNames[i][inputIndex];
      str += inputName;
      str += `, ${outputArguments.join(", ")}`;
      str += ");\n";
    }
    return str;
  }
};
export {
  SplitVectorShaderNode
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL25vZGVzL1NwbGl0VmVjdG9yU2hhZGVyTm9kZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IFNwbGl0VmVjdG9yU2hhZGVyaXR5T2JqZWN0R0xTTF8gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvbm9kZXMvU3BsaXRWZWN0b3IuZ2xzbCc7XG5pbXBvcnQgU3BsaXRWZWN0b3JTaGFkZXJpdHlPYmplY3RXR1NMXyBmcm9tICcuLi8uLi8uLi93ZWJncHUvc2hhZGVyaXR5X3NoYWRlcnMvbm9kZXMvU3BsaXRWZWN0b3Iud2dzbCc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlLCB0eXBlIENvbXBvbmVudFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IEFic3RyYWN0U2hhZGVyTm9kZSB9IGZyb20gJy4uL2NvcmUvQWJzdHJhY3RTaGFkZXJOb2RlJztcblxuLy8gU2hhZGVycyBvZiBhIGJhY2tlbmQgZXhjbHVkZWQgYXQgYnVpbGQgdGltZSAoc2VlIHNyYy9iYWNrZW5kRmxhZ3MuZC50cykgYXJlIGRyb3BwZWQgYnkgdGhlIGJ1bmRsZXIuXG5jb25zdCBTcGxpdFZlY3RvclNoYWRlcml0eU9iamVjdEdMU0wgPVxuICB0eXBlb2YgX19STl9XRUJHTF9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdMX18gPyBTcGxpdFZlY3RvclNoYWRlcml0eU9iamVjdEdMU0xfIDogdW5kZWZpbmVkO1xuY29uc3QgU3BsaXRWZWN0b3JTaGFkZXJpdHlPYmplY3RXR1NMID1cbiAgdHlwZW9mIF9fUk5fV0VCR1BVX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR1BVX18gPyBTcGxpdFZlY3RvclNoYWRlcml0eU9iamVjdFdHU0xfIDogdW5kZWZpbmVkO1xuXG4vKipcbiAqIEEgc2hhZGVyIG5vZGUgdGhhdCBzcGxpdHMgdmVjdG9yIGlucHV0cyBpbnRvIHRoZWlyIGluZGl2aWR1YWwgY29tcG9uZW50cyBvciBzbWFsbGVyIHZlY3RvcnMuXG4gKiBUaGlzIG5vZGUgY2FuIHRha2UgdmVjNCwgdmVjMywgb3IgdmVjMiBpbnB1dHMgYW5kIG91dHB1dCB2YXJpb3VzIGNvbWJpbmF0aW9ucyBvZiB0aGVpciBjb21wb25lbnRzXG4gKiBpbmNsdWRpbmcgaW5kaXZpZHVhbCBzY2FsYXJzICh4LCB5LCB6LCB3KSBhbmQgc21hbGxlciB2ZWN0b3JzICh4eSwgencsIHh5eikuXG4gKlxuICogU3VwcG9ydHMgYm90aCBXZWJHTC9HTFNMIGFuZCBXZWJHUFUvV0dTTCBzaGFkZXIgY29tcGlsYXRpb24uXG4gKiBTdXBwb3J0cyBmbG9hdCwgaW50LCBhbmQgdWludCBjb21wb25lbnQgdHlwZXMuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IHNwbGl0Tm9kZSA9IG5ldyBTcGxpdFZlY3RvclNoYWRlck5vZGUoQ29tcG9uZW50VHlwZS5GbG9hdCk7XG4gKiAvLyBDb25uZWN0IGEgdmVjNCBpbnB1dCB0byBnZXQgeCwgeSwgeiwgdyBjb21wb25lbnRzIHNlcGFyYXRlbHlcbiAqIC8vIE9yIGNvbm5lY3QgdmVjMyBpbnB1dCB0byBnZXQgeHl6LCB4eSBjb21wb25lbnRzXG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIFNwbGl0VmVjdG9yU2hhZGVyTm9kZSBleHRlbmRzIEFic3RyYWN0U2hhZGVyTm9kZSB7XG4gIHByaXZhdGUgX19jb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlRW51bTtcblxuICAvKipcbiAgICogQ3JlYXRlcyBhIG5ldyBTcGxpdFZlY3RvclNoYWRlck5vZGUgaW5zdGFuY2UuXG4gICAqIFNldHMgdXAgaW5wdXQgYW5kIG91dHB1dCBjb25uZWN0aW9ucyBmb3IgdmVjdG9yIHNwbGl0dGluZyBvcGVyYXRpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gY29tcG9uZW50VHlwZSAtIFRoZSBjb21wb25lbnQgdHlwZSAoRmxvYXQsIEludCwgb3IgVW5zaWduZWRJbnQpLiBEZWZhdWx0cyB0byBGbG9hdC5cbiAgICpcbiAgICogSW5wdXRzOlxuICAgKiAtIHh5enc6IFZlYzQgaW5wdXQgZm9yIDQtY29tcG9uZW50IHZlY3RvcnNcbiAgICogLSB4eXo6IFZlYzMgaW5wdXQgZm9yIDMtY29tcG9uZW50IHZlY3RvcnNcbiAgICogLSB4eTogVmVjMiBpbnB1dCBmb3IgMi1jb21wb25lbnQgdmVjdG9yc1xuICAgKlxuICAgKiBPdXRwdXRzOlxuICAgKiAtIHh5ejogVmVjMyBvdXRwdXQgKGZpcnN0IDMgY29tcG9uZW50cylcbiAgICogLSB4eTogVmVjMiBvdXRwdXQgKGZpcnN0IDIgY29tcG9uZW50cylcbiAgICogLSB6dzogVmVjMiBvdXRwdXQgKGxhc3QgMiBjb21wb25lbnRzIG9mIHZlYzQpXG4gICAqIC0geCwgeSwgeiwgdzogSW5kaXZpZHVhbCBzY2FsYXIgY29tcG9uZW50c1xuICAgKi9cbiAgY29uc3RydWN0b3IoY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZUVudW0gPSBDb21wb25lbnRUeXBlLkZsb2F0KSB7XG4gICAgc3VwZXIoJ3NwbGl0VmVjdG9yJywge1xuICAgICAgY29kZUdMU0w6IFNwbGl0VmVjdG9yU2hhZGVyaXR5T2JqZWN0R0xTTC5jb2RlLFxuICAgICAgY29kZVdHU0w6IFNwbGl0VmVjdG9yU2hhZGVyaXR5T2JqZWN0V0dTTC5jb2RlLFxuICAgIH0pO1xuXG4gICAgdGhpcy5fX2NvbXBvbmVudFR5cGUgPSBjb21wb25lbnRUeXBlO1xuXG4gICAgdGhpcy5fX2lucHV0cy5wdXNoKHtcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzQsXG4gICAgICBjb21wb25lbnRUeXBlOiBjb21wb25lbnRUeXBlLFxuICAgICAgbmFtZTogJ3h5encnLFxuICAgIH0pO1xuICAgIHRoaXMuX19pbnB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4eXonLFxuICAgIH0pO1xuICAgIHRoaXMuX19pbnB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4eScsXG4gICAgfSk7XG5cbiAgICB0aGlzLl9fb3V0cHV0cy5wdXNoKHtcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICBjb21wb25lbnRUeXBlOiBjb21wb25lbnRUeXBlLFxuICAgICAgbmFtZTogJ3h5eicsXG4gICAgfSk7XG4gICAgdGhpcy5fX291dHB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4eScsXG4gICAgfSk7XG4gICAgdGhpcy5fX291dHB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd6dycsXG4gICAgfSk7XG4gICAgdGhpcy5fX291dHB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICBjb21wb25lbnRUeXBlOiBjb21wb25lbnRUeXBlLFxuICAgICAgbmFtZTogJ3gnLFxuICAgIH0pO1xuICAgIHRoaXMuX19vdXRwdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd5JyxcbiAgICB9KTtcbiAgICB0aGlzLl9fb3V0cHV0cy5wdXNoKHtcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgIGNvbXBvbmVudFR5cGU6IGNvbXBvbmVudFR5cGUsXG4gICAgICBuYW1lOiAneicsXG4gICAgfSk7XG4gICAgdGhpcy5fX291dHB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICBjb21wb25lbnRUeXBlOiBjb21wb25lbnRUeXBlLFxuICAgICAgbmFtZTogJ3cnLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGRlcml2YXRpdmUgc2hhZGVyIGZ1bmN0aW9uIG5hbWUgYmFzZWQgb24gdGhlIGNvbm5lY3RlZCBpbnB1dCB0eXBlIGFuZCBjb21wb25lbnQgdHlwZS5cbiAgICogRm9yIFdlYkdQVSwgcmV0dXJucyBzcGVjaWFsaXplZCBmdW5jdGlvbiBuYW1lcyAoc3BsaXRWZWN0b3JYWVpXLCBzcGxpdFZlY3RvclhZWiwgc3BsaXRWZWN0b3JYWSlcbiAgICogYmFzZWQgb24gd2hpY2ggaW5wdXQgaXMgY29ubmVjdGVkLCB3aXRoIHR5cGUgc3VmZml4IChJMzIsIFUzMikgZm9yIG5vbi1mbG9hdCB0eXBlcy5cbiAgICogRm9yIFdlYkdMLCByZXR1cm5zIHRoZSBiYXNlIGZ1bmN0aW9uIG5hbWUuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBhcHByb3ByaWF0ZSBzaGFkZXIgZnVuY3Rpb24gbmFtZSBmb3IgdGhlIGN1cnJlbnQgaW5wdXQgY29ubmVjdGlvbiBhbmQgcmVuZGVyIGJhY2tlbmRcbiAgICogQHRocm93cyB7RXJyb3J9IFdoZW4gbm8gdmFsaWQgaW5wdXQgY29ubmVjdGlvbiBpcyBmb3VuZCBpbiBXZWJHUFUgbW9kZVxuICAgKi9cbiAgZ2V0U2hhZGVyRnVuY3Rpb25OYW1lRGVyaXZhdGl2ZShlbmdpbmU6IEVuZ2luZSkge1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBsZXQgdHlwZVN1ZmZpeCA9ICcnO1xuICAgICAgaWYgKHRoaXMuX19jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkludCkge1xuICAgICAgICB0eXBlU3VmZml4ID0gJ0kzMic7XG4gICAgICB9IGVsc2UgaWYgKHRoaXMuX19jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50KSB7XG4gICAgICAgIHR5cGVTdWZmaXggPSAnVTMyJztcbiAgICAgIH1cblxuICAgICAgZm9yIChjb25zdCBpbnB1dENvbm5lY3Rpb24gb2YgdGhpcy5pbnB1dENvbm5lY3Rpb25zKSB7XG4gICAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24gIT0gbnVsbCkge1xuICAgICAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24uaW5wdXROYW1lT2ZUaGlzID09PSAneHl6dycpIHtcbiAgICAgICAgICAgIHJldHVybiBgJHt0aGlzLl9fc2hhZGVyRnVuY3Rpb25OYW1lfVhZWlcke3R5cGVTdWZmaXh9YDtcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbi5pbnB1dE5hbWVPZlRoaXMgPT09ICd4eXonKSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7dGhpcy5fX3NoYWRlckZ1bmN0aW9uTmFtZX1YWVoke3R5cGVTdWZmaXh9YDtcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbi5pbnB1dE5hbWVPZlRoaXMgPT09ICd4eScpIHtcbiAgICAgICAgICAgIHJldHVybiBgJHt0aGlzLl9fc2hhZGVyRnVuY3Rpb25OYW1lfVhZJHt0eXBlU3VmZml4fWA7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ05vdCBpbXBsZW1lbnRlZCcpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5fX3NoYWRlckZ1bmN0aW9uTmFtZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgc2hhZGVyIGNvZGUgZm9yIGNhbGxpbmcgdGhlIHNwbGl0IHZlY3RvciBmdW5jdGlvbiB3aXRoIGFwcHJvcHJpYXRlIGlucHV0IGFuZCBvdXRwdXQgaGFuZGxpbmcuXG4gICAqIENyZWF0ZXMgZHVtbXkgdmFyaWFibGVzIGZvciB1bnVzZWQgb3V0cHV0cyBhbmQgbWFwcyBjb25uZWN0ZWQgb3V0cHV0cyB0byB0aGVpciBwcm9wZXIgdmFyaWFibGUgbmFtZXMuXG4gICAqIEhhbmRsZXMgZGlmZmVyZW5jZXMgYmV0d2VlbiBXZWJHTC9HTFNMIGFuZCBXZWJHUFUvV0dTTCBzeW50YXgsIGluY2x1ZGluZyByZWZlcmVuY2UgcGFyYW1ldGVycyBmb3IgV2ViR1BVLlxuICAgKlxuICAgKiBAcGFyYW0gaSAtIFRoZSBpbmRleCBvZiB0aGUgY3VycmVudCBzaGFkZXIgbm9kZSBjYWxsXG4gICAqIEBwYXJhbSBzaGFkZXJOb2RlIC0gVGhlIHNoYWRlciBub2RlIGluc3RhbmNlICh1bnVzZWQgaW4gdGhpcyBpbXBsZW1lbnRhdGlvbilcbiAgICogQHBhcmFtIGZ1bmN0aW9uTmFtZSAtIFRoZSBuYW1lIG9mIHRoZSBzaGFkZXIgZnVuY3Rpb24gdG8gY2FsbFxuICAgKiBAcGFyYW0gdmFySW5wdXROYW1lcyAtIEFycmF5IG9mIGlucHV0IHZhcmlhYmxlIG5hbWVzIGZvciBlYWNoIGNhbGxcbiAgICogQHBhcmFtIHZhck91dHB1dE5hbWVzIC0gQXJyYXkgb2Ygb3V0cHV0IHZhcmlhYmxlIG5hbWVzIGZvciBlYWNoIGNhbGxcbiAgICogQHJldHVybnMgVGhlIGdlbmVyYXRlZCBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBmdW5jdGlvbiBjYWxsXG4gICAqL1xuICAvKipcbiAgICogR2VuZXJhdGVzIHNoYWRlciBjb2RlIGZvciBjYWxsaW5nIHRoZSBzcGxpdCB2ZWN0b3IgZnVuY3Rpb24uXG4gICAqIFNoYWRlckdyYXBoUmVzb2x2ZXIgYWxyZWFkeSBvcmRlcnMgdmFyT3V0cHV0TmFtZXMgdG8gbWF0Y2ggb3V0cHV0IHNvY2tldCBvcmRlciBhbmQgZ2VuZXJhdGVzXG4gICAqIGR1bW15IHZhcmlhYmxlcyBmb3IgdW5jb25uZWN0ZWQgb3V0cHV0cywgc28gd2Ugc2ltcGx5IHVzZSB0aGVtIGRpcmVjdGx5LlxuICAgKiBUaGlzIG5vZGUgb25seSBuZWVkcyBjdXN0b20gaGFuZGxpbmcgZm9yIHNlbGVjdGluZyB0aGUgY29ycmVjdCBpbnB1dCAoeHl6dywgeHl6LCBvciB4eSkuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBpIC0gVGhlIGluZGV4IG9mIHRoZSBjdXJyZW50IHNoYWRlciBub2RlIGNhbGxcbiAgICogQHBhcmFtIF9zaGFkZXJOb2RlIC0gVGhlIHNoYWRlciBub2RlIGluc3RhbmNlICh1bnVzZWQgaW4gdGhpcyBpbXBsZW1lbnRhdGlvbilcbiAgICogQHBhcmFtIGZ1bmN0aW9uTmFtZSAtIFRoZSBuYW1lIG9mIHRoZSBzaGFkZXIgZnVuY3Rpb24gdG8gY2FsbFxuICAgKiBAcGFyYW0gdmFySW5wdXROYW1lcyAtIEFycmF5IG9mIGlucHV0IHZhcmlhYmxlIG5hbWVzIGZvciBlYWNoIGNhbGxcbiAgICogQHBhcmFtIHZhck91dHB1dE5hbWVzIC0gQXJyYXkgb2Ygb3V0cHV0IHZhcmlhYmxlIG5hbWVzIGZvciBlYWNoIGNhbGwgKGFscmVhZHkgb3JkZXJlZCBieSBTaGFkZXJHcmFwaFJlc29sdmVyKVxuICAgKiBAcmV0dXJucyBUaGUgZ2VuZXJhdGVkIHNoYWRlciBjb2RlIHN0cmluZyBmb3IgdGhlIGZ1bmN0aW9uIGNhbGxcbiAgICovXG4gIG1ha2VDYWxsU3RhdGVtZW50KFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGk6IG51bWJlcixcbiAgICBfc2hhZGVyTm9kZTogQWJzdHJhY3RTaGFkZXJOb2RlLFxuICAgIGZ1bmN0aW9uTmFtZTogc3RyaW5nLFxuICAgIHZhcklucHV0TmFtZXM6IHN0cmluZ1tdW10sXG4gICAgdmFyT3V0cHV0TmFtZXM6IHN0cmluZ1tdW11cbiAgKTogc3RyaW5nIHtcbiAgICBsZXQgc3RyID0gJyc7XG4gICAgaWYgKHZhcklucHV0TmFtZXNbaV0ubGVuZ3RoID4gMCAmJiB2YXJPdXRwdXROYW1lc1tpXS5sZW5ndGggPiAwKSB7XG4gICAgICAvLyBEZXRlcm1pbmUgd2hpY2ggaW5wdXQgaW5kZXggdG8gdXNlIGJhc2VkIG9uIGFjdHVhbCBjb25uZWN0aW9uc1xuICAgICAgLy8gSW5wdXQgaW5kaWNlczogMDogeHl6dywgMTogeHl6LCAyOiB4eVxuICAgICAgbGV0IGlucHV0SW5kZXggPSAwOyAvLyBkZWZhdWx0IHRvIHh5endcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgdGhpcy5pbnB1dENvbm5lY3Rpb25zLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGlmICh0aGlzLmlucHV0Q29ubmVjdGlvbnNbal0gIT0gbnVsbCkge1xuICAgICAgICAgIGlucHV0SW5kZXggPSBqO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIFVzZSB2YXJPdXRwdXROYW1lcyBkaXJlY3RseSAtIFNoYWRlckdyYXBoUmVzb2x2ZXIgYWxyZWFkeSBvcmRlcnMgdGhlbSBjb3JyZWN0bHlcbiAgICAgIC8vIGFuZCBnZW5lcmF0ZXMgZHVtbXkgdmFyaWFibGVzIGZvciB1bmNvbm5lY3RlZCBvdXRwdXRzXG4gICAgICBjb25zdCBvdXRwdXRBcmd1bWVudHMgPSBbLi4udmFyT3V0cHV0TmFtZXNbaV1dO1xuICAgICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBvdXRwdXRBcmd1bWVudHMubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgICBvdXRwdXRBcmd1bWVudHNbal0gPSBgJiR7b3V0cHV0QXJndW1lbnRzW2pdfWA7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ2FsbCBub2RlIGZ1bmN0aW9uc1xuICAgICAgc3RyICs9IGAke2Z1bmN0aW9uTmFtZX0oYDtcbiAgICAgIGNvbnN0IGlucHV0TmFtZSA9IHZhcklucHV0TmFtZXNbaV1baW5wdXRJbmRleF07XG4gICAgICBzdHIgKz0gaW5wdXROYW1lO1xuICAgICAgc3RyICs9IGAsICR7b3V0cHV0QXJndW1lbnRzLmpvaW4oJywgJyl9YDtcbiAgICAgIHN0ciArPSAnKTtcXG4nO1xuICAgIH1cblxuICAgIHJldHVybiBzdHI7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxPQUFPLHFDQUFxQztBQUM1QyxPQUFPLHFDQUFxQztBQUM1QyxTQUFTLHFCQUE2QztBQUN0RCxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLDBCQUEwQjtBQUduQyxJQUFNLGlDQUNKLE9BQU8saUJBQWlCLGVBQWUsZUFBZSxrQ0FBa0M7QUFDMUYsSUFBTSxpQ0FDSixPQUFPLGtCQUFrQixlQUFlLGdCQUFnQixrQ0FBa0M7QUFpQnJGLElBQU0sd0JBQU4sY0FBb0MsbUJBQW1CO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBb0I1RCxZQUFZLGdCQUFtQyxjQUFjLE9BQU87QUFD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SyxlQUFlLENBQUMsRUFBRSxTQUFTLEdBQUc7QUFHL0QsVUFBSSxhQUFhO0FBQ2pCLGVBQVMsSUFBSSxHQUFHLElBQUksS0FBSyxpQkFBaUIsUUFBUSxLQUFLO0FBQ3JELFlBQUksS0FBSyxpQkFBaUIsQ0FBQyxLQUFLLE1BQU07QUFDcEMsdUJBQWE7QUFDYjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBSUEsWUFBTSxrQkFBa0IsQ0FBQyxHQUFHLGVBQWUsQ0FBQyxDQUFDO0FBQzdDLFVBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsaUJBQVMsSUFBSSxHQUFHLElBQUksZ0JBQWdCLFFBQVEsS0FBSztBQUMvQywwQkFBZ0IsQ0FBQyxJQUFJLElBQUksZ0JBQWdCLENBQUMsQ0FBQztBQUFBLFFBQzdDO0FBQUEsTUFDRjtBQUdBLGFBQU8sR0FBRyxZQUFZO0FBQ3RCLFlBQU0sWUFBWSxjQUFjLENBQUMsRUFBRSxVQUFVO0FBQzdDLGFBQU87QUFDUCxhQUFPLEtBQUssZ0JBQWdCLEtBQUssSUFBSSxDQUFDO0FBQ3RDLGFBQU87QUFBQSxJQUNUO0FBRUEsV0FBTztBQUFBLEVBQ1Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19jb21wb25lbnRUeXBlIiwgIl9faW5wdXRzIiwgIl9fb3V0cHV0cyIsICJfX3NoYWRlckZ1bmN0aW9uTmFtZSJdCn0K
