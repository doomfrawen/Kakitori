"""Prepare Kakitori's CC BY 4.0 Japanese speech recordings locally.

Requires Python 3.10+ and FFmpeg with libmp3lame. No network access.
Example:
    python3 prepare_recordings.py sources.json vocab.json --wav-dir wav --out clips

Each input JSON object maps a prompt to {source, url, license, size}, plus
an optional "file" overriding the local WAV basename. WAVs default to the
manifest directory. Keep the source metadata and attribution with releases.
The outputs are named <prompt>.mp3. Use a clean output directory.
"""
import argparse
from array import array
from concurrent.futures import ThreadPoolExecutor
import json
from math import cos, pi, sqrt
from pathlib import Path
import subprocess
import sys
from urllib.parse import unquote, urlsplit
import wave

LICENSE = "https://creativecommons.org/licenses/by/4.0"
PREFIX = "LL-Q5287 (jpn)-Fukujinzuke-"
RATE = 48000
FRAME = RATE // 200  # 5 ms
LEAD = RATE * 145 // 1000
TAIL = RATE * 180 // 1000


def filename(name):
    if not name or Path(name).name != name or "\\" in name:
        raise ValueError(f"Expected a basename, got {name!r}")
    return name


def sources(manifests, wav_dir):
    files = {}
    for manifest in manifests:
        for prompt, info in json.loads(manifest.read_text(encoding="utf-8")).items():
            filename(prompt)
            if not info["source"] or info["license"].rstrip("/") != LICENSE:
                raise ValueError(f"Expected source and CC BY 4.0 for {prompt}")
            title = unquote(urlsplit(info["url"]).path.split("/")[-1]).replace("_", " ")
            name = info.get("file") or title.removeprefix(PREFIX)
            path = (wav_dir or manifest.parent) / filename(name)
            if path.stat().st_size != info["size"]:
                raise ValueError(f"{path}: byte size differs from manifest")
            # A single kana can also be a word (e.g. て, hand).
            if prompt in files and not files[prompt].samefile(path):
                raise ValueError(f"Conflicting recordings for {prompt}")
            files[prompt] = path
    if not files:
        raise ValueError("Empty recording manifest")
    return files


def prepare(path):
    with wave.open(str(path), "rb") as wav:
        if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (RATE, 1, 2):
            raise ValueError(f"{path}: expected 48 kHz mono PCM16")
        pcm = array("h", wav.readframes(wav.getnframes()))
    # Locate speech by frame power relative to the loudest 5 ms. Include
    # the entire space between the edges, even for pauses inside words.
    power = [sum(x*x for x in pcm[i:i+FRAME]) / FRAME for i in range(0, len(pcm), FRAME)]
    peak = max(power, default=0)
    active = [i for i, value in enumerate(power) if value > peak * 0.001]  # -30 dB
    if not active or active[-1] - active[0] < 12:
        raise ValueError(f"{path}: no clear speech")
    start = active[0] * FRAME
    end = min(len(pcm), (active[-1] + 1) * FRAME)
    # Keep quiet onsets such as /k/ and /s/ and a natural release. Only
    # remove excess room tone. The 10 ms fade is outside the detected core.
    left = max(0, start - RATE * 110 // 1000)
    right = min(len(pcm), end + RATE * 80 // 1000)
    samples = pcm[left:right]
    # A single linear gain preserves pitch, timing and dynamics. Exclude
    # quiet consonants from the vowel level estimate and leave peak headroom.
    core = [x for x in power if x > peak * 0.01]
    gain = min(10**(-16/20) / sqrt(sum(core)/len(core)), 0.80 / max(map(abs, samples)))
    out = array("f", [0]) * (LEAD + end - start + TAIL)
    offset = LEAD - start + left
    for i, value in enumerate(samples):
        out[offset+i] = value * gain
    for index, room, step in [(offset, start-left, 1), (offset+len(samples)-1, right-end, -1)]:
        fade = min(RATE // 100, room)
        for i in range(fade):
            out[index+step*i] *= 0.5 - 0.5 * cos(pi * i / fade)
    if sys.byteorder != "little":
        out.byteswap()
    return out.tobytes()


def encode(path, target):
    # A seekable file lets LAME store encoder delay and padding in the
    # Xing header so decoders can play the exact prepared sample count.
    subprocess.run([
        "ffmpeg", "-nostdin", "-loglevel", "error", "-y",
        "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
        "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "80k",
        "-id3v2_version", "0", "-write_xing", "1", "-map_metadata", "-1", str(target.absolute())
    ], input=prepare(path), check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("manifests", type=Path, nargs="+")
    parser.add_argument("--wav-dir", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    files = sources(args.manifests, args.wav_dir)
    args.out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as workers:
        jobs = [workers.submit(encode, path, args.out / f"{key}.mp3") for key, path in files.items()]
        for job in jobs:
            job.result()
    print(f"Wrote {len(files)} recordings to {args.out}")


if __name__ == "__main__":
    main()
