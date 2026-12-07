"""Own-work synthesis for the town's signature sounds (magic, ritual, UI). numpy only, fixed seeds.

Design rules: soft attacks, warm low-passed tones, pentatonic (D major pentatonic: D E F# A B) so cues sit
with Pahari and Kashmiri folk, natural decays, and a gentle room/hall reverb. Never loud, never "game" bleeps.
Each function returns float64 [frames, channels] at 48 kHz, roughly normalised; process.py sets loudness.
"""
import numpy as np

SR = 48000
NOTE = {'D3': 146.83, 'A3': 220.0, 'D4': 293.66, 'E4': 329.63, 'F#4': 369.99, 'A4': 440.0, 'B4': 493.88,
        'D5': 587.33, 'E5': 659.26, 'F#5': 739.99, 'A5': 880.0, 'B5': 987.77, 'D6': 1174.66, 'E6': 1318.51,
        'F#6': 1479.98, 'A6': 1760.0, 'B6': 1975.53, 'D7': 2349.32}


def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def lowpass(x, fc):
    """Gentle zero-phase low-pass in the frequency domain (2nd-order-like roll-off)."""
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    h = 1 / (1 + (f / fc) ** 4) ** 0.5
    return np.fft.irfft(X * (h[:, None] if x.ndim == 2 else h), n=len(x), axis=0)


def highpass(x, fc):
    return x - lowpass(x, fc)


def reverb(x, t60=2.2, wet=0.3, seed=1, damp=5000):
    """Stereo convolution reverb with a generated, decorrelated, damped noise impulse response (own work)."""
    rng = np.random.default_rng(seed)
    n = int(t60 * SR)
    t = np.arange(n) / SR
    env = np.exp(-6.91 * t / t60)
    irs = [lowpass(rng.standard_normal(n) * env, damp) for _ in range(2)]
    irs = [ir / np.sqrt((ir ** 2).sum()) for ir in irs]
    mono = x.mean(axis=1) if x.ndim == 2 else x
    L = len(mono) + n
    nfft = 1 << (L - 1).bit_length()
    M = np.fft.rfft(mono, nfft)
    tail = np.stack([np.fft.irfft(M * np.fft.rfft(ir, nfft), nfft)[:L] for ir in irs], axis=1)
    dry = np.zeros((L, 2))
    dry[:len(x)] = x if x.ndim == 2 else np.stack([x, x], 1)
    return dry * (1 - wet) + tail * wet * 0.6


