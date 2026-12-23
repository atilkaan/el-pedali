# El Pedalı 🎸✋

Kameradaki elini gitar için **ekspresyon pedalına** çevirir. 
Elinin hareketi 0–127 arası bir değere dönüşür. Bu değer iki şekilde kullanılabilir:
- **Doğrudan ses:** Web sürümü gitar sesine wah, volume, filtre ya da delay uygular.
- **MIDI CC:** Değer DAW'ına, amp sim eklentine (Neural DSP, Guitar Rig, AmpliTube…) ya da MIDI destekli pedalboard'una gönderilir.

El takibi Google MediaPipe ile tamamen bilgisayarında çalışır. Görüntü hiçbir yere gönderilmez.



## 🎤 Sahne, Pad ve Solo (v3)

- **Sahne:** Şarkının stem'lerini (davul, bas, vokal…) yükle. Bilgisayarın tarayıcısında saklanır, internete gitmez.
  - Tempoyu tahmin ettirip bölümlere (intro, kıta, nakarat…) ayır.
  - Bölüme geçiş ölçü başında, tam vuruşunda olur. Kısayollar: Boşluk oynat, 1-9 bölüm, Esc panik.
  - El hareketi: ✊ oynat/durdur, 1-4 parmak bölüm 1-4.
- **Pad:** 8 örnek pad'i. Tek vuruş ya da döngü; şarkıya göre vuruşa ya da ölçüye hizalanabilir. Klavye (Q W E R / A S D F), fare ya da kamerada çimdik ile çalınır.
- **Şarkı (akor sayfası):** Akorlu metni yapıştır (ya da `.akor.json` içe aktar). Akor satırları ve sözler ayrılır, ton otomatik bulunur. ±yarım ses transpoze, ton seçici, kapo (ekranda şekil, sesli ton ayrı), ♯/♭ yazım. BPM'e bağlı otomatik kaydırma (“satır başına ölçü” ile ayarlı), davul birlikte başlar, akorlar ve gam Solo sekmesine otomatik gönderilir, akora dokunarak çalarsın. Şarkı linkini yapıştırınca sayfadan başlık, ton, akor ve sözler çekilir (site CORS'a izin vermediği için önce r.jina.ai, sonra allorigins denenir; olmazsa “yer imi” yöntemi: yer imine tıklayınca sayfadaki akorlar doğrudan uygulamaya gelir; son çare elle yapıştırma). Şarkılar yalnızca tarayıcında saklanır (telifli sözler repoya girmez).
- **Sustain (Solo):** Açık / Kapalı (kısa, pluck gibi) / Başparmakla (çimdikte tutulur, başparmak ayrılınca ses anında kesilir). Kısa ses uzunluğu ayarlanır.
- **Looper katmanları:** her overdub ayrı katman (en fazla 8); katman başına ses, sustur ve sil.
- **MUTE:** sol üstteki kırmızı düğme (başlangıç ekranında da) tüm hoparlör sesini keser; kayıt/Reels yakalama etkilenmez.
- **Solo:** Akor dizisini yaz (ör. `Am F C G`). Elini kaydırarak o akorun seslerinde (ya da pentatonik/gam üzerinde) çalarsın.
  - **56 gam ve mod:** majör/melodik minör/armonik minör modları (Dorian, Lidyen, Altered…), Macar, Fars, bebop, pentatonik/blues, simetrik gamlar, Japon/Bali gamları ve makamlar (Rast, Uşşak, Hüseyni, Segâh, Saba; çeyrek sesler **yaklaşık** değerlerdir). “Ton” ile akora göre değişen ya da sabit bir kök seçilir.
  - **Arpejiyatör:** akor seslerini (ya da elinle seçtiğin gam notasının üçlü istifini) 1/4 – 1/32 hızında, yukarı/aşağı/yukarı-aşağı/rastgele/Alberti desenle çalar; swing, nota uzunluğu, oktav. Şarkı çalıyorsa şarkının tempo ve vuruşuna, yoksa davula/BPM'e kilitlenir. Esc = panik.
  - Çimdik notayı çalar, yükseklik filtreyi, yatırma vibratoyu kontrol eder.
  - Kayma süresi ve "serbest perde" ile slide yapılır.
  - Sol elin 1-4 parmağı akoru seçer. Fare, dokunma ve klavye (A S D F G H J K L) ile de çalınır.
