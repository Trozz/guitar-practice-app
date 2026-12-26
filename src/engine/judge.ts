import type { Heard } from '../audio/analyser'
import { judgeStrum, type SoundVerdict } from '../audio/chord'
import type { ChordName, Fingering } from '../music/chords'
import { type Finger, midiOf, type StringIndex } from '../music/notes'

export type Target =
  | { kind: 'note'; string: StringIndex; fret: number; finger?: Finger }
  | { kind: 'chord'; name: ChordName; fingering: Fingering }

export type Verdict = SoundVerdict | 'missed'

const CLEAN_CLARITY = 0.86
const CLEAN_CENTS = 40

export function judge(target: Target, heard: Heard): SoundVerdict {
  if (target.kind === 'chord') {
    return heard.type === 'strum' ? judgeStrum(heard.strum, target.name) : 'wrong'
  }
  if (heard.type !== 'note') return 'wrong'
  const diff = Math.abs(heard.midi - midiOf(target))
  // Pitch detection sometimes lands an octave (12) or an octave and a fifth (19)
  // away on a bright string. The right fret is far more likely than that jump.
  if (diff !== 0 && diff !== 12 && diff !== 19) return 'wrong'
  return heard.clarity >= CLEAN_CLARITY && Math.abs(heard.cents) <= CLEAN_CENTS ? 'clean' : 'messy'
}

export const sameTarget = (a: Target, b: Target) =>
  a.kind === 'chord'
    ? b.kind === 'chord' && a.name === b.name
    : b.kind === 'note' && a.string === b.string && a.fret === b.fret

/** True if a sound is best explained by the previous target still being played. */
export const isLeftover = (previous: Target | undefined, heard: Heard) =>
  !!previous && judge(previous, heard) !== 'wrong'
