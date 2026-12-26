import type { Target } from '../engine/judge'
import { type Finger, midiOf, type StringIndex } from './notes'

export type NoteTarget = Extract<Target, { kind: 'note' }>

export interface FretLevel {
  title: string
  detail: string
  hideNumbers?: boolean
  make: (random: () => number, prefer?: (candidates: NoteTarget[][]) => NoteTarget[]) => NoteTarget[]
}

export const NOTES_PER_ROUND = 8

const note = (string: number, fret: number, finger: Finger): NoteTarget => ({
  kind: 'note',
  string: string as StringIndex,
  fret,
  finger,
})
const pickOne = <T>(xs: T[], random: () => number) => xs[Math.floor(random() * xs.length)]
const ALL = [0, 1, 2, 3, 4, 5]

/** Repeats a short pattern to fill a round. */
const fill = (pattern: NoteTarget[]) =>
  Array.from({ length: NOTES_PER_ROUND }, (_, i) => pattern[i % pattern.length])

const choose =
  (candidates: () => NoteTarget[][]): FretLevel['make'] =>
  (random, prefer) => {
    const all = candidates()
    return prefer ? prefer(all) : pickOne(all, random)
  }

const slides = (jumps: [number, number][], fingers: Finger[]) =>
  ALL.flatMap((s) =>
    jumps.flatMap(([a, b]) => fingers.map((f) => fill([note(s, a, f), note(s, b, f)]))),
  )

export const FRET_LEVELS: FretLevel[] = [
  {
    title: 'One finger per fret',
    detail: 'Frets 1 to 4 on one string',
    make: choose(() =>
      ALL.map((s) =>
        [1, 2, 3, 4, 3, 2, 1, 2].map((f) => note(s, f, (['I', 'M', 'R', 'L'] as const)[f - 1])),
      ),
    ),
  },
  {
    title: 'Short slides',
    detail: 'One finger, two frets at a time',
    make: choose(() => slides([[1, 3], [2, 4], [3, 5]], ['I', 'R'])),
  },
  {
    title: 'Long shifts',
    detail: 'One finger, fret 1 to 5 and back',
    make: choose(() => slides([[1, 5], [1, 4], [2, 5]], ['I'])),
  },
  {
    title: 'Shift and cross',
    detail: 'Move along the neck and change string',
    make: choose(() =>
      [0, 1, 2, 3, 4].flatMap((s) => [
        fill([note(s, 1, 'I'), note(s, 3, 'R'), note(s + 1, 3, 'I'), note(s + 1, 5, 'R')]),
        fill([note(s, 3, 'I'), note(s + 1, 1, 'I'), note(s + 1, 3, 'R'), note(s, 2, 'I')]),
      ]).filter(playable),
    ),
  },
  {
    title: 'Anywhere, from memory',
    detail: 'All strings, fret numbers hidden',
    hideNumbers: true,
    make: (random) => {
      const out: NoteTarget[] = []
      while (out.length < NOTES_PER_ROUND) {
        const last = out.at(-1)
        const s = last
          ? Math.min(5, Math.max(0, last.string + pickOne([-1, 0, 0, 1], random)))
          : pickOne(ALL, random)
        const fret = pickOne([1, 2, 3, 4, 5], random)
        const next = note(s, fret, fret === 5 ? 'L' : (['I', 'M', 'R', 'L'] as const)[fret - 1])
        // The same pitch twice in a row cannot be told apart by ear.
        if (!last || midiOf(last) !== midiOf(next)) out.push(next)
      }
      return out
    },
  },
]

/** Neighbouring notes must differ in pitch, or the app cannot hear the move. */
function playable(notes: NoteTarget[]) {
  return notes.every((n, i) => i === 0 || midiOf(n) !== midiOf(notes[i - 1]))
}

/** Clean round at this speed or faster passes a level. */
export const FRET_PASS_BPM = 70

export const customShift = (string: StringIndex, a: number, b: number, fa: Finger, fb: Finger) =>
  fill([note(string, a, fa), note(string, b, fb)])
