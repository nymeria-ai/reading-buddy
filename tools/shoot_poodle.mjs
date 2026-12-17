// QA for the poodle (פּוּדֶל טוֹי) text; title read as first words of part 1; no spoken praise: every part, every word renders with exact nikud, no overflow, scenes load.
import { chromium } from '/opt/homebrew/lib/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve(new URL('..', import.meta.url).pathname); const out = root + '/docs/shots/poodle'; fs.mkdirSync(out, { recursive: true });
const types = { html: 'text/html', webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg', json: 'application/json' };
let srv, base = process.argv[2];
if (!base) { srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() } r.writeHead(200, { 'Content-Type': types[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r) }).listen(0); base = `http://localhost:${srv.address().port}/index.html` }
const browser = await chromium.launch(); let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ };
for (const g of ['m', 'f']) for (const [w, h] of [[360, 740], [390, 844], [430, 932], [768, 1024], [1024, 1366]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errs = [], bad = [], mp3 = [];
  await page.addInitScript(() => { window.__played = []; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src || this.currentSrc); return p.call(this) } });
  page.on('request', q => { if (/\.mp3(\?|$)/.test(q.url())) mp3.push(q.url()) });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()) });
  await page.goto(base); await page.waitForTimeout(600);
  await page.evaluate(g => { localStorage.clear(); store.set('name', 'גֶּפֶן'); store.set('text', 'poodle'); store.set('gender', g); store.set('part', 0) }, g);
  await page.reload(); await page.waitForTimeout(900); await page.evaluate(() => document.fonts.ready);
  const home = await page.evaluate(() => ({ g: store.get('gender'), t: curText && curText.id, sub: $('book-sub').textContent, parts: document.querySelectorAll('#parts .part').length }));
  ok(home.g === g && home.t === 'poodle' && home.parts === 5 && home.sub.includes(g === 'f' ? 'קָרָאת' : 'קָרָאתָ'), `${w} home: ${JSON.stringify(home)}`);
  await page.screenshot({ path: `${out}/${g}-${w}-home.png` });
  const src = await page.evaluate(() => curText.text.split(/\n\s*\n/).map(x => x.replace(/\s+/g, ' ').trim()));
  for (let p = 0; p < 4; p++) {
    await page.evaluate(p => { opts.mode = 'tap'; store.set('part', p) }, p);
    await page.reload(); await page.waitForTimeout(700); await page.evaluate(() => document.fonts.ready);
    await page.evaluate(p => { opts.mode = 'tap'; const el = document.querySelectorAll('#parts .part')[p]; el && el.click() }, p); await page.waitForTimeout(200);
    await page.click('#go'); await page.waitForTimeout(700);
    if (w === 390) await page.screenshot({ path: `${out}/${g}-${w}-p${p + 1}-intro.png` });
    await page.click('#intro'); await page.waitForTimeout(2600);
    const tt = await page.evaluate(() => ({ w0: W[0].core, w1: W[1].core, e0: W[0].end, e1: W[1].end }));
    if (p === 0) ok(tt.w0 === 'פּוּדֶל' && tt.w1 === 'טוֹי' && !tt.e0 && tt.e1, `${w} part 1 starts with the title words as their own sentence ${JSON.stringify(tt)}`);
    const r = await page.evaluate(() => { const bad = []; const words = []; for (let k = 0; k < W.length; k++) { wi = k; si = 0; render(); words.push(W[k].syl.join('')); const c = $('card').getBoundingClientRect(); const s = [...$('word').querySelectorAll('.syl,.punct')].map(e => e.getBoundingClientRect()); if (Math.min(...s.map(b => b.left)) < c.left - 1 || Math.max(...s.map(b => b.right)) > c.right + 1) bad.push(W[k].core) } wi = 0; si = 0; render(); return { words, bad, fs: FS } });
    const expect = src[p].split(' ').map(x => x.replace(/[^\u05B0-\u05EA0-9־-]/g, '')).join('|');
    const got = r.words.map(x => x.replace(/[^\u05B0-\u05EA0-9־-]/g, '')).join('|');
    ok(expect === got, `${w} part ${p + 1}: ${r.words.length} words match source exactly${expect === got ? '' : '\n exp ' + expect + '\n got ' + got}`);
    ok(r.bad.length === 0, `${w} part ${p + 1}: no overflow (font ${r.fs}px) ${r.bad.join(',')}`);
    if (w === 390 || w === 360) { await page.click('#next'); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${g}-${w}-p${p + 1}-read.png` }) }
  }
  // scenes: all 4 images load
  const sc = await page.evaluate(async () => Promise.all(curText.scenes.map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = u }))));
  ok(sc.length === 4 && sc.every(x => x > 0), `${w} 4 scenes load ${JSON.stringify(sc)}`);
  // mic matching: title words incl. טוֹי = "toy"; list numbers 1/2/3 by spoken form and not sentence ends; quote word הַ"פּוּדֶל; wrong words rejected
  const mic = await page.evaluate(() => { const T = tokenize(curText.text); const f = c => T.find(x => x.core === c); const all = c => T.filter(x => x.core === c);
    const pu = f('פּוּדֶל'), toys = all('טוֹי'), q = T.find(x => x.core.includes('"')), n1 = f('1'), n2 = f('2'), n3 = f('3'), ch = f('חָכָם'), br = f('בַּרְוָזִים'), sa = f('שֵׂעָר');
    return { found: !!(pu && toys.length === 3 && q && n1 && n2 && n3 && ch && br && sa), quote: q && q.core,
      title: matches('פודל', pu) && !matches('בננה', pu) && !matches('כלב', pu),
      toy: toys.every(t => matches('toy', t) && matches('Toy', t) && matches('טוי', t) && !matches('טלפון', t) && !matches('boy', t) && !matches('שולחן', t)),
      qw: matches('הפודל', q) && !matches('הכלב', q),
      nums: matches('אחת', n1) && matches('1', n1) && matches('שתיים', n2) && matches('2', n2) && matches('שלוש', n3) && matches('3', n3) && !matches('חמש', n1) && !matches('שבע', n3),
      words: matches('חכם', ch) && !matches('שולחן', ch) && matches('ברווזים', br) && !matches('מכונית', br) && matches('שער', sa),
      ends: !n1.end && !n2.end && !n3.end && f('בָּעוֹלָם').end && !ch.end && T.find(x => x.core === 'מִגֶּרְמַנְיָה').end && !T.find(x => x.core === 'שָׁנִים').end } });
  ok(mic.found && mic.title && mic.toy && mic.qw && mic.nums && mic.words && mic.ends, `${w} mic ${JSON.stringify(mic)}`);
  // no spoken praise: trigger every praise path with sound ON; nothing may play, no praise mp3 requested; bubbles still show text
  const voice = await page.evaluate(async () => { opts.snd = true; audioInit();
    const kinds = ['cheer', 'milestone', 'stuck', 'start', 'finish', 'faster']; let txt = 0;
    for (const k of kinds) { pandaSay(k, 0); if ($('say').textContent.trim().length > 1) txt++; }
    $('hero').click(); bigCheer(10); await new Promise(r => setTimeout(r, 900));
    return { played: window.__played.slice(), praise: VOICE_PRAISE, start: VOICE_START, txt } });
  ok(!voice.praise && !voice.start && voice.played.length === 0 && voice.txt === 6, `${w} no praise/start audio plays, bubbles keep text ${JSON.stringify(voice)}`);
  ok(errs.length === 0, `${w} no JS errors ${errs.join(' | ')}`); ok(bad.length === 0, `${w} no 4xx ${bad.join(' | ')}`); ok(mp3.length === 0, `${w} no praise mp3 requested ${mp3.join(' | ')}`);
  await ctx.close();
}
await browser.close(); srv && srv.close(); console.log(fail ? `FAILED ${fail}` : 'ALL PASS'); process.exit(fail ? 1 : 0);
