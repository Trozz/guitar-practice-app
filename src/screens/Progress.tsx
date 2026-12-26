import { useRef, useState } from 'react'
import { dayKey, describeKey, emptyProgress, needsWork, parseProgress, streak } from '../progress/model'
import { progress } from '../progress/store'
import { Card, seconds } from '../ui/parts'

function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date()
    d.setHours(12)
    d.setDate(d.getDate() - (n - 1 - i))
    return d
  })
}

export function ProgressScreen() {
  const p = progress.use()
  const file = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState(false)
  const moves = needsWork(p, 15)
  const total = Object.values(p.days).reduce((a, b) => a + b, 0)
  const days = lastDays(14)
  const most = Math.max(600, ...days.map((d) => p.days[dayKey(d)] ?? 0))

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(p)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `fretshift-${dayKey()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    try {
      const next = parseProgress(JSON.parse(await f.text()))
      if (!next) throw new Error()
      progress.set(next)
      setMessage('Progress loaded from the file.')
    } catch {
      setMessage('That file is not a Fretshift progress file. Nothing was changed.')
    }
    if (file.current) file.current.value = ''
  }

  return (
    <>
      <h1>Progress</h1>
      <div className="stats">
        <p><b>{streak(p)}</b> days in a row</p>
        <p><b>{Math.round(total / 60)}</b> minutes in total</p>
      </div>
      <Card title="Last two weeks">
        <ol className="bars">
          {days.map((d) => {
            const min = Math.round((p.days[dayKey(d)] ?? 0) / 60)
            const day = d.toLocaleDateString('en-GB', { weekday: 'short' })
            return (
              <li key={dayKey(d)} aria-label={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${min} minutes`}>
                <span className="bar-value">{min || ''}</span>
                <span className="bar" style={{ height: `${((p.days[dayKey(d)] ?? 0) / most) * 100}%` }} />
                <span className="bar-day">{day[0]}</span>
              </li>
            )
          })}
        </ol>
        <p className="quiet">Minutes practised each day</p>
      </Card>
      <Card title="Your moves, most needed first">
        {moves.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr><th scope="col">Move</th><th scope="col">Typical time</th><th scope="col" className="wide">Varies by</th><th scope="col">Accuracy</th><th scope="col" className="wide">Tries</th></tr>
              </thead>
              <tbody>
                {moves.map((m) => (
                  <tr key={m.key}>
                    <th scope="row">{describeKey(m.key)}</th>
                    <td>{m.ms ? seconds(m.ms) : '–'}</td>
                    <td className="wide">{m.spread !== null ? seconds(m.spread) : '–'}</td>
                    <td>{Math.round(m.accuracy * 100)}%</td>
                    <td className="wide">{m.tries}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="quiet">Times come from one-minute changes and “wait for me” drills. Only your most recent 40 tries at each move count.</p>
          </div>
        ) : (
          <p className="quiet">Nothing yet. Finish a drill and your moves will be listed here.</p>
        )}
      </Card>
      <Card title="Back up">
        <p>Progress is stored in this browser only. Save a copy now and then, or to move to another device.</p>
        <div className="row">
          <button type="button" onClick={save}>Save a copy</button>
          <button type="button" onClick={() => file.current?.click()}>Load a copy</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void load(e.target.files?.[0])} />
          {confirming ? (
            <>
              <button type="button" className="primary" onClick={() => { progress.set(emptyProgress()); setConfirming(false); setMessage('Progress erased.') }}>Yes, erase everything</button>
              <button type="button" onClick={() => setConfirming(false)}>Keep it</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)}>Erase</button>
          )}
        </div>
        <p role="status">{message}</p>
      </Card>
    </>
  )
}
