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

  /**
   * Marks the slots [begin, end) dirty, widening the span to cover them.
   *
   * Both arguments are slot indices of the table that the caller uploads, so their valid values are
   * `0 <= begin < end <= slot count`. An empty (`end === begin`) or reversed (`end < begin`) range is ignored.
   * Nothing else is validated, because the class does not know the table size: negative indices are a caller bug,
   * and the upload that follows would fail.
   */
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
