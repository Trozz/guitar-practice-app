import { useRef, useState } from 'react'
import { audio, useAudio, useAudioEvents } from '../audio/io'
import { midiToFreq, OPEN_MIDI, STRING_LETTERS, STRING_NAMES, STRINGS } from '../music/notes'
import { Stage } from './Stage'

const IN_TUNE = 5

export function Tuner({ onExit, onNext }: { onExit: () => void; onNext?: () => void }) {
  const { status } = useAudio()
  const [reading, setReading] = useState<{ string: number; cents: number } | null>(null)
  const [done, setDone] = useState<Set<number>>(new Set())
  const recent = useRef<number[]>([])
  const held = useRef({ string: -1, count: 0 })

  useAudioEvents((e) => {
    if (e.type !== 'pitch' || e.clarity < 0.88) return
    // The middle of a few readings stops the needle twitching.
    recent.current = [...recent.current.slice(-6), e.midi]
    const midi = [...recent.current].sort((a, b) => a - b)[recent.current.length >> 1]
    const string = STRINGS.reduce((a, b) => (Math.abs(OPEN_MIDI[b] - midi) < Math.abs(OPEN_MIDI[a] - midi) ? b : a))
    const cents = Math.round((midi - OPEN_MIDI[string]) * 100)
    setReading({ string, cents })
    const good = Math.abs(cents) <= IN_TUNE
    held.current = good && held.current.string === string ? { string, count: held.current.count + 1 } : { string, count: good ? 1 : 0 }
    if (held.current.count === 25) setDone((d) => new Set(d).add(string))
  })

  const start = () => {
    audio.setMode('tuner')
    void audio.open(true)
  }
  const cents = reading?.cents ?? 0
  const good = reading && Math.abs(cents) <= IN_TUNE

  return (
    <Stage title="Tuner" noKey onExit={onExit} onRetry={start}>
      <div className="tuner">
        {status !== 'on' ? (
          <div className="ready">
            <p>Play one open string at a time. Turn the peg until the marker sits in the middle.</p>
            <button type="button" className="primary big" autoFocus onClick={start}>Start tuner</button>
          </div>
        ) : (
          <>
            <p className="huge">{reading ? STRING_LETTERS[reading.string].toUpperCase() : '–'}</p>
            <p>{reading ? `${STRING_NAMES[reading.string]} string` : 'Play an open string'}</p>
            <div className="needle" aria-hidden="true">
              <span className={good ? 'good' : ''} style={{ left: `${50 + Math.max(-50, Math.min(50, cents)) * 0.98}%` }} />
            </div>
            <p className="message" aria-live="polite">
              {!reading ? '\u00a0' : good ? 'In tune' : cents < 0 ? `${-cents} cents too low. Tighten it` : `${cents} cents too high. Loosen it`}
            </p>
          </>
        )}
        <ol className="strip" aria-label="Strings">
          {STRINGS.map((s) => (
            <li key={s} className={`${reading?.string === s ? 'current' : ''} ${done.has(s) ? 'clean' : ''}`}>
              <button type="button" onClick={() => void audio.play([OPEN_MIDI[s]])} aria-label={`Hear the ${STRING_NAMES[s]} string, ${Math.round(midiToFreq(OPEN_MIDI[s]))} hertz`}>
                <span>{STRING_LETTERS[s].toUpperCase()}</span>
                <small>{done.has(s) ? '✓' : '\u00a0'}</small>
              </button>
            </li>
          ))}
        </ol>
        {onNext && <button type="button" className={done.size === 6 ? 'primary big' : ''} onClick={onNext}>{done.size === 6 ? 'Next' : 'Already in tune, next'}</button>}
      </div>
    </Stage>
  )
}
