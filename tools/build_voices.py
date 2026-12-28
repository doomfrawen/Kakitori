"""Build Kakitori's optional offline pronunciation library from the course.

Requires Node.js, FFmpeg with libmp3lame, and Python 3.12. In a virtualenv:
  python3 -m pip install pyopenjtalk-plus==0.4.1.post11 numpy==2.3.5 \
      sudachipy==0.7.0 sudachidict_core==20261015
  python3 tools/build_voices.py --check  # verify the readings without encoding
  python3 tools/build_voices.py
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


def prompts():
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
            sounds[key] = kana
    if len(sounds) != 71 or len(stages) != 8 or not all(stages):
        raise ValueError('Expected all 71 kana and eight nonempty course stages')

    errors = []
    for stage in stages:
        for record in stage:
            key = record['jp']
            text = sounds.setdefault(key, SPOKEN.get(key, key))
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


def synthesize(text, speed):
    audio, rate = jtalk.tts(text, speed=speed, predict_nani=False)
    # Locate the utterance in 10 ms frames. Keep its soft consonants and a
    # little trailing space, without the engine's long leading silence.
    size = rate // 100
    frames = audio[:len(audio)//size*size].reshape(-1, size)
    rms = np.sqrt(np.mean(frames**2, axis=1))
    active = np.flatnonzero(rms > np.max(np.abs(audio)) * 0.006)
    if not active.size:
        raise ValueError(f'Empty audio for {text}')
    start, end = int(active[0]), int(active[-1])+1
    level = np.sqrt(np.mean(rms[start:end]**2))
    gain = min(0.85 / np.max(np.abs(audio)), 0.14 / level)
    clip = audio[max(0, start-6)*size:(end+9)*size] * gain
    return clip.astype('<f4'), rate, end-start


def encode(item):
    key, text = item
    single = len(key) == 1
    # Mei gives a standalone ん only about 40 ms of sound. Sustain the
    # same nasal phoneme so it is audible on a small phone speaker.
    audio, rate, frames = synthesize('ンーーーー' if key == 'ん' else text, 0.68 if single else 0.9)
    cmd = ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-']
    # Stretch unusually short syllables without changing pitch or adding a
    # second vowel. The frame count excludes the padding on both ends.
    tempo = max(0.5, min(frames / 17, 1)) if single else 1
    if tempo < 1:
        cmd += ['-af', f'atempo={tempo}']
    cmd += ['-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', '-id3v2_version', '0', '-f', 'mp3', '-']
    data = subprocess.run(cmd, input=audio.tobytes(), check=True, stdout=subprocess.PIPE).stdout
    if not data or frames / tempo < 10:
        raise ValueError(f'Short or missing clip for {key}')
    return key + '.mp3', data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Only check pronunciations')
    args = parser.parse_args()
    sounds = prompts()
    print(f'Checked {len(sounds)} distinct pronunciations', flush=True)
    if args.check:
        return
    out = SRC / 'voices.zip'
    with ThreadPoolExecutor(max_workers=3) as workers:
        clips = list(workers.map(encode, sounds.items()))
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_STORED) as archive:
        for name, data in clips:
            # Fixed timestamps keep rebuilds of unchanged clips identical.
            archive.writestr(zipfile.ZipInfo(name), data)
    print(f'Wrote {out} ({out.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
