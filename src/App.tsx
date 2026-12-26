import { useEffect, useState } from 'react'
import { audio } from './audio/io'
import { type Drill, DrillScreen } from './drills'
import { Chords } from './screens/Chords'
import { Frets } from './screens/Frets'
import { Home } from './screens/Home'
import { ProgressScreen } from './screens/Progress'
import { Sound } from './screens/Sound'

const TABS = [
  ['', 'Practise', Home],
  ['frets', 'Frets', Frets],
  ['chords', 'Chords', Chords],
  ['progress', 'Progress', ProgressScreen],
  ['sound', 'Sound', Sound],
] as const

const tabFromHash = () => location.hash.replace(/^#\/?/, '')

export interface ScreenProps {
  start: (d: Drill) => void
}

export function App() {
  const [tab, setTab] = useState(tabFromHash)
  const [drill, setDrill] = useState<Drill | null>(null)

  useEffect(() => {
    const onHash = () => {
      setTab(tabFromHash())
      setDrill(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Let go of the microphone as soon as a drill ends.
  useEffect(() => {
    if (!drill) audio.close()
  }, [drill])

  if (drill) return <DrillScreen drill={drill} onExit={() => setDrill(null)} />

  const [, , Screen] = TABS.find(([id]) => id === tab) ?? TABS[0]
  return (
    <div className="app">
      <nav aria-label="Main">
        <span className="brand">Fretshift</span>
        {TABS.map(([id, name]) => (
          <a key={id} href={`#/${id}`} aria-current={id === tab ? 'page' : undefined}>
            {name}
          </a>
        ))}
      </nav>
      <main>
        <Screen start={setDrill} />
      </main>
    </div>
  )
}
