// src/foundation/materials/nodes/MergeVectorShaderNode.ts
import MergeVectorShaderityObjectGLSL_ from "../../../webgl/shaderity_shaders/nodes/MergeVector.glsl.js";
import MergeVectorShaderityObjectWGSL_ from "../../../webgpu/shaderity_shaders/nodes/MergeVector.wgsl.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { AbstractShaderNode } from "../core/AbstractShaderNode.js";
var MergeVectorShaderityObjectGLSL = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? MergeVectorShaderityObjectGLSL_ : void 0;
var MergeVectorShaderityObjectWGSL = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? MergeVectorShaderityObjectWGSL_ : void 0;
var MergeVectorShaderNode = class extends AbstractShaderNode {
  /**
   * Creates a new MergeVectorShaderNode instance.
   *
   * @param componentType - The component type (Float, Int, or UnsignedInt). Defaults to Float.
   *
   * Initializes the node with predefined inputs for various vector components
   * and outputs for different vector sizes. The node supports multiple input
   * combinations to create flexible vector merging operations.
   */
  constructor(componentType = ComponentType.Float) {
    super("mergeVector", {
      codeGLSL: MergeVectorShaderityObjectGLSL.code,
      codeWGSL: MergeVectorShaderityObjectWGSL.code
    });
    this.Bt = componentType;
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
    this.cs.push({
      compositionType: CompositionType.Vec2,
      componentType,
      name: "zw"
    });
    this.cs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "x"
    });
    this.cs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "y"
    });
    this.cs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "z"
    });
    this.cs.push({
      compositionType: CompositionType.Scalar,
      componentType,
      name: "w"
    });
    this.fs.push({
      compositionType: CompositionType.Vec4,
      componentType,
      name: "xyzw"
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
  }
  /**
   * Determines the appropriate shader function name based on connected inputs and component type.
   *
   * This method analyzes which input connections are active and returns the
   * corresponding shader function variant. Each combination of inputs requires
   * a different shader function implementation to handle the vector merging logic.
   * For WebGPU, type suffix (I32, U32) is added for non-float types.
   *
   * Supported input combinations:
   * - XYZ + W: Vec3 input with scalar W component
   * - XY + ZW: Two Vec2 inputs for XY and ZW components
   * - XY + Z + W: Vec2 input with individual Z and W scalars
   * - ZW + X + Y: Vec2 input with individual X and Y scalars
   * - X + Y + Z + W: Four individual scalar components
   *
   * @param engine - The engine instance
   * @returns The derivative function name suffix for the shader
   * @throws {Error} When the input connection pattern is not supported
   */
  getShaderFunctionNameDerivative(engine) {
    let typeSuffix = "";
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      if (this.Bt === ComponentType.Int) {
        typeSuffix = "I32";
      } else if (this.Bt === ComponentType.UnsignedInt) {
        typeSuffix = "U32";
      }
    }
    if (this.inputConnections[0] != null && this.inputConnections[6] != null) {
      return `${this.es}XYZ_W${typeSuffix}`;
    }
    if (this.inputConnections[1] != null && this.inputConnections[2] != null) {
      return `${this.es}XY_ZW${typeSuffix}`;
    }
    if (this.inputConnections[1] != null && this.inputConnections[5] != null && this.inputConnections[6] != null) {
      return `${this.es}XY_Z_W${typeSuffix}`;
    }
    if (this.inputConnections[2] != null && this.inputConnections[3] != null && this.inputConnections[4] != null) {
      return `${this.es}ZW_X_Y${typeSuffix}`;
    }
    if (this.inputConnections[3] != null && this.inputConnections[4] != null && this.inputConnections[5] != null && this.inputConnections[6] != null) {
      return `${this.es}X_Y_Z_W${typeSuffix}`;
    }
    throw new Error("Not implemented");
  }
  /**
   * Generates the shader function call statement for the merge vector operation.
   * ShaderGraphResolver already orders varOutputNames to match output socket order and generates
   * dummy variables for unconnected outputs, so we simply use them directly.
   * This node only needs custom handling for selecting the correct input indices based on
   * which inputs are connected.
   *
   * @param engine - The engine instance
   * @param i - The node index in the shader graph
   * @param _shaderNode - The shader node instance (unused in this implementation)
   * @param functionName - The name of the shader function to call
   * @param varInputNames - Array of input variable names for each node
   * @param varOutputNames - Array of output variable names for each node (already ordered by ShaderGraphResolver)
   * @returns The generated shader code string for the function call
   */
  makeCallStatement(engine, i, _shaderNode, functionName, varInputNames, varOutputNames) {
    let str = "";
    if (varInputNames[i].length > 0 && varOutputNames[i].length > 0) {
      let inputIndices;
      if (functionName.includes("XYZ_W")) {
        inputIndices = [0, 6];
      } else if (functionName.includes("XY_ZW")) {
        inputIndices = [1, 2];
      } else if (functionName.includes("XY_Z_W")) {
        inputIndices = [1, 5, 6];
      } else if (functionName.includes("ZW_X_Y")) {
        inputIndices = [2, 3, 4];
      } else if (functionName.includes("X_Y_Z_W")) {
        inputIndices = [3, 4, 5, 6];
      } else {
        inputIndices = [];
      }
      const outputArguments = [...varOutputNames[i]];
      if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
        for (let j = 0; j < outputArguments.length; j++) {
          outputArguments[j] = `&${outputArguments[j]}`;
        }
      }
      str += `${functionName}(`;
      for (let k = 0; k < inputIndices.length; k++) {
        if (k !== 0) {
          str += ", ";
        }
        const inputName = varInputNames[i][inputIndices[k]];
        str += inputName;
      }
      str += `, ${outputArguments.join(", ")}`;
      str += ");\n";
    }
    return str;
  }
};
export {
  MergeVectorShaderNode
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL25vZGVzL01lcmdlVmVjdG9yU2hhZGVyTm9kZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IE1lcmdlVmVjdG9yU2hhZGVyaXR5T2JqZWN0R0xTTF8gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvbm9kZXMvTWVyZ2VWZWN0b3IuZ2xzbCc7XG5pbXBvcnQgTWVyZ2VWZWN0b3JTaGFkZXJpdHlPYmplY3RXR1NMXyBmcm9tICcuLi8uLi8uLi93ZWJncHUvc2hhZGVyaXR5X3NoYWRlcnMvbm9kZXMvTWVyZ2VWZWN0b3Iud2dzbCc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlLCB0eXBlIENvbXBvbmVudFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IEFic3RyYWN0U2hhZGVyTm9kZSB9IGZyb20gJy4uL2NvcmUvQWJzdHJhY3RTaGFkZXJOb2RlJztcblxuLy8gU2hhZGVycyBvZiBhIGJhY2tlbmQgZXhjbHVkZWQgYXQgYnVpbGQgdGltZSAoc2VlIHNyYy9iYWNrZW5kRmxhZ3MuZC50cykgYXJlIGRyb3BwZWQgYnkgdGhlIGJ1bmRsZXIuXG5jb25zdCBNZXJnZVZlY3RvclNoYWRlcml0eU9iamVjdEdMU0wgPVxuICB0eXBlb2YgX19STl9XRUJHTF9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdMX18gPyBNZXJnZVZlY3RvclNoYWRlcml0eU9iamVjdEdMU0xfIDogdW5kZWZpbmVkO1xuY29uc3QgTWVyZ2VWZWN0b3JTaGFkZXJpdHlPYmplY3RXR1NMID1cbiAgdHlwZW9mIF9fUk5fV0VCR1BVX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR1BVX18gPyBNZXJnZVZlY3RvclNoYWRlcml0eU9iamVjdFdHU0xfIDogdW5kZWZpbmVkO1xuXG4vKipcbiAqIEEgc2hhZGVyIG5vZGUgdGhhdCBtZXJnZXMgdmVjdG9yIGNvbXBvbmVudHMgdG8gY3JlYXRlIHZhcmlvdXMgdmVjdG9yIG91dHB1dHMuXG4gKlxuICogVGhpcyBub2RlIHByb3ZpZGVzIHRoZSBjYXBhYmlsaXR5IHRvIGNvbWJpbmUgaW5kaXZpZHVhbCBzY2FsYXIgY29tcG9uZW50cyAoeCwgeSwgeiwgdylcbiAqIG9yIHNtYWxsZXIgdmVjdG9ycyAoeHksIHp3LCB4eXopIGludG8gbGFyZ2VyIHZlY3RvciBvdXRwdXRzIChWZWMyLCBWZWMzLCBWZWM0KS5cbiAqIEl0IHN1cHBvcnRzIG11bHRpcGxlIGlucHV0IGNvbmZpZ3VyYXRpb25zIGFuZCBhdXRvbWF0aWNhbGx5IHNlbGVjdHMgdGhlIGFwcHJvcHJpYXRlXG4gKiBzaGFkZXIgZnVuY3Rpb24gYmFzZWQgb24gd2hpY2ggaW5wdXRzIGFyZSBjb25uZWN0ZWQuXG4gKiBTdXBwb3J0cyBmbG9hdCwgaW50LCBhbmQgdWludCBjb21wb25lbnQgdHlwZXMuXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IG1lcmdlTm9kZSA9IG5ldyBNZXJnZVZlY3RvclNoYWRlck5vZGUoQ29tcG9uZW50VHlwZS5GbG9hdCk7XG4gKiAvLyBDb25uZWN0IHNjYWxhciBpbnB1dHMgeCwgeSwgeiwgdyB0byBjcmVhdGUgYSBWZWM0IG91dHB1dFxuICogLy8gT3IgY29ubmVjdCBWZWMzIHh5eiBhbmQgc2NhbGFyIHcgdG8gY3JlYXRlIGEgVmVjNCBvdXRwdXRcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgTWVyZ2VWZWN0b3JTaGFkZXJOb2RlIGV4dGVuZHMgQWJzdHJhY3RTaGFkZXJOb2RlIHtcbiAgcHJpdmF0ZSBfX2NvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IE1lcmdlVmVjdG9yU2hhZGVyTm9kZSBpbnN0YW5jZS5cbiAgICpcbiAgICogQHBhcmFtIGNvbXBvbmVudFR5cGUgLSBUaGUgY29tcG9uZW50IHR5cGUgKEZsb2F0LCBJbnQsIG9yIFVuc2lnbmVkSW50KS4gRGVmYXVsdHMgdG8gRmxvYXQuXG4gICAqXG4gICAqIEluaXRpYWxpemVzIHRoZSBub2RlIHdpdGggcHJlZGVmaW5lZCBpbnB1dHMgZm9yIHZhcmlvdXMgdmVjdG9yIGNvbXBvbmVudHNcbiAgICogYW5kIG91dHB1dHMgZm9yIGRpZmZlcmVudCB2ZWN0b3Igc2l6ZXMuIFRoZSBub2RlIHN1cHBvcnRzIG11bHRpcGxlIGlucHV0XG4gICAqIGNvbWJpbmF0aW9ucyB0byBjcmVhdGUgZmxleGlibGUgdmVjdG9yIG1lcmdpbmcgb3BlcmF0aW9ucy5cbiAgICovXG4gIGNvbnN0cnVjdG9yKGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtID0gQ29tcG9uZW50VHlwZS5GbG9hdCkge1xuICAgIHN1cGVyKCdtZXJnZVZlY3RvcicsIHtcbiAgICAgIGNvZGVHTFNMOiBNZXJnZVZlY3RvclNoYWRlcml0eU9iamVjdEdMU0wuY29kZSxcbiAgICAgIGNvZGVXR1NMOiBNZXJnZVZlY3RvclNoYWRlcml0eU9iamVjdFdHU0wuY29kZSxcbiAgICB9KTtcblxuICAgIHRoaXMuX19jb21wb25lbnRUeXBlID0gY29tcG9uZW50VHlwZTtcblxuICAgIHRoaXMuX19pbnB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4eXonLFxuICAgIH0pO1xuICAgIHRoaXMuX19pbnB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4eScsXG4gICAgfSk7XG4gICAgdGhpcy5fX2lucHV0cy5wdXNoKHtcbiAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzIsXG4gICAgICBjb21wb25lbnRUeXBlOiBjb21wb25lbnRUeXBlLFxuICAgICAgbmFtZTogJ3p3JyxcbiAgICB9KTtcbiAgICB0aGlzLl9faW5wdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4JyxcbiAgICB9KTtcbiAgICB0aGlzLl9faW5wdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd5JyxcbiAgICB9KTtcbiAgICB0aGlzLl9faW5wdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd6JyxcbiAgICB9KTtcbiAgICB0aGlzLl9faW5wdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd3JyxcbiAgICB9KTtcblxuICAgIHRoaXMuX19vdXRwdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgIGNvbXBvbmVudFR5cGU6IGNvbXBvbmVudFR5cGUsXG4gICAgICBuYW1lOiAneHl6dycsXG4gICAgfSk7XG4gICAgdGhpcy5fX291dHB1dHMucHVzaCh7XG4gICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgICAgY29tcG9uZW50VHlwZTogY29tcG9uZW50VHlwZSxcbiAgICAgIG5hbWU6ICd4eXonLFxuICAgIH0pO1xuICAgIHRoaXMuX19vdXRwdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgICAgIGNvbXBvbmVudFR5cGU6IGNvbXBvbmVudFR5cGUsXG4gICAgICBuYW1lOiAneHknLFxuICAgIH0pO1xuICAgIHRoaXMuX19vdXRwdXRzLnB1c2goe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgICAgIGNvbXBvbmVudFR5cGU6IGNvbXBvbmVudFR5cGUsXG4gICAgICBuYW1lOiAnencnLFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGFwcHJvcHJpYXRlIHNoYWRlciBmdW5jdGlvbiBuYW1lIGJhc2VkIG9uIGNvbm5lY3RlZCBpbnB1dHMgYW5kIGNvbXBvbmVudCB0eXBlLlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBhbmFseXplcyB3aGljaCBpbnB1dCBjb25uZWN0aW9ucyBhcmUgYWN0aXZlIGFuZCByZXR1cm5zIHRoZVxuICAgKiBjb3JyZXNwb25kaW5nIHNoYWRlciBmdW5jdGlvbiB2YXJpYW50LiBFYWNoIGNvbWJpbmF0aW9uIG9mIGlucHV0cyByZXF1aXJlc1xuICAgKiBhIGRpZmZlcmVudCBzaGFkZXIgZnVuY3Rpb24gaW1wbGVtZW50YXRpb24gdG8gaGFuZGxlIHRoZSB2ZWN0b3IgbWVyZ2luZyBsb2dpYy5cbiAgICogRm9yIFdlYkdQVSwgdHlwZSBzdWZmaXggKEkzMiwgVTMyKSBpcyBhZGRlZCBmb3Igbm9uLWZsb2F0IHR5cGVzLlxuICAgKlxuICAgKiBTdXBwb3J0ZWQgaW5wdXQgY29tYmluYXRpb25zOlxuICAgKiAtIFhZWiArIFc6IFZlYzMgaW5wdXQgd2l0aCBzY2FsYXIgVyBjb21wb25lbnRcbiAgICogLSBYWSArIFpXOiBUd28gVmVjMiBpbnB1dHMgZm9yIFhZIGFuZCBaVyBjb21wb25lbnRzXG4gICAqIC0gWFkgKyBaICsgVzogVmVjMiBpbnB1dCB3aXRoIGluZGl2aWR1YWwgWiBhbmQgVyBzY2FsYXJzXG4gICAqIC0gWlcgKyBYICsgWTogVmVjMiBpbnB1dCB3aXRoIGluZGl2aWR1YWwgWCBhbmQgWSBzY2FsYXJzXG4gICAqIC0gWCArIFkgKyBaICsgVzogRm91ciBpbmRpdmlkdWFsIHNjYWxhciBjb21wb25lbnRzXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEByZXR1cm5zIFRoZSBkZXJpdmF0aXZlIGZ1bmN0aW9uIG5hbWUgc3VmZml4IGZvciB0aGUgc2hhZGVyXG4gICAqIEB0aHJvd3Mge0Vycm9yfSBXaGVuIHRoZSBpbnB1dCBjb25uZWN0aW9uIHBhdHRlcm4gaXMgbm90IHN1cHBvcnRlZFxuICAgKi9cbiAgZ2V0U2hhZGVyRnVuY3Rpb25OYW1lRGVyaXZhdGl2ZShlbmdpbmU6IEVuZ2luZSkge1xuICAgIGxldCB0eXBlU3VmZml4ID0gJyc7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGlmICh0aGlzLl9fY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5JbnQpIHtcbiAgICAgICAgdHlwZVN1ZmZpeCA9ICdJMzInO1xuICAgICAgfSBlbHNlIGlmICh0aGlzLl9fY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEludCkge1xuICAgICAgICB0eXBlU3VmZml4ID0gJ1UzMic7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuaW5wdXRDb25uZWN0aW9uc1swXSAhPSBudWxsICYmIHRoaXMuaW5wdXRDb25uZWN0aW9uc1s2XSAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gYCR7dGhpcy5fX3NoYWRlckZ1bmN0aW9uTmFtZX1YWVpfVyR7dHlwZVN1ZmZpeH1gO1xuICAgIH1cbiAgICBpZiAodGhpcy5pbnB1dENvbm5lY3Rpb25zWzFdICE9IG51bGwgJiYgdGhpcy5pbnB1dENvbm5lY3Rpb25zWzJdICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBgJHt0aGlzLl9fc2hhZGVyRnVuY3Rpb25OYW1lfVhZX1pXJHt0eXBlU3VmZml4fWA7XG4gICAgfVxuICAgIGlmICh0aGlzLmlucHV0Q29ubmVjdGlvbnNbMV0gIT0gbnVsbCAmJiB0aGlzLmlucHV0Q29ubmVjdGlvbnNbNV0gIT0gbnVsbCAmJiB0aGlzLmlucHV0Q29ubmVjdGlvbnNbNl0gIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGAke3RoaXMuX19zaGFkZXJGdW5jdGlvbk5hbWV9WFlfWl9XJHt0eXBlU3VmZml4fWA7XG4gICAgfVxuICAgIGlmICh0aGlzLmlucHV0Q29ubmVjdGlvbnNbMl0gIT0gbnVsbCAmJiB0aGlzLmlucHV0Q29ubmVjdGlvbnNbM10gIT0gbnVsbCAmJiB0aGlzLmlucHV0Q29ubmVjdGlvbnNbNF0gIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGAke3RoaXMuX19zaGFkZXJGdW5jdGlvbk5hbWV9WldfWF9ZJHt0eXBlU3VmZml4fWA7XG4gICAgfVxuICAgIGlmIChcbiAgICAgIHRoaXMuaW5wdXRDb25uZWN0aW9uc1szXSAhPSBudWxsICYmXG4gICAgICB0aGlzLmlucHV0Q29ubmVjdGlvbnNbNF0gIT0gbnVsbCAmJlxuICAgICAgdGhpcy5pbnB1dENvbm5lY3Rpb25zWzVdICE9IG51bGwgJiZcbiAgICAgIHRoaXMuaW5wdXRDb25uZWN0aW9uc1s2XSAhPSBudWxsXG4gICAgKSB7XG4gICAgICByZXR1cm4gYCR7dGhpcy5fX3NoYWRlckZ1bmN0aW9uTmFtZX1YX1lfWl9XJHt0eXBlU3VmZml4fWA7XG4gICAgfVxuICAgIHRocm93IG5ldyBFcnJvcignTm90IGltcGxlbWVudGVkJyk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBzaGFkZXIgZnVuY3Rpb24gY2FsbCBzdGF0ZW1lbnQgZm9yIHRoZSBtZXJnZSB2ZWN0b3Igb3BlcmF0aW9uLlxuICAgKiBTaGFkZXJHcmFwaFJlc29sdmVyIGFscmVhZHkgb3JkZXJzIHZhck91dHB1dE5hbWVzIHRvIG1hdGNoIG91dHB1dCBzb2NrZXQgb3JkZXIgYW5kIGdlbmVyYXRlc1xuICAgKiBkdW1teSB2YXJpYWJsZXMgZm9yIHVuY29ubmVjdGVkIG91dHB1dHMsIHNvIHdlIHNpbXBseSB1c2UgdGhlbSBkaXJlY3RseS5cbiAgICogVGhpcyBub2RlIG9ubHkgbmVlZHMgY3VzdG9tIGhhbmRsaW5nIGZvciBzZWxlY3RpbmcgdGhlIGNvcnJlY3QgaW5wdXQgaW5kaWNlcyBiYXNlZCBvblxuICAgKiB3aGljaCBpbnB1dHMgYXJlIGNvbm5lY3RlZC5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGkgLSBUaGUgbm9kZSBpbmRleCBpbiB0aGUgc2hhZGVyIGdyYXBoXG4gICAqIEBwYXJhbSBfc2hhZGVyTm9kZSAtIFRoZSBzaGFkZXIgbm9kZSBpbnN0YW5jZSAodW51c2VkIGluIHRoaXMgaW1wbGVtZW50YXRpb24pXG4gICAqIEBwYXJhbSBmdW5jdGlvbk5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgc2hhZGVyIGZ1bmN0aW9uIHRvIGNhbGxcbiAgICogQHBhcmFtIHZhcklucHV0TmFtZXMgLSBBcnJheSBvZiBpbnB1dCB2YXJpYWJsZSBuYW1lcyBmb3IgZWFjaCBub2RlXG4gICAqIEBwYXJhbSB2YXJPdXRwdXROYW1lcyAtIEFycmF5IG9mIG91dHB1dCB2YXJpYWJsZSBuYW1lcyBmb3IgZWFjaCBub2RlIChhbHJlYWR5IG9yZGVyZWQgYnkgU2hhZGVyR3JhcGhSZXNvbHZlcilcbiAgICogQHJldHVybnMgVGhlIGdlbmVyYXRlZCBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBmdW5jdGlvbiBjYWxsXG4gICAqL1xuICBtYWtlQ2FsbFN0YXRlbWVudChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBpOiBudW1iZXIsXG4gICAgX3NoYWRlck5vZGU6IEFic3RyYWN0U2hhZGVyTm9kZSxcbiAgICBmdW5jdGlvbk5hbWU6IHN0cmluZyxcbiAgICB2YXJJbnB1dE5hbWVzOiBzdHJpbmdbXVtdLFxuICAgIHZhck91dHB1dE5hbWVzOiBzdHJpbmdbXVtdXG4gICk6IHN0cmluZyB7XG4gICAgbGV0IHN0ciA9ICcnO1xuICAgIGlmICh2YXJJbnB1dE5hbWVzW2ldLmxlbmd0aCA+IDAgJiYgdmFyT3V0cHV0TmFtZXNbaV0ubGVuZ3RoID4gMCkge1xuICAgICAgLy8gRGV0ZXJtaW5lIHdoaWNoIGlucHV0IGluZGljZXMgdG8gdXNlIGJhc2VkIG9uIGZ1bmN0aW9uIG5hbWVcbiAgICAgIC8vIElucHV0IGluZGljZXM6IDA6IHh5eiwgMTogeHksIDI6IHp3LCAzOiB4LCA0OiB5LCA1OiB6LCA2OiB3XG4gICAgICBsZXQgaW5wdXRJbmRpY2VzOiBudW1iZXJbXTtcbiAgICAgIGlmIChmdW5jdGlvbk5hbWUuaW5jbHVkZXMoJ1hZWl9XJykpIHtcbiAgICAgICAgaW5wdXRJbmRpY2VzID0gWzAsIDZdOyAvLyB4eXosIHdcbiAgICAgIH0gZWxzZSBpZiAoZnVuY3Rpb25OYW1lLmluY2x1ZGVzKCdYWV9aVycpKSB7XG4gICAgICAgIGlucHV0SW5kaWNlcyA9IFsxLCAyXTsgLy8geHksIHp3XG4gICAgICB9IGVsc2UgaWYgKGZ1bmN0aW9uTmFtZS5pbmNsdWRlcygnWFlfWl9XJykpIHtcbiAgICAgICAgaW5wdXRJbmRpY2VzID0gWzEsIDUsIDZdOyAvLyB4eSwgeiwgd1xuICAgICAgfSBlbHNlIGlmIChmdW5jdGlvbk5hbWUuaW5jbHVkZXMoJ1pXX1hfWScpKSB7XG4gICAgICAgIGlucHV0SW5kaWNlcyA9IFsyLCAzLCA0XTsgLy8gencsIHgsIHlcbiAgICAgIH0gZWxzZSBpZiAoZnVuY3Rpb25OYW1lLmluY2x1ZGVzKCdYX1lfWl9XJykpIHtcbiAgICAgICAgaW5wdXRJbmRpY2VzID0gWzMsIDQsIDUsIDZdOyAvLyB4LCB5LCB6LCB3XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBpbnB1dEluZGljZXMgPSBbXTtcbiAgICAgIH1cblxuICAgICAgLy8gVXNlIHZhck91dHB1dE5hbWVzIGRpcmVjdGx5IC0gU2hhZGVyR3JhcGhSZXNvbHZlciBhbHJlYWR5IG9yZGVycyB0aGVtIGNvcnJlY3RseVxuICAgICAgLy8gYW5kIGdlbmVyYXRlcyBkdW1teSB2YXJpYWJsZXMgZm9yIHVuY29ubmVjdGVkIG91dHB1dHNcbiAgICAgIGNvbnN0IG91dHB1dEFyZ3VtZW50cyA9IFsuLi52YXJPdXRwdXROYW1lc1tpXV07XG4gICAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IG91dHB1dEFyZ3VtZW50cy5sZW5ndGg7IGorKykge1xuICAgICAgICAgIG91dHB1dEFyZ3VtZW50c1tqXSA9IGAmJHtvdXRwdXRBcmd1bWVudHNbal19YDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDYWxsIG5vZGUgZnVuY3Rpb25zXG4gICAgICBzdHIgKz0gYCR7ZnVuY3Rpb25OYW1lfShgO1xuICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBpbnB1dEluZGljZXMubGVuZ3RoOyBrKyspIHtcbiAgICAgICAgaWYgKGsgIT09IDApIHtcbiAgICAgICAgICBzdHIgKz0gJywgJztcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBpbnB1dE5hbWUgPSB2YXJJbnB1dE5hbWVzW2ldW2lucHV0SW5kaWNlc1trXV07XG4gICAgICAgIHN0ciArPSBpbnB1dE5hbWU7XG4gICAgICB9XG4gICAgICBzdHIgKz0gYCwgJHtvdXRwdXRBcmd1bWVudHMuam9pbignLCAnKX1gO1xuICAgICAgc3RyICs9ICcpO1xcbic7XG4gICAgfVxuXG4gICAgcmV0dXJuIHN0cjtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLE9BQU8scUNBQXFDO0FBQzVDLE9BQU8scUNBQXFDO0FBQzVDLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMscUJBQXFCO0FBRTlCLFNBQVMsMEJBQTBCO0FBR25DLElBQU0saUNBQ0osT0FBTyxpQkFBaUIsZUFBZSxlQUFlLGtDQUFrQztBQUMxRixJQUFNLGlDQUNKLE9BQU8sa0JBQWtCLGVBQWUsZ0JBQWdCLGtDQUFrQztBQWtCckYsSUFBTSx3QkFBTixjQUFvQyxtQkFBbUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVk1RCxZQUFZLGdCQUFtQyxjQUFjLE9BQU87QUFDbEUsVUFBTSxlQUFlO0FBQUEsTUFDbkIsVUFBVSwrQkFBK0I7QUFBQSxNQUN6QyxVQUFVLCtCQUErQjtBQUFBLElBQzNDLENBQUM7QUFFRCxTQUFLQSxLQUFrQjtBQUV2QixTQUFLQyxHQUFTLEtBQUs7QUFBQSxNQUNqQixpQkFBaUIsZ0JBQWdCO0FBQUEsTUFDakM7QUFBQSxNQUNBLE1BQU07QUFBQSxJQUNSLENBQUM7QUFDRCxTQUFLQSxHQUFTLEtBQUs7QUFBQSxNQUNqQixpQkFBaUIsZ0JBQWdCO0FBQUEsTUFDakM7QUFBQSxNQUNBLE1BQU07QUFBQSxJQUNSLENBQUM7QUFDRCxTQUFLQSxHQUFTLEtBQUs7QUFBQSxNQUNqQixpQkFBaUIsZ0JBQWdCO0FBQUEsTUFDakM7QUFBQSxNQUNBLE1BQU07QUFBQSxJQUNSLENBQUM7QUFDRCxTQUFLQSxHQUFTLEtBQUs7QUFBQSxNQUNqQixpQkFBaUIsZ0JBQWdCO0FBQUEsTUFDakM7QUFBQSxNQUNBLE1BQU07QUFBQSxJQUNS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
