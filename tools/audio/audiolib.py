"""Shared helpers for the audio tools: ffmpeg I/O, loudness, slicing, seamless loops, encoding, seam checks.

ffmpeg comes from the free `imageio-ffmpeg` pip package (a static ffmpeg 7 build with libopus and libmp3lame),
or from FFMPEG=<path> / an ffmpeg on PATH. Everything else is numpy.
"""
import os
import re
import shutil
import subprocess
import wave
from pathlib import Path

import numpy as np

SR = 48000


def ffmpeg_exe():
    if os.environ.get('FFMPEG'):
        return os.environ['FFMPEG']
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        exe = shutil.which('ffmpeg')
        if not exe:
            raise SystemExit('ffmpeg not found: pip install imageio-ffmpeg (free), or set FFMPEG=<path>')
        return exe


def run(args, **kw):
    return subprocess.run([ffmpeg_exe(), '-hide_banner', '-nostdin', *args], capture_output=True, check=True, **kw)


def decode(path, channels=1, hp=None, lp=None, sr=SR):
    """Decode any file to float32 [frames, channels] at sr, with optional high/low-pass (2nd order, applied twice)."""
    filt = []
    if hp:
        filt += [f'highpass=f={hp}', f'highpass=f={hp}']
    if lp:
        filt += [f'lowpass=f={lp}', f'lowpass=f={lp}']
    args = ['-i', str(path), '-ac', str(channels), '-ar', str(sr)]
    if filt:
        args += ['-af', ','.join(filt)]
    out = run(args + ['-f', 'f32le', '-']).stdout
    return np.frombuffer(out, dtype=np.float32).reshape(-1, channels).astype(np.float64)


def write_wav(path, x, sr=SR):
    x = np.atleast_2d(x.T).T if x.ndim == 1 else x
    pcm = (np.clip(x, -1, 1) * 32767).round().astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(pcm.shape[1])
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def loudness(path):
    """EBU R128 via ffmpeg: integrated LUFS, max momentary LUFS, true peak dBTP."""
    # 0.4 s of silence each side so clips shorter than the 400 ms momentary window are still measured
    err = run(['-v', 'verbose', '-i', str(path), '-af', 'adelay=400:all=1,apad=pad_dur=0.4,ebur128=peak=true:framelog=verbose',
               '-f', 'null', '-']).stderr.decode('utf-8', 'replace')
    moments = [float(v) for v in re.findall(r'\bM:\s*(-?[\d.]+|-inf)', err) if v != '-inf']
    integ = re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', err)
    peak = re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', err)
    f = lambda v: float(v) if v not in ('-inf',) else -120.0
    return {
        'integrated': f(integ[-1]) if integ else -120.0,
        'momentaryMax': max(moments) if moments else -120.0,
        'truePeak': f(peak[-1]) if peak else 0.0,
    }


K_STAGES = (([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585]),
            ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621]))


def k_weight(x, sr=SR):
    """BS.1770 K-weighting (48 kHz biquads) applied as an exact frequency response on a zero-padded FFT."""
    n = len(x) + sr  # pad 1 s so the IIR tail does not wrap around
    nfft = 1 << (n - 1).bit_length()
    z = np.exp(-1j * np.pi * np.fft.rfftfreq(nfft, 1 / sr) / (sr / 2))
    h = np.ones_like(z)
    for b, a in K_STAGES:
        h = h * (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)
    X = np.fft.rfft(x, nfft, axis=0)
    return np.fft.irfft(X * h[:, None], nfft, axis=0)[:len(x)]


def loudness_np(x, sr=SR):
    """EBU R128 / BS.1770-4 in numpy: integrated LUFS (gated), max momentary LUFS (400 ms), true peak dBTP (4x)."""
    x = np.atleast_2d(x.T).T if x.ndim == 1 else x
    pad = np.zeros((int(0.4 * sr), x.shape[1]))
    y = k_weight(np.concatenate([pad, x, pad]), sr)
    w, h = int(0.4 * sr), int(0.1 * sr)
    c = np.concatenate([np.zeros((1, y.shape[1])), np.cumsum(y * y, axis=0)])
    starts = np.arange(0, len(y) - w + 1, h)
    ms = ((c[starts + w] - c[starts]) / w).sum(axis=1)
    lk = -0.691 + 10 * np.log10(ms + 1e-20)
    inner = (starts >= len(pad)) & (starts + w <= len(pad) + len(x))  # integrated: blocks inside the clip only
    msi = ms[inner] if inner.any() else ms
    lki = lk[inner] if inner.any() else lk
    gated = msi[lki > -70]
    integ = -120.0
    if len(gated):
        rel = -0.691 + 10 * np.log10(gated.mean()) - 10
        g2 = msi[(lki > -70) & (lki > rel)]
        integ = float(-0.691 + 10 * np.log10(g2.mean())) if len(g2) else -120.0
    up = np.fft.irfft(np.fft.rfft(x, axis=0), 4 * len(x), axis=0) * 4  # 4x oversampled for true peak
    tp = float(20 * np.log10(np.abs(up).max() + 1e-12))
    return {'integrated': integ, 'momentaryMax': float(lk.max()), 'truePeak': tp}


