import type { Heard } from '../audio/analyser'
import type { SoundVerdict } from '../audio/chord'
import { isLeftover, judge, type Target } from './judge'

export interface WaitOutcome {
  verdict: SoundVerdict
  /** Seconds since the previous accepted sound, once there is one. */
  took: number | null
  from: Target | null
  to: Target
}

/** Moves on only when the right thing is heard. Used by "wait for me" and one-minute changes. */
export class WaitRun {
  index = 0
  private lastTime: number | null = null
  /** Wrong tries at the current target. */
  tries = 0

  constructor(private targetAt: (i: number) => Target) {}

  get target() {
    return this.targetAt(this.index)
  }
  get previous(): Target | null {
    return this.index > 0 ? this.targetAt(this.index - 1) : null
  }

  /** Returns null when the sound should be ignored. */
  hear(heard: Heard): WaitOutcome | null {
    if (this.lastTime !== null && heard.time <= this.lastTime) return null
    const { target: to, previous: from } = this
    const verdict = judge(to, heard)
    if (verdict === 'wrong') {
      if (heard.type === 'note' && heard.legato) return null
      if (isLeftover(from ?? undefined, heard)) return null
      this.tries++
      return { verdict, took: null, from, to }
    }
    const took = this.lastTime === null ? null : heard.time - this.lastTime
    this.lastTime = heard.time
    this.index++
    this.tries = 0
    return { verdict, took, from, to }
  }

  /** Move on without a result. */
  skip() {
    this.index++
    this.tries = 0
    this.lastTime = null
  }
}
