import { useEffect, useRef, useState } from 'react'
import { audio, isHeard, useAudioEvents, useFrame } from '../audio/io'
import type { Target } from '../engine/judge'
import { WaitRun } from '../engine/wait'
import { closestChord } from '../audio/chord'
import { describeChange } from '../music/chords'
import { noteName } from '../music/notes'
import { recordMove, recordTime, settings } from '../progress/store'
import { Neck } from '../ui/Neck'
import { seconds } from '../ui/parts'
import { shapeOf, shortName, Stage, targetHint, targetName, VERDICT_WORDS } from './Stage'

interface Props {
  title: string
  intro: string
  /** Targets in order, for as long as the drill lasts. */
  targetAt: (i: number) => Target
  /** A timed drill counts changes. An untimed one stops after `count` targets. */
  seconds?: number
  count?: number
  best?: number
  hideNumbers?: boolean
  frets?: number
  /** Called with the number of changes. Returns true for a new best. */
  onScore?: (changes: number) => boolean
  onExit: () => void
  onNext?: () => void
}

const LEAD_IN = 3

/** Drills where the player sets the pace: "wait for me" and one-minute changes. */
export function PaceDrill(props: Props) {
  const { listen } = settings.use()
  const [phase, setPhase] = useState<'ready' | 'lead' | 'playing' | 'count' | 'done'>('ready')
  const [run, setRun] = useState(() => new WaitRun(props.targetAt))
  const [clock, setClock] = useState(0)
  const [message, setMessage] = useState('')
  const [changes, setChanges] = useState(0)
  const [isBest, setIsBest] = useState(false)
  const times = useRef<number[]>([])
  const start = useRef<number | null>(null)
  const [, redraw] = useState(0)

  const mode = run.target.kind === 'chord' ? 'chord' : 'note'
  const live = phase === 'lead' || phase === 'playing'

  const begin = async () => {
    audio.setMode(mode)
    if (!(await audio.open())) return
    setRun(new WaitRun(props.targetAt))
    setChanges(0)
    setMessage('')
    times.current = []
    start.current = audio.now() + LEAD_IN
    setClock(LEAD_IN)
    setPhase('lead')
  }

  const end = (total: number) => {
    if (start.current !== null) recordTime(audio.now() - start.current)
    start.current = null
    setChanges(total)
    setIsBest(props.onScore?.(total) ?? false)
    setPhase('done')
  }

  const advance = (made: number) => {
    setChanges(made)
    if (props.count && made >= props.count - 1) end(made)
  }

  useFrame((now) => {
    if (start.current === null) return
    const t = now - start.current
    if (phase === 'lead') {
      if (t >= 0) setPhase('playing')
      else if (Math.ceil(-t) !== clock) setClock(Math.ceil(-t))
      return
    }
    if (!props.seconds) return
    const left = Math.max(0, Math.ceil(props.seconds - t))
    if (left !== clock) setClock(left)
    if (left === 0) {
      if (listen) end(changes)
      else setPhase('count')
    }
  }, live)

  useAudioEvents((e) => {
    if (phase !== 'playing' || !listen || !isHeard(e) || e.time < (start.current ?? Infinity)) return
    const out = run.hear(e)
    if (!out) return
    if (out.verdict === 'wrong') {
      const heard = e.type === 'strum' ? closestChord(e.strum) : noteName(e.midi)
      setMessage(heard && heard !== shortName(out.to) ? `That sounded like ${heard}` : 'Not quite. Try again')
      return
    }
    if (out.from) {
      recordMove(out.from, out.to, out.verdict, out.took)
      if (out.took) times.current.push(out.took)
    }
    setMessage(out.took ? `${VERDICT_WORDS[out.verdict]}, ${seconds(out.took * 1000)}` : VERDICT_WORDS[out.verdict])
    // The first accepted sound starts the count, so it is not a change.
    advance(run.index - 1)
    redraw((n) => n + 1)
  })

  const tap = () => {
    run.skip()
    advance(run.index - 1)
    redraw((n) => n + 1)
  }

  const leave = () => {
    if (start.current !== null && phase === 'playing') recordTime(audio.now() - start.current)
    start.current = null
    void audio.resume()
    props.onExit()
  }
  useEffect(() => {
    if (listen || phase !== 'playing') return
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      e.preventDefault()
      tap()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  if (phase === 'done') {
    const sorted = [...times.current].sort((a, b) => a - b)
    const middle = sorted[sorted.length >> 1]
    return (
      <Stage title={props.title} noKey onExit={leave}>
        <div className="summary">
          {props.seconds ? (
            <>
              <p className="huge">{changes}</p>
              <p>changes in {props.seconds} seconds</p>
              <p>{isBest ? `New best. It was ${props.best}.` : props.best ? `Your best is ${Math.max(props.best, changes)}.` : 'That is your first score for this pair.'}</p>
            </>
          ) : (
            <>
              <p className="huge">{middle ? seconds(middle * 1000) : changes}</p>
              <p>{middle ? 'for a typical move' : 'moves played'}</p>
            </>
          )}
          <div className="row">
            {props.onNext ? (
              <button type="button" className="primary big" autoFocus onClick={props.onNext}>Next</button>
            ) : (
              <button type="button" className="primary big" autoFocus onClick={() => void begin()}>Go again</button>
            )}
            <button type="button" onClick={leave}>Finish</button>
          </div>
        </div>
      </Stage>
    )
  }

  const { target, previous } = run
  const from = phase === 'playing' ? previous : null
  const upcoming = props.targetAt(run.index + 1)
  const tip =
    target.kind === 'chord'
      ? from?.kind === 'chord'
        ? describeChange(from.fingering, target.fingering)
        : upcoming.kind === 'chord'
          ? describeChange(target.fingering, upcoming.fingering)
          : ''
      : targetHint(target)

  return (
    <Stage title={props.title} live={live} onExit={leave} onRetry={() => void begin()}>
      <div className="headline">
        <p className="target">
          <strong>{target.kind === 'chord' ? target.name : `Fret ${target.fret}`}</strong>
          <span className="then" aria-label="then">→</span>
          <span>{shortName(upcoming)}</span>
        </p>
        <p className="tip">{tip}</p>
      </div>
      <Neck
        now={shapeOf(target)}
        other={from ? shapeOf(from) : shapeOf(upcoming)}
        otherIs={from ? 'previous' : 'next'}
        frets={props.frets}
        hideNumbers={props.hideNumbers}
        label={targetName(target)}
      />
      {phase === 'ready' && (
        <div className="ready">
          <p>{props.intro}{props.best ? ` Your best is ${props.best}.` : ''}</p>
          <button type="button" className="primary big" autoFocus onClick={() => void begin()}>Start</button>
        </div>
      )}
      {phase === 'lead' && <p className="huge lead">{clock}</p>}
      {phase === 'playing' && (
        <div className="playing">
          <p className="tally">
            {props.seconds && <span><b>{clock}</b> seconds left</span>}
            <span><b>{changes}</b> {props.seconds ? 'changes' : `of ${(props.count ?? 1) - 1} moves`}</span>
          </p>
          {listen ? (
            <p className="message" aria-live="polite">{message || (target.kind === 'chord' ? 'Strum when you are ready' : 'Play when you are ready')}</p>
          ) : (
            <button type="button" className="primary big" onClick={tap}>Got it</button>
          )}
        </div>
      )}
      {phase === 'count' && (
        <div className="ready">
          <p>How many clean changes did you make?</p>
          <div className="row">
            <button type="button" className="round" aria-label="Fewer" onClick={() => setChanges((c) => Math.max(0, c - 1))}>−</button>
            <output className="count">{changes}</output>
            <button type="button" className="round" aria-label="More" onClick={() => setChanges((c) => c + 1)}>+</button>
            <button type="button" className="primary" onClick={() => end(changes)}>Save</button>
          </div>
        </div>
      )}
    </Stage>
  )
}
