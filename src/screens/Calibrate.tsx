import { useRef, useState } from 'react'
import { audio, useAudioEvents, useFrame } from '../audio/io'
import { settings, updateSettings } from '../progress/store'
import { Stage } from './Stage'

const BPM = 80
const LEAD = 4
const TAPS = 12

/** Measures the delay between a beat and the sound of the player hitting it. */
export function Calibrate({ onExit }: { onExit: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done' | 'unclear'>('ready')
  const [beat, setBeat] = useState(-1)
  const [result, setResult] = useState(0)
  const start = useRef(0)
  const offsets = useRef<number[]>([])
  const interval = 60 / BPM

  const begin = async () => {
    audio.setMode('note')
    if (!(await audio.open(true))) return
    offsets.current = []
    start.current = audio.now() + 0.3
    audio.scheduleClicks(start.current, BPM, LEAD + TAPS, 4)
    setPhase('playing')
  }

  useAudioEvents((e) => {
    if (e.type !== 'onset' || phase !== 'playing') return
    // Undo the saved delay, as this measures it from scratch.
    const raw = e.time + audio.latencyMs / 1000 - start.current
    // Delay is nearly always positive, so look further after each beat than before it.
    const n = Math.floor((raw + interval * 0.3) / interval)
    if (n >= LEAD && n < LEAD + TAPS) offsets.current.push(raw - n * interval)
  })

  useFrame((now) => {
    const b = Math.floor((now - start.current) / interval)
    if (b !== beat) setBeat(b)
    if (now < start.current + (LEAD + TAPS) * interval + 0.5) return
    const sorted = [...offsets.current].sort((x, y) => x - y)
    const q = (p: number) => sorted[Math.round((sorted.length - 1) * p)]
    if (sorted.length < 7 || q(0.75) - q(0.25) > 0.12) return setPhase('unclear')
    setResult(Math.round(q(0.5) * 1000))
    setPhase('done')
  }, phase === 'playing')

  const save = () => {
    const { label } = audio.getState()
    updateSettings({ latency: { ...settings.get().latency, [label]: result } })
    onExit()
  }
  const leave = () => {
    audio.stopClicks()
    void audio.resume()
    onExit()
  }

  return (
    <Stage title="Match the timing" noKey live={phase === 'playing'} onExit={leave} onRetry={() => void begin()}>
      <div className="tuner">
        {phase === 'ready' && (
          <div className="ready">
            <p>After four beats, pluck any open string once on every beat, twelve times. This tells the app how long sound takes to reach it.</p>
            <button type="button" className="primary big" autoFocus onClick={() => void begin()}>Start</button>
          </div>
        )}
        {phase === 'playing' && (
          <>
            <p className="huge">{beat < 0 ? '–' : beat < LEAD ? beat + 1 : 'Pluck'}</p>
            <div className="beats" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => <span key={i} className={beat >= 0 && beat % 4 === i ? 'on' : ''} />)}
            </div>
          </>
        )}
        {phase === 'done' && (
          <div className="ready">
            <p className="huge">{result} ms</p>
            <p>
              {result > 350
                ? 'That is a long delay. If you are using Bluetooth headphones, switch to wired ones or the speaker and try again.'
                : 'The app will allow for this delay when it judges your timing.'}
            </p>
            <div className="row">
              <button type="button" className="primary big" autoFocus onClick={save}>Save</button>
              <button type="button" onClick={() => void begin()}>Try again</button>
            </div>
          </div>
        )}
        {phase === 'unclear' && (
          <div className="ready">
            <p>That was too uneven to measure. Pluck one string firmly, once per beat, and check the level bar moves.</p>
            <button type="button" className="primary big" autoFocus onClick={() => void begin()}>Try again</button>
          </div>
        )}
      </div>
    </Stage>
  )
}
