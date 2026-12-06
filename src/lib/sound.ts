let ctx: AudioContext | null = null
let enabled = true

export function setSoundEnabled(v: boolean) {
  enabled = v
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.08) {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, ctx.currentTime + start)
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur)
  o.connect(g).connect(ctx.destination)
  o.start(ctx.currentTime + start)
  o.stop(ctx.currentTime + start + dur + 0.02)
}

export function play(kind: 'correct' | 'wrong' | 'finish' | 'badge' | 'click') {
  if (!enabled) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    switch (kind) {
      case 'correct':
        tone(660, 0, 0.12)
        tone(990, 0.08, 0.18)
        break
      case 'wrong':
        tone(220, 0, 0.18, 'triangle', 0.07)
        tone(185, 0.1, 0.22, 'triangle', 0.06)
        break
      case 'finish':
        ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22))
        break
      case 'badge':
        ;[784, 988, 1175].forEach((f, i) => tone(f, i * 0.07, 0.3, 'sine', 0.06))
        break
      case 'click':
        tone(880, 0, 0.04, 'sine', 0.03)
        break
    }
  } catch {
    /* audio not available */
  }
}
