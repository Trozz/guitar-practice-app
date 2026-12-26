import { useState } from 'react'
import type { ScreenProps } from '../App'
import type { CustomMove } from '../drills'
import { FRET_LEVELS, FRET_PASS_BPM } from '../music/frets'
import { type Finger, FINGER_NAMES, STRING_NAMES, STRINGS, type StringIndex } from '../music/notes'
import { suggestedFretLevel } from '../progress/plan'
import { progress, settings, updateSettings } from '../progress/store'
import { Neck } from '../ui/Neck'
import { BpmControl, Card, PaceChoice } from '../ui/parts'

const FRETS = Array.from({ length: 12 }, (_, i) => i + 1)

function Select<T extends string | number>(props: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      <select value={props.value} onChange={(e) => props.onChange(props.options.find(([v]) => String(v) === e.target.value)![0])}>
        {props.options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
}

export function Frets({ start }: ScreenProps) {
  const p = progress.use()
  const { fretBpm, pace } = settings.use()
  const suggested = suggestedFretLevel(p)
  const [move, setMove] = useState<CustomMove>({ string: 1, from: 1, to: 5, fromFinger: 'I', toFinger: 'I' })
  const set = (patch: Partial<CustomMove>) => setMove((m) => ({ ...m, ...patch }))
  const fingers = (['I', 'M', 'R', 'L'] as Finger[]).map((f) => [f, FINGER_NAMES[f]] as const)
  const frets = FRETS.map((f) => [f, String(f)] as const)

  return (
    <>
      <h1>Frets</h1>
      <div className="row options">
        <PaceChoice />
        {pace === 'beat' && <BpmControl bpm={fretBpm} onChange={(bpm) => updateSettings({ fretBpm: bpm })} />}
      </div>
      <ul className="levels">
        {FRET_LEVELS.map((l, i) => {
          const best = p.fretBests[i]
          return (
            <li key={l.title} className={i === suggested ? 'suggested' : ''}>
              <div>
                <h2>{l.title}{i === suggested && !(best >= FRET_PASS_BPM) && <span className="tag">Up next</span>}</h2>
                <p>{l.detail}</p>
                <p className="quiet">
                  {best ? `Best clean round: ${best} BPM. ` : ''}
                  {best >= FRET_PASS_BPM ? 'Passed' : `Pass with a clean round at ${FRET_PASS_BPM} BPM`}
                </p>
              </div>
              <button type="button" className={i === suggested ? 'primary' : ''} onClick={() => start({ kind: 'fret', level: i })}>
                Practise<span className="sr"> {l.title}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <Card title="Your own move">
        <Neck
          now={{ dots: [{ string: move.string, fret: move.from, finger: move.fromFinger }] }}
          other={{ dots: [{ string: move.string, fret: move.to, finger: move.toFinger }] }}
          frets={Math.max(5, move.from, move.to)}
          label={`${STRING_NAMES[move.string]} string, fret ${move.from} to ${move.to}`}
        />
        <div className="row fields">
          <Select label="String" value={move.string} options={STRINGS.map((s) => [s, STRING_NAMES[s]] as const)} onChange={(v) => set({ string: v as StringIndex })} />
          <Select label="From fret" value={move.from} options={frets} onChange={(from) => set({ from })} />
          <Select label="with" value={move.fromFinger} options={fingers} onChange={(fromFinger) => set({ fromFinger })} />
          <Select label="To fret" value={move.to} options={frets} onChange={(to) => set({ to })} />
          <Select label="with" value={move.toFinger} options={fingers} onChange={(toFinger) => set({ toFinger })} />
          <button type="button" disabled={move.from === move.to} onClick={() => start({ kind: 'custom', move })}>
            Practise this move
          </button>
        </div>
        {move.from === move.to && <p className="quiet">Choose two different frets.</p>}
      </Card>
    </>
  )
}
