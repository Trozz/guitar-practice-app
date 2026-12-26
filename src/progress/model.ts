import type { Target, Verdict } from '../engine/judge'
import { CHORD_LEVELS, type ChordName } from '../music/chords'
import { FINGER_NAMES, type Finger, STRING_NAMES } from '../music/notes'

export interface Attempt {
  /** When, in milliseconds since 1970. */
  at: number
  verdict: Verdict
  /** Milliseconds between the two sounds. Only known when the player set the pace. */
  ms?: number
  /** Marked by the player, not heard by the app. */
  self?: true
}

export interface Progress {
  version: 1
  attempts: Record<string, Attempt[]>
  /** Best one-minute changes per chord pair, keyed by pairKey. */
  bests: Record<string, number>
  /** Fastest clean round per fret level. */
  fretBests: Record<number, number>
  /** Seconds practised per day, keyed YYYY-MM-DD in local time. */
  days: Record<string, number>
}

export const emptyProgress = (): Progress => ({
  version: 1,
  attempts: {},
  bests: {},
  fretBests: {},
  days: {},
})

const KEEP = 40
/** Changes in a minute needed on every pair to pass a chord level. */
export const CHORD_PASS = 20

const targetId = (t: Target) =>
  t.kind === 'chord' ? t.name : `${t.string}.${t.fret}${t.finger ?? ''}`

/** Identifies one move in one direction, such as "Em>Am" or "1.1I>1.5I". */
export const moveKey = (from: Target, to: Target) => `${targetId(from)}>${targetId(to)}`
export const pairKey = (a: ChordName, b: ChordName) => [a, b].sort().join('+')

export function addAttempt(p: Progress, key: string, a: Attempt): Progress {
  const list = [...(p.attempts[key] ?? []), a].slice(-KEEP)
  return { ...p, attempts: { ...p.attempts, [key]: list } }
}

export interface MoveStats {
  key: string
  tries: number
  /** 0 to 1. A messy sound counts as most of a clean one. */
  accuracy: number
  /** Middle time for the move in milliseconds, if known. */
  ms: number | null
  /** Spread of the middle half of times, in milliseconds. */
  spread: number | null
  lastAt: number
}

const quantile = (sorted: number[], q: number) => sorted[Math.round((sorted.length - 1) * q)]

/** Uses measured attempts when there are any, otherwise the player's own marks. */
export function statsFor(p: Progress, key: string): MoveStats | null {
  const all = p.attempts[key]
  if (!all?.length) return null
  const heard = all.filter((a) => !a.self)
  const used = heard.length ? heard : all
  const points = used.reduce(
    (s, a) => s + (a.verdict === 'clean' ? 1 : a.verdict === 'messy' ? 0.7 : 0),
    0,
  )
  // Recent times only, so improvement shows up quickly.
  const times = used
    .flatMap((a) => (a.ms ? [a.ms] : []))
    .slice(-12)
    .sort((a, b) => a - b)
  return {
    key,
    tries: used.length,
    accuracy: points / used.length,
    ms: times.length ? quantile(times, 0.5) : null,
    spread: times.length >= 4 ? quantile(times, 0.75) - quantile(times, 0.25) : null,
    lastAt: all.at(-1)!.at,
  }
}

const isChordKey = (key: string) => !/^\d/.test(key)

/** How much a move needs practice, 0 (solid) to 1 (needs work). New moves sit in between. */
export function need(p: Progress, key: string): number {
  const s = statsFor(p, key)
  if (!s || s.tries < 3) return 0.6
  const [quick, slow] = isChordKey(key) ? [900, 3500] : [500, 2000]
  const pace = s.ms === null ? 0.5 : Math.min(1, Math.max(0, (s.ms - quick) / (slow - quick)))
  return 0.55 * (1 - s.accuracy) + 0.45 * pace
}

export function needsWork(p: Progress, limit = 5): MoveStats[] {
  return Object.keys(p.attempts)
    .map((k) => statsFor(p, k)!)
    .filter((s) => s.tries >= 3)
    .sort((a, b) => need(p, b.key) - need(p, a.key))
    .slice(0, limit)
}

/** "Em to Am", or "A string, fret 1 to 5, index". */
export function describeKey(key: string): string {
  const [a, b] = key.split('>')
  if (isChordKey(key)) return `${a} to ${b}`
  const parse = (id: string) => {
    const m = /^(\d)\.(\d+)([IMRL]?)$/.exec(id)!
    return { string: Number(m[1]), fret: m[2], finger: m[3] as Finger | '' }
  }
  const x = parse(a)
  const y = parse(b)
  const fingers =
    !x.finger || !y.finger
      ? ''
      : x.finger === y.finger
        ? `, ${FINGER_NAMES[x.finger]}`
        : `, ${FINGER_NAMES[x.finger]} to ${FINGER_NAMES[y.finger]}`
  return x.string === y.string
    ? `${STRING_NAMES[x.string]} string, fret ${x.fret} to ${y.fret}${fingers}`
    : `${STRING_NAMES[x.string]} fret ${x.fret} to ${STRING_NAMES[y.string]} fret ${y.fret}${fingers}`
}

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Days in a row with practice, up to today. Today not being done yet does not break it. */
export function streak(p: Progress, today = new Date()): number {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12)
  if (!p.days[dayKey(d)]) d.setDate(d.getDate() - 1)
  let n = 0
  while (p.days[dayKey(d)]) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

export const chordLevelPassed = (p: Progress, level: number) =>
  CHORD_LEVELS[level].pairs.every(([a, b]) => (p.bests[pairKey(a, b)] ?? 0) >= CHORD_PASS)

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)
const numbers = (x: unknown): Record<string, number> =>
  isRecord(x)
    ? Object.fromEntries(
        Object.entries(x).filter((e): e is [string, number] => Number.isFinite(e[1]) && (e[1] as number) >= 0),
      )
    : {}

/** Reads saved or imported progress. Returns null if it is not a Fretshift file. */
export function parseProgress(raw: unknown): Progress | null {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.attempts)) return null
  const attempts: Progress['attempts'] = {}
  const id = '(?:\\d\\.\\d+[IMRL]?|[A-G]m?)'
  const valid = new RegExp(`^${id}>${id}$`)
  for (const [key, list] of Object.entries(raw.attempts)) {
    if (!valid.test(key) || /^\d/.test(key) !== /^\d/.test(key.split('>')[1])) continue
    if (key.split('>').some((k) => /^[6-9]\./.test(k)) || !Array.isArray(list)) continue
    const ok = list.filter(
      (a): a is Attempt =>
        isRecord(a) &&
        Number.isFinite(a.at) &&
        ['clean', 'messy', 'wrong', 'missed'].includes(a.verdict as string) &&
        (a.ms === undefined || Number.isFinite(a.ms)),
    )
    if (ok.length) attempts[key] = ok.slice(-KEEP)
  }
  return {
    version: 1,
    attempts,
    bests: numbers(raw.bests),
    fretBests: numbers(raw.fretBests),
    days: numbers(raw.days),
  }
}
