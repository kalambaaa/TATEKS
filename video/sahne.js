// Tanıtım videosunun yönetmeni. Programın sayfasına eklenir, saati elinde tutar:
// DIR.init(satırlar) zaman çizelgesini kurar, DIR.step(i) i numaralı kareyi hazırlar.
(() => {
const D = window.DIR = {}, FPS = 30, VW = 1920, VH = 1080, CAP = 130, SR = 48000;
window.requestAnimationFrame = () => 0;      // döngüyü biz yürütüyoruz

const style = document.createElement('style');
style.textContent = `
  html,body{margin:0;padding:0;overflow:hidden;width:${VW}px;height:${VH}px}
  body{background:radial-gradient(1300px 900px at 62% 42%,#4b3323,#2a1c13 60%,#170e08)}
  #cam{position:absolute;left:0;top:0;width:1366px;padding:22px 14px;transform-origin:0 0}
  .key.pressed{transform:translateY(2px);filter:brightness(1.25);box-shadow:inset 0 2px 5px #000a,0 1px 0 #0d0a08}
  #cur{position:absolute;left:0;top:0;width:46px;height:46px;transform-origin:0 0;opacity:0;filter:drop-shadow(0 3px 4px #000a)}
  #title{position:absolute;left:104px;top:0;height:${VH - CAP}px;width:640px;display:flex;flex-direction:column;justify-content:center;opacity:0}
  #title b{font-size:140px;line-height:1.02;font-weight:600;letter-spacing:.07em}
  #title span{font-size:35px;line-height:1.4;margin-top:26px;max-width:560px}
  #cap{position:absolute;left:0;right:0;bottom:36px;text-align:center;font-size:39px;line-height:1.25;opacity:0}
  #cap span{display:inline-block;background:#14110fea;padding:13px 30px 15px;border-radius:6px}
  #fade{position:absolute;inset:0;background:#000}
  #board{--ph:calc(100vh - 222px);z-index:1} #board .bar{zoom:1.45}
  #cur{z-index:2} #title{z-index:0} #cap{z-index:3} #fade{z-index:4}
  :focus-visible{outline:none}`;
document.head.append(style);

const el = (id, html = '') => { const e = document.createElement('div'); e.id = id; e.innerHTML = html; return e; };
const cam = el('cam'), unit = document.querySelector('.unit');
document.body.append(cam); cam.append(unit);
const curEl = el('cur', '<svg viewBox="0 0 24 24" width="46" height="46"><path d="M4 2l15 12.2-6.9.7 4 7-2.9 1.6-3.9-7.1L4 21z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>');
document.body.append(curEl);
const title = el('title'), cap = el('cap'), fade = el('fade');
document.body.append(title, cap, fade);

const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
const mix = (a, b, k) => a + (b - a) * k;
const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

/* ---- ses analizörünün kare kare çalışan eşi (AnalyserNode ile aynı pencere ve ölçek) ---- */
const N = 8192, HN = N / 2, win = new Float64Array(N), cs = new Float64Array(HN), sn = new Float64Array(HN), rev = new Uint16Array(N);
for (let i = 0; i < N; i++) {
  win[i] = .42 - .5 * Math.cos(2 * Math.PI * i / N) + .08 * Math.cos(4 * Math.PI * i / N);
  let r = 0; for (let b = 0; b < 13; b++) r |= ((i >> b) & 1) << (12 - b); rev[i] = r;
}
for (let i = 0; i < HN; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = -Math.sin(2 * Math.PI * i / N); }
const re = new Float64Array(N), im = new Float64Array(N);
let sound = null, now = 0;                    // {data, at}
let hiss = 0; const nz = Float32Array.from({length: 96000}, () => Math.random() * 2 - 1);      // yalnızca denemeler için gürültü
const sample = i => (sound && i >= 0 && i < sound.data.length ? sound.data[i] * lin(S.drive) : 0) + (hiss ? hiss * nz[(i % 96000 + 96000) % 96000] : 0);
D.hear = (s, t, noise = 0) => { sound = s; now = t; hiss = noise; };
const head = () => Math.round((now - (sound ? sound.at : 0)) * SR);
const analyser = {
  fftSize: N,
  getFloatTimeDomainData(a) { const h = head() - a.length; for (let i = 0; i < a.length; i++) a[i] = sample(h + i); },
  getFloatFrequencyData(a) {
    const h = head() - N;
    for (let i = 0; i < N; i++) { re[rev[i]] = sample(h + i) * win[i]; }
    im.fill(0);
    for (let len = 2; len <= N; len <<= 1) {
      const half = len >> 1, st = N / len;
      for (let i = 0; i < N; i += len) for (let k = 0; k < half; k++) {
        const c = cs[k * st], s = sn[k * st], p = i + k, q = p + half;
        const x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c;
        re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
      }
    }
    for (let i = 0; i < a.length; i++) a[i] = 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-15);
  }
};

D.analyser = analyser;

/* ---- videoda açılan resim: uydu, çanak ve dünya ---- */
function picture() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 400;
  const x = c.getContext('2d'); x.scale(2, 2); x.lineCap = 'round'; x.lineJoin = 'round';
  x.fillStyle = '#000'; x.fillRect(0, 0, 320, 200);
  const g = x.createRadialGradient(160, 520, 325, 160, 520, 366);
  g.addColorStop(0, '#5a5a5a'); g.addColorStop(.82, '#8a8a8a'); g.addColorStop(1, '#fff');
  x.fillStyle = g; x.beginPath(); x.arc(160, 520, 366, 0, 7); x.fill();
  x.save(); x.translate(214, 44); x.rotate(-.2); x.fillStyle = '#fff';
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) x.fillRect(s < 0 ? -78 + i * 19 : 23 + i * 19, -16 + j * 17, 16, 14);
  x.fillRect(-14, -20, 28, 40); x.fillRect(-26, -2, 52, 4);
  x.beginPath(); x.moveTo(0, 20); x.lineTo(-9, 32); x.lineTo(9, 32); x.fill(); x.restore();
  x.strokeStyle = '#fff'; x.lineWidth = 5;
  x.beginPath(); x.moveTo(262, 160); x.lineTo(262, 142); x.stroke();
  x.save(); x.translate(262, 137); x.rotate(-.5); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0, 24, 15, 0, 0, Math.PI); x.fill();
  x.lineWidth = 3.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -13); x.stroke(); x.restore();
  x.lineWidth = 4.5; for (const r of [27, 40, 53]) { x.beginPath(); x.arc(256, 128, r, -2.35, -1.75); x.stroke(); }
  return new Promise(r => c.toBlob(b => r(new File([b], 'uydu.png', {type: 'image/png'})), 'image/png'));
}
/* büyük tuvalde kalemle yazılan "73" (amatör telsizde selam) */
const curve = p => {
  const o = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 14; k++) { const t = k / 14, q = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); o.push([q(0), q(1)]); }
  }
  o.push(p[p.length - 1]); return o;
};
const line = (a, b) => Array.from({length: 22}, (_, i) => [mix(a[0], b[0], i / 21), mix(a[1], b[1], i / 21)]);
const PEN = [
  [...line([24, 58], [68, 58]), ...line([68, 58], [42, 124])],
  curve([[82, 64], [96, 56], [111, 65], [107, 82], [92, 88], [109, 93], [115, 109], [101, 124], [81, 117]])
];
const PTS = PEN.flatMap(s => s.map((p, i) => ({p: [p[0] * 2, p[1] * 2], up: i === 0})));
let inked = 0;
function pen(f) {
  const to = Math.round(clamp(f, 0, 1) * PTS.length);
  if (to <= inked) return;
  ink.strokeStyle = '#fff'; ink.lineWidth = 14; ink.lineCap = 'round';
  for (; inked < to; inked++) {
    const a = PTS[inked], b = a.up ? a : PTS[inked - 1];
    ink.beginPath(); ink.moveTo(...b.p); ink.lineTo(a.p[0], a.p[1] + .01); ink.stroke();
  }
  compose();
}

