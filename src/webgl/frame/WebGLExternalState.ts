import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';

/**
 * What `WebGLExternalState` needs from the resource repository that owns it.
 */
export interface WebGLExternalStateResources {
  /** The current WebGL context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
}

/**
 * Saves and restores the raw WebGL state around the rendering of another library (Effekseer), which keeps its
 * own GL state cache.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLExternalState {
  private __resources: WebGLExternalStateResources;

  constructor(resources: WebGLExternalStateResources) {
    this.__resources = resources;
  }

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  getCurrentTexture2DBindingsForEffekseer(): {
    textureBindings: Array<{
      texture2D: WebGLTexture | null;
      sampler: WebGLSampler | null;
    }>;
    activeTexture: number;
    vertexArray: WebGLVertexArrayObject | null;
    arrayBuffer: WebGLBuffer | null;
    elementArrayBuffer: WebGLBuffer | null;
    currentProgram: WebGLProgram | null;
  } {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    const textureBindings: Array<{
      texture2D: WebGLTexture | null;
      sampler: WebGLSampler | null;
    }> = [];
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      const texture2D = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      const sampler = gl.getParameter(gl.SAMPLER_BINDING) as WebGLSampler | null;
      textureBindings.push({
        texture2D,
        sampler,
      });
    }

    const currentActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    const vertexArray = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const arrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    const elementArrayBuffer = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    const currentProgram = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    return {
      textureBindings: textureBindings,
      activeTexture: currentActiveTexture,
      vertexArray,
      arrayBuffer,
      elementArrayBuffer,
      currentProgram,
    };
  }

  restoreTexture2DBindingsForEffekseer({
    textureBindings,
    activeTexture,
    vertexArray,
    arrayBuffer,
    elementArrayBuffer,
    currentProgram,
  }: {
    textureBindings: Array<{
      texture2D: WebGLTexture | null;
      sampler: WebGLSampler | null;
    }>;
    activeTexture: number;
    vertexArray: WebGLVertexArrayObject | null;
    arrayBuffer: WebGLBuffer | null;
    elementArrayBuffer: WebGLBuffer | null;
    currentProgram: WebGLProgram | null;
  }) {
    const gl = this.__glw!.getRawContextAsWebGL2();
    for (let i = 0; i < textureBindings.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textureBindings[i].texture2D);
      gl.bindSampler(i, textureBindings[i].sampler);
    }
    gl.activeTexture(activeTexture);
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, arrayBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementArrayBuffer);
    gl.useProgram(currentProgram);
    (gl as any).__changedProgram = true;
  }

  setWebGLStateToDefaultForEffekseer() {
    // Do not mutate raw WebGL state before Effekseer rendering. Effekseer keeps
    // its own GL state cache, so pre-clearing Rhodonite bindings can desync it.
  }

  unbindTextureSamplers() {
    const gl = this.__glw!.getRawContextAsWebGL2();
    const maxTextureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    for (let i = 0; i < maxTextureUnits; i++) {
      gl.bindSampler(i, null);
    }
  }
}
