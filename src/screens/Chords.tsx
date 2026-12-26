import type { ScreenProps } from '../App'
import { CHORD_LEVELS, CHORD_NAMES, CHORDS } from '../music/chords'
import { CHORD_PASS, chordLevelPassed, pairKey } from '../progress/model'
import { suggestedChordLevel } from '../progress/plan'
import { progress, settings, updateSettings } from '../progress/store'
import { describeShape, Neck } from '../ui/Neck'
import { BpmControl, PaceChoice } from '../ui/parts'

export function Chords({ start }: ScreenProps) {
  const p = progress.use()
  const { chordBpm, pace } = settings.use()
  const suggested = suggestedChordLevel(p)
  return (
    <>
      <h1>Chords</h1>
      <h2>Changes</h2>
      <p>A level is passed at {CHORD_PASS} changes a minute on every pair.</p>
      <div className="row options">
        <PaceChoice />
        {pace === 'beat' && <BpmControl bpm={chordBpm} onChange={(bpm) => updateSettings({ chordBpm: bpm })} />}
      </div>
      <ul className="levels">
        {CHORD_LEVELS.map((l, i) => (
          <li key={l.title} className={`stacked ${i === suggested ? 'suggested' : ''}`}>
            <h3>
              {l.title}
              {chordLevelPassed(p, i) ? <span className="tag">Passed</span> : i === suggested && <span className="tag">Up next</span>}
            </h3>
            <div className="pairs">
              <div>
                <h4>One minute</h4>
                <div className="row">
                  {l.pairs.map(([a, b]) => {
                    const best = p.bests[pairKey(a, b)]
                    return (
                      <button type="button" key={a + b} onClick={() => start({ kind: 'changes', pair: [a, b] })}>
                        {a} – {b} {best !== undefined && <span className="quiet">best {best}</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <h4>Loops</h4>
                <div className="row">
                  {l.loops.map((loop) => (
                    <button
                      type="button"
                      key={loop.join()}
                      onClick={() => start({ kind: 'loop', chords: loop, beatsPerChord: l.beatsPerChord, hideDiagrams: l.hideDiagrams })}
                    >
                      {loop.join(' – ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <h2>Learn a chord</h2>
      <ul className="library">
        {CHORD_NAMES.map((n) => (
          <li key={n}>
            <button type="button" onClick={() => start({ kind: 'learn', chord: n })}>
              <strong>{n}</strong>
              <Neck now={CHORDS[n].fingerings[0]} frets={4} compact label={describeShape(n, CHORDS[n].fingerings[0])} />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
