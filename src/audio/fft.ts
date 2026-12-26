/** In-place radix-2 FFT. Length must be a power of two. */
export class FFT {
  private cos: Float64Array
  private sin: Float64Array
  private rev: Uint32Array
  private re: Float64Array
  private im: Float64Array

  constructor(readonly size: number) {
    if (size & (size - 1)) throw new Error('FFT size must be a power of two')
    this.cos = new Float64Array(size / 2)
    this.sin = new Float64Array(size / 2)
    for (let i = 0; i < size / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / size)
      this.sin[i] = Math.sin((2 * Math.PI * i) / size)
    }
    const bits = Math.log2(size)
    this.rev = new Uint32Array(size)
    for (let i = 0; i < size; i++) {
      let r = 0
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b)
      this.rev[i] = r
    }
    this.re = new Float64Array(size)
    this.im = new Float64Array(size)
  }

  /** Magnitudes of bins 0..size/2-1. Short input is zero-padded. */
  magnitudes(input: ArrayLike<number>, out = new Float64Array(this.size / 2)): Float64Array {
    const { size, re, im, rev, cos, sin } = this
    for (let i = 0; i < size; i++) {
      re[i] = rev[i] < input.length ? input[rev[i]] : 0
      im[i] = 0
    }
    for (let half = 1; half < size; half *= 2) {
      const step = size / (half * 2)
      for (let i = 0; i < size; i += half * 2) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j
          const b = a + half
          const tr = re[b] * cos[k] + im[b] * sin[k]
          const ti = im[b] * cos[k] - re[b] * sin[k]
          re[b] = re[a] - tr
          im[b] = im[a] - ti
          re[a] += tr
          im[a] += ti
        }
      }
    }
    for (let i = 0; i < size / 2; i++) out[i] = Math.hypot(re[i], im[i])
    return out
  }
}

export function hann(n: number): Float64Array {
  const w = new Float64Array(n)
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))
  return w
}
