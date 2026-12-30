"""Render Kakitori's multi-character speech locally using VOICEVOX Nemo.

For Linux x86-64, Python 3.12 and Node.js. See LICENSES/VOICEVOX-Nemo.md.
Run from the repository root after tools/setup_nemo.sh /path/to/vox.
    python3 tools/build_nemo.py /path/to/vox /path/to/wav --check
    python3 tools/build_nemo.py /path/to/vox /path/to/wav --jobs 4

Output folders are teaching/ and original/. Each WAV uses the Japanese
prompt as its filename. A separate step encodes the app's audio archive.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import subprocess
import sys

STYLE = 10005  # VOICEVOX Nemo, 女声1, ノーマル
SPEEDS = {'teaching': 0.68, 'original': 0.92}
VOWELS = {c: vowel for vowel, row in [
    ('ア', 'アカサタナハマヤラワガザダバパャ'),
    ('イ', 'イキシチニヒミリギジヂビピ'),
    ('ウ', 'ウクスツヌフムユルグズヅブプュ'),
    ('エ', 'エケセテネヘメレゲゼデベペ'),
    ('オ', 'オコソトノホモヨロゴゾドボポョ'),
] for c in row}


def matches_reading(heard, kana):
    # Convert the spelling in the curriculum to the pronunciation represented
    # in VOICEVOX's output moras. Keep long vowels at their full mora count.
    expected = ''.join(chr(ord(c) + 96) if 'ぁ' <= c <= 'ゖ' else c
                       for c in kana if c not in ' 　、。！？!?')
    if len(expected) != len(heard):
        return False
    for i, (written, spoken) in enumerate(zip(expected, heard)):
        if written == spoken or written + spoken in {'ハワ', 'ヘエ', 'ヲオ', 'ヂジ', 'ヅズ'}:
            continue
        previous = VOWELS.get(heard[i - 1]) if i else None
        if previous == spoken and (written == 'ー' or written + spoken in {'イエ', 'ウオ'}):
            continue
        return False
    return True


def prompts(repo):
    js = (repo / 'src/curriculum.js').read_text(encoding='utf-8')
    raw = subprocess.check_output(['node', '-'], input=(
        js + '\nprocess.stdout.write(JSON.stringify(COURSE))').encode())
    readings = {w['jp']: w['kana'] for group in json.loads(raw) for w in group if len(w['jp']) > 1}
    spoken = json.loads((repo / 'src/pronunciations.json').read_text(encoding='utf-8'))
    phrases = {key.replace(' ', ''): text for key, text in
               json.loads((repo / 'src/phrasing.json').read_text(encoding='utf-8')).items()}
    if not phrases.keys() <= readings.keys():
        raise ValueError(f'Unknown phrasing keys: {phrases.keys() - readings.keys()}')
    order = sorted(readings, key=lambda k: (k != 'だれのさいふですか。', k not in phrases, '。' not in k))
    for mode in SPEEDS:
        for jp in order:
            text = phrases.get(jp, spoken.get(jp, jp))
            if mode == 'original' and jp in phrases:
                text = text.replace('、', '')
                if jp == 'あしたえきにいきます。':
                    text = 'あした駅に行きます。'  # Avoid reading 明日駅 as a station name.
            yield mode, jp, text, readings[jp]


def check_readings(assets, tasks):
    from voicevox_core.blocking import OpenJtalk
    analyzer = OpenJtalk(str(assets / 'dictionary'))
    for mode, jp, text, kana in tasks:
        received = ''.join(m.text for phrase in analyzer.analyze(text) for m in phrase.moras)
        if not matches_reading(received, kana):
            raise ValueError(f'{mode} {jp} pronounced {received}, expected {kana}')
    print(f'Checked all {len(tasks)} readings.', flush=True)


def start_worker(assets):
    global synth
    from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile
    runtime = assets / 'voicevox_onnxruntime-linux-x64-1.23.2/lib' / Onnxruntime.LIB_RECOMMENDED_VERSIONED_FILENAME
    synth = Synthesizer(Onnxruntime.load_once(filename=str(runtime)), OpenJtalk(str(assets / 'dictionary')),
                        acceleration_mode='CPU', cpu_num_threads=1)
    with VoiceModelFile.open(str(assets / 'n0.vvm')) as model:
        synth.load_voice_model(model)


def render(job):
    output, mode, jp, text = job
    query = synth.create_audio_query(text, STYLE)
    query.speed_scale = SPEEDS[mode]
    query.pre_phoneme_length = 0.095
    query.post_phoneme_length = 0.115
    for phrase in query.accent_phrases:
        pause = phrase.pause_mora
        if pause is not None:
            seconds = 0.18 if mode == 'teaching' else 0.21
            # Voicevox Core 0.17.2 returns a dict for a pause in Python.
            if isinstance(pause, dict):
                pause['vowel_length'] = seconds
            else:
                pause.vowel_length = seconds
    path = output / mode / (jp + '.wav')
    temp = path.with_suffix('.part')
    temp.write_bytes(synth.synthesis(query, STYLE))
    temp.replace(path)
    return path.name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('assets', type=Path, help='Directory prepared by setup_nemo.sh')
    parser.add_argument('output', type=Path, help='Destination for the two folders of WAV files')
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--check', action='store_true', help='Verify pronunciations only')
    parser.add_argument('--resume', action='store_true', help='Keep already rendered files from an interrupted run')
    parser.add_argument('--exclude', type=Path, help='JSON list or mapping keyed by prompts already recorded')
    parser.add_argument('--jobs', default=2, type=int, help='Number of CPU workers')
    args = parser.parse_args()
    assets = args.assets.resolve()
    sys.path.insert(0, str(assets / 'modules'))
    tasks = list(prompts(args.repo))
    check_readings(assets, tasks)
    if args.check:
        return
    for mode in SPEEDS:
        (args.output / mode).mkdir(parents=True, exist_ok=True)
    manifest = args.exclude or (args.repo / 'LICENSES/recordings.json')
    recorded = set(json.loads(manifest.read_text(encoding='utf-8')))
    jobs = [(args.output, mode, jp, text) for mode, jp, text, _ in tasks if jp not in recorded
            if not args.resume or not (args.output / mode / (jp + '.wav')).exists()]
    print(f'Generating {len(jobs)} files', flush=True)
    with ProcessPoolExecutor(max_workers=args.jobs, initializer=start_worker, initargs=(assets,)) as pool:
        for i, filename in enumerate(pool.map(render, jobs), 1):
            if i % 20 == 0 or i == len(jobs):
                print(f'{i}/{len(jobs)} {filename}', flush=True)


if __name__ == '__main__':
    main()
