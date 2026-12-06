import { WebGLContextWrapper } from './context/WebGLContextWrapper';
import { WebGLFrameRenderer } from './frame/WebGLFrameRenderer';
import { WebGLMeshResources } from './resources/WebGLMeshResources';
import { type VertexHandles as vertexHandles, WebGLResourceRepository } from './resources/WebGLResourceRepository';
import { StandardShaderPart } from './shaders/StandardShaderPart';
import getRenderingStrategy from './strategy/getRenderingStrategy';
import type { WebGLStrategy as webGLStrategy } from './strategy/WebGLStrategy';
import { WebGLStrategyWebGL2 } from './strategy/WebGLStrategyWebGL2';

const WebGL = Object.freeze({
  getRenderingStrategy,
  StandardShaderPart,
  WebGLContextWrapper,
  WebGLFrameRenderer,
  WebGLMeshResources,
  WebGLResourceRepository,
  WebGLStrategyWebGL2,
});
export default WebGL;

export type RnWebGL = typeof WebGL;
const globalObj = typeof global !== 'undefined' ? global : typeof window !== 'undefined' ? window : this;
(globalObj as unknown as { RnWebGL: RnWebGL }).RnWebGL = WebGL;

export type VertexHandles = vertexHandles;
export type WebGLStrategy = webGLStrategy;
