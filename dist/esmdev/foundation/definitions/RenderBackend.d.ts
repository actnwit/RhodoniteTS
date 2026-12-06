import { EnumClass, type EnumIO } from '../misc/EnumIO';
export declare class RenderBackendClass extends EnumClass implements EnumIO {
    constructor({ index, str }: {
        index: number;
        str: string;
    });
    get webGLVersion(): 0 | 2;
}
export type RenderBackendEnum = RenderBackendClass;
declare function from(index: number): RenderBackendEnum | undefined;
declare const isWebGpuBackend: (renderBackend: RenderBackendEnum) => boolean;
declare const isWebGL2Backend: (renderBackend: RenderBackendEnum) => boolean;
export declare const RenderBackend: Readonly<{
    isWebGpuBackend: typeof isWebGpuBackend;
    None: RenderBackendClass;
    WebGL2: RenderBackendClass;
    WebGPU: RenderBackendClass;
    from: typeof from;
    isWebGL2Backend: typeof isWebGL2Backend;
}>;
export {};
