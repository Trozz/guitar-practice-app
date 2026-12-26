// Passes raw input samples to the page in blocks, with the time they were captured.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.size = 512
    this.fill = 0
    this.channels = []
  }
  process(inputs) {
    const input = inputs[0]
    if (!input.length) return true
    if (this.channels.length !== input.length) {
      this.channels = input.map(() => new Float32Array(this.size))
      this.fill = 0
    }
    const n = input[0].length
    input.forEach((data, c) => this.channels[c].set(data, this.fill))
    this.fill += n
    if (this.fill >= this.size) {
      const channels = this.channels
      this.port.postMessage(
        { channels, time: (currentFrame + n) / sampleRate },
        channels.map((c) => c.buffer),
      )
      this.channels = channels.map(() => new Float32Array(this.size))
      this.fill = 0
    }
    return true
  }
}
registerProcessor('capture', Capture)
