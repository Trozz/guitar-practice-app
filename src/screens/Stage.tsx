import { type ReactNode, useEffect } from 'react'
import { audio, useAudio, useWakeLock } from '../audio/io'
import type { StepResult } from '../engine/beat'
import type { Target, Verdict } from '../engine/judge'
import { FINGER_NAMES, STRING_NAMES } from '../music/notes'
import { HandKey, type Shape } from '../ui/Neck'
import { InputProblem, LevelMeter } from '../ui/parts'

/** Full-screen frame shared by every drill. */
export function Stage(props: {
  title: string
  controls?: ReactNode
  /** True while a drill is running, which enables pausing. */
  live?: boolean
  /** Hide the finger key on screens that show no fingers. */
  noKey?: boolean
  onExit: () => void
  onRetry?: () => void
  children: ReactNode
}) {
  const { running } = useAudio()
  const { live = false, onExit } = props
  useWakeLock(true)

  useEffect(() => {
    if (!live) return
    const hide = () => document.visibilityState === 'hidden' && void audio.pause()
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [live])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onExit])

  const paused = live && !running
  return (
    <div className="stage">
      <header className="stage-bar">
        <button type="button" onClick={onExit}>
          {live ? 'Stop' : 'Close'}
        </button>
        <h1>{props.title}</h1>
        <LevelMeter />
        {props.controls}
        {live && (
          <button type="button" onClick={() => void (paused ? audio.resume() : audio.pause())}>
            {paused ? 'Resume' : 'Pause'}
          </button>
        )}
      </header>
      <InputProblem onRetry={props.onRetry} />
      <div className="stage-body">{props.children}</div>
      {paused && (
        <div className="overlay">
          <button type="button" className="primary big" autoFocus onClick={() => void audio.resume()}>
            Resume
          </button>
        </div>
      )}
      {!props.noKey && (
        <footer className="stage-foot">
          <HandKey />
        </footer>
      )}
    </div>
  )
}

export const shapeOf = (t: Target | null | undefined): Shape | null =>
  !t ? null : t.kind === 'chord' ? t.fingering : { dots: [{ string: t.string, fret: t.fret, finger: t.finger }] }

export const targetName = (t: Target) =>
  t.kind === 'chord' ? t.name : `${STRING_NAMES[t.string]} string, fret ${t.fret}`
export const shortName = (t: Target) => (t.kind === 'chord' ? t.name : String(t.fret))
export const targetHint = (t: Target) =>
  t.kind === 'note' && t.finger ? `${STRING_NAMES[t.string]} string, ${FINGER_NAMES[t.finger]} finger` : ''

const MARK: Record<Verdict, string> = { clean: '✓', messy: '~', wrong: '×', missed: '–' }
export const VERDICT_WORDS: Record<Verdict, string> = {
  clean: 'Clean',
  messy: 'Right, a bit messy',
  wrong: 'Not that one',
  missed: 'Nothing heard',
}

export function StepStrip({ targets, results, current }: { targets: Target[]; results: (StepResult | null)[]; current: number }) {
  return (
    <ol className="strip" aria-label="Steps in this round">
      {targets.map((t, i) => {
        const r = results[i]
        return (
          <li key={i} className={`${i === current ? 'current' : ''} ${r?.verdict ?? ''}`}>
            <span>{shortName(t)}</span>
            <small>{r ? `${MARK[r.verdict]}${r.timing === 'late' ? ' late' : r.timing === 'early' ? ' early' : ''}` : '\u00a0'}</small>
          </li>
        )
      })}
    </ol>
  )
}
