import { useMemo } from 'react'
import type { ScreenProps } from '../App'
import { chooseFingerings, describeChange } from '../music/chords'
import { describeKey, needsWork, streak } from '../progress/model'
import { planSession } from '../progress/plan'
import { progress, settings } from '../progress/store'
import { describeShape, Neck } from '../ui/Neck'
import { Card, seconds } from '../ui/parts'
import { describeStep } from './Session'

export function Home({ start }: ScreenProps) {
  const p = progress.use()
  const { listen } = settings.use()
  // A fixed "random" keeps the preview steady between visits.
  const plan = useMemo(() => planSession(p, () => 0.5), [p])
  const main = plan.find((s) => s.kind === 'loop')!
  const [a, b] = main.chords
  const [from, to] = chooseFingerings([a, b])
  const slow = needsWork(p, 4)
  const days = streak(p)

  return (
    <>
      <section className="hero">
        <div>
          <h1>Today: {a} to {b}</h1>
          <p>{describeChange(from, to)}</p>
          <button type="button" className="primary big" onClick={() => start({ kind: 'session' })}>
            Start 10-minute session
          </button>
          {days > 0 && <p className="quiet">{days} {days === 1 ? 'day' : 'days'} in a row</p>}
        </div>
        <Neck now={from} other={to} label={`${describeShape(a, from)}. Then ${describeShape(b, to)}`} />
      </section>

      <div className="columns">
        <Card title="In this session">
          <ul className="plain">
            {plan.map((s, i) => {
              const [title, minutes] = describeStep(s)
              return (
                <li key={i}>
                  <span>{title}</span>
                  <span className="quiet">{minutes} min</span>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card title="Moves that need work">
          {slow.length ? (
            <ul className="plain">
              {slow.map((s) => (
                <li key={s.key}>
                  <span>{describeKey(s.key)}</span>
                  <span className="quiet">{s.ms ? seconds(s.ms) : `${Math.round(s.accuracy * 100)}%`}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="quiet">Your slowest moves will show here after your first session.</p>
          )}
        </Card>
      </div>

      {listen && (
        <p className="quiet">
          First time here? <a href="#/sound">Check your sound</a> before you start.
        </p>
      )}
    </>
  )
}
