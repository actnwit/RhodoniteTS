import type { Offset, Size } from '../../types/CommonTypes';
/**
 * A handle of an allocated range, which proves the ownership of the range.
 *
 * The offset and size are the values given to allocate(), ready to be used as a GPU offset and count
 * while the handle is live. The other fields are private to the allocator and are read by release().
 */
export interface RangeHandle {
    /** The offset of the range. It is only meaningful while the handle is live. */
    readonly offset: Offset;
    /** The size of the range, as passed to allocate(). */
    readonly size: Size;
    /** @internal The slot of the range in the allocator's live table. */
    readonly slot: number;
    /** @internal Incremented when the slot is freed, which invalidates the handles issued for it. */
    readonly generation: number;
    /** @internal The allocator that issued the handle. */
    readonly owner: RangeAllocator;
}
/**
 * A first-fit allocator of ranges within a fixed-size region.
 *
 * Free ranges are kept sorted by offset and merged with their neighbors on release, so the region does
 * not fragment into unusable pieces when ranges are allocated and released repeatedly. The unit of the
 * sizes and offsets is up to the caller: bytes in WebGpuBufferArena, table slots in GpuCullingRegistry
 * and GpuDeformRegistry. It does not touch any GPU resource.
 *
 * A range is owned through the RangeHandle returned by allocate(): the handle carries the (offset, size)
 * pair, and release() validates it instead of trusting the caller. A released range can be handed out
 * again by a later allocate(), so an offset on its own is only a number: it is meaningful while its
 * handle is live, and writing through an offset kept past its release silently aliases the new owner.
 * release() rejects a handle that was already released, or one issued by another allocator (including
 * the allocator that replaced this one in a table reset), with false, leaving the free ranges untouched.
 * Callers must release every handle exactly once; to keep data across frames, keep the range allocated
 * instead of remembering its offset.
 */
export declare class RangeAllocator {
    private readonly __capacity;
    /** Sorted, non-overlapping, non-adjacent free ranges. */
    private __freeOffsets;
    private __freeSizes;
    /** The live ranges, indexed by slot. A freed slot is reused by a later allocation. */
    private __liveOffsets;
    private __liveSizes;
    private __liveGenerations;
    private __freeSlots;
    private __usedSize;
    /**
     * @param capacity - The size of the region
     */
    constructor(capacity: Size);
    /** The size of the region. */
    get capacity(): Size;
    /** The total size of the allocated ranges. */
    get usedSize(): Size;
    /** Whether no range is allocated. */
    get isEmpty(): boolean;
    /**
     * Allocates a range.
     * @param size - The size of the range (must be positive)
     * @param alignment - The alignment of the returned offset
     * @returns The handle of the range, or undefined when size is not positive or no free range fits
     */
    allocate(size: Size, alignment: Size): RangeHandle | undefined;
    /**
     * Releases an allocated range.
     *
     * The handle must be the one returned by allocate() and must not have been released yet. A stale,
     * double or foreign handle is rejected with false without modifying the allocator.
     * @param handle - The handle of the range
     * @returns True when the range was released
     */
    release(handle: RangeHandle): boolean;
    /** The free ranges as [offset, size] pairs, for tests and debugging. */
    getFreeRanges(): [Offset, Size][];
    /** Mints the handle of a range that was just taken out of the free ranges. */
    private __createHandle;
}