- **Çevrimdışı:** Bir kere açtıktan sonra internetsiz de çalışır (cihaz önbelleği).

## 🆕 Stüdyo (v2) — `web/studio/`

Telefonda ve bilgisayarda çalışan tam sürüm: **https://atilkaan.github.io/el-pedali/**
Android Chrome'da menü → **Ana ekrana ekle** ile uygulama gibi kurulur.

- **11 pedal:** Wah, Whammy (oktav/5li kaydırma), Drive, Chorus, Flanger, Phaser, Tremolo, Filtre, Volume, Delay, Reverb.
  - Pedalları ↑↓ ile sıralayıp aç/kapatabilirsin.
  - Her pedalın herhangi bir ayarını bir el hareketine bağlayabilirsin.
- **İki el = iki pedal + XY:**
  - Her elin yüksekliği, sağ-sol konumu, çimdiği, yatırması ve açıklığı ayrı ayrı kontrol kaynağı olur.
  - Örnek: yükseklik wah'a, sağ-sol hareketi delay karışımına bağlanır.
- **Hareketle footswitch (varsayılan sol el):**
  - ✊ yumruk = efekt aç/kapa
  - 1-2-3 parmak = Preset 1-2-3 (Temiz / Crunch / Lead)
  - 4 parmak = looper
- **Looper:** Kayıt, döngü, overdub, geri al, sil. Davul çalıyorsa döngü uzunluğu vuruşa oturur.
- **Davul makinesi:**
  - Ritimler: Rock, Funk, Shuffle, Yarım tempo, Dans, Metronom.
  - Tempoyu tap ile belirleyebilirsin; delay tempoya senkron çalışır.
- **Akort aleti:** Standart akort (E A D G B E).
- **Reels kaydı:** ● tuşu 720×1280 dikey video kaydeder (kamera + el iskeleti + pedallar + efektli ses). Video MP4 olarak çıkar; Paylaş ile doğrudan Instagram'a atılır.
- **MIDI:** Android Chrome'da USB MIDI ile pedalboard'a bağlanır. Her el kaynağını istediğin CC'ye atayabilirsin.
  - Yumruk = CC 80
  - Preset = Program Change
  - Looper = CC 81
- **Ses girişi:** USB-C ses kartı seçilebilir. Giriş kazancı ayarlanır ve gecikme göstergesi var.

## Hareket türleri (v1)

| Hareket | Ne yapıyorsun |
|---|---|
| Elin yüksekliği | Elini yukarı kaldır → pedal basılı (127), indir → topuk (0) |
| Başparmak–işaret aralığı | Parmakları aç/kapat (çimdik) |
| Elin yana yatması | Elini sağa/sola eğ |
| Yumruk ↔ açık el | Yumruk = 0, açık el = 127 |

**Kalibrasyon:** Elini topuk konumuna getirip **H** tuşuna, parmak ucu konumuna getirip **T** tuşuna bas. Ya da **A** tuşuna basıp 3 saniye boyunca elini uçtan uca hareket ettir. Ayarlar kaydedilir.

---

## 1) Web sürümü (en kolayı: kurulum yok)

1. **Mac:** `baslat-web-mac.command` dosyasına çift tıkla. İlk seferde sağ tık → Aç demen gerekebilir.
   **Windows:** `baslat-web-windows.bat` dosyasına çift tıkla. Bunun için Python kurulu olmalı.
2. Chrome'da `http://localhost:8765` açılır. **Kamerayı başlat**'a bas ve izin ver.
3. **Sesi başlat**'a bas:
   - Giriş olarak ses kartını seç (gitar takılı olan). Denemek için **Test sesi** de var.
   - Kulaklık kullan, yoksa mikrofon geri besleme yapar.
4. MIDI için **MIDI'yi aç**'a bas ve portu seç.

> `web/index.html` dosyasını doğrudan Chrome'a sürükleyip de açabilirsin. Kamera/MIDI izni sorun çıkarırsa başlat dosyasını kullan.

## 2) Python sürümü (reel'deki gibi: Python + MIDI)

