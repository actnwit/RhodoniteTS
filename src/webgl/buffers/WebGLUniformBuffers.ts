import { Is } from '../../foundation/misc/Is';
import type { Byte, TypedArray, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';

/**
 * What `WebGLUniformBuffers` needs from the resource repository that owns it.
 */
export interface WebGLUniformBufferResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  /** Removes a resource handle from the repository. */
  deleteWebGLResource(handle: WebGLResourceHandle): void;
}

/**
 * Creates and updates the uniform buffers of the WebGL backend (the shared uniform block area and the morph
 * target buffers) and binds them.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLUniformBuffers {
  private __resources: WebGLUniformBufferResources;

  constructor(resources: WebGLUniformBufferResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
  }

  createUniformBufferWithBufferView(bufferView: TypedArray | DataView) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    const ubo = gl.createBuffer();
    const resourceHandle = this.__registerResource(ubo!);

    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, bufferView, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);

    return resourceHandle;
  }

  updateUniformBuffer(uboUid: WebGLResourceHandle, typedArray: TypedArray, offsetByte: Byte, arrayLength: Byte) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const ubo = this.getWebGLResource(uboUid) as WebGLBuffer;

    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, typedArray, offsetByte, arrayLength);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  }

  deleteUniformBuffer(uboUid: WebGLResourceHandle) {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      new Error('No WebGLRenderingContext set as Default.');
    }

    const ubo = this.getWebGLResource(uboUid)! as WebGLBuffer;
    this.__resources.deleteWebGLResource(uboUid);

    gl.deleteBuffer(ubo);
  }

  setupUniformBufferDataArea(typedArray?: TypedArray) {
    const gl = this.__glw!.getRawContextAsWebGL2();

    if (gl == null) {
      new Error('No WebGLRenderingContext set as Default.');
    }

    const ubo = gl.createBuffer();
    const resourceHandle = this.__registerResource(ubo!);

    const maxConventionBlocks = this.__glw!.getMaxConventionUniformBlocks();
    const alignedMaxUniformBlockSize = this.__glw!.getAlignedMaxUniformBlockSize();
    const realSize = alignedMaxUniformBlockSize * maxConventionBlocks;
    const array = new Float32Array(realSize / 4);
    if (Is.exist(typedArray)) {
      array.set(typedArray.subarray(0, array.length));
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, array, gl.DYNAMIC_DRAW, 0, 0);

    for (let i = 0; i < maxConventionBlocks; i++) {
      gl.bindBufferRange(gl.UNIFORM_BUFFER, i, ubo, alignedMaxUniformBlockSize * i, alignedMaxUniformBlockSize);
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);

    return resourceHandle;
  }

  setUniformBlockBindingForMorphOffsetsAndWeights(
    shaderProgramUid: WebGLResourceHandle,
    morphOffsetsUBOUid: WebGLResourceHandle,
    morphWeightsUBOUid: WebGLResourceHandle
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const shaderProgram = this.getWebGLResource(shaderProgramUid)! as WebGLProgram;
    const morphOffsetsUBO = this.getWebGLResource(morphOffsetsUBOUid)! as WebGLBuffer;
    const morphWeightsUBO = this.getWebGLResource(morphWeightsUBOUid)! as WebGLBuffer;
    const blockOfOffsets = gl.getUniformBlockIndex(shaderProgram, 'UniformMorphOffsets');
    const blockOfWeights = gl.getUniformBlockIndex(shaderProgram, 'UniformMorphWeights');
    gl.uniformBlockBinding(shaderProgram, blockOfOffsets, 0);
    gl.uniformBlockBinding(shaderProgram, blockOfWeights, 1);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, morphOffsetsUBO);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, morphWeightsUBO);
  }

  setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(
    morphOffsetsUBOUid: WebGLResourceHandle,
    morphWeightsUBOUid: WebGLResourceHandle
  ) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const morphOffsetsUBO = this.getWebGLResource(morphOffsetsUBOUid)! as WebGLBuffer;
    const morphWeightsUBO = this.getWebGLResource(morphWeightsUBOUid)! as WebGLBuffer;
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, morphOffsetsUBO);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, morphWeightsUBO);
  }
}
