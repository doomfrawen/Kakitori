"""Package the Japanese recordings and VOICEVOX Nemo output for offline use.

python3 tools/build_voices.py --check
python3 tools/build_voices.py --recordings /path/to/commons-wavs --nemo /path/to/synthesized-wavs

See LICENSES/VOICEVOX-Nemo.md and LICENSES/recordings.json for attribution.
Requires Python 3.10+, Node.js and FFmpeg with libmp3lame. No network access.
"""
from argparse import ArgumentParser
from array import array
from concurrent.futures import ThreadPoolExecutor
import json
from math import sqrt
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import wave
from zipfile import ZipFile, ZipInfo
import prepare_recordings

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
MANIFEST = ROOT / 'LICENSES/recordings.json'


def prompts():
    template = (SRC / 'app.template.html').read_text(encoding='utf-8')
    rows = re.search(r'^const ROWS\s*=\s*\[.*?^\];', template, re.M | re.S)[0]
    script = rows + '\n' + (SRC / 'curriculum.js').read_text(encoding='utf-8')
    script += '\nprocess.stdout.write(JSON.stringify([ROWS,COURSE]));'
    rows, stages = json.loads(subprocess.check_output(['node', '-'], input=script.encode()))
    kana = {ch for row in rows for ch in row['h']}
    all_keys = kana | {record['jp'] for group in stages for record in group}
    recorded = set(json.loads(MANIFEST.read_text(encoding='utf-8')))
    if len(kana) != 71 or not kana <= recorded <= all_keys:
        raise ValueError(f'Check missing kana {kana - recorded} or unknown recordings {recorded - all_keys}')
    return {'voices.zip': all_keys, 'learning.zip': all_keys - recorded}


def verify(banks):
    for filename, expected in banks.items():
        with ZipFile(SRC / filename) as archive:
            entries = archive.infolist()
            actual = {entry.filename for entry in entries if entry.file_size > 1024}
            wanted = {key + '.mp3' for key in expected}
            if wanted != actual or len(entries) != len(actual) or archive.testzip():
                raise ValueError(f'Check files in {filename}: {wanted ^ actual}')
            print(f'Checked {len(actual)} clips in {filename}')


def encode_nemo(path, target):
    with wave.open(str(path), 'rb') as wav:
        if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (24000, 1, 2):
            raise ValueError(f'Expected mono 24 kHz PCM16 at {path}')
        pcm = array('h', wav.readframes(wav.getnframes()))
    if sys.byteorder != 'little':
        pcm.byteswap()
    # Match the speaker's level without shortening pauses or affecting pitch.
    power = [sum(x*x for x in pcm[i:i+120]) / 120 for i in range(0, len(pcm), 120)]
    peak = max(power, default=0)
    core = [x for x in power if x > peak * 0.01]
    if not core:
        raise ValueError(f'Silent file: {path}')
    gain = min(10**(-16/20) / sqrt(sum(core)/len(core)), 0.80 / max(map(abs, pcm)))
    samples = array('f', (x*gain for x in pcm))
    if sys.byteorder != 'little':
        samples.byteswap()
    subprocess.run([
        'ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ar', '24000',
        '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '64k',
        '-id3v2_version', '0', '-write_xing', '1', '-map_metadata', '-1', str(target)
    ], input=samples.tobytes(), check=True)


def build(banks, recorded, nemo, folder):
    for name, keys in banks.items():
        mode = 'original' if name == 'voices.zip' else 'teaching'
        sources = {k: recorded.get(k, nemo / mode / (k + '.wav')) for k in keys}
        missing = [str(path) for path in sources.values() if not path.is_file()]
        if missing:
            raise FileNotFoundError(missing)
        with ThreadPoolExecutor(max_workers=3) as pool:
            jobs = [pool.submit(prepare_recordings.encode if k in recorded else encode_nemo,
                                path, folder / (k + '.mp3')) for k, path in sources.items()]
            for job in jobs:
                job.result()
        with ZipFile(folder / name, 'w') as archive:
            for key in sorted(keys):
                clip = key + '.mp3'
                archive.writestr(ZipInfo(clip), (folder / clip).read_bytes())
    for name in banks:
        (folder / name).replace(SRC / name)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify the packaged clips only')
    parser.add_argument('--recordings', type=Path, help='Directory of the attributed source WAVs')
    parser.add_argument('--nemo', type=Path, help='Output directory from build_nemo.py')
    args = parser.parse_args()
    banks = prompts()
    if not args.check:
        if not args.recordings or not args.nemo:
            parser.error('Provide --recordings and --nemo, or --check')
        recorded = prepare_recordings.sources([MANIFEST], args.recordings)
        with TemporaryDirectory(dir=SRC) as working:
            build(banks, recorded, args.nemo, Path(working))
    verify(banks)