def pan(x, p):
    """Equal-power pan, p in [-1, 1]."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def place(buf, x, at):
    i = int(at * SR)
    end = min(len(buf), i + len(x))
    buf[i:end] += x[:end - i]


def tone(f, dur, partials, attack=0.004, rng=None, detune=0.0):
    """Additive tone: partials = [(ratio, amp, decay_s)], with a soft attack and slight random detune."""
    t = t_axis(dur)
    out = np.zeros_like(t)
    for ratio, amp, dec in partials:
        cents = (rng.uniform(-detune, detune) if rng is not None else 0.0)
        fr = f * ratio * 2 ** (cents / 1200)
        if fr > SR / 2.2:
            continue
        out += amp * np.sin(2 * np.pi * fr * t + (rng.uniform(0, 6.28) if rng is not None else 0)) * np.exp(-t / dec)
    a = int(attack * SR)
    out[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    return out


def crystal(f, dur=2.2, rng=None):
    # glass-like: a few inharmonic partials, short upper decays
    return tone(f, dur, [(1, 1, 0.9), (2.76, 0.25, 0.35), (5.40, 0.08, 0.15), (2.0, 0.1, 0.5)], 0.002, rng, 4)


def kalimba(f, dur=1.6, rng=None):
    return tone(f, dur, [(1, 1, 0.55), (2.0, 0.10, 0.25), (5.9, 0.05, 0.05), (3.0, 0.04, 0.2)], 0.003, rng, 3)


def handbell(f, dur=4.0, rng=None):
    return tone(f, dur, [(1, 1, 1.8), (2.0, 0.35, 1.2), (3.0, 0.12, 0.7), (4.2, 0.10, 0.4), (5.4, 0.05, 0.25)],
                0.003, rng, 3)


def pad(freqs, dur, attack, release, rng):
    """Warm swell: detuned soft harmonics with a slow amplitude envelope, low-passed."""
    t = t_axis(dur)
    out = np.zeros((len(t), 2))
    for i, f in enumerate(freqs):
        for side in (0, 1):
            for h, amp in ((1, 1.0), (2, 0.35), (3, 0.12), (4, 0.05)):
                fr = f * h * 2 ** (rng.uniform(-6, 6) / 1200)
                lfo = 1 + 0.15 * np.sin(2 * np.pi * rng.uniform(0.1, 0.3) * t + rng.uniform(0, 6.28))
                out[:, side] += amp * lfo * np.sin(2 * np.pi * fr * t + rng.uniform(0, 6.28)) / (1 + i * 0.3)
    env = np.ones_like(t)
    a, r = int(attack * SR), int(release * SR)
    env[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    env[-r:] = np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return lowpass(out * env[:, None], 2200)


def air(dur, lo, hi, rng, env):
    """Breathy shimmer: band-limited noise under an envelope."""
    n = rng.standard_normal((int(dur * SR), 2))
    return highpass(lowpass(n, hi), lo) * env[:, None]


def norm(x, peak=0.5):
    return x * (peak / (np.abs(x).max() + 1e-12))


# ---- the sounds -------------------------------------------------------------------------------------------------

def fairy_appear(seed=11):
    rng = np.random.default_rng(seed)
    dur = 3.6
    buf = np.zeros((int(dur * SR), 2))
    notes = ['A5', 'B5', 'D6', 'E6', 'F#6', 'A6', 'B6', 'D7']
    at = 0.0
    for i, n in enumerate(notes):
        place(buf, pan(crystal(NOTE[n], 2.2, rng) * (0.55 + 0.45 * rng.random()) * (1 - i * 0.05), rng.uniform(-0.7, 0.7)), at)
        at += rng.uniform(0.06, 0.13)
    t = t_axis(dur)
    buf += 0.05 * air(dur, 5000, 12000, rng, np.exp(-((t - 0.5) / 0.45) ** 2))
    return norm(reverb(buf, 2.6, 0.45, seed))


def fairy_vanish(seed=12):
    rng = np.random.default_rng(seed)
    dur = 3.2
    buf = np.zeros((int(dur * SR), 2))
    notes = ['D7', 'B6', 'A6', 'F#6', 'E6', 'D6']
    at = 0.05
    for i, n in enumerate(notes):
        place(buf, pan(crystal(NOTE[n], 1.6, rng) * 0.6 * (1 - i * 0.13), rng.uniform(-0.6, 0.6)), at)
        at += rng.uniform(0.1, 0.18)
    t = t_axis(dur)
    buf += 0.06 * air(dur, 4000, 10000, rng, np.exp(-t / 0.8) * np.clip(t / 0.05, 0, 1))
    return norm(lowpass(reverb(buf, 2.2, 0.5, seed), 9000))


def wish_bloom(seed=13):
    rng = np.random.default_rng(seed)
    dur = 5.0
    buf = np.zeros((int(dur * SR), 2))
    seq = ['D4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5']
    at = 0.0
    for i, n in enumerate(seq):
        place(buf, pan(kalimba(NOTE[n], 2.0, rng) * (0.6 + i * 0.04), -0.5 + i / len(seq)), at)
        at += 0.16 - i * 0.008
    swell = pad([NOTE['D4'], NOTE['A4'], NOTE['F#5']], 3.6, 1.4, 1.8, rng)
    place(buf, swell * 0.10, 0.3)
    place(buf, pan(crystal(NOTE['D6'], 2.4, rng) * 0.35, 0.2), at + 0.05)
    return norm(reverb(buf, 2.8, 0.4, seed))


def closing_glow(seed=14):
    rng = np.random.default_rng(seed)
    p = pad([NOTE['D3'], NOTE['A3'], NOTE['D4'], NOTE['F#4'], NOTE['E5']], 7.0, 2.4, 3.2, rng)
    return norm(reverb(p, 3.0, 0.35, seed))


def closing_bells(seed=15):
    rng = np.random.default_rng(seed)
    dur = 8.0
    buf = np.zeros((int(dur * SR), 2))
    at = 0.0
    for n in ['D5', 'A4', 'F#5', 'D5', 'A4']:
        place(buf, pan(handbell(NOTE[n], 4.5, rng) * rng.uniform(0.6, 0.85), rng.uniform(-0.4, 0.4)), at)
        at += rng.uniform(0.75, 1.1)
    return norm(lowpass(reverb(buf, 3.2, 0.35, seed), 7000))


def discovery(seed=16):
    rng = np.random.default_rng(seed)
    dur = 4.0
    buf = np.zeros((int(dur * SR), 2))
    for n, at, g in [('A4', 0.0, 0.7), ('D5', 0.18, 0.75), ('E5', 0.36, 0.8), ('A5', 0.62, 1.0)]:
        place(buf, pan(kalimba(NOTE[n], 2.4, rng) * g, rng.uniform(-0.3, 0.3)), at)
    place(buf, pan(crystal(NOTE['F#6'], 2.0, rng) * 0.25, 0.4), 0.64)
    return norm(reverb(buf, 2.4, 0.38, seed))


def blessing(seed=17):
    rng = np.random.default_rng(seed)
    p = pad([NOTE['D3'], NOTE['A3'], NOTE['F#4']], 5.0, 1.2, 2.6, rng)
    buf = np.zeros((len(p) + SR, 2))
    place(buf, p, 0)
    place(buf, pan(handbell(NOTE['D5'], 4.0, rng) * 0.25, 0.0), 0.9)
    return norm(reverb(buf, 2.6, 0.3, seed))


def lantern_glow(seed=18):
    rng = np.random.default_rng(seed)
    dur = 1.6
    t = t_axis(dur)
    env = np.clip(t / 0.06, 0, 1) * np.exp(-np.maximum(t - 0.06, 0) / 0.35)
    whoomp = lowpass(rng.standard_normal(len(t)), 600) * env
    hiss = highpass(lowpass(rng.standard_normal(len(t)), 7000), 2500) * 0.08 * np.clip(t / 0.1, 0, 1) * np.exp(-t / 0.6)
    x = whoomp + hiss
    return norm(reverb(np.stack([x, x], 1), 0.8, 0.15, seed)[:, :1])


def wish_write(seed=19):
    """Soft pen on cloth: short strokes of band-passed friction noise with fine grain."""
    rng = np.random.default_rng(seed)
    dur = 2.6
    t = t_axis(dur)
    out = np.zeros(len(t))
    at = 0.05
    while at < dur - 0.3:
        L = rng.uniform(0.09, 0.24)
        n = int(L * SR)
        env = np.sin(np.linspace(0, np.pi, n)) ** 1.5
        grain = 1 + 0.6 * (rng.random(n) < 0.004)
        seg = rng.standard_normal(n) * env * grain * rng.uniform(0.5, 1)
        place(out[:, None], seg[:, None], at)
        at += L + rng.uniform(0.03, 0.12)
    x = highpass(lowpass(out, 4500), 1200)
    return norm(x[:, None])


def ui_click(seed=20, variant=0):
    rng = np.random.default_rng(seed + variant)
    dur = 0.12
    t = t_axis(dur)
    f = [1250, 1400, 1150][variant % 3]
    body = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.012)
    tick = highpass(lowpass(rng.standard_normal(len(t)), 5000), 1500) * np.exp(-t / 0.002) * 0.3
    x = body + tick
    x[:48] *= np.linspace(0, 1, 48)
    return norm(x[:, None])


def ui_confirm(seed=21):
    rng = np.random.default_rng(seed)
    buf = np.zeros((int(1.2 * SR), 1))
    place(buf, kalimba(NOTE['A5'], 0.9, rng)[:, None] * 0.8, 0)
    place(buf, kalimba(NOTE['D6'], 1.0, rng)[:, None], 0.09)
    return norm(reverb(buf, 0.9, 0.15, seed)[:, :1])


def ui_toggle(seed=22):
    rng = np.random.default_rng(seed)
    return norm(kalimba(NOTE['E6'], 0.5, rng)[:, None])


SYNTHS = {name: fn for name, fn in globals().items() if callable(fn) and name in {
    'fairy_appear', 'fairy_vanish', 'wish_bloom', 'closing_glow', 'closing_bells', 'discovery', 'blessing',
    'lantern_glow', 'wish_write', 'ui_click', 'ui_confirm', 'ui_toggle'}}


def render(name, variant=0):
    fn = SYNTHS[name]
    return fn(variant=variant) if name == 'ui_click' else fn()
