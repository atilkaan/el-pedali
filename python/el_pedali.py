#!/usr/bin/env python3
"""El Pedalı: kameradaki elini MIDI ekspresyon pedalına çevirir.

Elin hareketi (yükseklik, parmak aralığı, yana yatma ya da yumruk/açık el)
0-127 arası bir MIDI CC değerine dönüştürülür ve seçilen MIDI portuna gönderilir.
DAW'ında (Ableton, Logic, Reaper, Cubase...) ya da amp sim eklentisinde
(Neural DSP, Guitar Rig, AmpliTube...) bu CC'yi wah, volume vb. bir parametreye
bağlaman yeterli.

Tuşlar (kamera penceresi seçiliyken):
  H  topuk (0) = elin şu anki konumu
  T  parmak ucu (127) = elin şu anki konumu
  A  otomatik kalibrasyon (3 saniye elini uçtan uca hareket ettir)
  R  kalibrasyonu sıfırla
  M  hareket türünü değiştir
  I  ters çevir
  Q / Esc  çıkış
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
import urllib.request
from pathlib import Path

import cv2
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python import vision

HERE = Path(__file__).resolve().parent
MODEL_PATH = HERE / "hand_landmarker.task"
MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
             "hand_landmarker/float16/1/hand_landmarker.task")
SETTINGS_PATH = HERE / "ayarlar.json"

MODES = ["height", "pinch", "tilt", "open"]
MODE_NAMES = {
    "height": "Elin yuksekligi",
    "pinch": "Basparmak-isaret araligi",
    "tilt": "Elin yana yatmasi",
    "open": "Yumruk <-> acik el",
}
DEFAULT_RANGES = {"height": [0.15, 0.85], "pinch": [0.15, 1.1],
                  "tilt": [-50.0, 50.0], "open": [0.9, 2.0]}
BONES = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8),
         (5, 9), (9, 10), (10, 11), (11, 12), (9, 13), (13, 14), (14, 15),
         (15, 16), (13, 17), (17, 18), (18, 19), (19, 20), (0, 17)]
HOT = {"height": [9], "pinch": [4, 8], "tilt": [0, 9], "open": [8, 12, 16, 20]}
ORANGE = (26, 107, 255)  # BGR


def dist(a, b) -> float:
    return math.hypot(a.x - b.x, a.y - b.y)


def raw_from(lm, mode: str) -> float:
    """Landmark listesinden seçilen hareketin ham sayısını çıkarır."""
    size = dist(lm[0], lm[9]) or 1e-6  # bilek -> orta parmak kökü = el boyu
    if mode == "height":
        return 1.0 - lm[9].y
    if mode == "pinch":
        return dist(lm[4], lm[8]) / size
    if mode == "tilt":
        a = math.atan2(lm[9].x - lm[0].x, -(lm[9].y - lm[0].y))
        return math.degrees(a)  # görüntü zaten aynalandı: sağa yatırınca artar
    if mode == "open":
        return sum(dist(lm[i], lm[0]) for i in (8, 12, 16, 20)) / 4 / size
    raise ValueError(mode)


def normalize(raw: float, rng, invert: bool) -> float:
    a, b = rng
    v = (raw - a) / ((b - a) or 1e-6)
    v = min(1.0, max(0.0, v))
    return 1.0 - v if invert else v


class Smoother:
    """Basit üstel yumuşatma; küçük farkları sabitler."""

    def __init__(self, amount: float):
        self.amount = amount
        self.value = 0.0

    def __call__(self, target: float) -> float:
        self.value = self.value * self.amount + target * (1 - self.amount)
        if abs(self.value - target) < 0.002:
            self.value = target
        return self.value


def load_settings() -> dict:
    s = {"mode": "height", "invert": False, "ranges": json.loads(json.dumps(DEFAULT_RANGES))}
    try:
        s.update(json.loads(SETTINGS_PATH.read_text()))
    except (OSError, ValueError):
        pass
    for k, v in DEFAULT_RANGES.items():
        s["ranges"].setdefault(k, list(v))
    return s


def save_settings(s: dict) -> None:
    try:
        SETTINGS_PATH.write_text(json.dumps(s, indent=2))
    except OSError:
        pass


def ensure_model() -> Path:
    if not MODEL_PATH.exists():
        print("El takip modeli indiriliyor (7.8 MB)...")
        urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    return MODEL_PATH


def open_midi(port_name: str | None, virtual_name: str):
    import mido
    outs = mido.get_output_names()
    if port_name:
        match = [o for o in outs if port_name.lower() in o.lower()]
        if not match:
            sys.exit(f"'{port_name}' adlı MIDI portu yok. Mevcut portlar: {outs or 'yok'}")
        print(f"MIDI portu: {match[0]}")
        return mido.open_output(match[0])
    try:
        port = mido.open_output(virtual_name, virtual=True)
        print(f"Sanal MIDI portu açıldı: '{virtual_name}' (DAW'ında bu portu MIDI girişi olarak seç)")
        return port
    except (NotImplementedError, OSError, IOError):
        # Windows sanal port açamaz: loopMIDI gibi bir port gerekir
        if outs:
            print(f"Sanal port açılamadı, ilk porta gönderiliyor: {outs[0]}")
            return mido.open_output(outs[0])
        sys.exit("MIDI portu yok. Windows'ta loopMIDI kurup bir port oluştur, sonra --port ile adını ver.")


def draw_hud(frame, lm, mode, rng, value, raw, hand_label, fps, auto_cal, midi_txt):
    h, w = frame.shape[:2]
    if lm is not None:
        pts = [(int(p.x * w), int(p.y * h)) for p in lm]
        for a, b in BONES:
            cv2.line(frame, pts[a], pts[b], (255, 255, 255), 2, cv2.LINE_AA)
        for i, p in enumerate(pts):
            hot = i in HOT[mode]
            cv2.circle(frame, p, 9 if hot else 4, ORANGE if hot else (255, 255, 255), -1, cv2.LINE_AA)
        if mode == "pinch":
            cv2.line(frame, pts[4], pts[8], ORANGE, 3, cv2.LINE_AA)
    if mode == "height":
        for r in rng:
            y = int((1 - r) * h)
            for x in range(0, w, 24):
                cv2.line(frame, (x, y), (x + 12, y), ORANGE, 1)
    # pedal bar
    bx, by, bw, bh = w - 70, 40, 34, h - 120
    cv2.rectangle(frame, (bx, by), (bx + bw, by + bh), (40, 40, 40), -1)
    fill = int(bh * value)
    cv2.rectangle(frame, (bx, by + bh - fill), (bx + bw, by + bh), ORANGE, -1)
    cv2.putText(frame, str(round(value * 127)), (bx - 18, by + bh + 40),
                cv2.FONT_HERSHEY_DUPLEX, 1.1, ORANGE, 2, cv2.LINE_AA)
    lines = [
        f"Hareket: {MODE_NAMES[mode]}   (M degistir)",
        f"El: {hand_label or 'yok'}   ham: {'-' if raw is None else f'{raw:.2f}'}   {fps:.0f} fps",
        f"Aralik: {rng[0]:.2f} -> {rng[1]:.2f}   (H topuk, T parmak ucu, A otomatik)",
        midi_txt,
    ]
    if auto_cal:
        lines.append(">> Elini uctan uca hareket ettir... <<")
    for i, t in enumerate(lines):
        y = 28 + i * 26
        cv2.putText(frame, t, (12, y), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (0, 0, 0), 4, cv2.LINE_AA)
        cv2.putText(frame, t, (12, y), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (255, 255, 255), 1, cv2.LINE_AA)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Elini MIDI ekspresyon pedalına çevirir.")
    ap.add_argument("--camera", type=int, default=0, help="kamera numarası (varsayılan 0)")
    ap.add_argument("--port", help="MIDI çıkış portu adı (bir kısmı yeter). Verilmezse sanal port açılır.")
    ap.add_argument("--virtual-name", default="El Pedali", help="açılacak sanal portun adı")
    ap.add_argument("--cc", type=int, default=11, help="CC numarası (11 = Expression)")
    ap.add_argument("--channel", type=int, default=1, help="MIDI kanalı 1-16")
    ap.add_argument("--mode", choices=MODES, help="hareket türü")
    ap.add_argument("--hand", choices=["any", "right", "left"], default="any")
    ap.add_argument("--smooth", type=float, default=0.6, help="yumuşatma 0-0.95")
    ap.add_argument("--drop-zero", action="store_true", help="el kaybolunca 0'a dön")
    ap.add_argument("--no-midi", action="store_true", help="MIDI göndermeden sadece göster")
    ap.add_argument("--list-ports", action="store_true", help="MIDI portlarını listele ve çık")
    args = ap.parse_args(argv)

    if args.list_ports:
        import mido
        print("\n".join(mido.get_output_names()) or "MIDI çıkış portu yok")
        return

    import mido
    S = load_settings()
    if args.mode:
        S["mode"] = args.mode

    midi = None if args.no_midi else open_midi(args.port, args.virtual_name)
    channel = min(16, max(1, args.channel)) - 1
    cc = min(127, max(0, args.cc))
    midi_txt = "MIDI kapali" if midi is None else f"MIDI: {midi.name}  CC {cc}  kanal {channel + 1}"

    landmarker = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(ensure_model())),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=2,
        min_hand_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    ))

    cap = cv2.VideoCapture(args.camera)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 960)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    if not cap.isOpened():
        sys.exit("Kamera açılamadı. Başka bir uygulama kullanıyor olabilir; --camera 1 dene.")

    smooth = Smoother(min(0.95, max(0.0, args.smooth)))
    last_sent = -1
    last_raw = None
    auto_cal = None
    t0 = time.monotonic()
    fps, frames, fps_t = 0.0, 0, time.monotonic()
    win = "El Pedali  (Q: cikis)"
    cv2.namedWindow(win, cv2.WINDOW_NORMAL)

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                print("Kamera görüntüsü kesildi.")
                break
            frame = cv2.flip(frame, 1)  # ayna görüntüsü: elini sağa götürünce ekranda da sağa gider
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            ts = int((time.monotonic() - t0) * 1000)
            res = landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), ts)

            pick, label = None, None
            for lm, hd in zip(res.hand_landmarks, res.handedness):
                # aynalanmış görüntüde MediaPipe etiketi doğrudan kullanıcının elidir
                lab = hd[0].category_name.lower()
                if args.hand == "any" or args.hand == lab:
                    pick, label = lm, ("sag" if lab == "right" else "sol")
                    break

            mode = S["mode"]
            raw = raw_from(pick, mode) if pick is not None else None
            if raw is not None:
                last_raw = raw

            now = time.monotonic()
            if auto_cal:
                if raw is not None:
                    auto_cal["lo"] = min(auto_cal["lo"], raw)
                    auto_cal["hi"] = max(auto_cal["hi"], raw)
                if now > auto_cal["until"]:
                    lo, hi = auto_cal["lo"], auto_cal["hi"]
                    if hi - lo > 1e-3:
                        pad = (hi - lo) * 0.05
                        old = S["ranges"][mode]
                        S["ranges"][mode] = [hi - pad, lo + pad] if old[0] > old[1] else [lo + pad, hi - pad]
                        save_settings(S)
                    auto_cal = None

            if raw is not None:
                value = smooth(normalize(raw, S["ranges"][mode], S["invert"]))
            elif args.drop_zero:
                value = smooth(0.0)
            else:
                value = smooth.value

            v127 = round(value * 127)
            if midi is not None and v127 != last_sent:
                midi.send(mido.Message("control_change", channel=channel, control=cc, value=v127))
                last_sent = v127

            frames += 1
            if now - fps_t >= 1:
                fps, frames, fps_t = frames / (now - fps_t), 0, now

            draw_hud(frame, pick, mode, S["ranges"][mode], value, raw, label, fps, auto_cal, midi_txt)
            cv2.imshow(win, frame)

            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), 27):
                break
            if key == ord("h") and last_raw is not None:
                S["ranges"][mode][0] = last_raw; save_settings(S)
            elif key == ord("t") and last_raw is not None:
                S["ranges"][mode][1] = last_raw; save_settings(S)
            elif key == ord("a"):
                auto_cal = {"lo": math.inf, "hi": -math.inf, "until": now + 3}
            elif key == ord("r"):
                S["ranges"][mode] = list(DEFAULT_RANGES[mode]); save_settings(S)
            elif key == ord("m"):
                S["mode"] = MODES[(MODES.index(mode) + 1) % len(MODES)]; save_settings(S)
            elif key == ord("i"):
                S["invert"] = not S["invert"]; save_settings(S)
            if cv2.getWindowProperty(win, cv2.WND_PROP_VISIBLE) < 1:
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()
        landmarker.close()
        if midi is not None:
            midi.close()


if __name__ == "__main__":
    main()
