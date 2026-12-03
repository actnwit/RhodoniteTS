import type { Index } from '../../../types/CommonTypes';
import type { ShaderNodeJson } from '../../../types/ShaderNodeJson';
import type { CommonShaderPart, ShadingSection } from '../../../webgl/shaders/CommonShaderPart';
import { ComponentType } from '../../definitions/ComponentType';
import type { CompositionTypeEnum } from '../../definitions/CompositionType';
import { ProcessApproach } from '../../definitions/ProcessApproach';
import { ShaderType, type ShaderTypeEnum } from '../../definitions/ShaderType';
import { Logger } from '../../misc/Logger';
import type { Engine } from '../../system/Engine';
import { AbstractShaderNode, type ShaderNodeUID } from './AbstractShaderNode';
import { constructShaderNodesFromJson } from './ShaderNodeFactories';
import type { SocketDefaultValue, ValueTypes } from './Socket';

/**
 * ShaderGraphResolver is a class that resolves the shader node graph and generates shader code.
 * It provides functionality to convert a graph of shader nodes into complete vertex and fragment shaders.
 */
export class ShaderGraphResolver {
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
  static createVertexShaderCode(
    engine: Engine,
    vertexNodes: AbstractShaderNode[],
    varyingNodes: AbstractShaderNode[],
    commonShaderPart: CommonShaderPart
  ) {
    const shaderNodes = vertexNodes.concat();

    // const isValid = this.__validateShaderNodes(shaderNodes);
    // if (!isValid) {
    //   return undefined;
    // }

    // Topological Sorting
    const sortedShaderNodes = this.__sortTopologically(shaderNodes);
    // const sortedVaryingNodes = this.__sortTopologically(varyingNodes);

    // Add additional functions by system
    let vertexShaderPrerequisites = '';

    const nodes = sortedShaderNodes.concat(varyingNodes);

    vertexShaderPrerequisites += commonShaderPart.getVertexPrerequisites(engine, nodes);

    let shaderBody = '';

    // function definitions
    shaderBody += ShaderGraphResolver.__getFunctionDefinition(
      engine,
      // sortedShaderNodes,
      sortedShaderNodes.concat(varyingNodes.filter(node => node.getShaderStage() !== 'Fragment')),
      ShaderType.VertexShader
    );

    // main process
    try {
      shaderBody += ShaderGraphResolver.__constructShaderWithNodes(engine, nodes, true, commonShaderPart);
    } catch (e) {
      Logger.default.error(e as string);
      return undefined;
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
  static createPixelShaderCode(
    engine: Engine,
    pixelNodes: AbstractShaderNode[],
    commonShaderPart: CommonShaderPart,
    shadingGroups?: ReadonlyMap<number, AbstractShaderNode[]>
  ) {
    const shaderNodes = pixelNodes.concat();

    // const isValid = this.__validateShaderNodes(shaderNodes);
    // if (!isValid) {
    //   return undefined;
    // }

    // Topological Sorting
    const sortedShaderNodes = this.__sortTopologically(shaderNodes);

    // Add additional functions by system
    let pixelShaderPrerequisites = commonShaderPart.getPixelPrerequisites(engine, sortedShaderNodes);
    let shaderBody = '';

    // function definitions
    shaderBody += ShaderGraphResolver.__getFunctionDefinition(
      engine,
      sortedShaderNodes.filter(node => node.getShaderStage() !== 'Vertex'),
      ShaderType.PixelShader,
      new Set(commonShaderPart.getEmbeddedShaderFunctionNames())
    );

    // Per-object shading sections (e.g. the raymarching shading graphs). Each
    // component's outShadingColor subgraph becomes its own function, emitted
    // before the fragment main and selected by the recorded object id.
    let shadingSections: ShadingSection[] | undefined;
    if (commonShaderPart.hasShadingSection && shadingGroups != null && shadingGroups.size > 0) {
      const functionPrefix = commonShaderPart.getShadingFunctionNamePrefix();
      shadingSections = [];
      const sortedObjectIds = Array.from(shadingGroups.keys()).sort((a, b) => a - b);
      for (const objectId of sortedObjectIds) {
        const shadingNodes = shadingGroups.get(objectId)!;
        const sortedShadingNodes = this.__sortTopologically(shadingNodes);
        const { varInputNames, varOutputNames, collectedShaderBody } = this.__collectVariableNames(
          engine,
          sortedShadingNodes,
          false,
          commonShaderPart
        );
        const body =
          collectedShaderBody +
          this.__generateShaderCode(engine, sortedShadingNodes, varInputNames, varOutputNames, false);
        shadingSections.push({ objectId, functionName: `${functionPrefix}_${objectId}`, body });
      }
    }

    // main process
    try {
      shaderBody += ShaderGraphResolver.__constructShaderWithNodes(
        engine,
        sortedShaderNodes,
        false,
        commonShaderPart,
        shadingSections
      );
    } catch (e) {
      Logger.default.error(e as string);
      return undefined;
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
  private static __collectShadingGroups(
    json: ShaderNodeJson,
    nodeInstances: Record<string, AbstractShaderNode>
  ): Map<number, AbstractShaderNode[]> {
    const groups = new Map<number, AbstractShaderNode[]>();
    const incoming = new Map<string, string[]>();
    for (const connection of json.connections) {
      const list = incoming.get(connection.to.id);
      if (list == null) {
        incoming.set(connection.to.id, [connection.from.id]);
      } else {
        list.push(connection.from.id);
      }
    }

    for (const node of json.nodes) {
      if (node.name !== 'OutShadingColor') {
        continue;
      }
      const prefixMatch = /^comp(\d+)_/.exec(node.id);
      const objectId = prefixMatch != null ? Number.parseInt(prefixMatch[1], 10) : 0;
      const group = groups.get(objectId) ?? [];
      const groupUids = new Set<number>(group.map(groupNode => groupNode.shaderNodeUid));
      const visited = new Set<string>();
      const stack = [node.id];
      while (stack.length > 0) {
        const id = stack.pop()!;
        if (visited.has(id)) {
          continue;
        }
        visited.add(id);
        const instance = nodeInstances[id];
        if (instance != null && !groupUids.has(instance.shaderNodeUid)) {
          group.push(instance);
          groupUids.add(instance.shaderNodeUid);
        }
        for (const fromId of incoming.get(id) ?? []) {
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
  private static __validateShaderNodes(shaderNodes: AbstractShaderNode[]) {
    const _shaderNodeUids: ShaderNodeUID[] = [];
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
  private static __sortTopologically(shaderNodes: AbstractShaderNode[]) {
    const sortedNodeArray: AbstractShaderNode[] = [];
    const inputNumArray: Index[] = [];

    // calculate inputNumArray
    const queue: AbstractShaderNode[] = [];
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

    // collect output nodes
    const outputNodes: AbstractShaderNode[][] = [];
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

    // collect nodes which have no input
    for (let i = 0; i < shaderNodes.length; i++) {
      if (inputNumArray[i] === 0) {
        queue.push(shaderNodes[i]);
      }
    }

    // topological sort (BFS)
    while (queue.length > 0) {
      const now = queue.shift()!;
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
      Logger.default.error('graph is cyclic');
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
  private static __getFunctionDefinition(
    engine: Engine,
    shaderNodes: AbstractShaderNode[],
    shaderType: ShaderTypeEnum,
    embeddedShaderFunctionNames?: ReadonlySet<string>
  ) {
    let shaderText = '';
    const existVertexFunctions: string[] = [];
    for (let i = 0; i < shaderNodes.length; i++) {
      const materialNode = shaderNodes[i];
      if (existVertexFunctions.indexOf(materialNode.shaderFunctionName) !== -1) {
        continue;
      }
      existVertexFunctions.push(materialNode.shaderFunctionName);
      // Functions the shader part already embeds in its prerequisites must not be
      // defined again by the graph nodes (e.g. the raymarching PBR shader).
      if (embeddedShaderFunctionNames?.has(materialNode.shaderFunctionName)) {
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
  private static __defineVaryingVariables(
    engine: Engine,
    shaderNodes: AbstractShaderNode[],
    isVertexStage: boolean
  ): string {
    let shaderBody = '';
    const definedVaryings: Set<string> = new Set();

    if (engine.engineState.currentProcessApproach !== ProcessApproach.WebGPU) {
      for (let i = 0; i < shaderNodes.length; i++) {
        const shaderNode = shaderNodes[i];
        for (let j = 0; j < shaderNode.inputConnections.length; j++) {
          const inputConnection = shaderNode.inputConnections[j];
          if (inputConnection == null) {
            continue;
          }
          const input = shaderNode.getInputs()[j];
          const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
          if (inputNode.getShaderStage() === 'Vertex' && shaderNode.getShaderStage() === 'Fragment') {
            const varyingName = `v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
            if (definedVaryings.has(varyingName)) {
              continue;
            }
            definedVaryings.add(varyingName);
            const type = input.compositionType.getGlslStr(input.componentType);
            // Integer and boolean types require flat interpolation in GLSL ES 3.0
            const needsFlat =
              input.componentType.isInteger() ||
              input.componentType.isUnsignedInteger() ||
              input.componentType === ComponentType.Bool;
            const flatModifier = needsFlat ? 'flat ' : '';
            shaderBody += `${flatModifier}${isVertexStage ? 'out' : 'in'} ${type} ${varyingName};\n`;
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
  private static __collectVariableNames(
    engine: Engine,
    shaderNodes: AbstractShaderNode[],
    isVertexStage: boolean,
    commonShaderPart: CommonShaderPart
  ): {
    varInputNames: Array<Array<string>>;
    varOutputNames: Array<Array<string>>;
    collectedShaderBody: string;
  } {
    const varInputNames: Array<Array<string>> = [];
    const varOutputNames: Array<Array<string>> = [];
    let collectedShaderBody = '';

    const existingInputs: Set<string> = new Set();
    const existingOutputs: Set<string> = new Set();
    // Key format: "${shaderNodeUid}_${outputName}" to track each output separately
    const existingOutputsVarName: Map<string, string> = new Map();

    // Pre-initialize arrays for all nodes to avoid undefined access
    for (let i = 0; i < shaderNodes.length; i++) {
      varInputNames[i] = [];
      varOutputNames[i] = [];
    }

    // First pass: collect all output variable names
    // This ensures existingOutputsVarName is fully populated before input processing
    // Fixes timing issue where a consumer node is processed before its producer
    for (let i = 0; i < shaderNodes.length; i++) {
      this.__collectOutputsForNode(i, shaderNodes, varOutputNames, existingOutputs, existingOutputsVarName);
    }

    // Second pass: process all input connections using the collected output variable names
    for (let i = 0; i < shaderNodes.length; i++) {
      collectedShaderBody += this.__collectInputsForNode(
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
  private static __collectInputsForNode(
    engine: Engine,
    nodeIndex: number,
    shaderNodes: AbstractShaderNode[],
    varInputNames: Array<Array<string>>,
    varOutputNames: Array<Array<string>>,
    existingInputs: Set<string>,
    existingOutputsVarName: Map<string, string>,
    isVertexStage: boolean,
    commonShaderPart: CommonShaderPart
  ): string {
    const shaderNode = shaderNodes[nodeIndex];

    if (varInputNames[nodeIndex] == null) {
      varInputNames[nodeIndex] = [];
    }
    if (nodeIndex - 1 >= 0 && varOutputNames[nodeIndex - 1] == null) {
      varOutputNames[nodeIndex - 1] = [];
    }

    const inputConnections = shaderNode.inputConnections;
    let shaderBody = '';

    for (let j = 0; j < shaderNode.getInputs().length; j++) {
      const inputConnection = inputConnections[j];
      if (inputConnection == null) {
        const defaultValue = this.__getDefaultInputValue(engine, shaderNode, j);
        if (defaultValue) {
          varInputNames[nodeIndex].push(defaultValue);
        }
        continue;
      }

      const { varName, rowStr } = this.__processInputConnection(
        engine,
        inputConnection,
        shaderNode,
        isVertexStage,
        existingInputs,
        commonShaderPart
      );

      // Use outputNameOfPrev to get the correct variable name for this specific output
      const outputKey = `${inputConnection.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
      const existVarName = existingOutputsVarName.get(outputKey);

      // When a Fragment-stage node consumes from a Vertex-stage node, always use the
      // current varName (which has the varying read) instead of reusing existVarName
      // (which may have been set by a Vertex-stage consumer without varying read).
      const inputNode = AbstractShaderNode._shaderNodes[inputConnection.shaderNodeUid];
      const isFragmentConsumingVertex =
        !isVertexStage && inputNode.getShaderStage() === 'Vertex' && shaderNode.getShaderStage() === 'Fragment';
      const usedVarName = isFragmentConsumingVertex ? varName : existVarName || varName;

      // Only add declaration to shaderBody if we're using varName (not an existing variable)
      // This prevents declaring unused variables when reusing an existing variable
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
  private static __isStructDefaultValue(defaultValue: SocketDefaultValue): defaultValue is Record<string, ValueTypes> {
    // ValueTypes (Vector, Scalar, Matrix) have a _v property which is a TypedArray
    // Struct default values are plain objects with string keys and ValueTypes values
    if (typeof defaultValue !== 'object' || defaultValue === null) {
      return false;
    }
    // Check if it's a ValueTypes by looking for the _v property (TypedArray)
    if ('_v' in defaultValue && ArrayBuffer.isView((defaultValue as ValueTypes)._v)) {
      return false;
    }
    return true;
  }

  /**
   * Gets the struct name from the compositionType's glslStr property.
   * If the glslStr starts with 'struct ', extracts and returns the struct name.
   * @private
   */
  private static __getStructName(compositionType: CompositionTypeEnum): string | undefined {
    // Use ComponentType.Float to get the raw glslStr (ComponentType.Unknown returns 'unknown')
    const glslStr = compositionType.getGlslStr(ComponentType.Unknown);
    if (glslStr.startsWith('struct ')) {
      return glslStr.replace('struct ', '');
    }
    return undefined;
  }

  /**
   * Generates a shader initialization string for a struct type default value.
   * @private
   */
  private static __getStructDefaultValueString(
    compositionType: CompositionTypeEnum,
    defaultValue: Record<string, ValueTypes>,
    isWebGPU: boolean
  ): string {
    // Get the struct type name from the compositionType's glslStr
    const structName = this.__getStructName(compositionType) ?? '';

    // Build the member initialization values in the order they appear in the default value object
    const memberValues: string[] = [];
    for (const [_key, value] of Object.entries(defaultValue)) {
      if (isWebGPU) {
        memberValues.push(value.wgslStrAsFloat);
      } else {
        memberValues.push(value.glslStrAsFloat);
      }
    }

    // Generate struct initialization: StructName(member1, member2, ...)
    return `${structName}(${memberValues.join(', ')})`;
  }

  /**
   * Gets default value for an input socket.
   * If the socket has a defaultValue defined, it will be used.
   * Otherwise, a zero value based on the socket's compositionType and componentType will be generated.
   * @private
   */
  private static __getDefaultInputValue(engine: Engine, shaderNode: AbstractShaderNode, inputIndex: number): string {
    const inputSocket = shaderNode.getInputs()[inputIndex];
    const isWebGPU = engine.engineState.currentProcessApproach === ProcessApproach.WebGPU;
    const isBool = inputSocket.componentType === ComponentType.Bool;
    const isInt =
      inputSocket.componentType === ComponentType.Int || inputSocket.componentType === ComponentType.UnsignedInt;

    // If defaultValue is set, use it
    if (inputSocket.defaultValue != null) {
      // Check if defaultValue is a struct type (Record<string, ValueTypes>)
      if (this.__isStructDefaultValue(inputSocket.defaultValue)) {
        return this.__getStructDefaultValueString(inputSocket.compositionType, inputSocket.defaultValue, isWebGPU);
      }

      // Handle primitive ValueTypes
      const primitiveValue = inputSocket.defaultValue as ValueTypes;
      if (isBool) {
        return primitiveValue._v[0] > 0.5 ? 'true' : 'false';
      }
      if (inputSocket.componentType === ComponentType.UnsignedInt) {
        return isWebGPU ? primitiveValue.wgslStrAsUint : primitiveValue.glslStrAsUint;
      }
      if (isInt) {
        return isWebGPU ? primitiveValue.wgslStrAsInt : primitiveValue.glslStrAsInt;
      }
      return isWebGPU ? primitiveValue.wgslStrAsFloat : primitiveValue.glslStrAsFloat;
    }

    // If defaultValue is not set, generate zero value based on compositionType and componentType
    return isWebGPU
      ? inputSocket.compositionType.getWgslInitialValue(inputSocket.componentType)
      : inputSocket.compositionType.getGlslInitialValue(inputSocket.componentType);
  }

  /**
   * Processes an input connection and returns variable name and shader statement.
   * @private
   */
  private static __processInputConnection(
    engine: Engine,
    inputConnection: any,
    shaderNode: AbstractShaderNode,
    isVertexStage: boolean,
    existingInputs: Set<string>,
    commonShaderPart: CommonShaderPart
  ): { varName: string; rowStr: string } {
    const inputNode = AbstractShaderNode._shaderNodes[inputConnection.shaderNodeUid];
    const outputSocketOfPrev = inputNode.getOutput(inputConnection.outputNameOfPrev);
    const inputSocketOfThis = shaderNode.getInput(inputConnection.inputNameOfThis);
    const varName = `${outputSocketOfPrev!.name}_${inputConnection.shaderNodeUid}_to_${shaderNode.shaderNodeUid}`;

    let rowStr = '';
    // When a Fragment-stage node consumes from a Vertex-stage node, use a unique key
    // to avoid conflicts with Vertex-stage nodes that also consume the same output.
    // Include the consumer node's UID to ensure each Fragment-stage consumer gets its own varying read.
    const isFragmentConsumingVertex =
      !isVertexStage && inputNode.getShaderStage() === 'Vertex' && shaderNode.getShaderStage() === 'Fragment';
    const baseInputKey = `${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
    const inputKey = isFragmentConsumingVertex
      ? `${baseInputKey}_toFragment_${shaderNode.shaderNodeUid}`
      : baseInputKey;

    if (!existingInputs.has(inputKey)) {
      rowStr = commonShaderPart.getAssignmentStatement(engine, varName, inputSocketOfThis!);
      if (isFragmentConsumingVertex) {
        rowStr = commonShaderPart.getAssignmentVaryingStatementInPixelShader(
          engine,
          varName,
          inputSocketOfThis!,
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
  private static __collectOutputsForNode(
    nodeIndex: number,
    shaderNodes: AbstractShaderNode[],
    varOutputNames: Array<Array<string>>,
    existingOutputs: Set<string>,
    existingOutputsVarName: Map<string, string>
  ): void {
    const prevShaderNode = shaderNodes[nodeIndex - 1];
    if (!prevShaderNode) return;

    // Check ALL nodes for connections from prevShaderNode, not just those at nodeIndex or later.
    // This fixes the issue where a consumer node comes before the producer in topological sort
    // (e.g., when a Neutral-stage node resolved to Vertex consumes from a Vertex-stage node).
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
          const varName = `${outputSocketOfPrev!.name}_${inputConnection.shaderNodeUid}_to_${
            targetShaderNode.shaderNodeUid
          }`;

          if (nodeIndex - 1 >= 0) {
            varOutputNames[nodeIndex - 1].push(varName);
          }
          // Use outputKey to track each output separately (fixes multiple outputs from same node)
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
  private static __generateShaderCode(
    engine: Engine,
    shaderNodes: AbstractShaderNode[],
    varInputNames: Array<Array<string>>,
    varOutputNames: Array<Array<string>>,
    isVertexStage: boolean
  ): string {
    let shaderBody = '';
    let dummyVarCounter = 0;

    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];

      // Skip nodes not in current stage
      if (
        (isVertexStage && shaderNode.getShaderStage() === 'Fragment') ||
        (!isVertexStage && shaderNode.getShaderStage() === 'Vertex')
      ) {
        continue;
      }

      // Ensure arrays are initialized
      if (varInputNames[i] == null) {
        varInputNames[i] = [];
      }
      if (varOutputNames[i] == null) {
        varOutputNames[i] = [];
      }

      // Reorder output variables to match the output socket order and fill missing ones with dummy variables
      // This ensures function calls are generated with arguments in the correct order
      const outputs = shaderNode.getOutputs();
      // Always reorder when there are outputs to ensure correct argument order in function calls
      // Previously this only triggered when varOutputNames.length !== outputs.length, which missed
      // cases where all outputs were connected but in wrong order due to connection processing order
      if (outputs.length > 0) {
        // Build a map from output name to variable name
        const outputNameToVarName: Map<string, string> = new Map();
        const nodeUidPattern = `_${shaderNode.shaderNodeUid}_to_`;
        for (const varName of varOutputNames[i]) {
          // Variable name format: ${outputName}_${shaderNodeUid}_to_${targetNodeUid}
          const splitIndex = varName.indexOf(nodeUidPattern);
          if (splitIndex !== -1) {
            const outputName = varName.substring(0, splitIndex);
            outputNameToVarName.set(outputName, varName);
          }
        }

        // Create ordered output variable names array matching output socket order
        const orderedOutputVarNames: string[] = [];
        const isWebGPU = engine.engineState.currentProcessApproach === ProcessApproach.WebGPU;
        for (let j = 0; j < outputs.length; j++) {
          const output = outputs[j];
          const existingVarName = outputNameToVarName.get(output.name);
          if (existingVarName) {
            orderedOutputVarNames.push(existingVarName);
          } else {
            // Generate dummy variable for unconnected output
            const type = isWebGPU
              ? output.compositionType.toWGSLType(output.componentType)
              : output.compositionType.getGlslStr(output.componentType);
            const dummyVarName = `dummy${type.replace(/[<>]/g, '')}_${dummyVarCounter++}`;

            // Declare the dummy variable
            if (isWebGPU) {
              shaderBody += `var ${dummyVarName}: ${type};\n`;
            } else {
              shaderBody += `${type} ${dummyVarName};\n`;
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
  private static __handleVertexToFragmentPassing(
    engine: Engine,
    shaderNodes: AbstractShaderNode[],
    _varInputNames: Array<Array<string>>,
    varOutputNames: Array<Array<string>>
  ): string {
    let shaderBody = '';
    const assignedVaryings: Set<string> = new Set();

    for (let i = 0; i < shaderNodes.length; i++) {
      const shaderNode = shaderNodes[i];

      for (let j = 0; j < shaderNode.inputConnections.length; j++) {
        const inputConnection = shaderNode.inputConnections[j];
        if (inputConnection == null) {
          continue;
        }

        const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
        if (inputNode.getShaderStage() === 'Vertex' && shaderNode.getShaderStage() === 'Fragment') {
          const varyingName = `v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev}`;
          if (assignedVaryings.has(varyingName)) {
            continue;
          }
          assignedVaryings.add(varyingName);

          // Find the source variable name from the input node's outputs
          const inputNodeIndex = shaderNodes.indexOf(inputNode);
          if (inputNodeIndex >= 0 && varOutputNames[inputNodeIndex]) {
            // Find the output variable by searching for the matching output name in varOutputNames
            // varOutputNames contains names like "outPositionInWorld_123_to_456"
            const outputNamePrefix = `${inputConnection.outputNameOfPrev}_${inputNode.shaderNodeUid}_to_`;
            let sourceVarName: string | undefined;
            for (const varName of varOutputNames[inputNodeIndex]) {
              if (varName.startsWith(outputNamePrefix)) {
                sourceVarName = varName;
                break;
              }
            }
            if (sourceVarName) {
              if (engine.engineState.currentProcessApproach === ProcessApproach.WebGPU) {
                shaderBody += `output.${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${inputConnection.outputNameOfPrev} = ${sourceVarName};\n`;
              } else {
                shaderBody += `${varyingName} = ${sourceVarName};\n`;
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
  private static __constructShaderWithNodes(
    engine: Engine,
    shaderNodes: AbstractShaderNode[],
    isVertexStage: boolean,
    commonShaderPart: CommonShaderPart,
    shadingSections?: readonly ShadingSection[]
  ) {
    let shaderBody = '';

    // Define varying variables
    shaderBody += this.__defineVaryingVariables(engine, shaderNodes, isVertexStage);

    shaderBody += commonShaderPart.getMainBegin(engine, isVertexStage);

    // Collect input/output variable names
    const { varInputNames, varOutputNames, collectedShaderBody } = this.__collectVariableNames(
      engine,
      shaderNodes,
      isVertexStage,
      commonShaderPart
    );
    shaderBody += collectedShaderBody;

    // Generate shader code
    shaderBody += this.__generateShaderCode(engine, shaderNodes, varInputNames, varOutputNames, isVertexStage);

    // Handle vertex-to-fragment data passing
    if (isVertexStage) {
      shaderBody += this.__handleVertexToFragmentPassing(engine, shaderNodes, varInputNames, varOutputNames);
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
  public static generateShaderCodeFromJson(
    engine: Engine,
    json: ShaderNodeJson,
    commonShaderPart: CommonShaderPart,
    pixelEndNodeNames: string[] = ['outColor', 'conditionalDiscard', 'outDistance', 'outUnion', 'outShadingColor']
  ):
    | {
        vertexShader: string;
        pixelShader: string;
        textureInfos: { name: string; stage: string; defaultTexture: string }[];
      }
    | undefined {
    const { nodeInstances, textureInfos } = constructShaderNodesFromJson(json);
    const constructedNodes = Object.values(nodeInstances);
    const nodes = this.__sortTopologically(constructedNodes);
    resolveShaderStage(nodes);
    const varyingNodes = filterNodesForVarying(nodes, 'outColor');
    const varyingNodesForDiscard = filterNodesForVarying(nodes, 'conditionalDiscard');
    const allVaryingNodes = [...new Set([...varyingNodes, ...varyingNodesForDiscard])];

    const vertexNodes = filterNodes(nodes, ['outPosition']);
    // The endpoints select the pixel subgraph. Shadow caster materials pass only the
    // distance endpoints so the PBR / shading nodes are not emitted at all.
    const pixelNodes = filterNodes(nodes, pixelEndNodeNames);

    // if (vertexNodes.length === 0 || pixelNodes.length === 0) {
    //   return;
    // }

    const vertexRet = ShaderGraphResolver.createVertexShaderCode(
      engine,
      vertexNodes,
      allVaryingNodes,
      commonShaderPart
    );
    const shadingGroups = this.__collectShadingGroups(json, nodeInstances);
    const pixelRet = ShaderGraphResolver.createPixelShaderCode(engine, pixelNodes, commonShaderPart, shadingGroups);
    if (vertexRet == null || pixelRet == null) {
      return;
    }

    return { vertexShader: vertexRet, pixelShader: pixelRet, textureInfos };
  }
}

/**
 * Recursively filters shader nodes starting from specific end nodes by traversing backwards
 * through input connections. This is a helper function for dependency analysis.
 * Supports multiple end nodes with the same name (e.g., from different components).
 *
 * @param nodes - Array of all available shader nodes
 * @param endNodeName - Name of the target end node to start filtering from
 * @returns Array of nodes that contribute to any matching end nodes
 * @private
 */
function filterNodesInner(nodes: AbstractShaderNode[], endNodeName: string) {
  // Find all matching end nodes (not just the first one)
  const endNodes: AbstractShaderNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.shaderFunctionName.toLowerCase().includes(endNodeName.toLowerCase())) {
      endNodes.push(node);
    }
  }

  if (endNodes.length === 0) {
    return [];
  }

  const filteredNodes: AbstractShaderNode[] = [...endNodes];
  const visitedNodeUids = new Set<number>(endNodes.map(node => node.shaderNodeUid));

  function traverseNodes(node: AbstractShaderNode) {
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

  // Traverse from all matching end nodes
  for (const endNode of endNodes) {
    traverseNodes(endNode);
  }

  return filteredNodes;
}

/**
 * Filters shader nodes to include only those that contribute to the specified end nodes.
 * This function is used to separate vertex and fragment processing pipelines by identifying
 * which nodes contribute to specific output targets (e.g., position, color).
 *
 * @param nodes - Array of all shader nodes in the graph
 * @param endNodesName - Array of end node names to filter for (e.g., ['outPosition', 'outColor'])
 * @returns Array of unique nodes that contribute to any of the specified end nodes
 * @private
 */
function filterNodes(nodes: AbstractShaderNode[], endNodesName: string[]) {
  let finalFilterNodes: AbstractShaderNode[] = [];
  for (let i = 0; i < endNodesName.length; i++) {
    const endNodeName = endNodesName[i];
    const filteredNodes = filterNodesInner(nodes, endNodeName);
    finalFilterNodes = finalFilterNodes.concat(filteredNodes);
  }

  // Remove duplicates
  finalFilterNodes = [...new Set(finalFilterNodes)];

  return finalFilterNodes;
}

/**
 * Resolves and assigns appropriate shader stages (Vertex/Fragment) to nodes based on their dependencies.
 * This function propagates stage information through the node graph, ensuring that nodes
 * are assigned to the correct shader stage based on their connections and usage patterns.
 *
 * @param shaderNodes - Array of shader nodes to resolve stages for
 * @private
 */
function resolveShaderStage(shaderNodes: AbstractShaderNode[]) {
  for (let i = 0; i < shaderNodes.length; i++) {
    const shaderNode = shaderNodes[i];
    for (const inputConnection of shaderNode.inputConnections) {
      if (inputConnection == null) {
        continue;
      }
      const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
      if (inputNode.getShaderStage() === 'Vertex' && shaderNode.getShaderStage() === 'Neutral') {
        shaderNode.setShaderStage('Vertex');
      } else if (inputNode.getShaderStage() === 'Fragment') {
        shaderNode.setShaderStage('Fragment');
      }
    }
  }
}

/**
 * Identifies shader nodes that need to pass data from vertex to fragment stage (varying variables).
 * This function traces the dependency graph to find nodes that bridge between vertex and fragment
 * processing, which require special handling for inter-stage communication.
 *
 * @param nodes - Array of all shader nodes in the graph
 * @param endNodeName - Name of the final output node (typically 'outColor' for fragment output)
 * @returns Array of nodes that require varying variable declarations for vertex-to-fragment data passing
 * @private
 */
function filterNodesForVarying(nodes: AbstractShaderNode[], endNodeName: string) {
  // Find the end node
  let endNode: AbstractShaderNode | undefined;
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

  let varyingNodes: AbstractShaderNode[] = [];
  function traverseNodesAll(node: AbstractShaderNode) {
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

  function traverseNodes(node: AbstractShaderNode) {
    for (let i = 0; i < node.inputConnections.length; i++) {
      const inputConnection = node.inputConnections[i];
      if (inputConnection == null) {
        continue;
      }
      const inputNode = AbstractShaderNode.getShaderNodeByUid(inputConnection.shaderNodeUid);
      if (inputNode != null && inputNode.getShaderStage() === 'Vertex' && node.getShaderStage() === 'Fragment') {
        varyingNodes.push(inputNode);
        if (node.getShaderStage() === 'Fragment') {
          varyingNodes.unshift(node);
        }
        traverseNodesAll(inputNode);
        // Continue checking other input connections instead of breaking
      } else {
        traverseNodes(inputNode);
      }
    }
  }

  traverseNodes(endNode);

  // Remove duplicates
  varyingNodes = [...new Set(varyingNodes)];

  return varyingNodes.reverse();
}
