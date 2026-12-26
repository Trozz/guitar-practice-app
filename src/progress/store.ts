import { useSyncExternalStore } from 'react'
import type { Target, Verdict } from '../engine/judge'
import { addAttempt, dayKey, emptyProgress, moveKey, parseProgress, type Progress } from './model'

/** A small value store that saves itself in the browser. */
function createStore<T>(key: string, load: (raw: unknown) => T) {
  let value: T
  try {
    value = load(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    value = load(null)
  }
  const listeners = new Set<() => void>()
  const store = {
    get: () => value,
    set(next: T | ((v: T) => T)) {
      value = typeof next === 'function' ? (next as (v: T) => T)(value) : next
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // Storage full or blocked: keep going with the value in memory.
      }
      listeners.forEach((l) => l())
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    use: () => useSyncExternalStore(store.subscribe, store.get),
  }
  return store
}

export interface Settings {
  /** Chosen input, or null for the system default. */
  input: string | null
  channel: 'auto' | number
  /** Measured delay per input, in milliseconds, keyed by its name. */
  latency: Record<string, number>
  /** False means the player marks their own work. */
  listen: boolean
  click: boolean
  lefty: boolean
  adaptive: boolean
  /** Play to a beat, or wait for the right sound. */
  pace: 'beat' | 'wait'
  fretBpm: number
  chordBpm: number
}

const DEFAULTS: Settings = {
  input: null,
  channel: 'auto',
  latency: {},
  listen: true,
  click: true,
  lefty: false,
  adaptive: true,
  pace: 'beat',
  fretBpm: 50,
  chordBpm: 50,
}

export const settings = createStore<Settings>('fretshift.settings', (raw) => ({
  ...DEFAULTS,
  ...(raw as Partial<Settings> | null),
}))
export const updateSettings = (patch: Partial<Settings>) => settings.set((s) => ({ ...s, ...patch }))

export const progress = createStore<Progress>(
  'fretshift.progress',
  (raw) => parseProgress(raw) ?? emptyProgress(),
)

export function recordMove(from: Target, to: Target, verdict: Verdict, seconds?: number | null) {
  // Very long gaps are breaks, not slow changes.
  const ms = seconds && seconds < 12 ? Math.round(seconds * 1000) : undefined
  const self = settings.get().listen ? undefined : (true as const)
  progress.set((p) =>
    addAttempt(p, moveKey(from, to), { at: Date.now(), verdict, ...(ms && { ms }), ...(self && { self }) }),
  )
}

export function recordTime(seconds: number) {
  if (seconds < 5) return
  progress.set((p) => {
    const k = dayKey()
    return { ...p, days: { ...p.days, [k]: Math.round((p.days[k] ?? 0) + seconds) } }
  })
}

/** Keeps the higher of the old and new value. Returns true for a new best. */
export function recordBest(kind: 'bests' | 'fretBests', key: string | number, value: number): boolean {
  const old = (progress.get()[kind] as Record<string, number>)[key]
  if (value <= (old ?? 0)) return false
  progress.set((p) => ({ ...p, [kind]: { ...p[kind], [key]: value } }))
  return old !== undefined
}
