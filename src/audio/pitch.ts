export interface Pitch {
  freq: number
  /** 0 (noise) to 1 (perfectly periodic). */
  clarity: number
}

const MIN_FREQ = 72
const MAX_FREQ = 1100
/** Depth below which a dip counts as clearly periodic. */
const CLEAR = 0.15

export const pitchWindow = (sampleRate: number) => Math.round(sampleRate * 0.03) + maxLag(sampleRate)
const maxLag = (sampleRate: number) => Math.ceil(sampleRate / MIN_FREQ) + 2

/** YIN pitch detection on the last `pitchWindow` samples of `buf`. */
export function detectPitch(buf: Float32Array, sampleRate: number): Pitch | null {
  const lags = maxLag(sampleRate)
  const n = Math.round(sampleRate * 0.03)
  const start = buf.length - n - lags
  if (start < 0) return null
  const minLag = Math.floor(sampleRate / MAX_FREQ)

  const d = new Float64Array(lags + 1)
  let running = 0
  let best = -1
  d[0] = 1
  for (let lag = 1; lag <= lags; lag++) {
    let sum = 0
    for (let i = 0; i < n; i++) {
      const diff = buf[start + i] - buf[start + i + lag]
      sum += diff * diff
    }
    running += sum
    d[lag] = running > 0 ? (sum * lag) / running : 1
    // The first clear dip is the pitch. Stop there, as longer lags are only multiples of it.
    if (lag > minLag + 1 && d[lag - 1] < CLEAR && d[lag] > d[lag - 1]) {
      best = lag - 1
      break
    }
  }
  if (best < 0) {
    // No clear dip: take the earliest one that is nearly as deep as the deepest.
    let deepest = Infinity
    for (let lag = minLag; lag < lags; lag++) deepest = Math.min(deepest, d[lag])
    for (let lag = minLag + 1; lag < lags - 1 && best < 0; lag++) {
      if (d[lag] <= d[lag - 1] && d[lag] <= d[lag + 1] && d[lag] < deepest + 0.08) best = lag
    }
  }
  if (best <= minLag || best >= lags - 1) return null

  const [a, b, c] = [d[best - 1], d[best], d[best + 1]]
  const denom = a - 2 * b + c
  const shift = denom > 0 ? (a - c) / (2 * denom) : 0
  return { freq: sampleRate / (best + shift), clarity: Math.max(0, 1 - d[best]) }
}
