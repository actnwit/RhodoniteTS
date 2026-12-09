import type { Index } from '../../types/CommonTypes';

/**
 * The union of the table slots [begin, end) marked dirty since the last upload, written in one queue.writeBuffer.
 *
 * begin and end are slot indices (Index), not byte or word offsets: the caller scales them by the slot size. It
 * holds a single contiguous span, not a set of ranges: marking slots near both ends of a table uploads everything
 * in between as well. An empty or reversed range marks nothing.
 */
export class DirtySpan {
  begin: Index = Number.POSITIVE_INFINITY;
  end: Index = 0;

  add(begin: Index, end: Index) {
    if (end <= begin) {
      return;
    }
    if (begin < this.begin) {
      this.begin = begin;
    }
    if (end > this.end) {
      this.end = end;
    }
  }

  get isEmpty() {
    return this.end <= this.begin;
  }

  clear() {
    this.begin = Number.POSITIVE_INFINITY;
    this.end = 0;
  }
}
