import type { Heard } from '../audio/analyser'
import { isLeftover, judge, type Target, type Verdict } from './judge'

export type Timing = 'early' | 'on' | 'late'
export interface StepResult {
  verdict: Verdict
  timing?: Timing
  offsetMs?: number
}

export const ON_TIME_MS = 150
/** Sound arrives a little after it is played, so wait before calling a step missed. */
const SETTLE = 0.45

/** One pass through a list of targets, each due on a beat. Times are in seconds. */
export class BeatRound {
  readonly results: (StepResult | null)[]
  private provisional: (StepResult | null)[]
  readonly interval: number
  private early: number
  private late: number

  constructor(
    readonly targets: Target[],
    readonly bpm: number,
    readonly beatsPerStep: number,
    /** When the first target is due. */
    readonly start: number,
  ) {
    this.interval = (60 / bpm) * beatsPerStep
    this.early = Math.min(this.interval * 0.4, 0.5)
    this.late = Math.min(this.interval - this.early, 1.5)
    this.results = targets.map(() => null)
    this.provisional = targets.map(() => null)
  }

  due(i: number) {
    return this.start + i * this.interval
  }

  /** Index of the target being held at `now`, or -1 during the count-in. */
  current(now: number) {
    return Math.min(this.targets.length - 1, Math.floor((now - this.start) / this.interval))
  }

  /** Time after which nothing in this round can change. */
  get end() {
    return this.due(this.targets.length - 1) + this.late + SETTLE
  }

  hear(heard: Heard) {
    const i = Math.floor((heard.time - this.start + this.early) / this.interval)
    if (i < 0 || i >= this.targets.length || this.results[i]) return
    const offset = heard.time - this.due(i)
    if (offset > this.late) return
    const had = this.provisional[i]
    if (had && had.verdict !== 'wrong') return
    const verdict = judge(this.targets[i], heard)
    if (verdict === 'wrong') {
      if (heard.type === 'note' && heard.legato) return
      if (isLeftover(this.targets[i - 1], heard)) return
      if (!had) this.provisional[i] = { verdict }
      return
    }
    const offsetMs = Math.round(offset * 1000)
    const timing = Math.abs(offsetMs) <= ON_TIME_MS ? 'on' : offsetMs < 0 ? 'early' : 'late'
    this.provisional[i] = { verdict, timing, offsetMs }
  }

  /** Settles any targets whose time is up. Returns the indexes settled by this call. */
  tick(now: number): number[] {
    const settled: number[] = []
    this.targets.forEach((_, i) => {
      if (this.results[i]) return
      const p = this.provisional[i]
      const good = p && p.verdict !== 'wrong'
      if (good || now > this.due(i) + this.late + SETTLE) {
        this.results[i] = p ?? { verdict: 'missed' }
        settled.push(i)
      }
    })
    return settled
  }

  get done() {
    return this.results.every(Boolean)
  }
}

export interface RoundScore {
  /** Share of targets played right, clean or messy. */
  right: number
  onTime: number
}

export function scoreRound(results: (StepResult | null)[]): RoundScore {
  const n = Math.max(1, results.length)
  const right = results.filter((r) => r?.verdict === 'clean' || r?.verdict === 'messy')
  return { right: right.length / n, onTime: right.filter((r) => r!.timing === 'on').length / n }
}

export const isCleanRound = (s: RoundScore) => s.right >= 0.9 && s.onTime >= 0.6

export const MIN_BPM = 30
export const MAX_BPM = 180
export const clampBpm = (bpm: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)))

/** Speeds up after two clean rounds at this speed, slows down after a poor one. */
export function adaptBpm(bpm: number, roundsAtBpm: RoundScore[]): number {
  const last = roundsAtBpm.at(-1)
  if (!last) return bpm
  if (last.right < 0.6) return clampBpm(bpm - 6)
  if (roundsAtBpm.length >= 2 && roundsAtBpm.slice(-2).every(isCleanRound)) return clampBpm(bpm + 4)
  return bpm
}
