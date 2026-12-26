import { useEffect, useState } from 'react'
import type { ScreenProps } from '../App'
import { audio, useAudio, useAudioEvents } from '../audio/io'
import { closestChord } from '../audio/chord'
import { noteName } from '../music/notes'
import { settings, updateSettings } from '../progress/store'
import { Card, Choice, InputProblem, LevelMeter } from '../ui/parts'

const isApplePad = () =>
  /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function Check() {
  const [kind, setKind] = useState<'note' | 'chord'>('note')
  const [heard, setHeard] = useState('')
  useAudioEvents((e) => {
    if (e.type === 'note') setHeard(noteName(e.midi))
    if (e.type === 'strum') setHeard(closestChord(e.strum) ?? 'Not sure')
  })
  return (
    <>
      <Choice
        label="Listen for"
        value={kind}
        options={[['note', 'Single notes'], ['chord', 'Chords']]}
        onChange={(k) => {
          setKind(k)
          setHeard('')
          audio.setMode(k)
        }}
      />
      <p className="heard" aria-live="polite">{heard || (kind === 'note' ? 'Play a note' : 'Strum a chord')}</p>
    </>
  )
}

export function Sound({ start }: ScreenProps) {
  const s = settings.use()
  const { status, devices, channels, label } = useAudio()
  const on = status === 'on'
  const delay = s.latency[label]

  useEffect(() => {
    void audio.refreshDevices()
    return () => audio.close()
  }, [])

  const listen = () => {
    audio.setMode('note')
    void audio.open(true)
  }

  return (
    <>
      <h1>Sound</h1>
      <Card title="How the app hears you">
        <Choice
          label="Marking"
          value={s.listen ? 'listen' : 'self'}
          options={[['listen', 'Listen to my guitar'], ['self', 'I will mark myself']]}
          onChange={(v) => {
            updateSettings({ listen: v === 'listen' })
            if (v === 'self') audio.close()
          }}
        />
        <p className="quiet">Sound is checked on this device. It is never recorded or sent anywhere.</p>
      </Card>

      {s.listen && (
        <Card title="Input">
          <InputProblem onRetry={listen} />
          {!on ? (
            <button type="button" className="primary" onClick={listen}>Turn on the input</button>
          ) : (
            <>
              <LevelMeter />
              <div className="row fields">
                <label className="field">
                  <span>Input</span>
                  <select
                    value={s.input ?? ''}
                    onChange={(e) => {
                      updateSettings({ input: e.target.value || null })
                      listen()
                    }}
                  >
                    <option value="">Default</option>
                    {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </label>
                {channels > 1 && (
                  <label className="field">
                    <span>Channel</span>
                    <select
                      value={String(s.channel)}
                      onChange={(e) => updateSettings({ channel: e.target.value === 'auto' ? 'auto' : Number(e.target.value) })}
                    >
                      <option value="auto">Loudest</option>
                      {Array.from({ length: channels }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <Check />
              {isApplePad() && (
                <p className="notice">
                  On iPad and iPhone, the browser may use the built-in microphone even when it names your interface.
                  To check, whistle at the device: if the bar jumps, it is using the built-in one.
                </p>
              )}
            </>
          )}
          <div className="row">
            <button type="button" onClick={() => start({ kind: 'tuner' })}>Open the tuner</button>
            <button type="button" onClick={() => start({ kind: 'calibrate' })}>Match the timing</button>
            {on && delay !== undefined && <span className="quiet">Allowing for {delay} ms</span>}
          </div>
          <p className="quiet">
            Match the timing once for each input you use. A clean amp tone is easiest to hear. Avoid Bluetooth headphones, as they add a delay.
          </p>
        </Card>
      )}

      <Card title="Drills">
        <label className="check">
          <input type="checkbox" checked={s.click} onChange={(e) => updateSettings({ click: e.target.checked })} />
          Play the metronome out loud
        </label>
        <label className="check">
          <input type="checkbox" checked={s.adaptive} onChange={(e) => updateSettings({ adaptive: e.target.checked })} />
          Change speed to suit how I am doing
        </label>
        <label className="check">
          <input type="checkbox" checked={s.lefty} onChange={(e) => updateSettings({ lefty: e.target.checked })} />
          Left-handed view
        </label>
      </Card>
    </>
  )
}