/* ---- kurulum ---- */
let T, E, A, B, P, moves, events, curKeys, views, satellite, rects;
function setDur(v) {
  const k = document.querySelector('#knobs .dialk');
  for (let i = 0; i < 80 && S.dur !== v; i++) k.dispatchEvent(new KeyboardEvent('keydown', {key: S.dur < v ? 'ArrowUp' : 'ArrowDown'}));
}
const setText = s => { $('text').value = s; drawText(); };

D.init = async lines => {
  await new Promise(r => setTimeout(r, 250));
  const c0 = cam.getBoundingClientRect();
  const R = s => { const r = document.querySelector(s).getBoundingClientRect(); return {l: r.left - c0.left, t: r.top - c0.top, r: r.right - c0.left, b: r.bottom - c0.top}; };
  const mid = s => { const r = R(s); return [(r.l + r.r) / 2, (r.t + r.b) / 2]; };
  const fit = (list, m) => {
    const q = list.map(R), l = Math.min(...q.map(r => r.l)), t = Math.min(...q.map(r => r.t)), r = Math.max(...q.map(r => r.r)), b = Math.max(...q.map(r => r.b));
    return {x: (l + r) / 2, y: (t + b) / 2, w: Math.max(r - l + 2 * m, (b - t + 2 * m) * VW / (VH - CAP))};
  };
  const u = R('.unit'), z = .8;
  views = {
    title: {x: (u.l + u.r) / 2 - (1300 - VW / 2) / z, y: (u.t + u.b) / 2, w: VW / z},
    left: fit(['.left'], 8), tape: fit(['.tape'], 24),
    crt: fit(['.crt'], 6), desk: fit(['.desk', '.go', '.status'], 12), press: fit(['.desk', '.go', '.status'], 12), meters: fit(['.meters'], 26),
    main: fit(['.main'], 12), dial: fit(['.tune', '.verdict'], 34), out: fit(['.go', '.opts'], 18)
  };
  const onScreen = s => { const r = document.querySelector(s).getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2}; };
  views.dial.y += 78; views.tape.y -= 40;
  rects = {pad: R('#pad')};
  openBoard(false); Object.assign(rects, {big: onScreen('#pad'), flag: onScreen('#flagBig'), done: onScreen('#done')}); closeBoard();

  /* süreler */
  const d = {}; for (const l of lines) d[l.id] = l.sn;
  const end = k => T[k] + d[k];
  T = {'01': .9};
  T['02'] = end('01') + .55; T['02b'] = Math.max(end('02') + .45, 5.3); T['03'] = end('02b') + .7;
  T['04'] = end('03') + 1; T['05'] = Math.max(end('04') + .6, T['04'] + 2.1); T['06'] = Math.max(end('05') + .6, T['05'] + 2.1);
  const open = T['06'] - .1, penA = T['06'] + .95, penB = penA + 2.4;
  T['06b'] = Math.max(end('06'), penB) + .35;
  const flag = T['06b'] + Math.min(1.25, d['06b'] * .6), done = Math.max(end('06b'), flag + 1.4) + .5;
  T['07'] = done + .5;
  const press = T['07'] + Math.min(1.35, d['07'] * .32);
  T['08'] = end('07') + .4; T['09'] = end('08') + 1.9;
  const durB = clamp(Math.ceil(end('09') + .9 - press), 10, 40), over = press + durB;
  T['10'] = over + 2; T['11'] = end('10') + .6; T['12'] = end('11') + .6;
  T['13'] = end('12') + 1.1; const wav = T['13'] + d['13'] * .74;
  T['14'] = end('13') + 1.4; E = end('14') + 2.4;

  /* iki çizimin sesini programın kendi motoruyla üret */
  $('out').value = 'none';
  setDur(12); setText('QO-100'); A = await synth(SR, () => true); A.at = -3.6;
  loadImage(await picture()); await new Promise(r => setTimeout(r, 400));
  satellite = base.getImageData(0, 0, PW, PH);
  playing = false; drawFlag(); setDur(durB); B = await synth(SR, () => true); B.at = press;
  $('phos').value = 'green'; setPhos('green'); box = [0, 0, PW, PH]; setDur(12); setText('QO-100'); msg = []; blk = null; calm = -1e9; say('Hazır. ÇİZ’e basınca resim ekranda satır satır oluşur.');

  moves = [[-1, 0, 'left'], [T['02b'] - .5, 1.2, 'tape'], [T['03'] - .5, 1.9, 'title'], [T['04'] - 1.1, 1.2, 'desk'], [open + .4, .1, 'press'], [press + .55, 1.3, 'crt'],
    [T['09'] - .8, 1.1, 'meters'], [end('09') + .3, 1.2, 'main'], [T['10'] - .9, 1.2, 'dial'], [T['13'] - .9, 1.2, 'out'], [T['14'] - 1.1, 1.6, 'title']];

  const tap = (t, id, fn) => [[t, () => $(id).classList.add('pressed')], [t + .2, () => { $(id).classList.remove('pressed'); fn(); }]];
  const start = (snd, t) => {
    sound = snd; cur = snd; playing = true; t0 = t; $('start').classList.add('on'); $('start').textContent = 'ÇİZİYOR';
    say(`Çiziliyor: ${S.lo}–${S.lo + S.bw} Hz, ${snd.dur} s. Tepe/ortalama oranı ${nf(snd.papr, 1)} dB.`);
  };
  const finish = t => { playing = false; tail = t * 1000 + 500; $('start').classList.remove('on'); $('start').textContent = 'ÇİZ'; say('Çizim bitti. Vericiyi bırakabilirsiniz.'); };
  const word = 'MERHABA';
  events = [
    [A.at, () => start(A, A.at)], [A.at + A.dur, () => finish(A.at + A.dur)],
    [T['04'] - .15, () => setText('')],
    ...[...word].map((_, i) => [T['04'] + .1 + i * .15, () => setText(word.slice(0, i + 1))]),
    ...tap(T['05'] + .5, 'open', () => { wipe(ink); base.putImageData(satellite, 0, 0); compose(); say('Resim yüklendi. Zemin beyazsa “Ters çevir” daha temiz sonuç verir.'); }),
    ...tap(open, 'big', () => openBoard(false)), ...tap(flag, 'flagBig', drawFlag), ...tap(done, 'done', closeBoard),
    [open + .6, () => setDur(durB)],
    [press, () => $('start').classList.add('pressed')], [press + .01, () => { blank(); start(B, press); }], [press + .2, () => $('start').classList.remove('pressed')],
    [over, () => finish(over)], [over + .9, () => $('freeze').click()],
    ...tap(wav, 'wav', () => say('WAV kaydedildi: TATEKS.wav, 48 kHz, 16 bit, mono.'))
  ].sort((a, b) => a[0] - b[0]);

  /* imleç durakları: ['p', x, y] sayfadaki, ['s', x, y] ekrandaki yer */
  const at = p => ['s', rects.big.l + 7 + p[0] / PW * (rects.big.r - rects.big.l - 14), rects.big.t + 7 + p[1] / PH * (rects.big.b - rects.big.t - 14)];
  D.padAt = at;
  const pg = s => ['p', ...mid(s)], o = pg('#open'), bg = pg('#big'), g = pg('#start'), w = pg('#wav'), so = pg('#out'), pd = pg('#pad');
  const fl = ['s', rects.flag.x, rects.flag.y], dn = ['s', rects.done.x, rects.done.y];
  curKeys = {
    show: [[T['05'] - .5, press + .7], [T['13'] + .1, wav + 1]],
    path: [[T['05'] - .6, ...pd], [T['05'] + .4, ...o], [T['05'] + .9, ...o], [open - .1, ...bg], [open + .25, ...bg],
      [penA - .05, ...at(PTS[0].p)], [penB, ...at(PTS[PTS.length - 1].p)], [flag - .1, ...fl], [flag + .7, ...fl], [done - .1, ...dn], [done + .2, ...dn],
      [press - .15, ...g], [press + .9, ...g], [T['13'], 'p', so[1] + 130, so[2] + 60], [T['13'] + .8, ...so], [wav - .7, ...so], [wav - .1, ...w], [wav + 2, ...w]]
  };
  P = {penA, penB, open, done,
    dial: [[T['10'] + .4, 920], [T['11'] - .5, 800], [T['11'] + .4, 800], [T['12'] - .5, 690], [T['12'] + .5, 915], [E, 915]]};
  D.lines = lines;

  ctx = {currentTime: 0, sampleRate: SR}; an = lineAn = analyser; freq = new Float32Array(HN); wave = new Float32Array(2048);
  D.i = Math.round(A.at * FPS); prev = D.i / FPS * 1000; acc = 0; blank();
  return JSON.stringify({kare: Math.ceil(E * FPS), son: E, T, basla: press, bitis: over, ses: {A: A.at, B: B.at}});
};

