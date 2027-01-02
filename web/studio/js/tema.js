// Puts the chosen look on the page before the first paint. app.js takes over from here. The look "sade" came with v116: everyone sees it once, the older two stay in Ayarlar → Tema.
{ const r = document.documentElement; let t = 'sade'; try { const s = JSON.parse(localStorage.getItem('elpedali-studio')); if (s.temaV === 2 && /^(dosya|pedal)$/.test(s.tema)) t = s.tema; } catch {} r.dataset.tema = t;
  if (navigator.userAgentData) r.classList.add('refr'); } // only Chromium can bend the picture behind the glass (an SVG filter in backdrop-filter); Safari would lose the blur too