Gereken: Python 3.10+ (https://python.org).

- **Mac:** `kur-python-mac.command` dosyasına çift tıkla. İlk seferde paketleri kurar.
  - **"El Pedali"** adında sanal bir MIDI portu açar.
  - DAW'ında MIDI girişi olarak bu portu seç.
- **Windows:**
  1. Önce **loopMIDI**'yi kur (https://www.tobias-erichsen.de/software/loopmidi.html).
  2. loopMIDI'de `loopMIDI` adında bir port oluştur.
  3. Sonra `kur-python-windows.bat` dosyasına çift tıkla.

Elle çalıştırmak için:

```bash
cd python
pip install -r requirements.txt
python el_pedali.py                      # sanal port "El Pedali", CC 11
python el_pedali.py --list-ports         # portları listele
python el_pedali.py --port IAC --cc 4    # Mac IAC Driver'a CC 4 gönder
python el_pedali.py --mode pinch --hand right --smooth 0.7
```

Tuşlar: **H** topuk · **T** parmak ucu · **A** otomatik kalibrasyon · **R** sıfırla · **M** hareket türü · **I** ters çevir · **Q** çıkış

## DAW / eklentide bağlama (örnekler)

- **Ableton Live:**
  1. Preferences → Link/MIDI bölümünde "El Pedali" portunun *Remote* ayarını aç.
  2. Ctrl/Cmd+M ile MIDI Map moduna geç.
  3. Wah'ın Frequency düğmesine tıkla ve elini oynat.
- **Logic Pro:** Controller Assignments → Learn ile parametreyi seç, sonra elini oynat.
- **Reaper:** Parametreye sağ tıkla → Learn ile elini oynat.
- **Neural DSP / Guitar Rig / AmpliTube:** Eklentinin MIDI Learn özelliğini wah ya da volume pedalına uygula.
- **MIDI pedalboard (Line 6 HX, Boss GT, Kemper vb.):** Expression için genelde **CC 11** ya da **CC 4** kullanılır. Kanalı cihazının kanalına ayarla.

## Sorun giderme

- **El algılanmıyor:** Işığı artır. Elin kadraja tam girsin.
- **Değer titriyor:** *Yumuşatma*'yı artır (0.7–0.85).
- **Ters çalışıyor:** *Ters çevir* seçeneğini işaretle ya da **I** tuşuna bas.
- **Mac'te kamera izni:** Sistem Ayarları → Gizlilik → Kamera bölümünden Terminal'e izin ver.


## Şarkı sekmesi: akor eşlikçisi, varyantlar, el ile nota
- **Başlat** (veya sol elini ✋ aç) → akorlar tempoya bağlı kendiliğinden çalar; ✊ yumruk → susar. Ses, tarz (pad / ölçü başı / her vuruş), seviye, bas ve efekt zinciri seçilebilir.
- **Akor varyantı**: akora dokun, altta Em7 / Emadd9 / Em/B gibi önerilerden seç ya da kendi varyantını yaz; seçilen varyant hem eşlikte hem elle çalınan notalarda geçerlidir.
- **Elle nota**: sağ elinle havada, o an çalan akorun notalarını çalarsın; "Tek tek nota" modunda ara seslere kayma olmaz.
- **Nasıl kullanılır?** sayfası: sağ üstteki `?` düğmesi ya da açılış ekranı (ilk açılışta otomatik). Klavye sekmesi kaldırıldı.

## Güncelleme (2026-12-20, 2)
- Menü sırası: Pedallar · Looper · Pad · Solo · Şarkı · Davul · Akort · Eller · Ses·MIDI (Sahne sekmesi kaldırıldı). Pedallar yan yana kompakt.
- Solo: akora dokun = tekrar dokunana (veya ✊) kadar çalar; 1-4 parmak akoru daha hızlı (~0,3 sn) seçer; "Tek tek nota" seçeneği; el bırakılınca imleç ortaya/köke dönmez; nota şeridi ekranı doldurur.
- Pad: quantize 1/16 … 4 ölçü (şarkı, davul veya BPM ızgarası), döngü uzunluğu (vuruş), tempoya uydur, döngü çizgisi.
- Şarkı: ✏️ Akorları düzenle (akoru seç → sözün üstünde yeni yere dokun; ekle/sil/değiştir/geri al).

## Güncelleme (2026-12-20, 3)
- El hareketi atamaları: her işlevin yanındaki "✋ El hareketi atamaları" düğmeleri ve Eller sekmesinde tam liste. Aynı kapsamda çakışma ⚠ uyarısı verir, başka hareket seçilene kadar kalkmaz. Açık el (5 parmak) ve yumruk ile akor başlat/durdur varsayılandan kaldırıldı (istenirse atanabilir).
- Solo: "Çalış" (sustainli / tek tek) nota ayarlarının yanında. Şarkı: "Akorları düzenle" söz kutusunun hemen üstünde.

## Şarkı ızgarası (2026-12-21)
- Satırlar ölçü ızgarasında: ince çizgi = vuruş, kalın çizgi = ölçü (küçük numaralar ölçü no). Söz ve akorlar satır genişliğine orantılı yerleşir; yeşil imleç şu anki konumu gösterir.
- Akış ses saatine bağlı (davul/eşlikle kayma yapmaz). Çubuğu sürükle ya da satıra dokun = o ana git; ◀/▶ ¼ vuruş = ince senkron.
- Otomatik kaydırma çalarken satırı takip eder; fare/dokunmayla yukarı kaydırırsan takip durur (⤓ Şimdiki yere dön ya da 6 sn sonra devam).

### Şarkı ızgarasında akor düzenleme + global Boşluk tuşu
- Şarkı artık hep ızgara görünümünde; "Akorları düzenle" modunda akoru doğrudan ızgarada sürükleyip (satırlar arası dahil) bırakabilirsin.
- **Boşluk (Space)**: akor eşlikçisi dahil her şeyi başlatır/durdurur (yazı alanındayken devre dışı). Durdurma, DURDUR düğmesiyle aynı rutindir.

### Oktav yükseltme (Solo + Şarkı)
- Solo'da "Oktav" seçimi (Normal / +1 / +2 / −1), Şarkı → "Notaları elle çal" içinde aynı ayar (ikisi ortak).
- El hareketi atanabilir: "Oktav yükselt (aç/kapa)" — Solo ve Şarkı sekmelerinde ayrı chip.

### Performans modu
Solo ve Şarkı sekmesindeki "🎛 Performans modu" düğmesi: sol el = akor 1-4 (1/2/3/4 parmak) + oktav (açık el), sağ el = nota; akor eşlikçisi açık, akorlar şarkıyla otomatik, solo'da otomatik akor kapalı, çalma tarzı başparmak/yumruk. Boşluk = başlat/durdur.

- Performans modu için görsel "❓ Nasıl?" penceresi (Solo/Şarkı düğmelerinin yanında) ve genel ? rehberinde 7. bölüm.

- How-to ve el hareketi seçicisinde gerçek el fotoğrafları (web/studio/img/hand-*.jpg): açık el, yumruk, 1-2-3-4 parmak, çimdik, başparmak açık (hepsi fotoğraf).

### Akor eşlikçisi düzeltmeleri
- Sayfa takılırsa (kamera/el takibi) kaçan akor değişimi artık geç de olsa çalınır; eskiden o ölçü yanlış/boş kalabiliyordu.
- Şarkı sonunda başa sarar; sonda kalmışsa Başlat ilk ölçüden başlar.
- Akor sesleri hoparlörde duyulur aralığa alındı (akor E3–D#4, bas E2–D#3); eskiden bas ve akor çok pestti, akor farklı duyulabiliyordu.
- Akor değişimi artık vuruşa yuvarlanmıyor: akor sözün üstündeki yerine denk gelince tam o anda (imleçle aynı anda, ~30 ms) çalar.

- Sürüm numarası başlığın yanında görünür (js/version.js + sw.js birlikte güncellenir); yeni sürüm yayınlanmışsa turuncu "vX → vY ⟳" çıkar, dokununca yeniler.

### Ritim stilleri + akor hizası (snap)
- Şarkı → akor eşlikçisi "Tarz": Pad, Ölçü başı, Her vuruş, Folk (D-DU-UDU), Rock 8'likler, Pop, Reggae, Arpej ve Özel desen (8'lik adımlar: D aşağı, U yukarı, B bas, 1-5 tek nota, - boş).
- "Akor hizası (snap)": Serbest / ½ vuruş / 1 vuruş / ½ ölçü / 1 ölçü. Akorlar ızgaraya oturur (sürüklerken yapışır, ekranda ve çalarken tam o noktada); düzenleme modunda ızgara çizgileri görünür. Varsayılan 1 vuruş.
- Sadece akor yazılı satırlar ("Am F C G") satıra eşit aralıkla yayılır.

- Şarkı akor düğmeleri: basınca turuncu (akor çalıyor), tekrar basınca ses kesilir ve düğme normale döner; seçili akor ince çerçeveyle gösterilir. Manuel akor modunda (şarkı çalarken) aynı şekilde: aynı düğmeye tekrar basmak eşlikçiyi susturur.
- Şarkı sekmesinde klavye 1-9 = o numaralı akor (düğmeye basmakla aynı; yazı alanındayken ve akor düzenleme modunda çalışmaz).

### Sahne ekranı + şarkı kütüphanesi içe/dışa aktarma
- Şarkı sekmesi → "🎭 Sahne ekranı": tam ekran, siyah zemin, büyük akor sayfası; üstte şimdiki akor › sıradaki akor, başlat/durdur, başa sar, A−/A+ yazı boyu. Ekran kapanmaz (wake lock destekleyen tarayıcıda). Boşluk ve 1-9 tuşları çalışır; kapatmak için ✕ ya da Esc (tam ekran çıkışı).
- Şarkı → "＋ Şarkı ekle" içinde "Dışa aktar / İçe aktar (.json)". Şarkılar yalnızca tarayıcıda saklanır; depoya şarkı eklenmez. İçe aktarmada aynı adlı şarkılar atlanır.
- Akor satırı ayrıştırıcıda "Tekrar" bölüm etiketi tanınır.
- Sahne ekranı ortada uzun tek sütun: siyah zemin, çok büyük sarı akorlar, beyaz sözler, mavi sıradaki akor, şimdiki akor sarı dolgulu; A−/A+ ile 18-80 px yazı boyu.

- Sahne ekranı: ♭ −1 / ♯ +1 ile transpoze (şarkının tonu ve akor şekilleri birlikte değişir); "🎸 Akor" düğmesi ile akor şekli paneli (6 telli diyagram + tab yazısı + açık/barre alternatifleri ◀ ▶). Panel çalan akoru takip eder; sayfadaki bir akora dokunursan o akor sabitlenir ("Çalanı takip et" ile geri dönülür).
- Sahne ekranında Ton seçimi: açılır liste (12 ton) + ♭ −1 / ♯ +1.
- Şarkı sekmesinde akor şekli kartı (akor düğmelerinin altında): "🎸 Akor şeklini göster/gizle" düğmesiyle açılır/kapanır (tercih saklanır). Çalan akoru takip eder; akor düğmesine basınca o akor sabitlenir.
- Akor şekli: 12. perdeye kadar çok sayıda alternatif (CAGED taşımaları + 3-4 telli inversiyonlar); şekle dokununca o basış kapo dahil çalınır. Sahne ekranında Kapo seçimi; panel sağ altta yarı saydam dikdörtgen.
- Sahne üst çubuğu: sıradaki akor kaldırıldı; parlak sarı şarkı adı + Ton · BPM; dar Kapo seçimi, şarkı listesi. Şarkı sekmesinde akor şekli kartı Başlat satırının hemen altına taşındı.
- Şarkı sekmesinde "Senk" (¼ vuruş) düğmeleri kaldırıldı; yerine akor şekli düğmesi/kartı, akor sayfasının hemen üstünde.
- v52: telefonda sahne ekranı sığdırıldı (≤700px kompakt çubuk). Güncelleme: sürüm etiketine dokununca tüm dosyalar önbellek dışı yenilenir; açılışta yeni sürüm varsa otomatik yenilenir. (v51 sw.js yanlışlıkla boş yayınlanmıştı, düzeltildi.)
- v53: sahne ekranında kendi tam ekran şarkı listesi (arama kutulu); telefonda yerel açılır liste yerine.

## v54 — Ses bankası
- Şarkı sekmesi → "🎚 Ses bankam": kendi sesini yükle (wav/mp3/m4a/ogg; IndexedDB'de yalnızca o cihazda durur). Akor eşlikçisinin "Ses" listesinde 📁 ile çıkar; her akor notası `playbackRate` ile perdelenir (kök nota, döngü, giriş/çıkış ayarlı; dosya adında `C3` gibi nota varsa otomatik).
- Davul paketi: dosyalar ya da .zip. Dosya adından otomatik eşleşir: kick, snare, hihat, openhat, rim, clap, crash, ride, tom_low/mid/high; `snare_1, snare_2` sıra ile çalınır. Hazır ritimler kick/snare/hihat/openhat(zayıf)/rim(hayalet)/crash(başlarken) kullanır.
- Sahne: şarkı listesinde .json içe aktarma; uzun akor adları sığacak şekilde küçülür; sürüm sağ üst köşede.
- v55: yüklenen seslerde "Sürekli (pad)" modu: en durağan bölgeyi otomatik bulur, dikişsiz çapraz geçişli döngüye alır, tuş basılı kaldıkça kesilmeden çalar; "Döngüyü yeniden bul" düğmesi.
- v56: sürüm yalnızca sağ üstte (başlangıç ekranında büyük); Şarkı sekmesinde Ses yanında "➕ Kendi sesim" kısayolu (yükleyince otomatik seçilir).
- v57: Ses bankası Şarkı sekmesinin en üstüne taşındı (şarkı seçili olmasa da görünür).
- v58: akor düğmeleri de seçili "Ses"i çalar; yüklenen ses için kök nota algılama (kroma), "Her akor notası / Sadece kök" çalma biçimi (akor/doku sesleri için), ince ayar (cent) ve kök nota referans tonu.
- v60: dış sunucu bağımlılığı kalmadı. MediaPipe (kod + wasm + el modeli) ve yazı tipleri `web/studio/vendor/` altında; internet/ağ filtresi olan bilgisayarlarda da çalışır. Kamera yoksa/izin verilmezse ya da el modeli yüklenemezse uygulama el takibi olmadan açılır (ses, şarkı, sahne çalışır). MediaPipe Tasks Vision Apache-2.0 (vendor/mediapipe/LICENSE).
- v61: sahnede 🎸 Akor düğmesi artık "akor akışı"nı açar: şimdiki akor, sıradaki akor (şekli + kaç vuruş sonra) ve sonraki iki akor, şarkıyla birlikte ilerler. Akor şekillerinde önce açık/en yaygın basış gösterilir. "Şimdiki yere dön" yalnızca sayfa elle kaydırılınca görünür.
- v62: "Orijinal" sekmesi: her şarkının orijinal kaydı uygulama içinde YouTube oynatıcısıyla çalar (`js/original.js`, 119 şarkının linkleri `js/originals.js`). Kayıt açılmazsa yedeğine geçer; kendi linkini yapıştırabilirsin (tarayıcıda saklanır). YouTube kuralı gereği küçük oynatıcı görünür kalır, sekmeden çıkınca durur.
- v63: "Orijinal" artık Şarkı sekmesinin içinde (Akorlar / Orijinal). Şarkılara ★ favori ve program listeleri (`js/setlists.js`): liste oluştur, sırala, "Sadece başka listede olmayanlar" ile tekrar çalmayı önle; akor sayfası, Orijinal ve sahne aynı listeyi kullanır, dışa/içe aktarmaya dahildir. Kartta uygulama logosu, YouTube oynatıcısı en küçük boyutta altta.
- v64: Akorlar görünümünde tüm şarkılar ★ ile listelenir (arama, aç/kapa). Orijinal görünümünde YouTube penceresi yan menü ikonuyla açılıp kapanır; kapanınca kayıt durur, Çal deyince açılır (YouTube gizli çalmaya izin vermez).
- v65: Şarkıya kendi ses dosyanı yükle (mp3, m4a, wav…; `js/songfiles.js`, yalnızca bu tarayıcıda saklanır). Dosyası olan şarkı YouTube penceresi olmadan çalar ve Akorlar'a geçince sürer; birden çok dosya seçilirse adından şarkıyla eşleşir.
- v66: Boş bir liste (ör. Favoriler) seçiliyken şarkılar kaybolmuş gibi görünmüyor: nedeni ve "Tüm şarkıları göster" düğmesi çıkar, uygulama boş listeyle açılmaz. İçe aktarınca tüm şarkılar gösterilir, zaten kayıtlı olanlar açıkça yazılır.
- v67: Sahnedeki şarkı listesi Şarkı sekmesindekiyle aynı görünümde (şarkı, sanatçı, ★); Şarkı sekmesindeki liste kapalı gelen bir akordeonda, şarkı seçince kapanır. Kapatma tuşları (✕) her yerde aynı boyda ve sağ üstte.
- v68: "⇅ Düzenle": her sekmedeki bölümlerin sırası sürükleyerek ya da ▲▼ ile değişir, sekme başına saklanır (`js/arrange.js`). Kapalı pedal kamera üstündeki göstergede çıkmaz, kartı da kısa kalır. Solo sekmesindeki nota bilgisi açık yazıldı.
- v69: Her sekme başlıklı gruplara ayrıldı. "Düzenle" ekranın üzerinde çalışır: grup başlığından tutup sürükle (kenara gelince sayfa kayar) ya da ▲▼. El hareketleri grubu en alta alındı. Düzenle düğmesi degradeli; sürüm numarası sekme çubuğunun üstündeki kendi şeridinde.
- v70: Solo ve Şarkı: kamera görüntüsü piyano gibi bölündü; el sarı çizginin altındayken gamın notaları, üstündeyken aradaki diyez/bemoller çalar (açma kapama ve çizgi yüksekliği ayarı var, nota şeridi de böyle). Notalar ekranın görünen kısmına sığar. Şarkı açılır kutusu kaldırıldı, seçili şarkı liste başlığında yazar.
- v71: Favoriler listesi kalktı; yıldız artık şarkıyı "Seçtiklerim"e koyar. Seçilenler var olan ya da yeni bir listeye taşınır veya kopyalanır; listeler arasında da aynı şekilde aktarılır.
- v72: Tüm şarkı listeleri aynı görünümde; şarkının altında hangi listelerde olduğu yazar. Seçilenler listeye aktarılınca da seçili kalır, "Seçilenleri temizle" ile boşaltılır. İçe/dışa aktarma düğmeleri belirginleşti.
- v73: "Girişte boş metronom" ayarı yeniden çalışıyor (şarkı sayısı yazısıyla aynı kimliği paylaşıyordu).
- v74: 🎤 Karaoke: kendi mp3 dosyan çalar, sözler tam ekranda satır satır akar; vokal kısılır, satır zamanları dokunarak ya da LRC ile verilir. 115 şarkının sanatçısı ve orijinal kayıt linki eklendi.
- v75: Karaoke ekranında akorlar sözün üstünde görünür. Müzik kaynağı seçilir: mp3, MIDI (.mid/.kar; çalgılar tek tek susturulur, ton değişir, içindeki sözler ve akorlar okunur) ya da YouTube. MIDI çalgı sesleri: FluidR3_GM (CC BY 3.0), github.com/gleitz/midi-js-soundfonts.
- v76: 198 şarkıya YouTube karaoke kaydı eklendi (karaokede önce o çalar, istenirse orijinale geçilir). Yüklenen mp3/MIDI'lerin sözleri LRCLIB'den (lrclib.net) kendiliğinden bulunur, mp3 süresi tutuyorsa satır zamanlarıyla gelir.
- v77: Karaoke şarkı listesi açılır kapanır; "Akorları da göster" karaoke düğmesinin altında; karaoke ekranında sözler çalarken 0,1 saniye adımla kaydırılır ve anında kaydedilir.
- v78: Karaokede yeni eşleme ekranı: satır listesi, tek dokunuşla satır başlangıcı, 0,1 saniyelik düzeltme, yavaş çalma, geri al; işaretlenmeyen satırlar hazır zamanlara göre araya yerleşir. YouTube kayıtları da LRCLIB'deki hazır zamanları kullanır. "Klasörümü tara" bir klasördeki dosyalardan yalnızca listedeki şarkılara uyanları ekler. 13 şarkıya daha karaoke kaydı eklendi (toplam 211).
