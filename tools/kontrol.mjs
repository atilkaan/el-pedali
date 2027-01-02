// Run before every release:  node tools/kontrol.mjs --yaz   (writes js/files.js, then checks)
// Checks: syntax, one version number everywhere, the file list of the service worker, and the security rules below. Ends with an error when something is wrong.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), APP = ROOT + 'web/studio/', read = f => readFileSync(APP + f, 'utf8'), bad = [], say = (f, t) => bad.push(`${f}: ${t}`);
const js = readdirSync(APP + 'js').filter(f => f.endsWith('.js')).map(f => 'js/' + f).sort();

// ---- the file list (path → first 16 digits of its SHA-256), read by sw.js and by the update step in app.js
const names = ['index.html', 'style.css', 'olcu.css', 'sade.css', 'manifest.json', ...readdirSync(APP).filter(f => /^icon/.test(f)), ...readdirSync(APP + 'img').map(f => 'img/' + f), ...js.filter(f => f !== 'js/files.js')];
const list = '// Written by tools/kontrol.mjs: the files of this version and their fingerprints\nself.FILES = ' + JSON.stringify(Object.fromEntries(names.map(f => [f, createHash('sha256').update(readFileSync(APP + f)).digest('hex').slice(0, 16)])), null, 1) + ';\n';
if (process.argv.includes('--yaz')) writeFileSync(APP + 'js/files.js', list);
if (!existsSync(APP + 'js/files.js') || read('js/files.js') !== list) say('js/files.js', 'eski: node tools/kontrol.mjs --yaz');

