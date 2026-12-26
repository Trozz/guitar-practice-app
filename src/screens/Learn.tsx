import { useState } from 'react'
import { audio, isHeard, useAudioEvents } from '../audio/io'
import { closestChord, judgeStrum } from '../audio/chord'
import { type ChordName, CHORDS, voicing } from '../music/chords'
import { noteName, STRING_NAMES } from '../music/notes'
import { settings } from '../progress/store'
import { describeShape, Neck } from '../ui/Neck'
import { Stage } from './Stage'

type StringState = 'ok' | 'wrong' | null

/** Untimed practice of one chord, with a string-by-string check. */
export function Learn({ name, onExit }: { name: ChordName; onExit: () => void }) {
  const { listen } = settings.use()
  const [pick, setPick] = useState(0)
  const [mode, setMode] = useState<'look' | 'strum' | 'strings'>('look')
  const [message, setMessage] = useState('')
  const [at, setAt] = useState(0)
  const [states, setStates] = useState<StringState[]>([])
  const chord = CHORDS[name]
  const fingering = chord.fingerings[pick]
  const strings = voicing(name)

  const check = async (m: 'strum' | 'strings') => {
    audio.setMode(m === 'strum' ? 'chord' : 'note')
    if (!(await audio.open())) return
    setMode(m)
    setAt(0)
    setStates([])
    setMessage(m === 'strum' ? 'Strum the chord' : '')
  }
  const nextString = (s: StringState) => {
    setStates((x) => [...x.slice(0, at), s])
    setAt(at + 1)
  }

  useAudioEvents((e) => {
    if (!isHeard(e)) return
    if (mode === 'strum' && e.type === 'strum') {
      const v = judgeStrum(e.strum, name)
      const other = closestChord(e.strum)
      setMessage(
        v === 'clean'
          ? `That is a clean ${name}`
          : v === 'messy'
            ? `That is ${name}, but a string is buzzing or missing`
            : other && other !== name
              ? `That sounded more like ${other}`
              : `That did not sound like ${name} yet`,
      )
    }
    if (mode === 'strings' && e.type === 'note' && !e.legato && at < strings.length) {
      const diff = Math.abs(e.midi - strings[at].midi)
      if (diff === 0 || diff === 12 || diff === 19) {
        setMessage('')
        nextString('ok')
      } else {
        setStates((x) => [...x.slice(0, at), 'wrong'])
        setMessage(`That was ${noteName(e.midi)}. This string should be ${noteName(strings[at].midi)}`)
      }
    }
  })

  const checked = mode === 'strings' && at >= strings.length
  const failed = strings.filter((_, i) => states[i] !== 'ok')

  return (
    <Stage title={chord.fullName} onExit={onExit} onRetry={() => void check('strum')}>
      <div className="headline">
        <p className="target"><strong>{name}</strong></p>
        <p className="tip">
          Press just behind the fret.
          {fingering.muted.length > 0 && ` Do not play the ${fingering.muted.map((s) => STRING_NAMES[s]).join(' or ')} string.`}
        </p>
      </div>
      <Neck now={fingering} label={describeShape(name, fingering)} />
      <div className="playing">
        {mode !== 'strings' && <p className="message" aria-live="polite">{message || '\u00a0'}</p>}
        {mode === 'strings' && (
          <>
            <ol className="strip" aria-label="Strings">
              {strings.map((s, i) => (
                <li key={s.string} className={`${i === at ? 'current' : ''} ${states[i] === 'ok' ? 'clean' : states[i] === 'wrong' ? 'wrong' : ''}`}>
                  <span>{noteName(s.midi)}</span>
                  <small>{STRING_NAMES[s.string]}</small>
                </li>
              ))}
            </ol>
            <p className="message" aria-live="polite">
              {checked
                ? failed.length
                  ? `Work on the ${failed.map((s) => STRING_NAMES[s.string]).join(', ')} string${failed.length > 1 ? 's' : ''}. Press closer to the fret, and keep other fingers clear.`
                  : 'Every string rings. Now strum it.'
                : message || `Pluck the ${STRING_NAMES[strings[at].string]} string`}
            </p>
          </>
        )}
        <div className="row">
          {listen && <button type="button" className="primary" onClick={() => void check('strum')}>Check my strum</button>}
          {listen && <button type="button" onClick={() => void check('strings')}>Check each string</button>}
          {mode === 'strings' && !checked && <button type="button" onClick={() => { setMessage(''); nextString('wrong') }}>It will not ring, skip</button>}
          <button type="button" onClick={() => void audio.play(strings.map((s) => s.midi))}>Hear it</button>
          {chord.fingerings.length > 1 && (
            <button type="button" onClick={() => setPick((pick + 1) % chord.fingerings.length)}>Other fingering</button>
          )}
        </div>
      </div>
    </Stage>
  )
}
