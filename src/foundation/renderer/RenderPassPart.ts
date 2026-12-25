/**
 * A part of the draws of a render pass, in the order they are drawn:
 * - `opaque`: the opaque and the translucent (transmissive) primitives, or the draw of a buffer-less pass
 * - `blend`: the blended primitives, which are sorted by view depth
 *
 * The WebGPU backend records each part into a render bundle of its own, so that blended primitives that change places
 * while they or the camera move do not cause the opaque draws to be recorded again.
 */
export type RenderPassPart = 'opaque' | 'blend';
