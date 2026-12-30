"""Build Kakitori's optional offline pronunciation library from the course.

Requires Node.js, FFmpeg with libmp3lame, and Python 3.12. In a virtualenv:
  python3 -m pip install pyopenjtalk-plus==0.4.1.post11 numpy==2.3.5 \
      sudachipy==0.7.0 sudachidict_core==20261015
  python3 tools/build_voices.py --check  # verify the readings without encoding
  python3 tools/build_voices.py --kana-lead-ms 100
  python3 src/build_app.py

The pyopenjtalk-plus wheel includes the dictionary and the HTS voice "Mei".
See LICENSES/Mei.txt. The builder runs locally with no speech service.
"""
import argparse
import json
import re
import subprocess
import zipfile
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np
import pyopenjtalk as jtalk

SRC = Path(__file__).resolve().parents[1] / 'src'

# Supply context to the dictionary for ambiguous readings, compounds and
# pitch accents. The archive always uses the original Japanese prompt as key.
SPOKEN = {
    'いえ': '家', 'あう': '会う', 'えき': '駅', 'かう': '買う', 'あさ': '朝',
    'いし': '石', 'すいか': '西瓜', 'さけ': '鮭', 'おと': '音', 'とけい': '時計',
    'なつ': '夏', 'いぬ': '犬', 'はな': '花', 'ひと': '人', 'ふね': '船',
    'へた': '下手', 'ほし': '星', 'むし': '虫', 'なまえ': '名前', 'やま': '山',
    'とり': '鳥', 'はれ': '晴れ', 'かわ': '川', 'てをふる': '手を振る',
    'どうぐ': '道具', 'かざん': '火山', 'みず': '水', 'ぞう': '象', 'まど': '窓',
    'ぶどう': '葡萄', 'ぼうし': '帽子', 'さんぽ': '散歩', 'わたし': '私',
    'せんせい': '先生', 'がくせい': '学生', 'きょう': '今日', 'あした': '明日',
    'きのう': '昨日', 'あさごはん': '朝ご飯', 'ぎゅうにゅう': '牛乳',
    'おかね': 'お金', 'きっぷ': '切符', 'びょういん': '病院', 'がっこう': '学校',
    'へや': '部屋', 'でんしゃ': '電車', 'じてんしゃ': '自転車', 'すき': '好き',
    'あか': '赤', 'カキ': '牡蠣', 'わたしはがくせいです。': '私は学生です。',
    'わたしもがくせいです。': '私も学生です。', 'せんせいじゃないです。': '先生じゃないです。',
    'えきはどこですか。': '駅はどこですか。', 'いまなんじですか。': '今何時ですか。',
    'いましちじはんです。': '今七時半です。', 'ろくじにおきます。': '六時に起きます。',
    'くじからごじまではたらきます。': '九時から五時まで働きます。',
    '雨が降りそうです。': '雨がふりそうです。', '午前九時に開きます。': '午前九時にあきます。',
    '五分だけ待ってください。': '５分だけ待ってください。',
    '袋はいりません。': '袋は要りません。',
    'ごめん、五分くらい遅れる。': 'ごめん、５分くらい遅れる。',
    'この電車は当駅止まりです。': 'この電車は当駅どまりです。',
    '電車が十分ほど遅れています。': '電車が１０分ほど遅れています。',
}

# Give a learner time to hear phrase boundaries in the first sentence unit.
# Use the same prompt keys and verify every reading against the course below.
LEARNING = {jp.replace(' ', ''): voice for jp, voice in
            json.loads((SRC / 'phrasing.json').read_text(encoding='utf-8')).items()}


def data_declaration(name, filename):
    source = (SRC / filename).read_text(encoding='utf-8')
    # Only load the array definitions, without running the UI.
    match = re.search(rf'^const {name}\s*=\s*\[.*?^\];', source, re.M | re.S)
    if not match:
        raise ValueError(f'Missing {name} in {filename}')
    return match[0]


def normalized(text):
    return ''.join(chr(ord(c) + 96) if 'ぁ' <= c <= 'ゖ' else c
                   for c in text if c not in ' 　、。！？!?')


def kana_labels(kana):
    # Mei adds a falling off-glide to isolated kana, especially カ. Read the
    # kana before a pause instead. Parse it separately to keep ヘ as "he".
    phrase = jtalk.run_frontend('カ、ア')
    # Sustain the single nasal sound, which otherwise lasts about 40 ms.
    spoken = 'ンーーーー' if kana == 'ン' else kana
    phrase[0] = jtalk.run_frontend(spoken)[0]
    labels = jtalk.make_label(phrase)
    phones = [re.search(r'-(.*?)\+', label)[1] for label in labels]
    if phones != ['sil', *jtalk.g2p(spoken, join=False), 'pau', 'a', 'sil']:
        raise ValueError(f'Unexpected phonemes for {kana}: {phones}')
    return labels


