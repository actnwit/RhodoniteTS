import type { Accessor } from '../../foundation/memory/Accessor';
/**
 * Reads the components of the vertex attributes as the vertex fetch of the GPU does
 * (WebGpuResourceRepository.__getVertexFormat): a normalized 8 or 16 bit accessor with 2 or 4 components is
 * converted to [0, 1] / [-1, 1], the other values are read as they are. The missing components are (0, 0, 0, 1).
 */
export declare class AttributeReader {
    private __accessor?;
    private __componentCount;
    private __byteSize;
    private __scale;
    private __isSigned;
    private __isNormalized;
    constructor(accessor: Accessor | undefined);
    get exists(): boolean;
    /** Reads the component `c` of the element `i`. */
    read(i: number, c: number): number;
}
