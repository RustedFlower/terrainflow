/**
 * Binary min-heap over parallel typed arrays.
 *
 * Ordering is total and deterministic: lower f first, then lower h, then
 * lower cell index. The heap stores cell indices itself, so no objects are
 * allocated per push during a search.
 */
export class MinHeap {
  /** @param {number} initialCapacity */
  constructor(initialCapacity = 1024) {
    const cap = Math.max(16, initialCapacity | 0);
    this._idx = new Int32Array(cap);
    this._f = new Float64Array(cap);
    this._h = new Float64Array(cap);
    this.size = 0;
    /** f-value of the entry removed by the most recent pop(). */
    this.lastF = 0;
  }

  clear() {
    this.size = 0;
  }

  _grow() {
    const cap = this._idx.length * 2;
    const idx = new Int32Array(cap);
    const f = new Float64Array(cap);
    const h = new Float64Array(cap);
    idx.set(this._idx);
    f.set(this._f);
    h.set(this._h);
    this._idx = idx;
    this._f = f;
    this._h = h;
  }

  /**
   * @param {number} idx cell index
   * @param {number} f primary key (lower is better)
   * @param {number} h tie-breaker key (lower is better)
   */
  push(idx, f, h) {
    if (this.size === this._idx.length) this._grow();
    const idxArr = this._idx;
    const fArr = this._f;
    const hArr = this._h;
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      const pf = fArr[p];
      const ph = hArr[p];
      // Stop once the parent key is <= the new key.
      if (pf < f || (pf === f && (ph < h || (ph === h && idxArr[p] <= idx)))) {
        break;
      }
      idxArr[i] = idxArr[p];
      fArr[i] = pf;
      hArr[i] = ph;
      i = p;
    }
    idxArr[i] = idx;
    fArr[i] = f;
    hArr[i] = h;
  }

  /** Removes and returns the smallest cell index, or -1 when empty. */
  pop() {
    const idxArr = this._idx;
    const fArr = this._f;
    const hArr = this._h;
    const top = idxArr[0];
    this.lastF = fArr[0];
    const last = --this.size;
    if (last > 0) {
      const li = idxArr[last];
      const lf = fArr[last];
      const lh = hArr[last];
      let i = 0;
      for (;;) {
        let c = (i << 1) + 1;
        if (c >= last) break;
        const r = c + 1;
        if (r < last) {
          const rf = fArr[r];
          const cf = fArr[c];
          if (
            rf < cf ||
            (rf === cf &&
              (hArr[r] < hArr[c] ||
                (hArr[r] === hArr[c] && idxArr[r] < idxArr[c])))
          ) {
            c = r;
          }
        }
        const cf = fArr[c];
        const ch = hArr[c];
        const ci = idxArr[c];
        if (
          cf > lf ||
          (cf === lf && (ch > lh || (ch === lh && ci >= li)))
        ) {
          break;
        }
        idxArr[i] = ci;
        fArr[i] = cf;
        hArr[i] = ch;
        i = c;
      }
      idxArr[i] = li;
      fArr[i] = lf;
      hArr[i] = lh;
    }
    return top;
  }
}
