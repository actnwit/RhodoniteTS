// src/foundation/materials/core/ShaderGraphResolver.ts
import { ComponentType } from "../../definitions/ComponentType.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { Logger } from "../../misc/Logger.js";
import { AbstractShaderNode } from "./AbstractShaderNode.js";
import { constructShaderNodesFromJson } from "./ShaderNodeFactories.js";
var ShaderGraphResolver = class _ShaderGraphResolver {
  /**
   * Creates a complete vertex shader code from the given vertex and varying nodes.
   * This method performs topological sorting of nodes, generates function definitions,
   * and constructs the main shader body with proper variable declarations and connections.
   *
   * @param engine - The engine instance
   * @param vertexNodes - Array of shader nodes that contribute to vertex processing
   * @param varyingNodes - Array of shader nodes that pass data from vertex to fragment stage
   * @param commonShaderPart - The CommonShaderPart instance for shader code generation
   * @param isFullVersion - Whether to generate a full version with all prerequisites and boilerplate
   * @returns Complete vertex shader code as a string, or undefined if generation fails
   */
  static createVertexShaderCode(engine, vertexNodes, varyingNodes, commonShaderPart) {
    const shaderNodes = vertexNodes.concat();
    const sortedShaderNodes = this._s(shaderNodes);
    let vertexShaderPrerequisites = "";
    const nodes = sortedShaderNodes.concat(varyingNodes);
    vertexShaderPrerequisites += commonShaderPart.getVertexPrerequisites(engine, nodes);
    let shaderBody = "";
    shaderBody += _ShaderGraphResolver.$s(
      engine,
      // sortedShaderNodes,
      sortedShaderNodes.concat(varyingNodes.filter((node) => node.getShaderStage() !== "Fragment")),
      ShaderType.VertexShader
    );
    try {
      shaderBody += _ShaderGraphResolver.at(engine, nodes, true, commonShaderPart);
    } catch (e) {
      Logger.default.error(e);
      return void 0;
    }
    const shader = vertexShaderPrerequisites + shaderBody;
    return shader;
  }
  /**
   * Creates a complete fragment/pixel shader code from the given pixel nodes.
   * This method performs topological sorting, generates function definitions,
   * and constructs the main shader body for fragment processing.
   *
   * @param engine - The engine instance
   * @param pixelNodes - Array of shader nodes that contribute to fragment processing
   * @param commonShaderPart - The CommonShaderPart instance for shader code generation
   * @param isFullVersion - Whether to generate a full version with all prerequisites and boilerplate
   * @returns Complete fragment shader code as a string, or undefined if generation fails
   */
  static createPixelShaderCode(engine, pixelNodes, commonShaderPart, shadingGroups) {
    const shaderNodes = pixelNodes.concat();
    const sortedShaderNodes = this._s(shaderNodes);
    let pixelShaderPrerequisites = commonShaderPart.getPixelPrerequisites(engine, sortedShaderNodes);
    let shaderBody = "";
    shaderBody += _ShaderGraphResolver.$s(
      engine,
      sortedShaderNodes.filter((node) => node.getShaderStage() !== "Vertex"),
      ShaderType.PixelShader,
      new Set(commonShaderPart.getEmbeddedShaderFunctionNames())
    );
    let shadingSections;
    if (commonShaderPart.hasShadingSection && shadingGroups != null && shadingGroups.size > 0) {
      const functionPrefix = commonShaderPart.getShadingFunctionNamePrefix();
      shadingSections = [];
      const sortedObjectIds = Array.from(shadingGroups.keys()).sort((a, b) => a - b);
      for (const objectId of sortedObjectIds) {
        const shadingNodes = shadingGroups.get(objectId);
        const sortedShadingNodes = this._s(shadingNodes);
        const { varInputNames, varOutputNames, collectedShaderBody } = this.bt(
          engine,
          sortedShadingNodes,
          false,
          commonShaderPart
        );
        const body = collectedShaderBody + this.ct(engine, sortedShadingNodes, varInputNames, varOutputNames, false);
        shadingSections.push({ objectId, functionName: `${functionPrefix}_${objectId}`, body });
      }
    }
    try {
      shaderBody += _ShaderGraphResolver.at(
        engine,
        sortedShaderNodes,
        false,
        commonShaderPart,
        shadingSections
      );
    } catch (e) {
      Logger.default.error(e);
      return void 0;
    }
    const shader = pixelShaderPrerequisites + shaderBody;
    return shader;
  }
  /**
   * Groups the nodes reachable to each outShadingColor terminal by the component
   * that authored it. Merged raymarching graphs prefix node ids with `comp<N>_`,
   * where N is the component SID and also the recorded object id.
   *
   * Graphs without that prefix (e.g. a single component built directly) are grouped
   * under object id 0.
   */
  static dt(json, nodeInstances) {
    var _a, _b;
    const groups = /* @__PURE__ */ new Map();
    const incoming = /* @__PURE__ */ new Map();
    for (const connection of json.connections) {
      const list = incoming.get(connection.to.id);
      if (list == null) {
        incoming.set(connection.to.id, [connection.from.id]);
      } else {
        list.push(connection.from.id);
      }
    }
    for (const node of json.nodes) {
      if (node.name !== "OutShadingColor") {
        continue;
      }
      const prefixMatch = /^comp(\d+)_/.exec(node.id);
      const objectId = prefixMatch != null ? Number.parseInt(prefixMatch[1], 10) : 0;
      const group = (_a = groups.get(objectId)) != null ? _a : [];
      const groupUids = new Set(group.map((groupNode) => groupNode.shaderNodeUid));
      const visited = /* @__PURE__ */ new Set();
      const stack = [node.id];
      while (stack.length > 0) {
        const id = stack.pop();
        if (visited.has(id)) {
          continue;
        }
        visited.add(id);
        const instance = nodeInstances[id];
        if (instance != null && !groupUids.has(instance.shaderNodeUid)) {
          group.push(instance);
          groupUids.add(instance.shaderNodeUid);
        }
        for (const fromId of (_b = incoming.get(id)) != null ? _b : []) {
          stack.push(fromId);
        }
      }
      groups.set(objectId, group);
    }
    return groups;
  }
  /**
   * Validates that all shader nodes have their required input connections properly set.
   * This is a validation step to ensure the shader graph is complete before code generation.
   *
   * @param shaderNodes - Array of shader nodes to validate
   * @returns True if all nodes are valid, false if any node has missing required connections
   * @private
   */
  static nt(shaderNodes) {
    const _shaderNodeUids = [];
    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];
      for (let j = 0; j < shaderNode.inputConnections.length; j++) {
        const inputConnection = shaderNode.inputConnections[j];
        if (inputConnection == null) {
          return false;
        }
      }
    }
    return true;
  }
  /**
   * Performs topological sorting on shader nodes to determine the correct execution order.
   * Uses Kahn's algorithm (BFS-based) to sort nodes based on their dependencies.
   * This ensures that nodes are processed in the correct order during shader execution.
   *
   * @param shaderNodes - Array of shader nodes to sort
   * @returns Array of shader nodes sorted in topological order
   * @throws Error if the graph contains cycles
   * @private
   */
  static _s(shaderNodes) {
    const sortedNodeArray = [];
    const inputNumArray = [];
    const queue = [];
    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];
      let count = 0;
      for (const inputConnection of shaderNode.inputConnections) {
        if (inputConnection != null) {
          count++;
        }
      }
      inputNumArray[i] = count;
    }
    const outputNodes = [];
    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];
      for (const inputConnection of shaderNode.inputConnections) {
        if (inputConnection == null) {
          continue;
        }
        const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
        const inputNodeIdx = shaderNodes.indexOf(inputNode);
        if (outputNodes[inputNodeIdx] == null) {
          outputNodes[inputNodeIdx] = [];
        }
        outputNodes[inputNodeIdx].push(shaderNode);
      }
    }
    for (let i = 0; i < shaderNodes.length; i++) {
      if (outputNodes[i] == null) {
        outputNodes[i] = [];
      }
    }
    for (let i = 0; i < shaderNodes.length; i++) {
      if (inputNumArray[i] === 0) {
        queue.push(shaderNodes[i]);
      }
    }
    while (queue.length > 0) {
      const now = queue.shift();
      sortedNodeArray.push(now);
      const nowIdx = shaderNodes.indexOf(now);
      for (const outputNode of outputNodes[nowIdx]) {
        inputNumArray[shaderNodes.indexOf(outputNode)]--;
        if (inputNumArray[shaderNodes.indexOf(outputNode)] === 0) {
          queue.push(outputNode);
        }
      }
    }
    if (sortedNodeArray.length !== shaderNodes.length) {
      Logger.default.error("graph is cyclic");
    }
    return sortedNodeArray;
  }
  /**
   * Generates function definitions for all unique shader nodes.
   * Collects shader function code from each node type and removes duplicates
   * to create the function definition section of the shader.
   *
   * @param engine - The engine instance
   * @param shaderNodes - Array of shader nodes to generate functions for
   * @param shaderType - Type of shader (vertex or fragment) being generated
   * @returns String containing all function definitions
   * @private
   */
  static $s(engine, shaderNodes, shaderType, embeddedShaderFunctionNames) {
    let shaderText = "";
    const existVertexFunctions = [];
    for (let i = 0; i < shaderNodes.length; i++) {
      const materialNode = shaderNodes[i];
      if (existVertexFunctions.indexOf(materialNode.shaderFunctionName) !== -1) {
        continue;
      }
      existVertexFunctions.push(materialNode.shaderFunctionName);
      if (embeddedShaderFunctionNames == null ? void 0 : embeddedShaderFunctionNames.has(materialNode.shaderFunctionName)) {
        continue;
      }
      shaderText += materialNode.getShaderCode(engine, shaderType);
    }
    return shaderText;
  }
  /**
   * Defines varying variables for vertex-to-fragment communication.
   * @private
   */
  static et(engine, shaderNodes, isVertexStage) {
    let shaderBody = "";
    const definedVaryings = /* @__PURE__ */ new Set();
    if (engine.engineState.currentRenderBackend !== RenderBackend.WebGPU) {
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
            const varyingName = `v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
            if (definedVaryings.has(varyingName)) {
              continue;
            }
            definedVaryings.add(varyingName);
            const type = input.compositionType.getGlslStr(input.componentType);
            const needsFlat = input.componentType.isInteger() || input.componentType.isUnsignedInteger() || input.componentType === ComponentType.Bool;
            const flatModifier = needsFlat ? "flat " : "";
            shaderBody += `${flatModifier}${isVertexStage ? "out" : "in"} ${type} ${varyingName};
`;
          }
        }
      }
    }
    return shaderBody;
  }
  /**
   * Collects input and output variable names for shader nodes.
   * @private
   */
  static bt(engine, shaderNodes, isVertexStage, commonShaderPart) {
    const varInputNames = [];
    const varOutputNames = [];
    let collectedShaderBody = "";
    const existingInputs = /* @__PURE__ */ new Set();
    const existingOutputs = /* @__PURE__ */ new Set();
    const existingOutputsVarName = /* @__PURE__ */ new Map();
    for (let i = 0; i < shaderNodes.length; i++) {
      varInputNames[i] = [];
      varOutputNames[i] = [];
    }
    for (let i = 0; i < shaderNodes.length; i++) {
      this.ft(i, shaderNodes, varOutputNames, existingOutputs, existingOutputsVarName);
    }
    for (let i = 0; i < shaderNodes.length; i++) {
      collectedShaderBody += this.gt(
        engine,
        i,
        shaderNodes,
        varInputNames,
        varOutputNames,
        existingInputs,
        existingOutputsVarName,
        isVertexStage,
        commonShaderPart
      );
    }
    return { varInputNames, varOutputNames, collectedShaderBody };
  }
  /**
   * Collects input variables for a specific node.
   * @private
   */
  static gt(engine, nodeIndex, shaderNodes, varInputNames, varOutputNames, existingInputs, existingOutputsVarName, isVertexStage, commonShaderPart) {
    const shaderNode = shaderNodes[nodeIndex];
    if (varInputNames[nodeIndex] == null) {
      varInputNames[nodeIndex] = [];
    }
    if (nodeIndex - 1 >= 0 && varOutputNames[nodeIndex - 1] == null) {
      varOutputNames[nodeIndex - 1] = [];
    }
    const inputConnections = shaderNode.inputConnections;
    let shaderBody = "";
    for (let j = 0; j < shaderNode.getInputs().length; j++) {
      const inputConnection = inputConnections[j];
      if (inputConnection == null) {
        const defaultValue = this.ht(engine, shaderNode, j);
        if (defaultValue) {
          varInputNames[nodeIndex].push(defaultValue);
        }
        continue;
      }
      const { varName, rowStr } = this.it(
        engine,
        inputConnection,
        shaderNode,
        isVertexStage,
        existingInputs,
        commonShaderPart
      );
      const outputKey = `${inputConnection.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
      const existVarName = existingOutputsVarName.get(outputKey);
      const inputNode = AbstractShaderNode._shaderNodes[inputConnection.shaderNodeUid];
      const isFragmentConsumingVertex = !isVertexStage && inputNode.getShaderStage() === "Vertex" && shaderNode.getShaderStage() === "Fragment";
      const usedVarName = isFragmentConsumingVertex ? varName : existVarName || varName;
      if (usedVarName === varName) {
        shaderBody += rowStr;
      }
      varInputNames[nodeIndex].push(usedVarName);
    }
    return shaderBody;
  }
  /**
   * Checks if the defaultValue is a struct type (Record<string, ValueTypes>) rather than a primitive ValueTypes.
   * @private
   */
  static jt(defaultValue) {
    if (typeof defaultValue !== "object" || defaultValue === null) {
      return false;
    }
    if ("_v" in defaultValue && ArrayBuffer.isView(defaultValue._v)) {
      return false;
    }
    return true;
  }
  /**
   * Gets the struct name from the compositionType's glslStr property.
   * If the glslStr starts with 'struct ', extracts and returns the struct name.
   * @private
   */
  static kt(compositionType) {
    const glslStr = compositionType.getGlslStr(ComponentType.Unknown);
    if (glslStr.startsWith("struct ")) {
      return glslStr.replace("struct ", "");
    }
    return void 0;
  }
  /**
   * Generates a shader initialization string for a struct type default value.
   * @private
   */
  static lt(compositionType, defaultValue, isWebGPU) {
    var _a;
    const structName = (_a = this.kt(compositionType)) != null ? _a : "";
    const memberValues = [];
    for (const [_key, value] of Object.entries(defaultValue)) {
      if (isWebGPU) {
        memberValues.push(value.wgslStrAsFloat);
      } else {
        memberValues.push(value.glslStrAsFloat);
      }
    }
    return `${structName}(${memberValues.join(", ")})`;
  }
  /**
   * Gets default value for an input socket.
   * If the socket has a defaultValue defined, it will be used.
   * Otherwise, a zero value based on the socket's compositionType and componentType will be generated.
   * @private
   */
  static ht(engine, shaderNode, inputIndex) {
    const inputSocket = shaderNode.getInputs()[inputIndex];
    const isWebGPU = engine.engineState.currentRenderBackend === RenderBackend.WebGPU;
    const isBool = inputSocket.componentType === ComponentType.Bool;
    const isInt = inputSocket.componentType === ComponentType.Int || inputSocket.componentType === ComponentType.UnsignedInt;
    if (inputSocket.defaultValue != null) {
      if (this.jt(inputSocket.defaultValue)) {
        return this.lt(inputSocket.compositionType, inputSocket.defaultValue, isWebGPU);
      }
      const primitiveValue = inputSocket.defaultValue;
      if (isBool) {
        return primitiveValue._v[0] > 0.5 ? "true" : "false";
      }
      if (inputSocket.componentType === ComponentType.UnsignedInt) {
        return isWebGPU ? primitiveValue.wgslStrAsUint : primitiveValue.glslStrAsUint;
      }
      if (isInt) {
        return isWebGPU ? primitiveValue.wgslStrAsInt : primitiveValue.glslStrAsInt;
      }
      return isWebGPU ? primitiveValue.wgslStrAsFloat : primitiveValue.glslStrAsFloat;
    }
    return isWebGPU ? inputSocket.compositionType.getWgslInitialValue(inputSocket.componentType) : inputSocket.compositionType.getGlslInitialValue(inputSocket.componentType);
  }
  /**
   * Processes an input connection and returns variable name and shader statement.
   * @private
   */
  static it(engine, inputConnection, shaderNode, isVertexStage, existingInputs, commonShaderPart) {
    const inputNode = AbstractShaderNode._shaderNodes[inputConnection.shaderNodeUid];
    const outputSocketOfPrev = inputNode.getOutput(inputConnection.outputNameOfPrev);
    const inputSocketOfThis = shaderNode.getInput(inputConnection.inputNameOfThis);
    const varName = `${outputSocketOfPrev.name}_${inputConnection.shaderNodeUid}_to_${shaderNode.shaderNodeUid}`;
    let rowStr = "";
    const isFragmentConsumingVertex = !isVertexStage && inputNode.getShaderStage() === "Vertex" && shaderNode.getShaderStage() === "Fragment";
    const baseInputKey = `${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
    const inputKey = isFragmentConsumingVertex ? `${baseInputKey}_toFragment_${shaderNode.shaderNodeUid}` : baseInputKey;
    if (!existingInputs.has(inputKey)) {
      rowStr = commonShaderPart.getAssignmentStatement(engine, varName, inputSocketOfThis);
      if (isFragmentConsumingVertex) {
        rowStr = commonShaderPart.getAssignmentVaryingStatementInPixelShader(
          engine,
          varName,
          inputSocketOfThis,
          inputNode,
          inputConnection.outputNameOfPrev
        );
      }
      existingInputs.add(inputKey);
    }
    return { varName, rowStr };
  }
  /**
   * Collects output variables for a specific node.
   * @private
   */
  static ft(nodeIndex, shaderNodes, varOutputNames, existingOutputs, existingOutputsVarName) {
    const prevShaderNode = shaderNodes[nodeIndex - 1];
    if (!prevShaderNode) return;
    for (let j = 0; j < shaderNodes.length; j++) {
      const targetShaderNode = shaderNodes[j];
      const targetNodeInputConnections = targetShaderNode.inputConnections;
      for (let k = 0; k < targetNodeInputConnections.length; k++) {
        const inputConnection = targetNodeInputConnections[k];
        if (inputConnection == null || prevShaderNode.shaderNodeUid !== inputConnection.shaderNodeUid) {
          continue;
        }
        const outputKey = `${inputConnection.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
        if (!existingOutputs.has(outputKey)) {
          const inputNode = AbstractShaderNode._shaderNodes[inputConnection.shaderNodeUid];
          const outputSocketOfPrev = inputNode.getOutput(inputConnection.outputNameOfPrev);
          const varName = `${outputSocketOfPrev.name}_${inputConnection.shaderNodeUid}_to_${targetShaderNode.shaderNodeUid}`;
          if (nodeIndex - 1 >= 0) {
            varOutputNames[nodeIndex - 1].push(varName);
          }
          existingOutputsVarName.set(outputKey, varName);
          existingOutputs.add(outputKey);
        }
      }
    }
  }
  /**
   * Generates shader code for the nodes.
   * @private
   */
  static ct(engine, shaderNodes, varInputNames, varOutputNames, isVertexStage) {
    let shaderBody = "";
    let dummyVarCounter = 0;
    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];
      if (isVertexStage && shaderNode.getShaderStage() === "Fragment" || !isVertexStage && shaderNode.getShaderStage() === "Vertex") {
        continue;
      }
      if (varInputNames[i] == null) {
        varInputNames[i] = [];
      }
      if (varOutputNames[i] == null) {
        varOutputNames[i] = [];
      }
      const outputs = shaderNode.getOutputs();
      if (outputs.length > 0) {
        const outputNameToVarName = /* @__PURE__ */ new Map();
        const nodeUidPattern = `_${shaderNode.shaderNodeUid}_to_`;
        for (const varName of varOutputNames[i]) {
          const splitIndex = varName.indexOf(nodeUidPattern);
          if (splitIndex !== -1) {
            const outputName = varName.substring(0, splitIndex);
            outputNameToVarName.set(outputName, varName);
          }
        }
        const orderedOutputVarNames = [];
        const isWebGPU = engine.engineState.currentRenderBackend === RenderBackend.WebGPU;
        for (let j = 0; j < outputs.length; j++) {
          const output = outputs[j];
          const existingVarName = outputNameToVarName.get(output.name);
          if (existingVarName) {
            orderedOutputVarNames.push(existingVarName);
          } else {
            const type = isWebGPU ? output.compositionType.toWGSLType(output.componentType) : output.compositionType.getGlslStr(output.componentType);
            const dummyVarName = `dummy${type.replace(/[<>]/g, "")}_${dummyVarCounter++}`;
            if (isWebGPU) {
              shaderBody += `var ${dummyVarName}: ${type};
`;
            } else {
              shaderBody += `${type} ${dummyVarName};
`;
            }
            orderedOutputVarNames.push(dummyVarName);
          }
        }
        varOutputNames[i] = orderedOutputVarNames;
      }
      const functionName = shaderNode.getShaderFunctionNameDerivative(engine);
      shaderBody += shaderNode.makeCallStatement(engine, i, shaderNode, functionName, varInputNames, varOutputNames);
    }
    return shaderBody;
  }
  /**
   * Handles vertex-to-fragment data passing in vertex stage.
   * @private
   */
  static mt(engine, shaderNodes, _varInputNames, varOutputNames) {
    let shaderBody = "";
    const assignedVaryings = /* @__PURE__ */ new Set();
    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];
      for (let j = 0; j < shaderNode.inputConnections.length; j++) {
        const inputConnection = shaderNode.inputConnections[j];
        if (inputConnection == null) {
          continue;
        }
        const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
        if (inputNode.getShaderStage() === "Vertex" && shaderNode.getShaderStage() === "Fragment") {
          const varyingName = `v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
          if (assignedVaryings.has(varyingName)) {
            continue;
          }
          assignedVaryings.add(varyingName);
          const inputNodeIndex = shaderNodes.indexOf(inputNode);
          if (inputNodeIndex >= 0 && varOutputNames[inputNodeIndex]) {
            const outputNamePrefix = `${inputConnection.outputNameOfPrev}_${inputNode.shaderNodeUid}_to_`;
            let sourceVarName;
            for (const varName of varOutputNames[inputNodeIndex]) {
              if (varName.startsWith(outputNamePrefix)) {
                sourceVarName = varName;
                break;
              }
            }
            if (sourceVarName) {
              if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
                shaderBody += `output.${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev} = ${sourceVarName};
`;
              } else {
                shaderBody += `${varyingName} = ${sourceVarName};
`;
              }
            }
          }
        }
      }
    }
    return shaderBody;
  }
  /**
   * Constructs the main shader body with proper variable declarations, connections, and function calls.
   * This is the core method that generates the actual shader execution logic by:
   * - Declaring varying variables for vertex-to-fragment communication
   * - Collecting input/output variable names for each node
   * - Generating function call statements in topological order
   * - Handling vertex-to-fragment data passing
   *
   * @param engine - The engine instance
   * @param shaderNodes - Array of shader nodes sorted in topological order
   * @param isVertexStage - True for vertex shader generation, false for fragment
   * @param commonShaderPart - The CommonShaderPart instance for shader code generation
   * @param isFullVersion - Whether to include full shader boilerplate
   * @returns Complete shader main function body as a string
   * @throws Error if shader construction fails
   * @private
   */
  static at(engine, shaderNodes, isVertexStage, commonShaderPart, shadingSections) {
    let shaderBody = "";
    shaderBody += this.et(engine, shaderNodes, isVertexStage);
    shaderBody += commonShaderPart.getMainBegin(engine, isVertexStage);
    const { varInputNames, varOutputNames, collectedShaderBody } = this.bt(
      engine,
      shaderNodes,
      isVertexStage,
      commonShaderPart
    );
    shaderBody += collectedShaderBody;
    shaderBody += this.ct(engine, shaderNodes, varInputNames, varOutputNames, isVertexStage);
    if (isVertexStage) {
      shaderBody += this.mt(engine, shaderNodes, varInputNames, varOutputNames);
    }
    shaderBody += commonShaderPart.getMainEnd(engine, isVertexStage, shadingSections);
    return shaderBody;
  }
  /**
   * Generates complete vertex and fragment shader code from a JSON shader node graph definition.
   * This is the main entry point for converting a serialized shader graph into executable shader code.
   * The method performs the full pipeline: node construction, dependency resolution, stage assignment,
   * and final code generation.
   *
   * @param engine - The engine instance
   * @param json - JSON representation of the shader node graph containing nodes and connections
   * @param commonShaderPart - StandardShaderPart instance to use for shader code generation
   * @returns Object containing both vertex and fragment shader code, texture names used, or undefined if generation fails
   * @example
   * ```typescript
   * const commonShaderPart = new StandardShaderPart();
   * const shaderCode = ShaderGraphResolver.generateShaderCodeFromJson(engine, graphJson, commonShaderPart);
   * if (shaderCode) {
   *   const { vertexShader, pixelShader, textureNames } = shaderCode;
   *   // Use the generated shaders...
   * }
   * ```
   */
  static generateShaderCodeFromJson(engine, json, commonShaderPart, pixelEndNodeNames = ["outColor", "conditionalDiscard", "outDistance", "outUnion", "outShadingColor"]) {
    const { nodeInstances, textureInfos } = constructShaderNodesFromJson(json);
    const constructedNodes = Object.values(nodeInstances);
    const nodes = this._s(constructedNodes);
    resolveShaderStage(nodes);
    const varyingNodes = filterNodesForVarying(nodes, "outColor");
    const varyingNodesForDiscard = filterNodesForVarying(nodes, "conditionalDiscard");
    const allVaryingNodes = [.../* @__PURE__ */ new Set([...varyingNodes, ...varyingNodesForDiscard])];
    const vertexNodes = filterNodes(nodes, ["outPosition"]);
    const pixelNodes = filterNodes(nodes, pixelEndNodeNames);
    const vertexRet = _ShaderGraphResolver.createVertexShaderCode(
      engine,
      vertexNodes,
      allVaryingNodes,
      commonShaderPart
    );
    const shadingGroups = this.dt(json, nodeInstances);
    const pixelRet = _ShaderGraphResolver.createPixelShaderCode(engine, pixelNodes, commonShaderPart, shadingGroups);
    if (vertexRet == null || pixelRet == null) {
      return;
    }
    return { vertexShader: vertexRet, pixelShader: pixelRet, textureInfos };
  }
};
function filterNodesInner(nodes, endNodeName) {
  const endNodes = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.shaderFunctionName.toLowerCase().includes(endNodeName.toLowerCase())) {
      endNodes.push(node);
    }
  }
  if (endNodes.length === 0) {
    return [];
  }
  const filteredNodes = [...endNodes];
  const visitedNodeUids = new Set(endNodes.map((node) => node.shaderNodeUid));
  function traverseNodes(node) {
    for (let i = 0; i < node.inputConnections.length; i++) {
      const inputConnection = node.inputConnections[i];
      if (inputConnection != null) {
        const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
        if (inputNode != null && !visitedNodeUids.has(inputNode.shaderNodeUid)) {
          visitedNodeUids.add(inputNode.shaderNodeUid);
          filteredNodes.push(inputNode);
          traverseNodes(inputNode);
        }
      }
    }
  }
  for (const endNode of endNodes) {
    traverseNodes(endNode);
  }
  return filteredNodes;
}
function filterNodes(nodes, endNodesName) {
  let finalFilterNodes = [];
  for (let i = 0; i < endNodesName.length; i++) {
    const endNodeName = endNodesName[i];
    const filteredNodes = filterNodesInner(nodes, endNodeName);
    finalFilterNodes = finalFilterNodes.concat(filteredNodes);
  }
  finalFilterNodes = [...new Set(finalFilterNodes)];
  return finalFilterNodes;
}
function resolveShaderStage(shaderNodes) {
  for (let i = 0; i < shaderNodes.length; i++) {
    const shaderNode = shaderNodes[i];
    for (const inputConnection of shaderNode.inputConnections) {
      if (inputConnection == null) {
        continue;
      }
      const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
      if (inputNode.getShaderStage() === "Vertex" && shaderNode.getShaderStage() === "Neutral") {
        shaderNode.setShaderStage("Vertex");
      } else if (inputNode.getShaderStage() === "Fragment") {
        shaderNode.setShaderStage("Fragment");
      }
    }
  }
}
function filterNodesForVarying(nodes, endNodeName) {
  let endNode;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.shaderFunctionName.toLowerCase().includes(endNodeName.toLowerCase())) {
      endNode = node;
      break;
    }
  }
  if (endNode == null) {
    return [];
  }
  let varyingNodes = [];
  function traverseNodesAll(node) {
    for (let i = 0; i < node.inputConnections.length; i++) {
      const inputConnection = node.inputConnections[i];
      if (inputConnection == null) {
        continue;
      }
      const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
      varyingNodes.push(inputNode);
      traverseNodesAll(inputNode);
    }
  }
  function traverseNodes(node) {
    for (let i = 0; i < node.inputConnections.length; i++) {
      const inputConnection = node.inputConnections[i];
      if (inputConnection == null) {
        continue;
      }
      const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
      if (inputNode != null && inputNode.getShaderStage() === "Vertex" && node.getShaderStage() === "Fragment") {
        varyingNodes.push(inputNode);
        if (node.getShaderStage() === "Fragment") {
          varyingNodes.unshift(node);
        }
        traverseNodesAll(inputNode);
      } else {
        traverseNodes(inputNode);
      }
    }
  }
  traverseNodes(endNode);
  varyingNodes = [...new Set(varyingNodes)];
  return varyingNodes.reverse();
}
export {
  ShaderGraphResolver
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvU2hhZGVyR3JhcGhSZXNvbHZlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBJbmRleCB9IGZyb20gJy4uLy4uLy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyTm9kZUpzb24gfSBmcm9tICcuLi8uLi8uLi90eXBlcy9TaGFkZXJOb2RlSnNvbic7XG5pbXBvcnQgdHlwZSB7IENvbW1vblNoYWRlclBhcnQsIFNoYWRpbmdTZWN0aW9uIH0gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVycy9Db21tb25TaGFkZXJQYXJ0JztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB0eXBlIHsgQ29tcG9zaXRpb25UeXBlRW51bSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgeyBTaGFkZXJUeXBlLCB0eXBlIFNoYWRlclR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyVHlwZSc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi8uLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgQWJzdHJhY3RTaGFkZXJOb2RlLCB0eXBlIFNoYWRlck5vZGVVSUQgfSBmcm9tICcuL0Fic3RyYWN0U2hhZGVyTm9kZSc7XG5pbXBvcnQgeyBjb25zdHJ1Y3RTaGFkZXJOb2Rlc0Zyb21Kc29uIH0gZnJvbSAnLi9TaGFkZXJOb2RlRmFjdG9yaWVzJztcbmltcG9ydCB0eXBlIHsgU29ja2V0RGVmYXVsdFZhbHVlLCBWYWx1ZVR5cGVzIH0gZnJvbSAnLi9Tb2NrZXQnO1xuXG4vKipcbiAqIFNoYWRlckdyYXBoUmVzb2x2ZXIgaXMgYSBjbGFzcyB0aGF0IHJlc29sdmVzIHRoZSBzaGFkZXIgbm9kZSBncmFwaCBhbmQgZ2VuZXJhdGVzIHNoYWRlciBjb2RlLlxuICogSXQgcHJvdmlkZXMgZnVuY3Rpb25hbGl0eSB0byBjb252ZXJ0IGEgZ3JhcGggb2Ygc2hhZGVyIG5vZGVzIGludG8gY29tcGxldGUgdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXJzLlxuICovXG5leHBvcnQgY2xhc3MgU2hhZGVyR3JhcGhSZXNvbHZlciB7XG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29tcGxldGUgdmVydGV4IHNoYWRlciBjb2RlIGZyb20gdGhlIGdpdmVuIHZlcnRleCBhbmQgdmFyeWluZyBub2Rlcy5cbiAgICogVGhpcyBtZXRob2QgcGVyZm9ybXMgdG9wb2xvZ2ljYWwgc29ydGluZyBvZiBub2RlcywgZ2VuZXJhdGVzIGZ1bmN0aW9uIGRlZmluaXRpb25zLFxuICAgKiBhbmQgY29uc3RydWN0cyB0aGUgbWFpbiBzaGFkZXIgYm9keSB3aXRoIHByb3BlciB2YXJpYWJsZSBkZWNsYXJhdGlvbnMgYW5kIGNvbm5lY3Rpb25zLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gdmVydGV4Tm9kZXMgLSBBcnJheSBvZiBzaGFkZXIgbm9kZXMgdGhhdCBjb250cmlidXRlIHRvIHZlcnRleCBwcm9jZXNzaW5nXG4gICAqIEBwYXJhbSB2YXJ5aW5nTm9kZXMgLSBBcnJheSBvZiBzaGFkZXIgbm9kZXMgdGhhdCBwYXNzIGRhdGEgZnJvbSB2ZXJ0ZXggdG8gZnJhZ21lbnQgc3RhZ2VcbiAgICogQHBhcmFtIGNvbW1vblNoYWRlclBhcnQgLSBUaGUgQ29tbW9uU2hhZGVyUGFydCBpbnN0YW5jZSBmb3Igc2hhZGVyIGNvZGUgZ2VuZXJhdGlvblxuICAgKiBAcGFyYW0gaXNGdWxsVmVyc2lvbiAtIFdoZXRoZXIgdG8gZ2VuZXJhdGUgYSBmdWxsIHZlcnNpb24gd2l0aCBhbGwgcHJlcmVxdWlzaXRlcyBhbmQgYm9pbGVycGxhdGVcbiAgICogQHJldHVybnMgQ29tcGxldGUgdmVydGV4IHNoYWRlciBjb2RlIGFzIGEgc3RyaW5nLCBvciB1bmRlZmluZWQgaWYgZ2VuZXJhdGlvbiBmYWlsc1xuICAgKi9cbiAgc3RhdGljIGNyZWF0ZVZlcnRleFNoYWRlckNvZGUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgdmVydGV4Tm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdLFxuICAgIHZhcnlpbmdOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10sXG4gICAgY29tbW9uU2hhZGVyUGFydDogQ29tbW9uU2hhZGVyUGFydFxuICApIHtcbiAgICBjb25zdCBzaGFkZXJOb2RlcyA9IHZlcnRleE5vZGVzLmNvbmNhdCgpO1xuXG4gICAgLy8gY29uc3QgaXNWYWxpZCA9IHRoaXMuX192YWxpZGF0ZVNoYWRlck5vZGVzKHNoYWRlck5vZGVzKTtcbiAgICAvLyBpZiAoIWlzVmFsaWQpIHtcbiAgICAvLyAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgLy8gfVxuXG4gICAgLy8gVG9wb2xvZ2ljYWwgU29ydGluZ1xuICAgIGNvbnN0IHNvcnRlZFNoYWRlck5vZGVzID0gdGhpcy5fX3NvcnRUb3BvbG9naWNhbGx5KHNoYWRlck5vZGVzKTtcbiAgICAvLyBjb25zdCBzb3J0ZWRWYXJ5aW5nTm9kZXMgPSB0aGlzLl9fc29ydFRvcG9sb2dpY2FsbHkodmFyeWluZ05vZGVzKTtcblxuICAgIC8vIEFkZCBhZGRpdGlvbmFsIGZ1bmN0aW9ucyBieSBzeXN0ZW1cbiAgICBsZXQgdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyA9ICcnO1xuXG4gICAgY29uc3Qgbm9kZXMgPSBzb3J0ZWRTaGFkZXJOb2Rlcy5jb25jYXQodmFyeWluZ05vZGVzKTtcblxuICAgIHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gY29tbW9uU2hhZGVyUGFydC5nZXRWZXJ0ZXhQcmVyZXF1aXNpdGVzKGVuZ2luZSwgbm9kZXMpO1xuXG4gICAgbGV0IHNoYWRlckJvZHkgPSAnJztcblxuICAgIC8vIGZ1bmN0aW9uIGRlZmluaXRpb25zXG4gICAgc2hhZGVyQm9keSArPSBTaGFkZXJHcmFwaFJlc29sdmVyLl9fZ2V0RnVuY3Rpb25EZWZpbml0aW9uKFxuICAgICAgZW5naW5lLFxuICAgICAgLy8gc29ydGVkU2hhZGVyTm9kZXMsXG4gICAgICBzb3J0ZWRTaGFkZXJOb2Rlcy5jb25jYXQodmFyeWluZ05vZGVzLmZpbHRlcihub2RlID0+IG5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSAhPT0gJ0ZyYWdtZW50JykpLFxuICAgICAgU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXJcbiAgICApO1xuXG4gICAgLy8gbWFpbiBwcm9jZXNzXG4gICAgdHJ5IHtcbiAgICAgIHNoYWRlckJvZHkgKz0gU2hhZGVyR3JhcGhSZXNvbHZlci5fX2NvbnN0cnVjdFNoYWRlcldpdGhOb2RlcyhlbmdpbmUsIG5vZGVzLCB0cnVlLCBjb21tb25TaGFkZXJQYXJ0KTtcbiAgICB9IGNhdGNoIChlKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihlIGFzIHN0cmluZyk7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIGNvbnN0IHNoYWRlciA9IHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgKyBzaGFkZXJCb2R5O1xuXG4gICAgcmV0dXJuIHNoYWRlcjtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29tcGxldGUgZnJhZ21lbnQvcGl4ZWwgc2hhZGVyIGNvZGUgZnJvbSB0aGUgZ2l2ZW4gcGl4ZWwgbm9kZXMuXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIHRvcG9sb2dpY2FsIHNvcnRpbmcsIGdlbmVyYXRlcyBmdW5jdGlvbiBkZWZpbml0aW9ucyxcbiAgICogYW5kIGNvbnN0cnVjdHMgdGhlIG1haW4gc2hhZGVyIGJvZHkgZm9yIGZyYWdtZW50IHByb2Nlc3NpbmcuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBwaXhlbE5vZGVzIC0gQXJyYXkgb2Ygc2hhZGVyIG5vZGVzIHRoYXQgY29udHJpYnV0ZSB0byBmcmFnbWVudCBwcm9jZXNzaW5nXG4gICAqIEBwYXJhbSBjb21tb25TaGFkZXJQYXJ0IC0gVGhlIENvbW1vblNoYWRlclBhcnQgaW5zdGFuY2UgZm9yIHNoYWRlciBjb2RlIGdlbmVyYXRpb25cbiAgICogQHBhcmFtIGlzRnVsbFZlcnNpb24gLSBXaGV0aGVyIHRvIGdlbmVyYXRlIGEgZnVsbCB2ZXJzaW9uIHdpdGggYWxsIHByZXJlcXVpc2l0ZXMgYW5kIGJvaWxlcnBsYXRlXG4gICAqIEByZXR1cm5zIENvbXBsZXRlIGZyYWdtZW50IHNoYWRlciBjb2RlIGFzIGEgc3RyaW5nLCBvciB1bmRlZmluZWQgaWYgZ2VuZXJhdGlvbiBmYWlsc1xuICAgKi9cbiAgc3RhdGljIGNyZWF0ZVBpeGVsU2hhZGVyQ29kZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBwaXhlbE5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSxcbiAgICBjb21tb25TaGFkZXJQYXJ0OiBDb21tb25TaGFkZXJQYXJ0LFxuICAgIHNoYWRpbmdHcm91cHM/OiBSZWFkb25seU1hcDxudW1iZXIsIEFic3RyYWN0U2hhZGVyTm9kZVtdPlxuICApIHtcbiAgICBjb25zdCBzaGFkZXJOb2RlcyA9IHBpeGVsTm9kZXMuY29uY2F0KCk7XG5cbiAgICAvLyBjb25zdCBpc1ZhbGlkID0gdGhpcy5fX3ZhbGlkYXRlU2hhZGVyTm9kZXMoc2hhZGVyTm9kZXMpO1xuICAgIC8vIGlmICghaXNWYWxpZCkge1xuICAgIC8vICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAvLyB9XG5cbiAgICAvLyBUb3BvbG9naWNhbCBTb3J0aW5nXG4gICAgY29uc3Qgc29ydGVkU2hhZGVyTm9kZXMgPSB0aGlzLl9fc29ydFRvcG9sb2dpY2FsbHkoc2hhZGVyTm9kZXMpO1xuXG4gICAgLy8gQWRkIGFkZGl0aW9uYWwgZnVuY3Rpb25zIGJ5IHN5c3RlbVxuICAgIGxldCBwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXMgPSBjb21tb25TaGFkZXJQYXJ0LmdldFBpeGVsUHJlcmVxdWlzaXRlcyhlbmdpbmUsIHNvcnRlZFNoYWRlck5vZGVzKTtcbiAgICBsZXQgc2hhZGVyQm9keSA9ICcnO1xuXG4gICAgLy8gZnVuY3Rpb24gZGVmaW5pdGlvbnNcbiAgICBzaGFkZXJCb2R5ICs9IFNoYWRlckdyYXBoUmVzb2x2ZXIuX19nZXRGdW5jdGlvbkRlZmluaXRpb24oXG4gICAgICBlbmdpbmUsXG4gICAgICBzb3J0ZWRTaGFkZXJOb2Rlcy5maWx0ZXIobm9kZSA9PiBub2RlLmdldFNoYWRlclN0YWdlKCkgIT09ICdWZXJ0ZXgnKSxcbiAgICAgIFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICBuZXcgU2V0KGNvbW1vblNoYWRlclBhcnQuZ2V0RW1iZWRkZWRTaGFkZXJGdW5jdGlvbk5hbWVzKCkpXG4gICAgKTtcblxuICAgIC8vIFBlci1vYmplY3Qgc2hhZGluZyBzZWN0aW9ucyAoZS5nLiB0aGUgcmF5bWFyY2hpbmcgc2hhZGluZyBncmFwaHMpLiBFYWNoXG4gICAgLy8gY29tcG9uZW50J3Mgb3V0U2hhZGluZ0NvbG9yIHN1YmdyYXBoIGJlY29tZXMgaXRzIG93biBmdW5jdGlvbiwgZW1pdHRlZFxuICAgIC8vIGJlZm9yZSB0aGUgZnJhZ21lbnQgbWFpbiBhbmQgc2VsZWN0ZWQgYnkgdGhlIHJlY29yZGVkIG9iamVjdCBpZC5cbiAgICBsZXQgc2hhZGluZ1NlY3Rpb25zOiBTaGFkaW5nU2VjdGlvbltdIHwgdW5kZWZpbmVkO1xuICAgIGlmIChjb21tb25TaGFkZXJQYXJ0Lmhhc1NoYWRpbmdTZWN0aW9uICYmIHNoYWRpbmdHcm91cHMgIT0gbnVsbCAmJiBzaGFkaW5nR3JvdXBzLnNpemUgPiAwKSB7XG4gICAgICBjb25zdCBmdW5jdGlvblByZWZpeCA9IGNvbW1vblNoYWRlclBhcnQuZ2V0U2hhZGluZ0Z1bmN0aW9uTmFtZVByZWZpeCgpO1xuICAgICAgc2hhZGluZ1NlY3Rpb25zID0gW107XG4gICAgICBjb25zdCBzb3J0ZWRPYmplY3RJZHMgPSBBcnJheS5mcm9tKHNoYWRpbmdHcm91cHMua2V5cygpKS5zb3J0KChhLCBiKSA9PiBhIC0gYik7XG4gICAgICBmb3IgKGNvbnN0IG9iamVjdElkIG9mIHNvcnRlZE9iamVjdElkcykge1xuICAgICAgICBjb25zdCBzaGFkaW5nTm9kZXMgPSBzaGFkaW5nR3JvdXBzLmdldChvYmplY3RJZCkhO1xuICAgICAgICBjb25zdCBzb3J0ZWRTaGFkaW5nTm9kZXMgPSB0aGlzLl9fc29ydFRvcG9sb2dpY2FsbHkoc2hhZGluZ05vZGVzKTtcbiAgICAgICAgY29uc3QgeyB2YXJJbnB1dE5hbWVzLCB2YXJPdXRwdXROYW1lcywgY29sbGVjdGVkU2hhZGVyQm9keSB9ID0gdGhpcy5fX2NvbGxlY3RWYXJpYWJsZU5hbWVzKFxuICAgICAgICAgIGVuZ2luZSxcbiAgICAgICAgICBzb3J0ZWRTaGFkaW5nTm9kZXMsXG4gICAgICAgICAgZmFsc2UsXG4gICAgICAgICAgY29tbW9uU2hhZGVyUGFydFxuICAgICAgICApO1xuICAgICAgICBjb25zdCBib2R5ID1cbiAgICAgICAgICBjb2xsZWN0ZWRTaGFkZXJCb2R5ICtcbiAgICAgICAgICB0aGlzLl9fZ2VuZXJhdGVTaGFkZXJDb2RlKGVuZ2luZSwgc29ydGVkU2hhZGluZ05vZGVzLCB2YXJJbnB1dE5hbWVzLCB2YXJPdXRwdXROYW1lcywgZmFsc2UpO1xuICAgICAgICBzaGFkaW5nU2VjdGlvbnMucHVzaCh7IG9iamVjdElkLCBmdW5jdGlvbk5hbWU6IGAke2Z1bmN0aW9uUHJlZml4fV8ke29iamVjdElkfWAsIGJvZHkgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gbWFpbiBwcm9jZXNzXG4gICAgdHJ5IHtcbiAgICAgIHNoYWRlckJvZHkgKz0gU2hhZGVyR3JhcGhSZXNvbHZlci5fX2NvbnN0cnVjdFNoYWRlcldpdGhOb2RlcyhcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBzb3J0ZWRTaGFkZXJOb2RlcyxcbiAgICAgICAgZmFsc2UsXG4gICAgICAgIGNvbW1vblNoYWRlclBhcnQsXG4gICAgICAgIHNoYWRpbmdTZWN0aW9uc1xuICAgICAgKTtcbiAgICB9IGNhdGNoIChlKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihlIGFzIHN0cmluZyk7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIGNvbnN0IHNoYWRlciA9IHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyArIHNoYWRlckJvZHk7XG5cbiAgICByZXR1cm4gc2hhZGVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdyb3VwcyB0aGUgbm9kZXMgcmVhY2hhYmxlIHRvIGVhY2ggb3V0U2hhZGluZ0NvbG9yIHRlcm1pbmFsIGJ5IHRoZSBjb21wb25lbnRcbiAgICogdGhhdCBhdXRob3JlZCBpdC4gTWVyZ2VkIHJheW1hcmNoaW5nIGdyYXBocyBwcmVmaXggbm9kZSBpZHMgd2l0aCBgY29tcDxOPl9gLFxuICAgKiB3aGVyZSBOIGlzIHRoZSBjb21wb25lbnQgU0lEIGFuZCBhbHNvIHRoZSByZWNvcmRlZCBvYmplY3QgaWQuXG4gICAqXG4gICAqIEdyYXBocyB3aXRob3V0IHRoYXQgcHJlZml4IChlLmcuIGEgc2luZ2xlIGNvbXBvbmVudCBidWlsdCBkaXJlY3RseSkgYXJlIGdyb3VwZWRcbiAgICogdW5kZXIgb2JqZWN0IGlkIDAuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NvbGxlY3RTaGFkaW5nR3JvdXBzKFxuICAgIGpzb246IFNoYWRlck5vZGVKc29uLFxuICAgIG5vZGVJbnN0YW5jZXM6IFJlY29yZDxzdHJpbmcsIEFic3RyYWN0U2hhZGVyTm9kZT5cbiAgKTogTWFwPG51bWJlciwgQWJzdHJhY3RTaGFkZXJOb2RlW10+IHtcbiAgICBjb25zdCBncm91cHMgPSBuZXcgTWFwPG51bWJlciwgQWJzdHJhY3RTaGFkZXJOb2RlW10+KCk7XG4gICAgY29uc3QgaW5jb21pbmcgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nW10+KCk7XG4gICAgZm9yIChjb25zdCBjb25uZWN0aW9uIG9mIGpzb24uY29ubmVjdGlvbnMpIHtcbiAgICAgIGNvbnN0IGxpc3QgPSBpbmNvbWluZy5nZXQoY29ubmVjdGlvbi50by5pZCk7XG4gICAgICBpZiAobGlzdCA9PSBudWxsKSB7XG4gICAgICAgIGluY29taW5nLnNldChjb25uZWN0aW9uLnRvLmlkLCBbY29ubmVjdGlvbi5mcm9tLmlkXSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBsaXN0LnB1c2goY29ubmVjdGlvbi5mcm9tLmlkKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IG5vZGUgb2YganNvbi5ub2Rlcykge1xuICAgICAgaWYgKG5vZGUubmFtZSAhPT0gJ091dFNoYWRpbmdDb2xvcicpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBwcmVmaXhNYXRjaCA9IC9eY29tcChcXGQrKV8vLmV4ZWMobm9kZS5pZCk7XG4gICAgICBjb25zdCBvYmplY3RJZCA9IHByZWZpeE1hdGNoICE9IG51bGwgPyBOdW1iZXIucGFyc2VJbnQocHJlZml4TWF0Y2hbMV0sIDEwKSA6IDA7XG4gICAgICBjb25zdCBncm91cCA9IGdyb3Vwcy5nZXQob2JqZWN0SWQpID8/IFtdO1xuICAgICAgY29uc3QgZ3JvdXBVaWRzID0gbmV3IFNldDxudW1iZXI+KGdyb3VwLm1hcChncm91cE5vZGUgPT4gZ3JvdXBOb2RlLnNoYWRlck5vZGVVaWQpKTtcbiAgICAgIGNvbnN0IHZpc2l0ZWQgPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgICAgIGNvbnN0IHN0YWNrID0gW25vZGUuaWRdO1xuICAgICAgd2hpbGUgKHN0YWNrLmxlbmd0aCA+IDApIHtcbiAgICAgICAgY29uc3QgaWQgPSBzdGFjay5wb3AoKSE7XG4gICAgICAgIGlmICh2aXNpdGVkLmhhcyhpZCkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICB2aXNpdGVkLmFkZChpZCk7XG4gICAgICAgIGNvbnN0IGluc3RhbmNlID0gbm9kZUluc3RhbmNlc1tpZF07XG4gICAgICAgIGlmIChpbnN0YW5jZSAhPSBudWxsICYmICFncm91cFVpZHMuaGFzKGluc3RhbmNlLnNoYWRlck5vZGVVaWQpKSB7XG4gICAgICAgICAgZ3JvdXAucHVzaChpbnN0YW5jZSk7XG4gICAgICAgICAgZ3JvdXBVaWRzLmFkZChpbnN0YW5jZS5zaGFkZXJOb2RlVWlkKTtcbiAgICAgICAgfVxuICAgICAgICBmb3IgKGNvbnN0IGZyb21JZCBvZiBpbmNvbWluZy5nZXQoaWQpID8/IFtdKSB7XG4gICAgICAgICAgc3RhY2sucHVzaChmcm9tSWQpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBncm91cHMuc2V0KG9iamVjdElkLCBncm91cCk7XG4gICAgfVxuICAgIHJldHVybiBncm91cHM7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGVzIHRoYXQgYWxsIHNoYWRlciBub2RlcyBoYXZlIHRoZWlyIHJlcXVpcmVkIGlucHV0IGNvbm5lY3Rpb25zIHByb3Blcmx5IHNldC5cbiAgICogVGhpcyBpcyBhIHZhbGlkYXRpb24gc3RlcCB0byBlbnN1cmUgdGhlIHNoYWRlciBncmFwaCBpcyBjb21wbGV0ZSBiZWZvcmUgY29kZSBnZW5lcmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyTm9kZXMgLSBBcnJheSBvZiBzaGFkZXIgbm9kZXMgdG8gdmFsaWRhdGVcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBhbGwgbm9kZXMgYXJlIHZhbGlkLCBmYWxzZSBpZiBhbnkgbm9kZSBoYXMgbWlzc2luZyByZXF1aXJlZCBjb25uZWN0aW9uc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX192YWxpZGF0ZVNoYWRlck5vZGVzKHNoYWRlck5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSkge1xuICAgIGNvbnN0IF9zaGFkZXJOb2RlVWlkczogU2hhZGVyTm9kZVVJRFtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzaGFkZXJOb2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3Qgc2hhZGVyTm9kZSA9IHNoYWRlck5vZGVzW2ldO1xuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBzaGFkZXJOb2RlLmlucHV0Q29ubmVjdGlvbnMubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgY29uc3QgaW5wdXRDb25uZWN0aW9uID0gc2hhZGVyTm9kZS5pbnB1dENvbm5lY3Rpb25zW2pdO1xuICAgICAgICBpZiAoaW5wdXRDb25uZWN0aW9uID09IG51bGwpIHtcbiAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgdG9wb2xvZ2ljYWwgc29ydGluZyBvbiBzaGFkZXIgbm9kZXMgdG8gZGV0ZXJtaW5lIHRoZSBjb3JyZWN0IGV4ZWN1dGlvbiBvcmRlci5cbiAgICogVXNlcyBLYWhuJ3MgYWxnb3JpdGhtIChCRlMtYmFzZWQpIHRvIHNvcnQgbm9kZXMgYmFzZWQgb24gdGhlaXIgZGVwZW5kZW5jaWVzLlxuICAgKiBUaGlzIGVuc3VyZXMgdGhhdCBub2RlcyBhcmUgcHJvY2Vzc2VkIGluIHRoZSBjb3JyZWN0IG9yZGVyIGR1cmluZyBzaGFkZXIgZXhlY3V0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gc2hhZGVyTm9kZXMgLSBBcnJheSBvZiBzaGFkZXIgbm9kZXMgdG8gc29ydFxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBzaGFkZXIgbm9kZXMgc29ydGVkIGluIHRvcG9sb2dpY2FsIG9yZGVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgdGhlIGdyYXBoIGNvbnRhaW5zIGN5Y2xlc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zb3J0VG9wb2xvZ2ljYWxseShzaGFkZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10pIHtcbiAgICBjb25zdCBzb3J0ZWROb2RlQXJyYXk6IEFic3RyYWN0U2hhZGVyTm9kZVtdID0gW107XG4gICAgY29uc3QgaW5wdXROdW1BcnJheTogSW5kZXhbXSA9IFtdO1xuXG4gICAgLy8gY2FsY3VsYXRlIGlucHV0TnVtQXJyYXlcbiAgICBjb25zdCBxdWV1ZTogQWJzdHJhY3RTaGFkZXJOb2RlW10gPSBbXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNoYWRlck5vZGVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBzaGFkZXJOb2RlID0gc2hhZGVyTm9kZXNbaV07XG4gICAgICBsZXQgY291bnQgPSAwO1xuICAgICAgZm9yIChjb25zdCBpbnB1dENvbm5lY3Rpb24gb2Ygc2hhZGVyTm9kZS5pbnB1dENvbm5lY3Rpb25zKSB7XG4gICAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24gIT0gbnVsbCkge1xuICAgICAgICAgIGNvdW50Kys7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlucHV0TnVtQXJyYXlbaV0gPSBjb3VudDtcbiAgICB9XG5cbiAgICAvLyBjb2xsZWN0IG91dHB1dCBub2Rlc1xuICAgIGNvbnN0IG91dHB1dE5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXVtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzaGFkZXJOb2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3Qgc2hhZGVyTm9kZSA9IHNoYWRlck5vZGVzW2ldO1xuICAgICAgZm9yIChjb25zdCBpbnB1dENvbm5lY3Rpb24gb2Ygc2hhZGVyTm9kZS5pbnB1dENvbm5lY3Rpb25zKSB7XG4gICAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24gPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGlucHV0Tm9kZSA9IEFic3RyYWN0U2hhZGVyTm9kZS5nZXRTaGFkZXJOb2RlQnlVaWQoaW5wdXRDb25uZWN0aW9uLnNoYWRlck5vZGVVaWQpO1xuICAgICAgICBjb25zdCBpbnB1dE5vZGVJZHggPSBzaGFkZXJOb2Rlcy5pbmRleE9mKGlucHV0Tm9kZSk7XG4gICAgICAgIGlmIChvdXRwdXROb2Rlc1tpbnB1dE5vZGVJZHhdID09IG51bGwpIHtcbiAgICAgICAgICBvdXRwdXROb2Rlc1tpbnB1dE5vZGVJZHhdID0gW107XG4gICAgICAgIH1cbiAgICAgICAgb3V0cHV0Tm9kZXNbaW5wdXROb2RlSWR4XS5wdXNoKHNoYWRlck5vZGUpO1xuICAgICAgfVxuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNoYWRlck5vZGVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBpZiAob3V0cHV0Tm9kZXNbaV0gPT0gbnVsbCkge1xuICAgICAgICBvdXRwdXROb2Rlc1tpXSA9IFtdO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIGNvbGxlY3Qgbm9kZXMgd2hpY2ggaGF2ZSBubyBpbnB1dFxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2hhZGVyTm9kZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGlmIChpbnB1dE51bUFycmF5W2ldID09PSAwKSB7XG4gICAgICAgIHF1ZXVlLnB1c2goc2hhZGVyTm9kZXNbaV0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIHRvcG9sb2dpY2FsIHNvcnQgKEJGUylcbiAgICB3aGlsZSAocXVldWUubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3Qgbm93ID0gcXVldWUuc2hpZnQoKSE7XG4gICAgICBzb3J0ZWROb2RlQXJyYXkucHVzaChub3cpO1xuICAgICAgY29uc3Qgbm93SWR4ID0gc2hhZGVyTm9kZXMuaW5kZXhPZihub3cpO1xuICAgICAgZm9yIChjb25zdCBvdXRwdXROb2RlIG9mIG91dHB1dE5vZGVzW25vd0lkeF0pIHtcbiAgICAgICAgaW5wdXROdW1BcnJheVtzaGFkZXJOb2Rlcy5pbmRleE9mKG91dHB1dE5vZGUpXS0tO1xuICAgICAgICBpZiAoaW5wdXROdW1BcnJheVtzaGFkZXJOb2Rlcy5pbmRleE9mKG91dHB1dE5vZGUpXSA9PT0gMCkge1xuICAgICAgICAgIHF1ZXVlLnB1c2gob3V0cHV0Tm9kZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoc29ydGVkTm9kZUFycmF5Lmxlbmd0aCAhPT0gc2hhZGVyTm9kZXMubGVuZ3RoKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignZ3JhcGggaXMgY3ljbGljJyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHNvcnRlZE5vZGVBcnJheTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgZnVuY3Rpb24gZGVmaW5pdGlvbnMgZm9yIGFsbCB1bmlxdWUgc2hhZGVyIG5vZGVzLlxuICAgKiBDb2xsZWN0cyBzaGFkZXIgZnVuY3Rpb24gY29kZSBmcm9tIGVhY2ggbm9kZSB0eXBlIGFuZCByZW1vdmVzIGR1cGxpY2F0ZXNcbiAgICogdG8gY3JlYXRlIHRoZSBmdW5jdGlvbiBkZWZpbml0aW9uIHNlY3Rpb24gb2YgdGhlIHNoYWRlci5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHNoYWRlck5vZGVzIC0gQXJyYXkgb2Ygc2hhZGVyIG5vZGVzIHRvIGdlbmVyYXRlIGZ1bmN0aW9ucyBmb3JcbiAgICogQHBhcmFtIHNoYWRlclR5cGUgLSBUeXBlIG9mIHNoYWRlciAodmVydGV4IG9yIGZyYWdtZW50KSBiZWluZyBnZW5lcmF0ZWRcbiAgICogQHJldHVybnMgU3RyaW5nIGNvbnRhaW5pbmcgYWxsIGZ1bmN0aW9uIGRlZmluaXRpb25zXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldEZ1bmN0aW9uRGVmaW5pdGlvbihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBzaGFkZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10sXG4gICAgc2hhZGVyVHlwZTogU2hhZGVyVHlwZUVudW0sXG4gICAgZW1iZWRkZWRTaGFkZXJGdW5jdGlvbk5hbWVzPzogUmVhZG9ubHlTZXQ8c3RyaW5nPlxuICApIHtcbiAgICBsZXQgc2hhZGVyVGV4dCA9ICcnO1xuICAgIGNvbnN0IGV4aXN0VmVydGV4RnVuY3Rpb25zOiBzdHJpbmdbXSA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2hhZGVyTm9kZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG1hdGVyaWFsTm9kZSA9IHNoYWRlck5vZGVzW2ldO1xuICAgICAgaWYgKGV4aXN0VmVydGV4RnVuY3Rpb25zLmluZGV4T2YobWF0ZXJpYWxOb2RlLnNoYWRlckZ1bmN0aW9uTmFtZSkgIT09IC0xKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgZXhpc3RWZXJ0ZXhGdW5jdGlvbnMucHVzaChtYXRlcmlhbE5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lKTtcbiAgICAgIC8vIEZ1bmN0aW9ucyB0aGUgc2hhZGVyIHBhcnQgYWxyZWFkeSBlbWJlZHMgaW4gaXRzIHByZXJlcXVpc2l0ZXMgbXVzdCBub3QgYmVcbiAgICAgIC8vIGRlZmluZWQgYWdhaW4gYnkgdGhlIGdyYXBoIG5vZGVzIChlLmcuIHRoZSByYXltYXJjaGluZyBQQlIgc2hhZGVyKS5cbiAgICAgIGlmIChlbWJlZGRlZFNoYWRlckZ1bmN0aW9uTmFtZXM/LmhhcyhtYXRlcmlhbE5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHNoYWRlclRleHQgKz0gbWF0ZXJpYWxOb2RlLmdldFNoYWRlckNvZGUoZW5naW5lLCBzaGFkZXJUeXBlKTtcbiAgICB9XG5cbiAgICByZXR1cm4gc2hhZGVyVGV4dDtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWZpbmVzIHZhcnlpbmcgdmFyaWFibGVzIGZvciB2ZXJ0ZXgtdG8tZnJhZ21lbnQgY29tbXVuaWNhdGlvbi5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZGVmaW5lVmFyeWluZ1ZhcmlhYmxlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBzaGFkZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10sXG4gICAgaXNWZXJ0ZXhTdGFnZTogYm9vbGVhblxuICApOiBzdHJpbmcge1xuICAgIGxldCBzaGFkZXJCb2R5ID0gJyc7XG4gICAgY29uc3QgZGVmaW5lZFZhcnlpbmdzOiBTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoKTtcblxuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgIT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNoYWRlck5vZGVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHNoYWRlck5vZGUgPSBzaGFkZXJOb2Rlc1tpXTtcbiAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBzaGFkZXJOb2RlLmlucHV0Q29ubmVjdGlvbnMubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgICBjb25zdCBpbnB1dENvbm5lY3Rpb24gPSBzaGFkZXJOb2RlLmlucHV0Q29ubmVjdGlvbnNbal07XG4gICAgICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbiA9PSBudWxsKSB7XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG4gICAgICAgICAgY29uc3QgaW5wdXQgPSBzaGFkZXJOb2RlLmdldElucHV0cygpW2pdO1xuICAgICAgICAgIGNvbnN0IGlucHV0Tm9kZSA9IEFic3RyYWN0U2hhZGVyTm9kZS5nZXRTaGFkZXJOb2RlQnlVaWQoaW5wdXRDb25uZWN0aW9uLnNoYWRlck5vZGVVaWQpO1xuICAgICAgICAgIGlmIChpbnB1dE5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSA9PT0gJ1ZlcnRleCcgJiYgc2hhZGVyTm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnRnJhZ21lbnQnKSB7XG4gICAgICAgICAgICBjb25zdCB2YXJ5aW5nTmFtZSA9IGB2XyR7aW5wdXROb2RlLnNoYWRlckZ1bmN0aW9uTmFtZX1fJHtpbnB1dE5vZGUuc2hhZGVyTm9kZVVpZH1fJHtpbnB1dENvbm5lY3Rpb24ub3V0cHV0TmFtZU9mUHJldn1gO1xuICAgICAgICAgICAgaWYgKGRlZmluZWRWYXJ5aW5ncy5oYXModmFyeWluZ05hbWUpKSB7XG4gICAgICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgZGVmaW5lZFZhcnlpbmdzLmFkZCh2YXJ5aW5nTmFtZSk7XG4gICAgICAgICAgICBjb25zdCB0eXBlID0gaW5wdXQuY29tcG9zaXRpb25UeXBlLmdldEdsc2xTdHIoaW5wdXQuY29tcG9uZW50VHlwZSk7XG4gICAgICAgICAgICAvLyBJbnRlZ2VyIGFuZCBib29sZWFuIHR5cGVzIHJlcXVpcmUgZmxhdCBpbnRlcnBvbGF0aW9uIGluIEdMU0wgRVMgMy4wXG4gICAgICAgICAgICBjb25zdCBuZWVkc0ZsYXQgPVxuICAgICAgICAgICAgICBpbnB1dC5jb21wb25lbnRUeXBlLmlzSW50ZWdlcigpIHx8XG4gICAgICAgICAgICAgIGlucHV0LmNvbXBvbmVudFR5cGUuaXNVbnNpZ25lZEludGVnZXIoKSB8fFxuICAgICAgICAgICAgICBpbnB1dC5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJvb2w7XG4gICAgICAgICAgICBjb25zdCBmbGF0TW9kaWZpZXIgPSBuZWVkc0ZsYXQgPyAnZmxhdCAnIDogJyc7XG4gICAgICAgICAgICBzaGFkZXJCb2R5ICs9IGAke2ZsYXRNb2RpZmllcn0ke2lzVmVydGV4U3RhZ2UgPyAnb3V0JyA6ICdpbid9ICR7dHlwZX0gJHt2YXJ5aW5nTmFtZX07XFxuYDtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gc2hhZGVyQm9keTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyBpbnB1dCBhbmQgb3V0cHV0IHZhcmlhYmxlIG5hbWVzIGZvciBzaGFkZXIgbm9kZXMuXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NvbGxlY3RWYXJpYWJsZU5hbWVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHNoYWRlck5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSxcbiAgICBpc1ZlcnRleFN0YWdlOiBib29sZWFuLFxuICAgIGNvbW1vblNoYWRlclBhcnQ6IENvbW1vblNoYWRlclBhcnRcbiAgKToge1xuICAgIHZhcklucHV0TmFtZXM6IEFycmF5PEFycmF5PHN0cmluZz4+O1xuICAgIHZhck91dHB1dE5hbWVzOiBBcnJheTxBcnJheTxzdHJpbmc+PjtcbiAgICBjb2xsZWN0ZWRTaGFkZXJCb2R5OiBzdHJpbmc7XG4gIH0ge1xuICAgIGNvbnN0IHZhcklucHV0TmFtZXM6IEFycmF5PEFycmF5PHN0cmluZz4+ID0gW107XG4gICAgY29uc3QgdmFyT3V0cHV0TmFtZXM6IEFycmF5PEFycmF5PHN0cmluZz4+ID0gW107XG4gICAgbGV0IGNvbGxlY3RlZFNoYWRlckJvZHkgPSAnJztcblxuICAgIGNvbnN0IGV4aXN0aW5nSW5wdXRzOiBTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoKTtcbiAgICBjb25zdCBleGlzdGluZ091dHB1dHM6IFNldDxzdHJpbmc+ID0gbmV3IFNldCgpO1xuICAgIC8vIEtleSBmb3JtYXQ6IFwiJHtzaGFkZXJOb2RlVWlkfV8ke291dHB1dE5hbWV9XCIgdG8gdHJhY2sgZWFjaCBvdXRwdXQgc2VwYXJhdGVseVxuICAgIGNvbnN0IGV4aXN0aW5nT3V0cHV0c1Zhck5hbWU6IE1hcDxzdHJpbmcsIHN0cmluZz4gPSBuZXcgTWFwKCk7XG5cbiAgICAvLyBQcmUtaW5pdGlhbGl6ZSBhcnJheXMgZm9yIGFsbCBub2RlcyB0byBhdm9pZCB1bmRlZmluZWQgYWNjZXNzXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzaGFkZXJOb2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgdmFySW5wdXROYW1lc1tpXSA9IFtdO1xuICAgICAgdmFyT3V0cHV0TmFtZXNbaV0gPSBbXTtcbiAgICB9XG5cbiAgICAvLyBGaXJzdCBwYXNzOiBjb2xsZWN0IGFsbCBvdXRwdXQgdmFyaWFibGUgbmFtZXNcbiAgICAvLyBUaGlzIGVuc3VyZXMgZXhpc3RpbmdPdXRwdXRzVmFyTmFtZSBpcyBmdWxseSBwb3B1bGF0ZWQgYmVmb3JlIGlucHV0IHByb2Nlc3NpbmdcbiAgICAvLyBGaXhlcyB0aW1pbmcgaXNzdWUgd2hlcmUgYSBjb25zdW1lciBub2RlIGlzIHByb2Nlc3NlZCBiZWZvcmUgaXRzIHByb2R1Y2VyXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzaGFkZXJOb2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgdGhpcy5fX2NvbGxlY3RPdXRwdXRzRm9yTm9kZShpLCBzaGFkZXJOb2RlcywgdmFyT3V0cHV0TmFtZXMsIGV4aXN0aW5nT3V0cHV0cywgZXhpc3RpbmdPdXRwdXRzVmFyTmFtZSk7XG4gICAgfVxuXG4gICAgLy8gU2Vjb25kIHBhc3M6IHByb2Nlc3MgYWxsIGlucHV0IGNvbm5lY3Rpb25zIHVzaW5nIHRoZSBjb2xsZWN0ZWQgb3V0cHV0IHZhcmlhYmxlIG5hbWVzXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzaGFkZXJOb2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29sbGVjdGVkU2hhZGVyQm9keSArPSB0aGlzLl9fY29sbGVjdElucHV0c0Zvck5vZGUoXG4gICAgICAgIGVuZ2luZSxcbiAgICAgICAgaSxcbiAgICAgICAgc2hhZGVyTm9kZXMsXG4gICAgICAgIHZhcklucHV0TmFtZXMsXG4gICAgICAgIHZhck91dHB1dE5hbWVzLFxuICAgICAgICBleGlzdGluZ0lucHV0cyxcbiAgICAgICAgZXhpc3RpbmdPdXRwdXRzVmFyTmFtZSxcbiAgICAgICAgaXNWZXJ0ZXhTdGFnZSxcbiAgICAgICAgY29tbW9uU2hhZGVyUGFydFxuICAgICAgKTtcbiAgICB9XG5cbiAgICByZXR1cm4geyB2YXJJbnB1dE5hbWVzLCB2YXJPdXRwdXROYW1lcywgY29sbGVjdGVkU2hhZGVyQm9keSB9O1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIGlucHV0IHZhcmlhYmxlcyBmb3IgYSBzcGVjaWZpYyBub2RlLlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jb2xsZWN0SW5wdXRzRm9yTm9kZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBub2RlSW5kZXg6IG51bWJlcixcbiAgICBzaGFkZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10sXG4gICAgdmFySW5wdXROYW1lczogQXJyYXk8QXJyYXk8c3RyaW5nPj4sXG4gICAgdmFyT3V0cHV0TmFtZXM6IEFycmF5PEFycmF5PHN0cmluZz4+LFxuICAgIGV4aXN0aW5nSW5wdXRzOiBTZXQ8c3RyaW5nPixcbiAgICBleGlzdGluZ091dHB1dHNWYXJOYW1lOiBNYXA8c3RyaW5nLCBzdHJpbmc+LFxuICAgIGlzVmVydGV4U3RhZ2U6IGJvb2xlYW4sXG4gICAgY29tbW9uU2hhZGVyUGFydDogQ29tbW9uU2hhZGVyUGFydFxuICApOiBzdHJpbmcge1xuICAgIGNvbnN0IHNoYWRlck5vZGUgPSBzaGFkZXJOb2Rlc1tub2RlSW5kZXhdO1xuXG4gICAgaWYgKHZhcklucHV0TmFtZXNbbm9kZUluZGV4XSA9PSBudWxsKSB7XG4gICAgICB2YXJJbnB1dE5hbWVzW25vZGVJbmRleF0gPSBbXTtcbiAgICB9XG4gICAgaWYgKG5vZGVJbmRleCAtIDEgPj0gMCAmJiB2YXJPdXRwdXROYW1lc1tub2RlSW5kZXggLSAxXSA9PSBudWxsKSB7XG4gICAgICB2YXJPdXRwdXROYW1lc1tub2RlSW5kZXggLSAxXSA9IFtdO1xuICAgIH1cblxuICAgIGNvbnN0IGlucHV0Q29ubmVjdGlvbnMgPSBzaGFkZXJOb2RlLmlucHV0Q29ubmVjdGlvbnM7XG4gICAgbGV0IHNoYWRlckJvZHkgPSAnJztcblxuICAgIGZvciAobGV0IGogPSAwOyBqIDwgc2hhZGVyTm9kZS5nZXRJbnB1dHMoKS5sZW5ndGg7IGorKykge1xuICAgICAgY29uc3QgaW5wdXRDb25uZWN0aW9uID0gaW5wdXRDb25uZWN0aW9uc1tqXTtcbiAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24gPT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZWZhdWx0VmFsdWUgPSB0aGlzLl9fZ2V0RGVmYXVsdElucHV0VmFsdWUoZW5naW5lLCBzaGFkZXJOb2RlLCBqKTtcbiAgICAgICAgaWYgKGRlZmF1bHRWYWx1ZSkge1xuICAgICAgICAgIHZhcklucHV0TmFtZXNbbm9kZUluZGV4XS5wdXNoKGRlZmF1bHRWYWx1ZSk7XG4gICAgICAgIH1cbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHsgdmFyTmFtZSwgcm93U3RyIH0gPSB0aGlzLl9fcHJvY2Vzc0lucHV0Q29ubmVjdGlvbihcbiAgICAgICAgZW5naW5lLFxuICAgICAgICBpbnB1dENvbm5lY3Rpb24sXG4gICAgICAgIHNoYWRlck5vZGUsXG4gICAgICAgIGlzVmVydGV4U3RhZ2UsXG4gICAgICAgIGV4aXN0aW5nSW5wdXRzLFxuICAgICAgICBjb21tb25TaGFkZXJQYXJ0XG4gICAgICApO1xuXG4gICAgICAvLyBVc2Ugb3V0cHV0TmFtZU9mUHJldiB0byBnZXQgdGhlIGNvcnJlY3QgdmFyaWFibGUgbmFtZSBmb3IgdGhpcyBzcGVjaWZpYyBvdXRwdXRcbiAgICAgIGNvbnN0IG91dHB1dEtleSA9IGAke2lucHV0Q29ubmVjdGlvbi5zaGFkZXJOb2RlVWlkfV8ke2lucHV0Q29ubmVjdGlvbi5vdXRwdXROYW1lT2ZQcmV2fWA7XG4gICAgICBjb25zdCBleGlzdFZhck5hbWUgPSBleGlzdGluZ091dHB1dHNWYXJOYW1lLmdldChvdXRwdXRLZXkpO1xuXG4gICAgICAvLyBXaGVuIGEgRnJhZ21lbnQtc3RhZ2Ugbm9kZSBjb25zdW1lcyBmcm9tIGEgVmVydGV4LXN0YWdlIG5vZGUsIGFsd2F5cyB1c2UgdGhlXG4gICAgICAvLyBjdXJyZW50IHZhck5hbWUgKHdoaWNoIGhhcyB0aGUgdmFyeWluZyByZWFkKSBpbnN0ZWFkIG9mIHJldXNpbmcgZXhpc3RWYXJOYW1lXG4gICAgICAvLyAod2hpY2ggbWF5IGhhdmUgYmVlbiBzZXQgYnkgYSBWZXJ0ZXgtc3RhZ2UgY29uc3VtZXIgd2l0aG91dCB2YXJ5aW5nIHJlYWQpLlxuICAgICAgY29uc3QgaW5wdXROb2RlID0gQWJzdHJhY3RTaGFkZXJOb2RlLl9zaGFkZXJOb2Rlc1tpbnB1dENvbm5lY3Rpb24uc2hhZGVyTm9kZVVpZF07XG4gICAgICBjb25zdCBpc0ZyYWdtZW50Q29uc3VtaW5nVmVydGV4ID1cbiAgICAgICAgIWlzVmVydGV4U3RhZ2UgJiYgaW5wdXROb2RlLmdldFNoYWRlclN0YWdlKCkgPT09ICdWZXJ0ZXgnICYmIHNoYWRlck5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSA9PT0gJ0ZyYWdtZW50JztcbiAgICAgIGNvbnN0IHVzZWRWYXJOYW1lID0gaXNGcmFnbWVudENvbnN1bWluZ1ZlcnRleCA/IHZhck5hbWUgOiBleGlzdFZhck5hbWUgfHwgdmFyTmFtZTtcblxuICAgICAgLy8gT25seSBhZGQgZGVjbGFyYXRpb24gdG8gc2hhZGVyQm9keSBpZiB3ZSdyZSB1c2luZyB2YXJOYW1lIChub3QgYW4gZXhpc3RpbmcgdmFyaWFibGUpXG4gICAgICAvLyBUaGlzIHByZXZlbnRzIGRlY2xhcmluZyB1bnVzZWQgdmFyaWFibGVzIHdoZW4gcmV1c2luZyBhbiBleGlzdGluZyB2YXJpYWJsZVxuICAgICAgaWYgKHVzZWRWYXJOYW1lID09PSB2YXJOYW1lKSB7XG4gICAgICAgIHNoYWRlckJvZHkgKz0gcm93U3RyO1xuICAgICAgfVxuICAgICAgdmFySW5wdXROYW1lc1tub2RlSW5kZXhdLnB1c2godXNlZFZhck5hbWUpO1xuICAgIH1cblxuICAgIHJldHVybiBzaGFkZXJCb2R5O1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgZGVmYXVsdFZhbHVlIGlzIGEgc3RydWN0IHR5cGUgKFJlY29yZDxzdHJpbmcsIFZhbHVlVHlwZXM+KSByYXRoZXIgdGhhbiBhIHByaW1pdGl2ZSBWYWx1ZVR5cGVzLlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc1N0cnVjdERlZmF1bHRWYWx1ZShkZWZhdWx0VmFsdWU6IFNvY2tldERlZmF1bHRWYWx1ZSk6IGRlZmF1bHRWYWx1ZSBpcyBSZWNvcmQ8c3RyaW5nLCBWYWx1ZVR5cGVzPiB7XG4gICAgLy8gVmFsdWVUeXBlcyAoVmVjdG9yLCBTY2FsYXIsIE1hdHJpeCkgaGF2ZSBhIF92IHByb3BlcnR5IHdoaWNoIGlzIGEgVHlwZWRBcnJheVxuICAgIC8vIFN0cnVjdCBkZWZhdWx0IHZhbHVlcyBhcmUgcGxhaW4gb2JqZWN0cyB3aXRoIHN0cmluZyBrZXlzIGFuZCBWYWx1ZVR5cGVzIHZhbHVlc1xuICAgIGlmICh0eXBlb2YgZGVmYXVsdFZhbHVlICE9PSAnb2JqZWN0JyB8fCBkZWZhdWx0VmFsdWUgPT09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgLy8gQ2hlY2sgaWYgaXQncyBhIFZhbHVlVHlwZXMgYnkgbG9va2luZyBmb3IgdGhlIF92IHByb3BlcnR5IChUeXBlZEFycmF5KVxuICAgIGlmICgnX3YnIGluIGRlZmF1bHRWYWx1ZSAmJiBBcnJheUJ1ZmZlci5pc1ZpZXcoKGRlZmF1bHRWYWx1ZSBhcyBWYWx1ZVR5cGVzKS5fdikpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc3RydWN0IG5hbWUgZnJvbSB0aGUgY29tcG9zaXRpb25UeXBlJ3MgZ2xzbFN0ciBwcm9wZXJ0eS5cbiAgICogSWYgdGhlIGdsc2xTdHIgc3RhcnRzIHdpdGggJ3N0cnVjdCAnLCBleHRyYWN0cyBhbmQgcmV0dXJucyB0aGUgc3RydWN0IG5hbWUuXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldFN0cnVjdE5hbWUoY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGVFbnVtKTogc3RyaW5nIHwgdW5kZWZpbmVkIHtcbiAgICAvLyBVc2UgQ29tcG9uZW50VHlwZS5GbG9hdCB0byBnZXQgdGhlIHJhdyBnbHNsU3RyIChDb21wb25lbnRUeXBlLlVua25vd24gcmV0dXJucyAndW5rbm93bicpXG4gICAgY29uc3QgZ2xzbFN0ciA9IGNvbXBvc2l0aW9uVHlwZS5nZXRHbHNsU3RyKENvbXBvbmVudFR5cGUuVW5rbm93bik7XG4gICAgaWYgKGdsc2xTdHIuc3RhcnRzV2l0aCgnc3RydWN0ICcpKSB7XG4gICAgICByZXR1cm4gZ2xzbFN0ci5yZXBsYWNlKCdzdHJ1Y3QgJywgJycpO1xuICAgIH1cbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIHNoYWRlciBpbml0aWFsaXphdGlvbiBzdHJpbmcgZm9yIGEgc3RydWN0IHR5cGUgZGVmYXVsdCB2YWx1ZS5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U3RydWN0RGVmYXVsdFZhbHVlU3RyaW5nKFxuICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlRW51bSxcbiAgICBkZWZhdWx0VmFsdWU6IFJlY29yZDxzdHJpbmcsIFZhbHVlVHlwZXM+LFxuICAgIGlzV2ViR1BVOiBib29sZWFuXG4gICk6IHN0cmluZyB7XG4gICAgLy8gR2V0IHRoZSBzdHJ1Y3QgdHlwZSBuYW1lIGZyb20gdGhlIGNvbXBvc2l0aW9uVHlwZSdzIGdsc2xTdHJcbiAgICBjb25zdCBzdHJ1Y3ROYW1lID0gdGhpcy5fX2dldFN0cnVjdE5hbWUoY29tcG9zaXRpb25UeXBlKSA/PyAnJztcblxuICAgIC8vIEJ1aWxkIHRoZSBtZW1iZXIgaW5pdGlhbGl6YXRpb24gdmFsdWVzIGluIHRoZSBvcmRlciB0aGV5IGFwcGVhciBpbiB0aGUgZGVmYXVsdCB2YWx1ZSBvYmplY3RcbiAgICBjb25zdCBtZW1iZXJWYWx1ZXM6IHN0cmluZ1tdID0gW107XG4gICAgZm9yIChjb25zdCBbX2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKGRlZmF1bHRWYWx1ZSkpIHtcbiAgICAgIGlmIChpc1dlYkdQVSkge1xuICAgICAgICBtZW1iZXJWYWx1ZXMucHVzaCh2YWx1ZS53Z3NsU3RyQXNGbG9hdCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBtZW1iZXJWYWx1ZXMucHVzaCh2YWx1ZS5nbHNsU3RyQXNGbG9hdCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gR2VuZXJhdGUgc3RydWN0IGluaXRpYWxpemF0aW9uOiBTdHJ1Y3ROYW1lKG1lbWJlcjEsIG1lbWJlcjIsIC4uLilcbiAgICByZXR1cm4gYCR7c3RydWN0TmFtZX0oJHttZW1iZXJWYWx1ZXMuam9pbignLCAnKX0pYDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGRlZmF1bHQgdmFsdWUgZm9yIGFuIGlucHV0IHNvY2tldC5cbiAgICogSWYgdGhlIHNvY2tldCBoYXMgYSBkZWZhdWx0VmFsdWUgZGVmaW5lZCwgaXQgd2lsbCBiZSB1c2VkLlxuICAgKiBPdGhlcndpc2UsIGEgemVybyB2YWx1ZSBiYXNlZCBvbiB0aGUgc29ja2V0J3MgY29tcG9zaXRpb25UeXBlIGFuZCBjb21wb25lbnRUeXBlIHdpbGwgYmUgZ2VuZXJhdGVkLlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXREZWZhdWx0SW5wdXRWYWx1ZShlbmdpbmU6IEVuZ2luZSwgc2hhZGVyTm9kZTogQWJzdHJhY3RTaGFkZXJOb2RlLCBpbnB1dEluZGV4OiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGNvbnN0IGlucHV0U29ja2V0ID0gc2hhZGVyTm9kZS5nZXRJbnB1dHMoKVtpbnB1dEluZGV4XTtcbiAgICBjb25zdCBpc1dlYkdQVSA9IGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFU7XG4gICAgY29uc3QgaXNCb29sID0gaW5wdXRTb2NrZXQuY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5Cb29sO1xuICAgIGNvbnN0IGlzSW50ID1cbiAgICAgIGlucHV0U29ja2V0LmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuSW50IHx8IGlucHV0U29ja2V0LmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRJbnQ7XG5cbiAgICAvLyBJZiBkZWZhdWx0VmFsdWUgaXMgc2V0LCB1c2UgaXRcbiAgICBpZiAoaW5wdXRTb2NrZXQuZGVmYXVsdFZhbHVlICE9IG51bGwpIHtcbiAgICAgIC8vIENoZWNrIGlmIGRlZmF1bHRWYWx1ZSBpcyBhIHN0cnVjdCB0eXBlIChSZWNvcmQ8c3RyaW5nLCBWYWx1ZVR5cGVzPilcbiAgICAgIGlmICh0aGlzLl9faXNTdHJ1Y3REZWZhdWx0VmFsdWUoaW5wdXRTb2NrZXQuZGVmYXVsdFZhbHVlKSkge1xuICAgICAgICByZXR1cm4gdGhpcy5fX2dldFN0cnVjdERlZmF1bHRWYWx1ZVN0cmluZyhpbnB1dFNvY2tldC5jb21wb3NpdGlvblR5cGUsIGlucHV0U29ja2V0LmRlZmF1bHRWYWx1ZSwgaXNXZWJHUFUpO1xuICAgICAgfVxuXG4gICAgICAvLyBIYW5kbGUgcHJpbWl0aXZlIFZhbHVlVHlwZXNcbiAgICAgIGNvbnN0IHByaW1pdGl2ZVZhbHVlID0gaW5wdXRTb2NrZXQuZGVmYXVsdFZhbHVlIGFzIFZhbHVlVHlwZXM7XG4gICAgICBpZiAoaXNCb29sKSB7XG4gICAgICAgIHJldHVybiBwcmltaXRpdmVWYWx1ZS5fdlswXSA+IDAuNSA/ICd0cnVlJyA6ICdmYWxzZSc7XG4gICAgICB9XG4gICAgICBpZiAoaW5wdXRTb2NrZXQuY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEludCkge1xuICAgICAgICByZXR1cm4gaXNXZWJHUFUgPyBwcmltaXRpdmVWYWx1ZS53Z3NsU3RyQXNVaW50IDogcHJpbWl0aXZlVmFsdWUuZ2xzbFN0ckFzVWludDtcbiAgICAgIH1cbiAgICAgIGlmIChpc0ludCkge1xuICAgICAgICByZXR1cm4gaXNXZWJHUFUgPyBwcmltaXRpdmVWYWx1ZS53Z3NsU3RyQXNJbnQgOiBwcmltaXRpdmVWYWx1ZS5nbHNsU3RyQXNJbnQ7XG4gICAgICB9XG4gICAgICByZXR1cm4gaXNXZWJHUFUgPyBwcmltaXRpdmVWYWx1ZS53Z3NsU3RyQXNGbG9hdCA6IHByaW1pdGl2ZVZhbHVlLmdsc2xTdHJBc0Zsb2F0O1xuICAgIH1cblxuICAgIC8vIElmIGRlZmF1bHRWYWx1ZSBpcyBub3Qgc2V0LCBnZW5lcmF0ZSB6ZXJvIHZhbHVlIGJhc2VkIG9uIGNvbXBvc2l0aW9uVHlwZSBhbmQgY29tcG9uZW50VHlwZVxuICAgIHJldHVybiBpc1dlYkdQVVxuICAgICAgPyBpbnB1dFNvY2tldC5jb21wb3NpdGlvblR5cGUuZ2V0V2dzbEluaXRpYWxWYWx1ZShpbnB1dFNvY2tldC5jb21wb25lbnRUeXBlKVxuICAgICAgOiBpbnB1dFNvY2tldC5jb21wb3NpdGlvblR5cGUuZ2V0R2xzbEluaXRpYWxWYWx1ZShpbnB1dFNvY2tldC5jb21wb25lbnRUeXBlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQcm9jZXNzZXMgYW4gaW5wdXQgY29ubmVjdGlvbiBhbmQgcmV0dXJucyB2YXJpYWJsZSBuYW1lIGFuZCBzaGFkZXIgc3RhdGVtZW50LlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19wcm9jZXNzSW5wdXRDb25uZWN0aW9uKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGlucHV0Q29ubmVjdGlvbjogYW55LFxuICAgIHNoYWRlck5vZGU6IEFic3RyYWN0U2hhZGVyTm9kZSxcbiAgICBpc1ZlcnRleFN0YWdlOiBib29sZWFuLFxuICAgIGV4aXN0aW5nSW5wdXRzOiBTZXQ8c3RyaW5nPixcbiAgICBjb21tb25TaGFkZXJQYXJ0OiBDb21tb25TaGFkZXJQYXJ0XG4gICk6IHsgdmFyTmFtZTogc3RyaW5nOyByb3dTdHI6IHN0cmluZyB9IHtcbiAgICBjb25zdCBpbnB1dE5vZGUgPSBBYnN0cmFjdFNoYWRlck5vZGUuX3NoYWRlck5vZGVzW2lucHV0Q29ubmVjdGlvbi5zaGFkZXJOb2RlVWlkXTtcbiAgICBjb25zdCBvdXRwdXRTb2NrZXRPZlByZXYgPSBpbnB1dE5vZGUuZ2V0T3V0cHV0KGlucHV0Q29ubmVjdGlvbi5vdXRwdXROYW1lT2ZQcmV2KTtcbiAgICBjb25zdCBpbnB1dFNvY2tldE9mVGhpcyA9IHNoYWRlck5vZGUuZ2V0SW5wdXQoaW5wdXRDb25uZWN0aW9uLmlucHV0TmFtZU9mVGhpcyk7XG4gICAgY29uc3QgdmFyTmFtZSA9IGAke291dHB1dFNvY2tldE9mUHJldiEubmFtZX1fJHtpbnB1dENvbm5lY3Rpb24uc2hhZGVyTm9kZVVpZH1fdG9fJHtzaGFkZXJOb2RlLnNoYWRlck5vZGVVaWR9YDtcblxuICAgIGxldCByb3dTdHIgPSAnJztcbiAgICAvLyBXaGVuIGEgRnJhZ21lbnQtc3RhZ2Ugbm9kZSBjb25zdW1lcyBmcm9tIGEgVmVydGV4LXN0YWdlIG5vZGUsIHVzZSBhIHVuaXF1ZSBrZXlcbiAgICAvLyB0byBhdm9pZCBjb25mbGljdHMgd2l0aCBWZXJ0ZXgtc3RhZ2Ugbm9kZXMgdGhhdCBhbHNvIGNvbnN1bWUgdGhlIHNhbWUgb3V0cHV0LlxuICAgIC8vIEluY2x1ZGUgdGhlIGNvbnN1bWVyIG5vZGUncyBVSUQgdG8gZW5zdXJlIGVhY2ggRnJhZ21lbnQtc3RhZ2UgY29uc3VtZXIgZ2V0cyBpdHMgb3duIHZhcnlpbmcgcmVhZC5cbiAgICBjb25zdCBpc0ZyYWdtZW50Q29uc3VtaW5nVmVydGV4ID1cbiAgICAgICFpc1ZlcnRleFN0YWdlICYmIGlucHV0Tm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnVmVydGV4JyAmJiBzaGFkZXJOb2RlLmdldFNoYWRlclN0YWdlKCkgPT09ICdGcmFnbWVudCc7XG4gICAgY29uc3QgYmFzZUlucHV0S2V5ID0gYCR7aW5wdXROb2RlLnNoYWRlck5vZGVVaWR9XyR7aW5wdXRDb25uZWN0aW9uLm91dHB1dE5hbWVPZlByZXZ9YDtcbiAgICBjb25zdCBpbnB1dEtleSA9IGlzRnJhZ21lbnRDb25zdW1pbmdWZXJ0ZXhcbiAgICAgID8gYCR7YmFzZUlucHV0S2V5fV90b0ZyYWdtZW50XyR7c2hhZGVyTm9kZS5zaGFkZXJOb2RlVWlkfWBcbiAgICAgIDogYmFzZUlucHV0S2V5O1xuXG4gICAgaWYgKCFleGlzdGluZ0lucHV0cy5oYXMoaW5wdXRLZXkpKSB7XG4gICAgICByb3dTdHIgPSBjb21tb25TaGFkZXJQYXJ0LmdldEFzc2lnbm1lbnRTdGF0ZW1lbnQoZW5naW5lLCB2YXJOYW1lLCBpbnB1dFNvY2tldE9mVGhpcyEpO1xuICAgICAgaWYgKGlzRnJhZ21lbnRDb25zdW1pbmdWZXJ0ZXgpIHtcbiAgICAgICAgcm93U3RyID0gY29tbW9uU2hhZGVyUGFydC5nZXRBc3NpZ25tZW50VmFyeWluZ1N0YXRlbWVudEluUGl4ZWxTaGFkZXIoXG4gICAgICAgICAgZW5naW5lLFxuICAgICAgICAgIHZhck5hbWUsXG4gICAgICAgICAgaW5wdXRTb2NrZXRPZlRoaXMhLFxuICAgICAgICAgIGlucHV0Tm9kZSxcbiAgICAgICAgICBpbnB1dENvbm5lY3Rpb24ub3V0cHV0TmFtZU9mUHJldlxuICAgICAgICApO1xuICAgICAgfVxuICAgICAgZXhpc3RpbmdJbnB1dHMuYWRkKGlucHV0S2V5KTtcbiAgICB9XG5cbiAgICByZXR1cm4geyB2YXJOYW1lLCByb3dTdHIgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0cyBvdXRwdXQgdmFyaWFibGVzIGZvciBhIHNwZWNpZmljIG5vZGUuXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NvbGxlY3RPdXRwdXRzRm9yTm9kZShcbiAgICBub2RlSW5kZXg6IG51bWJlcixcbiAgICBzaGFkZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10sXG4gICAgdmFyT3V0cHV0TmFtZXM6IEFycmF5PEFycmF5PHN0cmluZz4+LFxuICAgIGV4aXN0aW5nT3V0cHV0czogU2V0PHN0cmluZz4sXG4gICAgZXhpc3RpbmdPdXRwdXRzVmFyTmFtZTogTWFwPHN0cmluZywgc3RyaW5nPlxuICApOiB2b2lkIHtcbiAgICBjb25zdCBwcmV2U2hhZGVyTm9kZSA9IHNoYWRlck5vZGVzW25vZGVJbmRleCAtIDFdO1xuICAgIGlmICghcHJldlNoYWRlck5vZGUpIHJldHVybjtcblxuICAgIC8vIENoZWNrIEFMTCBub2RlcyBmb3IgY29ubmVjdGlvbnMgZnJvbSBwcmV2U2hhZGVyTm9kZSwgbm90IGp1c3QgdGhvc2UgYXQgbm9kZUluZGV4IG9yIGxhdGVyLlxuICAgIC8vIFRoaXMgZml4ZXMgdGhlIGlzc3VlIHdoZXJlIGEgY29uc3VtZXIgbm9kZSBjb21lcyBiZWZvcmUgdGhlIHByb2R1Y2VyIGluIHRvcG9sb2dpY2FsIHNvcnRcbiAgICAvLyAoZS5nLiwgd2hlbiBhIE5ldXRyYWwtc3RhZ2Ugbm9kZSByZXNvbHZlZCB0byBWZXJ0ZXggY29uc3VtZXMgZnJvbSBhIFZlcnRleC1zdGFnZSBub2RlKS5cbiAgICBmb3IgKGxldCBqID0gMDsgaiA8IHNoYWRlck5vZGVzLmxlbmd0aDsgaisrKSB7XG4gICAgICBjb25zdCB0YXJnZXRTaGFkZXJOb2RlID0gc2hhZGVyTm9kZXNbal07XG4gICAgICBjb25zdCB0YXJnZXROb2RlSW5wdXRDb25uZWN0aW9ucyA9IHRhcmdldFNoYWRlck5vZGUuaW5wdXRDb25uZWN0aW9ucztcblxuICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCB0YXJnZXROb2RlSW5wdXRDb25uZWN0aW9ucy5sZW5ndGg7IGsrKykge1xuICAgICAgICBjb25zdCBpbnB1dENvbm5lY3Rpb24gPSB0YXJnZXROb2RlSW5wdXRDb25uZWN0aW9uc1trXTtcbiAgICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbiA9PSBudWxsIHx8IHByZXZTaGFkZXJOb2RlLnNoYWRlck5vZGVVaWQgIT09IGlucHV0Q29ubmVjdGlvbi5zaGFkZXJOb2RlVWlkKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBvdXRwdXRLZXkgPSBgJHtpbnB1dENvbm5lY3Rpb24uc2hhZGVyTm9kZVVpZH1fJHtpbnB1dENvbm5lY3Rpb24ub3V0cHV0TmFtZU9mUHJldn1gO1xuICAgICAgICBpZiAoIWV4aXN0aW5nT3V0cHV0cy5oYXMob3V0cHV0S2V5KSkge1xuICAgICAgICAgIGNvbnN0IGlucHV0Tm9kZSA9IEFic3RyYWN0U2hhZGVyTm9kZS5fc2hhZGVyTm9kZXNbaW5wdXRDb25uZWN0aW9uLnNoYWRlck5vZGVVaWRdO1xuICAgICAgICAgIGNvbnN0IG91dHB1dFNvY2tldE9mUHJldiA9IGlucHV0Tm9kZS5nZXRPdXRwdXQoaW5wdXRDb25uZWN0aW9uLm91dHB1dE5hbWVPZlByZXYpO1xuICAgICAgICAgIGNvbnN0IHZhck5hbWUgPSBgJHtvdXRwdXRTb2NrZXRPZlByZXYhLm5hbWV9XyR7aW5wdXRDb25uZWN0aW9uLnNoYWRlck5vZGVVaWR9X3RvXyR7XG4gICAgICAgICAgICB0YXJnZXRTaGFkZXJOb2RlLnNoYWRlck5vZGVVaWRcbiAgICAgICAgICB9YDtcblxuICAgICAgICAgIGlmIChub2RlSW5kZXggLSAxID49IDApIHtcbiAgICAgICAgICAgIHZhck91dHB1dE5hbWVzW25vZGVJbmRleCAtIDFdLnB1c2godmFyTmFtZSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIC8vIFVzZSBvdXRwdXRLZXkgdG8gdHJhY2sgZWFjaCBvdXRwdXQgc2VwYXJhdGVseSAoZml4ZXMgbXVsdGlwbGUgb3V0cHV0cyBmcm9tIHNhbWUgbm9kZSlcbiAgICAgICAgICBleGlzdGluZ091dHB1dHNWYXJOYW1lLnNldChvdXRwdXRLZXksIHZhck5hbWUpO1xuICAgICAgICAgIGV4aXN0aW5nT3V0cHV0cy5hZGQob3V0cHV0S2V5KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgc2hhZGVyIGNvZGUgZm9yIHRoZSBub2Rlcy5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2VuZXJhdGVTaGFkZXJDb2RlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHNoYWRlck5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSxcbiAgICB2YXJJbnB1dE5hbWVzOiBBcnJheTxBcnJheTxzdHJpbmc+PixcbiAgICB2YXJPdXRwdXROYW1lczogQXJyYXk8QXJyYXk8c3RyaW5nPj4sXG4gICAgaXNWZXJ0ZXhTdGFnZTogYm9vbGVhblxuICApOiBzdHJpbmcge1xuICAgIGxldCBzaGFkZXJCb2R5ID0gJyc7XG4gICAgbGV0IGR1bW15VmFyQ291bnRlciA9IDA7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNoYWRlck5vZGVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBzaGFkZXJOb2RlID0gc2hhZGVyTm9kZXNbaV07XG5cbiAgICAgIC8vIFNraXAgbm9kZXMgbm90IGluIGN1cnJlbnQgc3RhZ2VcbiAgICAgIGlmIChcbiAgICAgICAgKGlzVmVydGV4U3RhZ2UgJiYgc2hhZGVyTm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnRnJhZ21lbnQnKSB8fFxuICAgICAgICAoIWlzVmVydGV4U3RhZ2UgJiYgc2hhZGVyTm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnVmVydGV4JylcbiAgICAgICkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgLy8gRW5zdXJlIGFycmF5cyBhcmUgaW5pdGlhbGl6ZWRcbiAgICAgIGlmICh2YXJJbnB1dE5hbWVzW2ldID09IG51bGwpIHtcbiAgICAgICAgdmFySW5wdXROYW1lc1tpXSA9IFtdO1xuICAgICAgfVxuICAgICAgaWYgKHZhck91dHB1dE5hbWVzW2ldID09IG51bGwpIHtcbiAgICAgICAgdmFyT3V0cHV0TmFtZXNbaV0gPSBbXTtcbiAgICAgIH1cblxuICAgICAgLy8gUmVvcmRlciBvdXRwdXQgdmFyaWFibGVzIHRvIG1hdGNoIHRoZSBvdXRwdXQgc29ja2V0IG9yZGVyIGFuZCBmaWxsIG1pc3Npbmcgb25lcyB3aXRoIGR1bW15IHZhcmlhYmxlc1xuICAgICAgLy8gVGhpcyBlbnN1cmVzIGZ1bmN0aW9uIGNhbGxzIGFyZSBnZW5lcmF0ZWQgd2l0aCBhcmd1bWVudHMgaW4gdGhlIGNvcnJlY3Qgb3JkZXJcbiAgICAgIGNvbnN0IG91dHB1dHMgPSBzaGFkZXJOb2RlLmdldE91dHB1dHMoKTtcbiAgICAgIC8vIEFsd2F5cyByZW9yZGVyIHdoZW4gdGhlcmUgYXJlIG91dHB1dHMgdG8gZW5zdXJlIGNvcnJlY3QgYXJndW1lbnQgb3JkZXIgaW4gZnVuY3Rpb24gY2FsbHNcbiAgICAgIC8vIFByZXZpb3VzbHkgdGhpcyBvbmx5IHRyaWdnZXJlZCB3aGVuIHZhck91dHB1dE5hbWVzLmxlbmd0aCAhPT0gb3V0cHV0cy5sZW5ndGgsIHdoaWNoIG1pc3NlZFxuICAgICAgLy8gY2FzZXMgd2hlcmUgYWxsIG91dHB1dHMgd2VyZSBjb25uZWN0ZWQgYnV0IGluIHdyb25nIG9yZGVyIGR1ZSB0byBjb25uZWN0aW9uIHByb2Nlc3Npbmcgb3JkZXJcbiAgICAgIGlmIChvdXRwdXRzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgLy8gQnVpbGQgYSBtYXAgZnJvbSBvdXRwdXQgbmFtZSB0byB2YXJpYWJsZSBuYW1lXG4gICAgICAgIGNvbnN0IG91dHB1dE5hbWVUb1Zhck5hbWU6IE1hcDxzdHJpbmcsIHN0cmluZz4gPSBuZXcgTWFwKCk7XG4gICAgICAgIGNvbnN0IG5vZGVVaWRQYXR0ZXJuID0gYF8ke3NoYWRlck5vZGUuc2hhZGVyTm9kZVVpZH1fdG9fYDtcbiAgICAgICAgZm9yIChjb25zdCB2YXJOYW1lIG9mIHZhck91dHB1dE5hbWVzW2ldKSB7XG4gICAgICAgICAgLy8gVmFyaWFibGUgbmFtZSBmb3JtYXQ6ICR7b3V0cHV0TmFtZX1fJHtzaGFkZXJOb2RlVWlkfV90b18ke3RhcmdldE5vZGVVaWR9XG4gICAgICAgICAgY29uc3Qgc3BsaXRJbmRleCA9IHZhck5hbWUuaW5kZXhPZihub2RlVWlkUGF0dGVybik7XG4gICAgICAgICAgaWYgKHNwbGl0SW5kZXggIT09IC0xKSB7XG4gICAgICAgICAgICBjb25zdCBvdXRwdXROYW1lID0gdmFyTmFtZS5zdWJzdHJpbmcoMCwgc3BsaXRJbmRleCk7XG4gICAgICAgICAgICBvdXRwdXROYW1lVG9WYXJOYW1lLnNldChvdXRwdXROYW1lLCB2YXJOYW1lKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cblxuICAgICAgICAvLyBDcmVhdGUgb3JkZXJlZCBvdXRwdXQgdmFyaWFibGUgbmFtZXMgYXJyYXkgbWF0Y2hpbmcgb3V0cHV0IHNvY2tldCBvcmRlclxuICAgICAgICBjb25zdCBvcmRlcmVkT3V0cHV0VmFyTmFtZXM6IHN0cmluZ1tdID0gW107XG4gICAgICAgIGNvbnN0IGlzV2ViR1BVID0gZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVTtcbiAgICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBvdXRwdXRzLmxlbmd0aDsgaisrKSB7XG4gICAgICAgICAgY29uc3Qgb3V0cHV0ID0gb3V0cHV0c1tqXTtcbiAgICAgICAgICBjb25zdCBleGlzdGluZ1Zhck5hbWUgPSBvdXRwdXROYW1lVG9WYXJOYW1lLmdldChvdXRwdXQubmFtZSk7XG4gICAgICAgICAgaWYgKGV4aXN0aW5nVmFyTmFtZSkge1xuICAgICAgICAgICAgb3JkZXJlZE91dHB1dFZhck5hbWVzLnB1c2goZXhpc3RpbmdWYXJOYW1lKTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gR2VuZXJhdGUgZHVtbXkgdmFyaWFibGUgZm9yIHVuY29ubmVjdGVkIG91dHB1dFxuICAgICAgICAgICAgY29uc3QgdHlwZSA9IGlzV2ViR1BVXG4gICAgICAgICAgICAgID8gb3V0cHV0LmNvbXBvc2l0aW9uVHlwZS50b1dHU0xUeXBlKG91dHB1dC5jb21wb25lbnRUeXBlKVxuICAgICAgICAgICAgICA6IG91dHB1dC5jb21wb3NpdGlvblR5cGUuZ2V0R2xzbFN0cihvdXRwdXQuY29tcG9uZW50VHlwZSk7XG4gICAgICAgICAgICBjb25zdCBkdW1teVZhck5hbWUgPSBgZHVtbXkke3R5cGUucmVwbGFjZSgvWzw+XS9nLCAnJyl9XyR7ZHVtbXlWYXJDb3VudGVyKyt9YDtcblxuICAgICAgICAgICAgLy8gRGVjbGFyZSB0aGUgZHVtbXkgdmFyaWFibGVcbiAgICAgICAgICAgIGlmIChpc1dlYkdQVSkge1xuICAgICAgICAgICAgICBzaGFkZXJCb2R5ICs9IGB2YXIgJHtkdW1teVZhck5hbWV9OiAke3R5cGV9O1xcbmA7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICBzaGFkZXJCb2R5ICs9IGAke3R5cGV9ICR7ZHVtbXlWYXJOYW1lfTtcXG5gO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgb3JkZXJlZE91dHB1dFZhck5hbWVzLnB1c2goZHVtbXlWYXJOYW1lKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgdmFyT3V0cHV0TmFtZXNbaV0gPSBvcmRlcmVkT3V0cHV0VmFyTmFtZXM7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGZ1bmN0aW9uTmFtZSA9IHNoYWRlck5vZGUuZ2V0U2hhZGVyRnVuY3Rpb25OYW1lRGVyaXZhdGl2ZShlbmdpbmUpO1xuICAgICAgc2hhZGVyQm9keSArPSBzaGFkZXJOb2RlLm1ha2VDYWxsU3RhdGVtZW50KGVuZ2luZSwgaSwgc2hhZGVyTm9kZSwgZnVuY3Rpb25OYW1lLCB2YXJJbnB1dE5hbWVzLCB2YXJPdXRwdXROYW1lcyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHNoYWRlckJvZHk7XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlcyB2ZXJ0ZXgtdG8tZnJhZ21lbnQgZGF0YSBwYXNzaW5nIGluIHZlcnRleCBzdGFnZS5cbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9faGFuZGxlVmVydGV4VG9GcmFnbWVudFBhc3NpbmcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgc2hhZGVyTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdLFxuICAgIF92YXJJbnB1dE5hbWVzOiBBcnJheTxBcnJheTxzdHJpbmc+PixcbiAgICB2YXJPdXRwdXROYW1lczogQXJyYXk8QXJyYXk8c3RyaW5nPj5cbiAgKTogc3RyaW5nIHtcbiAgICBsZXQgc2hhZGVyQm9keSA9ICcnO1xuICAgIGNvbnN0IGFzc2lnbmVkVmFyeWluZ3M6IFNldDxzdHJpbmc+ID0gbmV3IFNldCgpO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzaGFkZXJOb2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3Qgc2hhZGVyTm9kZSA9IHNoYWRlck5vZGVzW2ldO1xuXG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHNoYWRlck5vZGUuaW5wdXRDb25uZWN0aW9ucy5sZW5ndGg7IGorKykge1xuICAgICAgICBjb25zdCBpbnB1dENvbm5lY3Rpb24gPSBzaGFkZXJOb2RlLmlucHV0Q29ubmVjdGlvbnNbal07XG4gICAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24gPT0gbnVsbCkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgaW5wdXROb2RlID0gQWJzdHJhY3RTaGFkZXJOb2RlLmdldFNoYWRlck5vZGVCeVVpZChpbnB1dENvbm5lY3Rpb24uc2hhZGVyTm9kZVVpZCk7XG4gICAgICAgIGlmIChpbnB1dE5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSA9PT0gJ1ZlcnRleCcgJiYgc2hhZGVyTm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnRnJhZ21lbnQnKSB7XG4gICAgICAgICAgY29uc3QgdmFyeWluZ05hbWUgPSBgdl8ke2lucHV0Tm9kZS5zaGFkZXJGdW5jdGlvbk5hbWV9XyR7aW5wdXROb2RlLnNoYWRlck5vZGVVaWR9XyR7aW5wdXRDb25uZWN0aW9uLm91dHB1dE5hbWVPZlByZXZ9YDtcbiAgICAgICAgICBpZiAoYXNzaWduZWRWYXJ5aW5ncy5oYXModmFyeWluZ05hbWUpKSB7XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG4gICAgICAgICAgYXNzaWduZWRWYXJ5aW5ncy5hZGQodmFyeWluZ05hbWUpO1xuXG4gICAgICAgICAgLy8gRmluZCB0aGUgc291cmNlIHZhcmlhYmxlIG5hbWUgZnJvbSB0aGUgaW5wdXQgbm9kZSdzIG91dHB1dHNcbiAgICAgICAgICBjb25zdCBpbnB1dE5vZGVJbmRleCA9IHNoYWRlck5vZGVzLmluZGV4T2YoaW5wdXROb2RlKTtcbiAgICAgICAgICBpZiAoaW5wdXROb2RlSW5kZXggPj0gMCAmJiB2YXJPdXRwdXROYW1lc1tpbnB1dE5vZGVJbmRleF0pIHtcbiAgICAgICAgICAgIC8vIEZpbmQgdGhlIG91dHB1dCB2YXJpYWJsZSBieSBzZWFyY2hpbmcgZm9yIHRoZSBtYXRjaGluZyBvdXRwdXQgbmFtZSBpbiB2YXJPdXRwdXROYW1lc1xuICAgICAgICAgICAgLy8gdmFyT3V0cHV0TmFtZXMgY29udGFpbnMgbmFtZXMgbGlrZSBcIm91dFBvc2l0aW9uSW5Xb3JsZF8xMjNfdG9fNDU2XCJcbiAgICAgICAgICAgIGNvbnN0IG91dHB1dE5hbWVQcmVmaXggPSBgJHtpbnB1dENvbm5lY3Rpb24ub3V0cHV0TmFtZU9mUHJldn1fJHtpbnB1dE5vZGUuc2hhZGVyTm9kZVVpZH1fdG9fYDtcbiAgICAgICAgICAgIGxldCBzb3VyY2VWYXJOYW1lOiBzdHJpbmcgfCB1bmRlZmluZWQ7XG4gICAgICAgICAgICBmb3IgKGNvbnN0IHZhck5hbWUgb2YgdmFyT3V0cHV0TmFtZXNbaW5wdXROb2RlSW5kZXhdKSB7XG4gICAgICAgICAgICAgIGlmICh2YXJOYW1lLnN0YXJ0c1dpdGgob3V0cHV0TmFtZVByZWZpeCkpIHtcbiAgICAgICAgICAgICAgICBzb3VyY2VWYXJOYW1lID0gdmFyTmFtZTtcbiAgICAgICAgICAgICAgICBicmVhaztcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKHNvdXJjZVZhck5hbWUpIHtcbiAgICAgICAgICAgICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgICAgICAgICAgICBzaGFkZXJCb2R5ICs9IGBvdXRwdXQuJHtpbnB1dE5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lfV8ke2lucHV0Tm9kZS5zaGFkZXJOb2RlVWlkfV8ke2lucHV0Q29ubmVjdGlvbi5vdXRwdXROYW1lT2ZQcmV2fSA9ICR7c291cmNlVmFyTmFtZX07XFxuYDtcbiAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBzaGFkZXJCb2R5ICs9IGAke3ZhcnlpbmdOYW1lfSA9ICR7c291cmNlVmFyTmFtZX07XFxuYDtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBzaGFkZXJCb2R5O1xuICB9XG5cbiAgLyoqXG4gICAqIENvbnN0cnVjdHMgdGhlIG1haW4gc2hhZGVyIGJvZHkgd2l0aCBwcm9wZXIgdmFyaWFibGUgZGVjbGFyYXRpb25zLCBjb25uZWN0aW9ucywgYW5kIGZ1bmN0aW9uIGNhbGxzLlxuICAgKiBUaGlzIGlzIHRoZSBjb3JlIG1ldGhvZCB0aGF0IGdlbmVyYXRlcyB0aGUgYWN0dWFsIHNoYWRlciBleGVjdXRpb24gbG9naWMgYnk6XG4gICAqIC0gRGVjbGFyaW5nIHZhcnlpbmcgdmFyaWFibGVzIGZvciB2ZXJ0ZXgtdG8tZnJhZ21lbnQgY29tbXVuaWNhdGlvblxuICAgKiAtIENvbGxlY3RpbmcgaW5wdXQvb3V0cHV0IHZhcmlhYmxlIG5hbWVzIGZvciBlYWNoIG5vZGVcbiAgICogLSBHZW5lcmF0aW5nIGZ1bmN0aW9uIGNhbGwgc3RhdGVtZW50cyBpbiB0b3BvbG9naWNhbCBvcmRlclxuICAgKiAtIEhhbmRsaW5nIHZlcnRleC10by1mcmFnbWVudCBkYXRhIHBhc3NpbmdcbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIHNoYWRlck5vZGVzIC0gQXJyYXkgb2Ygc2hhZGVyIG5vZGVzIHNvcnRlZCBpbiB0b3BvbG9naWNhbCBvcmRlclxuICAgKiBAcGFyYW0gaXNWZXJ0ZXhTdGFnZSAtIFRydWUgZm9yIHZlcnRleCBzaGFkZXIgZ2VuZXJhdGlvbiwgZmFsc2UgZm9yIGZyYWdtZW50XG4gICAqIEBwYXJhbSBjb21tb25TaGFkZXJQYXJ0IC0gVGhlIENvbW1vblNoYWRlclBhcnQgaW5zdGFuY2UgZm9yIHNoYWRlciBjb2RlIGdlbmVyYXRpb25cbiAgICogQHBhcmFtIGlzRnVsbFZlcnNpb24gLSBXaGV0aGVyIHRvIGluY2x1ZGUgZnVsbCBzaGFkZXIgYm9pbGVycGxhdGVcbiAgICogQHJldHVybnMgQ29tcGxldGUgc2hhZGVyIG1haW4gZnVuY3Rpb24gYm9keSBhcyBhIHN0cmluZ1xuICAgKiBAdGhyb3dzIEVycm9yIGlmIHNoYWRlciBjb25zdHJ1Y3Rpb24gZmFpbHNcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29uc3RydWN0U2hhZGVyV2l0aE5vZGVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHNoYWRlck5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSxcbiAgICBpc1ZlcnRleFN0YWdlOiBib29sZWFuLFxuICAgIGNvbW1vblNoYWRlclBhcnQ6IENvbW1vblNoYWRlclBhcnQsXG4gICAgc2hhZGluZ1NlY3Rpb25zPzogcmVhZG9ubHkgU2hhZGluZ1NlY3Rpb25bXVxuICApIHtcbiAgICBsZXQgc2hhZGVyQm9keSA9ICcnO1xuXG4gICAgLy8gRGVmaW5lIHZhcnlpbmcgdmFyaWFibGVzXG4gICAgc2hhZGVyQm9keSArPSB0aGlzLl9fZGVmaW5lVmFyeWluZ1ZhcmlhYmxlcyhlbmdpbmUsIHNoYWRlck5vZGVzLCBpc1ZlcnRleFN0YWdlKTtcblxuICAgIHNoYWRlckJvZHkgKz0gY29tbW9uU2hhZGVyUGFydC5nZXRNYWluQmVnaW4oZW5naW5lLCBpc1ZlcnRleFN0YWdlKTtcblxuICAgIC8vIENvbGxlY3QgaW5wdXQvb3V0cHV0IHZhcmlhYmxlIG5hbWVzXG4gICAgY29uc3QgeyB2YXJJbnB1dE5hbWVzLCB2YXJPdXRwdXROYW1lcywgY29sbGVjdGVkU2hhZGVyQm9keSB9ID0gdGhpcy5fX2NvbGxlY3RWYXJpYWJsZU5hbWVzKFxuICAgICAgZW5naW5lLFxuICAgICAgc2hhZGVyTm9kZXMsXG4gICAgICBpc1ZlcnRleFN0YWdlLFxuICAgICAgY29tbW9uU2hhZGVyUGFydFxuICAgICk7XG4gICAgc2hhZGVyQm9keSArPSBjb2xsZWN0ZWRTaGFkZXJCb2R5O1xuXG4gICAgLy8gR2VuZXJhdGUgc2hhZGVyIGNvZGVcbiAgICBzaGFkZXJCb2R5ICs9IHRoaXMuX19nZW5lcmF0ZVNoYWRlckNvZGUoZW5naW5lLCBzaGFkZXJOb2RlcywgdmFySW5wdXROYW1lcywgdmFyT3V0cHV0TmFtZXMsIGlzVmVydGV4U3RhZ2UpO1xuXG4gICAgLy8gSGFuZGxlIHZlcnRleC10by1mcmFnbWVudCBkYXRhIHBhc3NpbmdcbiAgICBpZiAoaXNWZXJ0ZXhTdGFnZSkge1xuICAgICAgc2hhZGVyQm9keSArPSB0aGlzLl9faGFuZGxlVmVydGV4VG9GcmFnbWVudFBhc3NpbmcoZW5naW5lLCBzaGFkZXJOb2RlcywgdmFySW5wdXROYW1lcywgdmFyT3V0cHV0TmFtZXMpO1xuICAgIH1cblxuICAgIHNoYWRlckJvZHkgKz0gY29tbW9uU2hhZGVyUGFydC5nZXRNYWluRW5kKGVuZ2luZSwgaXNWZXJ0ZXhTdGFnZSwgc2hhZGluZ1NlY3Rpb25zKTtcblxuICAgIHJldHVybiBzaGFkZXJCb2R5O1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBjb21wbGV0ZSB2ZXJ0ZXggYW5kIGZyYWdtZW50IHNoYWRlciBjb2RlIGZyb20gYSBKU09OIHNoYWRlciBub2RlIGdyYXBoIGRlZmluaXRpb24uXG4gICAqIFRoaXMgaXMgdGhlIG1haW4gZW50cnkgcG9pbnQgZm9yIGNvbnZlcnRpbmcgYSBzZXJpYWxpemVkIHNoYWRlciBncmFwaCBpbnRvIGV4ZWN1dGFibGUgc2hhZGVyIGNvZGUuXG4gICAqIFRoZSBtZXRob2QgcGVyZm9ybXMgdGhlIGZ1bGwgcGlwZWxpbmU6IG5vZGUgY29uc3RydWN0aW9uLCBkZXBlbmRlbmN5IHJlc29sdXRpb24sIHN0YWdlIGFzc2lnbm1lbnQsXG4gICAqIGFuZCBmaW5hbCBjb2RlIGdlbmVyYXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBqc29uIC0gSlNPTiByZXByZXNlbnRhdGlvbiBvZiB0aGUgc2hhZGVyIG5vZGUgZ3JhcGggY29udGFpbmluZyBub2RlcyBhbmQgY29ubmVjdGlvbnNcbiAgICogQHBhcmFtIGNvbW1vblNoYWRlclBhcnQgLSBTdGFuZGFyZFNoYWRlclBhcnQgaW5zdGFuY2UgdG8gdXNlIGZvciBzaGFkZXIgY29kZSBnZW5lcmF0aW9uXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIGJvdGggdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXIgY29kZSwgdGV4dHVyZSBuYW1lcyB1c2VkLCBvciB1bmRlZmluZWQgaWYgZ2VuZXJhdGlvbiBmYWlsc1xuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IGNvbW1vblNoYWRlclBhcnQgPSBuZXcgU3RhbmRhcmRTaGFkZXJQYXJ0KCk7XG4gICAqIGNvbnN0IHNoYWRlckNvZGUgPSBTaGFkZXJHcmFwaFJlc29sdmVyLmdlbmVyYXRlU2hhZGVyQ29kZUZyb21Kc29uKGVuZ2luZSwgZ3JhcGhKc29uLCBjb21tb25TaGFkZXJQYXJ0KTtcbiAgICogaWYgKHNoYWRlckNvZGUpIHtcbiAgICogICBjb25zdCB7IHZlcnRleFNoYWRlciwgcGl4ZWxTaGFkZXIsIHRleHR1cmVOYW1lcyB9ID0gc2hhZGVyQ29kZTtcbiAgICogICAvLyBVc2UgdGhlIGdlbmVyYXRlZCBzaGFkZXJzLi4uXG4gICAqIH1cbiAgICogYGBgXG4gICAqL1xuICBwdWJsaWMgc3RhdGljIGdlbmVyYXRlU2hhZGVyQ29kZUZyb21Kc29uKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGpzb246IFNoYWRlck5vZGVKc29uLFxuICAgIGNvbW1vblNoYWRlclBhcnQ6IENvbW1vblNoYWRlclBhcnQsXG4gICAgcGl4ZWxFbmROb2RlTmFtZXM6IHN0cmluZ1tdID0gWydvdXRDb2xvcicsICdjb25kaXRpb25hbERpc2NhcmQnLCAnb3V0RGlzdGFuY2UnLCAnb3V0VW5pb24nLCAnb3V0U2hhZGluZ0NvbG9yJ11cbiAgKTpcbiAgICB8IHtcbiAgICAgICAgdmVydGV4U2hhZGVyOiBzdHJpbmc7XG4gICAgICAgIHBpeGVsU2hhZGVyOiBzdHJpbmc7XG4gICAgICAgIHRleHR1cmVJbmZvczogeyBuYW1lOiBzdHJpbmc7IHN0YWdlOiBzdHJpbmc7IGRlZmF1bHRUZXh0dXJlOiBzdHJpbmcgfVtdO1xuICAgICAgfVxuICAgIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCB7IG5vZGVJbnN0YW5jZXMsIHRleHR1cmVJbmZvcyB9ID0gY29uc3RydWN0U2hhZGVyTm9kZXNGcm9tSnNvbihqc29uKTtcbiAgICBjb25zdCBjb25zdHJ1Y3RlZE5vZGVzID0gT2JqZWN0LnZhbHVlcyhub2RlSW5zdGFuY2VzKTtcbiAgICBjb25zdCBub2RlcyA9IHRoaXMuX19zb3J0VG9wb2xvZ2ljYWxseShjb25zdHJ1Y3RlZE5vZGVzKTtcbiAgICByZXNvbHZlU2hhZGVyU3RhZ2Uobm9kZXMpO1xuICAgIGNvbnN0IHZhcnlpbmdOb2RlcyA9IGZpbHRlck5vZGVzRm9yVmFyeWluZyhub2RlcywgJ291dENvbG9yJyk7XG4gICAgY29uc3QgdmFyeWluZ05vZGVzRm9yRGlzY2FyZCA9IGZpbHRlck5vZGVzRm9yVmFyeWluZyhub2RlcywgJ2NvbmRpdGlvbmFsRGlzY2FyZCcpO1xuICAgIGNvbnN0IGFsbFZhcnlpbmdOb2RlcyA9IFsuLi5uZXcgU2V0KFsuLi52YXJ5aW5nTm9kZXMsIC4uLnZhcnlpbmdOb2Rlc0ZvckRpc2NhcmRdKV07XG5cbiAgICBjb25zdCB2ZXJ0ZXhOb2RlcyA9IGZpbHRlck5vZGVzKG5vZGVzLCBbJ291dFBvc2l0aW9uJ10pO1xuICAgIC8vIFRoZSBlbmRwb2ludHMgc2VsZWN0IHRoZSBwaXhlbCBzdWJncmFwaC4gU2hhZG93IGNhc3RlciBtYXRlcmlhbHMgcGFzcyBvbmx5IHRoZVxuICAgIC8vIGRpc3RhbmNlIGVuZHBvaW50cyBzbyB0aGUgUEJSIC8gc2hhZGluZyBub2RlcyBhcmUgbm90IGVtaXR0ZWQgYXQgYWxsLlxuICAgIGNvbnN0IHBpeGVsTm9kZXMgPSBmaWx0ZXJOb2Rlcyhub2RlcywgcGl4ZWxFbmROb2RlTmFtZXMpO1xuXG4gICAgLy8gaWYgKHZlcnRleE5vZGVzLmxlbmd0aCA9PT0gMCB8fCBwaXhlbE5vZGVzLmxlbmd0aCA9PT0gMCkge1xuICAgIC8vICAgcmV0dXJuO1xuICAgIC8vIH1cblxuICAgIGNvbnN0IHZlcnRleFJldCA9IFNoYWRlckdyYXBoUmVzb2x2ZXIuY3JlYXRlVmVydGV4U2hhZGVyQ29kZShcbiAgICAgIGVuZ2luZSxcbiAgICAgIHZlcnRleE5vZGVzLFxuICAgICAgYWxsVmFyeWluZ05vZGVzLFxuICAgICAgY29tbW9uU2hhZGVyUGFydFxuICAgICk7XG4gICAgY29uc3Qgc2hhZGluZ0dyb3VwcyA9IHRoaXMuX19jb2xsZWN0U2hhZGluZ0dyb3Vwcyhqc29uLCBub2RlSW5zdGFuY2VzKTtcbiAgICBjb25zdCBwaXhlbFJldCA9IFNoYWRlckdyYXBoUmVzb2x2ZXIuY3JlYXRlUGl4ZWxTaGFkZXJDb2RlKGVuZ2luZSwgcGl4ZWxOb2RlcywgY29tbW9uU2hhZGVyUGFydCwgc2hhZGluZ0dyb3Vwcyk7XG4gICAgaWYgKHZlcnRleFJldCA9PSBudWxsIHx8IHBpeGVsUmV0ID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICByZXR1cm4geyB2ZXJ0ZXhTaGFkZXI6IHZlcnRleFJldCwgcGl4ZWxTaGFkZXI6IHBpeGVsUmV0LCB0ZXh0dXJlSW5mb3MgfTtcbiAgfVxufVxuXG4vKipcbiAqIFJlY3Vyc2l2ZWx5IGZpbHRlcnMgc2hhZGVyIG5vZGVzIHN0YXJ0aW5nIGZyb20gc3BlY2lmaWMgZW5kIG5vZGVzIGJ5IHRyYXZlcnNpbmcgYmFja3dhcmRzXG4gKiB0aHJvdWdoIGlucHV0IGNvbm5lY3Rpb25zLiBUaGlzIGlzIGEgaGVscGVyIGZ1bmN0aW9uIGZvciBkZXBlbmRlbmN5IGFuYWx5c2lzLlxuICogU3VwcG9ydHMgbXVsdGlwbGUgZW5kIG5vZGVzIHdpdGggdGhlIHNhbWUgbmFtZSAoZS5nLiwgZnJvbSBkaWZmZXJlbnQgY29tcG9uZW50cykuXG4gKlxuICogQHBhcmFtIG5vZGVzIC0gQXJyYXkgb2YgYWxsIGF2YWlsYWJsZSBzaGFkZXIgbm9kZXNcbiAqIEBwYXJhbSBlbmROb2RlTmFtZSAtIE5hbWUgb2YgdGhlIHRhcmdldCBlbmQgbm9kZSB0byBzdGFydCBmaWx0ZXJpbmcgZnJvbVxuICogQHJldHVybnMgQXJyYXkgb2Ygbm9kZXMgdGhhdCBjb250cmlidXRlIHRvIGFueSBtYXRjaGluZyBlbmQgbm9kZXNcbiAqIEBwcml2YXRlXG4gKi9cbmZ1bmN0aW9uIGZpbHRlck5vZGVzSW5uZXIobm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdLCBlbmROb2RlTmFtZTogc3RyaW5nKSB7XG4gIC8vIEZpbmQgYWxsIG1hdGNoaW5nIGVuZCBub2RlcyAobm90IGp1c3QgdGhlIGZpcnN0IG9uZSlcbiAgY29uc3QgZW5kTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdID0gW107XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgbm9kZXMubGVuZ3RoOyBpKyspIHtcbiAgICBjb25zdCBub2RlID0gbm9kZXNbaV07XG4gICAgaWYgKG5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMoZW5kTm9kZU5hbWUudG9Mb3dlckNhc2UoKSkpIHtcbiAgICAgIGVuZE5vZGVzLnB1c2gobm9kZSk7XG4gICAgfVxuICB9XG5cbiAgaWYgKGVuZE5vZGVzLmxlbmd0aCA9PT0gMCkge1xuICAgIHJldHVybiBbXTtcbiAgfVxuXG4gIGNvbnN0IGZpbHRlcmVkTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdID0gWy4uLmVuZE5vZGVzXTtcbiAgY29uc3QgdmlzaXRlZE5vZGVVaWRzID0gbmV3IFNldDxudW1iZXI+KGVuZE5vZGVzLm1hcChub2RlID0+IG5vZGUuc2hhZGVyTm9kZVVpZCkpO1xuXG4gIGZ1bmN0aW9uIHRyYXZlcnNlTm9kZXMobm9kZTogQWJzdHJhY3RTaGFkZXJOb2RlKSB7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBub2RlLmlucHV0Q29ubmVjdGlvbnMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGlucHV0Q29ubmVjdGlvbiA9IG5vZGUuaW5wdXRDb25uZWN0aW9uc1tpXTtcbiAgICAgIGlmIChpbnB1dENvbm5lY3Rpb24gIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBpbnB1dE5vZGUgPSBBYnN0cmFjdFNoYWRlck5vZGUuZ2V0U2hhZGVyTm9kZUJ5VWlkKGlucHV0Q29ubmVjdGlvbi5zaGFkZXJOb2RlVWlkKTtcbiAgICAgICAgaWYgKGlucHV0Tm9kZSAhPSBudWxsICYmICF2aXNpdGVkTm9kZVVpZHMuaGFzKGlucHV0Tm9kZS5zaGFkZXJOb2RlVWlkKSkge1xuICAgICAgICAgIHZpc2l0ZWROb2RlVWlkcy5hZGQoaW5wdXROb2RlLnNoYWRlck5vZGVVaWQpO1xuICAgICAgICAgIGZpbHRlcmVkTm9kZXMucHVzaChpbnB1dE5vZGUpO1xuICAgICAgICAgIHRyYXZlcnNlTm9kZXMoaW5wdXROb2RlKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8vIFRyYXZlcnNlIGZyb20gYWxsIG1hdGNoaW5nIGVuZCBub2Rlc1xuICBmb3IgKGNvbnN0IGVuZE5vZGUgb2YgZW5kTm9kZXMpIHtcbiAgICB0cmF2ZXJzZU5vZGVzKGVuZE5vZGUpO1xuICB9XG5cbiAgcmV0dXJuIGZpbHRlcmVkTm9kZXM7XG59XG5cbi8qKlxuICogRmlsdGVycyBzaGFkZXIgbm9kZXMgdG8gaW5jbHVkZSBvbmx5IHRob3NlIHRoYXQgY29udHJpYnV0ZSB0byB0aGUgc3BlY2lmaWVkIGVuZCBub2Rlcy5cbiAqIFRoaXMgZnVuY3Rpb24gaXMgdXNlZCB0byBzZXBhcmF0ZSB2ZXJ0ZXggYW5kIGZyYWdtZW50IHByb2Nlc3NpbmcgcGlwZWxpbmVzIGJ5IGlkZW50aWZ5aW5nXG4gKiB3aGljaCBub2RlcyBjb250cmlidXRlIHRvIHNwZWNpZmljIG91dHB1dCB0YXJnZXRzIChlLmcuLCBwb3NpdGlvbiwgY29sb3IpLlxuICpcbiAqIEBwYXJhbSBub2RlcyAtIEFycmF5IG9mIGFsbCBzaGFkZXIgbm9kZXMgaW4gdGhlIGdyYXBoXG4gKiBAcGFyYW0gZW5kTm9kZXNOYW1lIC0gQXJyYXkgb2YgZW5kIG5vZGUgbmFtZXMgdG8gZmlsdGVyIGZvciAoZS5nLiwgWydvdXRQb3NpdGlvbicsICdvdXRDb2xvciddKVxuICogQHJldHVybnMgQXJyYXkgb2YgdW5pcXVlIG5vZGVzIHRoYXQgY29udHJpYnV0ZSB0byBhbnkgb2YgdGhlIHNwZWNpZmllZCBlbmQgbm9kZXNcbiAqIEBwcml2YXRlXG4gKi9cbmZ1bmN0aW9uIGZpbHRlck5vZGVzKG5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSwgZW5kTm9kZXNOYW1lOiBzdHJpbmdbXSkge1xuICBsZXQgZmluYWxGaWx0ZXJOb2RlczogQWJzdHJhY3RTaGFkZXJOb2RlW10gPSBbXTtcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbmROb2Rlc05hbWUubGVuZ3RoOyBpKyspIHtcbiAgICBjb25zdCBlbmROb2RlTmFtZSA9IGVuZE5vZGVzTmFtZVtpXTtcbiAgICBjb25zdCBmaWx0ZXJlZE5vZGVzID0gZmlsdGVyTm9kZXNJbm5lcihub2RlcywgZW5kTm9kZU5hbWUpO1xuICAgIGZpbmFsRmlsdGVyTm9kZXMgPSBmaW5hbEZpbHRlck5vZGVzLmNvbmNhdChmaWx0ZXJlZE5vZGVzKTtcbiAgfVxuXG4gIC8vIFJlbW92ZSBkdXBsaWNhdGVzXG4gIGZpbmFsRmlsdGVyTm9kZXMgPSBbLi4ubmV3IFNldChmaW5hbEZpbHRlck5vZGVzKV07XG5cbiAgcmV0dXJuIGZpbmFsRmlsdGVyTm9kZXM7XG59XG5cbi8qKlxuICogUmVzb2x2ZXMgYW5kIGFzc2lnbnMgYXBwcm9wcmlhdGUgc2hhZGVyIHN0YWdlcyAoVmVydGV4L0ZyYWdtZW50KSB0byBub2RlcyBiYXNlZCBvbiB0aGVpciBkZXBlbmRlbmNpZXMuXG4gKiBUaGlzIGZ1bmN0aW9uIHByb3BhZ2F0ZXMgc3RhZ2UgaW5mb3JtYXRpb24gdGhyb3VnaCB0aGUgbm9kZSBncmFwaCwgZW5zdXJpbmcgdGhhdCBub2Rlc1xuICogYXJlIGFzc2lnbmVkIHRvIHRoZSBjb3JyZWN0IHNoYWRlciBzdGFnZSBiYXNlZCBvbiB0aGVpciBjb25uZWN0aW9ucyBhbmQgdXNhZ2UgcGF0dGVybnMuXG4gKlxuICogQHBhcmFtIHNoYWRlck5vZGVzIC0gQXJyYXkgb2Ygc2hhZGVyIG5vZGVzIHRvIHJlc29sdmUgc3RhZ2VzIGZvclxuICogQHByaXZhdGVcbiAqL1xuZnVuY3Rpb24gcmVzb2x2ZVNoYWRlclN0YWdlKHNoYWRlck5vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSkge1xuICBmb3IgKGxldCBpID0gMDsgaSA8IHNoYWRlck5vZGVzLmxlbmd0aDsgaSsrKSB7XG4gICAgY29uc3Qgc2hhZGVyTm9kZSA9IHNoYWRlck5vZGVzW2ldO1xuICAgIGZvciAoY29uc3QgaW5wdXRDb25uZWN0aW9uIG9mIHNoYWRlck5vZGUuaW5wdXRDb25uZWN0aW9ucykge1xuICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbiA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgaW5wdXROb2RlID0gQWJzdHJhY3RTaGFkZXJOb2RlLmdldFNoYWRlck5vZGVCeVVpZChpbnB1dENvbm5lY3Rpb24uc2hhZGVyTm9kZVVpZCk7XG4gICAgICBpZiAoaW5wdXROb2RlLmdldFNoYWRlclN0YWdlKCkgPT09ICdWZXJ0ZXgnICYmIHNoYWRlck5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSA9PT0gJ05ldXRyYWwnKSB7XG4gICAgICAgIHNoYWRlck5vZGUuc2V0U2hhZGVyU3RhZ2UoJ1ZlcnRleCcpO1xuICAgICAgfSBlbHNlIGlmIChpbnB1dE5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSA9PT0gJ0ZyYWdtZW50Jykge1xuICAgICAgICBzaGFkZXJOb2RlLnNldFNoYWRlclN0YWdlKCdGcmFnbWVudCcpO1xuICAgICAgfVxuICAgIH1cbiAgfVxufVxuXG4vKipcbiAqIElkZW50aWZpZXMgc2hhZGVyIG5vZGVzIHRoYXQgbmVlZCB0byBwYXNzIGRhdGEgZnJvbSB2ZXJ0ZXggdG8gZnJhZ21lbnQgc3RhZ2UgKHZhcnlpbmcgdmFyaWFibGVzKS5cbiAqIFRoaXMgZnVuY3Rpb24gdHJhY2VzIHRoZSBkZXBlbmRlbmN5IGdyYXBoIHRvIGZpbmQgbm9kZXMgdGhhdCBicmlkZ2UgYmV0d2VlbiB2ZXJ0ZXggYW5kIGZyYWdtZW50XG4gKiBwcm9jZXNzaW5nLCB3aGljaCByZXF1aXJlIHNwZWNpYWwgaGFuZGxpbmcgZm9yIGludGVyLXN0YWdlIGNvbW11bmljYXRpb24uXG4gKlxuICogQHBhcmFtIG5vZGVzIC0gQXJyYXkgb2YgYWxsIHNoYWRlciBub2RlcyBpbiB0aGUgZ3JhcGhcbiAqIEBwYXJhbSBlbmROb2RlTmFtZSAtIE5hbWUgb2YgdGhlIGZpbmFsIG91dHB1dCBub2RlICh0eXBpY2FsbHkgJ291dENvbG9yJyBmb3IgZnJhZ21lbnQgb3V0cHV0KVxuICogQHJldHVybnMgQXJyYXkgb2Ygbm9kZXMgdGhhdCByZXF1aXJlIHZhcnlpbmcgdmFyaWFibGUgZGVjbGFyYXRpb25zIGZvciB2ZXJ0ZXgtdG8tZnJhZ21lbnQgZGF0YSBwYXNzaW5nXG4gKiBAcHJpdmF0ZVxuICovXG5mdW5jdGlvbiBmaWx0ZXJOb2Rlc0ZvclZhcnlpbmcobm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdLCBlbmROb2RlTmFtZTogc3RyaW5nKSB7XG4gIC8vIEZpbmQgdGhlIGVuZCBub2RlXG4gIGxldCBlbmROb2RlOiBBYnN0cmFjdFNoYWRlck5vZGUgfCB1bmRlZmluZWQ7XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgbm9kZXMubGVuZ3RoOyBpKyspIHtcbiAgICBjb25zdCBub2RlID0gbm9kZXNbaV07XG4gICAgaWYgKG5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMoZW5kTm9kZU5hbWUudG9Mb3dlckNhc2UoKSkpIHtcbiAgICAgIGVuZE5vZGUgPSBub2RlO1xuICAgICAgYnJlYWs7XG4gICAgfVxuICB9XG4gIGlmIChlbmROb2RlID09IG51bGwpIHtcbiAgICByZXR1cm4gW107XG4gIH1cblxuICBsZXQgdmFyeWluZ05vZGVzOiBBYnN0cmFjdFNoYWRlck5vZGVbXSA9IFtdO1xuICBmdW5jdGlvbiB0cmF2ZXJzZU5vZGVzQWxsKG5vZGU6IEFic3RyYWN0U2hhZGVyTm9kZSkge1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbm9kZS5pbnB1dENvbm5lY3Rpb25zLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBpbnB1dENvbm5lY3Rpb24gPSBub2RlLmlucHV0Q29ubmVjdGlvbnNbaV07XG4gICAgICBpZiAoaW5wdXRDb25uZWN0aW9uID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBpbnB1dE5vZGUgPSBBYnN0cmFjdFNoYWRlck5vZGUuZ2V0U2hhZGVyTm9kZUJ5VWlkKGlucHV0Q29ubmVjdGlvbi5zaGFkZXJOb2RlVWlkKTtcbiAgICAgIHZhcnlpbmdOb2Rlcy5wdXNoKGlucHV0Tm9kZSk7XG4gICAgICB0cmF2ZXJzZU5vZGVzQWxsKGlucHV0Tm9kZSk7XG4gICAgfVxuICB9XG5cbiAgZnVuY3Rpb24gdHJhdmVyc2VOb2Rlcyhub2RlOiBBYnN0cmFjdFNoYWRlck5vZGUpIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG5vZGUuaW5wdXRDb25uZWN0aW9ucy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgaW5wdXRDb25uZWN0aW9uID0gbm9kZS5pbnB1dENvbm5lY3Rpb25zW2ldO1xuICAgICAgaWYgKGlucHV0Q29ubmVjdGlvbiA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgaW5wdXROb2RlID0gQWJzdHJhY3RTaGFkZXJOb2RlLmdldFNoYWRlck5vZGVCeVVpZChpbnB1dENvbm5lY3Rpb24uc2hhZGVyTm9kZVVpZCk7XG4gICAgICBpZiAoaW5wdXROb2RlICE9IG51bGwgJiYgaW5wdXROb2RlLmdldFNoYWRlclN0YWdlKCkgPT09ICdWZXJ0ZXgnICYmIG5vZGUuZ2V0U2hhZGVyU3RhZ2UoKSA9PT0gJ0ZyYWdtZW50Jykge1xuICAgICAgICB2YXJ5aW5nTm9kZXMucHVzaChpbnB1dE5vZGUpO1xuICAgICAgICBpZiAobm9kZS5nZXRTaGFkZXJTdGFnZSgpID09PSAnRnJhZ21lbnQnKSB7XG4gICAgICAgICAgdmFyeWluZ05vZGVzLnVuc2hpZnQobm9kZSk7XG4gICAgICAgIH1cbiAgICAgICAgdHJhdmVyc2VOb2Rlc0FsbChpbnB1dE5vZGUpO1xuICAgICAgICAvLyBDb250aW51ZSBjaGVja2luZyBvdGhlciBpbnB1dCBjb25uZWN0aW9ucyBpbnN0ZWFkIG9mIGJyZWFraW5nXG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0cmF2ZXJzZU5vZGVzKGlucHV0Tm9kZSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgdHJhdmVyc2VOb2RlcyhlbmROb2RlKTtcblxuICAvLyBSZW1vdmUgZHVwbGljYXRlc1xuICB2YXJ5aW5nTm9kZXMgPSBbLi4ubmV3IFNldCh2YXJ5aW5nTm9kZXMpXTtcblxuICByZXR1cm4gdmFyeWluZ05vZGVzLnJldmVyc2UoKTtcbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFHQSxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLHFCQUFxQjtBQUM5QixTQUFTLGtCQUF1QztBQUNoRCxTQUFTLGNBQWM7QUFFdkIsU0FBUywwQkFBOEM7QUFDdkQsU0FBUyxvQ0FBb0M7QUFPdEMsSUFBTSxzQkFBTixNQUFNLHFCQUFvQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBYS9CLE9BQU8sdUJBQ0wsUUFDQSxhQUNBLGNBQ0Esa0JBQ0E7QUFDQSxVQUFNLGNBQWMsWUFBWSxPQUFPO0FBUXZDLFVBQU0sb0JBQW9CLEtBQUtBLEdBQW9CLFdBQVc7QUFJOUQsUUFBSSw0QkFBNEI7QUFFaEMsVUFBTSxRQUFRLGtCQUFrQixPQUFPLFlBQVk7QUFFbkQsaUNBQTZCLGlCQUFpQix1QkFBdUIsUUFBUSxLQUFLO0FBRWxGLFFBQUksYUFBYTtBQUdqQixrQkFBYyxxQkFBb0JDO0FBQUEsTUFDaEM7QUFBQTtBQUFBLE1BRUEsa0JBQWtCLE9BQU8sYUFBYSxPQUFPLFVBQVEsS0FBSyxlQUFlLE1BQU0sVUFBVSxDQUFDO0FBQUEsTUFDMUYsV0FBVztBQUFBLElBQ2I7QUFHQSxRQUFJO0FBQ0Ysb0JBQWMscUJBQW9CQyxHQUEyQixRQUFRLE9BQU8sTUFBTSxnQkFBZ0I7QUFBQSxJQUNwRyxTQUFTLEdBQUc7QUFDVixhQUFPLFFBQVEsTUFBTSxDQUFXO0FBQ2hDLGFBQU87QUFBQSxJQUNUO0FBRUEsVUFBTSxTQUFTLDRCQUE0QjtBQUUzQyxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLE9BQU8sc0JBQ0wsUUFDQSxZQUNBLGtCQUNBLGVBQ0E7QUFDQSxVQUFNLGNBQWMsV0FBVyxPQUFPO0FBUXRDLFVBQU0sb0JBQW9CLEtBQUtGLEdBQW9CLFdBQVc7QUFHOUQsUUFBSSwyQkFBMkIsaUJBQWlCLHNCQUFzQixRQUFRLGlCQUFpQjtBQUMvRixRQUFJLGFBQWE7QUFHakIsa0JBQWMscUJBQW9CQztBQUFBLE1BQ2hDO0FBQUEsTUFDQSxrQkFBa0IsT0FBTyxVQUFRLEtBQUssZUFBZSxNQUFNLFFBQVE7QUFBQSxNQUNuRSxXQUFXO0FBQUEsTUFDWCxJQUFJLElBQUksaUJBQWlCLCtCQUErQixDQUFDO0FBQUEsSUFDM0Q7QUFLQSxRQUFJO0FBQ0osUUFBSSxpQkFBaUIscUJBQXFCLGlCQUFpQixRQUFRLGNBQWMsT0FBTyxHQUFHO0FBQ3pGLFlBQU0saUJBQWlCLGlCQUFpQiw2QkFBNkI7QUFDckUsd0JBQWtCLENBQUM7QUFDbkIsWUFBTSxrQkFBa0IsTUFBTSxLQUFLLGNBQWMsS0FBSyxDQUFDLEVBQUUsS0FBSyxDQUFDLEdBQUcsTUFBTSxJQUFJLENBQUM7QUFDN0UsaUJBQVcsWUFBWSxpQkFBaUI7QUFDdEMsY0FBTSxlQUFlLGNBQWMsSUFBSSxRQUFRO0FBQy9DLGNBQU0scUJBQXFCLEtBQUtELEdBQW9CLFlBQVk7QUFDaEUsY0FBTSxFQUFFLGVBQWUsZ0JBQWdCLG9CQUFvQixJQUFJLEtBQUtHO0FBQUEsVUFDbEU7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFVBQ0E7QUFBQSxRQUNGO0FBQ0EsY0FBTSxPQUNKLHNCQUNBLEtBQUtDLEdBQXFCLFFBQVEsb0JBQW9CLGVBQWUsZ0JBQWdCLEtBQUs7QUFDNUYsd0JBQWdCLEtBQUssRUFBRSxVQUFVLGNBQWMsR0FBRyxjQUFjLElBQUksUUFBUSxJQUFJLEtBQUssQ0FBQztBQUFBLE1BQ3hGO0FBQUEsSUFDRjtBQUdBLFFBQUk7QUFDRixvQkFBYyxxQkFBb0JGO0FBQUEsUUFDaEM7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsTUFDRjtBQUFBLElBQ0YsU0FBUyxHQUFHO0FBQ1YsYUFBTyxRQUFRLE1BQU0sQ0FBVztBQUNoQyxhQUFPO0FBQUEsSUFDVDtBQUVBLFVBQU0sU0FBUywyQkFBMkI7QUFFMUMsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFVQSxPQUFlRyxHQUNiLE1BQ0EsZUFDbUM7QUExS3ZDO0FBMktJLFVBQU0sU0FBUyxvQkFBSSxJQUFrQztBQUNyRCxVQUFNLFdBQVcsb0JBQUksSUFBc0I7QUFDM0MsZUFBVyxjQUFjLEtBQUssYUFBYTtBQUN6QyxZQUFNLE9BQU8sU0FBUyxJQUFJLFdBQVcsR0FBRyxFQUFFO0FBQzFDLFVBQUksUUFBUSxNQUFNO0FBQ2hCLGlCQUFTLElBQUksV0FBVyxHQUFHLElBQUksQ0FBQyxXQUFXLEtBQUssRUFBRSxDQUFDO0FBQUEsTUFDckQsT0FBTztBQUNMLGFBQUssS0FBSyxXQUFXLEtBQUssRUFBRTtBQUFBLE1BQzlCO0FBQUEsSUFDRjtBQUVBLGVBQVcsUUFBUSxLQUFLLE9BQU87QUFDN0IsVUFBSSxLQUFLLFNBQVMsbUJBQW1CO0FBQ25DO0FBQUEsTUFDRjtBQUNBLFlBQU0sY0FBYyxjQUFjLEtBQUssS0FBSyxFQUFFO0FBQzlDLFlBQU0sV0FBVyxlQUFlLE9BQU8sT0FBTyxTQUFTLFlBQVksQ0FBQyxHQUFHLEVBQUUsSUFBSTtBQUM3RSxZQUFNLFNBQVEsWUFBTyxJQUFJLFFBQVEsTUFBbkIsWUFBd0IsQ0FBQztBQUN2QyxZQUFNLFlBQVksSUFBSSxJQUFZLE1BQU0sSUFBSSxlQUFhLFVBQVUsYUFBYSxDQUFDO0FBQ2pGLFlBQU0sVUFBVSxvQkFBSSxJQUFZO0FBQ2hDLFlBQU0sUUFBUSxDQUFDLEtBQUssRUFBRTtBQUN0QixhQUFPLE1BQU0sU0FBUyxHQUFHO0FBQ3ZCLGNBQU0sS0FBSyxNQUFNLElBQUk7QUFDckIsWUFBSSxRQUFRLElBQUksRUFBRSxHQUFHO0FBQ25CO0FBQUEsUUFDRjtBQUNBLGdCQUFRLElBQUksRUFBRTtBQUNkLGNBQU0sV0FBVyxjQUFjLEVBQUU7QUFDakMsWUFBSSxZQUFZLFFBQVEsQ0FBQyxVQUFVLElBQUksU0FBUyxhQUFhLEdBQUc7QUFDOUQsZ0JBQU0sS0FBSyxRQUFRO0FBQ25CLG9CQUFVLElBQUksU0FBUyxhQUFhO0FBQUEsUUFDdEM7QUFDQSxtQkFBVyxXQUFVLGNBQVMsSUFBSSxFQUFFLE1BQWYsWUFBb0IsQ0FBQyxHQUFHO0FBQzNDLGdCQUFNLEtBQUssTUFBTTtBQUFBLFFBQ25CO0FBQUEsTUFDRjtBQUNBLGFBQU8sSUFBSSxVQUFVLEtBQUs7QUFBQSxJQUM1QjtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVUEsT0FBZUMsR0FBc0IsYUFBbUM7QUFDdEUsVUFBTSxrQkFBbUMsQ0FBQztBQUMxQyxhQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFlBQU0sYUFBYSxZQUFZLENBQUM7QUFDaEMsZUFBUyxJQUFJLEdBQUcsSUFBSSxXQUFXLGlCQUFpQixRQUFRLEtBQUs7QUFDM0QsY0FBTSxrQkFBa0IsV0FBVyxpQkFBaUIsQ0FBQztBQUNyRCxZQUFJLG1CQUFtQixNQUFNO0FBQzNCLGlCQUFPO0FBQUEsUUFDVDtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBWUEsT0FBZU4sR0FBb0IsYUFBbUM7QUFDcEUsVUFBTSxrQkFBd0MsQ0FBQztBQUMvQyxVQUFNLGdCQUF5QixDQUFDO0FBR2hDLFVBQU0sUUFBOEIsQ0FBQztBQUNyQyxhQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFlBQU0sYUFBYSxZQUFZLENBQUM7QUFDaEMsVUFBSSxRQUFRO0FBQ1osaUJBQVcsbUJBQW1CLFdBQVcsa0JBQWtCO0FBQ3pELFlBQUksbUJBQW1CLE1BQU07QUFDM0I7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUNBLG9CQUFjLENBQUMsSUFBSTtBQUFBLElBQ3JCO0FBR0EsVUFBTSxjQUFzQyxDQUFDO0FBQzdDLGFBQVMsSUFBSSxHQUFHLElBQUksWUFBWSxRQUFRLEtBQUs7QUFDM0MsWUFBTSxhQUFhLFlBQVksQ0FBQztBQUNoQyxpQkFBVyxtQkFBbUIsV0FBVyxrQkFBa0I7QUFDekQsWUFBSSxtQkFBbUIsTUFBTTtBQUMzQjtBQUFBLFFBQ0Y7QUFDQSxjQUFNLFlBQVksbUJBQW1CLG1CQUFtQixnQkFBZ0IsYUFBYTtBQUNyRixjQUFNLGVBQWUsWUFBWSxRQUFRLFNBQVM7QUFDbEQsWUFBSSxZQUFZLFlBQVksS0FBSyxNQUFNO0FBQ3JDLHNCQUFZLFlBQVksSUFBSSxDQUFDO0FBQUEsUUFDL0I7QUFDQSxvQkFBWSxZQUFZLEVBQUUsS0FBSyxVQUFVO0FBQUEsTUFDM0M7QUFBQSxJQUNGO0FBQ0EsYUFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLFFBQVEsS0FBSztBQUMzQyxVQUFJLFlBQVksQ0FBQyxLQUFLLE1BQU07QUFDMUIsb0JBQVksQ0FBQyxJQUFJLENBQUM7QUFBQSxNQUNwQjtBQUFBLElBQ0Y7QUFHQSxhQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFVBQUksY0FBYyxDQUFDLE1BQU0sR0FBRztBQUMxQixjQUFNLEtBQUssWUFBWSxDQUFDLENBQUM7QUFBQSxNQUMzQjtBQUFBLElBQ0Y7QUFHQSxXQUFPLE1BQU0sU0FBUyxHQUFHO0FBQ3ZCLFlBQU0sTUFBTSxNQUFNLE1BQU07QUFDeEIsc0JBQWdCLEtBQUssR0FBRztBQUN4QixZQUFNLFNBQVMsWUFBWSxRQUFRLEdBQUc7QUFDdEMsaUJBQVcsY0FBYyxZQUFZLE1BQU0sR0FBRztBQUM1QyxzQkFBYyxZQUFZLFFBQVEsVUFBVSxDQUFDO0FBQzdDLFlBQUksY0FBYyxZQUFZLFFBQVEsVUFBVSxDQUFDLE1BQU0sR0FBRztBQUN4RCxnQkFBTSxLQUFLLFVBQVU7QUFBQSxRQUN2QjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBRUEsUUFBSSxnQkFBZ0IsV0FBVyxZQUFZLFFBQVE7QUFDakQsYUFBTyxRQUFRLE1BQU0saUJBQWlCO0FBQUEsSUFDeEM7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWFBLE9BQWVDLEdBQ2IsUUFDQSxhQUNBLFlBQ0EsNkJBQ0E7QUFDQSxRQUFJLGFBQWE7QUFDakIsVUFBTSx1QkFBaUMsQ0FBQztBQUN4QyxhQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFlBQU0sZUFBZSxZQUFZLENBQUM7QUFDbEMsVUFBSSxxQkFBcUIsUUFBUSxhQUFhLGtCQUFrQixNQUFNLElBQUk7QUFDeEU7QUFBQSxNQUNGO0FBQ0EsMkJBQXFCLEtBQUssYUFBYSxrQkFBa0I7QUFHekQsVUFBSSwyRUFBNkIsSUFBSSxhQUFhLHFCQUFxQjtBQUNyRTtBQUFBLE1BQ0Y7QUFDQSxvQkFBYyxhQUFhLGNBQWMsUUFBUSxVQUFVO0FBQUEsSUFDN0Q7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxPQUFlTSxHQUNiLFFBQ0EsYUFDQSxlQUNRO0FBQ1IsUUFBSSxhQUFhO0FBQ2pCLFVBQU0sa0JBQStCLG9CQUFJLElBQUk7QUFFN0MsUUFBSSxPQUFPLFlBQVkseUJBQXlCLGNBQWMsUUFBUTtBQUNwRSxlQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLGNBQU0sYUFBYSxZQUFZLENBQUM7QUFDaEMsaUJBQVMsSUFBSSxHQUFHLElBQUksV0FBVyxpQkFBaUIsUUFBUSxLQUFLO0FBQzNELGdCQUFNLGtCQUFrQixXQUFXLGlCQUFpQixDQUFDO0FBQ3JELGNBQUksbUJBQW1CLE1BQU07QUFDM0I7QUFBQSxVQUNGO0FBQ0EsZ0JBQU0sUUFBUSxXQUFXLFVBQVUsRUFBRSxDQUFDO0FBQ3RDLGdCQUFNLFlBQVksbUJBQW1CLG1CQUFtQixnQkFBZ0IsYUFBYTtBQUNyRixjQUFJLFVBQVUsZUFBZSxNQUFNLFlBQVksV0FBVyxlQUFlLE1BQU0sWUFBWTtBQUN6RixrQkFBTSxjQUFjLEtBQUssVUFBVSxrQkFBa0IsSUFBSSxVQUFVLGFBQWEsSUFBSSxnQkFBZ0IsZ0JBQWdCO0FBQ3BILGdCQUFJLGdCQUFnQixJQUFJLFdBQVcsR0FBRztBQUNwQztBQUFBLFlBQ0Y7QUFDQSw0QkFBZ0IsSUFBSSxXQUFXO0FBQy9CLGtCQUFNLE9BQU8sTUFBTSxnQkFBZ0IsV0FBVyxNQUFNLGFBQWE7QUFFakUsa0JBQU0sWUFDSixNQUFNLGNBQWMsVUFBVSxLQUM5QixNQUFNLGNBQWMsa0JBQWtCLEtBQ3RDLE1BQU0sa0JBQWtCLGNBQWM7QUFDeEMsa0JBQU0sZUFBZSxZQUFZLFVBQVU7QUFDM0MsMEJBQWMsR0FBRyxZQUFZLEdBQUcsZ0JBQWdCLFFBQVEsSUFBSSxJQUFJLElBQUksSUFBSSxXQUFXO0FBQUE7QUFBQSxVQUNyRjtBQUFBLFFBQ0Y7QUFBQSxNQUNGO0FBQUEsSUFDRjtBQUVBLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLE9BQWVKLEdBQ2IsUUFDQSxhQUNBLGVBQ0Esa0JBS0E7QUFDQSxVQUFNLGdCQUFzQyxDQUFDO0FBQzdDLFVBQU0saUJBQXVDLENBQUM7QUFDOUMsUUFBSSxzQkFBc0I7QUFFMUIsVUFBTSxpQkFBOEIsb0JBQUksSUFBSTtBQUM1QyxVQUFNLGtCQUErQixvQkFBSSxJQUFJO0FBRTdDLFVBQU0seUJBQThDLG9CQUFJLElBQUk7QUFHNUQsYUFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLFFBQVEsS0FBSztBQUMzQyxvQkFBYyxDQUFDLElBQUksQ0FBQztBQUNwQixxQkFBZSxDQUFDLElBQUksQ0FBQztBQUFBLElBQ3ZCO0FBS0EsYUFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLFFBQVEsS0FBSztBQUMzQyxXQUFLSyxHQUF3QixHQUFHLGFBQWEsZ0JBQWdCLGlCQUFpQixzQkFBc0I7QUFBQSxJQUN0RztBQUdBLGFBQVMsSUFBSSxHQUFHLElBQUksWUFBWSxRQUFRLEtBQUs7QUFDM0MsNkJBQXVCLEtBQUtDO0FBQUEsUUFDMUI7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBRUEsV0FBTyxFQUFFLGVBQWUsZ0JBQWdCLG9CQUFvQjtBQUFBLEVBQzlEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLE9BQWVBLEdBQ2IsUUFDQSxXQUNBLGFBQ0EsZUFDQSxnQkFDQSxnQkFDQSx3QkFDQSxlQUNBLGtCQUNRO0FBQ1IsVUFBTSxhQUFhLFlBQVksU0FBUztBQUV4QyxRQUFJLGNBQWMsU0FBUyxLQUFLLE1BQU07QUFDcEMsb0JBQWMsU0FBUyxJQUFJLENBQUM7QUFBQSxJQUM5QjtBQUNBLFFBQUksWUFBWSxLQUFLLEtBQUssZUFBZSxZQUFZLENBQUMsS0FBSyxNQUFNO0FBQy9ELHFCQUFlLFlBQVksQ0FBQyxJQUFJLENBQUM7QUFBQSxJQUNuQztBQUVBLFVBQU0sbUJBQW1CLFdBQVc7QUFDcEMsUUFBSSxhQUFhO0FBRWpCLGFBQVMsSUFBSSxHQUFHLElBQUksV0FBVyxVQUFVLEVBQUUsUUFBUSxLQUFLO0FBQ3RELFlBQU0sa0JBQWtCLGlCQUFpQixDQUFDO0FBQzFDLFVBQUksbUJBQW1CLE1BQU07QUFDM0IsY0FBTSxlQUFlLEtBQUtDLEdBQXVCLFFBQVEsWUFBWSxDQUFDO0FBQ3RFLFlBQUksY0FBYztBQUNoQix3QkFBYyxTQUFTLEVBQUUsS0FBSyxZQUFZO0FBQUEsUUFDNUM7QUFDQTtBQUFBLE1BQ0Y7QUFFQSxZQUFNLEVBQUUsU0FBUyxPQUFPLElBQUksS0FBS0M7QUFBQSxRQUMvQjtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsUUFDQTtBQUFBLFFBQ0E7QUFBQSxRQUNBO0FBQUEsTUFDRjtBQUdBLFlBQU0sWUFBWSxHQUFHLGdCQUFnQixhQUFhLElBQUksZ0JBQWdCLGdCQUFnQjtBQUN0RixZQUFNLGVBQWUsdUJBQXVCLElBQUksU0FBUztBQUt6RCxZQUFNLFlBQVksbUJBQW1CLGFBQWEsZ0JBQWdCLGFBQWE7QUFDL0UsWUFBTSw0QkFDSixDQUFDLGlCQUFpQixVQUFVLGVBQWUsTUFBTSxZQUFZLFdBQVcsZUFBZSxNQUFNO0FBQy9GLFlBQU0sY0FBYyw0QkFBNEIsVUFBVSxnQkFBZ0I7QUFJMUUsVUFBSSxnQkFBZ0IsU0FBUztBQUMzQixzQkFBYztBQUFBLE1BQ2hCO0FBQ0Esb0JBQWMsU0FBUyxFQUFFLEtBQUssV0FBVztBQUFBLElBQzNDO0FBRUEsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUMsR0FBdUIsY0FBOEU7QUFHbEgsUUFBSSxPQUFPLGlCQUFpQixZQUFZLGlCQUFpQixNQUFNO0FBQzdELGFBQU87QUFBQSxJQUNUO0FBRUEsUUFBSSxRQUFRLGdCQUFnQixZQUFZLE9BQVEsYUFBNEIsRUFBRSxHQUFHO0FBQy9FLGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPQSxPQUFlQyxHQUFnQixpQkFBMEQ7QUFFdkYsVUFBTSxVQUFVLGdCQUFnQixXQUFXLGNBQWMsT0FBTztBQUNoRSxRQUFJLFFBQVEsV0FBVyxTQUFTLEdBQUc7QUFDakMsYUFBTyxRQUFRLFFBQVEsV0FBVyxFQUFFO0FBQUEsSUFDdEM7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxPQUFlQyxHQUNiLGlCQUNBLGNBQ0EsVUFDUTtBQXhpQlo7QUEwaUJJLFVBQU0sY0FBYSxVQUFLRCxHQUFnQixlQUFlLE1BQXBDLFlBQXlDO0FBRzVELFVBQU0sZUFBeUIsQ0FBQztBQUNoQyxlQUFXLENBQUMsTUFBTSxLQUFLLEtBQUssT0FBTyxRQUFRLFlBQVksR0FBRztBQUN4RCxVQUFJLFVBQVU7QUFDWixxQkFBYSxLQUFLLE1BQU0sY0FBYztBQUFBLE1BQ3hDLE9BQU87QUFDTCxxQkFBYSxLQUFLLE1BQU0sY0FBYztBQUFBLE1BQ3hDO0FBQUEsSUFDRjtBQUdBLFdBQU8sR0FBRyxVQUFVLElBQUksYUFBYSxLQUFLLElBQUksQ0FBQztBQUFBLEVBQ2pEO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxPQUFlSCxHQUF1QixRQUFnQixZQUFnQyxZQUE0QjtBQUNoSCxVQUFNLGNBQWMsV0FBVyxVQUFVLEVBQUUsVUFBVTtBQUNyRCxVQUFNLFdBQVcsT0FBTyxZQUFZLHlCQUF5QixjQUFjO0FBQzNFLFVBQU0sU0FBUyxZQUFZLGtCQUFrQixjQUFjO0FBQzNELFVBQU0sUUFDSixZQUFZLGtCQUFrQixjQUFjLE9BQU8sWUFBWSxrQkFBa0IsY0FBYztBQUdqRyxRQUFJLFlBQVksZ0JBQWdCLE1BQU07QUFFcEMsVUFBSSxLQUFLRSxHQUF1QixZQUFZLFlBQVksR0FBRztBQUN6RCxlQUFPLEtBQUtFLEdBQThCLFlBQVksaUJBQWlCLFlBQVksY0FBYyxRQUFRO0FBQUEsTUFDM0c7QUFHQSxZQUFNLGlCQUFpQixZQUFZO0FBQ25DLFVBQUksUUFBUTtBQUNWLGVBQU8sZUFBZSxHQUFHLENBQUMsSUFBSSxNQUFNLFNBQVM7QUFBQSxNQUMvQztBQUNBLFVBQUksWUFBWSxrQkFBa0IsY0FBYyxhQUFhO0FBQzNELGVBQU8sV0FBVyxlQUFlLGdCQUFnQixlQUFlO0FBQUEsTUFDbEU7QUFDQSxVQUFJLE9BQU87QUFDVCxlQUFPLFdBQVcsZUFBZSxlQUFlLGVBQWU7QUFBQSxNQUNqRTtBQUNBLGFBQU8sV0FBVyxlQUFlLGlCQUFpQixlQUFlO0FBQUEsSUFDbkU7QUFHQSxXQUFPLFdBQ0gsWUFBWSxnQkFBZ0Isb0JBQW9CLFlBQVksYUFBYSxJQUN6RSxZQUFZLGdCQUFnQixvQkFBb0IsWUFBWSxhQUFhO0FBQUEsRUFDL0U7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUgsR0FDYixRQUNBLGlCQUNBLFlBQ0EsZUFDQSxnQkFDQSxrQkFDcUM7QUFDckMsVUFBTSxZQUFZLG1CQUFtQixhQUFhLGdCQUFnQixhQUFhO0FBQy9FLFVBQU0scUJBQXFCLFVBQVUsVUFBVSxnQkFBZ0IsZ0JBQWdCO0FBQy9FLFVBQU0sb0JBQW9CLFdBQVcsU0FBUyxnQkFBZ0IsZUFBZTtBQUM3RSxVQUFNLFVBQVUsR0FBRyxtQkFBb0IsSUFBSSxJQUFJLGdCQUFnQixhQUFhLE9BQU8sV0FBVyxhQUFhO0FBRTNHLFFBQUksU0FBUztBQUliLFVBQU0sNEJBQ0osQ0FBQyxpQkFBaUIsVUFBVSxlQUFlLE1BQU0sWUFBWSxXQUFXLGVBQWUsTUFBTTtBQUMvRixVQUFNLGVBQWUsR0FBRyxVQUFVLGFBQWEsSUFBSSxnQkFBZ0IsZ0JBQWdCO0FBQ25GLFVBQU0sV0FBVyw0QkFDYixHQUFHLFlBQVksZUFBZSxXQUFXLGFBQWEsS0FDdEQ7QUFFSixRQUFJLENBQUMsZUFBZSxJQUFJLFFBQVEsR0FBRztBQUNqQyxlQUFTLGlCQUFpQix1QkFBdUIsUUFBUSxTQUFTLGlCQUFrQjtBQUNwRixVQUFJLDJCQUEyQjtBQUM3QixpQkFBUyxpQkFBaUI7QUFBQSxVQUN4QjtBQUFBLFVBQ0E7QUFBQSxVQUNBO0FBQUEsVUFDQTtBQUFBLFVBQ0EsZ0JBQWdCO0FBQUEsUUFDbEI7QUFBQSxNQUNGO0FBQ0EscUJBQWUsSUFBSSxRQUFRO0FBQUEsSUFDN0I7QUFFQSxXQUFPLEVBQUUsU0FBUyxPQUFPO0FBQUEsRUFDM0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZUgsR0FDYixXQUNBLGFBQ0EsZ0JBQ0EsaUJBQ0Esd0JBQ007QUFDTixVQUFNLGlCQUFpQixZQUFZLFlBQVksQ0FBQztBQUNoRCxRQUFJLENBQUMsZUFBZ0I7QUFLckIsYUFBUyxJQUFJLEdBQUcsSUFBSSxZQUFZLFFBQVEsS0FBSztBQUMzQyxZQUFNLG1CQUFtQixZQUFZLENBQUM7QUFDdEMsWUFBTSw2QkFBNkIsaUJBQWlCO0FBRXBELGVBQVMsSUFBSSxHQUFHLElBQUksMkJBQTJCLFFBQVEsS0FBSztBQUMxRCxjQUFNLGtCQUFrQiwyQkFBMkIsQ0FBQztBQUNwRCxZQUFJLG1CQUFtQixRQUFRLGVBQWUsa0JBQWtCLGdCQUFnQixlQUFlO0FBQzdGO0FBQUEsUUFDRjtBQUVBLGNBQU0sWUFBWSxHQUFHLGdCQUFnQixhQUFhLElBQUksZ0JBQWdCLGdCQUFnQjtBQUN0RixZQUFJLENBQUMsZ0JBQWdCLElBQUksU0FBUyxHQUFHO0FBQ25DLGdCQUFNLFlBQVksbUJBQW1CLGFBQWEsZ0JBQWdCLGFBQWE7QUFDL0UsZ0JBQU0scUJBQXFCLFVBQVUsVUFBVSxnQkFBZ0IsZ0JBQWdCO0FBQy9FLGdCQUFNLFVBQVUsR0FBRyxtQkFBb0IsSUFBSSxJQUFJLGdCQUFnQixhQUFhLE9BQzFFLGlCQUFpQixhQUNuQjtBQUVBLGNBQUksWUFBWSxLQUFLLEdBQUc7QUFDdEIsMkJBQWUsWUFBWSxDQUFDLEVBQUUsS0FBSyxPQUFPO0FBQUEsVUFDNUM7QUFFQSxpQ0FBdUIsSUFBSSxXQUFXLE9BQU87QUFDN0MsMEJBQWdCLElBQUksU0FBUztBQUFBLFFBQy9CO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU1BLE9BQWVKLEdBQ2IsUUFDQSxhQUNBLGVBQ0EsZ0JBQ0EsZUFDUTtBQUNSLFFBQUksYUFBYTtBQUNqQixRQUFJLGtCQUFrQjtBQUV0QixhQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFlBQU0sYUFBYSxZQUFZLENBQUM7QUFHaEMsVUFDRyxpQkFBaUIsV0FBVyxlQUFlLE1BQU0sY0FDakQsQ0FBQyxpQkFBaUIsV0FBVyxlQUFlLE1BQU0sVUFDbkQ7QUFDQTtBQUFBLE1BQ0Y7QUFHQSxVQUFJLGNBQWMsQ0FBQyxLQUFLLE1BQU07QUFDNUIsc0JBQWMsQ0FBQyxJQUFJLENBQUM7QUFBQSxNQUN0QjtBQUNBLFVBQUksZUFBZSxDQUFDLEtBQUssTUFBTTtBQUM3Qix1QkFBZSxDQUFDLElBQUksQ0FBQztBQUFBLE1BQ3ZCO0FBSUEsWUFBTSxVQUFVLFdBQVcsV0FBVztBQUl0QyxVQUFJLFFBQVEsU0FBUyxHQUFHO0FBRXRCLGNBQU0sc0JBQTJDLG9CQUFJLElBQUk7QUFDekQsY0FBTSxpQkFBaUIsSUFBSSxXQUFXLGFBQWE7QUFDbkQsbUJBQVcsV0FBVyxlQUFlLENBQUMsR0FBRztBQUV2QyxnQkFBTSxhQUFhLFFBQVEsUUFBUSxjQUFjO0FBQ2pELGNBQUksZUFBZSxJQUFJO0FBQ3JCLGtCQUFNLGFBQWEsUUFBUSxVQUFVLEdBQUcsVUFBVTtBQUNsRCxnQ0FBb0IsSUFBSSxZQUFZLE9BQU87QUFBQSxVQUM3QztBQUFBLFFBQ0Y7QUFHQSxjQUFNLHdCQUFrQyxDQUFDO0FBQ3pDLGNBQU0sV0FBVyxPQUFPLFlBQVkseUJBQXlCLGNBQWM7QUFDM0UsaUJBQVMsSUFBSSxHQUFHLElBQUksUUFBUSxRQUFRLEtBQUs7QUFDdkMsZ0JBQU0sU0FBUyxRQUFRLENBQUM7QUFDeEIsZ0JBQU0sa0JBQWtCLG9CQUFvQixJQUFJLE9BQU8sSUFBSTtBQUMzRCxjQUFJLGlCQUFpQjtBQUNuQixrQ0FBc0IsS0FBSyxlQUFlO0FBQUEsVUFDNUMsT0FBTztBQUVMLGtCQUFNLE9BQU8sV0FDVCxPQUFPLGdCQUFnQixXQUFXLE9BQU8sYUFBYSxJQUN0RCxPQUFPLGdCQUFnQixXQUFXLE9BQU8sYUFBYTtBQUMxRCxrQkFBTSxlQUFlLFFBQVEsS0FBSyxRQUFRLFNBQVMsRUFBRSxDQUFDLElBQUksaUJBQWlCO0FBRzNFLGdCQUFJLFVBQVU7QUFDWiw0QkFBYyxPQUFPLFlBQVksS0FBSyxJQUFJO0FBQUE7QUFBQSxZQUM1QyxPQUFPO0FBQ0wsNEJBQWMsR0FBRyxJQUFJLElBQUksWUFBWTtBQUFBO0FBQUEsWUFDdkM7QUFDQSxrQ0FBc0IsS0FBSyxZQUFZO0FBQUEsVUFDekM7QUFBQSxRQUNGO0FBQ0EsdUJBQWUsQ0FBQyxJQUFJO0FBQUEsTUFDdEI7QUFFQSxZQUFNLGVBQWUsV0FBVyxnQ0FBZ0MsTUFBTTtBQUN0RSxvQkFBYyxXQUFXLGtCQUFrQixRQUFRLEdBQUcsWUFBWSxjQUFjLGVBQWUsY0FBYztBQUFBLElBQy9HO0FBRUEsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsT0FBZVcsR0FDYixRQUNBLGFBQ0EsZ0JBQ0EsZ0JBQ1E7QUFDUixRQUFJLGFBQWE7QUFDakIsVUFBTSxtQkFBZ0Msb0JBQUksSUFBSTtBQUU5QyxhQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFlBQU0sYUFBYSxZQUFZLENBQUM7QUFFaEMsZUFBUyxJQUFJLEdBQUcsSUFBSSxXQUFXLGlCQUFpQixRQUFRLEtBQUs7QUFDM0QsY0FBTSxrQkFBa0IsV0FBVyxpQkFBaUIsQ0FBQztBQUNyRCxZQUFJLG1CQUFtQixNQUFNO0FBQzNCO0FBQUEsUUFDRjtBQUVBLGNBQU0sWUFBWSxtQkFBbUIsbUJBQW1CLGdCQUFnQixhQUFhO0FBQ3JGLFlBQUksVUFBVSxlQUFlLE1BQU0sWUFBWSxXQUFXLGVBQWUsTUFBTSxZQUFZO0FBQ3pGLGdCQUFNLGNBQWMsS0FBSyxVQUFVLGtCQUFrQixJQUFJLFVBQVUsYUFBYSxJQUFJLGdCQUFnQixnQkFBZ0I7QUFDcEgsY0FBSSxpQkFBaUIsSUFBSSxXQUFXLEdBQUc7QUFDckM7QUFBQSxVQUNGO0FBQ0EsMkJBQWlCLElBQUksV0FBVztBQUdoQyxnQkFBTSxpQkFBaUIsWUFBWSxRQUFRLFNBQVM7QUFDcEQsY0FBSSxrQkFBa0IsS0FBSyxlQUFlLGNBQWMsR0FBRztBQUd6RCxrQkFBTSxtQkFBbUIsR0FBRyxnQkFBZ0IsZ0JBQWdCLElBQUksVUFBVSxhQUFhO0FBQ3ZGLGdCQUFJO0FBQ0osdUJBQVcsV0FBVyxlQUFlLGNBQWMsR0FBRztBQUNwRCxrQkFBSSxRQUFRLFdBQVcsZ0JBQWdCLEdBQUc7QUFDeEMsZ0NBQWdCO0FBQ2hCO0FBQUEsY0FDRjtBQUFBLFlBQ0Y7QUFDQSxnQkFBSSxlQUFlO0FBQ2pCLGtCQUFJLE9BQU8sWUFBWSx5QkFBeUIsY0FBYyxRQUFRO0FBQ3BFLDhCQUFjLFVBQVUsVUFBVSxrQkFBa0IsSUFBSSxVQUFVLGFBQWEsSUFBSSxnQkFBZ0IsZ0JBQWdCLE1BQU0sYUFBYTtBQUFBO0FBQUEsY0FDeEksT0FBTztBQUNMLDhCQUFjLEdBQUcsV0FBVyxNQUFNLGFBQWE7QUFBQTtBQUFBLGNBQ2pEO0FBQUEsWUFDRjtBQUFBLFVBQ0Y7QUFBQSxRQUNGO0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQW1CQSxPQUFlYixHQUNiLFFBQ0EsYUFDQSxlQUNBLGtCQUNBLGlCQUNBO0FBQ0EsUUFBSSxhQUFhO0FBR2pCLGtCQUFjLEtBQUtLLEdBQXlCLFFBQVEsYUFBYSxhQUFhO0FBRTlFLGtCQUFjLGlCQUFpQixhQUFhLFFBQVEsYUFBYTtBQUdqRSxVQUFNLEVBQUUsZUFBZSxnQkFBZ0Isb0JBQW9CLElBQUksS0FBS0o7QUFBQSxNQUNsRTtBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLElBQ0Y7QUFDQSxrQkFBYztBQUdkLGtCQUFjLEtBQUtDLEdBQXFCLFFBQVEsYUFBYSxlQUFlLGdCQUFnQixhQUFhO0FBR3pHLFFBQUksZUFBZTtBQUNqQixvQkFBYyxLQUFLVyxHQUFnQyxRQUFRLGFBQWEsZUFBZSxjQUFjO0FBQUEsSUFDdkc7QUFFQSxrQkFBYyxpQkFBaUIsV0FBVyxRQUFRLGVBQWUsZUFBZTtBQUVoRixXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQXNCQSxPQUFjLDJCQUNaLFFBQ0EsTUFDQSxrQkFDQSxvQkFBOEIsQ0FBQyxZQUFZLHNCQUFzQixlQUFlLFlBQVksaUJBQWlCLEdBT2pHO0FBQ1osVUFBTSxFQUFFLGVBQWUsYUFBYSxJQUFJLDZCQUE2QixJQUFJO0FBQ3pFLFVBQU0sbUJBQW1CLE9BQU8sT0FBTyxhQUFhO0FBQ3BELFVBQU0sUUFBUSxLQUFLZixHQUFvQixnQkFBZ0I7QUFDdkQsdUJBQW1CLEtBQUs7QUFDeEIsVUFBTSxlQUFlLHNCQUFzQixPQUFPLFVBQVU7QUFDNUQsVUFBTSx5QkFBeUIsc0JBQXNCLE9BQU8sb0JBQW9CO0FBQ2hGLFVBQU0sa0JBQWtCLENBQUMsR0FBRyxvQkFBSSxJQUFJLENBQUMsR0FBRyxjQUFjLEdBQUcsc0JBQXNCLENBQUMsQ0FBQztBQUVqRixVQUFNLGNBQWMsWUFBWSxPQUFPLENBQUMsYUFBYSxDQUFDO0FBR3RELFVBQU0sYUFBYSxZQUFZLE9BQU8saUJBQWlCO0FBTXZELFVBQU0sWUFBWSxxQkFBb0I7QUFBQSxNQUNwQztBQUFBLE1BQ0E7QUFBQSxNQUNBO0FBQUEsTUFDQTtBQUFBLElBQ0Y7QUFDQSxVQUFNLGdCQUFnQixLQUFLSyxHQUF1QixNQUFNLGFBQWE7QUFDckUsVUFBTSxXQUFXLHFCQUFvQixzQkFBc0IsUUFBUSxZQUFZLGtCQUFrQixhQUFhO0FBQzlHLFFBQUksYUFBYSxRQUFRLFlBQVksTUFBTTtBQUN6QztBQUFBLElBQ0Y7QUFFQSxXQUFPLEVBQUUsY0FBYyxXQUFXLGFBQWEsVUFBVSxhQUFhO0FBQUEsRUFDeEU7QUFDRjtBQVlBLFNBQVMsaUJBQWlCLE9BQTZCLGFBQXFCO0FBRTFFLFFBQU0sV0FBaUMsQ0FBQztBQUN4QyxXQUFTLElBQUksR0FBRyxJQUFJLE1BQU0sUUFBUSxLQUFLO0FBQ3JDLFVBQU0sT0FBTyxNQUFNLENBQUM7QUFDcEIsUUFBSSxLQUFLLG1CQUFtQixZQUFZLEVBQUUsU0FBUyxZQUFZLFlBQVksQ0FBQyxHQUFHO0FBQzdFLGVBQVMsS0FBSyxJQUFJO0FBQUEsSUFDcEI7QUFBQSxFQUNGO0FBRUEsTUFBSSxTQUFTLFdBQVcsR0FBRztBQUN6QixXQUFPLENBQUM7QUFBQSxFQUNWO0FBRUEsUUFBTSxnQkFBc0MsQ0FBQyxHQUFHLFFBQVE7QUFDeEQsUUFBTSxrQkFBa0IsSUFBSSxJQUFZLFNBQVMsSUFBSSxVQUFRLEtBQUssYUFBYSxDQUFDO0FBRWhGLFdBQVMsY0FBYyxNQUEwQjtBQUMvQyxhQUFTLElBQUksR0FBRyxJQUFJLEtBQUssaUJBQWlCLFFBQVEsS0FBSztBQUNyRCxZQUFNLGtCQUFrQixLQUFLLGlCQUFpQixDQUFDO0FBQy9DLFVBQUksbUJBQW1CLE1BQU07QUFDM0IsY0FBTSxZQUFZLG1CQUFtQixtQkFBbUIsZ0JBQWdCLGFBQWE7QUFDckYsWUFBSSxhQUFhLFFBQVEsQ0FBQyxnQkFBZ0IsSUFBSSxVQUFVLGFBQWEsR0FBRztBQUN0RSwwQkFBZ0IsSUFBSSxVQUFVLGFBQWE7QUFDM0Msd0JBQWMsS0FBSyxTQUFTO0FBQzVCLHdCQUFjLFNBQVM7QUFBQSxRQUN6QjtBQUFBLE1BQ0Y7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUdBLGFBQVcsV0FBVyxVQUFVO0FBQzlCLGtCQUFjLE9BQU87QUFBQSxFQUN2QjtBQUVBLFNBQU87QUFDVDtBQVlBLFNBQVMsWUFBWSxPQUE2QixjQUF3QjtBQUN4RSxNQUFJLG1CQUF5QyxDQUFDO0FBQzlDLFdBQVMsSUFBSSxHQUFHLElBQUksYUFBYSxRQUFRLEtBQUs7QUFDNUMsVUFBTSxjQUFjLGFBQWEsQ0FBQztBQUNsQyxVQUFNLGdCQUFnQixpQkFBaUIsT0FBTyxXQUFXO0FBQ3pELHVCQUFtQixpQkFBaUIsT0FBTyxhQUFhO0FBQUEsRUFDMUQ7QUFHQSxxQkFBbUIsQ0FBQyxHQUFHLElBQUksSUFBSSxnQkFBZ0IsQ0FBQztBQUVoRCxTQUFPO0FBQ1Q7QUFVQSxTQUFTLG1CQUFtQixhQUFtQztBQUM3RCxXQUFTLElBQUksR0FBRyxJQUFJLFlBQVksUUFBUSxLQUFLO0FBQzNDLFVBQU0sYUFBYSxZQUFZLENBQUM7QUFDaEMsZUFBVyxtQkFBbUIsV0FBVyxrQkFBa0I7QUFDekQsVUFBSSxtQkFBbUIsTUFBTTtBQUMzQjtBQUFBLE1BQ0Y7QUFDQSxZQUFNLFlBQVksbUJBQW1CLG1CQUFtQixnQkFBZ0IsYUFBYTtBQUNyRixVQUFJLFVBQVUsZUFBZSxNQUFNLFlBQVksV0FBVyxlQUFlLE1BQU0sV0FBVztBQUN4RixtQkFBVyxlQUFlLFFBQVE7QUFBQSxNQUNwQyxXQUFXLFVBQVUsZUFBZSxNQUFNLFlBQVk7QUFDcEQsbUJBQVcsZUFBZSxVQUFVO0FBQUEsTUFDdEM7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUNGO0FBWUEsU0FBUyxzQkFBc0IsT0FBNkIsYUFBcUI7QUFFL0UsTUFBSTtBQUNKLFdBQVMsSUFBSSxHQUFHLElBQUksTUFBTSxRQUFRLEtBQUs7QUFDckMsVUFBTSxPQUFPLE1BQU0sQ0FBQztBQUNwQixRQUFJLEtBQUssbUJBQW1CLFlBQVksRUFBRSxTQUFTLFlBQVksWUFBWSxDQUFDLEdBQUc7QUFDN0UsZ0JBQVU7QUFDVjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQ0EsTUFBSSxXQUFXLE1BQU07QUFDbkIsV0FBTyxDQUFDO0FBQUEsRUFDVjtBQUVBLE1BQUksZUFBcUMsQ0FBQztBQUMxQyxXQUFTLGlCQUFpQixNQUEwQjtBQUNsRCxhQUFTLElBQUksR0FBRyxJQUFJLEtBQUssaUJBQWlCLFFBQVEsS0FBSztBQUNyRCxZQUFNLGtCQUFrQixLQUFLLGlCQUFpQixDQUFDO0FBQy9DLFVBQUksbUJBQW1CLE1BQU07QUFDM0I7QUFBQSxNQUNGO0FBQ0EsWUFBTSxZQUFZLG1CQUFtQixtQkFBbUIsZ0JBQWdCLGFBQWE7QUFDckYsbUJBQWEsS0FBSyxTQUFTO0FBQzNCLHVCQUFpQixTQUFTO0FBQUEsSUFDNUI7QUFBQSxFQUNGO0FBRUEsV0FBUyxjQUFjLE1BQTBCO0FBQy9DLGFBQVMsSUFBSSxHQUFHLElBQUksS0FBSyxpQkFBaUIsUUFBUSxLQUFLO0FBQ3JELFlBQU0sa0JBQWtCLEtBQUssaUJBQWlCLENBQUM7QUFDL0MsVUFBSSxtQkFBbUIsTUFBTTtBQUMzQjtBQUFBLE1BQ0Y7QUFDQSxZQUFNLFlBQVksbUJBQW1CLG1CQUFtQixnQkFBZ0IsYUFBYTtBQUNyRixVQUFJLGFBQWEsUUFBUSxVQUFVLGVBQWUsTUFBTSxZQUFZLEtBQUssZUFBZSxNQUFNLFlBQVk7QUFDeEcscUJBQWEsS0FBSyxTQUFTO0FBQzNCLFlBQUksS0FBSyxlQUFlLE1BQU0sWUFBWTtBQUN4Qyx1QkFBYSxRQUFRLElBQUk7QUFBQSxRQUMzQjtBQUNBLHlCQUFpQixTQUFTO0FBQUEsTUFFNUIsT0FBTztBQUNMLHNCQUFjLFNBQVM7QUFBQSxNQUN6QjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBRUEsZ0JBQWMsT0FBTztBQUdyQixpQkFBZSxDQUFDLEdBQUcsSUFBSSxJQUFJLFlBQVksQ0FBQztBQUV4QyxTQUFPLGFBQWEsUUFBUTtBQUM5QjsiLAogICJuYW1lcyI6IFsiX19zb3J0VG9wb2xvZ2ljYWxseSIsICJfX2dldEZ1bmN0aW9uRGVmaW5pdGlvbiIsICJfX2NvbnN0cnVjdFNoYWRlcldpdGhOb2RlcyIsICJfX2NvbGxlY3RWYXJpYWJsZU5hbWVzIiwgIl9fZ2VuZXJhdGVTaGFkZXJDb2RlIiwgIl9fY29sbGVjdFNoYWRpbmdHcm91cHMiLCAiX192YWxpZGF0ZVNoYWRlck5vZGVzIiwgIl9fZGVmaW5lVmFyeWluZ1ZhcmlhYmxlcyIsICJfX2NvbGxlY3RPdXRwdXRzRm9yTm9kZSIsICJfX2NvbGxlY3RJbnB1dHNGb3JOb2RlIiwgIl9fZ2V0RGVmYXVsdElucHV0VmFsdWUiLCAiX19wcm9jZXNzSW5wdXRDb25uZWN0aW9uIiwgIl9faXNTdHJ1Y3REZWZhdWx0VmFsdWUiLCAiX19nZXRTdHJ1Y3ROYW1lIiwgIl9fZ2V0U3RydWN0RGVmYXVsdFZhbHVlU3RyaW5nIiwgIl9faGFuZGxlVmVydGV4VG9GcmFnbWVudFBhc3NpbmciXQp9Cg==
