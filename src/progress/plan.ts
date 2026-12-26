import { CHORD_LEVELS, type ChordName } from '../music/chords'
import { FRET_LEVELS, FRET_PASS_BPM, type NoteTarget } from '../music/frets'
import { chordLevelPassed, moveKey, need, pairKey, type Progress } from './model'

type Pair = [ChordName, ChordName]
export type SessionStep =
  | { kind: 'tune' }
  | { kind: 'fret'; level: number; minutes: number }
  | { kind: 'loop'; chords: ChordName[]; beatsPerChord: number; minutes: number }
  | { kind: 'changes'; pair: Pair; toBeat?: number }

const firstOpen = (n: number, passed: (i: number) => boolean) => {
  for (let i = 0; i < n; i++) if (!passed(i)) return i
  return n - 1
}
export const suggestedFretLevel = (p: Progress) =>
  firstOpen(FRET_LEVELS.length, (i) => (p.fretBests[i] ?? 0) >= FRET_PASS_BPM)
export const suggestedChordLevel = (p: Progress) =>
  firstOpen(CHORD_LEVELS.length, (i) => chordLevelPassed(p, i))

const pairNeed = (p: Progress, [a, b]: Pair) =>
  (need(p, `${a}>${b}`) + need(p, `${b}>${a}`)) / 2

/** Pairs worth practising now: the current level plus everything already met. */
export function rankedPairs(p: Progress, random = Math.random): Pair[] {
  const level = suggestedChordLevel(p)
  const seen = new Set<string>()
  return CHORD_LEVELS.slice(0, level + 1)
    .flatMap((l, i) =>
      l.pairs.map((pair) => ({
        pair,
        // Older levels come back less often. The small random part varies the sessions.
        score: pairNeed(p, pair) + (i === level ? 0.15 : 0) + random() * 0.1,
      })),
    )
    .sort((a, b) => b.score - a.score)
    .filter(({ pair }) => {
      const k = pairKey(...pair)
      return seen.has(k) ? false : seen.add(k)
    })
    .map(({ pair }) => pair)
}

/** Picks a pattern with a bias towards the moves that need most work. */
export const preferNeeded =
  (p: Progress, random = Math.random) =>
  (candidates: NoteTarget[][]): NoteTarget[] => {
    const weights = candidates.map((c) => {
      const moves = c.slice(1).map((n, i) => need(p, moveKey(c[i], n)))
      return (moves.reduce((a, b) => a + b, 0) / moves.length + 0.05) ** 2
    })
    let r = random() * weights.reduce((a, b) => a + b, 0)
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i]
      if (r <= 0) return candidates[i]
    }
    return candidates.at(-1)!
  }

/** A session of about ten minutes. */
export function planSession(p: Progress, random = Math.random): SessionStep[] {
  const pairs = rankedPairs(p, random)
  const [slowest, second] = pairs
  const withBest = Object.keys(p.bests)
    .map((k) => k.split('+') as Pair)
    .filter((pair) => pairKey(...pair) !== pairKey(...slowest) && pairKey(...pair) !== pairKey(...second))
  const again = withBest.length ? withBest[Math.floor(random() * withBest.length)] : (pairs[2] ?? slowest)
  return [
    { kind: 'tune' },
    { kind: 'fret', level: suggestedFretLevel(p), minutes: 3 },
    { kind: 'loop', chords: slowest, beatsPerChord: 4, minutes: 2 },
    { kind: 'changes', pair: slowest },
    { kind: 'changes', pair: second },
    { kind: 'changes', pair: again, toBeat: p.bests[pairKey(...again)] },
  ]
}
