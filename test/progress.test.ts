import { describe, expect, it } from 'vitest'
import {
  addAttempt,
  dayKey,
  describeKey,
  emptyProgress,
  moveKey,
  need,
  needsWork,
  pairKey,
  parseProgress,
  type Progress,
  statsFor,
  streak,
} from '../src/progress/model'
import { planSession, preferNeeded, rankedPairs, suggestedChordLevel } from '../src/progress/plan'
import { customShift } from '../src/music/frets'

const add = (p: Progress, key: string, n: number, ms: number, verdict: 'clean' | 'wrong' = 'clean') => {
  for (let i = 0; i < n; i++) p = addAttempt(p, key, { at: 1000 + i, verdict, ms })
  return p
}

describe('stats', () => {
  it('ranks slow and inaccurate moves first', () => {
    let p = add(emptyProgress(), 'Em>Am', 6, 800)
    p = add(p, 'G>C', 6, 3200)
    p = add(p, 'A>D', 6, 1500, 'wrong')
    expect(needsWork(p).map((s) => s.key)).toEqual(['A>D', 'G>C', 'Em>Am'])
    expect(need(p, 'Em>Am')).toBeLessThan(need(p, 'C>G'))
  })
  it('prefers what was heard over what the player marked', () => {
    let p = addAttempt(emptyProgress(), 'Em>Am', { at: 1, verdict: 'wrong', self: true })
    expect(statsFor(p, 'Em>Am')!.accuracy).toBe(0)
    p = addAttempt(p, 'Em>Am', { at: 2, verdict: 'clean', ms: 900 })
    expect(statsFor(p, 'Em>Am')).toMatchObject({ accuracy: 1, tries: 1, ms: 900 })
  })
  it('names moves in plain words', () => {
    const [a, b] = customShift(1, 1, 5, 'I', 'I')
    expect(describeKey(moveKey(a, b))).toBe('A string, fret 1 to 5, index')
    expect(describeKey('Em>Am')).toBe('Em to Am')
    expect(describeKey('0.3R>1.3I')).toBe('low E fret 3 to A fret 3, ring to index')
  })
  it('counts a streak, allowing for today not being done yet', () => {
    const today = new Date(2026, 2, 30, 9)
    const p = emptyProgress()
    for (const d of [27, 28, 29]) p.days[dayKey(new Date(2026, 2, d))] = 60
    expect(streak(p, today)).toBe(3)
    p.days[dayKey(today)] = 60
    expect(streak(p, today)).toBe(4)
    delete p.days['2026-03-28']
    expect(streak(p, today)).toBe(2)
  })
})

describe('import', () => {
  it('round-trips and drops anything malformed', () => {
    const p = add(emptyProgress(), 'Em>Am', 3, 900)
    p.bests['Am+Em'] = 22
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p)
    const bad = { ...p, attempts: { ...p.attempts, '<b>': [{}], 'Em>1.2I': [{ at: 1, verdict: 'clean' }], 'E>A': [{ at: 'x' }] } }
    expect(Object.keys(parseProgress(bad)!.attempts)).toEqual(['Em>Am'])
    for (const junk of [null, 3, [], {}, { version: 2, attempts: {} }]) expect(parseProgress(junk)).toBeNull()
  })
})

describe('session', () => {
  it('starts a beginner on the first level', () => {
    const plan = planSession(emptyProgress(), () => 0.5)
    expect(plan.map((s) => s.kind)).toEqual(['tune', 'fret', 'loop', 'changes', 'changes', 'changes'])
    expect(plan[1]).toMatchObject({ level: 0 })
  })
  it('moves up a level once every pair is quick enough, and favours slow pairs', () => {
    let p = emptyProgress()
    for (const k of [pairKey('Em', 'E'), pairKey('Em', 'Am'), pairKey('E', 'Am')]) p.bests[k] = 25
    for (const k of ['Em>E', 'E>Em', 'Em>Am', 'Am>Em', 'E>Am', 'Am>E']) p = add(p, k, 10, 900)
    expect(suggestedChordLevel(p)).toBe(1)
    p = add(add(p, 'Em>G', 10, 3400), 'G>Em', 10, 3400)
    p = add(add(p, 'Am>C', 10, 800), 'C>Am', 10, 800)
    p = add(add(p, 'A>D', 10, 900), 'D>A', 10, 900)
    expect(rankedPairs(p, () => 0)[0]).toEqual(['Em', 'G'])
  })
  it('picks needed patterns more often', () => {
    const a = customShift(0, 1, 3, 'I', 'I')
    const b = customShift(1, 1, 3, 'I', 'I')
    let p = emptyProgress()
    for (const k of ['0.1I>0.3I', '0.3I>0.1I']) p = add(p, k, 10, 400)
    let hits = 0
    for (let i = 0; i < 100; i++) if (preferNeeded(p, () => i / 100)([a, b]) === b) hits++
    expect(hits).toBeGreaterThan(85)
  })
})
