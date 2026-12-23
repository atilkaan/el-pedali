// Visual "how to use" guide: stylised hand drawings + short explanations.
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
const T = [true], F = [false];
const POSES = [
  ['✊', 'Yumruk', [0, 0, 0, 0, 0], 'Sol el: efekti aç/kapat (varsayılan).'],
  ['✋', 'Açık el', [1, 1, 1, 1, 1], 'Varsayılan olarak hiçbir işlev yok; istersen Eller sekmesinden bir işleve ata.'],
  ['☝️', '1 parmak', [0, 1, 0, 0, 0], 'Preset 1 · Solo: 1. akor çalmaya başlar (yumruğa kadar sürer)'],
  ['✌️', '2 parmak', [0, 1, 1, 0, 0], 'Preset 2 · Solo: 2. akor'],
  ['🤟', '3 parmak', [0, 1, 1, 1, 0], 'Preset 3 · Solo: 3. akor'],
  ['🖐', '4 parmak (başparmak içeride)', [0, 1, 1, 1, 1], 'Looper kayıt/oynat · Solo: 4. akor'],
  ['🤏', 'Çimdik', [1, 1, 0, 0, 0], 'Sağ el: nota çal / pad vur (başparmak + işaret parmağı birleşir). Açılınca nota biter.', { pinch: 1 }],
  ['👍', 'Başparmak açık', [1, 0, 0, 0, 0], 'Solo ayarı "başparmak": havadayken ara seslere kaymadan tek tek notalar.'],
];
// real photos for the poses we have; the rest fall back to the drawing
const PHOTOS = new Set(['11111', 'pinch', '01000', '01100', '01110', '01111', '00000', '10000']);
export const art = (f, o = {}) => { const k = o.pinch ? 'pinch' : f.map(x => +!!x).join(''); return PHOTOS.has(k) ? `<img class="hp" src="img/hand-${k}.jpg" alt="" loading="lazy">` : hand(f, o); };
export function initHowto({ $ }) {
  const dlg = $('howDlg'), body = $('howBody');
  const card = (ic, t, f, d, o) => `<div class="hc"><div class="hg">${art(f.map(Boolean), o)}</div><b>${ic} ${t}</b><span>${d}</span></div>`;
  const moves = [
    ['↔', 'Sağa-sola', 'Sağ el (pedal eli): pedalın değeri. Solo’da nota seçimi.'],
    ['↕', 'Yukarı-aşağı', 'Parlaklık / ikinci parametre.'],
    ['⟳', 'Eli yana yatır', 'Solo’da vibrato.'],
  ];
  body.innerHTML = `
  <h3>1 · Başlarken</h3>
  <ol><li><b>Başlat</b>’a bas, kamera ve ses iznini ver. Görüntü cihazından çıkmaz.</li>
  <li>Elini kameradan ~40-70 cm uzakta, avuç içi kameraya, ışıklı bir yerde tut.</li>
  <li>Bilgisayarda ses kaynağı olarak gitar arayüzünü / mikrofonu seç (<i>Ses·MIDI</i> sekmesi). Başlangıçta ses kapalı gelir; kırmızı <b>MUTE</b> her şeyi susturur.</li>
  <li>Sağ el = <b>pedal eli</b> (hareketle efekt). Sol el = <b>hareket eli</b> (aşağıdaki pozlar). Hangisi olduğunu <i>Eller</i> sekmesinden değiştirebilirsin.</li></ol>
  <h3>2 · El pozları</h3><div class="hgrid">${POSES.map(p => card(...p)).join('')}</div>
  <h3>3 · Hareketler</h3><div class="hmv">${moves.map(m => `<div><big>${m[0]}</big><b>${m[1]}</b><span>${m[2]}</span></div>`).join('')}</div>
  <h3>4 · Sekmeler ne işe yarar?</h3>
  <ul><li><b>Pedallar</b>: gitar efektleri; sağ elinle kontrol.</li>
  <li><b>Şarkı</b>: akor sayfası; Başlat ile akorlar çalar (istersen el hareketi atayabilirsin). Akorun yanındaki varyantlardan (Em7, Emadd9…) seçersin.</li>
  <li><b>Solo</b>: sağ elinle havada nota çalarsın; gam ve akor seçilir.</li>
  <li><b>Pad · Looper · Davul · Akort</b>: örnek pedleri, katmanlı döngü, davul makinesi, akort aleti.</li></ul>
  <h3>5 · El hareketlerini ayarla</h3><p>Her işlevin yanında “✋ El hareketi atamaları” düğmeleri (ve <b>Eller</b> sekmesinde tam liste) var. Düğmeye dokun, hangi hareketi kullanacağını seç. Çakışma olursa ⚠ uyarısı çıkar ve başka bir hareket seçene kadar kalmaz.</p>
  <h3>6 · Kurtarıcılar</h3>
  <ul><li><b>Esc</b> ya da PANİK düğmesi: her şeyi durdurur.</li><li>Sol üstteki kırmızı <b>MUTE</b>: çıkışı anında keser.</li><li>Sağ üstteki ⛶: tam ekran.</li></ul>
  <p class="small">Not: el takibi kamera ve ışığa bağlıdır; yumruk/açık el için pozu yarım saniye sabit tut.</p>`;
  const perf = `
  <p>Tek tuşla ("🎛 Performans modu") iki eli ayrı işlere böler: <b>sol el yönetir, sağ el çalar</b>.</p>
  <h3>Sol el: akor seç + oktav</h3>
  <div class="hgrid">${[
    ['☝️', '1 parmak', [0, 1, 0, 0, 0], 'Solo: 1. akor çalıp tutar'], ['✌️', '2 parmak', [0, 1, 1, 0, 0], 'Solo: 2. akor'],
    ['🤟', '3 parmak', [0, 1, 1, 1, 0], 'Solo: 3. akor'], ['🖐', '4 parmak', [0, 1, 1, 1, 1], 'Solo: 4. akor'],
    ['✋', 'Açık el (5)', [1, 1, 1, 1, 1], 'Oktav yükselt / geri al (Solo ve Şarkı)']].map(p => card(...p)).join('')}</div>
  <h3>Sağ el: nota çal</h3>
  <div class="hgrid">${[
    ['🤏', 'Çimdik / başparmak açık', [1, 1, 0, 0, 0], 'Başparmak açık: nota nota ayrı ses', { pinch: 1 }],
    ['✊', 'Yumruk', [0, 0, 0, 0, 0], 'Notalar arasında kayarak gez']].map(p => card(...p)).join('')}</div>
  <div class="hmv"><div><big>↔</big><b>Sağa-sola</b><span>Nota seç</span></div><div><big>↕</big><b>Yukarı-aşağı</b><span>Sarı çizginin üstü: diyez / bemol. Altı: gamın notaları</span></div><div><big>⟳</big><b>Yana yatır</b><span>Vibrato</span></div></div>
  <h3>Bir şarkıda akış</h3>
  <ol><li><b>Boşluk</b> tuşuna bas: giriş metronomu, sonra davul + akor eşlikçisi + şarkı birlikte başlar (ellerin boş).</li>
  <li>Verse: sağ elle hafif notalar. Sol el kapalı kalabilir.</li>
  <li>Solo: sağ elle çal, doruk noktada sol elini açıp <b>oktavı yükselt</b>; tekrar açınca geri döner.</li>
  <li>Solo sekmesinde akoru elle seçmek istersen sol elle 1–4 parmak göster.</li>
  <li>Bitince <b>Boşluk</b> ile her şeyi durdur. Panik: <b>Esc</b>.</li></ol>
  <h3>İpuçları</h3>
  <ul><li>Eller kamerada yan yana, birbirinin önüne geçmeden dursun; sol el kameraya göre solda, sağ el sağda.</li>
  <li>Hareketi yarım saniye sabit tut. Yanlış tetiklenen olursa ✋ atamalardan değiştir (çakışma uyarısı yardım eder).</li>
  <li>Performans modu hareket atamalarını bu sekmeler için yeniden yazar; "Her sekmede" atamalara dokunmaz.</li></ul>`;
  body.insertAdjacentHTML('beforeend', `<h3>7 · Performans modu (iki el)</h3>${perf}`);
  const pd = document.createElement('dialog'); pd.className = 'how'; pd.innerHTML = `<div class="howh"><h2>🎛 Performans modu nasıl kullanılır?</h2><button class="xbtn" id="perfClose" aria-label="Kapat">✕</button></div><div>${perf}</div>`; document.body.appendChild(pd);
  pd.querySelector('#perfClose').onclick = () => { pd.close?.(); pd.removeAttribute('open'); };
  document.addEventListener('click', e => { if (e.target.closest('.perfHow')) { try { pd.showModal(); } catch { pd.setAttribute('open', ''); } } });
  const open = () => { try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); } };
  $('btnHow').onclick = $('btnHowStart').onclick = open;
  $('howClose').onclick = () => { dlg.close?.(); dlg.removeAttribute('open'); try { localStorage.setItem('elpedali-how', '1'); } catch {} };
  try { if (!localStorage.getItem('elpedali-how')) setTimeout(open, 400); } catch {}
  return { open };
}