const track = (keys, t) => {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const k = ease((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); return keys[i].slice(1).map((v, j) => mix(keys[i - 1][j + 1], v, k)); }
  return keys[keys.length - 1].slice(1);
};

function draw(t) {
  /* kamera */
  let v = {...views[moves[0][2]]}, since = 0;
  for (const [a, len, name] of moves) {
    if (t < a) break;
    const k = len ? ease((t - a) / len) : 1, to = views[name];
    v = {x: mix(v.x, to.x, k), y: mix(v.y, to.y, k), w: 1 / mix(1 / v.w, 1 / to.w, k)}; since = a;
  }
  const z = VW / v.w * (1 + .0035 * Math.min(8, t - since));
  cam.style.transform = `translate(${VW / 2 - v.x * z}px,${(VH - CAP) / 2 + 8 - v.y * z}px) scale(${z})`;
  /* imleç */
  let op = 0; for (const [a, b] of curKeys.show) op = Math.max(op, Math.min(ramp(t, a, a + .2), 1 - ramp(t, b - .25, b)));
  const tx = VW / 2 - v.x * z, ty = (VH - CAP) / 2 + 8 - v.y * z;
  let [x, y] = track(curKeys.path.map(k => k[1] === 'p' ? [k[0], k[2] * z + tx, k[3] * z + ty] : [k[0], k[2], k[3]]), t);
  if (t > P.penA && t < P.penB) { const f = (t - P.penA) / (P.penB - P.penA); [, x, y] = D.padAt(PTS[Math.min(PTS.length - 1, Math.round(f * PTS.length))].p); }
  curEl.style.opacity = op; curEl.style.transform = `translate(${x}px,${y}px) translate(-7px,-4px)`;
  board.style.opacity = ramp(t, P.open + .18, P.open + .4);
  /* başlık, altyazı, karartma */
  const a1 = Math.min(ramp(t, T['03'] + 1, T['03'] + 1.6), 1 - ramp(t, T['04'] - 1.25, T['04'] - .9)), a2 = ramp(t, T['14'] + .3, T['14'] + .9);
  title.style.opacity = Math.max(a1, a2);
  const html = a2 > 0 ? '<b>TATEKS</b><span>Windows için tek dosya.<br>Edge veya Chrome ile çalışır.</span>' : '<b>TATEKS</b><span>QO‑100 için şelale ressamı</span>';
  if (title.dataset.h !== html) { title.dataset.h = html; title.innerHTML = html; }
  let co = 0;
  for (const l of D.lines) { const a = T[l.id] - .1, b = a + l.sn + .45, o = Math.min(ramp(t, a, a + .15), 1 - ramp(t, b - .15, b)); if (o > 0) { co = o; if (cap.dataset.i !== l.id) { cap.dataset.i = l.id; cap.innerHTML = `<span>${l.yazi}</span>`; } } }
  cap.style.opacity = co;
  fade.style.opacity = Math.max(1 - ramp(t, 0, .5), ramp(t, E - .8, E - .1));
}

let fired = 0;
function one(i) {
  const t = now = i / FPS;
  while (fired < events.length && events[fired][0] <= t) events[fired++][1]();
  if (t > P.penA && t < P.penB + .2) pen((t - P.penA) / (P.penB - P.penA));
  if (t > P.dial[0][0]) { const [v] = track(P.dial, t); if (Math.abs(v - S.dial) > .04) kTune.set(v); }
  ctx.currentTime = t;
  frame(t * 1000);
  draw(Math.max(0, t));
}
D.step = i => { while (D.i <= i) one(D.i++); return i; };
D.wav = name => {
  const s = {A, B}[name].data, o = new Int16Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s[i] * 32000;
  const b = new Uint8Array(o.buffer); let r = ''; for (let i = 0; i < b.length; i += 32768) r += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return btoa(r);
};
})();
