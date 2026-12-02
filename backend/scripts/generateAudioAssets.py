"""
FocusMantra Original Ambient Audio Asset Generator (CC0 / Original Project Assets)
Generates 15 seamlessly loopable 16-bit PCM WAV ambient soundscapes in frontend/assets/audio/.
Each sound uses overlap-add crossfading across loop boundaries to guarantee click-free looping.
"""

import math
import os
import random
import struct
import wave

SAMPLE_RATE = 22050
OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "assets", "audio")
)


def crossfade_loop(samples, fade_seconds=1.0):
    """Makes a mono float signal (-1..1) loop seamlessly via equal-power overlap-add."""
    fade_len = min(int(fade_seconds * SAMPLE_RATE), len(samples) // 4)
    body_len = len(samples) - fade_len
    out = samples[:body_len]
    for i in range(fade_len):
        t = i / float(fade_len)
        fade_in = math.sin(t * math.pi * 0.5)
        fade_out = math.cos(t * math.pi * 0.5)
        out[i] = out[i] * fade_in + samples[body_len + i] * fade_out
    return out


def normalize(samples, target_peak=0.72):
    peak = max((abs(s) for s in samples), default=1.0)
    if peak < 1e-6:
        return samples
    scale = target_peak / peak
    return [max(-0.98, min(0.98, s * scale)) for s in samples]


def lowpass(samples, cutoff_hz):
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SAMPLE_RATE
    alpha = dt / (rc + dt)
    out = [0.0] * len(samples)
    y = samples[0] if samples else 0.0
    for i, x in enumerate(samples):
        y = y + alpha * (x - y)
        out[i] = y
    return out


def highpass(samples, cutoff_hz):
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SAMPLE_RATE
    alpha = rc / (rc + dt)
    out = [0.0] * len(samples)
    y = 0.0
    prev_x = samples[0] if samples else 0.0
    for i, x in enumerate(samples):
        y = alpha * (y + x - prev_x)
        prev_x = x
        out[i] = y
    return out


def pink_noise_raw(n, rng):
    b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0
    out = [0.0] * n
    for i in range(n):
        w = rng.uniform(-1.0, 1.0)
        b0 = 0.99886 * b0 + w * 0.0555179
        b1 = 0.99332 * b1 + w * 0.0750759
        b2 = 0.96900 * b2 + w * 0.1538520
        b3 = 0.86650 * b3 + w * 0.3104856
        b4 = 0.55000 * b4 + w * 0.5329522
        b5 = -0.7616 * b5 - w * 0.0168980
        out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362
        b6 = w * 0.115926
    return out


def brown_noise_raw(n, rng):
    out = [0.0] * n
    last = 0.0
    for i in range(n):
        w = rng.uniform(-1.0, 1.0)
        last = (last + 0.025 * w) / 1.015
        out[i] = last * 3.2
    return out


def save_wav(filepath, samples):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with wave.open(filepath, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for s in samples:
            val = int(max(-32767, min(32767, round(s * 32767.0))))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))


def gen_rain(rng):
    n = SAMPLE_RATE * 9
    base = lowpass(pink_noise_raw(n, rng), 3200)
    shimmer = highpass(lowpass([rng.uniform(-1, 1) for _ in range(n)], 6500), 1800)
    out = [base[i] * 0.65 + shimmer[i] * 0.22 for i in range(n)]
    # Soft rain droplets
    for _ in range(90):
        pos = rng.randint(0, n - 900)
        freq = rng.uniform(900, 2600)
        amp = rng.uniform(0.08, 0.22)
        for j in range(600):
            env = math.exp(-j / 140.0)
            out[pos + j] += math.sin(2 * math.pi * freq * j / SAMPLE_RATE) * env * amp
    return normalize(crossfade_loop(out, 1.0), 0.68)


def gen_forest(rng):
    n = SAMPLE_RATE * 9
    breeze = lowpass(pink_noise_raw(n, rng), 900)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        swell = 0.65 + 0.35 * math.sin(2 * math.pi * 0.16 * t)
        out[i] = breeze[i] * 0.55 * swell
    # Gentle rustling foliage & distant woodland tones
    for _ in range(14):
        pos = rng.randint(0, n - 5000)
        base_f = rng.uniform(1800, 3200)
        for j in range(3600):
            tt = j / SAMPLE_RATE
            env = math.sin(math.pi * j / 3600.0) ** 2
            freq = base_f + 220 * math.sin(2 * math.pi * 9.0 * tt)
            out[pos + j] += math.sin(2 * math.pi * freq * tt) * env * 0.045
    return normalize(crossfade_loop(out, 1.0), 0.62)


