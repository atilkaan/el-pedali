// The guide: "Ne yapmak istiyorsun?" (one page per goal, pictures + a button that opens the screen) and one short help page per screen (the small "?").
// f = [thumb, index, middle, ring, pinky] (true = extended)
const fingerX = [-34, -18, -2, 14, 30];
export function hand(f, o = {}) {
  const lens = [34, 52, 58, 52, 42];
  let s = `<svg viewBox="0 0 120 130" class="hw" aria-hidden="true"><rect x="-14" y="62" width="60" height="50" rx="16" transform="translate(44 0)" fill="#e9b98f" stroke="#7a4a22" stroke-width="2"/>`;
  for (let i = 1; i < 5; i++) {
    const x = 60 + fingerX[i] + 2, up = f[i], h = up ? lens[i] : 16;
    s += `<rect x="${x - 7}" y="${72 - h}" width="14" height="${h + 8}" rx="7" fill="#e9b98f" stroke="#7a4a22" stroke-width="2"/>`;
    if (!up) s += `<rect x="${x - 7}" y="58" width="14" height="14" rx="7" fill="#d9a67a" stroke="#7a4a22" stroke-width="2"/>`;
  }
  const tx = o.pinch ? 70 : 60 + fingerX[0] - (f[0] ? 14 : 0);
  s += f[0] ? (o.pinch ? `<path d="M30 100 L50 72 L66 38" stroke="#7a4a22" stroke-width="16" stroke-linecap="round" fill="none"/><path d="M30 100 L50 72 L66 38" stroke="#e9b98f" stroke-width="12" stroke-linecap="round" fill="none"/>` :
    `<path d="M36 98 L12 72" stroke="#7a4a22" stroke-width="16" stroke-linecap="round"/><path d="M36 98 L12 72" stroke="#e9b98f" stroke-width="12" stroke-linecap="round"/>`) :
    `<rect x="34" y="78" width="30" height="14" rx="7" fill="#d9a67a" stroke="#7a4a22" stroke-width="2"/>`;
  if (o.pinch) s += `<circle cx="66" cy="36" r="9" fill="none" stroke="#ff6b1a" stroke-width="3"/>`;
  return s + '</svg>';
}
// real photos for the poses we have; the rest fall back to the drawing
const PHOTOS = new Set(['11111', 'pinch', '01000', '01100', '01110', '01111', '00000', '10000']);
export const art = (f, o = {}) => { const k = o.pinch ? 'pinch' : f.map(x => +!!x).join(''); return PHOTOS.has(k) ? `<img class="hp" src="img/hand-${k}.jpg" alt="" loading="lazy">` : hand(f, o); };

const P = { palm: [1, 1, 1, 1, 1], fist: [0, 0, 0, 0, 0], 1: [0, 1, 0, 0, 0], 2: [0, 1, 1, 0, 0], 3: [0, 1, 1, 1, 0], 4: [0, 1, 1, 1, 1], thumb: [1, 0, 0, 0, 0] };
const H = k => k === 'pinch' ? art([1, 1, 0, 0, 0].map(Boolean), { pinch: 1 }) : art(P[k].map(Boolean));
// small pictures made of the same shapes as the real buttons
const b = (t, c = '') => `<span class="mb ${c}">${t}</span>`, row = (...x) => `<div class="mr">${x.join('')}</div>`;
const song = (t, star, c = '') => `<div class="ms ${c}"><b>${t}</b><i>${star ? '★' : '☆'}</i></div>`;

