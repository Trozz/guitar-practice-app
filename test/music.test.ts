import { describe, expect, it } from 'vitest'
import {
  CHORD_LEVELS,
  CHORD_NAMES,
  type ChordName,
  CHORDS,
  chooseFingerings,
  chordPitchClasses,
  describeChange,
  fingerMoves,
  voicing,
} from '../src/music/chords'
import { customShift, FRET_LEVELS, NOTES_PER_ROUND } from '../src/music/frets'
import { midiOf, noteName, STRINGS } from '../src/music/notes'

const tones: Record<ChordName, string[]> = {
  Em: ['E', 'G', 'B'],
  E: ['E', 'G#', 'B'],
  Am: ['A', 'C', 'E'],
  A: ['A', 'C#', 'E'],
  D: ['D', 'F#', 'A'],
  Dm: ['D', 'F', 'A'],
  C: ['C', 'E', 'G'],
  G: ['G', 'B', 'D'],
}

describe('chords', () => {
  it.each(CHORD_NAMES)('%s is made of the right notes, whichever fingering is used', (name) => {
    expect(chordPitchClasses(name).map(noteName).sort()).toEqual([...tones[name]].sort())
    const shape = (i: number) =>
      STRINGS.map((s) => CHORDS[name].fingerings[i].dots.find((d) => d.string === s)?.fret ?? 0)
    CHORDS[name].fingerings.forEach((f, i) => {
      expect(shape(i)).toEqual(shape(0))
      expect(new Set(f.dots.map((d) => d.finger)).size).toBe(f.dots.length)
      expect(f.muted).toEqual(CHORDS[name].fingerings[0].muted)
    })
  })

  it('voices G across all six strings', () => {
    expect(voicing('G').map((v) => v.midi)).toEqual([43, 47, 50, 55, 59, 67])
  })

  const staying = (a: ChordName, b: ChordName) => {
    const [x, y] = chooseFingerings([a, b])
    return fingerMoves(x, y)
      .filter((m) => m.kind === 'stay')
      .map((m) => m.finger)
  }
  it('keeps fingers down where a change allows it', () => {
    expect(staying('Em', 'Am')).toEqual(['M'])
    expect(staying('Em', 'E')).toEqual(['M', 'R'])
    expect(staying('Am', 'C')).toEqual(['I', 'M'])
    expect(staying('A', 'D')).toEqual(['I'])
    expect(staying('Em', 'G').length).toBe(1)
  })

  it('describes each kind of change', () => {
    const say = (a: ChordName, b: ChordName) => {
      const [x, y] = chooseFingerings([a, b])
      return describeChange(x, y)
    }
    expect(say('Am', 'C')).toBe('Keep your index and middle fingers down.')
    expect(say('E', 'Am')).toBe('Move the whole shape across one string, towards the thin strings.')
    expect(say('Am', 'E')).toContain('thick strings')
  })

  it('uses one fingering per chord within a loop', () => {
    for (const level of CHORD_LEVELS)
      for (const loop of level.loops) {
        const picked = chooseFingerings(loop)
        loop.forEach((n, i) => expect(picked[i]).toBe(picked[loop.indexOf(n)]))
      }
  })
})

describe('fret drills', () => {
  it('never repeats a pitch, stays in range and fills a round', () => {
    for (const level of FRET_LEVELS)
      for (let seed = 0; seed < 60; seed++) {
        let x = seed + 1
        const random = () => (x = (x * 16807) % 2147483647) / 2147483647
        const notes = level.make(random)
        expect(notes).toHaveLength(NOTES_PER_ROUND)
        notes.forEach((n, i) => {
          expect(n.fret).toBeGreaterThanOrEqual(1)
          expect(n.fret).toBeLessThanOrEqual(5)
          expect(STRINGS).toContain(n.string)
          if (i) expect(midiOf(n)).not.toBe(midiOf(notes[i - 1]))
        })
      }
  })
  it('builds a custom shift', () => {
    expect(customShift(1, 1, 5, 'I', 'I').slice(0, 3).map((n) => n.fret)).toEqual([1, 5, 1])
  })
})
