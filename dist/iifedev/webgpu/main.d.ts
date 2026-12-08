import { WebGpuDeviceWrapper } from './context/WebGpuDeviceWrapper';
import { WebGpuFrameRenderer } from './frame/WebGpuFrameRenderer';
import { WebGpuResourceRepository } from './resources/WebGpuResourceRepository';
import { WebGpuStrategyBasic } from './strategy/WebGpuStrategyBasic';
declare const WebGpu: Readonly<{
    WebGpuDeviceWrapper: typeof WebGpuDeviceWrapper;
    WebGpuFrameRenderer: typeof WebGpuFrameRenderer;
    WebGpuResourceRepository: typeof WebGpuResourceRepository;
    WebGpuStrategyBasic: typeof WebGpuStrategyBasic;
}>;
export default WebGpu;
export type RnWebGpu = typeof WebGpu;
