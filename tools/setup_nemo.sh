#!/usr/bin/env bash
# Prepare an offline Japanese speech generator. Requires Linux x86-64, CPython
# 3.12, pip, sha256sum, tar and curl. Use a dedicated directory outside Git.
# Read LICENSES/VOICEVOX-Nemo.md and the linked upstream terms before running.
set -euo pipefail
: "${1:?Usage: bash tools/setup_nemo.sh /path/to/vox}"
mkdir -p "$1"
cd "$1"

fetch() {
    local url=$1 file=$2 hash=$3
    if [ ! -f "$file" ]; then
        curl --fail --location --show-error --retry 3 -o "$file" "$url"
    fi
    printf '%s  %s\n' "$hash" "$file" | sha256sum --check -
}

upstream=https://github.com/VOICEVOX
core=voicevox_core-0.17.2-cp310-abi3-manylinux_2_34_x86_64.whl
runtime=voicevox_onnxruntime-linux-x64-1.23.2.tgz
fetch "$upstream/voicevox_core/releases/download/0.17.2/$core" "$core" \
    5b0572eee618879a5f9783415e164e27fa7ba76754b6dd008c247644c9b4cb12
fetch "$upstream/onnxruntime-builder/releases/download/voicevox_onnxruntime-1.23.2/$runtime" "$runtime" \
    0860cfbd5a80201b1bf95cae13ca2db8dc01f32f5674cc8193146047a9212fdb
fetch "$upstream/voicevox_vvm/releases/download/0.17.1/n0.vvm" n0.vvm \
    f9793559a0ecad1622c15e68674860d7d00ce2736cf02b3f46b083e989c74ec7

# Only the Open JTalk dictionary and its license are needed from this wheel.
python3 -m pip download --no-deps --only-binary=:all: --no-cache-dir pyopenjtalk-plus==0.4.1.post11
dict=pyopenjtalk_plus-0.4.1.post11-cp312-cp312-manylinux_2_24_x86_64.manylinux_2_28_x86_64.whl
printf '%s  %s\n' b4e651dab5fbf8d1d2086a0cae00c020cc19190127907cc28f04e4687e58073f "$dict" | sha256sum --check -
python3 - "$dict" <<'PY'
from pathlib import Path
import sys
import zipfile

dest = Path('dictionary')
dest.mkdir(exist_ok=True)
with zipfile.ZipFile(sys.argv[1]) as wheel:
    for name in wheel.namelist():
        path = Path(name)
        if path.parent == Path('pyopenjtalk/dictionary') and not name.endswith('/'):
            (dest / path.name).write_bytes(wheel.read(name))
PY
tar xzf "$runtime"
python3 -m pip install --target modules --no-cache-dir --no-index --no-deps "$core"
