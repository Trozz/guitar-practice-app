import { type Finger, midiOf, pitchClass, type Position, STRINGS, type StringIndex } from './notes'

export type ChordName = 'Em' | 'E' | 'Am' | 'A' | 'D' | 'Dm' | 'C' | 'G'

export interface Fingering {
  /** Fretted strings only. Other strings are open unless listed in `muted`. */
  dots: Required<Position>[]
  /** Strings that should not sound. */
  muted: StringIndex[]
}

interface ChordDef {
  name: ChordName
  fullName: string
  fingerings: Fingering[]
}

/** "A2 M" means A string, fret 2, middle finger. Strings: E A D G B e. */
function shape(text: string, muted: StringIndex[] = []): Fingering {
  const dots = text.split(', ').map((part) => {
    const m = /^([EADGBe])(\d) ([IMRL])$/.exec(part)
    if (!m) throw new Error(`Bad fingering: ${part}`)
    return {
      string: 'EADGBe'.indexOf(m[1]) as StringIndex,
      fret: Number(m[2]),
      finger: m[3] as Finger,
    }
  })
  return { dots, muted }
}

/** The first fingering is the usual one. The others suit particular changes. */
const DEFS: ChordDef[] = [
  { name: 'Em', fullName: 'E minor', fingerings: [shape('A2 M, D2 R'), shape('A2 I, D2 M')] },
  { name: 'E', fullName: 'E major', fingerings: [shape('A2 M, D2 R, G1 I')] },
  { name: 'Am', fullName: 'A minor', fingerings: [shape('D2 M, G2 R, B1 I', [0])] },
  {
    name: 'A',
    fullName: 'A major',
    fingerings: [shape('D2 I, G2 M, B2 R', [0]), shape('D2 M, G2 I, B2 R', [0])],
  },
  { name: 'D', fullName: 'D major', fingerings: [shape('G2 I, B3 R, e2 M', [0, 1])] },
  { name: 'Dm', fullName: 'D minor', fingerings: [shape('G2 M, B3 R, e1 I', [0, 1])] },
  { name: 'C', fullName: 'C major', fingerings: [shape('A3 R, D2 M, B1 I', [0])] },
  {
    name: 'G',
    fullName: 'G major',
    fingerings: [shape('E3 M, A2 I, e3 R'), shape('E3 R, A2 M, e3 L')],
  },
]

export const CHORD_NAMES = DEFS.map((d) => d.name)
export const CHORDS = Object.fromEntries(DEFS.map((d) => [d.name, d])) as Record<ChordName, ChordDef>

/** MIDI note per sounding string, low to high. The same for every fingering of a chord. */
export function voicing(name: ChordName): { string: StringIndex; midi: number }[] {
  const { dots, muted } = CHORDS[name].fingerings[0]
  return STRINGS.filter((s) => !muted.includes(s)).map((string) => ({
    string,
    midi: midiOf({ string, fret: dots.find((d) => d.string === string)?.fret ?? 0 }),
  }))
}

export const chordPitchClasses = (name: ChordName) => [
  ...new Set(voicing(name).map((v) => pitchClass(v.midi))),
]

export type FingerMove =
  | { finger: Finger; kind: 'stay'; to: Required<Position> }
  | { finger: Finger; kind: 'move'; from: Required<Position>; to: Required<Position> }
  | { finger: Finger; kind: 'place'; to: Required<Position> }
  | { finger: Finger; kind: 'lift'; from: Required<Position> }

/** What each finger does between two shapes. */
export function fingerMoves(from: Fingering | null, to: Fingering | null): FingerMove[] {
  const moves: FingerMove[] = []
  for (const finger of ['I', 'M', 'R', 'L'] as Finger[]) {
    const a = from?.dots.find((d) => d.finger === finger)
    const b = to?.dots.find((d) => d.finger === finger)
    if (a && b) {
      if (a.string === b.string && a.fret === b.fret) moves.push({ finger, kind: 'stay', to: b })
      else moves.push({ finger, kind: 'move', from: a, to: b })
    } else if (b) moves.push({ finger, kind: 'place', to: b })
    else if (a) moves.push({ finger, kind: 'lift', from: a })
  }
  return moves
}

/** Rough effort of a change. Lower is easier. */
function moveCost(from: Fingering, to: Fingering): number {
  const moves = fingerMoves(from, to)
  let cost = 0
  const shifts = new Set<string>()
  for (const m of moves) {
    // A finger that stays down anchors the hand, which is worth more than saving a move.
    if (m.kind === 'stay') cost -= 2.5
    if (m.kind === 'place') cost += 2
    if (m.kind === 'lift') cost += 1
    if (m.kind === 'move') {
      const ds = Math.abs(m.to.string - m.from.string)
      const df = Math.abs(m.to.fret - m.from.fret)
      // Sliding along the same string keeps contact, so it is easier than jumping.
      cost += ds === 0 ? 1 : 1.5 + 0.5 * ds + 0.5 * df
      shifts.add(`${m.to.string - m.from.string},${m.to.fret - m.from.fret}`)
    }
  }
  // Fingers that all move the same way keep their shape.
  const moved = moves.filter((m) => m.kind === 'move').length
  if (moved > 1 && shifts.size === 1) cost -= moved
  return cost
}

