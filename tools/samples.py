"""Cut the recordings in src/recordings from the files fetch-samples.sh downloads.

Usage: python3 tools/samples.py <download folder>
Needs numpy, and ffmpeg with libmp3lame.

A struck pot is retuned to an exact note and named after it (MIDI number: 60 is middle C),
so the site only has to pick the nearest file and shift it.
"""

import os
import subprocess
import sys

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "recordings")

# name: (recording, start in seconds, length, main tone in Hz)
STRUCK = {
    "earthenware": [(610269, 4.20, 1.6, 646), (770042, 2.25, 0.9, 1461)],
    "stoneware": [(634154, 4.99, 0.95, 960), (553899, 3.33, 1.6, 1998)],
    "porcelain": [(848447, 1.94, 3.0, 820), (848447, 10.01, 3.0, 1939)],
}
# name: (recording, start, length)
PLAIN = {"thud": (847272, 0.0, 0.9), "break": (186363, 2.7, 1.6), "ping0": (855306, 0.55, 0.45), "ping1": (855306, 1.05, 0.45), "ping2": (855306, 2.55, 0.45)}
# name: (recording, start, length of the loop, overlap that hides the join)
LOOPS = {"wheel": (262251, 1.0, 5.0, 1.2), "fire": (761354, 30.0, 14.0, 2.0)}


def read(folder, number):
    cmd = ["ffmpeg", "-v", "error", "-i", os.path.join(folder, f"{number}.mp3"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).astype(float)


def write(name, x, kbps=96):
    os.makedirs(OUT, exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1"]
    subprocess.run([*cmd, "-c:a", "libmp3lame", "-b:a", f"{kbps}k", os.path.join(OUT, f"{name}.mp3")], input=x.astype(np.float32).tobytes(), check=True)
    print(f"{name:16} {len(x) / SR:5.2f}s  peak {abs(x).max():.2f}")


def attack(x, start):
    """The moment of the hit, near `start`."""
    a = int(max(0, start - 0.05) * SR)
    near = abs(x[a : a + int(0.2 * SR)])
    return max(0, a + int(np.argmax(near > near.max() * 0.15)) - 90)


def pitch(x, near):
    """The exact frequency of the tone close to `near`."""
    part = x[1300 : 1300 + 16384]
    size = 1 << 19
    f = abs(np.fft.rfft(part * np.hanning(len(part)), size))
    lo, hi = (int(near * k * size / SR) for k in (0.97, 1.03))
    return (lo + int(np.argmax(f[lo:hi]))) * SR / size


def fade(x, seconds):
    n = min(len(x), int(seconds * SR))
    x = x.copy()
    x[-n:] *= np.linspace(1, 0, n) ** 2
    return x


def main(folder):
    for clay, hits in STRUCK.items():
        for number, start, length, near in hits:
            x = read(folder, number)
            a = attack(x, start)
            x = x[a : a + int(length * SR)]
            hz = pitch(x, near)
            note = round(69 + 12 * np.log2(hz / 440))
            rate = 440 * 2 ** ((note - 69) / 12) / hz
            x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
            print(f"  {number} rings at {hz:.1f} Hz")
            write(f"{clay}-{note}", fade(x / abs(x).max() * 0.9, length * 0.4))
    for name, (number, start, length) in PLAIN.items():
        x = read(folder, number)
        x = x[attack(x, start) :][: int(length * SR)]
        write(name, fade(x / abs(x).max() * 0.8, length * 0.4))
    for name, (number, start, length, over) in LOOPS.items():
        x = read(folder, number)
        a, n, k = int(start * SR), int(length * SR), int(over * SR)
        x = x[a : a + n + k]
        n = len(x) - k
        loop = x[:n].copy()
        up = np.sin(np.linspace(0, np.pi / 2, k))
        loop[:k] = loop[:k] * up + x[n : n + k] * up[::-1]
        # An MP3 adds silence at its ends, so write a little more than one turn and loop inside it.
        extra = int(0.25 * SR)
        turn = np.concatenate([loop[-extra:], loop, loop[:extra]])
        turn = turn / np.sqrt((turn**2).mean()) * 0.1
        write(name, np.tanh(turn / 0.5) * 0.5, 80)
        print(f"  one turn is {n / SR:.3f}s")


if __name__ == "__main__":
    main(sys.argv[1])
