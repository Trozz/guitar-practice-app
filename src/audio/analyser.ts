import { freqToMidi } from '../music/notes'
import { analyseStrum, CHORD_SKIP, CHORD_WINDOW, type Strum } from './chord'
import { OnsetDetector } from './onset'
import { detectPitch, pitchWindow } from './pitch'

export type ListenMode = 'note' | 'chord' | 'tuner'

export interface HeardNote {
  type: 'note'
  time: number
  midi: number
  cents: number
  clarity: number
  /** Pitch changed without a new pluck, as in a slide or a string left ringing. */
  legato: boolean
}
export interface HeardStrum {
  type: 'strum'
  time: number
  strum: Strum
}
export type Heard = HeardNote | HeardStrum
export type AnalyserEvent =
  | Heard
  | { type: 'level'; db: number; clipping: boolean }
  | { type: 'pitch'; midi: number; clarity: number }
  | { type: 'onset'; time: number }

const GATE_DB = -52
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-7))

/**
 * Turns a stream of samples into notes, strums and level readings. Has no
 * knowledge of browsers or devices, so it can be tested with recorded sound.
 */
export class Analyser {
  private buf: Float32Array
  private fill = 0
  private hop: Float32Array
  private now = 0
  private hops = 0
  private onsets: OnsetDetector
  private floor = -70
  private pendingNote: number | null = null
  private pendingStrum: number | null = null
  private stable = { midi: -1, count: 0, cents: 0, clarity: 0, since: 0 }
  private current = -1
  private window: number

  constructor(
    private sampleRate: number,
    private emit: (e: AnalyserEvent) => void,
    private mode: ListenMode = 'note',
  ) {
    this.onsets = new OnsetDetector(sampleRate)
    this.window = pitchWindow(sampleRate)
    this.buf = new Float32Array(Math.ceil(sampleRate * (CHORD_WINDOW + CHORD_SKIP + 0.15)))
    this.hop = new Float32Array(this.onsets.hop)
    this.setMode(mode)
  }

  setMode(mode: ListenMode) {
    this.mode = mode
    // A slow strum spreads over many milliseconds and must count once.
    this.onsets.minGap = mode === 'chord' ? 0.28 : 0.12
    // Strums over ringing strings change the sound less suddenly than single plucks.
    this.onsets.margin = mode === 'chord' ? 0.14 : 0.24
    this.onsets.span = mode === 'chord' ? 6 : 3
    this.pendingNote = this.pendingStrum = null
    this.stable.count = 0
    this.current = -1
  }

  /** `endTime` is the time of the last sample, in seconds. */
  feed(samples: Float32Array, endTime: number) {
    let left = samples.length
    for (const s of samples) {
      this.hop[this.fill++] = s
      left--
      if (this.fill === this.hop.length) {
        this.fill = 0
        this.buf.copyWithin(0, this.hop.length)
        this.buf.set(this.hop, this.buf.length - this.hop.length)
        this.now = endTime - left / this.sampleRate
        this.step()
      }
    }
  }

  private step() {
    this.hops++
    const recent = this.buf.subarray(this.buf.length - this.onsets.size)
    let sum = 0
    let peak = 0
    for (const s of recent) {
      sum += s * s
      peak = Math.max(peak, Math.abs(s))
    }
    const level = db(Math.sqrt(sum / recent.length))
    // The noise floor drops at once and creeps up slowly, so held notes do not raise it.
    const perHop = this.onsets.hop / this.sampleRate
    this.floor = Math.min(level, this.floor + 0.7 * perHop, -40)
    this.floor = Math.max(this.floor, -90)
    const loud = level > Math.max(GATE_DB, this.floor + 9)

    if (this.hops % 8 === 0) this.emit({ type: 'level', db: level, clipping: peak > 0.985 })

    if (this.onsets.push(recent, loud)) {
      // The jump shows up about half an analysis frame before the newest sample.
      const time = this.now - (this.onsets.size * 0.4) / this.sampleRate
      this.emit({ type: 'onset', time })
      if (this.mode === 'chord') this.pendingStrum ??= time
      else {
        this.pendingNote = time
        this.stable.count = 0
      }
    }

    if (this.mode === 'chord') this.stepStrum()
    else if (this.hops % 2 === 0) this.stepPitch(loud)
  }

  private stepStrum() {
    if (this.pendingStrum === null) return
    const start = this.pendingStrum + CHORD_SKIP
    const end = start + CHORD_WINDOW
    if (this.now < end) return
    const to = this.buf.length - Math.round((this.now - end) * this.sampleRate)
    const from = Math.max(0, to - Math.round(CHORD_WINDOW * this.sampleRate))
    const strum = analyseStrum(this.buf.slice(from, to), this.sampleRate)
    this.emit({ type: 'strum', time: this.pendingStrum, strum })
    this.pendingStrum = null
  }

  private stepPitch(loud: boolean) {
    // Give up on a pluck that never settles into a note.
    if (this.pendingNote !== null && this.now - this.pendingNote > 0.5) this.pendingNote = null
    if (!loud) {
      this.stable.count = 0
      return
    }
    // Wait until the window holds only sound from after the pluck.
    if (this.pendingNote !== null && this.now - this.pendingNote < this.window / this.sampleRate) return

    const p = detectPitch(this.buf, this.sampleRate)
    if (!p || p.clarity < 0.75) {
      this.stable.count = 0
      return
    }
    const midi = freqToMidi(p.freq)
    this.emit({ type: 'pitch', midi, clarity: p.clarity })
    const s = this.stable
    const near = Math.round(midi)
    if (s.count && s.midi === near) {
      s.count++
      s.cents = (midi - near) * 100
      s.clarity = Math.max(s.clarity, p.clarity)
    } else {
      this.stable = { midi: near, count: 1, cents: (midi - near) * 100, clarity: p.clarity, since: this.now }
      return
    }
    const plucked = this.pendingNote !== null
    // Without a pluck, ask for a steadier reading before believing it.
    if (s.count < (plucked ? 3 : 6)) return
    if (!plucked && s.midi === this.current) return
    const time = this.pendingNote ?? s.since - this.window / this.sampleRate / 2
    this.pendingNote = null
    this.current = s.midi
    this.emit({
      type: 'note',
      time,
      midi: s.midi,
      cents: s.cents,
      clarity: s.clarity,
      legato: !plucked,
    })
  }
}
