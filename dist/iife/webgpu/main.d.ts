import { WebGpuDeviceWrapper } from './WebGpuDeviceWrapper';
import { WebGpuFrameRenderer } from './WebGpuFrameRenderer';
import { WebGpuResourceRepository } from './WebGpuResourceRepository';
import { WebGpuStrategyBasic } from './WebGpuStrategyBasic';
declare const WebGpu: Readonly<{
    WebGpuDeviceWrapper: typeof WebGpuDeviceWrapper;
    WebGpuFrameRenderer: typeof WebGpuFrameRenderer;
    WebGpuResourceRepository: typeof WebGpuResourceRepository;
    WebGpuStrategyBasic: typeof WebGpuStrategyBasic;
}>;
export default WebGpu;
export type RnWebGpu = typeof WebGpu;