def gen_ocean_waves(rng):
    n = SAMPLE_RATE * 9
    surf = lowpass(pink_noise_raw(n, rng), 1600)
    foam = highpass(lowpass(pink_noise_raw(n, rng), 4500), 900)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        wave_env = 0.35 + 0.65 * (0.5 - 0.5 * math.cos(2 * math.pi * 0.25 * t)) ** 1.4
        foam_env = (0.5 - 0.5 * math.cos(2 * math.pi * 0.25 * t - 0.6)) ** 2.2
        out[i] = surf[i] * wave_env * 0.8 + foam[i] * foam_env * 0.32
    return normalize(crossfade_loop(out, 1.0), 0.7)


def gen_waterfall(rng):
    n = SAMPLE_RATE * 7
    roar = lowpass(brown_noise_raw(n, rng), 850)
    spray = lowpass(pink_noise_raw(n, rng), 3400)
    out = [roar[i] * 0.72 + spray[i] * 0.45 for i in range(n)]
    return normalize(crossfade_loop(out, 1.0), 0.7)


def gen_birds(rng):
    n = SAMPLE_RATE * 9
    air = lowpass(pink_noise_raw(n, rng), 700)
    out = [air[i] * 0.22 for i in range(n)]
    chirp_starts = [0.5, 1.6, 2.7, 3.8, 4.9, 6.1, 7.2]
    for s_sec in chirp_starts:
        pos = int(s_sec * SAMPLE_RATE)
        notes = rng.randint(2, 4)
        for k in range(notes):
            start = pos + k * int(0.18 * SAMPLE_RATE)
            dur = int(rng.uniform(0.11, 0.16) * SAMPLE_RATE)
            f0 = rng.uniform(2200, 3900)
            f1 = f0 * rng.uniform(0.85, 1.28)
            if start + dur >= n:
                continue
            phase = 0.0
            for j in range(dur):
                frac = j / float(dur)
                freq = f0 + (f1 - f0) * frac
                phase += 2 * math.pi * freq / SAMPLE_RATE
                env = math.sin(math.pi * frac) ** 1.5
                out[start + j] += math.sin(phase) * env * 0.22
    return normalize(crossfade_loop(out, 1.0), 0.62)


def gen_thunderstorm(rng):
    n = SAMPLE_RATE * 9
    rain = lowpass(pink_noise_raw(n, rng), 2800)
    rumble = lowpass(brown_noise_raw(n, rng), 140)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        # Two rolling thunder swells inside the loop
        t1 = math.exp(-((t - 2.4) ** 2) / 1.1)
        t2 = 0.75 * math.exp(-((t - 6.0) ** 2) / 1.5)
        thunder = rumble[i] * (0.35 + 2.1 * (t1 + t2))
        out[i] = rain[i] * 0.45 + thunder * 0.9
    return normalize(crossfade_loop(out, 1.0), 0.74)


def gen_white_noise(rng):
    n = SAMPLE_RATE * 7
    raw = lowpass([rng.uniform(-1.0, 1.0) for _ in range(n)], 8500)
    return normalize(crossfade_loop(raw, 1.0), 0.55)


def gen_pink_noise(rng):
    n = SAMPLE_RATE * 7
    raw = lowpass(pink_noise_raw(n, rng), 6500)
    return normalize(crossfade_loop(raw, 1.0), 0.65)


def gen_brown_noise(rng):
    n = SAMPLE_RATE * 7
    raw = lowpass(brown_noise_raw(n, rng), 550)
    return normalize(crossfade_loop(raw, 1.0), 0.72)


def gen_coffee_shop(rng):
    n = SAMPLE_RATE * 9
    room = highpass(lowpass(pink_noise_raw(n, rng), 1100), 140)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        chatter_mod = 0.7 + 0.3 * math.sin(2 * math.pi * 0.45 * t) * math.cos(2 * math.pi * 0.19 * t)
        out[i] = room[i] * 0.6 * chatter_mod
    # Soft ceramic cup clinks & espresso hiss
    for c_sec in [1.4, 4.3, 6.7]:
        pos = int(c_sec * SAMPLE_RATE)
        for j in range(1800):
            env = math.exp(-j / 320.0)
            tt = j / SAMPLE_RATE
            clink = (
                math.sin(2 * math.pi * 2450 * tt) * 0.5
                + math.sin(2 * math.pi * 3890 * tt) * 0.3
            )
            out[pos + j] += clink * env * 0.12
    return normalize(crossfade_loop(out, 1.0), 0.64)


def gen_library(rng):
    n = SAMPLE_RATE * 9
    air = lowpass(brown_noise_raw(n, rng), 320)
    hush = lowpass(pink_noise_raw(n, rng), 900)
    out = [air[i] * 0.5 + hush[i] * 0.16 for i in range(n)]
    # Ultra-soft page turns
    for p_sec in [2.1, 5.8]:
        pos = int(p_sec * SAMPLE_RATE)
        dur = int(0.32 * SAMPLE_RATE)
        rustle = highpass(lowpass([rng.uniform(-1, 1) for _ in range(dur)], 3800), 1200)
        for j in range(dur):
            env = math.sin(math.pi * j / float(dur)) ** 2
            out[pos + j] += rustle[j] * env * 0.2
    return normalize(crossfade_loop(out, 1.0), 0.52)


