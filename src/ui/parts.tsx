import { type ReactNode, useRef } from 'react'
import { audio, useAudio, useAudioEvents } from '../audio/io'
import { clampBpm } from '../engine/beat'
import { settings, updateSettings } from '../progress/store'

/** Moving bar that shows the app can hear something. */
export function LevelMeter() {
  const { status, label } = useAudio()
  const bar = useRef<HTMLSpanElement>(null)
  useAudioEvents((e) => {
    if (e.type !== 'level' || !bar.current) return
    bar.current.style.transform = `scaleX(${Math.min(1, Math.max(0, (e.db + 60) / 54))})`
    bar.current.dataset.clip = String(e.clipping)
  })
  if (status !== 'on') return null
  return (
    <span className="meter" title={label}>
      <span className="meter-track">
        <span className="meter-bar" ref={bar} />
      </span>
      <span className="meter-label">{label}</span>
    </span>
  )
}

export function BpmControl({ bpm, onChange }: { bpm: number; onChange: (bpm: number) => void }) {
  const step = (d: number) => onChange(clampBpm(bpm + d))
  return (
    <span className="bpm" role="group" aria-label="Speed">
      <button type="button" className="round" onClick={() => step(-5)} aria-label="Slower">
        −
      </button>
      <output>
        <b>{bpm}</b> BPM
      </output>
      <button type="button" className="round" onClick={() => step(5)} aria-label="Faster">
        +
      </button>
    </span>
  )
}

export function Choice<T extends string>(props: {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <fieldset className="choice">
      <legend>{props.label}</legend>
      {props.options.map(([v, text]) => (
        <label key={v}>
          <input type="radio" name={props.label} checked={props.value === v} onChange={() => props.onChange(v)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  )
}

export const PaceChoice = () => (
  <Choice
    label="Pace"
    value={settings.use().pace}
    options={[
      ['beat', 'Keep to a beat'],
      ['wait', 'Wait for me'],
    ]}
    onChange={(pace) => updateSettings({ pace })}
  />
)

const PROBLEMS: Partial<Record<string, string>> = {
  blocked: 'The browser is not allowing the microphone. Allow it in the site settings, then try again.',
  insecure: 'Browsers only allow the microphone on a secure (https) address. Open the app over https to be heard.',
  missing: 'No microphone or audio interface was found. Connect one, then try again.',
  lost: 'The audio input was disconnected. Reconnect it, then try again.',
  failed: 'The audio input could not be opened. Close other apps that may be using it, then try again.',
}

export function InputProblem({ onRetry }: { onRetry?: () => void }) {
  const { status } = useAudio()
  const { listen } = settings.use()
  const text = PROBLEMS[status]
  if (!listen || !text) return null
  return (
    <div className="notice" role="alert">
      <p>{text}</p>
      <div className="row">
        <button type="button" onClick={onRetry ?? (() => void audio.open())}>
          Try again
        </button>
        <button type="button" onClick={() => updateSettings({ listen: false })}>
          Carry on without listening
        </button>
      </div>
    </div>
  )
}

export const Card = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="card">
    {title && <h2>{title}</h2>}
    {children}
  </section>
)

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