/**
 * Picks a fingering for each chord so the changes between them are as easy as
 * possible. With `loop`, the change from the last chord to the first counts too.
 * Unusual fingerings carry a small penalty so they are only used when they help.
 */
export function chooseFingerings(names: ChordName[], loop = true): Fingering[] {
  // One fingering per chord name for the whole drill, so shapes do not keep changing.
  const unique = [...new Set(names)]
  let best: { cost: number; pick: Map<ChordName, Fingering> } | null = null
  const visit = (i: number, pick: Map<ChordName, Fingering>, penalty: number) => {
    if (i === unique.length) {
      let cost = penalty
      const last = loop ? names.length : names.length - 1
      for (let k = 0; k < last; k++) {
        const a = names[k]
        const b = names[(k + 1) % names.length]
        if (a !== b) cost += moveCost(pick.get(a)!, pick.get(b)!)
      }
      if (!best || cost < best.cost) best = { cost, pick: new Map(pick) }
      return
    }
    CHORDS[unique[i]].fingerings.forEach((f, n) => {
      pick.set(unique[i], f)
      visit(i + 1, pick, penalty + (n ? 0.5 : 0))
    })
  }
  visit(0, new Map(), 0)
  return names.map((n) => best!.pick.get(n)!)
}

/** One plain sentence on how to make the change. */
export function describeChange(from: Fingering, to: Fingering): string {
  const moves = fingerMoves(from, to)
  const stays = moves.filter((m) => m.kind === 'stay')
  const moved = moves.filter((m) => m.kind === 'move')
  const names: Record<Finger, string> = { I: 'index', M: 'middle', R: 'ring', L: 'little' }
  const list = (fs: string[]) =>
    fs.length < 2 ? fs.join('') : `${fs.slice(0, -1).join(', ')} and ${fs.at(-1)}`
  if (stays.length) {
    const s = list(stays.map((m) => names[m.finger]))
    return `Keep your ${s} finger${stays.length > 1 ? 's' : ''} down.`
  }
  if (moved.length > 1) {
    const shifts = new Set(
      moved.map((m) => `${m.to.string - m.from.string},${m.to.fret - m.from.fret}`),
    )
    const s = moved[0].to.string - moved[0].from.string
    if (shifts.size === 1 && Math.abs(s) === 1 && moved[0].to.fret === moved[0].from.fret) {
      const who = moved.length === moves.length ? 'the whole shape' : list(moved.map((m) => names[m.finger]))
      return `Move ${who} across one string, towards the ${s > 0 ? 'thin' : 'thick'} strings.`
    }
  }
  const slide = moved.find((m) => m.to.string === m.from.string)
  if (slide) return `Slide your ${names[slide.finger]} finger along the string without lifting it.`
  return 'Lift and place all your fingers together, not one by one.'
}

export interface ChordLevel {
  title: string
  /** Pairs to practise, as [from, to]. */
  pairs: [ChordName, ChordName][]
  loops: ChordName[][]
  beatsPerChord: number
  hideDiagrams?: boolean
}

export const CHORD_LEVELS: ChordLevel[] = [
  {
    title: 'First changes',
    pairs: [['Em', 'E'], ['Em', 'Am'], ['E', 'Am']],
    loops: [['Em', 'Am'], ['Em', 'E'], ['E', 'Am']],
    beatsPerChord: 4,
  },
  {
    title: 'One finger leads',
    pairs: [['Am', 'C'], ['A', 'D'], ['Em', 'G']],
    loops: [['Am', 'C'], ['A', 'D'], ['Em', 'G']],
    beatsPerChord: 4,
  },
  {
    title: 'Bigger jumps',
    pairs: [['G', 'C'], ['D', 'G'], ['Dm', 'Am']],
    loops: [['G', 'C'], ['D', 'G'], ['Dm', 'Am']],
    beatsPerChord: 4,
  },
  {
    title: 'Three and four chords',
    pairs: [['G', 'D'], ['C', 'G'], ['A', 'E'], ['D', 'A']],
    loops: [['A', 'D', 'E'], ['G', 'D', 'Em', 'C'], ['Am', 'C', 'G', 'D'], ['C', 'Am', 'Dm', 'G']],
    beatsPerChord: 4,
  },
  {
    title: 'Faster, from memory',
    pairs: [['C', 'G'], ['G', 'D'], ['Am', 'Dm']],
    loops: [['G', 'D', 'Em', 'C'], ['C', 'Am', 'Dm', 'G'], ['A', 'D', 'A', 'E']],
    beatsPerChord: 2,
    hideDiagrams: true,
  },
]
