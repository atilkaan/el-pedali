@echo off
cd /d "%~dp0python"
if not exist .venv python -m venv .venv
call .venv\Scripts\activate.bat
pip install -q -r requirements.txt
python el_pedali.py --port loopMIDI %*
pause
