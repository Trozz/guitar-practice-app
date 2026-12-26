import { describe, expect, it } from 'vitest'
import { Analyser, type AnalyserEvent, type HeardNote, type HeardStrum, type ListenMode } from '../src/audio/analyser'
import { closestChord, judgeStrum } from '../src/audio/chord'
import { pluck } from '../src/audio/pluck'
import { CHORD_NAMES, type ChordName, voicing } from '../src/music/chords'
import { midiToFreq } from '../src/music/notes'

const RATE = 48000

function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
interface Sound {
  midi: number
  at: number
  until?: number
  gain?: number
}
function render(sounds: Sound[], seconds: number, extra?: (t: number) => number) {
  const random = seeded(42)
  const out = new Float32Array(Math.round(seconds * RATE))
  for (let i = 0; i < out.length; i++) out[i] = (random() - 0.5) * 0.001 + (extra?.(i / RATE) ?? 0)
  for (const { midi, at, until = seconds, gain = 0.4 } of sounds) {
    const x = pluck(midiToFreq(midi), until - at, RATE, random)
    const start = Math.round(at * RATE)
    for (let i = 0; i < x.length && start + i < out.length; i++) out[start + i] += gain * x[i]
  }
  return out
}
function listen(samples: Float32Array, mode: ListenMode) {
  const events: AnalyserEvent[] = []
  const a = new Analyser(RATE, (e) => events.push(e), mode)
  for (let i = 0; i + 512 <= samples.length; i += 512) a.feed(samples.subarray(i, i + 512), (i + 512) / RATE)
  return events
}
const strum = (name: ChordName, at: number, until?: number): Sound[] =>
  voicing(name).map((v, i) => ({ midi: v.midi, at: at + i * 0.012, until, gain: 0.25 }))

describe('single notes', () => {
  const midis = [41, 45, 43, 50, 54, 59, 64, 69]
  const sounds = midis.map((midi, i) => ({ midi, at: 0.4 + i * 0.5, until: 0.88 + i * 0.5 }))

  it('hears each note once, at the right time', () => {
    const notes = listen(render(sounds, 5), 'note').filter((e): e is HeardNote => e.type === 'note')
    expect(notes.map((n) => n.midi)).toEqual(midis)
    notes.forEach((n, i) => expect(Math.abs(n.time - sounds[i].at)).toBeLessThan(0.025))
  })

  it('ignores the metronome click', () => {
    const click = (t: number) => {
      const x = (t % 0.5) / 0.03
      return x < 1 ? 0.3 * Math.sin(Math.PI * x) ** 2 * Math.sin(2 * Math.PI * 4200 * t) : 0
    }
    expect(listen(render([], 3, click), 'note').filter((e) => e.type === 'note' || e.type === 'onset')).toEqual([])
  })

  it('hears nothing in near silence', () => {
    expect(listen(render([], 2), 'note').filter((e) => e.type !== 'level')).toEqual([])
  })
})

describe('chords', () => {
  it.each(CHORD_NAMES)('recognises %s and nothing else', (name) => {
    const heard = listen(render(strum(name, 0.3), 1.2), 'chord').filter((e): e is HeardStrum => e.type === 'strum')
    expect(heard).toHaveLength(1)
    expect(closestChord(heard[0].strum)).toBe(name)
    for (const other of CHORD_NAMES) {
      const verdict = judgeStrum(heard[0].strum, other)
      if (other === name) expect(verdict).not.toBe('wrong')
      else expect(verdict).toBe('wrong')
    }
  })

  it('does not take a single string for a chord', () => {
    const heard = listen(render([{ midi: 40, at: 0.3 }], 1.2), 'chord').filter((e): e is HeardStrum => e.type === 'strum')
    for (const h of heard) expect(judgeStrum(h.strum, 'Em')).toBe('wrong')
  })
})
