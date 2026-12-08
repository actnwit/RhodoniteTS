import { type RenderBackendEnum } from '../../foundation/definitions/RenderBackend';
import type { Engine } from '../../foundation/system/Engine';
import type { WebGLStrategy } from './WebGLStrategy';
declare const getRenderingStrategy: (engine: Engine, renderBackend: RenderBackendEnum) => WebGLStrategy;
export default getRenderingStrategy;
