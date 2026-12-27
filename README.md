# El Pedalı 🎸✋

Telefonda ve bilgisayarda tarayıcıda çalışan, gitarist için el takipli sahne aracı.

**Aç: https://atilkaan.github.io/el-pedali/**

Android Chrome'da menü → **Ana ekrana ekle** ile uygulama gibi kurulur. Bir kere açtıktan sonra internetsiz de çalışır (YouTube kayıtları hariç).

El takibi Google MediaPipe ile tamamen cihazında çalışır. Kamera görüntüsü, şarkıların, sözlerin ve ses dosyaların hiçbir yere gönderilmez, bu tarayıcıda durur.

## Ne yapar?

- **Efekt:** 11 pedal (Wah, Whammy, Drive, Chorus, Flanger, Phaser, Tremolo, Filtre, Volume, Delay, Reverb). Sağ elin ekspresyon pedalı, sol elin footswitch: yumruk = efekt aç/kapa, 1-2-3 parmak = preset.
- **Şarkı:** aynı şarkının üç görünümü.
  - *Akorlar:* akor sayfası, transpoze, kapo, davul ve akor eşliği, sahne ekranı.
  - *Orijinal:* kendi mp3'ün ya da YouTube oynatıcısı.
  - *Karaoke:* mp3, MIDI ya da YouTube ile akan sözler.
- **Program listeleri:** şarkıları yıldızla, her sahne için ayrı liste kur, sırala.
- **Solo:** elini havada gezdirerek o anki akora uyan notaları çal. 56 gam ve mod, arpejiyatör.
- **Pad, Looper, Davul, Akort aleti.**
- **MIDI:** el hareketlerini MIDI CC olarak pedalboard'a ya da DAW'a gönderir.
- **Video:** ● tuşu kamera + efektli sesi 720×1280 kaydeder.

Kullanımı uygulamanın içinde: sağ üstteki **?** düğmesi "Ne yapmak istiyorsun?" kılavuzunu, her ekrandaki küçük **?** yalnız o ekranı anlatır.

## Kendi bilgisayarında çalıştırma

Kurulum gerekmez, `web/studio/` klasörünü sunan her yerel sunucu yeter. Kamera izni için `localhost` ya da https gerekir.

- **Mac:** `baslat-web-mac.command` · **Windows:** `baslat-web-windows.bat` (Python kurulu olmalı)
- ya da: `cd web/studio && python3 -m http.server 8765`

## Geliştirici notları

- Kod: `web/studio/js/`, derleme adımı yok. `app.js` başlatır; ekranlar `songpage.js`, `original.js`, `karaoke.js`, `perform.js` (Solo ve Pad), kılavuz `howto.js`, ekran grupları `arrange.js`.
- Sürüm `js/version.js` ve `sw.js` içinde birlikte yükseltilir. Yeni dosyalar `app.js` içindeki `FILES` listesine eklenir.
- Şarkı sözleri ve ses dosyaları depoya konmaz.

