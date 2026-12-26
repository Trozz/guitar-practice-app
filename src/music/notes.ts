/** Strings are numbered 0 (low E) to 5 (high E) throughout the code. */
export type StringIndex = 0 | 1 | 2 | 3 | 4 | 5
export type Finger = 'I' | 'M' | 'R' | 'L'

export const FINGER_NAMES: Record<Finger, string> = {
  I: 'index',
  M: 'middle',
  R: 'ring',
  L: 'little',
}

export const STRINGS: StringIndex[] = [0, 1, 2, 3, 4, 5]
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64] as const
export const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'] as const
export const STRING_LETTERS = ['E', 'A', 'D', 'G', 'B', 'e'] as const

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export interface Position {
  string: StringIndex
  fret: number
  finger?: Finger
}

export const midiOf = (p: { string: StringIndex; fret: number }) => OPEN_MIDI[p.string] + p.fret
export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const freqToMidi = (freq: number) => 69 + 12 * Math.log2(freq / 440)
export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12
export const noteName = (midi: number) => NOTE_NAMES[pitchClass(Math.round(midi))]
