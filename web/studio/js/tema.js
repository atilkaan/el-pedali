// Puts the chosen look on the page before the first paint. app.js takes over from here.
try { if (JSON.parse(localStorage.getItem('elpedali-studio')).tema === 'pedal') document.documentElement.dataset.tema = 'pedal'; } catch {}
