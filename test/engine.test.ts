import { describe, expect, it } from 'vitest'
import type { HeardNote } from '../src/audio/analyser'
import { adaptBpm, BeatRound, isCleanRound, scoreRound } from '../src/engine/beat'
import { WaitRun } from '../src/engine/wait'
import { customShift } from '../src/music/frets'
import { midiOf } from '../src/music/notes'

const targets = customShift(1, 1, 5, 'I', 'I').slice(0, 4)
const play = (time: number, midi: number, legato = false): HeardNote => ({
  type: 'note',
  time,
  midi,
  cents: 0,
  clarity: 0.98,
  legato,
})
const [low, high] = targets.map(midiOf)

describe('BeatRound', () => {
  // 60 BPM, 2 beats a note, first due at 10 seconds.
  const round = () => new BeatRound(targets, 60, 2, 10)

  it('grades timing and misses', () => {
    const r = round()
    r.hear(play(10.05, low))
    r.hear(play(11.7, high))
    r.hear(play(14.6, low))
    r.tick(30)
    expect(r.results.map((x) => x!.timing ?? x!.verdict)).toEqual(['on', 'early', 'late', 'missed'])
    expect(r.results[1]!.offsetMs).toBe(-300)
    expect(r.done).toBe(true)
  })

  it('lets a wrong note be put right, but not the other way round', () => {
    const r = round()
    r.hear(play(9.9, low + 1))
    r.hear(play(10.4, low))
    r.hear(play(10.8, low + 1))
    r.tick(11.9)
    expect(r.results[0]).toMatchObject({ verdict: 'clean', timing: 'late' })
  })

  it('ignores the previous note still being played, and ringing strings', () => {
    const r = round()
    r.hear(play(10, low))
    r.hear(play(11.6, low))
    r.hear(play(11.7, 45, true))
    r.hear(play(12, high))
    r.tick(12.1)
    expect(r.results[1]).toMatchObject({ verdict: 'clean', timing: 'on' })
  })

  it('does not call a miss before the sound could have arrived', () => {
    const r = round()
    r.tick(11.3)
    expect(r.results[0]).toBeNull()
    r.tick(12)
    expect(r.results[0]).toEqual({ verdict: 'missed' })
  })
})

describe('speed', () => {
  const clean = { right: 1, onTime: 1 }
  it('rises after two clean rounds and falls after a poor one', () => {
    expect(adaptBpm(50, [clean])).toBe(50)
    expect(adaptBpm(50, [clean, clean])).toBe(54)
    expect(adaptBpm(50, [clean, { right: 0.5, onTime: 0.5 }])).toBe(44)
    expect(adaptBpm(32, [{ right: 0, onTime: 0 }])).toBe(30)
  })
  it('scores a round', () => {
    const s = scoreRound([{ verdict: 'clean', timing: 'on' }, { verdict: 'messy', timing: 'late' }, { verdict: 'missed' }, null])
    expect(s).toEqual({ right: 0.5, onTime: 0.25 })
    expect(isCleanRound(s)).toBe(false)
  })
})

describe('WaitRun', () => {
  it('moves on only for the right note and times the move', () => {
    const w = new WaitRun((i) => targets[i % targets.length])
    expect(w.hear(play(1, low))).toMatchObject({ verdict: 'clean', took: null, from: null })
    expect(w.hear(play(1.3, low))).toBeNull()
    expect(w.hear(play(1.6, high + 1))).toMatchObject({ verdict: 'wrong' })
    expect(w.tries).toBe(1)
    const out = w.hear(play(2.5, high))!
    expect(out.took).toBeCloseTo(1.5)
    expect(w.index).toBe(2)
  })
  it('accepts a slide without a new pluck', () => {
    const w = new WaitRun((i) => targets[i % targets.length])
    w.hear(play(1, low))
    expect(w.hear(play(1.5, high, true))).toMatchObject({ verdict: 'clean' })
  })
})
