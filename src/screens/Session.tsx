import { useState } from 'react'
import { DrillScreen } from '../drills'
import { FRET_LEVELS } from '../music/frets'
import { planSession, type SessionStep } from '../progress/plan'
import { progress } from '../progress/store'
import { needsWork, describeKey, streak } from '../progress/model'
import { Stage } from './Stage'

export function describeStep(s: SessionStep): [title: string, minutes: number] {
  switch (s.kind) {
    case 'tune':
      return ['Tune up', 1]
    case 'fret':
      return [`Frets: ${FRET_LEVELS[s.level].title.toLowerCase()}`, s.minutes]
    case 'loop':
      return [`${s.chords.join(' to ')}, in time`, s.minutes]
    case 'changes':
      return [s.toBeat ? `${s.pair.join(' and ')}: beat ${s.toBeat} changes` : `${s.pair.join(' and ')}: one-minute changes`, 1]
  }
}

export function Session({ onExit }: { onExit: () => void }) {
  const [plan] = useState(() => planSession(progress.get()))
  const [at, setAt] = useState(0)
  const p = progress.use()
  const step = plan[at]

  if (!step) {
    const [slowest] = needsWork(p, 1)
    const days = streak(p)
    return (
      <Stage title="Session finished" noKey onExit={onExit}>
        <div className="summary">
          <p className="huge">Done</p>
          <p>{days > 1 ? `That is ${days} days in a row.` : 'Come back tomorrow to start a streak.'}</p>
          {slowest && <p>Next time, look out for {describeKey(slowest.key)}.</p>}
          <button type="button" className="primary big" autoFocus onClick={onExit}>Finish</button>
        </div>
      </Stage>
    )
  }
  const next = () => setAt(at + 1)
  // The key gives each step a fresh screen, even when two of the same kind follow each other.
  return (
    <DrillScreen
      key={at}
      drill={step.kind === 'tune' ? { kind: 'tuner' } : step}
      onExit={onExit}
      onNext={next}
    />
  )
}