def env_db(x, hop=0.01, win=0.03, sr=SR):
    """RMS envelope in dBFS (mono mix) with hop seconds."""
    m = x.mean(axis=1) if x.ndim == 2 else x
    h, w = int(hop * sr), int(win * sr)
    c = np.concatenate([[0.0], np.cumsum(m * m)])
    starts = np.arange(0, max(1, len(m) - w), h)
    ends = np.minimum(starts + w, len(m))
    rms = np.sqrt((c[ends] - c[starts]) / np.maximum(1, ends - starts) + 1e-12)
    return 20 * np.log10(rms)


def calm_window(x, dur, sr=SR, step=0.5):
    """Start (s) of the dur-second window with the steadiest level: no sudden events in an ambient bed."""
    e = env_db(x, hop=0.1, win=0.4, sr=sr)
    n = int(dur / 0.1)
    if len(e) <= n:
        return 0.0
    best, best_s = None, 0.0
    for i in range(0, len(e) - n, int(step / 0.1)):
        seg = e[i:i + n]
        score = seg.std() + 0.5 * max(0.0, seg.max() - np.median(seg) - 6)
        if best is None or score < best:
            best, best_s = score, i * 0.1
    return best_s


def loud_window(x, dur, sr=SR):
    """Start (s) of the dur-second window with the most energy (e.g. the whistle in a kettle recording)."""
    e = 10 ** (env_db(x, hop=0.05, win=0.2, sr=sr) / 10)
    n = int(dur / 0.05)
    if len(e) <= n:
        return 0.0
    c = np.convolve(e, np.ones(n), 'valid')
    return float(np.argmax(c) * 0.05)


def make_loop(x, dur, start, xfade=2.0, pad=0.25, sr=SR):
    """Seamless loop of dur seconds: the tail after `dur` is equal-power crossfaded into the head.

    The file is wrap-padded with `pad` seconds of the loop's own end before and start after, so the loop points
    (pad, pad + dur) stay seamless even if a browser's decoder shifts the audio by a few ms (MP3 encoder delay).
    Returns (samples, loopStart_s, loopEnd_s).
    """
    s, L, X, P = int(start * sr), int(dur * sr), int(xfade * sr), int(pad * sr)
    seg = x[s:s + L + X]
    if len(seg) < L + X:
        raise ValueError(f'source too short for a {dur}s loop with {xfade}s crossfade')
    t = np.linspace(0, np.pi / 2, X)[:, None]
    loop = seg[:L].copy()
    loop[:X] = seg[:X] * np.sin(t) + seg[L:L + X] * np.cos(t)
    out = np.concatenate([loop[-P:], loop, loop[:P]])
    return out, P / sr, (P + L) / sr


