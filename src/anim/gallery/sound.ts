// Placeholder sounds for event markers in the gallery. The sound branch's catalogue (src/audio/ there) is not on this
// branch, so each event plays a soft synthesised tick whose pitch follows the name; at integration the shared bus
// sends the same names to the sound engine, which plays the real files.
let ctx: AudioContext | null = null

export function playPlaceholder(name: string) {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    let h = 0
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
    const t = ctx.currentTime
    const osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter()
    osc.type = name.includes('clap') || name.includes('strike') || name.includes('foot') ? 'square' : 'sine'
    osc.frequency.value = 220 + (h % 600)
    f.type = 'lowpass'; f.frequency.value = 1800
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(name.includes('foot') ? 0.02 : 0.05, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    osc.connect(f).connect(g).connect(ctx.destination)
    osc.start(t); osc.stop(t + 0.2)
  } catch { /* no audio in this browser: markers still show in the log */ }
}
