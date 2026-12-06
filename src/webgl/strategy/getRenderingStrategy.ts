import { RenderBackend, type RenderBackendEnum } from '../../foundation/definitions/RenderBackend';
import type { Engine } from '../../foundation/system/Engine';
import { ModuleManager } from '../../foundation/system/ModuleManager';
import type { RnWebGL } from '../main';
import type { WebGLStrategy } from './WebGLStrategy';

const getRenderingStrategy = (engine: Engine, renderBackend: RenderBackendEnum): WebGLStrategy => {
  // Strategy
  const moduleName = 'webgl';
  const moduleManager = ModuleManager.getInstance();
  const webglModule = moduleManager.getModule(moduleName)! as RnWebGL;
  if (RenderBackend.isWebGL2Backend(renderBackend)) {
    return webglModule.WebGLStrategyWebGL2.init(engine);
  }
  throw new Error(`No WebGL rendering strategy for render backend "${renderBackend.str}".`);
};

export default getRenderingStrategy;
