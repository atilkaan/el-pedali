#!/bin/bash
# Web sürümünü yerel sunucuda açar (kamera ve MIDI izinleri için en sağlam yol)
cd "$(dirname "$0")/web/studio"
(sleep 1; open "http://localhost:8765") &
python3 -m http.server 8765 --bind 127.0.0.1