const lips = (w, h, t) => `<svg viewBox="0 0 90 74" width="78" height="64" aria-hidden="true"><ellipse cx="45" cy="28" rx="${w + 8}" ry="${h + 8}" fill="#c65b6a"/><ellipse cx="45" cy="28" rx="${w}" ry="${h}" fill="#2a0d0d"/><text x="45" y="70" text-anchor="middle" fill="#ff9ec8" font-size="18" font-weight="800">${t}</text></svg>`;
// goal: [icon, title, line under it, steps [picture, title, text], [screen, element to point at, button text, class]]
const GOALS = {
  fx: ['🎸', 'Gitara efekt ver', 'Elin ekspresyon pedalı olur', [
    [row(b('Başlat', 'or')) + row(b('Giriş: ses kartı ▾')), 'Gitarını bağla', '<b>Başlat</b>’a bas, kameraya ve sese izin ver. Gitarını <b>Ayarlar → Ses · MIDI</b>’deki <b>Giriş</b> listesinden seç. Kulaklık tak.'],
    [row(b('1 · Temiz'), b('2 · Crunch', 'or'), b('3 · Lead')), 'Bir preset seç', 'Presete dokun ya da sol elinle 1, 2 veya 3 parmak göster.'],
    [H('palm') + '<big>↕</big>', 'Sağ elini oynat', 'Sağ elini yukarı kaldır ve indir: seçili pedalın değeri elinle değişir.'],
    [H('fist'), 'Yumrukla aç, kapat', 'Sol elini yumruk yap: efekt açılır, bir daha yap: kapanır.'],
  ], ['pedals', '#presets', 'Pedallar ekranını aç']],
  song: ['🎼', 'Şarkı çal', 'Akorlar ve sözler kayar, davul eşlik eder', [
    [song('Şarkı 1', 0) + song('Şarkı 2', 0, 'cur'), 'Şarkını seç', 'Açık yeşil <b>Şarkı seç</b> kutusuna dokun, şarkıyı bul. Yoksa listenin altındaki <b>＋ Şarkı ekle</b>’de <b>🔎 AkorPro’da ara</b>’ya bas ya da akor sayfasının linkini yapıştır.'],
    [row(b('−'), b('Am', 'ye'), b('+')) + row(b('Kapo 2 ▾')), 'Tonunu ayarla', '− ve + ile sesine uydur. Kapo takıyorsan perdesini seç, akor şekilleri ona göre yazılır.'],
    [row(b('▶ Başlat', 'gr')), 'Başlat', 'Davul ve akorlar çalar, sayfa kendiliğinden kayar. Durdurmak için <b>DURDUR</b> ya da klavyede <b>Boşluk</b>.'],
    [row(b('🎭 SAHNE EKRANI', 'ye')), 'Sahneye çık', 'Akorlar ve sözler tam ekran görünür. Akora dokun: şekli açılır, sesi duyulur. Üstteki satırdan türünü (D7 → D9), alttakinden basışını seç: yalnız o akor değişir, <b>Hepsine uygula</b> aynı addaki bütün akorları değiştirir. Akoru tutup sağa sola ya da başka satıra sürükle: yeri değişir, yanlışsa <b>↶ Geri al</b>. Kartı da kenara sürükleyebilirsin. Sağ üstteki hoparlör bütün sesi kapatır, bir daha dokununca açar. <b>🎷 Caz</b> şarkıyı tek dokunuşla tona uyan caz akorlarına çevirir ve birbirine yakın basışlar seçer, bir daha dokununca aslına döner. Ritim ve tempo değişmez. <b>△ Triad</b> menüsü akorları üç telli küçük basışlara çevirir: <b>Sade</b> akorun kendisidir, <b>Lezzetli</b> aynı basın üstüne başka bir triad koyar (Am yerine C/A: sen C basarsın, bası eşlik A çalar).'],
    [row(b('▲ Gizle')) + row(b('▼ Düğmeler')), 'Yalnız söz ve akorlar', 'Sahne ekranında düğmelerin altındaki <b>▲ Gizle</b>’ye dokun: üstteki düğmeler kapanır, sayfaya daha çok satır sığar. Başlat düğmesi ve şarkı adı kalır. <b>▼ Düğmeler</b> hepsini geri açar. Alttaki akor kutularının da kendi <b>▼ Gizle</b> kulpu var, <b>▲ Akorlar</b> onları geri getirir.'],
    [row(b('▲ 🎹 Arpej')) + row(b('▶ Şarkıyla çal', 'gr')), 'Arpejle altyapı', 'Sahne ekranının altındaki <b>🎹 Arpej</b> kulpuna dokun. <b>Şarkının akorları</b>: Başlat’a basınca şarkıyla birlikte, onun akorlarını çalar ve o şarkıda açık kalır. <b>Kendi dizim</b>: Solo ekranında kurduğun akorlar şarkı çalmadan da döner. Ses ayarları her şarkı için ayrı saklanır.'],
    [row(b('⏫ Yükselt')) + row(b('Kıta', 'on') + b('Nakarat')), 'Nakarata yükseliş', '<b>⏫ Yükselt</b>: arpej açılıp hızlanır, ölçü başında nakarata düşer. Tekrar dokununca vazgeçer. <b>💾 Dizimi kaydet</b> ile adlandırdığın dizilere tek dokunuşla geçersin; çalarken geçiş ölçü başını bekler.'],
    [row(b('🎼 Solo ekle', 'ye'), b('▶ Dinle', 'gr')), 'Solonu hatırla', 'Sahne ekranında şarkı adının yanındaki <b>Solo ekle</b>’ye bas, solonun tabını yapıştır: notalar gitar sapına da gelir. Ya da sapa dokunarak yaz. Notaya dokun: seçilir. Sürükle: kayar. Çift dokun: silinir. Kaydedince <b>🎼 Solo</b> onu altta açar, kapatır.'],
  ], ['chart', '#chListBox', 'Akorlar ekranını aç']],
  kara: ['🎤', 'Karaoke yap', 'Müzik çalar, sözler satır satır akar', [
    [song('Şarkı 1', 0, 'cur') + song('Şarkı 2', 0), 'Şarkını seç', '<b>Karaoke şarkıları</b>na dokun, şarkıyı seç.'],
    [row(b('🎵 Mp3'), b('🎹 MIDI'), b('▶ YouTube', 'or')), 'Müziği seç', 'YouTube kaydı hazır gelir. Kendi mp3 ya da MIDI dosyanı da yükleyebilirsin.'],
    [row(b('🎤 Karaoke ekranını aç', 'ye')), 'Söyle', 'Sözler tam ekranda akar. 🎸 düğmesi akorları gösterir, A− ve A+ yazıyı küçültür, büyütür.'],
    [row(b('👆 Sözü yakala', 'ye')) + row(b('−1'), b('−0,5'), b('+0,5'), b('+1')), 'Sözler kayıyorsa', '<b>Sözü yakala</b>’ya bas, o an söylenen satıra dokun. Küçük farkları − ve + düğmeleriyle kapat. Ayar kaydedilir.'],
  ], ['kara', '#krListBox', 'Karaoke ekranını aç']],
  solo: ['✋', 'Elinle solo çal', 'Havada elini gezdir, nota çalsın', [
    [row(b('Am', 'or'), b('F'), b('C'), b('G')), 'Akorları yaz', '<b>Başlat</b>’a basıp kamerayı aç. Solo ekranına akorları yaz: <b>Am F C G</b>. Bir şarkı seçiliyse akorları oradan gelir.'],
    [row(b('🎛 Performans modu', 'ye')), 'İki eli ayarla', '<b>Performans modu</b>na dokun: sol elin akoru seçer, sağ elin notayı çalar.'],
    [H('1') + H('2'), 'Sol el: akor', '1, 2, 3 ya da 4 parmak göster: o sıradaki akor çalar. Açık el oktavı yükseltir.'],
    [H('thumb') + '<big>↔</big>' + H('fist'), 'Sağ el: nota', 'Elini sağa sola gezdir. Başparmağın açıkken notalar tek tek, yumrukta kayarak çalar.'],
  ], ['solo', '#perfModeS', 'Solo ekranını aç']],
  talk: ['👄', 'Gitarı ağzınla konuştur', 'Talk Box: ses ağzının şeklini alır', [
    [row(b('+ Pedal ekle')) + row(b('👄 Talk Box', 'or')), 'Pedalı ekle', 'Efekt ekranında <b>+ Pedal ekle</b>’den <b>Talk Box</b>’ı seç.'],
    [row(b('📷 Başlat', 'or')), 'Kamerayı aç', 'Yüzün kameraya baksın, ışık önden gelsin. Dudakların pembe çizgiyle görünür.'],
    [row(b('Giriş: Mikrofon / gitar')), 'Gitarını bağla', '<b>Ayarlar → Ses · MIDI</b>’de girişi seç, kulaklık tak. Uzun tutulan notalar en iyi konuşur.'],
    [`<div class="mr">${lips(17, 17, 'A')}${lips(9, 11, 'O')}${lips(24, 6, 'İ')}</div>`, 'Çal ve ağzını oynat', 'Ses çıkarmana gerek yok. Ağzını aç: A. Büz: O, U. Gülümse: E, İ. Kapatınca ses de kısılır.'],
  ], ['pedals', '#addPedal', '+ Pedal ekle']],
  violin: ['🎻', 'Parmağınla keman çal', 'Dokunma yüzeyi, MIDI klavye ya da ağzın', [
    [row(b('Çal', 'or')) + row(b('🎻 Dokunuş', 'or')) + row(b('▶ Sesi aç', 'gr')), 'Dokunuş ekranını aç', '<b>▶ Sesi aç</b>’a bir kez dokun. Sahnede <b>⛶ TAM EKRAN ÇAL</b> yüzeyi bütün ekrana yayar.'],
    [row(b('🎹 Tuşlar', 'or')) + '<big>↕ ↔</big>', 'Tuşa bas, öbür elinle şekil ver', 'Yüzeyde yukarı aşağı: ses yüksekliği. Sağa sola: perde kayar. Üst şerit flajöle, ikinci parmak col legno.'],
    [row(b('🎼 Şarkının akoru', 'or')) + row(b('▶ Şarkıyı başlat', 'gr')), 'Yaylılar akoru çalsın', 'Parmağın yüzeye değdiği sürece çello, viyola ve iki keman şarkının o anki akorunu çalar.'],
    [`<div class="mr">${lips(9, 3, 'sus')}${lips(17, 15, 'çal')}</div>`, 'İki elin gitardaysa ağzını kullan', '<b>👄 Ağzınla çal</b> kutusunu işaretle, kamera açılsın. Ağzını aralayınca yaylılar girer, açtıkça büyür. Şarkı çalarken sahne ekranında da çalışır.'],
    [row(b('🎹 MIDI klavyeyi bağla')), 'MIDI klavyeni tak', 'Android’de USB-C çevirici ve Chrome yeter. iPad’de Safari MIDI vermez: sayfayı <b>MIDIWeb Browser</b> uygulamasında aç.'],
    [row(b('B Wah + delay', 'or')), 'Pedalları da oynat', '<b>B</b> bankası yüzeyi gitarının pedalına çevirir: sağa sola wah, yukarı aşağı delay. <b>A</b> kemana döner.'],
  ], ['dokun', '#dkPad', 'Dokunuş ekranını aç']],
  rec: ['🎬', 'Videonu çek ve paylaş', 'Gitarın, şarkın ve efektlerin tek videoda', [
    [row(b('⛶ Ekran')), 'Kamerayı bütün ekrana yay', 'Kamera açıkken sağ üstteki <b>Ekran</b>’a dokun: görüntün bütün ekranı kaplar, yalnız MUTE, DURDUR, Kayıt ve çıkış kalır. Alttaki <b>▲ Tuşlar</b> bütün düğmeleri açar, <b>▼ Gizle</b> kapatır. Telefon ve tablette diyez/bemol tuşları tam ekranda görünmez. Yeniden dokun: eski hâline döner. Sol üstteki <b>Tuşlar</b> kaydırıcısı: sola çek, düğmeler silikleşir, kamera öne çıkar; sağa çek, dolgunlaşır. Kayıtta da geçerli.'],
    [row(b('● Kayıt', 'rd')), 'Kayıt düğmesine dokun', 'Kameranın sağ üstünde. Karaoke ekranında sol üstteki <b>Kayıt</b> da aynı işi yapar. Sahne ekranını çekeceksen önce kaydı başlat, sonra sahne ekranını aç.'],
    [row(b('▯ Dikey', 'or'), b('▭ Yatay')) + row(b('3 sn', 'or'), b('10 sn')), 'Biçimi ve süreyi seç', 'Reels için dikey. Geri sayım, gitarını eline almana zaman tanır.'],
    [row(b('■ 0:42', 'rd')), 'Çal, sonra bitir', 'Aynı düğmeye bir daha dokun. Bitince bütün ses kapanır.'],
    [row(b('Paylaş', 'ye')) + row(b('⬇ İndir')), 'Paylaş', 'Video <b>Kayıtlarım</b>’da da saklanır, sonra yine açabilirsin.'],
  ], ['pedals', '#btnRec', 'Kayıt düğmesi']],
  list: ['📋', 'Program listesi hazırla', 'Her sahne için ayrı şarkı listesi', [
    [song('Şarkı 1', 1) + song('Şarkı 2', 1), 'Yıldızla', 'Şarkı listesinde çalacaklarının ☆ işaretine dokun.'],
    [row(b('★ 12 şarkı seçtin')) + row(b('Listeye aktar →', 'ye')), 'Listeye aktar', 'Üstte çıkan sarı çubukta <b>Listeye aktar</b>’a dokun, <b>＋ Yeni liste</b>yi seçip adını yaz.'],
    [row(b('⇅ Sırala')) + row(b('☰'), b('▲'), b('▼')), 'Sırala', 'Sahne ekranında <b>Şarkılar</b>’ı aç, listeni seç, <b>⇅ Sırala</b>’ya dokun. Şarkıyı ☰ işaretinden tut, çalacağın yere sürükle. <b>Listelerim</b>’de de aynısı var.'],
    [row(b('Bu listeyi kullan', 'ye')), 'Sahnede kullan', '<b>Bu listeyi kullan</b>’a dokun. Akorlar, Orijinal ve sahne ekranı yalnız o şarkıları gösterir.'],
  ], ['chart', '', '📋 Listelerim’i aç', 'setopen']],
};
const pose = (k, t, d) => `<div class="hc"><div class="hg">${H(k)}</div><b>${t}</b><span>${d}</span></div>`;
const li = a => `<ul class="hl">${a.map(([t, d]) => `<li><b>${t}</b> ${d}</li>`).join('')}</ul>`;

