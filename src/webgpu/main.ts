import { WebGpuDeviceWrapper } from './context/WebGpuDeviceWrapper';
import { WebGpuFrameRenderer } from './frame/WebGpuFrameRenderer';
import { WebGpuResourceRepository } from './resources/WebGpuResourceRepository';
import { WebGpuStrategyBasic } from './strategy/WebGpuStrategyBasic';

const WebGpu = Object.freeze({
  WebGpuDeviceWrapper,
  WebGpuFrameRenderer,
  WebGpuResourceRepository,
  WebGpuStrategyBasic,
});
export default WebGpu;

export type RnWebGpu = typeof WebGpu;
const globalObj = typeof global !== 'undefined' ? global : typeof window !== 'undefined' ? window : this;
(globalObj as unknown as { RnWebGpu: RnWebGpu }).RnWebGpu = WebGpu;