// ---- syntax and imports
await Promise.all(js.map(f => new Promise(ok => { const p = execFile(process.execPath, ['--input-type=module', '--check'], e => { if (e) say(f, 'yazım hatası ' + e.message.split('\n').slice(1, 4).join(' ')); ok(); }); p.stdin.end(read(f)); })));
for (const f of js) for (const m of read(f).matchAll(/(?:from|import)\s*\(?\s*'(\.\/[^']+)'/g)) if (!existsSync(APP + 'js/' + m[1])) say(f, m[1] + ' yok');

// ---- one version everywhere
const v = /'(v\d+)'/.exec(read('js/version.js'))?.[1], s = /const V = '(v\d+)'/.exec(read('sw.js'))?.[1];
if (!v || v !== s) say('sürüm', `version.js ${v}, sw.js ${s}`); if (!readFileSync(ROOT + 'README.md', 'utf8').includes(`\n- ${v}: `)) say('README.md', v + ' satırı yok');

// ---- security
const HOSTS = ['www.youtube.com', 'lrclib.net', 'akorpro.com.tr', 'r.jina.ai', 'api.allorigins.win', 'gleitz.github.io', 'raw.githubusercontent.com', 'www.w3.org', 'www.google.com', 'www.songsterr.com', 'tabs.ultimate-guitar.com', 'www.ultimate-guitar.com', 'generativelanguage.googleapis.com', 'aistudio.google.com', 'api.openai.com', 'platform.openai.com', 'api.anthropic.com', 'platform.claude.com', 'openrouter.ai']; // google and songsterr: only links the user opens
// values that are written into the page as they are, because the app makes them itself (fixed names, numbers). A new one is looked at first, then added here; anything typed, imported or fetched goes through esc()
const OWN = ['d.name', "d.src ? d.name + ' (ağzınla)' : d.name", 'PEDALS[c.type].name', 'p.name', 'a.id', 'a.label', 'none', 'name', "c.map(x => x.label).join(', ')", "sh.map(x => x.label).join(', ')", 'nm(v)', 'nm(bare(sym))', 'transposeSym(song.key, i, fl)', 'site', 'midiLabel(24 + i)', 'midiLabel(m)', 'p.l', 'l', 'txt', 'srcOpts(c.expr.src)', "i < 3 && G ? G.label('pre' + (i + 1)).toLowerCase() : ''", 'tools ?? star(k, esc, title)', "song.sub?.[r.chords[k].sym] || ownOf(r.chords[k].tok) ? 'var' : ''", "c.custom ? ' <small>(bu şekilde ekle)</small>' : used.has(c.name) ? ' <small>şarkıda</small>' : ''"];
const holes = t => { const out = []; for (let i = 0; (i = t.indexOf('${', i)) >= 0; i += 2) { let d = 1, j = i + 2; while (j < t.length && d) { if (t[j] === '{') d++; else if (t[j] === '}') d--; j++; } out.push(t.slice(i + 2, j - 1)); } return out; };
for (const f of js) {
  const t = read(f); if (f === 'js/files.js') continue;
  for (const [re, w] of [[/\beval\s*\(/, 'eval'], [/new Function\b/, 'new Function'], [/document\.write/, 'document.write'], [/insertAdjacentHTML|\.outerHTML\s*=|srcdoc/, 'HTML yazan başka yol'], [/import\(\s*['"`]https?:/, 'başka siteden program'], [/addEventListener\('message'/, 'dış mesaj dinleyicisi: gönderen denetlenmeli']]) if (re.test(t)) say(f, w);
  t.split('\n').forEach((l, n) => {
    if (/^\s*\/\//.test(l)) return;
    for (const m of l.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) if (!HOSTS.includes(m[1])) say(`${f}:${n + 1}`, 'yeni adres ' + m[1] + ' (HOSTS ve index.html kuralına bak)');
    if (/target="_blank"/.test(l) && !/rel="noopener"/.test(l)) say(`${f}:${n + 1}`, 'rel="noopener" yok');
    if (/<[a-z!/]/.test(l)) for (const h of holes(l)) if (!/[`]|\$\{/.test(h) && !/^\s*(esc|E)\(/.test(h) && !OWN.includes(h) && !/^[^?]*\?\s*'[^']*'\s*:\s*'[^']*'$/.test(h) && !/^\+|^(pose|H|b|lips)\(/.test(h) && /(title|artist|\bname|\.text\b|lyric|section|\.sym\b|label|message|\burl\b|\.id\b|\bquery|\.key\b|\.src\b|thumb)/i.test(h) && !/esc\(/.test(h) && !/\.map\(|===|\.length$/.test(h)) say(`${f}:${n + 1}`, 'süzülmeden yazılıyor: ${' + h.slice(0, 80) + '}');
  });
}
const html = read('index.html'), csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] || '', scr = /script-src ([^;]+)/.exec(csp)?.[1] || '*';
if (!csp || /\*|'unsafe-inline'|'unsafe-eval'|blob:|data:/.test(scr) || !/object-src 'none'/.test(csp) || !/base-uri 'none'/.test(csp) || /connect-src[^;]*(\*|https:(\s|;))/.test(csp)) say('index.html', 'sayfa kuralı (CSP) gevşek');
if (/<script(?![^>]*\bsrc=)/.test(html) || /\son[a-z]+\s*=\s*"/.test(html)) say('index.html', 'sayfanın içinde kod var'); if (/(src|href)="http:/.test(html)) say('index.html', 'şifresiz adres');
// nothing private in the public repository
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(f => existsSync(ROOT + f) && !f.includes('/vendor/'));
for (const f of files) {
  if (statSync(ROOT + f).size > 1.5e6) say(f, 'büyük dosya'); if (/\.(doc|docx|pdf|mid|wav|m4a|env|pem|key)$/i.test(f) || (/\.(mp3|json)$/i.test(f) && !/^web\/studio\/(ses\/yayli\.mp3|manifest\.json)$/.test(f))) say(f, 'burada olmamalı (kullanıcı dosyası?)');
  if (!/\.(js|mjs|cjs|html|css|md|json|command|bat|svg)$/.test(f) || f.startsWith('tools/')) continue; const t = readFileSync(ROOT + f, 'utf8');
  if (/\/Users\/[a-z]/i.test(t) || /[\w.+-]+@(gmail|hotmail|outlook|icloud|yahoo)\./i.test(t)) say(f, 'kişisel bilgi'); if (/(AKIA[0-9A-Z]{12}|gh[pous]_\w{20}|\bsk-(ant-|proj-)?[A-Za-z0-9]{20}|AIza[\w-]{30}|-----BEGIN)/.test(t)) say(f, 'gizli anahtar');
}
console.log(bad.length ? 'SORUN VAR\n' + bad.join('\n') : `Temiz: ${v}, ${js.length} program dosyası, ${names.length} dosya listede`); process.exit(bad.length ? 1 : 0);
