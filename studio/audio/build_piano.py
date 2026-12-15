"""Pack A1 through C6 from Salamander Grand Piano v3 (Alexander Holm, CC BY 3.0).

Pass the sfzinstruments/SalamanderGrandPiano Samples directory. Only velocity 6 is used.
"""

import argparse
import math
import subprocess
from array import array
from pathlib import Path

RATE = 44100
SLOT = 5
ROOT = Path(__file__).resolve().parents[2] / "public/assets/audio"
CREDIT = "Salamander Grand Piano v3, Alexander Holm (CC BY 3.0). Trimmed, levelled and packed for Tailfin."


def key_audio(source: Path, midi: int) -> bytes:
    key = ("C", "D#", "F#", "A")[(midi % 12) // 3] + str(midi // 12 - 1)
    path = source / (key + "v6.flac")
    if not path.exists():
        path = source / (key.replace("#", "%23") + ".flac")
    pcm = array("f")
    pcm.frombytes(
        subprocess.check_output(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(path),
                "-t",
                "5.5",
                "-ac",
                "2",
                "-ar",
                str(RATE),
                "-af",
                "highpass=f=32",
                "-f",
                "f32le",
                "-",
            ]
        )
    )
    peak = max(map(abs, pcm))
    onset = next(i for i, sample in enumerate(pcm) if abs(sample) > peak * 0.015)
    cut = max(0, onset // 2 - int(0.007 * RATE))
    first = pcm[2 * cut : 2 * (cut + RATE)]
    rms = math.sqrt(sum(x * x for x in first) / len(first))
    gain = min(0.81 / peak, 0.115 / rms)
    tail = min(SLOT * RATE - 1000, len(pcm) // 2 - cut)
    output = array("f", [0]) * (SLOT * RATE * 2)
    for i in range(tail):
        fade = min(1, i / (RATE * 0.004), (tail - i) / (RATE * 0.98))
        for ch in (0, 1):
            output[i * 2 + ch] = gain * pcm[(cut + i) * 2 + ch] * fade
    print(key, cut, round(rms * gain, 3), round(peak * gain, 3))
    return output.tobytes()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    raw = b"".join(key_audio(args.source, note) for note in range(33, 85, 3))
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ar",
            str(RATE),
            "-ac",
            "2",
            "-i",
            "-",
            "-c:a",
            "libmp3lame",
            "-q:a",
            "4",
            "-metadata",
            "comment=" + CREDIT,
            "-metadata",
            "artist=Alexander Holm",
            str(ROOT / "grand.mp3"),
        ],
        check=True,
        input=raw,
    )


if __name__ == "__main__":
    main()
