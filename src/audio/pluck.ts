/** A simple plucked string (Karplus-Strong), used for "Hear it" and in tests. */
export function pluck(freq: number, seconds: number, sampleRate: number, random = Math.random) {
  const out = new Float32Array(Math.round(seconds * sampleRate))
  const period = sampleRate / freq
  const n = Math.floor(period - 0.5)
  const frac = period - 0.5 - n
  const line = new Float32Array(n + 1)
  let prev = 0
  for (let i = 0; i <= n; i++) prev = line[i] = 0.5 * prev + 0.5 * (random() * 2 - 1)
  const decay = 0.996 ** (110 / freq)
  let last = 0
  for (let i = 0; i < out.length; i++) {
    const a = i % (n + 1)
    const x = line[a]
    out[i] = x
    // Read between two samples so the pitch is exact.
    const y = x * (1 - frac) + last * frac
    const after = line[(a + 1) % (n + 1)]
    line[a] = decay * 0.5 * (y + (after * (1 - frac) + x * frac))
    last = x
  }
  const fade = Math.min(out.length, Math.round(0.03 * sampleRate))
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade
  return out
}
