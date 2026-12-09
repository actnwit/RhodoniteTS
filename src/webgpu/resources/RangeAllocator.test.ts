import { expect, test } from 'vitest';
import { RangeAllocator, type RangeHandle } from './RangeAllocator';

test('RangeAllocator allocates aligned, non-overlapping ranges', () => {
  const allocator = new RangeAllocator(256);
  const a = allocator.allocate(20, 16)!;
  const b = allocator.allocate(32, 16)!;
  expect(a.offset).toBe(0);
  expect(a.size).toBe(20);
  expect(b.offset).toBe(32);
  expect(b.offset % 16).toBe(0);
  expect(allocator.usedSize).toBe(52);
  // The padding between a and b stays free.
  expect(allocator.getFreeRanges()).toEqual([
    [20, 12],
    [64, 192],
  ]);
});

test('RangeAllocator returns undefined when no free range fits', () => {
  const allocator = new RangeAllocator(64);
  expect(allocator.allocate(48, 16)!.offset).toBe(0);
  expect(allocator.allocate(32, 16)).toBeUndefined();
  expect(allocator.allocate(16, 16)!.offset).toBe(48);
  expect(allocator.allocate(4, 4)).toBeUndefined();
  expect(allocator.allocate(0, 4)).toBeUndefined();
});

test('RangeAllocator merges released ranges with their neighbors', () => {
  const allocator = new RangeAllocator(64);
  const a = allocator.allocate(16, 16)!;
  const b = allocator.allocate(16, 16)!;
  const c = allocator.allocate(16, 16)!;
  expect(allocator.release(a)).toBe(true);
  expect(allocator.release(c)).toBe(true);
  expect(allocator.getFreeRanges()).toEqual([
    [0, 16],
    [32, 32],
  ]);
  expect(allocator.release(b)).toBe(true);
  expect(allocator.getFreeRanges()).toEqual([[0, 64]]);
  expect(allocator.isEmpty).toBe(true);
  // The whole region is usable again.
  expect(allocator.allocate(64, 16)!.offset).toBe(0);
});

test('RangeAllocator rejects a stale or foreign handle', () => {
  // A released slot is reused with the same offset and size, so only the generation (bumped on release)
  // tells the stale handle apart from the live one.
  const allocator = new RangeAllocator(64);
  const a = allocator.allocate(16, 16)!;
  expect(allocator.release(a)).toBe(true);
  // A released handle cannot be released again, and the rejected release changes nothing.
  expect(allocator.release(a)).toBe(false);
  expect(allocator.usedSize).toBe(0);
  expect(allocator.getFreeRanges()).toEqual([[0, 64]]);

  const b = allocator.allocate(16, 16)!;
  expect(b.slot).toBe(a.slot);
  expect(b.offset).toBe(a.offset);
  expect(b.size).toBe(a.size);
  expect(b.generation).not.toBe(a.generation);
  const free = allocator.getFreeRanges();
  expect(allocator.release(a)).toBe(false);
  expect(allocator.getFreeRanges()).toEqual(free);
  expect(allocator.usedSize).toBe(16);

  // A handle of another allocator is rejected even when it matches a live range in every field but the
  // owner: both allocators went through the same release-then-allocate cycle.
  const other = new RangeAllocator(64);
  expect(other.release(other.allocate(16, 16)!)).toBe(true);
  const c = other.allocate(16, 16)!;
  expect(c.slot).toBe(b.slot);
  expect(c.generation).toBe(b.generation);
  expect(c.offset).toBe(b.offset);
  expect(c.size).toBe(b.size);
  expect(allocator.release(c)).toBe(false);
  expect(allocator.usedSize).toBe(16);
  expect(other.usedSize).toBe(16);
  expect(allocator.release(b)).toBe(true);
  expect(other.release(c)).toBe(true);
});

test('RangeAllocator keeps its bookkeeping consistent under random use', () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const capacity = 1 << 16;
  const allocator = new RangeAllocator(capacity);
  const live: RangeHandle[] = [];
  for (let step = 0; step < 1500; step++) {
    if (live.length > 0 && random() < 0.45) {
      const handle = live.splice(Math.floor(random() * live.length), 1)[0];
      expect(allocator.release(handle)).toBe(true);
    } else {
      const size = 4 * (1 + Math.floor(random() * 64));
      const handle = allocator.allocate(size, 4);
      if (handle !== undefined) {
        live.push(handle);
      }
    }
    // No two live ranges overlap, and free + used covers the whole region exactly.
    const liveRanges = live.map(handle => [handle.offset, handle.size] as [number, number]);
    const ranges = [...liveRanges, ...allocator.getFreeRanges()].sort((x, y) => x[0] - y[0]);
    let cursor = 0;
    for (const [offset, size] of ranges) {
      expect(offset).toBe(cursor);
      cursor = offset + size;
    }
    expect(cursor).toBe(capacity);
  }
  for (const handle of live) {
    expect(allocator.release(handle)).toBe(true);
  }
  expect(allocator.getFreeRanges()).toEqual([[0, capacity]]);
});
