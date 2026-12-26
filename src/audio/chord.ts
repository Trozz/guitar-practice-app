import { CHORD_NAMES, type ChordName, chordPitchClasses, voicing } from '../music/chords'
import { freqToMidi, midiToFreq, pitchClass } from '../music/notes'
import { FFT, hann } from './fft'

const LOW = 40 // E2
const HIGH = 76 // E5, the highest note the model may explain
const TOP = 88 // highest semitone band measured
const HARMONICS = 7

/** How strongly each note from E2 upwards was heard in one strum. */
export interface Strum {
  /** Activation per MIDI note, index 0 = E2. Scaled so the largest is 1. */
  notes: Float64Array
}

/** Seconds of sound used, and how long after the start of the strum to begin. */
export const CHORD_WINDOW = 0.26
export const CHORD_SKIP = 0.07

let templates: Float64Array[] | null = null
function noteTemplates(): Float64Array[] {
  if (templates) return templates
  templates = []
  for (let m = LOW; m <= HIGH; m++) {
    const t = new Float64Array(TOP - LOW + 1)
    let norm = 0
    for (let h = 1; h <= HARMONICS; h++) {
      const midi = freqToMidi(midiToFreq(m) * h)
      const band = Math.round(midi) - LOW
      if (band < t.length) t[band] += 0.75 ** (h - 1)
    }
    for (const v of t) norm += v * v
    for (let i = 0; i < t.length; i++) t[i] /= Math.sqrt(norm)
    templates.push(t)
  }
  return templates
}

const cache = new Map<number, { fft: FFT; kernel: Float64Array; step: number }>()

/** Low-pass and drop the sample rate, which makes the low strings cheap to resolve. */
function decimate(x: Float32Array, sampleRate: number) {
  let c = cache.get(sampleRate)
  if (!c) {
    const step = Math.max(1, Math.floor(sampleRate / 5500))
    const taps = 16 * step + 1
    const kernel = new Float64Array(taps)
    const w = hann(taps)
    let sum = 0
    for (let i = 0; i < taps; i++) {
      const t = (i - (taps - 1) / 2) / step
      kernel[i] = (t === 0 ? 1 : Math.sin(Math.PI * t * 0.8) / (Math.PI * t * 0.8)) * w[i]
      sum += kernel[i]
    }
    for (let i = 0; i < taps; i++) kernel[i] /= sum
    c = { fft: new FFT(8192), kernel, step }
    cache.set(sampleRate, c)
  }
  const { kernel, step } = c
  const n = Math.floor((x.length - kernel.length) / step)
  const y = new Float64Array(Math.max(0, n))
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = 0; k < kernel.length; k++) s += x[i * step + k] * kernel[k]
    y[i] = s
  }
  return { y, rate: sampleRate / step, fft: c.fft }
}

/** Works out which notes were sounding in a strum. */
export function analyseStrum(samples: Float32Array, sampleRate: number): Strum {
  const { y, rate, fft } = decimate(samples, sampleRate)
  const w = hann(y.length)
  for (let i = 0; i < y.length; i++) y[i] *= w[i]
  const mag = fft.magnitudes(y)

  // Loudest partial near each semitone, compressed so soft strings still count.
  const bands = new Float64Array(TOP - LOW + 1)
  for (let b = 0; b < bands.length; b++) {
    const f = midiToFreq(LOW + b)
    const from = Math.floor(((f * 2 ** (-0.45 / 12)) * fft.size) / rate)
    const to = Math.ceil(((f * 2 ** (0.45 / 12)) * fft.size) / rate)
    for (let k = from; k <= to && k < mag.length - 1; k++) {
      // Only count real peaks, not the skirts of a louder neighbour.
      if (mag[k] >= mag[k - 1] && mag[k] >= mag[k + 1]) bands[b] = Math.max(bands[b], mag[k])
    }
  }
  let max = 1e-9
  for (const v of bands) max = Math.max(max, v)
  for (let b = 0; b < bands.length; b++) bands[b] = Math.sqrt(bands[b] / max)

  // Explain the bands as a sum of notes with harmonics (non-negative least squares).
  const T = noteTemplates()
  const notes = new Float64Array(T.length).fill(0.5)
  const target = T.map((t) => t.reduce((s, v, i) => s + v * bands[i], 0))
  const gram = T.map((a) => T.map((b) => a.reduce((s, v, i) => s + v * b[i], 0)))
  for (let it = 0; it < 150; it++) {
    for (let i = 0; i < notes.length; i++) {
      let denom = 1e-9
      for (let j = 0; j < notes.length; j++) denom += gram[i][j] * notes[j]
      notes[i] *= target[i] / denom
    }
  }
  const top = Math.max(...notes, 1e-9)
  for (let i = 0; i < notes.length; i++) notes[i] /= top
  return { notes }
}

/** How well a strum fits a chord, roughly 0 to 1. */
export function chordScore(strum: Strum, name: ChordName): number {
  const chroma = new Float64Array(12)
  let total = 0
  strum.notes.forEach((v, i) => {
    chroma[pitchClass(LOW + i)] += v
    total += v
  })
  const tones = chordPitchClasses(name)
  const inside = tones.reduce((s, pc) => s + chroma[pc], 0) / total
  const weakest = Math.min(...tones.map((pc) => chroma[pc] / total))
  return inside * 0.7 + Math.min(1, weakest / 0.12) * 0.3
}

const MIN_SCORE = 0.45
const RIVAL_MARGIN = 0.1

export type SoundVerdict = 'clean' | 'messy' | 'wrong'

export function judgeStrum(strum: Strum, expected: ChordName): SoundVerdict {
  const score = chordScore(strum, expected)
  let rival = 0
  for (const name of CHORD_NAMES) {
    if (name !== expected) rival = Math.max(rival, chordScore(strum, name))
  }
  const strings = voicing(expected)
  const heard = strings.filter((s) => strum.notes[s.midi - LOW] > 0.12).length
  // One or two strings are not a chord, even if their notes belong to it.
  if (heard < 3) return 'wrong'
  // Unsure cases go in the player's favour.
  if (score < MIN_SCORE || rival > score + RIVAL_MARGIN) return 'wrong'
  return heard >= strings.length - 1 && score > 0.75 && score >= rival ? 'clean' : 'messy'
}

/** The best matching chord, for the "I heard" message. */
export function closestChord(strum: Strum): ChordName | null {
  let best: ChordName | null = null
  let bestScore = 0.6
  for (const name of CHORD_NAMES) {
    const s = chordScore(strum, name)
    if (s > bestScore) [best, bestScore] = [name, s]
  }
  return best
}
