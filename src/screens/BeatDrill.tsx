import { useEffect, useRef, useState } from 'react'
import { audio, isHeard, useAudioEvents, useFrame } from '../audio/io'
import { adaptBpm, BeatRound, isCleanRound, type RoundScore, scoreRound } from '../engine/beat'
import type { SoundVerdict } from '../audio/chord'
import type { Target } from '../engine/judge'
import { describeChange } from '../music/chords'
import { recordMove, recordTime, settings } from '../progress/store'
import { Neck } from '../ui/Neck'
import { BpmControl } from '../ui/parts'
import { shapeOf, shortName, Stage, StepStrip, targetHint, targetName, VERDICT_WORDS } from './Stage'

export interface RoundSpec {
  targets: Target[]
  beatsPerStep: number
}
interface Props {
  title: string
  intro: string
  makeRound: () => RoundSpec
  startBpm: number
  minutes: number
  hideNumbers?: boolean
  /** Show diagrams only for targets that went wrong last time. */
  hideDiagrams?: boolean
  frets?: number
  onBpm?: (bpm: number) => void
  /** Called for each clean round. Returns true if it set a new best. */
  onCleanRound?: (bpm: number) => boolean
  onExit: () => void
  /** Shown on the last screen. Without it the drill just closes. */
  onNext?: () => void
}

const COUNT_IN = 4