def gen_fireplace(rng):
    n = SAMPLE_RATE * 9
    hearth = lowpass(brown_noise_raw(n, rng), 260)
    flames = highpass(lowpass(pink_noise_raw(n, rng), 1500), 250)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        flicker = 0.78 + 0.22 * math.sin(2 * math.pi * 1.3 * t)
        out[i] = hearth[i] * 0.72 + flames[i] * 0.28 * flicker
    # Crisp wood crackles & snaps
    for _ in range(70):
        pos = rng.randint(0, n - 500)
        amp = rng.uniform(0.25, 0.75)
        decay = rng.uniform(18.0, 55.0)
        for j in range(280):
            env = math.exp(-j / decay)
            out[pos + j] += rng.uniform(-1.0, 1.0) * env * amp
    return normalize(crossfade_loop(out, 1.0), 0.7)


def gen_gentle_wind(rng):
    n = SAMPLE_RATE * 9
    raw = pink_noise_raw(n, rng)
    band = highpass(lowpass(raw, 950), 180)
    deep = lowpass(brown_noise_raw(n, rng), 240)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        gust = 0.4 + 0.6 * (0.5 - 0.5 * math.cos(2 * math.pi * 0.25 * t))
        whistle = math.sin(2 * math.pi * (340 + 45 * math.sin(2 * math.pi * 0.25 * t)) * t) * 0.035 * gust
        out[i] = band[i] * 0.65 * gust + deep[i] * 0.45 + whistle
    return normalize(crossfade_loop(out, 1.0), 0.65)


def gen_soft_piano(_rng):
    # Warm 8-second loop (4 chords x 2s each) in D major pentatonic
    n = SAMPLE_RATE * 9
    out = [0.0] * n
    chords = [
        [293.66, 369.99, 440.00, 554.37],  # Dmaj7
        [246.94, 329.63, 392.00, 493.88],  # Bm7(add11)
        [196.00, 293.66, 369.99, 493.88],  # Gmaj7
        [220.00, 329.63, 440.00, 554.37],  # A6
    ]
    for idx, freqs in enumerate(chords):
        start_base = int((idx * 2.0) * SAMPLE_RATE)
        for k, f in enumerate(freqs):
            start = start_base + int(k * 0.16 * SAMPLE_RATE)
            dur = int(2.6 * SAMPLE_RATE)
            for j in range(dur):
                if start + j >= n:
                    break
                t = j / SAMPLE_RATE
                attack = min(1.0, t / 0.04)
                decay = math.exp(-t / 1.15)
                env = attack * decay
                tone = (
                    math.sin(2 * math.pi * f * t) * 0.72
                    + math.sin(2 * math.pi * f * 2.0 * t) * 0.18 * math.exp(-t / 0.55)
                    + math.sin(2 * math.pi * f * 0.5 * t) * 0.12
                )
                out[start + j] += tone * env * 0.22
    return normalize(crossfade_loop(out, 1.0), 0.62)


def gen_ambient_instrumental(_rng):
    # Lush evolving harmonic synth pad in Dmaj9
    n = SAMPLE_RATE * 9
    out = [0.0] * n
    pad_freqs = [146.83, 220.00, 277.18, 329.63, 369.99, 440.00]
    for i in range(n):
        t = i / SAMPLE_RATE
        sample = 0.0
        for idx, f in enumerate(pad_freqs):
            lfo = 0.65 + 0.35 * math.sin(2 * math.pi * (0.125 * (idx % 3 + 1)) * t + idx)
            detune = 1.0 + 0.0018 * math.sin(2 * math.pi * 0.25 * t + idx)
            sample += math.sin(2 * math.pi * f * detune * t) * lfo
        out[i] = sample / len(pad_freqs)
    return normalize(crossfade_loop(out, 1.0), 0.6)


GENERATORS = {
    "rain": gen_rain,
    "forest": gen_forest,
    "ocean-waves": gen_ocean_waves,
    "waterfall": gen_waterfall,
    "birds": gen_birds,
    "thunderstorm": gen_thunderstorm,
    "white-noise": gen_white_noise,
    "pink-noise": gen_pink_noise,
    "brown-noise": gen_brown_noise,
    "coffee-shop": gen_coffee_shop,
    "library": gen_library,
    "fireplace": gen_fireplace,
    "gentle-wind": gen_gentle_wind,
    "soft-piano": gen_soft_piano,
    "ambient-instrumental": gen_ambient_instrumental,
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for idx, (sound_id, fn) in enumerate(GENERATORS.items()):
        rng = random.Random(202600 + idx)
        samples = fn(rng)
        path = os.path.join(OUT_DIR, f"{sound_id}.wav")
        save_wav(path, samples)
        size_kb = os.path.getsize(path) / 1024.0
        dur_sec = len(samples) / float(SAMPLE_RATE)
        print(f"Generated {sound_id}.wav ({dur_sec:.1f}s, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
