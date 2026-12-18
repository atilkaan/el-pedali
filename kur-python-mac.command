#!/bin/bash
# Python sürümünü kurar ve çalıştırır (ilk seferde birkaç dakika sürer)
cd "$(dirname "$0")/python"
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
pip install -q -r requirements.txt
python el_pedali.py "$@"
