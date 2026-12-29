"""Music and sounds as the sound chip of the Super Nintendo plays them. Needs numpy and lameenc.

    python3 scripts/snes.py all PCM_FOLDER OUT         everything the site plays (OUT is public/sound; PCM_FOLDER as in cut_sound.py)
    python3 scripts/snes.py play NAME OUT.mp3          one piece from its notes in docs/scores: brejeiro, turcs, corte or cristo
    python3 scripts/snes.py treat IN.wav OUT           a recording of one's own, sent through the same chip; OUT ends in .mp3 or .wav

What makes the sound of that chip, and is done here: samples packed four bits to a note (BRR), short loops, a soft curve between samples
in place of a clean one, voices at 32 kHz, and an echo that passes through a filter. The instruments are drawn here from simple waves and
noise; none comes from a game. The sounds of the fights are single blows and shots taken from recordings, struck again and again at
other pitches, as games did for want of memory."""
import json
import sys
import wave
from pathlib import Path

import lameenc
import numpy as np

from cut_sound import cut

RATE = 32000
ROOT = Path(__file__).resolve().parent.parent
dice = np.random.default_rng(1893)


def packed(x):
    """A sound after packing and unpacking: 16 samples share a scale, and each is kept as the difference from a guess, in four bits."""
    n = max(16, len(x) // 800 // 16 * 16) if len(x) > 40000 else len(x)
    many = -(-len(x) // n)
    s = np.zeros((many, -(-n // 16) * 16))
    for i in range(many):
        part = x[i * n:(i + 1) * n]
        s[i, :len(part)] = part * 32767
    guess1, guess2 = np.array([0, 15 / 16, 61 / 32, 115 / 64])[:, None, None], np.array([0, 0, -15 / 16, -13 / 16])[:, None, None]
    step = 2.0 ** np.arange(13)[None, :, None]
    p1, p2, out, who = np.zeros(many), np.zeros(many), np.zeros_like(s), np.arange(many)
    for b in range(0, s.shape[1], 16):
        a1, a2 = np.broadcast_to(p1, (4, 13, many)), np.broadcast_to(p2, (4, 13, many))
        wrong, tried = np.zeros((4, 13, many)), np.zeros((16, 4, 13, many))
        for k in range(16):
            g = a1 * guess1 + a2 * guess2
            y = np.clip(g + np.clip(np.round((s[:, b + k] - g) / step), -8, 7) * step, -32768, 32767)
            wrong += (y - s[:, b + k]) ** 2
            tried[k], a2, a1 = y, a1, y
        best = wrong.reshape(52, many).argmin(0)
        out[:, b:b + 16] = tried.reshape(16, 52, many)[:, best, who].T
        p1, p2 = out[:, b + 15], out[:, b + 14]
    return out[:, :n].reshape(-1)[:len(x)] / 32767


def between(x, at):
    """Reads samples at places between them, each from its four neighbours under a bell curve. That is what makes the chip sound soft."""
    i = np.floor(at).astype(int)
    f = at - i
    w = [np.exp(-((f - k) / .74) ** 2) for k in (-1, 0, 1, 2)]
    last = len(x) - 1
    return sum(v * x[np.clip(i + k, 0, last)] for v, k in zip(w, (-1, 0, 1, 2))) / sum(w)


def echo(x, wait=.144, back=.34, share=.24):
    """Repeats of `wait` seconds, each duller than the last; the right side is turned over, as many games did for width."""
    d, n = round(wait * RATE), len(x)
    f = np.array([.05, .12, .2, .26, .2, .12, .05])
    wet, part = np.zeros_like(x), x.copy()
    for _ in range(6):
        part = np.vstack([np.zeros((d, 2)), part[:n - d]])
        part = np.column_stack([np.convolve(part[:, c], f, 'same') for c in (0, 1)])
        wet += part
        part = part * back
    return x + share * wet * [1, -1]


def save(x, path, loud):
    x = x * 10 ** (loud / 20) / np.sqrt((x ** 2).mean())
    over = np.abs(x) > .7
    x[over] = np.sign(x[over]) * (.7 + .27 * np.tanh((np.abs(x[over]) - .7) / .27))
    whole = (x * 32767).astype('<i2').tobytes()
    if str(path).endswith('.wav'):
        with wave.open(str(path), 'wb') as w:
            w.setnchannels(2), w.setsampwidth(2), w.setframerate(RATE), w.writeframes(whole)
    else:
        e = lameenc.Encoder()
        e.set_bit_rate(112), e.set_in_sample_rate(RATE), e.set_channels(2), e.set_quality(2)
        Path(path).write_bytes(e.encode(whole) + e.flush())
    print(f'{path}: {len(x) / RATE:.1f} s, {Path(path).stat().st_size / 1e6:.2f} MB, rounded {over.mean() * 100:.2f}%')


# ---- the instruments: a short beginning, then one turn of the wave, repeated for as long as the note lasts

TURN = 32  # samples in a turn of the wave


def tone(parts, begin=0, decay=None, breath=0):
    """`parts` are the overtones; with `begin` turns before the loop, in which overtone k fades by `decay`."""
    t = np.arange((begin + 1) * TURN) / TURN
    x = np.zeros(len(t))
    for k, v in enumerate(parts, 1):
        if k < TURN / 2:
            fade = np.exp(-t[:begin * TURN] / begin * (decay or 0) * (k - 1)) if begin else np.zeros(0)
            x += v * np.sin(2 * np.pi * k * t) * np.r_[fade, np.full(TURN, fade[-1] if begin else 1)]
    if breath:
        x += dice.normal(size=len(t)) * breath * np.exp(-t * 6 / max(1, begin))
    x = packed(x / np.abs(x).max() * .9)
    return x, begin * TURN


#            sample and loop                                              attack, half-life, release in s; loudness; side; tremble in cents
INSTRUMENTS = {
    'flute': (*tone([1, .42, .16, .07, .03], 10, .1, .22), .018, 1.6, .07, .30, .10, 11),
    'pluck': (*tone([1, .75, .5, .42, .3, .22, .16, .1, .07], 24, .55, .1), .002, .28, .09, .25, -.35, 0),
    'reed': (*tone([.7, 1, .85, .6, .5, .3, .22, .16, .1, .06]), .02, 3, .06, .17, -.1, 8),
    'marimba': (*tone([1, .08, .05, .55, .04, .02, .02, .12], 20, 1.1, .15), .002, .20, .08, .26, .15, 0),
    'horns': (*tone([1, .85, .72, .5, .38, .25, .17, .1, .06], 6, .05, .05), .022, 1.2, .06, .20, .22, 7),
    'strings': (*tone([1, .5, .36, .25, .2, .16, .12, .09, .07, .05]), .06, 3, .16, .12, -.2, 9),
    'choir': (*tone([1, .55, .75, .6, .22, .1, .07, .09, .1, .06]), .07, 4, .2, .13, 0, 14),
    'bell': (*tone([1, .3, .05, .35, .02, .16, .02, .1], 30, .9, .06), .002, .55, .3, .16, .25, 0),
    'bass': (*tone([1, .8, .45, .3, .12, .1, .05], 14, .5, .12), .003, .42, .05, .35, 0, 0),
}


def drum(name):
    t = np.arange(round({'kick': .22, 'snare': .16, 'shaker': .07, 'jingle': .2, 'tick': .06}[name] * 16000 / 16) * 16) / 16000
    hiss = dice.normal(size=len(t))
    sharp = np.diff(hiss, prepend=0)
    x = {'kick': lambda: np.sin(2 * np.pi * (52 * t + 95 * .035 * (1 - np.exp(-t / .035)))) * np.exp(-t / .075) + hiss * .25 * np.exp(-t / .004),
         'snare': lambda: hiss * .6 * np.exp(-t / .045) + np.sin(2 * np.pi * 190 * t) * .5 * np.exp(-t / .04),
         'shaker': lambda: sharp * np.minimum(1, t / .012) * np.exp(-t / .016),
         'jingle': lambda: (sharp * .5 + sum(np.sin(2 * np.pi * f * t) for f in (4130, 5270, 6640)) * .3) * np.exp(-t / .05),
         'tick': lambda: np.sin(2 * np.pi * (1050 + 500 * np.exp(-t / .004)) * t) * np.exp(-t / .013)}[name]()
    return packed(x / np.abs(x).max() * .9)


DRUMS = {n: (drum(n), side) for n, side in (('kick', 0), ('snare', .1), ('shaker', -.45), ('jingle', .45), ('tick', .3))}


class Chip:
    def __init__(self, seconds):
        self.dry, self.wet, self.busy = np.zeros((round(seconds * RATE), 2)), np.zeros((round(seconds * RATE), 2)), []

    def put(self, x, at, side, wet):
        i = round(at * RATE)
        x = x[:len(self.dry) - i, None] * [np.sqrt((1 - side) / 2), np.sqrt((1 + side) / 2)]
        self.dry[i:i + len(x)] += x
        if wet:
            self.wet[i:i + len(x)] += x

    def note(self, name, pitch, at, length, loud=1.0):
        x, loop, rise, half, fall, level, side, tremble = INSTRUMENTS[name]
        t = np.arange(round((length + fall) * RATE)) / RATE
        cents = tremble * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - .16) / .15, 0, 1)
        place = np.cumsum(440 * 2 ** ((pitch - 69 + cents / 100) / 12) * TURN / RATE)
        place = np.where(place < loop, place, loop + (place - loop) % TURN)
        y = between(np.r_[x, x[loop:loop + 3]], place) * np.minimum(1, t / rise) * .5 ** (t / half) * np.clip((length + fall - t) / fall, 0, 1)
        self.put(y * level * loud, at, side, name != 'bass')
        self.busy.append((at, at + length))

    def hit(self, name, at, loud):
        x, side = DRUMS[name]
        loud *= 1 if name == 'kick' else 2
        self.put(between(x, np.arange(0, len(x) - 1, 16000 / RATE)) * loud, at, side, name in ('snare', 'jingle'))
        self.busy.append((at, at + .05))


def finish(chip, out, loud=-19, fall=0):
    ends = sorted([(a, 1) for a, _ in chip.busy] + [(b - 1e-4, -1) for _, b in chip.busy])
    sounding = np.cumsum([v for _, v in ends])
    print('voices at once: most', sounding.max(), ' more than eight for', f'{(np.diff([a for a, _ in ends]) * (sounding[:-1] > 8)).sum() / len(chip.dry) * RATE * 100:.1f}% of the time')
    x = chip.dry + echo(chip.wet) - chip.wet
    if fall:
        x *= np.clip((len(x) - np.arange(len(x))) / RATE / fall, 0, 1)[:, None]
    save(x, out, loud)


def notes(bar):
    return [(float(a), float(n), [int(p) for p in chord.split('+')]) for a, n, chord in (x.split(':') for x in bar.split())]


def score(name):
    return json.loads((ROOT / f'docs/scores/{name}.json').read_text())['parts']


def turcs(out, tempo=100):
    """The march of the Turks, twice: strings, then with horns and more drums. The drums are added."""
    parts, step = score('turcs'), 15 / tempo
    order = [*range(1, 7), *range(1, 6), *range(7, 21)]
    chip = Chip(2 * len(order) * 16 * step + 1)
    for i, bar in enumerate(order * 2):
        start, full = i * 16 * step, i >= len(order)
        for k, part in enumerate(parts.values()):
            for a, n, (p,) in notes(part[bar - 1]):
                at, long = start + a * step, n * step * .9
                if k == 0:
                    chip.note('horns' if full else 'reed', p, at, long, 1 if full else .8)
                    if full:
                        chip.note('reed', p + 12, at, long, .3)
                elif k == 4:
                    chip.note('bass', p if p >= 40 else p + 12, at, long, .9)
                    chip.note('strings', p, at, long, .8)
                else:
                    chip.note('strings', p, at, long, .8)
        for a in (0, 6, 8, 12):
            chip.hit('kick', start + a * step, .42 if a in (0, 8) else .2)
        for a in (4, 12, 14) if not full else (4, 6, 7, 12, 14, 15):
            chip.hit('snare', start + a * step, .1 if a in (4, 12) else .05)
        if full:
            for a in (0, 4, 8, 12):
                chip.hit('jingle', start + a * step, .1)
    finish(chip, out, -20, 1)


def corte(out, tempo=104):
    """Each part of La Réjouissance twice: horns and strings, with timpani and snare drum, which are added after the full score's own habit."""
    parts, step = score('corte'), 15 / tempo
    lines = {k: [(b * 16 + a, n, p) for b, bar in enumerate(v) for a, n, chord in notes(bar) for p in chord] for k, v in parts.items()}
    first, second = (14, 142), (158, 318)
    chip, begin = Chip((2 * 128 + 2 * 160) * step + 1.2), 0
    for i, (a0, a1) in enumerate((first, first, second, second)):
        again = i % 2
        tops = {(a, p) for a, _, p in lines['trumpet']}
        for name, line in lines.items():
            for a, n, p in line:
                if not a0 <= a < a1:
                    continue
                at, long = (begin + a - a0) * step, n * step * .88
                if name == 'trumpet':
                    chip.note('horns', p, at, long, 1)
                    if again:
                        chip.note('flute', p + 12, at, long, .4)
                elif name == 'lower':
                    chip.note('bass', p if p >= 40 else p + 12, at, long, .8)
                elif (a, p) not in tops:
                    chip.note('strings', p, at, long, 1.1)
        for a in range(a0, a1):
            at, beat = (begin + a - a0) * step, a % 16
            if beat in (0, 8):
                chip.hit('kick', at, .4 if beat == 0 else .28)
            if beat in ((4, 12, 14, 15) if again else (4, 12)):
                chip.hit('snare', at, .12 if beat in (4, 12) else .06)
            if again and beat == 0:
                chip.hit('jingle', at, .1)
        begin += a1 - a0
    finish(chip, out, -20, 1)


def cristo(out, tempo=120):
    """Two lines of the hymn, as long as the building of the statue: the first with bells, the second with a choir and horns."""
    parts, step = score('cristo'), 15 / tempo
    chip = Chip(12.3)
    for k, part in enumerate(parts.values()):
        for i, bar in enumerate(part):
            for a, n, (p,) in notes(bar):
                at, long = (i * 12 + a) * step, n * step * .95
                chip.note('choir', p, at, long, .8 if i < 4 else 1.1)
                if k == 0:
                    chip.note('bell', p + 12, at, long, .9)
                    if i >= 4:
                        chip.note('horns', p, at, long, .8)
                if k == 3:
                    chip.note('bass', p if p >= 40 else p + 12, at, long, .6)
    for i in (4, 6):
        chip.hit('jingle', i * 12 * step, .12), chip.hit('kick', i * 12 * step, .35)
    finish(chip, out, -18, .3)


def brejeiro(out, tempo=92, shift=-2):
    """The whole piece with its return: a flute or horns sing the highest notes, a guitar and a marimba share the chords, and a small drum section
    keeps the time. The notes are Nazareth's; the drums are added."""
    hands = json.loads((ROOT / 'docs/scores/brejeiro.json').read_text())
    order = [*range(1, 36), *range(37, 54), *range(1, 37)]
    step = 60 / tempo / 4
    chip = Chip(len(order) * 8 * step)
    read = lambda bar: [(int(a), int(n), sorted(map(int, p.split('+')))) for a, n, p in (x.split(':') for x in bar.split())] if bar else []
    for i, bar in enumerate(order):
        start, again = i * 8 * step, i >= 52
        part = 'intro' if bar < 5 else 'first' if bar < 20 else 'song' if bar < 37 else 'second' if bar > 37 else 'link'
        # A very slight swing of the sixteenths, as Brazilian players have it.
        when = lambda a: start + (a + (.1 if a % 4 == 1 else .05 if a % 4 == 3 else 0)) * step
        for a, n, chord in read(hands['right'][bar - 1]):
            *rest, top = [p + shift for p in chord]
            if part == 'intro':
                for p in chord:
                    chip.note('pluck', p + shift, when(a), n * step * .8, .8)
                continue
            if part == 'second':
                # Octaves in the score: the horns take the lower one, the flute the upper.
                low = [p for p in rest if p == top - 12]
                chip.note('flute', top, when(a), n * step * .9, .62)
                chip.note('horns', low[0] if low else top, when(a), n * step * .88, 1)
                for p in [p for p in rest if p not in low][-1:]:
                    chip.note('pluck', p, when(a), n * step * .8, .7)
            else:
                chip.note('marimba' if part == 'first' and not again else 'flute', top + (12 if part == 'first' else 0), when(a), n * step * .92, 1)
                if part == 'first':
                    chip.note('horns' if again else 'pluck', top, when(a), n * step * .8, .55 if again else .8)
                for p in rest[-2:]:
                    chip.note('pluck', p, when(a), n * step * .8, .62)
        for a, n, chord in read(hands['left'][bar - 1]):
            low, *rest = [p + shift for p in chord]
            if low < 50:
                chip.note('bass', low if low >= 28 else low + 12, when(a), n * step * .85, 1 if a % 4 == 0 else .75)
            else:
                rest = [low, *rest]
            for p in rest[-2:]:
                chip.note('pluck', p, when(a), n * step * .6, .55)
        if bar in (36, 53):
            chip.hit('kick', when(0), .4), chip.hit('jingle', when(4), .2)
            continue
        for a in range(8):
            chip.hit('shaker', when(a), (.12, .05, .06, .10)[a % 4])
        if part != 'intro' or bar > 2:
            chip.hit('kick', when(0), .26), chip.hit('kick', when(4), .42)
            for a in (3, 7):
                chip.hit('kick', when(a), .12)
        if part in ('song', 'second', 'link') or again:
            for a in (0, 1, 3, 5, 6) if i % 2 else (1, 3, 4, 6):
                chip.hit('tick', when(a), .09)
        if part == 'second':
            for a in (2, 6):
                chip.hit('snare', when(a), .13)
            chip.hit('jingle', when(3), .07), chip.hit('jingle', when(7), .09)
    finish(chip, out)


# ---- recordings

def small(x, old, rate):
    """A recording at a lower rate, packed."""
    k = np.arange(511) - 255
    f = np.sinc(2 * .46 * rate / old * k) * np.hanning(511)
    x = np.convolve(x, f / f.sum(), 'same')
    x = np.interp(np.arange(0, len(x) - 1, old / rate), np.arange(len(x)), x)
    return packed(x * .85 / np.abs(x).max())


def through(x, old, out, rate, loud, wait=.112, share=.2, width=.6):
    """A whole recording: its sides brought nearer to each other, then packed, softened and given an echo."""
    size, middle = np.abs(x).max(), x.mean(1)
    sides = [middle + (x[:, c] - middle) * width for c in (0, -1)] if np.abs(x[:, 0] - x[:, -1]).max() > 1e-6 else [middle]
    parts = [small(s, old, rate) * np.abs(s).max() / size for s in sides]
    place = np.arange(0, len(parts[0]) - 1, rate / RATE)
    y = np.column_stack([between(parts[c % len(parts)], place) for c in (0, 1)])
    n = round(len(x) / old * RATE)
    y = np.vstack([y, np.zeros((max(0, n - len(y)), 2))])[:n]
    save(echo(y, wait, .25, share), out, loud)


def treat(source, out, rate=16000):
    with wave.open(source) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, w.getnchannels()).astype(float) / 32768
        old = w.getframerate()
    through(x, old, out, int(rate), -19)


# Single blows and shots: (recording, second it begins, length, how fast it dies away in s)
BLOWS = {
    'clash1': ('fs568790', 8.15, .42, .16), 'clash2': ('fs568790', 10.23, .42, .16), 'clash3': ('fs568790', 13.29, .42, .16),
    'clash4': ('fs568790', 23.80, .42, .16), 'shot1': ('fs675624', 20.55, .7, .2), 'shot2': ('fs675624', 23.52, .7, .2), 'shot3': ('fs675624', 14.75, .7, .2),
}


def fight(folder, out):
    """The battle: blows and shots one after the other, each time at another pitch and side."""
    blows = {}
    for name, (source, at, long, fade) in BLOWS.items():
        x = np.fromfile(Path(folder) / f'{source}.pcm', '<i2').reshape(-1, 2).mean(1)[round(at * 44100):round((at + long) * 44100)] / 32768
        t = np.arange(len(x)) / 44100
        blows[name] = small(x * np.exp(-t / fade) * np.minimum(1, (long - t) / .05), 44100, 11025)
    luck = np.random.default_rng(1567)

    def struck(name, seconds, loud, times, kind, pitches):
        chip, names = Chip(seconds), [n for n in blows if n.startswith(kind)]
        for i, (at, hard) in enumerate(times):
            x = blows[names[(i + int(luck.integers(2))) % len(names)]]
            y = between(x, np.arange(0, len(x) - 1, 11025 / RATE * 2 ** (luck.choice(pitches) / 12)))
            chip.put(y * hard, at, luck.uniform(-.55, .55), True)
            chip.busy.append((at, at + len(y) / RATE))
        finish(chip, Path(out) / f'{name}.mp3', loud, 1)

    beats = np.cumsum(luck.choice([.17, .26, .34, .51], 60, p=[.25, .35, .25, .15]))
    struck('swords', 9, -18, [(b, luck.uniform(.5, 1)) for b in beats if b < 8.4], 'clash', (-4, -2, 0, 0, 2, 3))
    # A volley: the whole line within half a second, then those who were late.
    struck('volley', 9.6, -17, [(b, luck.uniform(.7, 1)) for b in np.sort(luck.uniform(0, .5, 14))] + [(b, luck.uniform(.25, .6)) for b in .6 + np.arange(16) * .5 + luck.uniform(0, .35, 16)], 'shot', (-7, -5, -3, 0, 1))
    struck('muskets', 10, -18, [(b, luck.uniform(.4, 1)) for b in np.arange(30) * .3 + luck.uniform(0, .28, 30)], 'shot', (-5, -3, 0, 2, 4))


def everything(folder, out):
    for name, make in PIECES.items():
        make(Path(out) / f'{name}.mp3')
    # No free score of "Mars" was found, so the chip gets the old recording as one long sample.
    for name, rate, loud, share in (('imperial', 12000, -20, .16), ('cry', 8000, -18, .15), ('cannon1', 8000, -18, .2), ('cannon2', 8000, -19, .2)):
        x, _ = cut(folder, name)
        through(x, 44100, Path(out) / f'{name}.mp3', rate, loud, share=share)
    fight(folder, out)


PIECES = {'brejeiro': brejeiro, 'turcs': turcs, 'corte': corte, 'cristo': cristo}
if __name__ == '__main__':
    what, *rest = sys.argv[1:]
    if what == 'play':
        PIECES[rest[0]](rest[1])
    else:
        {'treat': treat, 'all': everything}[what](*rest)
