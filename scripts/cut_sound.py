"""Cuts recordings from their sources: python3 scripts/cut_sound.py PCM_FOLDER OUT

The site itself plays them as a 16-bit game would: scripts/snes.py makes those files, with the cuts for "imperial" and the fights from here.

PCM_FOLDER holds the sources of docs/sources.md, decoded to 16-bit stereo at 44.1 kHz as <name>.pcm. Needs numpy and lameenc.
Nothing is added to the recordings: they are cut, faded at the ends, brought to one loudness and saved as MP3."""
import sys
from pathlib import Path

import lameenc
import numpy as np

RATE = 44100
# name: ([(source, from, to in seconds, loudness)], fade in, fade out, loudness in dB, channels)
CUTS = {
    'brejeiro-1914': ([('brejeiro', 0, 190, 1)], .5, 1.5, -20, 1),
    'vihuela': ([('mudarra', 0, 127, 1)], .3, 1.5, -20, 2),
    'turcs': ([('lully', 0, 129.5, 1)], .05, 1.5, -20, 2),
    'corte': ([('ayres', 0, 98, 1)], .05, 1, -20, 2),
    'imperial': ([('mars', 28, 130, 1)], .8, 6, -20, 1),
    'cristo': ([('tuebingen', 5.55, 17.85, 1)], .04, .35, -18, 1),
    'cry': ([('fs563011', .3, 9.3, 1)], .02, 2, -18, 2),
    'swords': ([('fs568790', 8.1, 17.1, 1), ('fs568790', 48.2, 57.2, .8)], .02, 1.5, -18, 2),
    'volley': ([('fs675623', 0, 9.6, 1)], .01, 1.5, -16, 1),
    'muskets': ([('fs675624', 4, 14, 1)], .05, 1.5, -18, 1),
    'cannon1': ([('cannon_fire_1', 0, 2.8, 1)], 0, .5, -18, 2),
    'cannon2': ([('cannon_hit_wall_1', 0, 3, 1)], 0, .3, -19, 2),
}


def cut(folder, name):
    """One cut, as samples between -1 and 1, and how much of it had to be rounded off."""
    parts, rise, fall, loud, channels = CUTS[name]
    n = round(max(b - a for _, a, b, _ in parts) * RATE)
    mix = np.zeros((n, 2))
    for source, a, b, v in parts:
        x = np.fromfile(Path(folder) / f'{source}.pcm', dtype='<i2').reshape(-1, 2)[round(a * RATE):round(b * RATE)] / 32768
        mix[:len(x)] += x * v
    mix = mix.mean(1, keepdims=True) if channels == 1 else mix
    mix *= 10 ** (loud / 20) / np.sqrt((mix ** 2).mean())
    # Rounds off the few peaks that would not fit.
    over = np.abs(mix) > .7
    mix[over] = np.sign(mix[over]) * (.7 + .27 * np.tanh((np.abs(mix[over]) - .7) / .27))
    t = np.arange(n) / RATE
    shape = np.minimum(1, t / rise if rise else 1) * np.minimum(1, (n / RATE - t) / fall)
    return mix * shape[:, None], over.mean()


def main(folder, out):
    for name in CUTS:
        mix, over = cut(folder, name)
        n, channels = mix.shape
        e = lameenc.Encoder()
        e.set_bit_rate(80 if channels == 1 else 112)
        e.set_in_sample_rate(RATE)
        e.set_channels(channels)
        e.set_quality(2)
        data = e.encode((mix * 32767).astype('<i2').tobytes()) + e.flush()
        (Path(out) / f'{name}.mp3').write_bytes(data)
        print(f'{name:10}{n / RATE:6.1f} s{len(data) / 1e6:6.2f} MB  peak {np.abs(mix).max():.2f}  rounded {over * 100:.2f}%')


if __name__ == '__main__':
    main(*sys.argv[1:])
