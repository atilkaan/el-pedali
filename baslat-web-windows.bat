@echo off
cd /d "%~dp0web\studio"
start "" http://localhost:8765
python -m http.server 8765 --bind 127.0.0.1
