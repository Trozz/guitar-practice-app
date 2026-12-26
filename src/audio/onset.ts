import { FFT, hann } from './fft'

const SIZE = 1024
const HOP = 256
/** Clicks from the metronome sit above this band, so they are not heard as playing. */
const BAND: [number, number] = [90, 2400]

/**
 * Finds the start of plucks and strums by looking for sudden growth in the
 * spectrum. Works while older strings are still ringing.
 */
export class OnsetDetector {
  private fft = new FFT(SIZE)
  private window = hann(SIZE)
  private frame = new Float64Array(SIZE)
  private prev: Float64Array[] = []
  private flux: number[] = []
  private reference = 0
  private sinceOnset = Infinity
  private lo: number
  private hi: number
  readonly hop = HOP
  readonly size = SIZE

  constructor(
    private sampleRate: number,
    /** Shortest gap between two onsets, in seconds. */
    public minGap = 0.12,
    /** Growth needed over the recent background to count as an onset. */
    public margin = 0.28,
    /** Hops between the two spectra being compared. Longer suits slow strums. */
    public span = 3,
  ) {
    this.lo = Math.max(1, Math.round((BAND[0] * SIZE) / sampleRate))
    this.hi = Math.round((BAND[1] * SIZE) / sampleRate)
  }

  /** Feed the latest SIZE samples, once per HOP. Returns true on an onset. */
  push(samples: Float32Array, loudEnough: boolean): boolean {
    for (let i = 0; i < SIZE; i++) this.frame[i] = samples[i] * this.window[i]
    const mag = this.fft.magnitudes(this.frame)
    let peak = 0
    for (let k = this.lo; k <= this.hi; k++) peak = Math.max(peak, mag[k])
    // Slow-moving loudness reference, so quiet mics and hot interfaces behave alike.
    this.reference = Math.max(peak, this.reference * 0.9985, 0.05)

    const spec = new Float64Array(this.hi + 1)
    for (let k = this.lo; k <= this.hi; k++) spec[k] = Math.log1p((60 * mag[k]) / this.reference)

    let flux = 0
    const before = this.prev[0]
    if (before) {
      for (let k = this.lo; k <= this.hi; k++) flux += Math.max(0, spec[k] - before[k])
      flux /= this.hi - this.lo + 1
    }
    this.prev.push(spec)
    while (this.prev.length > this.span) this.prev.shift()

    const recent = [...this.flux].sort((a, b) => a - b)
    const median = recent.length ? recent[recent.length >> 1] : 0
    this.flux.push(flux)
    if (this.flux.length > 40) this.flux.shift()

    this.sinceOnset += HOP / this.sampleRate
    // Skip the first moments, while there is no background to compare with.
    const warm = this.flux.length >= 20
    const hit =
      warm && loudEnough && flux > median * 1.6 + this.margin && this.sinceOnset >= this.minGap
    if (hit) this.sinceOnset = 0
    return hit
  }
}
