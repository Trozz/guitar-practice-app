import type { Target } from './engine/judge'
import { type ChordName, chooseFingerings } from './music/chords'
import { customShift, FRET_LEVELS, type NoteTarget } from './music/frets'
import type { Finger, StringIndex } from './music/notes'
import { pairKey } from './progress/model'
import { preferNeeded } from './progress/plan'
import { progress, recordBest, settings, updateSettings } from './progress/store'
import { BeatDrill } from './screens/BeatDrill'
import { Calibrate } from './screens/Calibrate'
import { Learn } from './screens/Learn'
import { PaceDrill } from './screens/PaceDrill'
import { Session } from './screens/Session'
import { Tuner } from './screens/Tuner'

export interface CustomMove {
  string: StringIndex
  from: number
  to: number
  fromFinger: Finger
  toFinger: Finger
}

export type Drill =
  | { kind: 'fret'; level: number; minutes?: number }
  | { kind: 'custom'; move: CustomMove }
  | { kind: 'loop'; chords: ChordName[]; beatsPerChord: number; hideDiagrams?: boolean; minutes?: number }
  | { kind: 'changes'; pair: [ChordName, ChordName] }
  | { kind: 'learn'; chord: ChordName }
  | { kind: 'tuner' }
  | { kind: 'calibrate' }
  | { kind: 'session' }

const CHANGES_SECONDS = 60
/** Rounds in an untimed "wait for me" drill. */
const WAIT_ROUNDS = 3

export function chordTargets(names: ChordName[]): Target[] {
  const fingerings = chooseFingerings(names)
  return names.map((name, i) => ({ kind: 'chord', name, fingering: fingerings[i] }))
}

/** Repeats a loop until a round is long enough to be worth scoring. */
const loopRound = (names: ChordName[]) => {
  const t = chordTargets(names)
  return Array.from({ length: names.length === 2 ? 6 : names.length * 2 }, (_, i) => t[i % t.length])
}

/** Joins rounds end to end for drills with no beat, making new ones as needed. */
function endless(make: () => Target[]) {
  const list: Target[] = []
  return (i: number) => {
    while (list.length <= i) {
      const next = make()
      const last = list.at(-1)
      const first = next[0]
      // Skip a repeat at the join, as it would not be a move.
      const same =
        last &&
        (last.kind === 'chord'
          ? first.kind === 'chord' && last.name === first.name
          : first.kind === 'note' && last.string === first.string && last.fret === first.fret)
      list.push(...(same ? next.slice(1) : next))
    }
    return list[i]
  }
}

export function DrillScreen({ drill, onExit, onNext }: { drill: Drill; onExit: () => void; onNext?: () => void }) {
  const { pace, listen, fretBpm, chordBpm } = settings.get()
  const nav = { onExit, onNext }
  // Without listening there is nothing to wait for, so those drills keep to a beat.
  const wait = pace === 'wait' && listen

  switch (drill.kind) {
    case 'session':
      return <Session onExit={onExit} />
    case 'tuner':
      return <Tuner {...nav} />
    case 'calibrate':
      return <Calibrate onExit={onExit} />
    case 'learn':
      return <Learn name={drill.chord} onExit={onExit} />

    case 'changes': {
      const [a, b] = drill.pair
      const targets = chordTargets([a, b])
      const key = pairKey(a, b)
      return (
        <PaceDrill
          title={`${a} and ${b} in a minute`}
          intro={`Switch between ${a} and ${b} as many times as you can in one minute. Strum once each time.`}
          targetAt={(i) => targets[i % 2]}
          seconds={CHANGES_SECONDS}
          best={progress.get().bests[key]}
          onScore={(n) => recordBest('bests', key, n)}
          {...nav}
        />
      )
    }

    case 'loop': {
      const title = drill.chords.join(' – ')
      const targets = loopRound(drill.chords)
      if (wait) {
        return (
          <PaceDrill
            title={title}
            intro="Strum each chord once. The next one appears when the app hears it."
            targetAt={endless(() => loopRound(drill.chords))}
            count={targets.length * WAIT_ROUNDS}
            {...nav}
          />
        )
      }
      return (
        <BeatDrill
          title={title}
          intro={`After four beats, strum the first chord. Change every ${drill.beatsPerChord} beats, and strum on the first beat of each.`}
          makeRound={() => ({ targets, beatsPerStep: drill.beatsPerChord })}
          startBpm={chordBpm}
          minutes={drill.minutes ?? 3}
          hideDiagrams={drill.hideDiagrams}
          onBpm={(bpm) => updateSettings({ chordBpm: bpm })}
          {...nav}
        />
      )
    }

    case 'fret':
    case 'custom': {
      const level = drill.kind === 'fret' ? FRET_LEVELS[drill.level] : null
      const m = drill.kind === 'custom' ? drill.move : null
      const make = (): NoteTarget[] =>
        level
          ? level.make(Math.random, preferNeeded(progress.get()))
          : customShift(m!.string, m!.from, m!.to, m!.fromFinger, m!.toFinger)
      const title = level?.title ?? `Fret ${m!.from} to ${m!.to}`
      const frets = Math.max(5, m?.from ?? 0, m?.to ?? 0)
      if (wait) {
        return (
          <PaceDrill
            title={title}
            intro="Play each note once. The next one appears when the app hears it."
            targetAt={endless(make)}
            count={8 * WAIT_ROUNDS}
            frets={frets}
            hideNumbers={level?.hideNumbers}
            {...nav}
          />
        )
      }
      return (
        <BeatDrill
          title={title}
          intro="After four beats, play one note every two beats. Move in time, and land just behind the fret."
          makeRound={() => ({ targets: make(), beatsPerStep: 2 })}
          startBpm={fretBpm}
          minutes={drill.kind === 'fret' ? (drill.minutes ?? 3) : 3}
          frets={frets}
          hideNumbers={level?.hideNumbers}
          onBpm={(bpm) => updateSettings({ fretBpm: bpm })}
          onCleanRound={drill.kind === 'fret' ? (bpm) => recordBest('fretBests', drill.level, bpm) : undefined}
          {...nav}
        />
      )
    }
  }
}