export function BeatDrill(props: Props) {
  const { listen, adaptive } = settings.use()
  const [bpm, setBpm] = useState(props.startBpm)
  const [phase, setPhase] = useState<'ready' | 'playing' | 'mark' | 'done'>('ready')
  const [spec, setSpec] = useState(props.makeRound)
  // Redraw only when something visible changes, not on every frame.
  const [view, setView] = useState({ beat: -COUNT_IN, step: -1, settled: 0 })
  const [message, setMessage] = useState('')
  const [scores, setScores] = useState<{ bpm: number; score: RoundScore }[]>([])
  const round = useRef<BeatRound | null>(null)
  const atSpeed = useRef<RoundScore[]>([])
  const begun = useRef<number | null>(null)
  const shaky = useRef(new Set<string>())

  const mode = spec.targets[0].kind === 'chord' ? 'chord' : 'note'
  const live = phase === 'playing' || phase === 'mark'

  const changeBpm = (next: number) => {
    setBpm(next)
    atSpeed.current = []
    props.onBpm?.(next)
  }

  const startRound = (next: RoundSpec, speed: number, after?: BeatRound) => {
    const beat = 60 / speed
    let t0 = audio.now() + 0.25
    if (after) {
      // Carry on in time from the last round, on its next free beat.
      const old = 60 / after.bpm
      const due = after.due(after.targets.length)
      t0 = due + Math.max(0, Math.ceil((audio.now() + 0.1 - due) / old)) * old
    }
    round.current = new BeatRound(next.targets, speed, next.beatsPerStep, t0 + COUNT_IN * beat)
    audio.scheduleClicks(t0, speed, COUNT_IN + next.targets.length * next.beatsPerStep, 4)
    setSpec(next)
    setView({ beat: -COUNT_IN, step: -1, settled: 0 })
    setPhase('playing')
  }

  const begin = async () => {
    audio.setMode(mode)
    if (!(await audio.open())) return
    begun.current = audio.now()
    atSpeed.current = []
    setScores([])
    startRound(spec, bpm)
  }

  const finishRound = (score: RoundScore) => {
    const r = round.current!
    round.current = null
    setScores((s) => [...s, { bpm: r.bpm, score }])
    let speed = bpm
    // Ignore the round for speed changes if the player altered the speed during it.
    if (r.bpm === bpm) {
      atSpeed.current.push(score)
      if (isCleanRound(score) && props.onCleanRound?.(r.bpm)) setMessage(`New best: a clean round at ${r.bpm} BPM`)
      if (adaptive) speed = adaptBpm(bpm, atSpeed.current)
      if (speed !== bpm) {
        setMessage(speed > bpm ? `Two clean rounds. Up to ${speed} BPM` : `Easing down to ${speed} BPM`)
        changeBpm(speed)
      }
    }
    if (audio.now() - (begun.current ?? 0) >= props.minutes * 60) finish()
    else startRound(props.makeRound(), speed, listen ? r : undefined)
  }

  const logTime = () => {
    if (begun.current !== null) recordTime(audio.now() - begun.current)
    begun.current = null
  }

  const finish = () => {
    audio.stopClicks()
    logTime()
    round.current = null
    setPhase('done')
  }

  const mark = (verdict: SoundVerdict) => {
    const t = spec.targets
    for (let i = 1; i < t.length; i++) recordMove(t[i - 1], t[i], verdict)
    finishRound(verdict === 'clean' ? { right: 1, onTime: 1 } : verdict === 'messy' ? { right: 0.8, onTime: 0.5 } : { right: 0.4, onTime: 0.2 })
  }

  useFrame((now) => {
    const r = round.current
    if (!r) return
    const beat = Math.floor((now - r.start) / (60 / r.bpm))
    const step = now < r.start ? -1 : r.current(now)
    if (listen) {
      for (const i of r.tick(now)) {
        const res = r.results[i]!
        const good = res.verdict === 'clean' || res.verdict === 'messy'
        if (i > 0) recordMove(r.targets[i - 1], r.targets[i], res.verdict)
        shaky.current[good ? 'delete' : 'add'](targetName(r.targets[i]))
        setMessage(
          good && res.timing !== 'on'
            ? `${VERDICT_WORDS[res.verdict]}, ${res.timing}`
            : VERDICT_WORDS[res.verdict],
        )
      }
    }
    const settled = r.results.filter(Boolean).length
    if (beat !== view.beat || step !== view.step || settled !== view.settled) setView({ beat, step, settled })
    if (now > r.due(r.targets.length) - 0.15 && (!listen || r.done)) {
      if (listen) finishRound(scoreRound(r.results))
      else setPhase('mark')
    }
  }, phase === 'playing')

  useAudioEvents((e) => {
    if (listen && isHeard(e)) round.current?.hear(e)
  })

  // Leaving part way through still counts as practice.
  const leave = () => {
    logTime()
    audio.stopClicks()
    void audio.resume()
    props.onExit()
  }
  useEffect(() => () => audio.stopClicks(), [])

  if (phase === 'done') {
    const right = scores.length ? scores.reduce((s, x) => s + x.score.right, 0) / scores.length : 0
    const top = Math.max(0, ...scores.filter((s) => isCleanRound(s.score)).map((s) => s.bpm))
    return (
      <Stage title={props.title} noKey onExit={leave}>
        <div className="summary">
          <p className="huge">{Math.round(right * 100)}%</p>
          <p>played right over {scores.length} {scores.length === 1 ? 'round' : 'rounds'}</p>
          <p>{top ? `Fastest clean round: ${top} BPM` : 'No clean round yet. Try a slower speed, and aim for even spacing.'}</p>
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

  const step = Math.max(0, view.step)
  const now = spec.targets[step]
  const next = spec.targets[step + 1]
  const inCount = phase === 'playing' && view.step < 0
  const beatInStep = view.step < 0 ? view.beat + COUNT_IN : view.beat % spec.beatsPerStep
  const beats = view.step < 0 ? COUNT_IN : spec.beatsPerStep
  const hide = props.hideDiagrams && phase === 'playing'
  const show = (t: Target | undefined) => (t && (!hide || shaky.current.has(targetName(t))) ? shapeOf(t) : null)
  const tip =
    now.kind === 'chord' && next?.kind === 'chord'
      ? describeChange(now.fingering, next.fingering)
      : targetHint(now)

  return (
    <Stage
      title={props.title}
      live={live}
      onExit={leave}
      onRetry={() => void begin()}
      controls={<BpmControl bpm={bpm} onChange={changeBpm} />}
    >
      <div className="headline">
        <p className="target">
          <strong>{now.kind === 'chord' ? now.name : `Fret ${now.fret}`}</strong>
          {next && (
            <>
              <span className="then" aria-label="then">→</span>
              <span>{shortName(next)}</span>
            </>
          )}
        </p>
        <p className="tip">{tip}</p>
      </div>
      <Neck
        now={show(now)}
        other={show(next)}
        frets={props.frets}
        hideNumbers={props.hideNumbers}
        label={`${targetName(now)}${next ? `, then ${targetName(next)}` : ''}`}
      />
      {phase === 'ready' && (
        <div className="ready">
          <p>{props.intro}</p>
          <button type="button" className="primary big" autoFocus onClick={() => void begin()}>Start</button>
        </div>
      )}
      {phase === 'mark' && (
        <div className="ready">
          <p>How did that round go?</p>
          <div className="row">
            <button type="button" className="primary" onClick={() => mark('clean')}>Clean</button>
            <button type="button" onClick={() => mark('messy')}>Messy</button>
            <button type="button" onClick={() => mark('wrong')}>Lost it</button>
          </div>
        </div>
      )}
      {phase === 'playing' && (
        <div className="playing">
          <div className="beats" aria-hidden="true">
            {Array.from({ length: beats }, (_, i) => (
              <span key={i} className={i === beatInStep ? 'on' : ''} />
            ))}
          </div>
          <p className="message" aria-live="polite">{inCount ? message || 'Get ready' : message || '\u00a0'}</p>
          <StepStrip targets={spec.targets} results={round.current?.results ?? []} current={view.step} />
        </div>
      )}
    </Stage>
  )
}
