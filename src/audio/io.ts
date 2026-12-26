import { useEffect, useRef, useSyncExternalStore } from 'react'
import { settings } from '../progress/store'
import { Analyser, type AnalyserEvent, type Heard, type ListenMode } from './analyser'
import { pluck } from './pluck'
import { midiToFreq } from '../music/notes'

export type InputStatus = 'off' | 'starting' | 'on' | 'blocked' | 'insecure' | 'missing' | 'lost' | 'failed'
export interface AudioState {
  status: InputStatus
  /** Name of the input in use, as reported by the browser. */
  label: string
  channels: number
  /** False while the clock is stopped, by us or by the system. */
  running: boolean
  devices: { id: string; label: string }[]
}

type Listener = (e: AnalyserEvent) => void

/** Above the band the listener uses, so clicks are not mistaken for playing. */
const CLICK_HZ = 4200
const ACCENT_HZ = 5000

/** Owns the audio clock, the input and the metronome. */
class AudioIO {
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private worklet: AudioWorkletNode | null = null
  private analyser: Analyser | null = null
  private mode: ListenMode = 'note'
  private clicks: GainNode | null = null
  private energy: number[] = []
  private active = 0
  private deafUntil = 0
  private opened: string | null | undefined
  private listeners = new Set<Listener>()
  private subs = new Set<() => void>()
  private state: AudioState = { status: 'off', label: '', channels: 1, running: false, devices: [] }

  getState = () => this.state
  subscribe = (l: () => void) => {
    this.subs.add(l)
    return () => void this.subs.delete(l)
  }
  private set(patch: Partial<AudioState>) {
    this.state = { ...this.state, ...patch }
    this.subs.forEach((l) => l())
  }

  onEvent(l: Listener) {
    this.listeners.add(l)
    return () => void this.listeners.delete(l)
  }

  now() {
    return this.ctx?.currentTime ?? 0
  }

  setMode(mode: ListenMode) {
    this.mode = mode
    this.analyser?.setMode(mode)
  }

  /**
   * Starts the clock and, if the player wants, the input. Must be called from a
   * tap or key press. Returns false if listening was wanted but is not possible.
   */
  async open(listen = settings.get().listen): Promise<boolean> {
    if (!this.ctx) {
      // Tell iOS we both play and record, so it keeps the click audible.
      const session = (navigator as { audioSession?: { type: string } }).audioSession
      if (session && listen) session.type = 'play-and-record'
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.ctx.onstatechange = () => this.set({ running: this.ctx?.state === 'running' })
    }
    await this.ctx.resume()
    this.set({ running: this.ctx.state === 'running' })
    if (!listen) return true
    const wanted = settings.get().input
    if (this.state.status === 'on' && this.opened === wanted) return true
    return this.openInput(wanted)
  }

