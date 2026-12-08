// src/webgpu/resources/RangeAllocator.ts
var RangeAllocator = class {
  /**
   * @param capacity - The size of the region in bytes
   */
  constructor(capacity) {
    /** Sorted, non-overlapping, non-adjacent free ranges. */
    this.IK = [];
    this.JK = [];
    this.KK = 0;
    this.Gy = capacity;
    if (capacity > 0) {
      this.IK.push(0);
      this.JK.push(capacity);
    }
  }
  /** The size of the region in bytes. */
  get capacity() {
    return this.Gy;
  }
  /** The total size of the allocated ranges in bytes. */
  get usedSize() {
    return this.KK;
  }
  /** Whether no range is allocated. */
  get isEmpty() {
    return this.KK === 0;
  }
  /**
   * Allocates a range.
   * @param size - The size in bytes
   * @param alignment - The alignment of the returned offset in bytes
   * @returns The offset of the range, or -1 if no free range is large enough
   */
  allocate(size, alignment) {
    const offsets = this.IK;
    const sizes = this.JK;
    for (let i = 0; i < offsets.length; i++) {
      const freeOffset = offsets[i];
      const freeSize = sizes[i];
      const alignedOffset = Math.ceil(freeOffset / alignment) * alignment;
      const padding = alignedOffset - freeOffset;
      if (padding + size > freeSize) {
        continue;
      }
      const tailOffset = alignedOffset + size;
      const tailSize = freeOffset + freeSize - tailOffset;
      const replacementOffsets = [];
      const replacementSizes = [];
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
      this.KK += size;
      return alignedOffset;
    }
    return -1;
  }
  /**
   * Releases a range returned by allocate().
   * @param offset - The offset of the range
   * @param size - The size of the range in bytes
   */
  release(offset, size) {
    const offsets = this.IK;
    const sizes = this.JK;
    let low = 0;
    let high = offsets.length;
    while (low < high) {
      const mid = low + high >> 1;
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
    this.KK -= size;
  }
  /** The free ranges as [offset, size] pairs, for tests and debugging. */
  getFreeRanges() {
    return this.IK.map((offset, i) => [offset, this.JK[i]]);
  }
};
export {
  RangeAllocator
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9yZXNvdXJjZXMvUmFuZ2VBbGxvY2F0b3IudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qKlxuICogQSBmaXJzdC1maXQgYWxsb2NhdG9yIG9mIGJ5dGUgcmFuZ2VzIHdpdGhpbiBhIGZpeGVkLXNpemUgcmVnaW9uLlxuICpcbiAqIEZyZWUgcmFuZ2VzIGFyZSBrZXB0IHNvcnRlZCBieSBvZmZzZXQgYW5kIG1lcmdlZCB3aXRoIHRoZWlyIG5laWdoYm9ycyBvbiByZWxlYXNlLCBzbyB0aGUgcmVnaW9uIGRvZXNcbiAqIG5vdCBmcmFnbWVudCBpbnRvIHVudXNhYmxlIHBpZWNlcyB3aGVuIHJhbmdlcyBhcmUgYWxsb2NhdGVkIGFuZCByZWxlYXNlZCByZXBlYXRlZGx5LlxuICogSXQgZG9lcyBub3QgdG91Y2ggYW55IEdQVSByZXNvdXJjZTsgV2ViR3B1QnVmZmVyQXJlbmEgdXNlcyBpdCB0byBzdWItYWxsb2NhdGUgbGFyZ2UgR1BVIGJ1ZmZlcnMuXG4gKi9cbmV4cG9ydCBjbGFzcyBSYW5nZUFsbG9jYXRvciB7XG4gIHByaXZhdGUgcmVhZG9ubHkgX19jYXBhY2l0eTogbnVtYmVyO1xuICAvKiogU29ydGVkLCBub24tb3ZlcmxhcHBpbmcsIG5vbi1hZGphY2VudCBmcmVlIHJhbmdlcy4gKi9cbiAgcHJpdmF0ZSBfX2ZyZWVPZmZzZXRzOiBudW1iZXJbXSA9IFtdO1xuICBwcml2YXRlIF9fZnJlZVNpemVzOiBudW1iZXJbXSA9IFtdO1xuICBwcml2YXRlIF9fdXNlZFNpemUgPSAwO1xuXG4gIC8qKlxuICAgKiBAcGFyYW0gY2FwYWNpdHkgLSBUaGUgc2l6ZSBvZiB0aGUgcmVnaW9uIGluIGJ5dGVzXG4gICAqL1xuICBjb25zdHJ1Y3RvcihjYXBhY2l0eTogbnVtYmVyKSB7XG4gICAgdGhpcy5fX2NhcGFjaXR5ID0gY2FwYWNpdHk7XG4gICAgaWYgKGNhcGFjaXR5ID4gMCkge1xuICAgICAgdGhpcy5fX2ZyZWVPZmZzZXRzLnB1c2goMCk7XG4gICAgICB0aGlzLl9fZnJlZVNpemVzLnB1c2goY2FwYWNpdHkpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBUaGUgc2l6ZSBvZiB0aGUgcmVnaW9uIGluIGJ5dGVzLiAqL1xuICBnZXQgY2FwYWNpdHkoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX2NhcGFjaXR5O1xuICB9XG5cbiAgLyoqIFRoZSB0b3RhbCBzaXplIG9mIHRoZSBhbGxvY2F0ZWQgcmFuZ2VzIGluIGJ5dGVzLiAqL1xuICBnZXQgdXNlZFNpemUoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5fX3VzZWRTaXplO1xuICB9XG5cbiAgLyoqIFdoZXRoZXIgbm8gcmFuZ2UgaXMgYWxsb2NhdGVkLiAqL1xuICBnZXQgaXNFbXB0eSgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fX3VzZWRTaXplID09PSAwO1xuICB9XG5cbiAgLyoqXG4gICAqIEFsbG9jYXRlcyBhIHJhbmdlLlxuICAgKiBAcGFyYW0gc2l6ZSAtIFRoZSBzaXplIGluIGJ5dGVzXG4gICAqIEBwYXJhbSBhbGlnbm1lbnQgLSBUaGUgYWxpZ25tZW50IG9mIHRoZSByZXR1cm5lZCBvZmZzZXQgaW4gYnl0ZXNcbiAgICogQHJldHVybnMgVGhlIG9mZnNldCBvZiB0aGUgcmFuZ2UsIG9yIC0xIGlmIG5vIGZyZWUgcmFuZ2UgaXMgbGFyZ2UgZW5vdWdoXG4gICAqL1xuICBhbGxvY2F0ZShzaXplOiBudW1iZXIsIGFsaWdubWVudDogbnVtYmVyKTogbnVtYmVyIHtcbiAgICBjb25zdCBvZmZzZXRzID0gdGhpcy5fX2ZyZWVPZmZzZXRzO1xuICAgIGNvbnN0IHNpemVzID0gdGhpcy5fX2ZyZWVTaXplcztcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG9mZnNldHMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGZyZWVPZmZzZXQgPSBvZmZzZXRzW2ldO1xuICAgICAgY29uc3QgZnJlZVNpemUgPSBzaXplc1tpXTtcbiAgICAgIGNvbnN0IGFsaWduZWRPZmZzZXQgPSBNYXRoLmNlaWwoZnJlZU9mZnNldCAvIGFsaWdubWVudCkgKiBhbGlnbm1lbnQ7XG4gICAgICBjb25zdCBwYWRkaW5nID0gYWxpZ25lZE9mZnNldCAtIGZyZWVPZmZzZXQ7XG4gICAgICBpZiAocGFkZGluZyArIHNpemUgPiBmcmVlU2l6ZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHRhaWxPZmZzZXQgPSBhbGlnbmVkT2Zmc2V0ICsgc2l6ZTtcbiAgICAgIGNvbnN0IHRhaWxTaXplID0gZnJlZU9mZnNldCArIGZyZWVTaXplIC0gdGFpbE9mZnNldDtcbiAgICAgIC8vIFJlcGxhY2UgdGhlIGZyZWUgcmFuZ2Ugd2l0aCB0aGUgcGFkZGluZyBiZWZvcmUgYW5kIHRoZSByZW1haW5kZXIgYWZ0ZXIgdGhlIGFsbG9jYXRpb24uXG4gICAgICBjb25zdCByZXBsYWNlbWVudE9mZnNldHM6IG51bWJlcltdID0gW107XG4gICAgICBjb25zdCByZXBsYWNlbWVudFNpemVzOiBudW1iZXJbXSA9IFtdO1xuICAgICAgaWYgKHBhZGRpbmcgPiAwKSB7XG4gICAgICAgIHJlcGxhY2VtZW50T2Zmc2V0cy5wdXNoKGZyZWVPZmZzZXQpO1xuICAgICAgICByZXBsYWNlbWVudFNpemVzLnB1c2gocGFkZGluZyk7XG4gICAgICB9XG4gICAgICBpZiAodGFpbFNpemUgPiAwKSB7XG4gICAgICAgIHJlcGxhY2VtZW50T2Zmc2V0cy5wdXNoKHRhaWxPZmZzZXQpO1xuICAgICAgICByZXBsYWNlbWVudFNpemVzLnB1c2godGFpbFNpemUpO1xuICAgICAgfVxuICAgICAgb2Zmc2V0cy5zcGxpY2UoaSwgMSwgLi4ucmVwbGFjZW1lbnRPZmZzZXRzKTtcbiAgICAgIHNpemVzLnNwbGljZShpLCAxLCAuLi5yZXBsYWNlbWVudFNpemVzKTtcbiAgICAgIHRoaXMuX191c2VkU2l6ZSArPSBzaXplO1xuICAgICAgcmV0dXJuIGFsaWduZWRPZmZzZXQ7XG4gICAgfVxuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWxlYXNlcyBhIHJhbmdlIHJldHVybmVkIGJ5IGFsbG9jYXRlKCkuXG4gICAqIEBwYXJhbSBvZmZzZXQgLSBUaGUgb2Zmc2V0IG9mIHRoZSByYW5nZVxuICAgKiBAcGFyYW0gc2l6ZSAtIFRoZSBzaXplIG9mIHRoZSByYW5nZSBpbiBieXRlc1xuICAgKi9cbiAgcmVsZWFzZShvZmZzZXQ6IG51bWJlciwgc2l6ZTogbnVtYmVyKSB7XG4gICAgY29uc3Qgb2Zmc2V0cyA9IHRoaXMuX19mcmVlT2Zmc2V0cztcbiAgICBjb25zdCBzaXplcyA9IHRoaXMuX19mcmVlU2l6ZXM7XG4gICAgLy8gSW5kZXggb2YgdGhlIGZpcnN0IGZyZWUgcmFuZ2UgYWZ0ZXIgdGhlIHJlbGVhc2VkIG9uZS5cbiAgICBsZXQgbG93ID0gMDtcbiAgICBsZXQgaGlnaCA9IG9mZnNldHMubGVuZ3RoO1xuICAgIHdoaWxlIChsb3cgPCBoaWdoKSB7XG4gICAgICBjb25zdCBtaWQgPSAobG93ICsgaGlnaCkgPj4gMTtcbiAgICAgIGlmIChvZmZzZXRzW21pZF0gPCBvZmZzZXQpIHtcbiAgICAgICAgbG93ID0gbWlkICsgMTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGhpZ2ggPSBtaWQ7XG4gICAgICB9XG4gICAgfVxuICAgIGNvbnN0IG5leHQgPSBsb3c7XG4gICAgY29uc3QgcHJldiA9IG5leHQgLSAxO1xuICAgIGNvbnN0IG1lcmdlc1ByZXYgPSBwcmV2ID49IDAgJiYgb2Zmc2V0c1twcmV2XSArIHNpemVzW3ByZXZdID09PSBvZmZzZXQ7XG4gICAgY29uc3QgbWVyZ2VzTmV4dCA9IG5leHQgPCBvZmZzZXRzLmxlbmd0aCAmJiBvZmZzZXQgKyBzaXplID09PSBvZmZzZXRzW25leHRdO1xuICAgIGlmIChtZXJnZXNQcmV2ICYmIG1lcmdlc05leHQpIHtcbiAgICAgIHNpemVzW3ByZXZdICs9IHNpemUgKyBzaXplc1tuZXh0XTtcbiAgICAgIG9mZnNldHMuc3BsaWNlKG5leHQsIDEpO1xuICAgICAgc2l6ZXMuc3BsaWNlKG5leHQsIDEpO1xuICAgIH0gZWxzZSBpZiAobWVyZ2VzUHJldikge1xuICAgICAgc2l6ZXNbcHJldl0gKz0gc2l6ZTtcbiAgICB9IGVsc2UgaWYgKG1lcmdlc05leHQpIHtcbiAgICAgIG9mZnNldHNbbmV4dF0gPSBvZmZzZXQ7XG4gICAgICBzaXplc1tuZXh0XSArPSBzaXplO1xuICAgIH0gZWxzZSB7XG4gICAgICBvZmZzZXRzLnNwbGljZShuZXh0LCAwLCBvZmZzZXQpO1xuICAgICAgc2l6ZXMuc3BsaWNlKG5leHQsIDAsIHNpemUpO1xuICAgIH1cbiAgICB0aGlzLl9fdXNlZFNpemUgLT0gc2l6ZTtcbiAgfVxuXG4gIC8qKiBUaGUgZnJlZSByYW5nZXMgYXMgW29mZnNldCwgc2l6ZV0gcGFpcnMsIGZvciB0ZXN0cyBhbmQgZGVidWdnaW5nLiAqL1xuICBnZXRGcmVlUmFuZ2VzKCk6IFtudW1iZXIsIG51bWJlcl1bXSB7XG4gICAgcmV0dXJuIHRoaXMuX19mcmVlT2Zmc2V0cy5tYXAoKG9mZnNldCwgaSkgPT4gW29mZnNldCwgdGhpcy5fX2ZyZWVTaXplc1tpXV0pO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBT08sSUFBTSxpQkFBTixNQUFxQjtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBVTFCLFlBQVksVUFBa0I7QUFQOUI7QUFBQSxTQUFRQSxLQUEwQixDQUFDO0FBQ25DLFNBQVFDLEtBQXdCLENBQUM7QUFDakMsU0FBUUMsS0FBYTtBQU1uQixTQUFLQyxLQUFhO0FBQ2xCLFFBQUksV0FBVyxHQUFHO0FBQ2hCLFdBQUtILEdBQWMsS0FBSyxDQUFDO0FBQ3pCLFdBQUtDLEdBQVksS0FBSyxRQUFRO0FBQUEsSUFDaEM7QUFBQSxFQUNGO0FBQUE7QUFBQSxFQUdBLElBQUksV0FBbUI7QUFDckIsV0FBTyxLQUFLRTtBQUFBLEVBQ2Q7QUFBQTtBQUFBLEVBR0EsSUFBSSxXQUFtQjtBQUNyQixXQUFPLEtBQUtEO0FBQUEsRUFDZDtBQUFBO0FBQUEsRUFHQSxJQUFJLFVBQW1CO0FBQ3JCLFdBQU8sS0FBS0EsT0FBZTtBQUFBLEVBQzdCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxTQUFTLE1BQWMsV0FBMkI7QUFDaEQsVUFBTSxVQUFVLEtBQUtGO0FBQ3JCLFVBQU0sUUFBUSxLQUFLQztBQUNuQixhQUFTLElBQUksR0FBRyxJQUFJLFFBQVEsUUFBUSxLQUFLO0FBQ3ZDLFlBQU0sYUFBYSxRQUFRLENBQUM7QUFDNUIsWUFBTSxXQUFXLE1BQU0sQ0FBQztBQUN4QixZQUFNLGdCQUFnQixLQUFLLEtBQUssYUFBYSxTQUFTLElBQUk7QUFDMUQsWUFBTSxVQUFVLGdCQUFnQjtBQUNoQyxVQUFJLFVBQVUsT0FBTyxVQUFVO0FBQzdCO0FBQUEsTUFDRjtBQUNBLFlBQU0sYUFBYSxnQkFBZ0I7QUFDbkMsWUFBTSxXQUFXLGFBQWEsV0FBVztBQUV6QyxZQUFNLHFCQUErQixDQUFDO0FBQ3RDLFlBQU0sbUJBQTZCLENBQUM7QUFDcEMsVUFBSSxVQUFVLEdBQUc7QUFDZiwyQkFBbUIsS0FBSyxVQUFVO0FBQ2xDLHlCQUFpQixLQUFLLE9BQU87QUFBQSxNQUMvQjtBQUNBLFVBQUksV0FBVyxHQUFHO0FBQ2hCLDJCQUFtQixLQUFLLFVBQVU7QUFDbEMseUJBQWlCLEtBQUssUUFBUTtBQUFBLE1BQ2hDO0FBQ0EsY0FBUSxPQUFPLEdBQUcsR0FBRyxHQUFHLGtCQUFrQjtBQUMxQyxZQUFNLE9BQU8sR0FBRyxHQUFHLEdBQUcsZ0JBQWdCO0FBQ3RDLFdBQUtDLE1BQWM7QUFDbkIsYUFBTztBQUFBLElBQ1Q7QUFDQSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQU9BLFFBQVEsUUFBZ0IsTUFBYztBQUNwQyxVQUFNLFVBQVUsS0FBS0Y7QUFDckIsVUFBTSxRQUFRLEtBQUtDO0FBRW5CLFFBQUksTUFBTTtBQUNWLFFBQUksT0FBTyxRQUFRO0FBQ25CLFdBQU8sTUFBTSxNQUFNO0FBQ2pCLFlBQU0sTUFBTyxNQUFNLFFBQVM7QUFDNUIsVUFBSSxRQUFRLEdBQUcsSUFBSSxRQUFRO0FBQ3pCLGNBQU0sTUFBTTtBQUFBLE1BQ2QsT0FBTztBQUNMLGVBQU87QUFBQSxNQUNUO0FBQUEsSUFDRjtBQUNBLFVBQU0sT0FBTztBQUNiLFVBQU0sT0FBTyxPQUFPO0FBQ3BCLFVBQU0sYUFBYSxRQUFRLEtBQUssUUFBUSxJQUFJLElBQUksTUFBTSxJQUFJLE1BQU07QUFDaEUsVUFBTSxhQUFhLE9BQU8sUUFBUSxVQUFVLFNBQVMsU0FBUyxRQUFRLElBQUk7QUFDMUUsUUFBSSxjQUFjLFlBQVk7QUFDNUIsWUFBTSxJQUFJLEtBQUssT0FBTyxNQUFNLElBQUk7QUFDaEMsY0FBUSxPQUFPLE1BQU0sQ0FBQztBQUN0QixZQUFNLE9BQU8sTUFBTSxDQUFDO0FBQUEsSUFDdEIsV0FBVyxZQUFZO0FBQ3JCLFlBQU0sSUFBSSxLQUFLO0FBQUEsSUFDakIsV0FBVyxZQUFZO0FBQ3JCLGNBQVEsSUFBSSxJQUFJO0FBQ2hCLFlBQU0sSUFBSSxLQUFLO0FBQUEsSUFDakIsT0FBTztBQUNMLGNBQVEsT0FBTyxNQUFNLEdBQUcsTUFBTTtBQUM5QixZQUFNLE9BQU8sTUFBTSxHQUFHLElBQUk7QUFBQSxJQUM1QjtBQUNBLFNBQUtDLE1BQWM7QUFBQSxFQUNyQjtBQUFBO0FBQUEsRUFHQSxnQkFBb0M7QUFDbEMsV0FBTyxLQUFLRixHQUFjLElBQUksQ0FBQyxRQUFRLE1BQU0sQ0FBQyxRQUFRLEtBQUtDLEdBQVksQ0FBQyxDQUFDLENBQUM7QUFBQSxFQUM1RTtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2ZyZWVPZmZzZXRzIiwgIl9fZnJlZVNpemVzIiwgIl9fdXNlZFNpemUiLCAiX19jYXBhY2l0eSJdCn0K
