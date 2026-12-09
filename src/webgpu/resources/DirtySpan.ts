/**
 * The union of the table slots [begin, end) marked dirty since the last upload, written in one queue.writeBuffer.
 *
 * It holds a single contiguous span, not a set of ranges: marking slots near both ends of a table uploads everything
 * in between as well.
 */
export class DirtySpan {
  begin = Number.POSITIVE_INFINITY;
  end = 0;

  add(begin: number, end: number) {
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