// one page per screen: what the buttons of that screen do
const SCREENS = {
  pedals: ['Pedallar', () => li([['Preset', 'Dokununca kayıtlı pedal düzeni gelir. Değiştirdiğin düzeni saklamak için <b>Kaydet</b>’e dokun.'], ['AÇIK / KAPALI', 'Pedalı devreye alır ya da çıkarır. ↑ ↓ sırasını değiştirir, ✕ siler.'], ['👄 Talk Box', 'Gitarın sesi ağzının şeklini alır. Kamera açıkken ağzını aç, büz, gülümse. Başka bir pedalı da ağzınla oynatabilirsin: ✋ satırından <b>Ağız</b>’ı seç.'], ['✋ satırı', 'Bu pedalı elinin ya da ağzının hangi hareketi oynatacak ve hangi ayarını değiştirecek, onu seçersin. <b>ters</b> yönünü çevirir.'], ['Tümü açık', 'Bütün efektleri tek dokunuşla susturur, yalın gitar kalır.']]) + `<div class="hgrid">${pose('fist', 'Sol yumruk', 'Efekti aç / kapat')}${pose('1', '1, 2, 3 parmak', 'Preset 1, 2, 3')}</div>`],
  chart: ['Akorlar', () => li([['Satıra dokun', 'Şarkı oradan devam eder.'], ['Akora dokun', 'O akor çalar. Altında başka çeşitleri (Em7, Emadd9…) çıkar, birini seçersen şarkıda o kalır.'], ['Akor şekli ◀ ▶', 'Akorun gitardaki başka basışlarını gösterir. Seçtiğin basış şarkıda kalır: akor düğmesi ve eşlik de o tellerin sesiyle çalar.'], ['Ton ve kapo', '− ve + yarım ses kaydırır. Kapo seçince ekrandaki akor şekilleri kapoya göre değişir, ses değişmez.'], ['⚙ Şarkı ayarları', 'Sayfanın altında: tempo, davul, akor eşliği, yazı boyu ve elle çalma.'], ['Satır başına ölçü', 'Sayfanın kayma hızı bununla ve BPM ile belirlenir.'], ['Akor hizası', 'Akorlar bu ızgaraya oturur: sürüklerken yapışır, çalarken tam orada değişir.'], ['Akorları düzenle', 'Akoru sürükleyip yerini değiştir, çift dokunup adını yaz.'], ['Şarkı ekle', 'Akor sayfasının linkini yapıştır: ad, ton, akor ve sözler alınır. Bunun için yalnız link, herkese açık bir ara servise gönderilir. Şarkıların bu cihazda durur.'], ['İçe aktar', 'Aynı adlı şarkılar atlanır, var olan silinmez.'], ['Klavye', 'Boşluk başlatır ve durdurur, 1–9 o numaralı akoru çalar.']])],
  orig: ['Orijinal', () => li([['▶ Çal', 'Şarkının orijinal kaydını çalar. ⏮ ⏭ listedeki önceki ve sonraki şarkıya geçer.'], ['Kendi mp3’ünü yükle', 'Dosyan bu cihazda saklanır ve YouTube yerine o çalar.'], ['Pencere düğmesi', 'YouTube penceresini açar, kapatır. YouTube şarkısı pencere açıkken çalar.'], ['Linki değiştir', 'Yanlış kayıt geliyorsa kendi YouTube linkini yapıştır.']])],
  kara: ['Karaoke', () => li([['KARAOKE düğmesi', 'Karaoke ekranında YouTube videosunu kapatır, sözler büyür. Kapanınca kayıt durur; yeniden dokununca açılır ve çalar.'], ['Pencere düğmesi', 'Şarkı adının yanında durur, YouTube linkini değiştirme alanını açar.'], ['Mp3 / MIDI yükle', 'Kendi dosyası olan şarkıda video çıkmaz, yerinde KARAOKE kartı durur. Birkaç dosyayı birden seçebilirsin, şarkılar adından bulunur.'], ['Klasörümü ekle', 'Seçtiğin klasördeki bütün mp3’leri ekler. Listendeki şarkıların dosyaları o şarkılara bağlanır, ötekiler kendi adıyla karaoke listesine girer. Zaten ekli olanlar atlanır.'], ['Şarkıların akorunu ve sözünü ekle', 'Akorları mp3’ün kendisinden bulur, sözleri internetten alır ve şarkıyı akorlu olarak şarkı listene koyar. Arka planda sürer, müzik çalarken bekler. Bulunan akorlar tahmindir, yanlış olanı Akorlar ekranında <b>Akorları düzenle</b> ile değiştirebilirsin.'], ['Sözü yakala', 'Karaoke ekranında çalarken dokun, o an söylenen satırı seç: sözler oraya atlar. Farklı intro ya da klip sürümü için en hızlı yol budur.'], ['Buradan sonrası / Bütün şarkı', 'Yalnız ara uzunsa <b>buradan sonrası</b>, baştan beri kayıksa <b>bütün şarkı</b> kaysın.'], ['−1 … +1', 'Sözleri 0,1, 0,5 ya da 1 saniye erkene veya geçe alır (telefonda önce ⏱ Zaman). Basılı tutarsan devam eder.'], ['Sözleri eşle', 'Satır satır tam ayar. Çalarken her satır başladığında büyük düğmeye dokun; hepsine dokunman gerekmez.'], ['Sözleri düzenle', 'Akorları sözün üst satırına yaz. Zamanlı söz (LRC) yapıştırırsan eşleme hazır gelir.']])],
  solo: ['Solo', () => li([['Sağ elini gezdir', 'Sağa sola: nota. Yukarı: parlaklık. Yana yatırınca: vibrato.'], ['♯♭', 'Açıksa elin sarı çizginin üstündeyken aradaki diyez ve bemoller çalar.'], ['Akora dokun', 'Tutar, tekrar dokununca durur.'], ['Klavye', 'A S D F G H J K L notaları çalar. Nota şeridine dokunarak da çalabilirsin.'], ['🎹 Arpejatör', '<b>▶ Arpeji çal</b> akorları tek tek notalara böler. Akor sayısını − + ile seç, her kartın altından akorun kökünü ve türünü (temel, caz, triad) değiştir. En alttaki menü akorun kaç ölçü süreceği. <b>Hepsinin tarzı</b> bütün diziyi birden caz ya da triad yapar. Şarkının akorları değişmez.'], ['✏️ Kendi desenim', 'Kutulara dokun: çal, vurgulu, sus.'], ['💾 Dizimi kaydet', 'Akorları, süreleri ve sesi bir isimle saklar. İsme dokununca o dizi gelir.'], ['⏫ Yükselt', 'Arpej birkaç ölçüde açılıp hızlanır, ölçü başında düşer.'], ['Daha fazla', 'Elini kaldırınca parlasın ya da hızlansın, kendi sesini yükle, swing.'], ['Gelişmiş', 'Ton, oktav aralığı ve ses uzunluğu burada.']]) + `<div class="hgrid">${pose('thumb', 'Başparmak açık', 'Notalar tek tek')}${pose('fist', 'Yumruk', 'Notalar arasında kayarak')}${pose('pinch', 'Çimdik', 'Nota çalar, açınca biter')}</div>`],
  perf: ['Performans modu', () => `<p>Tek dokunuşla iki elini ayırır: <b>sol el akoru seçer, sağ el çalar</b>.</p><div class="hgrid">${pose('1', 'Sol: 1, 2, 3, 4 parmak', 'O sıradaki akor')}${pose('palm', 'Sol: açık el', 'Oktavı yükseltir, geri alır')}${pose('thumb', 'Sağ: başparmak açık', 'Notalar tek tek')}${pose('fist', 'Sağ: yumruk', 'Kayarak')}</div>` + li([['Boşluk', 'Şarkıyı, davulu ve akorları birlikte başlatır, durdurur.'], ['Ellerin yeri', 'Yan yana dursun, birbirinin önüne geçmesin.'], ['Değiştirmek için', 'Solo ve Şarkı hareketlerini yeniden yazar. <b>Ayarlar → Eller</b>’den tek tek değiştirebilirsin.']])],
  pad: ['Pad', () => li([['Ses koy', 'Pad’e dokunup seç, <b>Ses dosyası</b>ndan yükle ya da dosyayı pad’in üstüne sürükle.'], ['Hizala', 'Pad, davulun ya da BPM’in vuruşuna denk gelince çalar.'], ['Döngü uzunluğu', 'Çizgideki beyaz çubuk döngünün neresinde olduğunu gösterir.'], ['Klavye', 'Q W E R / A S D F']]) + `<div class="hgrid">${pose('pinch', 'Çimdik', 'Kamerada pad’in üstünde parmaklarını birleştir: çalar')}</div>`],
  looper: ['Looper', () => li([['● Kayıt', 'Bas, çal, tekrar bas: döngü başlar. Bir daha basınca üstüne yeni katman kaydeder.'], ['Katmanlar', 'Her katmanın sesini ayrı kıs, sustur ya da sil.'], ['Davulla birlikte', 'Davul çalıyorsa döngü uzunluğu vuruşa oturur.'], ['Elinle başlat', '<b>Ayarlar → Eller</b>’den Looper’a bir hareket seç.']])],
  drums: ['Davul', () => li([['Ritim', 'Bir tarza dokun, <b>▶ Davul</b> ile başlat.'], ['Tap', 'Tempoya göre birkaç kez dokun, BPM kendisi bulunur.'], ['Delay', 'Delay pedalında <b>Tempo</b>yu seçersen yankılar bu tempoya oturur.']])],
  dokun: ['Dokunuş', () => li([['Tuşlar', 'Notayı ekrandaki tuşlardan, MIDI klavyeden ya da bilgisayarda A W S E D F harflerinden basarsın. Parmağın yüzeyde sese şekil verir.'], ['Şarkının akoru', 'Parmağın değdiği sürece dört yaylı akoru çalar. Şarkı çalmıyorsa alttaki akorlardan birine dokun. Bu dizi Solo ekranındakiyle aynıdır.'], ['Tek parmak', 'Sağa sola nota, yukarı aşağı ses yüksekliği. Yanlış nota çıkmaz: notalar akora ve seçtiğin gama uyar.'], ['A ve B', 'İki hazır düzen. Birine keman, öbürüne pedal koy, sahnede tek dokunuşla geç. Düzeni <b>Parmağın neyi oynatsın</b> bölümünden seç.'], ['Tut', 'Bastığın nota sen kapatana kadar sürer, elin boş kalır.'], ['👄 Ağzınla çal', 'Kamera açıkken ağzını aralayınca yaylılar girer. Konuşurken kendiliğinden giriyorsa <b>Ne kadar açınca başlasın</b>’ı sağa çek.'], ['🎹 MIDI klavye', 'Mod tekerleği vibrato, pitch tekerleği perde, sustain pedalı notayı tutar, CC11 pedalı ses yüksekliği. Klavye bütün ekranlarda çalar.'], ['SWAM', '<b>MIDI olarak da gönder</b>’i işaretle: notalar ve parmak hareketlerin bilgisayardaki SWAM’a gider. Orada pitch bend aralığını ±2 yap.'], ['Dört bölge', 'Her bölgenin yeri, sağa sola ve yukarı aşağı ne yapacağı, eğrisi ve parmak kalkınca ne olacağı ayrı ayarlanır.']])],
  tuner: ['Akort', () => li([['Nasıl?', '<b>Ayarlar → Ses · MIDI</b>’de girişi <b>Mikrofon / gitar</b> yap, tek tel çal.'], ['İbre', 'Solda ise tel pes, sağda ise tiz. Ortada ve yeşilse tamam.']])],
  hands: ['Eller', () => li([['Hareket seç', 'Bir işlevin yanındaki düğmeye dokun, hangi el hareketinin yapacağını seç.'], ['⚠', 'Aynı ekranda iki işe aynı hareket verilirse çıkar, birini değiştirince kalkar.'], ['Kalibre et', '3 saniye boyunca elini uçtan uca gezdir. Değer uçlara ulaşmıyorsa yap.'], ['Yumuşatma', 'Değer titriyorsa artır.'], ['El algılanmıyorsa', 'Işığı artır, avucun kameraya baksın, 40–70 cm uzakta dur, hareketi yarım saniye tut.']]) + `<div class="hgrid">${pose('fist', 'Yumruk', 'Efekt aç / kapat')}${pose('1', '1 parmak', 'Preset 1, Solo’da 1. akor')}${pose('2', '2 parmak', 'Preset 2, Solo’da 2. akor')}${pose('3', '3 parmak', 'Preset 3, Solo’da 3. akor')}${pose('4', '4 parmak', 'Solo’da 4. akor')}${pose('palm', 'Açık el', 'Boş, istersen bir iş ver')}</div>`],
  io: ['Ses · MIDI', () => li([['Giriş', 'Ses kartı (iRig HD, Focusrite…) takılınca listede çıkar. Telefonun mikrofonundan daha temiz ve daha az gecikmeli.'], ['Kulaklık tak', 'Hoparlörde ses mikrofona geri döner ve öter.'], ['Gecikme modu', 'Çıtırtı duyarsan <b>Dengeli</b>’yi seç.'], ['MIDI', 'Pedalboard’ı USB ile bağla. Yumruk CC 80, presetler Program Change 1–3, looper CC 81 gönderir.'], ['Kendi sesin', 'Tek notalı ya da pad bir ses yükle, akorların <b>Ses</b> listesinde 📁 ile çıkar. Dosya adında nota yazıyorsa (WarmPad_C3) kök notası bilinir.']])],
};
const TIPS = `<div class="htips"><p>${b('Yeşil', 'gr')} çalar, ${b('Şarkı seç', 'so')} açık yeşil kutuda şarkını seçersin, ${b('sarı', 'ye')} bir ekran açar, ${b('turuncu', 'or')} şu an seçili olandır. Sağında ok olan satırlar dokununca açılır.</p><p><b>DURDUR</b> ya da <b>Esc</b> çalan her şeyi durdurur, <b>MUTE</b> sesi keser. Yanındaki <b>AÇ / KAPAT</b> yalnız kamerayı açıp kapatır, ses sürer.</p><p>Elin algılanmıyorsa ışığı artır, avucun kameraya baksın, 40–70 cm uzakta dur.</p></div>`;