def fade(x, fin=0.005, fout=0.03, sr=SR):
    x = x.copy()
    a, b = min(int(fin * sr), len(x) // 4), min(int(fout * sr), len(x) // 2)
    if a:
        x[:a] *= np.linspace(0, 1, a)[:, None]
    if b:
        x[-b:] *= (np.cos(np.linspace(0, np.pi / 2, b)) ** 2)[:, None]
    return x


def trim(x, floor_db=-50, pre=0.01, sr=SR):
    e = env_db(x)
    thr = max(floor_db, e.max() - 50)
    on = np.where(e > thr)[0]
    if len(on) == 0:
        return x
    a = max(0, int((on[0] * 0.01 - pre) * sr))
    b = min(len(x), int((on[-1] * 0.01 + 0.06) * sr))
    return x[a:b]


def slices(x, count, length, sr=SR, min_gap=None):
    """Onset slicing for one-shot pools: the `count` strongest separate hits, each up to `length` s, in time order."""
    e = env_db(x)
    hop = 0.01
    rise = np.diff(e, prepend=e[0])
    floor = max(-55, e.max() - 35)
    gap = int((min_gap or max(0.12, length * 0.6)) / hop)
    cands = [i for i in range(1, len(e)) if e[i] > floor and rise[i] > 3 and e[i] >= e[max(0, i - 3):i + 1].max()]
    # strongest first, keep separated onsets
    peaks = sorted(cands, key=lambda i: -e[i:i + 10].max())
    chosen = []
    for i in peaks:
        if all(abs(i - j) >= gap for j in chosen):
            chosen.append(i)
        if len(chosen) >= count * 2:
            break
    chosen = sorted(chosen, key=lambda i: -e[i:i + 10].max())[:count]
    out = []
    for i in sorted(chosen):
        a = max(0, int((i * hop - 0.015) * sr))
        b = min(len(x), a + int(length * sr))
        nxt = [j for j in cands if j > i + 8]
        if nxt:  # stop before the next hit
            b = min(b, int((nxt[0] * hop - 0.01) * sr))
        seg = x[a:b]
        # end where the level falls 40 dB below the slice peak
        se = env_db(seg)
        if len(se):
            tail = np.where(se > se.max() - 40)[0]
            seg = seg[:min(len(seg), int((tail[-1] * hop + 0.05) * sr))]
        if len(seg) > int(0.05 * sr):
            out.append(fade(seg, 0.003, min(0.04, len(seg) / sr / 3)))
    return out


def encode(wav, out_base, channels):
    """Opus in WebM (primary) and MP3 (fallback). Returns {fmt: path}."""
    opus_rate = '48k' if channels == 2 else '32k'
    mp3_rate = '96k' if channels == 2 else '64k'
    webm, mp3 = out_base.with_suffix('.webm'), out_base.with_suffix('.mp3')
    out_base.parent.mkdir(parents=True, exist_ok=True)
    run(['-y', '-i', str(wav), '-map', '0:a', '-c:a', 'libopus', '-b:a', opus_rate, '-vbr', 'on', '-application', 'audio',
         '-map_metadata', '-1', '-fflags', '+bitexact', str(webm),
         '-map', '0:a', '-c:a', 'libmp3lame', '-b:a', mp3_rate, '-map_metadata', '-1', '-write_xing', '1', str(mp3)])
    return {'webm': webm, 'mp3': mp3}


def seam_check(encoded, reference, loop_start, loop_end, sr=SR):
    """AUD-07: decode the encoded file, align it to the reference, and compare the jump across the loop point
    with the signal's own sample-to-sample steps. ratio <= 1.0 means the wrap is no larger than an ordinary step."""
    y = decode(encoded, channels=reference.shape[1]).mean(axis=1)
    r = reference.mean(axis=1)
    n = min(len(r), len(y), sr)
    lag_max = 3000
    best, lag = -1, 0
    for d in range(-lag_max, lag_max + 1, 1):
        a = r[lag_max:n - lag_max]
        b = y[lag_max + d:n - lag_max + d]
        c = float(np.dot(a, b))
        if c > best:
            best, lag = c, d
    ls, le = int(round(loop_start * sr)) + lag, int(round(loop_end * sr)) + lag
    seg = y[ls:le]
    steps = np.abs(np.diff(seg))
    jump = abs(seg[0] - seg[-1])
    ref = np.percentile(steps, 99.9) + 1e-9
    return {'offsetSamples': lag, 'jump': float(jump), 'p999Step': float(ref), 'ratio': float(jump / ref)}


def band_energy(x, sr=SR):
    """Fraction of spectral energy per band, for the spectral checks (ADK-S*)."""
    m = x.mean(axis=1) if x.ndim == 2 else x
    spec = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2
    f = np.fft.rfftfreq(len(m), 1 / sr)
    tot = spec.sum() + 1e-12
    band = lambda lo, hi: float(spec[(f >= lo) & (f < hi)].sum() / tot)
    return {'<70': band(0, 70), '150-400': band(150, 400), '>300': band(300, sr / 2), '2k-6k': band(2000, 6000),
            '3k-4k': band(3000, 4000)}


def file_size(p):
    return Path(p).stat().st_size
