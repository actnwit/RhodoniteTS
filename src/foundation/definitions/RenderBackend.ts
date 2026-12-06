import { _from, EnumClass, type EnumIO } from '../misc/EnumIO';

export class RenderBackendClass extends EnumClass implements EnumIO {
  constructor({ index, str }: { index: number; str: string }) {
    super({ index, str });
  }

  get webGLVersion() {
    switch (this) {
      case WebGL2:
        return 2;
      default:
        return 0;
    }
  }
}

export type RenderBackendEnum = RenderBackendClass;

const None: RenderBackendEnum = new RenderBackendClass({
  index: 0,
  str: 'NONE',
});
const WebGL2: RenderBackendEnum = new RenderBackendClass({
  index: 2,
  str: 'WebGL2',
});
const WebGPU: RenderBackendEnum = new RenderBackendClass({
  index: 3,
  str: 'WebGPU',
});

const typeList = [None, WebGL2, WebGPU];

function from(index: number): RenderBackendEnum | undefined {
  return _from({ typeList, index }) as RenderBackendEnum;
}

const isWebGpuBackend = (renderBackend: RenderBackendEnum) => {
  switch (renderBackend) {
    case WebGPU:
      return true;
    default:
      return false;
  }
};

const isWebGL2Backend = (renderBackend: RenderBackendEnum) => {
  switch (renderBackend) {
    case WebGL2:
      return true;
    default:
      return false;
  }
};

export const RenderBackend = Object.freeze({
  isWebGpuBackend,
  None,
  WebGL2,
  WebGPU,
  from,
  isWebGL2Backend,
});
