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
export declare class WebGLExternalState {
    private __resources;
    constructor(resources: WebGLExternalStateResources);
    private get __glw();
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
    };
    restoreTexture2DBindingsForEffekseer({ textureBindings, activeTexture, vertexArray, arrayBuffer, elementArrayBuffer, currentProgram, }: {
        textureBindings: Array<{
            texture2D: WebGLTexture | null;
            sampler: WebGLSampler | null;
        }>;
        activeTexture: number;
        vertexArray: WebGLVertexArrayObject | null;
        arrayBuffer: WebGLBuffer | null;
        elementArrayBuffer: WebGLBuffer | null;
        currentProgram: WebGLProgram | null;
    }): void;
    setWebGLStateToDefaultForEffekseer(): void;
    unbindTextureSamplers(): void;
}
