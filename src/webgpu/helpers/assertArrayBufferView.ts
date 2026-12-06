import type { TypedArray } from '../../types/CommonTypes';

/**
 * Asserts that a typed array is backed by an `ArrayBuffer`, which the WebGPU upload functions
 * (`GPUQueue.writeBuffer` / `writeTexture`) require, and narrows its type accordingly.
 *
 * @param array - The typed array to check
 * @throws If the array is backed by a `SharedArrayBuffer`
 */
export function assertArrayBufferView(array: TypedArray): asserts array is TypedArray & ArrayBufferView<ArrayBuffer> {
  if (!(array.buffer instanceof ArrayBuffer)) {
    throw new Error('SharedArrayBuffer is not supported in this code path.');
  }
}