# Sürüm notları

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
- v79: Karaokede "👆 Sözü yakala": söylenen satıra dokununca sözler oraya atlar; ya bütün şarkı ya da yalnız buradan sonrası kayar. Kaydırma adımları 0,1 · 0,5 · 1 saniye. Akorlar, Orijinal ve Karaoke hep aynı şarkıyı gösterir. Yeni kılavuz ("Ne yapmak istiyorsun?") ve her ekrana kendi "?" düğmesi. El hareketi atamaları yalnız Eller ekranında; arpejiyatör, MIDI ve ses bankası "Gelişmiş" altında. Eski sahne kodu (`js/stage.js`), eski sayfalar (`web/index.html`, `web/telefon.html`) ve Python sürümü kaldırıldı (geçmişte duruyor).
- v80: Deneme sayfası `web/studio/yeni.html`: 4 ana sekme (Efekt, Şarkı, Çal, Ayarlar) ve sade Akorlar ekranı. Aynı şarkıları ve ayarları kullanır; asıl sayfa (`index.html`) değişmedi.
- v81: Yeni düzen asıl sayfa oldu: 4 ana sekme (Efekt, Şarkı, Çal, Ayarlar), her sekme son kullandığın ekranı açar; Akorlar ekranında yalnız şarkı, ton, kapo, Başlat ve Sahne ekranı üstte, gerisi "⚙ Şarkı ayarları"nda. Eski 9 sekmeli düzen ve deneme sayfası kaldırıldı.
- v82: "Klasörümü tara" artık "Klasörümü ekle": seçilen klasördeki (ve alt klasörlerindeki) bütün ses dosyaları eklenir. Listedeki şarkıların dosyaları o şarkılara bağlanır, ötekiler kendi adıyla karaoke listesine girer; ekli dosyalar atlanır, ilerleme görünür, durdurulan ekleme kaldığı yerden sürer. Aynı adlı dosyalar birbirini ezmez. Liste dışı şarkıların internetten gelen sözleri IndexedDB'de tutulur, liste dışı şarkı silinebilir.
- v83: Akor sayfası olmayan şarkılara akor ve söz: akorlar şarkının kendi kaydından bulunur (`js/chordscan.js`, tarayıcıda, dosya hiçbir yere gönderilmez), sözler LRCLIB'den alınır, ikisi birleşip şarkı listesine girer (Akorlar ve Sahne ekranında da açılır). Klasör ya da mp3 eklenince kendiliğinden başlar, müzik çalarken bekler, kaldığı yerden sürer. Sözü bulunamayan şarkıda karaoke ekranında akorlar akar.
- v84: Tıklanabilirlik: bütün düğmeler belirgin çerçeveli ve daha açık, dokununca tepki verir; yeşil çalar, sarı ekran ya da liste açar, turuncu seçilidir. Şarkı listesi her görünümde aynı sarı "Şarkı seç" düğmesiyle açılır, açılır satırların hepsinde ok var. Sahne ekranında "Başlat" büyük ve yeşil, düğmeler kullanım sırasında, sürüm yazısı ✕'in üstüne binmiyor. Kamera görüntüsündeki pedal adları artık aç/kapa düğmesi. Sürgü ve kutular parmağa göre büyüdü. Karaoke'de şarkı seçimi en üste alındı. Kamera başlatılmadan da ▶ düğmeleri ilk dokunuşta çalar (eskiden "Dur" yazıp ses vermiyordu).
- v85: Karaoke ekranı: sözler her boyutta sayfanın tam ortasında; YouTube oynatıcısı izin verilen en küçük boyda (200×200) köşede, yanında uygulama logosu ve KARAOKE yazısı. Çalmıyorken video görünmez. Telefonda sözler daha büyük, saniye ayarı "⏱ Zaman" düğmesinde.
- v86: Talk Box pedalı (`js/face.js`): kamera ağzı izler, gitarın sesi ağız şekline göre A, O, U, E, İ gibi konuşur; ağız başka pedalları da oynatabilir. Yüz modeli yalnız ağızla çalınan bir pedal açıkken yüklenir. Şarkı seçme kutusu Akorlar, Orijinal ve Karaoke'de aynı açık yeşil tasarımda. Karaokede kendi dosyası (mp3, MIDI) olan şarkıda video yerine KARAOKE kartı görünür.
- v87: Kayıt yenilendi (`js/recorder.js`, `js/takes.js`): kayıt menüsü (dikey / yatay, geri sayım, mikrofon, videoda yazılar), Kayıtlarım listesi (yalnız tarayıcıda saklanır), karaoke ve sahne ekranında da Kayıt düğmesi, isteğe bağlı el hareketi. Kayıt bitince, izlerken ve paylaşırken stüdyonun bütün sesi ve mikrofon kapanır; telefonda başka uygulamaya geçince de. Kendi mp3'ün ve hoparlöre verilmeyen gitar artık videoya giriyor.
- v88: Kayıtta kamera bütün ekranı kaplar, sayfalar onun üstünde cam gibi durur (Efekt, Sahne, Karaoke). Ellerin arkasında yıldız tozu (`js/dust.js`): yalnız kayıtta, videoya da girer, kayıt menüsünden kapatılır. Sol üstteki düğmeler ve kutular köşeli, eni sabit; yazı değişince ya da basınca yerleri oynamaz, telefonda kayıt sırasında sayfa kayınca da üstte kalır.
- v89: Kayıt görünümü ters çevrildi: kameranın önündeki koyu perde kalktı, düğmeler dolu renk, yazılar koyu çerçeveli. Karaokede YouTube penceresi panel gibi açılır kapanır (kapanınca kayıt durur, sözler büyür), YouTube link ayarları da aynı düğmeyle açılıp kapanır. Talk Box rengi fıstık yeşili.
- v90: Kayıtta düğmeler silik cam, kamera önde; renklerinden yalnız iz kalır (seçili sekme turuncu, MUTE kırmızı, pedallar kendi rengi). Karaoke ekranında KARAOKE kartı tek düğme: YouTube videosunu açar, kapatır.
- v91: Sahne ekranında solo hatırlatıcı (`js/stagesolo.js`, `js/tab.js`): şarkı adının yanındaki "Solo ekle" ile tab yapıştırılır ya da gitar sapına dokunarak yazılır. "Solo" düğmesi altta küçük bir şerit açıp kapatır: satır başında akor adı, renkli tab numaraları, çalınan yeri gösteren gitar sapı; ton ve kapo değişince tab da değişir. `js/solos.js` yalnız solo sayfalarının linklerini tutar, notaları tutmaz.
- v92: Solo penceresinde notalar tek tek düzenlenir (`js/tabedit.js`): dokun = seç, sap üzerinde sürükle = kaydır, çift dokun = sil; metin kutusunda silince yalnız rakam gider, çizgiler ve hiza bozulmaz. Solo şeridinde gitar sapı kapalı gelir, açılınca şimdiki nota, ok ve sıradaki nota basış sırasını gösterir. Sahne ekranına "Caz" düğmesi (`js/jazz.js`): şarkının akorlarını caz karşılıklarına çevirir (Em → Em9, B7 → B7b9), eşlik ve davul da caza döner, bir daha basınca şarkı aslına döner.
- v93: MUTE ve DURDUR'un yanında kamera aç / kapat düğmesi: kamera kapanınca ses ve şarkılar sürer, elin tuttuğu nota bırakılır; dar telefonda "Çevir" onun altına iner. Sahne ekranında Kayıt düğmesi yok (yalnız kayıt sürerken, bitirmek için görünür), açan düğmenin yazısı "SAHNE EKRANI". Solo ekranında yapıştırılan tab gitar sapına da gelir: ekrandaki ölçülerin bütün notaları sapta, ilk nota seçili, oklar sıradakini gösterir; Dinle çalarken sapta çalan nota yürür.
- v94: sahne ekranındaki şarkı listesinde "⇅ Sırala": seçili listenin şarkıları ☰ işaretinden tutulup sürüklenir ya da ▲ ▼ ile kaydırılır, sıra hemen saklanır ve Akorlar, Orijinal, Listelerim'de de aynı olur. Listelerim'deki sıralama da artık sürüklenebilir.
- v95: akor şekli kartında ◀ ▶ ile seçilen basış şarkıda kalır; akor düğmesi, eşlik, sahnedeki akor kartı ve akor akışı aynı basışı kullanır. Düğmede basış küçük yazar (x54222), çalan akor anında değişir. Varyant düğmeleri de akor düğmesinin kendi sesiyle duyulur.
- v96: sahne ekranında akor adları düğme oldu, seçilen basış altında yazar (x54222). Dokununca kartı açılır ve seçili basışla kısa duyulur; ◀ ▶ basışı değiştirip sesini verir. Şarkı çalarken dokunmak ses eklemez, ok eşliğin basışını değiştirir. Sahnede çift dokunmak artık düzenlemeyi açmaz.
- v97: sahnedeki akor kartı tutulup sürüklenir, bırakıldığı yer hatırlanır (dik ve yatay ekran için ayrı). Akor altındaki basış rakamları büyüdü, sıkışık akorlarda iki satıra bölünür (x35 / 553). Sahnenin sağ üstüne yalnız ikonlu sessiz düğmesi (hoparlör) geldi, MUTE ile aynı anahtardır.
- v98: sahne ekranında akor düğmeleri sürüklenir: sağa sola ya da başka satıra çek, yeşil çizgi ineceği vuruşu gösterir, "↶ Geri al" son taşımayı geri alır. Şarkı çalarken de olur; dikey parmak hareketi sayfayı kaydırmaya devam eder. Geri alma geçmişi artık şarkı değişince temizlenir.
- v99: sahne ekranında her akorun kendi türü (D7, D9, D13…) ve kendi basışı olur: akora dokun, karttan seç, yalnız o akor değişir. "Hepsine uygula" aynı addaki bütün akorlara verir, "↺ İlk hali" geri döndürür; seçim akor taşınınca onunla gider. "Caz" artık eklenen sesleri şarkının tonundan alır ve birbirine yakın basışlar seçer, elle seçilenlere dokunmaz; basışlar akorların altında yazar ve o tellerle duyulur.
- v100: "Şarkı ekle" bölümünde "🔎 AkorPro’da ara" (`js/sheetweb.js`): yalnız kullanıcı arayınca çalışır, seçilen tek şarkı ayrı kayıt olarak eklenir (aynı ad varsa sonuna "(AkorPro)" gelir), listedeki akorlara dokunmaz; link kutusu akorpro.com.tr sayfalarını da okur. Sahne ekranı önce iPad'e göre düzenlendi: alttaki akor kutuları küçüldü (sol üstte akor adı, altında şekil, numaralar kendi telinin altında; yazı ve sayaç yok, sıradaki mavi çerçeveli, son vuruşta yeşil), üst düğmeler dik iPad'de tek satır, şarkı satırları sıklaştı, uzun akor adları kutuya sığar; satır değişince önceki satırın son akoru artık sarı kalmaz.
- v101: Sahne ekranında akordeon kulpu: "▲ Gizle" üstteki düğmeleri kapatır, ince şeritte yalnız Başlat, şarkı adı ve "▼ Düğmeler" kalır (`S.chart.stFold`, son hâli hatırlanır). "Yalnızlığı Anla" (Kazım Koyuncu) Orijinal listesine eklendi.
- v102: Sahnede alttaki akor kutularının da kendi akordeon kulpu var: "▼ Gizle" / "▲ Akorlar" (yatay telefonda kutuların yanında ok). Üstteki "Akor" düğmesiyle aynı ayarı değiştirir (`S.chart.stFlow`).
- v103: Tam ekran düğmesi (⛶) kamera açıkken görüntüyü bütün ekrana yayar, düğmeler üstünde dolgun durur (`body.glass`; kayıttaki silik görünüm `body.faint`). Ayarlar → Eller → "Tam ekranda tuşlar" ile silik de yapılabilir (`S.fsFaint`). Sahneden çıkınca tam ekran sürer.
- v104: Tam ekranda düğmeler artık kayıttaki gibi saydam. "Tuşlar" kaydırıcısı (kamera ekranı kaplarken MUTE / DURDUR yanında ya da altında) saydamlığı ayarlar: solda silik, sağda dolgun; kayıtta da geçerli (`S.keyA`, 25 = eski silik görünüm, 96 ve üstü = dolgun). v103 ayar kutusu kaldırıldı.
- v105: Tam ekran (kamera açık) temiz açılır: yalnız MUTE, DURDUR, Kayıt, çıkış; alttaki "▲ Tuşlar" kulpu bütün düğmeleri açar (`S.fsOpen`). Silik görünümde çerçeveler ve yazılar da silik (`--kop`, `--kbd`). Telefon ve tablette tam ekranda diyez/bemol tuşları çizilmez ve çalınmaz.
- v106: "Caz" yalnız akorları değiştirir; davul, eşlik ritmi ve tempo aynı kalır (yürüyen bas ve swing kaldırıldı). Sahne ekranına "Triad" menüsü (`js/triads.js`): sade ya da lezzetli (aynı basın üstünde tondan başka bir triad, Am → C/A), tiz ya da orta üç telde, birbirine yakın basışlarla. Akor kartından her akorun triadı ayrı seçilir (`song.tri`, `own.tv`, `tshp`).
- v107: Arpejatör (`js/arp.js`): akor sayısı 1–16, her kartın altında kök ve tür menüsü (temel, caz, triad), bütün diziyi birden caz ya da triad yapma. Kullanıcının dizisi ayrı saklanır, şarkı açılınca silinmez. Notalar çalacakları anın akorundan seçilir, davulun ve şarkının ölçülerine kilitli. Sahne ekranında "🎹 Arpej" şeridi: şarkının akorlarıyla (şarkı başına açık/kapalı) ya da kendi dizinle altyapı.
- v108: Arpejatör: şarkıya özel ses ayarı (`song.arps`), kutularla kendi desenin (çal, vurgulu, sus), ölçü başında bas, piyano, naylon gitar ve çan sesleri (`js/tones.js`, hesapla üretilir) ya da kendi sesin, akor başına süre, isimli diziler (çalarken ölçü başında geçer), el yüksekliğiyle parlaklık ve hız, ölçü başında biten "⏫ Yükselt", gitardan bağımsız yankı ve reverb.