export function initHowto({ $ }) {
  const dlg = $('howDlg'), body = $('howBody'), ttl = dlg.querySelector('h2');
  const page = (t, html, back = true) => { ttl.innerHTML = back ? `<button class="hback" data-guide="home" aria-label="Kılavuza dön">‹</button><span>${t}</span>` : `<span>${t}</span>`; body.innerHTML = html; dlg.scrollTop = 0; };
  const home = () => page('Ne yapmak istiyorsun?', `<div class="hgoals">${Object.entries(GOALS).map(([k, [ic, t, d]]) => `<button data-guide="${k}"><i>${ic}</i><span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>${TIPS}`, false);
  function goal(k) {
    const [ic, t, , steps, [go, at, txt, cls = '']] = GOALS[k];
    page(`${ic} ${t}`, `<ol class="hsteps">${steps.map(([pic, h, d], i) => `<li><div class="hpic" aria-hidden="true">${pic}</div><div><b><em>${i + 1}</em>${h}</b><p>${d}</p></div></li>`).join('')}</ol><button class="hgo ${cls}" data-go="${go}" data-at="${at}">${cls ? txt : 'Beni oraya götür: ' + txt}</button>`);
  }
  const screen = k => { const [t, f] = SCREENS[k] || SCREENS.pedals; page(t, f() + '<button class="hall" data-guide="home">📖 Bütün kılavuz: Ne yapmak istiyorsun?</button>', false); };
  const show = () => { if (!dlg.open) try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); } dlg.scrollTop = 0; };
  const close = () => { dlg.close?.(); dlg.removeAttribute('open'); seen(); };
  const seen = () => { try { localStorage.setItem('elpedali-how', '1'); } catch {} };
  document.addEventListener('click', e => { const h = e.target.closest?.('[data-help]'); if (h) { e.preventDefault(); screen(h.dataset.help); show(); } });
  dlg.addEventListener('click', e => {
    const g = e.target.closest('[data-guide]'); if (g) { g.dataset.guide === 'home' ? home() : goal(g.dataset.guide); return; }
    const go = e.target.closest('[data-go]'); if (!go) return; const at = go.dataset.at; close(); // the tab itself is opened by the [data-go] handler
    if (at) setTimeout(() => { const el = document.querySelector(at); if (!el) return; document.querySelectorAll('.hshow').forEach(x => x.classList.remove('hshow')); el.scrollIntoView({ block: 'center' }); el.classList.add('hshow'); setTimeout(() => el.classList.remove('hshow'), 3200); }, 60);
  });
  dlg.addEventListener('close', seen);
  $('btnHow').onclick = $('btnHowStart').onclick = () => { home(); show(); };
  $('howClose').onclick = close;
  try { if (!localStorage.getItem('elpedali-how')) setTimeout(() => { home(); show(); }, 400); } catch {}
}