def prompts(learning=False):
    js = '\n'.join([data_declaration('ROWS', 'app.template.html'),
                    data_declaration('COURSE', 'curriculum.js'),
                    'process.stdout.write(JSON.stringify([ROWS, COURSE]))'])
    rows, stages = json.loads(subprocess.run(['node', '-'], input=js.encode(), check=True,
                                            stdout=subprocess.PIPE).stdout)
    # Katakana forces the single syllable reading ハ/ヘ, unlike the particles.
    sounds = {}
    for row in rows:
        for key, kana, roman in zip(row['h'], row['k'], row['r'], strict=True):
            expected = {'wo': 'o', 'di': 'ji', 'du': 'zu'}.get(roman, roman)
            phones = jtalk.g2p(kana).replace(' ', '').lower()
            if phones != expected:
                raise ValueError(f'{key}: expected {expected}, got {phones}')
            kana_labels(kana)
            sounds[key] = kana
    if len(sounds) != 71 or len(stages) != 8 or not all(stages):
        raise ValueError('Expected all 71 kana and eight nonempty course stages')

    if learning and set(LEARNING) != {record['jp'] for record in stages[3]}:
        raise ValueError('Update phrasing.json for the sentence unit')
    errors = []
    for stage in stages:
        for record in stage:
            key = record['jp']
            spoken = SPOKEN.get(key, key)
            text = sounds.setdefault(key, LEARNING.get(key, spoken) if learning else spoken)
            # Keep the spelling of long vowels and ぢ/づ when checking the
            # reading. Particles は/へ can be pronounced わ/え in context.
            actual = normalized(jtalk.g2p(text, kana=True, revert_long_vowels=True,
                                          revert_yotsugana=True, predict_nani=False))
            expected = normalized(record['kana'])
            if len(actual) != len(expected) or any(
                    a != b and a+b not in ('ハワ', 'ヘエ') for a, b in zip(expected, actual)):
                errors.append(f'{key}: expected {expected}, got {actual}')
    if errors:
        raise ValueError('\n'.join(errors))
    return sounds


def synthesize(text, single, kana_lead_ms, learning=False):
    if single:
        # Control duration in the speech model, without stretching the
        # consonant burst or shifting pitch in post-processing.
        speed = 0.28 if text in 'アイウエオヲ' else 0.45
        audio, rate = jtalk.synthesize(kana_labels(text), speed=speed)
    else:
        speed = (0.38 if len(text) <= 2 else 0.46) if learning else 0.9
        audio, rate = jtalk.tts(text, speed=speed, predict_nani=False)
    size = rate // (200 if single else 100)
    frames = audio[:len(audio)//size*size].reshape(-1, size)
    rms = np.sqrt(np.mean(frames**2, axis=1))
    if single:
        # Discard the carrier /a/ at the midpoint of the long pause. Fail
        # closed if the two sounds are no longer clearly separated.
        sound = np.flatnonzero(rms > rms.max() * 0.012)
        pauses = np.flatnonzero(np.diff(sound) > 60)  # 300 ms in 5 ms frames
        if len(pauses) != 1:
            raise ValueError(f'Expected one clear pause for {text}')
        i = pauses[0]
        stop = (sound[i] + sound[i + 1]) // 2
        audio, rms = audio[:stop*size], rms[:stop]
        active = np.flatnonzero(rms > rms.max() * 0.018)
    else:
        active = np.flatnonzero(rms > np.max(np.abs(audio)) * 0.006)
    if not active.size:
        raise ValueError(f'Empty audio for {text}')
    start, end = int(active[0]), int(active[-1])+1
    level = np.sqrt(np.mean(rms[start:end]**2))
    gain = min(0.85 / np.max(np.abs(audio)), 0.14 / level)
    if single:
        if not 30 <= end-start <= 70:
            raise ValueError(f'Unexpected duration for {text}: {(end-start)*5} ms')
        # Leave the full onset and release intact. Fade only the quiet
        # edges of the buffer to prevent clicks during repeated playback.
        clip = audio[max(0, start*size-rate*kana_lead_ms//1000):(end+24)*size] * gain
        fade = np.linspace(0, 1, size)
        clip[:size] *= fade
        clip[-size:] *= fade[::-1]
    else:
        if end-start < 10:
            raise ValueError(f'Short clip for {text}')
        # At teaching speed the model sometimes adds seconds of silence at
        # commas. Keep 350 ms of quiet with both speech edges untouched.
        if learning:
            for i in reversed(np.flatnonzero(np.diff(active) > 36)):
                a, b = active[i]+18, active[i+1]-17
                audio = np.concatenate((audio[:a*size], audio[b*size:]))
                end -= b-a
        lead = 10 if learning else 6
        clip = audio[max(0, start-lead)*size:(end+9)*size] * gain
    return clip.astype('<f4'), rate


def encode(item, kana_lead_ms, learning=False):
    key, text = item
    audio, rate = synthesize(text, len(key) == 1, kana_lead_ms, learning)
    cmd = ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-']
    cmd += ['-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', '-id3v2_version', '0', '-f', 'mp3', '-']
    data = subprocess.run(cmd, input=audio.tobytes(), check=True, stdout=subprocess.PIPE).stdout
    if not data:
        raise ValueError(f'Missing clip for {key}')
    return key + '.mp3', data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Only check pronunciations')
    parser.add_argument('--learning-only', action='store_true', help='Rebuild only the teaching-speed clips')
    parser.add_argument('--kana-lead-ms', type=int, default=100,
                        help='Quiet lead before each kana in milliseconds (default 100)')
    args = parser.parse_args()
    if not 40 <= args.kana_lead_ms <= 200:
        parser.error('--kana-lead-ms must be between 40 and 200')
    for learning in ([True] if args.learning_only else [False, True]):
        sounds = prompts(learning)
        if learning:
            # Single kana have their own slow synthesis above and are shared.
            sounds = {k:v for k,v in sounds.items() if len(k) > 1}
        out = SRC / ('learning.zip' if learning else 'voices.zip')
        print(f'Checked {len(sounds)} pronunciations for {out.name}', flush=True)
        if not args.check:
            write_clips(out, sounds, args.kana_lead_ms, learning)


def write_clips(out, sounds, kana_lead_ms, learning):
    with ThreadPoolExecutor(max_workers=3) as workers:
        clips = list(workers.map(partial(encode, kana_lead_ms=kana_lead_ms, learning=learning), sounds.items()))
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_STORED) as archive:
        for name, data in clips:
            # Fixed timestamps keep rebuilds of unchanged clips identical.
            archive.writestr(zipfile.ZipInfo(name), data)
    print(f'Wrote {out} ({out.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
