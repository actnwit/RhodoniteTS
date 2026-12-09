import { expect, test } from 'vitest';
import { DirtySpan } from './DirtySpan';

test('DirtySpan is empty until a slot is marked', () => {
  const span = new DirtySpan();
  expect(span.isEmpty).toBe(true);
  // Clearing an empty span keeps it empty.
  span.clear();
  expect(span.isEmpty).toBe(true);
});

test('DirtySpan holds the slots of a single add', () => {
  const span = new DirtySpan();
  span.add(5, 9);
  expect(span.isEmpty).toBe(false);
  expect(span.begin).toBe(5);
  expect(span.end).toBe(9);
});

test('DirtySpan unions nested, disjoint and adjacent adds into one span', () => {
  const span = new DirtySpan();
  span.add(10, 20);
  // Nested: the span does not change.
  span.add(15, 16);
  expect([span.begin, span.end]).toEqual([10, 20]);
  // Disjoint, before.
  span.add(4, 8);
  expect([span.begin, span.end]).toEqual([4, 20]);
  // Adjacent, after: the span reaches out to the new end.
  span.add(20, 24);
  expect([span.begin, span.end]).toEqual([4, 24]);
  // Disjoint, after: the untouched gap [24, 30) is part of the span as well.
  span.add(30, 32);
  expect([span.begin, span.end]).toEqual([4, 32]);
});

test('DirtySpan ignores empty and reversed ranges', () => {
  const span = new DirtySpan();
  span.add(10, 10); // An empty [10, 10) marks nothing.
  expect(span.isEmpty).toBe(true);
  span.add(10, 5); // A reversed range is a caller bug, not a [begin, end).
  expect(span.isEmpty).toBe(true);
  // Neither one widens the span of a later real add.
  span.add(20, 24);
  expect([span.begin, span.end]).toEqual([20, 24]);
});

test('DirtySpan starts a new span after clear', () => {
  const span = new DirtySpan();
  span.add(10, 20);
  span.clear();
  expect(span.isEmpty).toBe(true);
  // The span of the next frame does not merge with the cleared one.
  span.add(100, 120);
  expect([span.begin, span.end]).toEqual([100, 120]);
});

test('DirtySpan keeps the union of randomly added slots', () => {
  let seed = 11;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const span = new DirtySpan();
  let expectedBegin = Number.POSITIVE_INFINITY;
  let expectedEnd = 0;
  for (let step = 0; step < 1000; step++) {
    const begin = Math.floor(random() * 512);
    const end = begin + 1 + Math.floor(random() * 8);
    span.add(begin, end);
    expectedBegin = Math.min(expectedBegin, begin);
    expectedEnd = Math.max(expectedEnd, end);
    expect(span.begin).toBe(expectedBegin);
    expect(span.end).toBe(expectedEnd);
    expect(span.isEmpty).toBe(false);
    if (random() < 0.05) {
      // The upload drained the span: nothing is left to upload until the next add.
      span.clear();
      expect(span.isEmpty).toBe(true);
      expectedBegin = Number.POSITIVE_INFINITY;
      expectedEnd = 0;
    }
  }
});
