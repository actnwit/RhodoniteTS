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
export class RangeAllocator {
  private readonly __capacity: Size;
  /** Sorted, non-overlapping, non-adjacent free ranges. */
  private __freeOffsets: Offset[] = [];
  private __freeSizes: Size[] = [];
  /** The live ranges, indexed by slot. A freed slot is reused by a later allocation. */
  private __liveOffsets: Offset[] = [];
  private __liveSizes: Size[] = [];
  private __liveGenerations: number[] = [];
  private __freeSlots: number[] = [];
  private __usedSize: Size = 0;

  /**
   * @param capacity - The size of the region
   */
  constructor(capacity: Size) {
    this.__capacity = capacity;
    if (capacity > 0) {
      this.__freeOffsets.push(0);
      this.__freeSizes.push(capacity);
    }
  }

  /** The size of the region. */
  get capacity(): Size {
    return this.__capacity;
  }

  /** The total size of the allocated ranges. */
  get usedSize(): Size {
    return this.__usedSize;
  }

  /** Whether no range is allocated. */
  get isEmpty(): boolean {
    return this.__usedSize === 0;
  }

  /**
   * Allocates a range.
   * @param size - The size of the range (must be positive)
   * @param alignment - The alignment of the returned offset
   * @returns The handle of the range, or undefined when size is not positive or no free range fits
   */
  allocate(size: Size, alignment: Size): RangeHandle | undefined {
    if (size <= 0) {
      return undefined;
    }
    const step = alignment > 1 ? alignment : 1;
    const offsets = this.__freeOffsets;
    const sizes = this.__freeSizes;
    for (let i = 0; i < offsets.length; i++) {
      const freeOffset = offsets[i];
      const freeSize = sizes[i];
      const alignedOffset = Math.ceil(freeOffset / step) * step;
      const padding = alignedOffset - freeOffset;
      if (padding + size > freeSize) {
        continue;
      }
      const tailOffset = alignedOffset + size;
      const tailSize = freeOffset + freeSize - tailOffset;
      // Replace the free range with the padding before and the remainder after the allocation.
      const replacementOffsets: number[] = [];
      const replacementSizes: number[] = [];
      if (padding > 0) {
        replacementOffsets.push(freeOffset);
        replacementSizes.push(padding);
      }
      if (tailSize > 0) {
        replacementOffsets.push(tailOffset);
        replacementSizes.push(tailSize);
      }
      offsets.splice(i, 1, ...replacementOffsets);
      sizes.splice(i, 1, ...replacementSizes);
      this.__usedSize += size;
      return this.__createHandle(alignedOffset, size);
    }
    return undefined;
  }

  /**
   * Releases an allocated range.
   *
   * The handle must be the one returned by allocate() and must not have been released yet. A stale,
   * double or foreign handle is rejected with false without modifying the allocator.
   * @param handle - The handle of the range
   * @returns True when the range was released
   */
  release(handle: RangeHandle): boolean {
    const slot = handle.slot;
    if (
      handle.owner !== this ||
      this.__liveGenerations[slot] !== handle.generation ||
      this.__liveOffsets[slot] !== handle.offset ||
      this.__liveSizes[slot] !== handle.size
    ) {
      return false;
    }
    const offset = handle.offset;
    const size = handle.size;
    this.__liveGenerations[slot]++;
    this.__freeSlots.push(slot);
    this.__usedSize -= size;

    // Index of the first free range after the released one.
    const offsets = this.__freeOffsets;
    const sizes = this.__freeSizes;
    let low = 0;
    let high = offsets.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (offsets[mid] < offset) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    const next = low;
    const prev = next - 1;
    const mergesPrev = prev >= 0 && offsets[prev] + sizes[prev] === offset;
    const mergesNext = next < offsets.length && offset + size === offsets[next];
    if (mergesPrev && mergesNext) {
      sizes[prev] += size + sizes[next];
      offsets.splice(next, 1);
      sizes.splice(next, 1);
    } else if (mergesPrev) {
      sizes[prev] += size;
    } else if (mergesNext) {
      offsets[next] = offset;
      sizes[next] += size;
    } else {
      offsets.splice(next, 0, offset);
      sizes.splice(next, 0, size);
    }
    return true;
  }

  /** The free ranges as [offset, size] pairs, for tests and debugging. */
  getFreeRanges(): [Offset, Size][] {
    return this.__freeOffsets.map((offset, i) => [offset, this.__freeSizes[i]]);
  }

  /** Mints the handle of a range that was just taken out of the free ranges. */
  private __createHandle(offset: Offset, size: Size): RangeHandle {
    const slot = this.__freeSlots.length > 0 ? this.__freeSlots.pop()! : this.__liveOffsets.length;
    this.__liveOffsets[slot] = offset;
    this.__liveSizes[slot] = size;
    if (this.__liveGenerations[slot] === undefined) {
      this.__liveGenerations[slot] = 0;
    }
    return {
      offset,
      size,
      slot,
      generation: this.__liveGenerations[slot],
      owner: this,
    };
  }
}
