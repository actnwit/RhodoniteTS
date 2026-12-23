import { type EnumIO } from '../misc/EnumIO';
export interface BlendEnum extends EnumIO {
    webgpu: string;
}
/**
 * Returns the blend factor or operation whose index (the WebGL enum value) is given.
 *
 * @param index - The WebGL enum value (e.g. `0x0302` for `SRC_ALPHA`)
 * @returns The matching value, or undefined when Rhodonite has no such factor or operation (e.g. `DST_COLOR`)
 */
declare function from(index: number): BlendEnum | undefined;
export declare const Blend: Readonly<{
    EquationFuncAdd: BlendEnum;
    Zero: BlendEnum;
    One: BlendEnum;
    SrcAlpha: BlendEnum;
    OneMinusSrcAlpha: BlendEnum;
    Min: BlendEnum;
    Max: BlendEnum;
    from: typeof from;
}>;
export {};
