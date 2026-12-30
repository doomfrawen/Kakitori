# VOICEVOX Nemo

Kakitori uses speech synthesized by **VOICEVOX Nemo** (女声1, normal, style 10005) for Japanese practice. The application contains generated speech. The generation tools, dictionary, inference runtime and voice model are separate build dependencies.

Commercial and noncommercial use of the generated speech requires credit to **VOICEVOX Nemo** and compliance with the [VOICEVOX Nemo terms](https://voicevox.hiroshiba.jp/nemo/term/). These terms prohibit machine learning use of the speech, falsely claiming authorship, infringement of rights, criminal promotion and other prohibited uses described at the link.

If you use the generated speech, you must follow the applicable voice library terms. If you authorize others to use the generated speech, you must require them to follow those terms and to pass these same two obligations along to anyone else they authorize. See clauses 3 and 4 under 許諾内容 in the [VOICEVOX VVM terms](https://github.com/VOICEVOX/voicevox_vvm/blob/0.17.1/README.md) and the matching terms in the runtime archive. Follow the upstream terms in full.

## Build dependencies

- [VOICEVOX Core 0.17.2](https://github.com/VOICEVOX/voicevox_core/releases/tag/0.17.2), Python binding.
- [VOICEVOX ONNX Runtime 1.23.2](https://github.com/VOICEVOX/onnxruntime-builder/releases/tag/voicevox_onnxruntime-1.23.2), CPU build. See the archive's TERMS.txt.
- [VOICEVOX VVM 0.17.1](https://github.com/VOICEVOX/voicevox_vvm/releases/tag/0.17.1), n0.vvm. See the model and library terms linked above.
- [pyopenjtalk-plus 0.4.1.post11](https://pypi.org/project/pyopenjtalk-plus/0.4.1.post11/) supplies the Open JTalk dictionary. See dictionary/COPYING.

## Generating WAV files

Use Linux x86-64, CPython 3.12, pip, curl, sha256sum, tar and Node.js. Choose dedicated working folders outside the repository. The setup command downloads and verifies the pinned dependencies. The generator then runs locally without a speech service.

```sh
bash tools/setup_nemo.sh /path/to/vox
python3 tools/build_nemo.py /path/to/vox /path/to/wav --check
python3 tools/build_nemo.py /path/to/vox /path/to/wav --jobs 4
```

Pass `--exclude file.json` with a list of Japanese prompts or a mapping keyed by prompt to skip items with human recordings. Use `--resume` to continue a partial generation with unchanged inputs and settings.

Each output folder contains mono 24 kHz, 16-bit PCM WAV files keyed by Japanese spelling. The teaching pass uses 0.68 speed with learner-friendly pauses, including the breaks in `src/phrasing.json`. The original pass uses 0.92 speed and conventional phrasing. These are independent renders of the same material. The generator checks the dictionary's readings against the course kana before synthesis. The check allows normal particle and long-vowel pronunciations. It does not verify pitch accents or perceptual quality.
