// src/webgpu/resources/DirtySpan.ts
var DirtySpan = class {
  constructor() {
    this.begin = Number.POSITIVE_INFINITY;
    this.end = 0;
  }
  /**
   * Marks the slots [begin, end) dirty, widening the span to cover them.
   *
   * Both arguments are slot indices of the table that the caller uploads, so their valid values are
   * `0 <= begin < end <= slot count`. An empty (`end === begin`) or reversed (`end < begin`) range is ignored.
   * Nothing else is validated, because the class does not know the table size: negative indices are a caller bug,
   * and the upload that follows would fail.
   */
  add(begin, end) {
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
};
export {
  DirtySpan
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9yZXNvdXJjZXMvRGlydHlTcGFuLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IEluZGV4IH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuXG4vKipcbiAqIFRoZSB1bmlvbiBvZiB0aGUgdGFibGUgc2xvdHMgW2JlZ2luLCBlbmQpIG1hcmtlZCBkaXJ0eSBzaW5jZSB0aGUgbGFzdCB1cGxvYWQsIHdyaXR0ZW4gaW4gb25lIHF1ZXVlLndyaXRlQnVmZmVyLlxuICpcbiAqIGJlZ2luIGFuZCBlbmQgYXJlIHNsb3QgaW5kaWNlcyAoSW5kZXgpLCBub3QgYnl0ZSBvciB3b3JkIG9mZnNldHM6IHRoZSBjYWxsZXIgc2NhbGVzIHRoZW0gYnkgdGhlIHNsb3Qgc2l6ZS4gSXRcbiAqIGhvbGRzIGEgc2luZ2xlIGNvbnRpZ3VvdXMgc3Bhbiwgbm90IGEgc2V0IG9mIHJhbmdlczogbWFya2luZyBzbG90cyBuZWFyIGJvdGggZW5kcyBvZiBhIHRhYmxlIHVwbG9hZHMgZXZlcnl0aGluZ1xuICogaW4gYmV0d2VlbiBhcyB3ZWxsLiBBbiBlbXB0eSBvciByZXZlcnNlZCByYW5nZSBtYXJrcyBub3RoaW5nLlxuICovXG5leHBvcnQgY2xhc3MgRGlydHlTcGFuIHtcbiAgYmVnaW46IEluZGV4ID0gTnVtYmVyLlBPU0lUSVZFX0lORklOSVRZO1xuICBlbmQ6IEluZGV4ID0gMDtcblxuICAvKipcbiAgICogTWFya3MgdGhlIHNsb3RzIFtiZWdpbiwgZW5kKSBkaXJ0eSwgd2lkZW5pbmcgdGhlIHNwYW4gdG8gY292ZXIgdGhlbS5cbiAgICpcbiAgICogQm90aCBhcmd1bWVudHMgYXJlIHNsb3QgaW5kaWNlcyBvZiB0aGUgdGFibGUgdGhhdCB0aGUgY2FsbGVyIHVwbG9hZHMsIHNvIHRoZWlyIHZhbGlkIHZhbHVlcyBhcmVcbiAgICogYDAgPD0gYmVnaW4gPCBlbmQgPD0gc2xvdCBjb3VudGAuIEFuIGVtcHR5IChgZW5kID09PSBiZWdpbmApIG9yIHJldmVyc2VkIChgZW5kIDwgYmVnaW5gKSByYW5nZSBpcyBpZ25vcmVkLlxuICAgKiBOb3RoaW5nIGVsc2UgaXMgdmFsaWRhdGVkLCBiZWNhdXNlIHRoZSBjbGFzcyBkb2VzIG5vdCBrbm93IHRoZSB0YWJsZSBzaXplOiBuZWdhdGl2ZSBpbmRpY2VzIGFyZSBhIGNhbGxlciBidWcsXG4gICAqIGFuZCB0aGUgdXBsb2FkIHRoYXQgZm9sbG93cyB3b3VsZCBmYWlsLlxuICAgKi9cbiAgYWRkKGJlZ2luOiBJbmRleCwgZW5kOiBJbmRleCkge1xuICAgIGlmIChlbmQgPD0gYmVnaW4pIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKGJlZ2luIDwgdGhpcy5iZWdpbikge1xuICAgICAgdGhpcy5iZWdpbiA9IGJlZ2luO1xuICAgIH1cbiAgICBpZiAoZW5kID4gdGhpcy5lbmQpIHtcbiAgICAgIHRoaXMuZW5kID0gZW5kO1xuICAgIH1cbiAgfVxuXG4gIGdldCBpc0VtcHR5KCkge1xuICAgIHJldHVybiB0aGlzLmVuZCA8PSB0aGlzLmJlZ2luO1xuICB9XG5cbiAgY2xlYXIoKSB7XG4gICAgdGhpcy5iZWdpbiA9IE51bWJlci5QT1NJVElWRV9JTkZJTklUWTtcbiAgICB0aGlzLmVuZCA9IDA7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFTTyxJQUFNLFlBQU4sTUFBZ0I7QUFBQSxFQUFoQjtBQUNMLGlCQUFlLE9BQU87QUFDdEIsZUFBYTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVWIsSUFBSSxPQUFjLEtBQVk7QUFDNUIsUUFBSSxPQUFPLE9BQU87QUFDaEI7QUFBQSxJQUNGO0FBQ0EsUUFBSSxRQUFRLEtBQUssT0FBTztBQUN0QixXQUFLLFFBQVE7QUFBQSxJQUNmO0FBQ0EsUUFBSSxNQUFNLEtBQUssS0FBSztBQUNsQixXQUFLLE1BQU07QUFBQSxJQUNiO0FBQUEsRUFDRjtBQUFBLEVBRUEsSUFBSSxVQUFVO0FBQ1osV0FBTyxLQUFLLE9BQU8sS0FBSztBQUFBLEVBQzFCO0FBQUEsRUFFQSxRQUFRO0FBQ04sU0FBSyxRQUFRLE9BQU87QUFDcEIsU0FBSyxNQUFNO0FBQUEsRUFDYjtBQUNGOyIsCiAgIm5hbWVzIjogW10KfQo=
