// src/webgl/shaders/StandardShaderPart.ts
import { ComponentType } from "../../foundation/definitions/ComponentType.js";
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import { AbstractShaderNode } from "../../foundation/materials/core/AbstractShaderNode.js";
import vertexInputWGSL_ from "../../webgpu/shaderity_shaders/common/vertexInput.wgsl.js";
import morphVariablesGLSL from "../shaderity_shaders/common/morphVariables.glsl.js";
import { CommonShaderPart } from "./CommonShaderPart.js";
var vertexInputWGSL = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? vertexInputWGSL_ : void 0;
var StandardShaderPart = class extends CommonShaderPart {
  /**
   * Generates the main function beginning code for vertex or fragment shaders.
   * Handles differences between WebGL (GLSL) and WebGPU (WGSL) shader languages.
   *
   * @param isVertexStage - True if generating code for vertex shader, false for fragment shader
   * @returns The shader code string for the main function beginning
   */
  getMainBegin(engine, isVertexStage) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      if (isVertexStage) {
        let str2 = `
var<private> output : VertexOutput;
@vertex
fn main(
${vertexInputWGSL.code}
) -> VertexOutput {
  output.instanceIds = instanceIds;
  /* shaderity: @{mainPrerequisites} */
`;
        return str2;
      }
      let str = `
var<private> rt0: vec4<f32> = vec4<f32>(0.0, 0.0, 0.0, 1.0);
@fragment
fn main(
  input: VertexOutput,
) -> @location(0) vec4<f32> {
  /* shaderity: @{mainPrerequisites} */
`;
      return str;
    }
    if (isVertexStage) {
      return `
void main() {
  v_instanceIds = a_instanceIds;
  /* shaderity: @{mainPrerequisites} */
`;
    }
    return `
void main() {
  /* shaderity: @{mainPrerequisites} */
  `;
  }
  /**
   * Generates the main function ending code for vertex or fragment shaders.
   * Handles differences between WebGL (GLSL) and WebGPU (WGSL) shader languages.
   *
   * @param engine - The engine instance
   * @param isVertexStage - True if generating code for vertex shader, false for fragment shader
   * @returns The shader code string for the main function ending
   */
  getMainEnd(engine, isVertexStage) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      if (isVertexStage) {
        return `
  return output;
}
`;
      }
      return `
  return rt0;
}
`;
    }
    return `
}
`;
  }
  getMaterialSIDForWebGL() {
    return `
  uint materialSID = uint(u_currentComponentSIDs[0]); // index 0 data is the materialSID
`;
  }
  /**
   * Generates vertex shader prerequisites including definitions, vertex inputs, and uniform declarations.
   * Creates appropriate code for both WebGL (GLSL) and WebGPU (WGSL) based on the current render backend.
   *
   * @param engine - The engine instance
   * @param shaderNodes - Array of shader nodes used to generate varying variables for WebGPU
   * @returns The complete vertex shader prerequisites code string
   */
  getVertexPrerequisites(engine, shaderNodes) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const varyingVariables = this.qF(shaderNodes);
      let vertexShaderPrerequisites2 = "";
      vertexShaderPrerequisites2 += `
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER

struct VertexOutput {
  @builtin(position) position : vec4<f32>,
  ${varyingVariables}
}

/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

/* shaderity: @{opticalDefinition} */
/* shaderity: @{shadowDefinition} */
/* shaderity: @{pbrDefinition} */
/* shaderity: @{iblDefinition} */

`;
      return vertexShaderPrerequisites2;
    }
    let vertexShaderPrerequisites = "";
    vertexShaderPrerequisites += `
#version 300 es
precision highp float;
precision highp int;
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER
#if defined(RN_IS_WEBGL2_MODE) && defined(RN_USE_INSTANCE_SID_TEXTURE)
#define a_instanceIds get_instanceIds()
#else
in uvec4 a_instanceIds;
#endif
#if defined(RN_IS_WEBGL2_MODE) && defined(RN_USE_MATERIAL_SID_ATTRIBUTE)
in uint a_materialSid;
flat out uint v_materialSid;
#endif
/* shaderity: @{prerequisites} */

${morphVariablesGLSL.code}

in vec4 a_position;
#ifdef RN_USE_COLOR_0
  in vec4 a_color;
#else
  const vec4 a_color = vec4(1.0, 1.0, 1.0, 1.0);
#endif
in vec3 a_normal;
in vec2 a_texcoord_0;
in vec2 a_texcoord_1;
in vec2 a_texcoord_2;
in uvec4 a_joint;
in vec4 a_weight;
in vec4 a_baryCentricCoord;
in vec4 a_tangent;
flat out uvec4 v_instanceIds;
`;
    vertexShaderPrerequisites += "/* shaderity: @{getters} */";
    vertexShaderPrerequisites += "/* shaderity: @{matricesGetters} */";
    vertexShaderPrerequisites += "/* shaderity: @{opticalDefinition} */";
    vertexShaderPrerequisites += "/* shaderity: @{shadowDefinition} */";
    vertexShaderPrerequisites += "/* shaderity: @{pbrDefinition} */";
    vertexShaderPrerequisites += "/* shaderity: @{iblDefinition} */";
    return vertexShaderPrerequisites;
  }
  /**
   * Creates varying variables declaration string for WebGPU shaders.
   * Analyzes shader node connections to determine which variables need to be passed from vertex to fragment stage.
   *
   * @param shaderNodes - Array of shader nodes to analyze for varying variables
   * @returns WGSL varying variables declaration string
   * @private
   */
  qF(shaderNodes) {
    const varyings = [];
    const definedVaryings = /* @__PURE__ */ new Set();
    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];
      for (let j = 0; j < shaderNode.inputConnections.length; j++) {
        const inputConnection = shaderNode.inputConnections[j];
        if (inputConnection == null) {
          continue;
        }
        const input = shaderNode.getInputs()[j];
        const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
        if (inputNode.getShaderStage() === "Vertex" && shaderNode.getShaderStage() === "Fragment") {
          const type = input.compositionType.toWGSLType(input.componentType);
          const name = `${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
          if (definedVaryings.has(name)) {
            continue;
          }
          definedVaryings.add(name);
          const needsFlat = input.componentType.isInteger() || input.componentType.isUnsignedInteger() || input.componentType === ComponentType.Bool;
          varyings.push({
            type,
            name,
            needsFlat
          });
        }
      }
    }
    varyings.sort((a, b) => {
      if (a.name < b.name) {
        return -1;
      }
      return 1;
    });
    let varyingVariables = "";
    for (let i = 0; i < varyings.length; i++) {
      const flatAttr = varyings[i].needsFlat ? " @interpolate(flat)" : "";
      varyingVariables += `@location(${i})${flatAttr} ${varyings[i].name}: ${varyings[i].type},
`;
    }
    varyingVariables += `@location(${varyings.length}) @interpolate(flat) instanceIds: vec4<u32>,`;
    return varyingVariables;
  }
  /**
   * Generates fragment/pixel shader prerequisites including definitions and varying variable declarations.
   * Creates appropriate code for both WebGL (GLSL) and WebGPU (WGSL) based on the current render backend.
   *
   * @param engine - The engine instance
   * @param shaderNodes - Array of shader nodes used to generate varying variables for WebGPU
   * @returns The complete fragment shader prerequisites code string
   */
  getPixelPrerequisites(engine, shaderNodes) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const varyingVariables = this.qF(shaderNodes);
      let pixelShaderPrerequisites2 = "";
      pixelShaderPrerequisites2 += `
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER

struct VertexOutput {
  @builtin(position) position : vec4<f32>,
  ${varyingVariables}
  @builtin(front_facing) isFront: bool,
}

/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

/* shaderity: @{opticalDefinition} */
/* shaderity: @{shadowDefinition} */
/* shaderity: @{pbrDefinition} */
/* shaderity: @{iblDefinition} */
`;
      return pixelShaderPrerequisites2;
    }
    let pixelShaderPrerequisites = "";
    pixelShaderPrerequisites += `
      #version 300 es
      precision highp float;
      precision highp int;
/* shaderity: @{definitions} */
      #define RN_IS_NODE_SHADER
  /* shaderity: @{prerequisites} */
      flat in uvec4 v_instanceIds;
`;
    pixelShaderPrerequisites += "/* shaderity: @{getters} */";
    pixelShaderPrerequisites += "/* shaderity: @{matricesGetters} */";
    pixelShaderPrerequisites += "/* shaderity: @{opticalDefinition} */";
    pixelShaderPrerequisites += "/* shaderity: @{shadowDefinition} */";
    pixelShaderPrerequisites += "/* shaderity: @{pbrDefinition} */";
    pixelShaderPrerequisites += "/* shaderity: @{iblDefinition} */";
    pixelShaderPrerequisites += "layout(location = 0) out vec4 rt0;";
    return pixelShaderPrerequisites;
  }
  /**
   * Generates variable assignment statement with proper type declaration.
   * Creates appropriate syntax for both WebGL (GLSL) and WebGPU (WGSL) based on the current render backend.
   *
   * @param engine - The engine instance
   * @param varName - The name of the variable to declare
   * @param inputSocket - The socket containing type and default value information
   * @returns The variable assignment statement string
   */
  getAssignmentStatement(engine, varName, inputSocket) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const wgslTypeStr = inputSocket.compositionType.toWGSLType(inputSocket.componentType);
      const wgslInitialValue = inputSocket.compositionType.getWgslInitialValue(inputSocket.componentType);
      let rowStr2;
      if (wgslInitialValue === "unknown") {
        rowStr2 = `var ${varName}: ${wgslTypeStr};
`;
      } else {
        rowStr2 = `var ${varName}: ${wgslTypeStr} = ${wgslInitialValue};
`;
      }
      return rowStr2;
    }
    let glslTypeStr = inputSocket.compositionType.getGlslStr(inputSocket.componentType);
    if (glslTypeStr.startsWith("struct ")) {
      glslTypeStr = glslTypeStr.replace("struct ", "");
    }
    const glslInitialValue = inputSocket.compositionType.getGlslInitialValue(inputSocket.componentType);
    let rowStr;
    if (glslInitialValue === "unknown") {
      rowStr = `${glslTypeStr} ${varName};
`;
    } else {
      rowStr = `${glslTypeStr} ${varName} = ${glslInitialValue};
`;
    }
    return rowStr;
  }
  /**
   * Generates varying variable assignment statement for fragment/pixel shaders.
   * Creates code to read varying variables passed from vertex shader with proper type declaration.
   *
   * @param engine - The engine instance
   * @param varName - The name of the variable to declare
   * @param inputSocket - The socket containing type information
   * @param inputNode - The shader node that provides the varying variable
   * @returns The varying variable assignment statement string for fragment shader
   */
  getAssignmentVaryingStatementInPixelShader(engine, varName, inputSocket, inputNode, outputNameOfPrev) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const wgslTypeStr = inputSocket.compositionType.toWGSLType(inputSocket.componentType);
      const rowStr2 = `var ${varName}: ${wgslTypeStr} = input.${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${outputNameOfPrev};
`;
      return rowStr2;
    }
    const glslTypeStr = inputSocket.compositionType.getGlslStr(inputSocket.componentType);
    const rowStr = `${glslTypeStr} ${varName} = v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${outputNameOfPrev};
`;
    return rowStr;
  }
  /**
   * Generates varying variable assignment statement for vertex shaders.
   * Creates code to write varying variables that will be passed to fragment shader.
   *
   * @param engine - The engine instance
   * @param inputNode - The shader node that provides the varying variable
   * @param varNames - Array of variable names to assign
   * @param j - Index of the current variable in the varNames array
   * @returns The varying variable assignment statement string for vertex shader
   */
  getAssignmentVaryingStatementInVertexShader(engine, inputNode, varNames, j) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `output.${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid} = ${varNames[j]};
`;
    }
    return `v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid} = ${varNames[j]};
`;
  }
  /**
   * Gets the attribute names used by this shader part.
   * Subclasses should override this to define which vertex attributes are used.
   *
   * @returns Object containing attribute name mappings
   */
  get attributeNames() {
    return [];
  }
  /**
   * Gets the vertex attribute semantics used by this shader part.
   * Subclasses should override this to define the semantic meaning of each attribute.
   *
   * @returns Array of vertex attribute enums defining the semantics
   */
  get attributeSemantics() {
    return [];
  }
  /**
   * Gets the composition types for each vertex attribute used by this shader part.
   * Subclasses should override this to define the data composition (scalar, vec2, vec3, etc.).
   *
   * @returns Array of composition type enums defining the data structure
   */
  get attributeCompositions() {
    return [];
  }
  /**
   * Gets the vertex shader definitions code.
   * Subclasses should override this to provide shader-specific definitions.
   *
   * @returns Vertex shader definitions code string
   */
  getVertexShaderDefinitions(_engine) {
    return "";
  }
  /**
   * Gets the pixel/fragment shader definitions code.
   * Subclasses should override this to provide shader-specific definitions.
   *
   * @returns Fragment shader definitions code string
   */
  getPixelShaderDefinitions(_engine) {
    return "";
  }
};
export {
  StandardShaderPart
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvU3RhbmRhcmRTaGFkZXJQYXJ0LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDb21wb25lbnRUeXBlLCB0eXBlIENvbXBvbmVudFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB0eXBlIHsgQ29tcG9zaXRpb25UeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFJlbmRlckJhY2tlbmQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBWZXJ0ZXhBdHRyaWJ1dGVFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9WZXJ0ZXhBdHRyaWJ1dGUnO1xuaW1wb3J0IHsgQWJzdHJhY3RTaGFkZXJOb2RlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9BYnN0cmFjdFNoYWRlck5vZGUnO1xuaW1wb3J0IHR5cGUgeyBTb2NrZXQsIFNvY2tldERlZmF1bHRWYWx1ZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvU29ja2V0JztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB2ZXJ0ZXhJbnB1dFdHU0xfIGZyb20gJy4uLy4uL3dlYmdwdS9zaGFkZXJpdHlfc2hhZGVycy9jb21tb24vdmVydGV4SW5wdXQud2dzbCc7XG5pbXBvcnQgbW9ycGhWYXJpYWJsZXNHTFNMIGZyb20gJy4uL3NoYWRlcml0eV9zaGFkZXJzL2NvbW1vbi9tb3JwaFZhcmlhYmxlcy5nbHNsJztcbmltcG9ydCB0eXBlIHsgQXR0cmlidXRlTmFtZXMgfSBmcm9tICcuLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBDb21tb25TaGFkZXJQYXJ0IH0gZnJvbSAnLi9Db21tb25TaGFkZXJQYXJ0JztcblxuLy8gU2hhZGVycyBvZiBhIGJhY2tlbmQgZXhjbHVkZWQgYXQgYnVpbGQgdGltZSAoc2VlIHNyYy9iYWNrZW5kRmxhZ3MuZC50cykgYXJlIGRyb3BwZWQgYnkgdGhlIGJ1bmRsZXIuXG5jb25zdCB2ZXJ0ZXhJbnB1dFdHU0wgPSB0eXBlb2YgX19STl9XRUJHUFVfXyA9PT0gJ3VuZGVmaW5lZCcgfHwgX19STl9XRUJHUFVfXyA/IHZlcnRleElucHV0V0dTTF8gOiB1bmRlZmluZWQ7XG5cbi8qKlxuICogQmFzZSBjbGFzcyB0aGF0IHByb3ZpZGVzIGNvbW1vbiBzaGFkZXIgZnVuY3Rpb25hbGl0eSBmb3IgYm90aCBXZWJHTCBhbmQgV2ViR1BVIHJlbmRlcmluZyBhcHByb2FjaGVzLlxuICogVGhpcyBjbGFzcyBoYW5kbGVzIHNoYWRlciBjb2RlIGdlbmVyYXRpb24sIHZlcnRleC9mcmFnbWVudCBzaGFkZXIgcHJlcmVxdWlzaXRlcywgYW5kIGNyb3NzLXBsYXRmb3JtIGNvbXBhdGliaWxpdHlcbiAqIGJldHdlZW4gV2ViR0wgYW5kIFdlYkdQVSBzaGFkZXIgbGFuZ3VhZ2VzIChHTFNMIGFuZCBXR1NMKS5cbiAqL1xuZXhwb3J0IGNsYXNzIFN0YW5kYXJkU2hhZGVyUGFydCBleHRlbmRzIENvbW1vblNoYWRlclBhcnQge1xuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBtYWluIGZ1bmN0aW9uIGJlZ2lubmluZyBjb2RlIGZvciB2ZXJ0ZXggb3IgZnJhZ21lbnQgc2hhZGVycy5cbiAgICogSGFuZGxlcyBkaWZmZXJlbmNlcyBiZXR3ZWVuIFdlYkdMIChHTFNMKSBhbmQgV2ViR1BVIChXR1NMKSBzaGFkZXIgbGFuZ3VhZ2VzLlxuICAgKlxuICAgKiBAcGFyYW0gaXNWZXJ0ZXhTdGFnZSAtIFRydWUgaWYgZ2VuZXJhdGluZyBjb2RlIGZvciB2ZXJ0ZXggc2hhZGVyLCBmYWxzZSBmb3IgZnJhZ21lbnQgc2hhZGVyXG4gICAqIEByZXR1cm5zIFRoZSBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBtYWluIGZ1bmN0aW9uIGJlZ2lubmluZ1xuICAgKi9cbiAgZ2V0TWFpbkJlZ2luKGVuZ2luZTogRW5naW5lLCBpc1ZlcnRleFN0YWdlOiBib29sZWFuKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGlmIChpc1ZlcnRleFN0YWdlKSB7XG4gICAgICAgIGxldCBzdHIgPSBgXG52YXI8cHJpdmF0ZT4gb3V0cHV0IDogVmVydGV4T3V0cHV0O1xuQHZlcnRleFxuZm4gbWFpbihcbiR7dmVydGV4SW5wdXRXR1NMLmNvZGV9XG4pIC0+IFZlcnRleE91dHB1dCB7XG4gIG91dHB1dC5pbnN0YW5jZUlkcyA9IGluc3RhbmNlSWRzO1xuICAvKiBzaGFkZXJpdHk6IEB7bWFpblByZXJlcXVpc2l0ZXN9ICovXG5gO1xuICAgICAgICByZXR1cm4gc3RyO1xuICAgICAgfVxuICAgICAgbGV0IHN0ciA9IGBcbnZhcjxwcml2YXRlPiBydDA6IHZlYzQ8ZjMyPiA9IHZlYzQ8ZjMyPigwLjAsIDAuMCwgMC4wLCAxLjApO1xuQGZyYWdtZW50XG5mbiBtYWluKFxuICBpbnB1dDogVmVydGV4T3V0cHV0LFxuKSAtPiBAbG9jYXRpb24oMCkgdmVjNDxmMzI+IHtcbiAgLyogc2hhZGVyaXR5OiBAe21haW5QcmVyZXF1aXNpdGVzfSAqL1xuYDtcbiAgICAgIHJldHVybiBzdHI7XG4gICAgfVxuXG4gICAgaWYgKGlzVmVydGV4U3RhZ2UpIHtcbiAgICAgIHJldHVybiBgXG52b2lkIG1haW4oKSB7XG4gIHZfaW5zdGFuY2VJZHMgPSBhX2luc3RhbmNlSWRzO1xuICAvKiBzaGFkZXJpdHk6IEB7bWFpblByZXJlcXVpc2l0ZXN9ICovXG5gO1xuICAgIH1cbiAgICByZXR1cm4gYFxudm9pZCBtYWluKCkge1xuICAvKiBzaGFkZXJpdHk6IEB7bWFpblByZXJlcXVpc2l0ZXN9ICovXG4gIGA7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBtYWluIGZ1bmN0aW9uIGVuZGluZyBjb2RlIGZvciB2ZXJ0ZXggb3IgZnJhZ21lbnQgc2hhZGVycy5cbiAgICogSGFuZGxlcyBkaWZmZXJlbmNlcyBiZXR3ZWVuIFdlYkdMIChHTFNMKSBhbmQgV2ViR1BVIChXR1NMKSBzaGFkZXIgbGFuZ3VhZ2VzLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gaXNWZXJ0ZXhTdGFnZSAtIFRydWUgaWYgZ2VuZXJhdGluZyBjb2RlIGZvciB2ZXJ0ZXggc2hhZGVyLCBmYWxzZSBmb3IgZnJhZ21lbnQgc2hhZGVyXG4gICAqIEByZXR1cm5zIFRoZSBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBtYWluIGZ1bmN0aW9uIGVuZGluZ1xuICAgKi9cbiAgZ2V0TWFpbkVuZChlbmdpbmU6IEVuZ2luZSwgaXNWZXJ0ZXhTdGFnZTogYm9vbGVhbikge1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBpZiAoaXNWZXJ0ZXhTdGFnZSkge1xuICAgICAgICByZXR1cm4gYFxuICByZXR1cm4gb3V0cHV0O1xufVxuYDtcbiAgICAgIH1cbiAgICAgIHJldHVybiBgXG4gIHJldHVybiBydDA7XG59XG5gO1xuICAgIH1cbiAgICByZXR1cm4gYFxufVxuYDtcbiAgfVxuXG4gIGdldE1hdGVyaWFsU0lERm9yV2ViR0woKSB7XG4gICAgcmV0dXJuIGBcbiAgdWludCBtYXRlcmlhbFNJRCA9IHVpbnQodV9jdXJyZW50Q29tcG9uZW50U0lEc1swXSk7IC8vIGluZGV4IDAgZGF0YSBpcyB0aGUgbWF0ZXJpYWxTSURcbmA7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHZlcnRleCBzaGFkZXIgcHJlcmVxdWlzaXRlcyBpbmNsdWRpbmcgZGVmaW5pdGlvbnMsIHZlcnRleCBpbnB1dHMsIGFuZCB1bmlmb3JtIGRlY2xhcmF0aW9ucy5cbiAgICogQ3JlYXRlcyBhcHByb3ByaWF0ZSBjb2RlIGZvciBib3RoIFdlYkdMIChHTFNMKSBhbmQgV2ViR1BVIChXR1NMKSBiYXNlZCBvbiB0aGUgY3VycmVudCByZW5kZXIgYmFja2VuZC5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHNoYWRlck5vZGVzIC0gQXJyYXkgb2Ygc2hhZGVyIG5vZGVzIHVzZWQgdG8gZ2VuZXJhdGUgdmFyeWluZyB2YXJpYWJsZXMgZm9yIFdlYkdQVVxuICAgKiBAcmV0dXJucyBUaGUgY29tcGxldGUgdmVydGV4IHNoYWRlciBwcmVyZXF1aXNpdGVzIGNvZGUgc3RyaW5nXG4gICAqL1xuICBnZXRWZXJ0ZXhQcmVyZXF1aXNpdGVzKGVuZ2luZTogRW5naW5lLCBzaGFkZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10pIHtcbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgY29uc3QgdmFyeWluZ1ZhcmlhYmxlcyA9IHRoaXMuX19tYWtlVmFyeWluZ1ZhcmlhYmxlc1dHU0woc2hhZGVyTm9kZXMpO1xuICAgICAgbGV0IHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgPSAnJztcbiAgICAgIHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gYFxuLyogc2hhZGVyaXR5OiBAe2RlZmluaXRpb25zfSAqL1xuI2RlZmluZSBSTl9JU19OT0RFX1NIQURFUlxuXG5zdHJ1Y3QgVmVydGV4T3V0cHV0IHtcbiAgQGJ1aWx0aW4ocG9zaXRpb24pIHBvc2l0aW9uIDogdmVjNDxmMzI+LFxuICAke3ZhcnlpbmdWYXJpYWJsZXN9XG59XG5cbi8qIHNoYWRlcml0eTogQHtwcmVyZXF1aXNpdGVzfSAqL1xuLyogc2hhZGVyaXR5OiBAe2dldHRlcnN9ICovXG4vKiBzaGFkZXJpdHk6IEB7bWF0cmljZXNHZXR0ZXJzfSAqL1xuXG4vKiBzaGFkZXJpdHk6IEB7b3B0aWNhbERlZmluaXRpb259ICovXG4vKiBzaGFkZXJpdHk6IEB7c2hhZG93RGVmaW5pdGlvbn0gKi9cbi8qIHNoYWRlcml0eTogQHtwYnJEZWZpbml0aW9ufSAqL1xuLyogc2hhZGVyaXR5OiBAe2libERlZmluaXRpb259ICovXG5cbmA7XG4gICAgICByZXR1cm4gdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcztcbiAgICB9XG4gICAgLy8gV2ViR0xcbiAgICBsZXQgdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyA9ICcnO1xuICAgIHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gYFxuI3ZlcnNpb24gMzAwIGVzXG5wcmVjaXNpb24gaGlnaHAgZmxvYXQ7XG5wcmVjaXNpb24gaGlnaHAgaW50O1xuLyogc2hhZGVyaXR5OiBAe2RlZmluaXRpb25zfSAqL1xuI2RlZmluZSBSTl9JU19OT0RFX1NIQURFUlxuI2lmIGRlZmluZWQoUk5fSVNfV0VCR0wyX01PREUpICYmIGRlZmluZWQoUk5fVVNFX0lOU1RBTkNFX1NJRF9URVhUVVJFKVxuI2RlZmluZSBhX2luc3RhbmNlSWRzIGdldF9pbnN0YW5jZUlkcygpXG4jZWxzZVxuaW4gdXZlYzQgYV9pbnN0YW5jZUlkcztcbiNlbmRpZlxuI2lmIGRlZmluZWQoUk5fSVNfV0VCR0wyX01PREUpICYmIGRlZmluZWQoUk5fVVNFX01BVEVSSUFMX1NJRF9BVFRSSUJVVEUpXG5pbiB1aW50IGFfbWF0ZXJpYWxTaWQ7XG5mbGF0IG91dCB1aW50IHZfbWF0ZXJpYWxTaWQ7XG4jZW5kaWZcbi8qIHNoYWRlcml0eTogQHtwcmVyZXF1aXNpdGVzfSAqL1xuXG4ke21vcnBoVmFyaWFibGVzR0xTTC5jb2RlfVxuXG5pbiB2ZWM0IGFfcG9zaXRpb247XG4jaWZkZWYgUk5fVVNFX0NPTE9SXzBcbiAgaW4gdmVjNCBhX2NvbG9yO1xuI2Vsc2VcbiAgY29uc3QgdmVjNCBhX2NvbG9yID0gdmVjNCgxLjAsIDEuMCwgMS4wLCAxLjApO1xuI2VuZGlmXG5pbiB2ZWMzIGFfbm9ybWFsO1xuaW4gdmVjMiBhX3RleGNvb3JkXzA7XG5pbiB2ZWMyIGFfdGV4Y29vcmRfMTtcbmluIHZlYzIgYV90ZXhjb29yZF8yO1xuaW4gdXZlYzQgYV9qb2ludDtcbmluIHZlYzQgYV93ZWlnaHQ7XG5pbiB2ZWM0IGFfYmFyeUNlbnRyaWNDb29yZDtcbmluIHZlYzQgYV90YW5nZW50O1xuZmxhdCBvdXQgdXZlYzQgdl9pbnN0YW5jZUlkcztcbmA7XG4gICAgdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyArPSAnLyogc2hhZGVyaXR5OiBAe2dldHRlcnN9ICovJztcbiAgICB2ZXJ0ZXhTaGFkZXJQcmVyZXF1aXNpdGVzICs9ICcvKiBzaGFkZXJpdHk6IEB7bWF0cmljZXNHZXR0ZXJzfSAqLyc7XG4gICAgdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyArPSAnLyogc2hhZGVyaXR5OiBAe29wdGljYWxEZWZpbml0aW9ufSAqLyc7XG4gICAgdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyArPSAnLyogc2hhZGVyaXR5OiBAe3NoYWRvd0RlZmluaXRpb259ICovJztcbiAgICB2ZXJ0ZXhTaGFkZXJQcmVyZXF1aXNpdGVzICs9ICcvKiBzaGFkZXJpdHk6IEB7cGJyRGVmaW5pdGlvbn0gKi8nO1xuICAgIHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gJy8qIHNoYWRlcml0eTogQHtpYmxEZWZpbml0aW9ufSAqLyc7XG4gICAgcmV0dXJuIHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXM7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB2YXJ5aW5nIHZhcmlhYmxlcyBkZWNsYXJhdGlvbiBzdHJpbmcgZm9yIFdlYkdQVSBzaGFkZXJzLlxuICAgKiBBbmFseXplcyBzaGFkZXIgbm9kZSBjb25uZWN0aW9ucyB0byBkZXRlcm1pbmUgd2hpY2ggdmFyaWFibGVzIG5lZWQgdG8gYmUgcGFzc2VkIGZyb20gdmVydGV4IHRvIGZyYWdtZW50IHN0YWdlLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyTm9kZXMgLSBBcnJheSBvZiBzaGFkZXIgbm9kZXMgdG8gYW5hbHl6ZSBmb3IgdmFyeWluZyB2YXJpYWJsZXNcbiAgICogQHJldHVybnMgV0dTTCB2YXJ5aW5nIHZhcmlhYmxlcyBkZWNsYXJhdGlvbiBzdHJpbmdcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19tYWtlVmFyeWluZ1ZhcmlhYmxlc1dHU0woc2hhZGVyTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdKSB7XG4gICAgY29uc3QgdmFyeWluZ3M6IHtcbiAgICAgIHR5cGU6IHN0cmluZztcbiAgICAgIG5hbWU6IHN0cmluZztcbiAgICAgIG5lZWRzRmxhdDogYm9vbGVhbjtcbiAgICB9W10gPSBbXTtcbiAgICBjb25zdCBkZWZpbmVkVmFyeWluZ3M6IFNldDxzdHJpbmc+ID0gbmV3IFNldCgpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2hhZGVyTm9kZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IHNoYWRlck5vZGUgPSBzaGFkZXJOb2Rlc1tpXTtcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgc2hhZGVyTm9kZS5pbnB1dENvbm5lY3Rpb25zLmxlbmd0aDsgaisrKSB7XG4gICAgICAgIGNvbnN0IGlucHV0Q29ubmVjdGlvbiA9IHNoYWRlck5vZGUuaW5wdXRDb25uZWN0aW9uc1tqXTtcbiAgICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbiA9PSBudWxsKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgaW5wdXQgPSBzaGFkZXJOb2RlLmdldElucHV0cygpW2pdO1xuICAgICAgICBjb25zdCBpbnB1dE5vZGUgPSBBYnN0cmFjdFNoYWRlck5vZGUuZ2V0U2hhZGVyTm9kZUJ5VWlkKGlucHV0Q29ubmVjdGlvbi5zaGFkZXJOb2RlVWlkKTtcbiAgICAgICAgaWYgKGlucHV0Tm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnVmVydGV4JyAmJiBzaGFkZXJOb2RlLmdldFNoYWRlclN0YWdlKCkgPT09ICdGcmFnbWVudCcpIHtcbiAgICAgICAgICBjb25zdCB0eXBlID0gaW5wdXQuY29tcG9zaXRpb25UeXBlLnRvV0dTTFR5cGUoaW5wdXQuY29tcG9uZW50VHlwZSk7XG4gICAgICAgICAgY29uc3QgbmFtZSA9IGAke2lucHV0Tm9kZS5zaGFkZXJGdW5jdGlvbk5hbWV9XyR7aW5wdXROb2RlLnNoYWRlck5vZGVVaWR9XyR7aW5wdXRDb25uZWN0aW9uLm91dHB1dE5hbWVPZlByZXZ9YDtcbiAgICAgICAgICBpZiAoZGVmaW5lZFZhcnlpbmdzLmhhcyhuYW1lKSkge1xuICAgICAgICAgICAgY29udGludWU7XG4gICAgICAgICAgfVxuICAgICAgICAgIGRlZmluZWRWYXJ5aW5ncy5hZGQobmFtZSk7XG4gICAgICAgICAgLy8gSW50ZWdlciBhbmQgYm9vbGVhbiB0eXBlcyByZXF1aXJlIGZsYXQgaW50ZXJwb2xhdGlvbiBpbiBXR1NMXG4gICAgICAgICAgY29uc3QgbmVlZHNGbGF0ID1cbiAgICAgICAgICAgIGlucHV0LmNvbXBvbmVudFR5cGUuaXNJbnRlZ2VyKCkgfHxcbiAgICAgICAgICAgIGlucHV0LmNvbXBvbmVudFR5cGUuaXNVbnNpZ25lZEludGVnZXIoKSB8fFxuICAgICAgICAgICAgaW5wdXQuY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5Cb29sO1xuICAgICAgICAgIHZhcnlpbmdzLnB1c2goe1xuICAgICAgICAgICAgdHlwZTogdHlwZSxcbiAgICAgICAgICAgIG5hbWU6IG5hbWUsXG4gICAgICAgICAgICBuZWVkc0ZsYXQ6IG5lZWRzRmxhdCxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHZhcnlpbmdzLnNvcnQoKGEsIGIpID0+IHtcbiAgICAgIGlmIChhLm5hbWUgPCBiLm5hbWUpIHtcbiAgICAgICAgcmV0dXJuIC0xO1xuICAgICAgfVxuICAgICAgcmV0dXJuIDE7XG4gICAgfSk7XG5cbiAgICBsZXQgdmFyeWluZ1ZhcmlhYmxlcyA9ICcnO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdmFyeWluZ3MubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGZsYXRBdHRyID0gdmFyeWluZ3NbaV0ubmVlZHNGbGF0ID8gJyBAaW50ZXJwb2xhdGUoZmxhdCknIDogJyc7XG4gICAgICB2YXJ5aW5nVmFyaWFibGVzICs9IGBAbG9jYXRpb24oJHtpfSkke2ZsYXRBdHRyfSAke3ZhcnlpbmdzW2ldLm5hbWV9OiAke3ZhcnlpbmdzW2ldLnR5cGV9LFxcbmA7XG4gICAgfVxuICAgIHZhcnlpbmdWYXJpYWJsZXMgKz0gYEBsb2NhdGlvbigke3ZhcnlpbmdzLmxlbmd0aH0pIEBpbnRlcnBvbGF0ZShmbGF0KSBpbnN0YW5jZUlkczogdmVjNDx1MzI+LGA7XG5cbiAgICByZXR1cm4gdmFyeWluZ1ZhcmlhYmxlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgZnJhZ21lbnQvcGl4ZWwgc2hhZGVyIHByZXJlcXVpc2l0ZXMgaW5jbHVkaW5nIGRlZmluaXRpb25zIGFuZCB2YXJ5aW5nIHZhcmlhYmxlIGRlY2xhcmF0aW9ucy5cbiAgICogQ3JlYXRlcyBhcHByb3ByaWF0ZSBjb2RlIGZvciBib3RoIFdlYkdMIChHTFNMKSBhbmQgV2ViR1BVIChXR1NMKSBiYXNlZCBvbiB0aGUgY3VycmVudCByZW5kZXIgYmFja2VuZC5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHNoYWRlck5vZGVzIC0gQXJyYXkgb2Ygc2hhZGVyIG5vZGVzIHVzZWQgdG8gZ2VuZXJhdGUgdmFyeWluZyB2YXJpYWJsZXMgZm9yIFdlYkdQVVxuICAgKiBAcmV0dXJucyBUaGUgY29tcGxldGUgZnJhZ21lbnQgc2hhZGVyIHByZXJlcXVpc2l0ZXMgY29kZSBzdHJpbmdcbiAgICovXG4gIGdldFBpeGVsUHJlcmVxdWlzaXRlcyhlbmdpbmU6IEVuZ2luZSwgc2hhZGVyTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGNvbnN0IHZhcnlpbmdWYXJpYWJsZXMgPSB0aGlzLl9fbWFrZVZhcnlpbmdWYXJpYWJsZXNXR1NMKHNoYWRlck5vZGVzKTtcblxuICAgICAgbGV0IHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyA9ICcnO1xuICAgICAgcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzICs9IGBcbi8qIHNoYWRlcml0eTogQHtkZWZpbml0aW9uc30gKi9cbiNkZWZpbmUgUk5fSVNfTk9ERV9TSEFERVJcblxuc3RydWN0IFZlcnRleE91dHB1dCB7XG4gIEBidWlsdGluKHBvc2l0aW9uKSBwb3NpdGlvbiA6IHZlYzQ8ZjMyPixcbiAgJHt2YXJ5aW5nVmFyaWFibGVzfVxuICBAYnVpbHRpbihmcm9udF9mYWNpbmcpIGlzRnJvbnQ6IGJvb2wsXG59XG5cbi8qIHNoYWRlcml0eTogQHtwcmVyZXF1aXNpdGVzfSAqL1xuLyogc2hhZGVyaXR5OiBAe2dldHRlcnN9ICovXG4vKiBzaGFkZXJpdHk6IEB7bWF0cmljZXNHZXR0ZXJzfSAqL1xuXG4vKiBzaGFkZXJpdHk6IEB7b3B0aWNhbERlZmluaXRpb259ICovXG4vKiBzaGFkZXJpdHk6IEB7c2hhZG93RGVmaW5pdGlvbn0gKi9cbi8qIHNoYWRlcml0eTogQHtwYnJEZWZpbml0aW9ufSAqL1xuLyogc2hhZGVyaXR5OiBAe2libERlZmluaXRpb259ICovXG5gO1xuICAgICAgcmV0dXJuIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcztcbiAgICB9XG4gICAgbGV0IHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyA9ICcnO1xuICAgIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyArPSBgXG4gICAgICAjdmVyc2lvbiAzMDAgZXNcbiAgICAgIHByZWNpc2lvbiBoaWdocCBmbG9hdDtcbiAgICAgIHByZWNpc2lvbiBoaWdocCBpbnQ7XG4vKiBzaGFkZXJpdHk6IEB7ZGVmaW5pdGlvbnN9ICovXG4gICAgICAjZGVmaW5lIFJOX0lTX05PREVfU0hBREVSXG4gIC8qIHNoYWRlcml0eTogQHtwcmVyZXF1aXNpdGVzfSAqL1xuICAgICAgZmxhdCBpbiB1dmVjNCB2X2luc3RhbmNlSWRzO1xuYDtcbiAgICBwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gJy8qIHNoYWRlcml0eTogQHtnZXR0ZXJzfSAqLyc7XG4gICAgcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzICs9ICcvKiBzaGFkZXJpdHk6IEB7bWF0cmljZXNHZXR0ZXJzfSAqLyc7XG4gICAgcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzICs9ICcvKiBzaGFkZXJpdHk6IEB7b3B0aWNhbERlZmluaXRpb259ICovJztcbiAgICBwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gJy8qIHNoYWRlcml0eTogQHtzaGFkb3dEZWZpbml0aW9ufSAqLyc7XG4gICAgcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzICs9ICcvKiBzaGFkZXJpdHk6IEB7cGJyRGVmaW5pdGlvbn0gKi8nO1xuICAgIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyArPSAnLyogc2hhZGVyaXR5OiBAe2libERlZmluaXRpb259ICovJztcbiAgICBwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gJ2xheW91dChsb2NhdGlvbiA9IDApIG91dCB2ZWM0IHJ0MDsnO1xuICAgIHJldHVybiBwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXM7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIHZhcmlhYmxlIGFzc2lnbm1lbnQgc3RhdGVtZW50IHdpdGggcHJvcGVyIHR5cGUgZGVjbGFyYXRpb24uXG4gICAqIENyZWF0ZXMgYXBwcm9wcmlhdGUgc3ludGF4IGZvciBib3RoIFdlYkdMIChHTFNMKSBhbmQgV2ViR1BVIChXR1NMKSBiYXNlZCBvbiB0aGUgY3VycmVudCByZW5kZXIgYmFja2VuZC5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHZhck5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgdmFyaWFibGUgdG8gZGVjbGFyZVxuICAgKiBAcGFyYW0gaW5wdXRTb2NrZXQgLSBUaGUgc29ja2V0IGNvbnRhaW5pbmcgdHlwZSBhbmQgZGVmYXVsdCB2YWx1ZSBpbmZvcm1hdGlvblxuICAgKiBAcmV0dXJucyBUaGUgdmFyaWFibGUgYXNzaWdubWVudCBzdGF0ZW1lbnQgc3RyaW5nXG4gICAqL1xuICBnZXRBc3NpZ25tZW50U3RhdGVtZW50KFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHZhck5hbWU6IHN0cmluZyxcbiAgICBpbnB1dFNvY2tldDogU29ja2V0PHN0cmluZywgQ29tcG9zaXRpb25UeXBlRW51bSwgQ29tcG9uZW50VHlwZUVudW0sIFNvY2tldERlZmF1bHRWYWx1ZT5cbiAgKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGNvbnN0IHdnc2xUeXBlU3RyID0gaW5wdXRTb2NrZXQhLmNvbXBvc2l0aW9uVHlwZS50b1dHU0xUeXBlKGlucHV0U29ja2V0IS5jb21wb25lbnRUeXBlKTtcbiAgICAgIGNvbnN0IHdnc2xJbml0aWFsVmFsdWUgPSBpbnB1dFNvY2tldCEuY29tcG9zaXRpb25UeXBlLmdldFdnc2xJbml0aWFsVmFsdWUoaW5wdXRTb2NrZXQhLmNvbXBvbmVudFR5cGUpO1xuICAgICAgLy8gRm9yIHN0cnVjdCB0eXBlcyAod2hlcmUgZ2V0V2dzbEluaXRpYWxWYWx1ZSByZXR1cm5zICd1bmtub3duJyksIGRlY2xhcmUgd2l0aG91dCBpbml0aWFsaXphdGlvblxuICAgICAgbGV0IHJvd1N0cjogc3RyaW5nO1xuICAgICAgaWYgKHdnc2xJbml0aWFsVmFsdWUgPT09ICd1bmtub3duJykge1xuICAgICAgICByb3dTdHIgPSBgdmFyICR7dmFyTmFtZX06ICR7d2dzbFR5cGVTdHJ9O1xcbmA7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICByb3dTdHIgPSBgdmFyICR7dmFyTmFtZX06ICR7d2dzbFR5cGVTdHJ9ID0gJHt3Z3NsSW5pdGlhbFZhbHVlfTtcXG5gO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHJvd1N0cjtcbiAgICB9XG4gICAgbGV0IGdsc2xUeXBlU3RyID0gaW5wdXRTb2NrZXQhLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKGlucHV0U29ja2V0IS5jb21wb25lbnRUeXBlKTtcbiAgICAvLyBGb3Igc3RydWN0IHR5cGVzLCByZW1vdmUgdGhlICdzdHJ1Y3QgJyBwcmVmaXggZm9yIEdMU0wgdmFyaWFibGUgZGVjbGFyYXRpb25zXG4gICAgaWYgKGdsc2xUeXBlU3RyLnN0YXJ0c1dpdGgoJ3N0cnVjdCAnKSkge1xuICAgICAgZ2xzbFR5cGVTdHIgPSBnbHNsVHlwZVN0ci5yZXBsYWNlKCdzdHJ1Y3QgJywgJycpO1xuICAgIH1cbiAgICBjb25zdCBnbHNsSW5pdGlhbFZhbHVlID0gaW5wdXRTb2NrZXQhLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsSW5pdGlhbFZhbHVlKGlucHV0U29ja2V0IS5jb21wb25lbnRUeXBlKTtcbiAgICAvLyBGb3Igc3RydWN0IHR5cGVzICh3aGVyZSBnZXRHbHNsSW5pdGlhbFZhbHVlIHJldHVybnMgJ3Vua25vd24nKSwgZGVjbGFyZSB3aXRob3V0IGluaXRpYWxpemF0aW9uXG4gICAgbGV0IHJvd1N0cjogc3RyaW5nO1xuICAgIGlmIChnbHNsSW5pdGlhbFZhbHVlID09PSAndW5rbm93bicpIHtcbiAgICAgIHJvd1N0ciA9IGAke2dsc2xUeXBlU3RyfSAke3Zhck5hbWV9O1xcbmA7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJvd1N0ciA9IGAke2dsc2xUeXBlU3RyfSAke3Zhck5hbWV9ID0gJHtnbHNsSW5pdGlhbFZhbHVlfTtcXG5gO1xuICAgIH1cbiAgICByZXR1cm4gcm93U3RyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB2YXJ5aW5nIHZhcmlhYmxlIGFzc2lnbm1lbnQgc3RhdGVtZW50IGZvciBmcmFnbWVudC9waXhlbCBzaGFkZXJzLlxuICAgKiBDcmVhdGVzIGNvZGUgdG8gcmVhZCB2YXJ5aW5nIHZhcmlhYmxlcyBwYXNzZWQgZnJvbSB2ZXJ0ZXggc2hhZGVyIHdpdGggcHJvcGVyIHR5cGUgZGVjbGFyYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSB2YXJOYW1lIC0gVGhlIG5hbWUgb2YgdGhlIHZhcmlhYmxlIHRvIGRlY2xhcmVcbiAgICogQHBhcmFtIGlucHV0U29ja2V0IC0gVGhlIHNvY2tldCBjb250YWluaW5nIHR5cGUgaW5mb3JtYXRpb25cbiAgICogQHBhcmFtIGlucHV0Tm9kZSAtIFRoZSBzaGFkZXIgbm9kZSB0aGF0IHByb3ZpZGVzIHRoZSB2YXJ5aW5nIHZhcmlhYmxlXG4gICAqIEByZXR1cm5zIFRoZSB2YXJ5aW5nIHZhcmlhYmxlIGFzc2lnbm1lbnQgc3RhdGVtZW50IHN0cmluZyBmb3IgZnJhZ21lbnQgc2hhZGVyXG4gICAqL1xuICBnZXRBc3NpZ25tZW50VmFyeWluZ1N0YXRlbWVudEluUGl4ZWxTaGFkZXIoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgdmFyTmFtZTogc3RyaW5nLFxuICAgIGlucHV0U29ja2V0OiBTb2NrZXQ8c3RyaW5nLCBDb21wb3NpdGlvblR5cGVFbnVtLCBDb21wb25lbnRUeXBlRW51bSwgU29ja2V0RGVmYXVsdFZhbHVlPixcbiAgICBpbnB1dE5vZGU6IEFic3RyYWN0U2hhZGVyTm9kZSxcbiAgICBvdXRwdXROYW1lT2ZQcmV2OiBzdHJpbmdcbiAgKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGNvbnN0IHdnc2xUeXBlU3RyID0gaW5wdXRTb2NrZXQhLmNvbXBvc2l0aW9uVHlwZS50b1dHU0xUeXBlKGlucHV0U29ja2V0IS5jb21wb25lbnRUeXBlKTtcbiAgICAgIGNvbnN0IHJvd1N0ciA9IGB2YXIgJHt2YXJOYW1lfTogJHt3Z3NsVHlwZVN0cn0gPSBpbnB1dC4ke2lucHV0Tm9kZS5zaGFkZXJGdW5jdGlvbk5hbWV9XyR7aW5wdXROb2RlLnNoYWRlck5vZGVVaWR9XyR7b3V0cHV0TmFtZU9mUHJldn07XFxuYDtcbiAgICAgIHJldHVybiByb3dTdHI7XG4gICAgfVxuICAgIGNvbnN0IGdsc2xUeXBlU3RyID0gaW5wdXRTb2NrZXQhLmNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKGlucHV0U29ja2V0IS5jb21wb25lbnRUeXBlKTtcbiAgICBjb25zdCByb3dTdHIgPSBgJHtnbHNsVHlwZVN0cn0gJHt2YXJOYW1lfSA9IHZfJHtpbnB1dE5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lfV8ke2lucHV0Tm9kZS5zaGFkZXJOb2RlVWlkfV8ke291dHB1dE5hbWVPZlByZXZ9O1xcbmA7XG4gICAgcmV0dXJuIHJvd1N0cjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdmFyeWluZyB2YXJpYWJsZSBhc3NpZ25tZW50IHN0YXRlbWVudCBmb3IgdmVydGV4IHNoYWRlcnMuXG4gICAqIENyZWF0ZXMgY29kZSB0byB3cml0ZSB2YXJ5aW5nIHZhcmlhYmxlcyB0aGF0IHdpbGwgYmUgcGFzc2VkIHRvIGZyYWdtZW50IHNoYWRlci5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGlucHV0Tm9kZSAtIFRoZSBzaGFkZXIgbm9kZSB0aGF0IHByb3ZpZGVzIHRoZSB2YXJ5aW5nIHZhcmlhYmxlXG4gICAqIEBwYXJhbSB2YXJOYW1lcyAtIEFycmF5IG9mIHZhcmlhYmxlIG5hbWVzIHRvIGFzc2lnblxuICAgKiBAcGFyYW0gaiAtIEluZGV4IG9mIHRoZSBjdXJyZW50IHZhcmlhYmxlIGluIHRoZSB2YXJOYW1lcyBhcnJheVxuICAgKiBAcmV0dXJucyBUaGUgdmFyeWluZyB2YXJpYWJsZSBhc3NpZ25tZW50IHN0YXRlbWVudCBzdHJpbmcgZm9yIHZlcnRleCBzaGFkZXJcbiAgICovXG4gIGdldEFzc2lnbm1lbnRWYXJ5aW5nU3RhdGVtZW50SW5WZXJ0ZXhTaGFkZXIoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgaW5wdXROb2RlOiBBYnN0cmFjdFNoYWRlck5vZGUsXG4gICAgdmFyTmFtZXM6IHN0cmluZ1tdLFxuICAgIGo6IG51bWJlclxuICApIHtcbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgcmV0dXJuIGBvdXRwdXQuJHtpbnB1dE5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lfV8ke2lucHV0Tm9kZS5zaGFkZXJOb2RlVWlkfSA9ICR7dmFyTmFtZXNbal19O1xcbmA7XG4gICAgfVxuICAgIHJldHVybiBgdl8ke2lucHV0Tm9kZS5zaGFkZXJGdW5jdGlvbk5hbWV9XyR7aW5wdXROb2RlLnNoYWRlck5vZGVVaWR9ID0gJHt2YXJOYW1lc1tqXX07XFxuYDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBhdHRyaWJ1dGUgbmFtZXMgdXNlZCBieSB0aGlzIHNoYWRlciBwYXJ0LlxuICAgKiBTdWJjbGFzc2VzIHNob3VsZCBvdmVycmlkZSB0aGlzIHRvIGRlZmluZSB3aGljaCB2ZXJ0ZXggYXR0cmlidXRlcyBhcmUgdXNlZC5cbiAgICpcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgYXR0cmlidXRlIG5hbWUgbWFwcGluZ3NcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVOYW1lcygpOiBBdHRyaWJ1dGVOYW1lcyB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBhdHRyaWJ1dGUgc2VtYW50aWNzIHVzZWQgYnkgdGhpcyBzaGFkZXIgcGFydC5cbiAgICogU3ViY2xhc3NlcyBzaG91bGQgb3ZlcnJpZGUgdGhpcyB0byBkZWZpbmUgdGhlIHNlbWFudGljIG1lYW5pbmcgb2YgZWFjaCBhdHRyaWJ1dGUuXG4gICAqXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHZlcnRleCBhdHRyaWJ1dGUgZW51bXMgZGVmaW5pbmcgdGhlIHNlbWFudGljc1xuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZVNlbWFudGljcygpOiBBcnJheTxWZXJ0ZXhBdHRyaWJ1dGVFbnVtPiB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvc2l0aW9uIHR5cGVzIGZvciBlYWNoIHZlcnRleCBhdHRyaWJ1dGUgdXNlZCBieSB0aGlzIHNoYWRlciBwYXJ0LlxuICAgKiBTdWJjbGFzc2VzIHNob3VsZCBvdmVycmlkZSB0aGlzIHRvIGRlZmluZSB0aGUgZGF0YSBjb21wb3NpdGlvbiAoc2NhbGFyLCB2ZWMyLCB2ZWMzLCBldGMuKS5cbiAgICpcbiAgICogQHJldHVybnMgQXJyYXkgb2YgY29tcG9zaXRpb24gdHlwZSBlbnVtcyBkZWZpbmluZyB0aGUgZGF0YSBzdHJ1Y3R1cmVcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVDb21wb3NpdGlvbnMoKTogQXJyYXk8Q29tcG9zaXRpb25UeXBlRW51bT4ge1xuICAgIHJldHVybiBbXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggc2hhZGVyIGRlZmluaXRpb25zIGNvZGUuXG4gICAqIFN1YmNsYXNzZXMgc2hvdWxkIG92ZXJyaWRlIHRoaXMgdG8gcHJvdmlkZSBzaGFkZXItc3BlY2lmaWMgZGVmaW5pdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIFZlcnRleCBzaGFkZXIgZGVmaW5pdGlvbnMgY29kZSBzdHJpbmdcbiAgICovXG4gIGdldFZlcnRleFNoYWRlckRlZmluaXRpb25zKF9lbmdpbmU6IEVuZ2luZSk6IHN0cmluZyB7XG4gICAgcmV0dXJuICcnO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHBpeGVsL2ZyYWdtZW50IHNoYWRlciBkZWZpbml0aW9ucyBjb2RlLlxuICAgKiBTdWJjbGFzc2VzIHNob3VsZCBvdmVycmlkZSB0aGlzIHRvIHByb3ZpZGUgc2hhZGVyLXNwZWNpZmljIGRlZmluaXRpb25zLlxuICAgKlxuICAgKiBAcmV0dXJucyBGcmFnbWVudCBzaGFkZXIgZGVmaW5pdGlvbnMgY29kZSBzdHJpbmdcbiAgICovXG4gIGdldFBpeGVsU2hhZGVyRGVmaW5pdGlvbnMoX2VuZ2luZTogRW5naW5lKTogc3RyaW5nIHtcbiAgICByZXR1cm4gJyc7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHFCQUE2QztBQUV0RCxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLDBCQUEwQjtBQUduQyxPQUFPLHNCQUFzQjtBQUM3QixPQUFPLHdCQUF3QjtBQUUvQixTQUFTLHdCQUF3QjtBQUdqQyxJQUFNLGtCQUFrQixPQUFPLGtCQUFrQixlQUFlLGdCQUFnQixtQkFBbUI7QUFPNUYsSUFBTSxxQkFBTixjQUFpQyxpQkFBaUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUXZELGFBQWEsUUFBZ0IsZUFBd0I7QUFDbkQsUUFBSSxPQUFPLFlBQVkseUJBQXlCLGNBQWMsUUFBUTtBQUNwRSxVQUFJLGVBQWU7QUFDakIsWUFBSUEsT0FBTTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBSWhCLGdCQUFnQixJQUFJO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFLZCxlQUFPQTtBQUFBLE1BQ1Q7QUFDQSxVQUFJLE1BQU07QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQVFWLGFBQU87QUFBQSxJQUNUO0FBRUEsUUFBSSxlQUFlO0FBQ2pCLGFBQU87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QWEsYUFBYTtBQUN0RixVQUFNLFNBQVMsR0FBRyxXQUFXLElBQUksT0FBTyxRQUFRLFVBQVUsa0JBQWtCLElBQUksVUFBVSxhQUFhLElBQUksZ0JBQWdCO0FBQUE7QUFDM0gsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBWUEsNENBQ0UsUUFDQSxXQUNBLFVBQ0EsR0FDQTtBQUNBLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsYUFBTyxVQUFVLFVBQVUsa0JBQWtCLElBQUksVUFBVSxhQUFhLE1BQU0sU0FBUyxDQUFDLENBQUM7QUFBQTtBQUFBLElBQzNGO0FBQ0EsV0FBTyxLQUFLLFVBQVUsa0JBQWtCLElBQUksVUFBVSxhQUFhLE1BQU0sU0FBUyxDQUFDLENBQUM7QUFBQTtBQUFBLEVBQ3RGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLGlCQUFpQztBQUNuQyxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLHFCQUFpRDtBQUNuRCxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLHdCQUFvRDtBQUN0RCxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSwyQkFBMkIsU0FBeUI7QUFDbEQsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDBCQUEwQixTQUF5QjtBQUNqRCxXQUFPO0FBQUEsRUFDVDtBQUNGOyIsCiAgIm5hbWVzIjogWyJzdHIiLCAiX19tYWtlVmFyeWluZ1ZhcmlhYmxlc1dHU0wiLCAidmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyIsICJwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXMiLCAicm93U3RyIl0KfQo=
