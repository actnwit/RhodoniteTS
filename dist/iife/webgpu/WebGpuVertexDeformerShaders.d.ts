/**
 * The deformation compute shader. One workgroup deforms one chunk: up to 64 consecutive vertices of a primitive of an
 * instance. Each vertex is morphed (blend shapes) and then skinned, exactly as `processGeometry` (WGSL) does in the
 * vertex shaders, and written in the local space of the mesh. The workgroup reduces the bounding box of its vertices
 * and merges it into the bounding box of the instance with atomics (the order-preserving float encoding).
 */
export declare const deformWgsl: string;