  private async openInput(wanted: string | null): Promise<boolean> {
    this.closeInput()
    if (!navigator.mediaDevices?.getUserMedia) {
      this.set({ status: window.isSecureContext ? 'missing' : 'insecure' })
      return false
    }
    this.set({ status: 'starting' })
    const ctx = this.ctx!
    const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    const get = (id: string | null) =>
      navigator.mediaDevices.getUserMedia({
        audio: { ...raw, channelCount: { ideal: 2 }, ...(id && { deviceId: { exact: id } }) },
      })
    try {
      try {
        this.stream = await get(wanted)
      } catch (e) {
        // The saved input may be unplugged. Fall back to the default one.
        if (!wanted || (e as Error).name === 'NotAllowedError') throw e
        this.stream = await get(null)
      }
      if (!this.worklet) {
        await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}capture-worklet.js`)
        this.worklet = new AudioWorkletNode(ctx, 'capture', { numberOfInputs: 1, numberOfOutputs: 1 })
        this.worklet.port.onmessage = (e) => this.receive(e.data.channels, e.data.time)
        // It outputs silence, but some browsers only run nodes that lead somewhere.
        this.worklet.connect(ctx.destination)
      }
      this.source = ctx.createMediaStreamSource(this.stream)
      this.source.connect(this.worklet)
      this.analyser = new Analyser(ctx.sampleRate, (e) => this.dispatch(e), this.mode)
      this.energy = []
      this.opened = wanted
      const track = this.stream.getAudioTracks()[0]
      track.onended = () => {
        this.closeInput()
        this.set({ status: 'lost' })
      }
      this.set({ status: 'on', label: track.label || 'Microphone' })
      await this.refreshDevices()
      return true
    } catch (e) {
      this.closeInput()
      const name = (e as Error).name
      this.set({
        status: name === 'NotAllowedError' ? 'blocked' : name === 'NotFoundError' ? 'missing' : 'failed',
      })
      return false
    }
  }

  private closeInput() {
    this.source?.disconnect()
    this.stream?.getTracks().forEach((t) => {
      t.onended = null
      t.stop()
    })
    this.source = this.stream = this.analyser = null
    this.opened = undefined
    this.set({ status: 'off', label: '' })
  }

  /** Releases the input, so the browser stops showing that it is in use. */
  close() {
    this.stopClicks()
    this.closeInput()
  }

  async refreshDevices() {
    const list = (await navigator.mediaDevices?.enumerateDevices?.()) ?? []
    const devices = list
      .filter((d) => d.kind === 'audioinput' && d.deviceId && d.label)
      .map((d) => ({ id: d.deviceId, label: d.label }))
    this.set({ devices })
  }

  private receive(channels: Float32Array[], time: number) {
    if (!this.analyser) return
    if (channels.length !== this.state.channels) this.set({ channels: channels.length })
    const pick = settings.get().channel
    if (pick === 'auto') {
      channels.forEach((c, i) => {
        let sum = 0
        for (const s of c) sum += s * s
        this.energy[i] = (this.energy[i] ?? 0) * 0.98 + sum
      })
      // Only switch for a clearly louder channel, so the choice does not flicker.
      channels.forEach((_, i) => {
        if (this.energy[i] > 3 * (this.energy[this.active] ?? 0)) this.active = i
      })
    } else this.active = pick
    this.analyser.feed(channels[Math.min(this.active, channels.length - 1)], time)
  }

  get latencyMs() {
    return settings.get().latency[this.state.label] ?? 0
  }

  private dispatch(e: AnalyserEvent) {
    if (e.type !== 'level' && this.now() < this.deafUntil) return
    const shifted =
      e.type === 'note' || e.type === 'strum' || e.type === 'onset'
        ? { ...e, time: e.time - this.latencyMs / 1000 }
        : e
    this.listeners.forEach((l) => l(shifted))
  }

  /** Schedules metronome clicks. `accentEvery` marks the first beat of each group. */
  scheduleClicks(start: number, bpm: number, count: number, accentEvery: number) {
    this.stopClicks()
    if (!this.ctx || !settings.get().click) return
    const out = this.ctx.createGain()
    out.gain.value = 0.35
    out.connect(this.ctx.destination)
    this.clicks = out
    for (let i = 0; i < count; i++) {
      const t = start + (i * 60) / bpm
      const osc = this.ctx.createOscillator()
      const env = this.ctx.createGain()
      osc.frequency.value = i % accentEvery === 0 ? ACCENT_HZ : CLICK_HZ
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(i % accentEvery === 0 ? 1 : 0.6, t + 0.008)
      env.gain.linearRampToValueAtTime(0, t + 0.035)
      osc.connect(env).connect(out)
      osc.start(t)
      osc.stop(t + 0.05)
    }
  }

  stopClicks() {
    this.clicks?.disconnect()
    this.clicks = null
  }

  /** Pausing stops the clock itself, so drills and clicks stay in step. */
  pause() {
    return this.ctx?.suspend()
  }
  resume() {
    return this.ctx?.resume()
  }

  /** Plays example notes, and stops listening until they fade. */
  async play(midis: number[], gap = 0.03) {
    await this.open(false)
    const ctx = this.ctx!
    const seconds = 2
    const start = ctx.currentTime + 0.05
    midis.forEach((midi, i) => {
      const data = pluck(midiToFreq(midi), seconds, ctx.sampleRate)
      const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
      buffer.copyToChannel(data, 0)
      const node = ctx.createBufferSource()
      const gain = ctx.createGain()
      gain.gain.value = 0.5 / Math.sqrt(midis.length)
      node.buffer = buffer
      node.connect(gain).connect(ctx.destination)
      node.start(start + i * gap)
    })
    this.deafUntil = start + midis.length * gap + seconds + 0.2
  }
}

export const audio = new AudioIO()
navigator.mediaDevices?.addEventListener?.('devicechange', () => void audio.refreshDevices())

export const useAudio = () => useSyncExternalStore(audio.subscribe, audio.getState)

/** Calls the latest handler for each sound event while mounted. */
export function useAudioEvents(handler: (e: AnalyserEvent) => void) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => audio.onEvent((e) => ref.current(e)), [])
}

export const isHeard = (e: AnalyserEvent): e is Heard => e.type === 'note' || e.type === 'strum'

/** Calls the handler every frame with the audio clock. */
export function useFrame(handler: (now: number) => void, on: boolean) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    if (!on) return
    let id = 0
    const loop = () => {
      ref.current(audio.now())
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [on])
}

/** Keeps the screen on, as hands are on the guitar and not the device. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return
    let lock: WakeLockSentinel | null = null
    let ended = false
    const get = async () => {
      try {
        const l = await navigator.wakeLock.request('screen')
        if (ended) void l.release()
        else lock = l
      } catch {
        // Not allowed right now, for example on low battery. Carry on without it.
      }
    }
    const again = () => document.visibilityState === 'visible' && void get()
    void get()
    document.addEventListener('visibilitychange', again)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', again)
      void lock?.release()
    }
  }, [on])
}
