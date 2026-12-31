'use strict';
(async () => {
const $ = s => document.querySelector(s);
let unseal = async b => b; // чем расшифровать песню, если она лежит на сайте
const CFG = window.GIFT || await unlock();
if (!CFG) { $('#start h1').textContent = 'Открой подарок кнопкой из сообщения'; $('#go').remove(); return; }

// На сайте письмо лежит зашифрованным. Ключ приходит в ссылке из Telegram и нигде больше не хранится, кроме её телефона.
async function unlock() {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1)), un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let saved = null; try { saved = localStorage.getItem('gift-key'); } catch { /* хранилище закрыто */ }
  for (const k of [q.get('tgWebAppStartParam'), h.get('tgWebAppStartParam'), new URLSearchParams(h.get('tgWebAppData') || '').get('start_param'), h.get('k'), saved]) {
    if (!k) continue;
    if (k.length === 23 && k.endsWith('s')) { location.replace('symbols/#k=' + k.slice(0, 22)); return new Promise(() => {}); } // вторая кнопка ведёт к букету из символов
    try {
      const box = un(window.GIFT_BOX), key = await crypto.subtle.importKey('raw', un(k), 'AES-GCM', false, ['decrypt']);
      const open = b => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)), text = new TextDecoder().decode(await open(box)); unseal = open;
      try { localStorage.setItem('gift-key', k); } catch { /* не страшно: ключ есть в ссылке */ }
      return JSON.parse(text);
    } catch { /* не тот ключ, пробуем следующий */ }
  }
  return null;
}
const canvas = $('#c'), startEl = $('#start'), ui = $('#ui'), sheetEl = $('#sheet'), article = $('#paper'), backEl = $('#back'), hint = $('#hint');
$('#start h1').textContent = CFG.title;
$('#go').textContent = CFG.open;
document.title = CFG.title;
for (const t of CFG.letter) { const p = document.createElement('p'); p.textContent = t; article.append(p); }

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) return plainLetter();
// Без WebGL2 цветы не нарисовать, но письмо должно дойти в любом случае.
function plainLetter() {
  document.body.classList.add('plain'); sheetEl.hidden = true;
  $('#go').onclick = () => { startEl.hidden = true; sheetEl.hidden = false; article.classList.remove('off'); article.removeAttribute('aria-hidden'); };
}

/* ---------- числа ---------- */
const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// Зерно случайности берётся из самого письма: другой текст даст другие цветы.
let seed = 2166136261;
for (const ch of CFG.letter.join('')) seed = Math.imul(seed ^ ch.codePointAt(0), 16777619);
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ru = (a, b) => a + (b - a) * rnd();
const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const basis = y => { const X = V.norm(V.cross([.13, .21, 1], y)); return [X, y, V.cross(X, y)]; };
const turn = (M, v) => [0, 1, 2].map(i => M[0][i] * v[0] + M[1][i] * v[1] + M[2][i] * v[2]);

/* ---------- композиция ---------- */
const table = [], mids = [], strands = [], stamen = [], flowers = [];
function petal(c, ax, size, pal, phi, q, L, W, delay, op, cup) {
  table.push(...c, size, ...ax, pal, phi, q, L, W, rnd(), delay, op, cup);
  mids.push(V.add(c, turn(basis(ax), [Math.sin(phi) * Math.sin(op) * L * .6, Math.cos(op) * L * .6, Math.cos(phi) * Math.sin(op) * L * .6])));
}
const strand = (a, b, c, d, w, pal, delay, kind = 0, chars = 0, twist = 0, to = strands) => to.push(...a, ...b, ...c, ...d, w, pal, delay, rnd(), kind, chars, twist);
function flower(c, ax, L, n, pal, delay, open = 1, stamens = 40) {
  ax = V.norm(ax); flowers.push({ c, ax, L, pal });
  const M = basis(ax);
  for (let i = 0; i < n; i++) {
    const q = Math.pow((i + .5) / n, .80), l = L * mix(.46, 1, q) * ru(.94, 1.06);
    petal(c, ax, L, pal, i * 2.39996 + ru(-.12, .12), q, l, l * mix(.33, .50, q) * ru(.94, 1.06), delay + (1 - q) * .5 + .0, mix(.14, 1.26, Math.pow(q, 1.1)) * open, mix(.80, .44, q));
  }
  for (let i = 0; i < stamens; i++) { // тычинки
    const a = i * 2.39996, t = .10 + .62 * Math.sqrt((i + .5) / stamens), r = ru(.26, .44) * L, d = [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)], o = [Math.sin(a), 0, Math.cos(a)];
    const at = (k, b) => V.add(c, turn(M, V.add(V.mul(d, r * k), o, b * r)));
    strand(c, at(.4, -.05), at(.8, .02), at(1, .16), .0026, 5, delay + 1.9 + rnd() * .8, 0, 0, 0, stamen);
  }
  // стебель: пучок световых нитей и строка кода, которая поднимается к цветку
  const foot = [c[0] * -.42 + ru(-.07, .07), -3.3, ru(-.10, .10)], knot = [c[0] * .02, -1.15, c[2] * .15], neck = V.add(V.add(c, ax, -.34 - L * .5), [0, -.22, 0]);
  for (let i = 0; i < 6; i++) strand(foot, knot, neck, V.add(c, ax, .02), .0032, i % 3 ? 4 : pal, delay * .35 + .1 + i * .07, 0, 0, (i % 2 ? 1 : -1) * ru(5, 10));
  strand(V.add(foot, [.03, 0, .05]), V.add(knot, [.02, 0, .05]), V.add(neck, [.02, 0, .04]), V.add(c, ax, -.02), .019, 4, delay * .35 + .5, 1, 105);
}
flower([0, .50, .05], [.03, .50, .86], .74, 38, 0, 2.6, 1, 64);
flower([-.52, -.20, .22], [-.42, .42, .80], .43, 26, 1, 3.5, .98, 36);
flower([.52, -.10, .16], [.46, .40, .79], .42, 26, 2, 3.9, .96, 36);
flower([.13, -.56, .46], [.06, .34, .94], .31, 20, 3, 4.5, .94, 26);
flower([-.60, .98, -.16], [-.45, .80, .40], .26, 12, 2, 4.4, .42, 8);
flower([.62, .92, -.12], [.42, .84, .35], .24, 12, 1, 4.7, .38, 8);
flower([.80, .36, -.20], [.70, .66, .28], .18, 10, 0, 5.0, .34, 6);
flower([-.84, .40, -.22], [-.72, .66, .22], .17, 10, 3, 5.2, .32, 6);
flower([-.27, -.72, .40], [-.24, .32, .92], .28, 18, 0, 4.8, .92, 22); // цветов всегда нечётное число: 5 раскрытых, 9 вместе с бутонами
for (let i = 0; i < 13; i++) { // листья
  const az = i / 13 * TAU + ru(-.2, .2), y = ru(-1.55, -.75), L = ru(.62, 1.0);
  petal([Math.sin(az) * .05, y, Math.cos(az) * .05], [0, 1, 0], L, 4, az, .2, L, L * ru(.075, .10), 1.0 + rnd() * 1.4, ru(.50, .95), -ru(.22, .48));
}
for (let i = 0; i < 64; i++) { // травинки света
  const az = ru(0, TAU), s = Math.sin(az), c = Math.cos(az), R = ru(.35, 1.15), y = ru(-1.5, .1);
  strand([s * .22, -3.3, c * .22], [s * .02, -1.5, c * .02], [s * R * .55, y - .25, c * R * .55], [s * R, y + ru(-.12, .2), c * R], ru(.0014, .0026), i % 4 ? 4 : i % 8 ? 2 : 0, .3 + rnd() * 2.2, 0, 0, ru(-6, 6));
}
// Бабочки: четыре крыла-лепестка, путь и взмах считаются каждый кадр
const fly0 = table.length / 16, moths = [[.70, 1.42, 3, .15], [-.72, -.72, 0, .12], [.16, 1.28, 2, .10]].map(([x, y, pal, L], i) => {
  for (const [k, w] of [[1, .52], [1, .52], [.72, .56], [.72, .56]]) petal([x, y, .4], [0, 1, 0], L, pal, 0, .35, L * k, L * k * w, 5.6 + i * .7, 1.2, .16);
  return { x, y, s: i * 2.1 + 1, L };
});
const NP = table.length / 16, areas = [], dust = [], motes = [];
for (let i = 0, a = 0; i < NP; i++) { a += table[i * 16 + 10] * table[i * 16 + 11] * (table[i * 16 + 7] === 4 ? .7 : 1); areas.push(a); }
const pick = () => { const r = rnd() * areas[NP - 1]; let lo = 0, hi = NP - 1; while (lo < hi) { const m = lo + hi >> 1; areas[m] < r ? lo = m + 1 : hi = m; } return lo; };
for (let i = 0; i < 26000; i++) { const e = rnd(), edge = rnd() < .42; dust.push(pick(), edge ? ru(.45, 1) : Math.pow(e, .6), (rnd() < .5 ? -1 : 1) * (edge ? 1 - .06 * rnd() : Math.sqrt(rnd())), rnd()); }
for (let i = 0; i < 420; i++) motes.push(pick(), ru(.4, 1), ru(-1, 1), rnd());

/* ---------- WebGL ---------- */
function program([vs, fs]) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + src.split('\n').slice(-60).join('\n').slice(0, 200));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
const P = {};
try { for (const k in SHADERS) { try { P[k] = program(SHADERS[k]); } catch (e) { throw new Error(k + ': ' + e.message); } } } catch (e) { console.error(e.message); return plainLetter(); }

function gridMesh(ns, nu) {
  const v = [], ix = [];
  for (let i = 0; i <= ns; i++) for (let j = 0; j <= nu; j++) v.push(i / ns, j / nu * 2 - 1);
  for (let i = 0; i < ns; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  return { v: new Float32Array(v), ix: new Uint16Array(ix) };
}
function buffer(data, target = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; }
function attribs(first, sizes, div) { const st = sizes.reduce((a, b) => a + b, 0); sizes.reduce((o, n, i) => { gl.enableVertexAttribArray(first + i); gl.vertexAttribPointer(first + i, n, gl.FLOAT, false, st * 4, o * 4); if (div) gl.vertexAttribDivisor(first + i, 1); return o + n; }, 0); return st; }
function instanced(mesh, sizes, data) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(mesh.v); attribs(0, [2]); buffer(mesh.ix, gl.ELEMENT_ARRAY_BUFFER);
  const vbo = buffer(new Float32Array(data), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), st = attribs(1, sizes, true); gl.bindVertexArray(null);
  return { count: data.length / st, update(a) { gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); this.count = a.length / st; },
    draw() { gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, mesh.ix.length, gl.UNSIGNED_SHORT, 0, this.count); } };
}
function points(sizes, data) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(new Float32Array(data)); const n = data.length / attribs(0, sizes); gl.bindVertexArray(null);
  return { draw(k = 1) { gl.bindVertexArray(vao); gl.drawArrays(gl.POINTS, 0, n * k | 0); } };
}
const order = new Float32Array(NP).map((_, i) => i);
const mPetal = instanced(gridMesh(22, 20), [1], order), mStrand = instanced(gridMesh(30, 1), [3, 3, 3, 3, 4, 3], strands), mStamen = instanced(gridMesh(10, 1), [3, 3, 3, 3, 4, 3], stamen), mRibbon = instanced(gridMesh(420, 4), [1], [0]), mPaper = instanced(gridMesh(120, 10), [1], [0]);
const mFly = instanced(gridMesh(1, 1), [4, 4, 4], new Float32Array(12)), mDust = points([4], dust), mMote = points([4], motes);
const flakes = [];
for (let i = 0; i < 300; i++) { const k = i < 16 ? 2 : i < 40 ? 1 : 0; flakes.push(rnd(), rnd(), k === 1 ? ru(-1.6, 1.4) : ru(-1.8, 1.3), rnd(), ru(.10, .26), k === 2 ? ru(.075, .15) : k === 1 ? ru(.10, .34) : ru(.010, .026), k, k === 2 ? .34 : k === 1 ? ru(.012, .035) : ru(.12, .5)); }
const mSnow = points([4, 4], flakes);
const sparks = [];
for (let b = 0; b < 3; b++) for (let i = 0; i < 260; i++) { const a = rnd(), r = rnd(); for (let k = 0; k < 9; k++) sparks.push(b, a, k / 9, r); }
const mSpark = points([4], sparks);
const emptyVao = gl.createVertexArray();

/* ---------- буквы и цвет ---------- */
const mainText = CFG.letter.join(' ') + '   ', codeText = CFG.code.join('  ') + '  ', dustText = [...CFG.filler.join('') + '♥♥♥♥{}();=+<>*' + CFG.code.join('')].filter(c => c !== ' ').join('');
const glyphs = [' ', ...new Set([...mainText, ...codeText, ...dustText, '♥'].filter(c => c !== ' '))], gid = new Map(glyphs.map((c, i) => [c, i]));
const AC = 12, AR = Math.ceil(glyphs.length / AC), MW = 72, MH = 124, SW = 112, SH = 100, SF = 64;
await Promise.race([
  Promise.all([document.fonts.load('700 40px "JetBrains Mono"', 'Люблю{'), document.fonts.load('40px "Alice"', 'Люблю')]).catch(() => {}),
  new Promise(r => setTimeout(r, 3000)),
]);
function texture(w, h, ifmt, fmt, type, filter, data = null, wrap = gl.CLAMP_TO_EDGE) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function atlas(tw, th, draw) {
  const c = document.createElement('canvas'); c.width = tw * AC; c.height = th * AR;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff';
  glyphs.forEach((g, i) => { x.save(); x.beginPath(); x.rect(i % AC * tw + 1, (i / AC | 0) * th + 1, tw - 2, th - 2); x.clip(); draw(x, g === '♥' ? '♥\uFE0E' : g, i % AC * tw, (i / AC | 0) * th); x.restore(); });
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 4);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}
const monoTex = atlas(MW, MH, (x, g, X, Y) => { x.font = '700 104px "JetBrains Mono",Menlo,Consolas,monospace'; x.textAlign = 'center'; x.fillText(g, X + MW / 2, Y + 94, MW - 4); });
const serifTop = 10, serifTex = atlas(SW, SH, (x, g, X, Y) => {
  x.font = SF + 'px "Alice",Georgia,serif'; x.textAlign = 'center'; x.fillText(g, X + SW / 2, Y + serifTop + (x.measureText('Ay').fontBoundingBoxAscent || SF * .9));
});
const lines = [mainText, codeText, dustText].map(t => [...t].map(c => gid.get(c))), lineW = Math.max(...lines.map(l => l.length)), textData = new Uint8Array(lineW * 3);
lines.forEach((l, r) => textData.set(l, r * lineW));
const textTex = texture(lineW, 3, gl.R8UI, gl.RED_INTEGER, gl.UNSIGNED_BYTE, gl.NEAREST, textData);
const tableData = new Float32Array(table), tableTex = texture(4, NP, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, tableData);
function flutter(K) {
  const path = (m, t) => [m.x + .26 * Math.sin(t * .37 + m.s) + .07 * Math.sin(t * 1.3 + m.s * 3), m.y + .20 * Math.sin(t * .29 + m.s * 2) + .05 * Math.sin(t * 2.1 + m.s), .42 + .34 * Math.sin(t * .23 + m.s * 4)];
  moths.forEach((m, i) => {
    const p = path(m, K), v = V.norm(V.add(path(m, K + .12), p, -1)), glide = smooth(.5 + .9 * Math.sin(K * .5 + m.s * 5)), beat = Math.sin(K * 11 + m.s * 7) * (1 - .75 * glide);
    const ax = V.norm([v[0] * .35 + .25 * Math.sin(K * .4 + m.s), .62, .78]), M = basis(ax), h = Math.atan2(v[0] * M[0][0] + v[1] * M[0][1] + v[2] * M[0][2], v[0] * M[2][0] + v[1] * M[2][1] + v[2] * M[2][2]);
    [.95, -.95, 2.05, -2.05].forEach((a, j) => { const o = (fly0 + i * 4 + j) * 16, op = 1.02 - .74 * beat - (j > 1 ? .06 : 0); tableData.set(p, o); tableData.set(ax, o + 4); tableData[o + 8] = h + a; tableData[o + 14] = op; mids[fly0 + i * 4 + j] = V.add(p, ax, .02); });
  });
  gl.bindTexture(gl.TEXTURE_2D, tableTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, fly0, 4, moths.length * 4, gl.RGBA, gl.FLOAT, tableData, fly0 * 16);
}
// Палитры смешиваются в OKLab: переходы остаются чистыми, без грязных середин.
const PALETTES = [
  ['#1a0650', '#5c0fa2', '#c4149c', '#ff2c84', '#ff86b4', '#b48aff', '#4cc4ff'],
  ['#4a0640', '#c01060', '#ff3f5c', '#ff8a55', '#ffcf86', '#ff86c8', '#9f86ff'],
  ['#15105a', '#4326c8', '#8a55ff', '#d187ff', '#ff9fd8', '#74dcff', '#b9fff0'],
  ['#4a2d80', '#b86bff', '#ff9fdc', '#ffe3ec', '#9fe0ff', '#c5b0ff', '#ffc9a0'],
  ['#02262c', '#08605a', '#1fb894', '#8ff0c4', '#5ccfff', '#9b86ff', '#ff9fd8'],
  ['#6a1f05', '#ff7a1c', '#ffc04a', '#fff0b8', '#ffb0bf', '#ff7ab0', '#ffd27a'],
];
const lutTex = (() => {
  const lin = h => [1, 3, 5].map(i => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  const lab = ([r, g, b]) => { const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const rgb = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; };
  const N = 256, d = new Uint8Array(N * 6 * 4);
  PALETTES.forEach((pal, r) => { const k = pal.map(h => lab(lin(h))); for (let i = 0; i < N; i++) { const t = i / (N - 1) * (k.length - 1), a = Math.min(k.length - 2, t | 0), f = smooth(t - a), c = rgb(k[a].map((v, j) => mix(v, k[a + 1][j], f))); c.forEach((v, j) => d[(r * N + i) * 4 + j] = clamp(v) ** (1 / 2) * 255); d[(r * N + i) * 4 + 3] = 255; } });
  return texture(N, 6, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, d, gl.MIRRORED_REPEAT);
})();

/* ---------- размеры ---------- */
gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
const HDR = (() => { const f = gl.createFramebuffer(), t = texture(4, 4, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.deleteFramebuffer(f); gl.deleteTexture(t); return ok; })();
const DIST = 6.4, CENTER = [0, -.36, 0];
let W, H, dpr, U, level = 0, G = null;
function target(w, h) {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const f = gl.createFramebuffer(), t = HDR ? texture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR) : texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { f, t, w, h, free() { gl.deleteFramebuffer(f); gl.deleteTexture(t); } };
}
function fit() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, level > 1 ? 1.5 : 2.5);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  U = Math.min(W / 2.02, H / 3.5);
  const want = [2.2, 1.6, 1.2, .9][level], rs = Math.min(want, Math.max(dpr, level ? 0 : 1.25), Math.sqrt([2.6e6, 1.5e6, .9e6, .55e6][level] / (W * H)));
  if (G) { G.scene.free(); G.ink.free(); G.mips.forEach(m => m.free()); }
  G = { rs, scene: target(W * rs, H * rs), ink: target(W * Math.min(rs, 1.2) * .8, H * Math.min(rs, 1.2) * .8), mips: [] };
  for (let i = 0, w = G.scene.w / 2, h = G.scene.h / 2; i < 6 && Math.min(w, h) > 6; i++, w /= 2, h /= 2) G.mips.push(target(w, h));
  measureSheet();
}

/* ---------- кадр ---------- */
function rot(yaw, pitch, roll) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const Y = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], X = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]], Z = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
  const mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const M = mul(X, mul(Z, Y)); return new Float32Array([0, 1, 2].flatMap(j => [M[0][j], M[1][j], M[2][j]]));
}
const view = { zoom: 1, x: 0, y: 0, dragYaw: 0, dragPitch: 0, held: false };
let F = 0, waveAt = -99, R = rot(0, 0, 0);
const drift = (p, K) => { const h = Math.max(0, p[1] + 1.7); return [p[0] + h * .013 * Math.sin(K * .55 + p[1] * 1.1), p[1] + h * .004 * Math.sin(K * .7 + p[0] * 2), p[2] + h * .014 * Math.cos(K * .47 + p[1])]; };
const spin = v => [0, 1, 2].map(i => R[i] * v[0] + R[3 + i] * v[1] + R[6 + i] * v[2]);
function project(p, K) { const q = spin(V.add(drift(p, K), CENTER, -1)), w = DIST - q[2]; return [W / 2 + q[0] * U * DIST / w, H / 2 - q[1] * U * DIST / w, DIST / w]; }
const ribbonAt = (a, K) => { const th = a * TAU * 2.35 - 1.05 + .22 * Math.sin(K * .21), r = mix(.20, .80, a ** .8) * (1 + .05 * Math.sin(K * .5 + a * 9)); return [Math.sin(th) * r, mix(-1.62, -.26, a) + .035 * Math.sin(a * 17 - K * .8), Math.cos(th) * r]; };

function use(pr, T, K) {
  gl.useProgram(pr.p); const u = pr.u, s = G.scene, set = (n, f, ...v) => u[n] && gl[f](u[n], ...v);
  set('uT', 'uniform1f', T); set('uK', 'uniform1f', K); set('uR', 'uniformMatrix3fv', false, R); set('uC', 'uniform3f', ...CENTER);
  set('uV', 'uniform4f', 2 * U * DIST / W, 2 * U * DIST / H, 0, DIST); set('uZ', 'uniform3f', view.zoom, 2 * view.x / W, -2 * view.y / H);
  set('uPx', 'uniform2f', s.w / 2, s.h / 2); set('uUnit', 'uniform1f', U * G.rs * view.zoom); set('uAG', 'uniform2f', AC, AR); set('uLen', 'uniform3i', ...lines.map(l => l.length));
  const age = K - waveAt; set('uWave', 'uniform1f', age > 0 && age < 3.2 ? age * .95 : 0); set('uScatter', 'uniform1f', smooth(F * 1.25)); set('uFilm', 'uniform1f', 1 - .93 * smooth(F * 1.7));
  bind(u.uP, 0, tableTex); bind(u.uLut, 1, lutTex); bind(u.uAtlas, 2, monoTex); bind(u.uText, 3, textTex);
  return u;
}
function bind(u, unit, tex) { if (!u) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u, unit); }
function pass(to, pr, T, K, setup) { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); const u = use(pr, T, K); setup(u); gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
function draw(T, K) {
  const sway = calm ? 0 : 1; let u;
  gl.activeTexture(gl.TEXTURE0); flutter(K);
  R = rot(view.dragYaw + .16 * Math.sin(K * .31) * sway, .10 + view.dragPitch + .03 * Math.sin(K * .23) * sway, .014 * Math.sin(K * .37) * sway);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  pass(G.ink, P.ink, T, K, u => { gl.uniform1f(u.uAsp, W / H); gl.uniform1f(u.uGlow, mix(.30, 1, smooth((T - 1) / 6)) * (1 - .55 * smooth(F * 1.4))); const c = project([0, .25, 0], K); gl.uniform2f(u.uFocus, (c[0] / W * 2 - 1) * W / H, 1 - c[1] / H * 2); });
  pass(G.scene, P.copy, T, K, u => bind(u.uTex, 4, G.ink.t));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const box = [W / U / 2, H / U / 2], snow = near => { const u = use(P.snow, T, K); gl.uniform2f(u.uBox, ...box); gl.uniform1f(u.uNear, near); mSnow.draw(); };
  const grow = smooth((T - 4.6) / 3.6), ribbon = front => { if (grow <= 0) return; const u = use(P.ribbon, T, K); gl.uniform1f(u.uFront, front); gl.uniform1f(u.uGrow, grow); gl.uniform1f(u.uRing, 0); mRibbon.draw(); for (const r of [1, 2]) { gl.uniform1f(u.uRing, r); gl.uniform1f(u.uGrow, smooth((T - 5 - r * .5) / 2.6)); mRibbon.draw(); } };
  if (!calm) { use(P.spark, T, K); mSpark.draw(); }
  snow(0); ribbon(0);
  use(P.strand, T, K); mStrand.draw();
  const z = mids.map(m => spin(m)[2]); order.sort((a, b) => z[a] - z[b]); mPetal.update(order);
  u = use(P.petal, T, K); gl.uniform2f(u.uCell, 1 / .0265, 1 / .050); gl.uniform1f(u.uWords, 1); mPetal.draw();
  use(P.strand, T, K); mStamen.draw();
  use(P.dust, T, K); mDust.draw(level > 1 ? .5 : 1); use(P.mote, T, K); mMote.draw();
  ribbon(1); snow(1);
  gl.disable(gl.BLEND);
  G.mips.forEach((m, i) => { const s = i ? G.mips[i - 1] : G.scene; pass(m, P.down, T, K, u => { bind(u.uTex, 4, s.t); gl.uniform2f(u.uD, .5 / m.w, .5 / m.h); gl.uniform1f(u.uCut, i ? 0 : 1); }); });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = G.mips.length - 1; i > 0; i--) { const s = G.mips[i], m = G.mips[i - 1]; pass(m, P.up, T, K, u => { bind(u.uTex, 4, s.t); gl.uniform2f(u.uD, .5 / s.w, .5 / s.h); }); }
  gl.disable(gl.BLEND);
  pass(null, P.final, T, K, u => { bind(u.uTex, 4, G.scene.t); bind(u.uBloom, 5, G.mips[0].t); bind(u.uRays, 6, G.mips[Math.min(2, G.mips.length - 1)].t); const c = project([0, .42, .1], K); gl.uniform2f(u.uSun, .5 + (c[0] / W - .5) * view.zoom + view.x / W, .5 - (c[1] / H - .5) * view.zoom - view.y / H); gl.uniform1f(u.uDim, mix(1, .50, smooth(F * 1.5))); gl.uniform1f(u.uExp, 1.15); });
  if (sheet.V > 0) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = use(P.paper, T, K); bind(u.uBloom, 5, G.mips[Math.min(1, G.mips.length - 1)].t); bind(u.uRays, 6, G.mips[Math.min(3, G.mips.length - 1)].t);
    gl.uniform2f(u.uView, W, H); gl.uniform2f(u.uCan, canvas.width, canvas.height); gl.uniform4f(u.uBox, W / 2, H - sheet.V, sheet.w, sheet.h); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uPan, sheet.panels);
    gl.uniform1f(u.uFold, sheet.fold); gl.uniform1f(u.uTilt, sheet.tilt); gl.uniform2f(u.uHold, 0, sheet.curl); gl.uniform1f(u.uLit, smooth((F - .22) / .74)); gl.uniform1f(u.uOpen, smooth((sheet.V - sheet.rest) / (sheet.open - sheet.rest)));
    gl.uniform1f(u.uPad, 70); mPaper.draw(); gl.uniform1f(u.uPad, 0); mPaper.draw(); gl.disable(gl.BLEND);
  }
  const flyA = 1 - smooth((F - .93) / .07);
  if (F > .001 && flyA > 0) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = use(P.fly, T, K); bind(u.uSerif, 4, serifTex); gl.uniform2f(u.uView, W, H); gl.uniform1f(u.uF, F); gl.uniform1f(u.uShift, sheet.open - sheet.V); gl.uniform1f(u.uA, flyA); mFly.draw(); gl.disable(gl.BLEND);
  }
}
// Каждой букве — её место в письме. Половина летит с ленты, половина рождается в цветах.
function aimLetter() {
  const rects = [], range = document.createRange(), top = H - sheet.open; sheetEl.style.transform = 'none';
  for (const p of article.children) {
    const node = p.firstChild, fs = parseFloat(getComputedStyle(p).fontSize);
    for (let i = 0; i < node.length; i++) { if (node.data[i] === ' ') continue; range.setStart(node, i); range.setEnd(node, i + 1); rects.push([range.getBoundingClientRect(), fs, node.data[i], p === article.lastChild ? 1000 : 0]); }
  }
  const n = rects.length, a = new Float32Array(n * 12);
  rects.forEach(([q, fs, g, red], i) => {
    let p, size = .045;
    if (i % 3 === 0) p = ribbonAt(i / n, clock);
    else { const r0 = Math.random(), f = flowers[r0 < .5 ? 0 : r0 < .68 ? 1 : r0 < .86 ? 2 : 3], t = Math.random() * TAU, r = Math.sqrt(Math.random()) * f.L * .86; p = V.add(f.c, turn(basis(f.ax), [Math.sin(t) * r, .25 * r, Math.cos(t) * r])); size = .03; }
    const [x, y, k] = project(p, clock), h = size * U * k * 1.72, s = fs / SF, th = SH * s;
    a.set([x, y, h / 1.72, h, q.left + q.width / 2, q.top + top - serifTop * s + th / 2, SW * s, th, gid.get(g), gid.get(g) + red, i / n * .72 + Math.random() * .28, Math.random()], i * 12);
  });
  mFly.update(a); placeSheet();
}

/* ---------- лист с письмом ---------- */
// V — на сколько пикселей лист вытянут снизу. Одно и то же движение пальца достаёт его, разворачивает и потом листает.
const sheet = { V: -40, v: 0, w: 0, h: 0, rest: 90, open: 0, max: 0, panels: 4, fold: 1, crease: 1, tilt: 0, curl: 0, held: null, settling: false };
function measureSheet() {
  sheet.w = sheetEl.offsetWidth; sheet.h = sheetEl.offsetHeight; sheet.panels = Math.max(3, Math.round(sheet.h / 235));
  const css = getComputedStyle(ui), gap = parseFloat(css.getPropertyValue('padding-bottom')) - 26, bar = $('#sound').hidden ? 58 : $('#sound').getBoundingClientRect().bottom + 4;
  sheet.rest = gap; sheet.open = sheet.h < H - bar - 20 ? (H + sheet.h) / 2 : H - bar; sheet.max = Math.max(sheet.open, sheet.h + 14);
}
const placeSheet = () => { sheetEl.style.transform = `translate3d(0,${H - sheet.V}px,0) rotate(${sheet.tilt}rad)`; };
function moveSheet(dt) {
  const s = sheet;
  if (!s.held) {
    let goal = null;
    if (mode === 'letter') {
      if (s.V < s.open) s.settling = true; else if (s.settling && s.V - s.open < 1 && Math.abs(s.v) < 12) s.settling = false;
      goal = s.settling ? s.open : s.V > s.max ? s.max : null; // сначала лист встаёт на место, и только потом его можно листать
    }
    else goal = mode !== 'idle' ? -40 : view.zoom > 1.15 ? s.rest * .42 : s.rest + (calm ? 0 : 10 * Math.max(0, Math.sin(clock * 1.5)) ** 10);
    if (goal === null) { s.V += s.v * dt; s.v *= Math.exp(-2.6 * dt); if (Math.abs(s.v) < 4) s.v = 0; }
    else for (let i = 0; i < 6; i++) { const h = dt / 6; s.v += ((goal - s.V) * 62 - s.v * 12.6) * h; s.V += s.v * h; }
  }
  const u = clamp((s.V - s.rest) / (s.open - s.rest));
  s.crease = mix(s.crease, mode === 'letter' && F > .1 || F > .8 ? 0 : 1, 1 - Math.exp(-dt * 5));
  s.fold = 1.12 * (1 - u) ** .8 * s.crease; s.tilt = -.034 * (1 - smooth(u)) * (1 + .25 * Math.sin(clock * .9)); s.curl = 26 * (1 - u) + 6;
  placeSheet(); $('#toLetter').style.opacity = clamp(1 - u * 3.2);
  const over = clamp((s.V - s.open - 8) / 40), snd = $('#sound'); snd.style.opacity = 1 - over; snd.style.pointerEvents = over > .5 ? 'none' : ''; // над текстом не мешает
}
function openLetter() {
  if (mode !== 'idle') return; mode = 'letter'; resetZoom(); measureSheet(); if (F === 0) aimLetter(); fTarget = 1; show(ui, false); $('#toLetter').tabIndex = -1; buzz('light');
}
function closeLetter() {
  if (mode !== 'letter') return; mode = 'idle'; if (F === 1) aimLetter(); fTarget = 0; article.classList.add('off'); article.setAttribute('aria-hidden', 'true'); show(backEl, false); buzz('light');
}
sheetEl.addEventListener('pointerdown', e => {
  if (sheet.held || mode !== 'idle' && mode !== 'letter') return;
  sheet.held = { id: e.pointerId, y: e.clientY, V: sheet.V, last: e.clientY, at: e.timeStamp, far: 0, inside: mode === 'letter' }; sheet.v = 0; sheet.settling = false; sheetEl.classList.add('held');
  if (!e.target.closest('#toBouquet')) sheetEl.setPointerCapture(e.pointerId);
});
addEventListener('pointermove', e => {
  const s = sheet, d = s.held; if (!d || d.id !== e.pointerId) return;
  const dy = d.y - e.clientY; d.far = Math.max(d.far, Math.abs(dy));
  let V = d.V + dy; if (V > s.max) V = s.max + (V - s.max) * .3; if (V < s.rest) V = s.rest + (V - s.rest) * .4; s.V = V;
  const dt = (e.timeStamp - d.at) / 1000; if (dt > .004) { s.v = mix(s.v, (d.last - e.clientY) / dt, .55); d.last = e.clientY; d.at = e.timeStamp; }
  if (mode === 'idle' && V > mix(s.rest, s.open, .42)) openLetter();
});
const dropSheet = e => {
  const s = sheet, d = s.held; if (!d || d.id !== e.pointerId) return; s.held = null; sheetEl.classList.remove('held');
  if (e.timeStamp - d.at > 90) s.v = 0; s.v = clamp(s.v, -5200, 5200);
  if (e.type === 'pointerup' && d.far < 8) { if (mode === 'idle' && !e.target.closest('#toBouquet')) openLetter(); return; }
  const low = d.inside ? s.open - 110 : mix(s.rest, s.open, .3); // начатое вытягивание не надо доводить до самого верха
  if (mode === 'idle' && (s.v > 420 || s.V > mix(s.rest, s.open, .22))) openLetter();
  else if (mode === 'letter' && (s.V < low && s.v < 500 || s.V < s.open - 12 && s.v < -650)) closeLetter();
};
addEventListener('pointerup', dropSheet); addEventListener('pointercancel', dropSheet);
addEventListener('wheel', e => { if (mode === 'letter') { sheet.v = 0; sheet.settling = false; sheet.V = clamp(sheet.V + e.deltaY, Math.min(sheet.V, sheet.open), sheet.max); } else if (mode === 'idle' && e.deltaY > 0 && e.target.closest('#sheet')) openLetter(); }, { passive: true });
addEventListener('keydown', e => {
  if (mode !== 'letter') return; const page = H * .7, by = { ArrowDown: 260, ArrowUp: -260, PageDown: page * 2.6, PageUp: -page * 2.6 }[e.key];
  if (e.key === 'Escape') closeLetter(); else if (by) { sheet.v = by * 2.6; if (by < 0 && sheet.V <= sheet.open) sheet.v = 0; }
});

/* ---------- музыка ---------- */
// Такт песни — 2,052 с, по нему идут залпы салюта и волны света.
const song = CFG.song && (() => {
  const el = new Audio(); el.loop = true; el.preload = 'auto'; let on = true, begun = false, ready = false;
  const hush = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
  const play = () => el.play().catch(e => console.warn('Песня не заиграла:', e.message));
  const file = fetch(CFG.song.file).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(unseal).then(b => new Promise((ok, no) => {
    el.onloadedmetadata = ok; el.onerror = () => no(new Error('файл не читается')); el.src = URL.createObjectURL(new Blob([b], { type: CFG.song.type || 'audio/mpeg' }));
  })).then(() => { el.currentTime = CFG.song.from; ready = true; });
  return {
    async start() {
      begun = true; const tap = performance.now(); if (!ready) el.src = hush; play(); // iPhone даёт играть только тому, что запущено касанием
      try { await file; if (el.paused && on) { el.currentTime = CFG.song.from + (performance.now() - tap) / 1000; play(); } } catch (e) { console.warn('Песня не загрузилась, играет шкатулка:', e.message); music = box; if (on) box.start(); }
    },
    at: () => begun && ready && !el.paused ? el.currentTime - CFG.song.from : null,
    toggle() { on = !on; on ? play() : el.pause(); return on; },
    hide(h) { if (begun && on) h ? el.pause() : play(); },
  };
})();
// Запасная мелодия: «Auld Lang Syne» на музыкальной шкатулке.
const box = (() => {
  let ac, bus, timer, next = 0, idx = 0, on = true;
  const N = { C: 60, D: 62, F: 65, G: 67, A: 69, c: 72, d: 74 }, tune = [];
  for (const [n, d] of ('C1 F1.5 F.5 F1 A1 G1.5 F.5 G1 A1 F1.5 F.5 A1 c1 d3 d1 c1.5 A.5 A1 F1 G1.5 F.5 G1 A1 F1.5 D.5 D1 C1 F3 d1 ' +
    'c1.5 A.5 A1 F1 G1.5 F.5 G1 d1 c1.5 A.5 A1 c1 d3 d1 c1.5 A.5 A1 F1 G1.5 F.5 G1 A1 F1.5 D.5 D1 C1 F4').split(' ').map(s => [s[0], +s.slice(1)])) tune.push([N[n], d]);
  const F_ = [41, 53, 57, 60], C_ = [36, 52, 55, 60], B_ = [46, 53, 58, 62], half = [F_, C_, F_, B_, F_, C_, B_, F_], bass = [...half, ...half];
  const beat = .70; let pos = -1;
  function bell(m, t, v, len) {
    const f = 440 * 2 ** ((m - 69) / 12);
    for (const [k, g, l] of [[1, 1, 1], [2.001, .28, .6], [4.02, .16, .25], [6.8, .05, .10]]) {
      const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = f * k;
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * g, t + .004); a.gain.exponentialRampToValueAtTime(.0001, t + len * l);
      o.connect(a).connect(bus); o.start(t); o.stop(t + len * l + .05);
    }
  }
  function tick() {
    while (next < ac.currentTime + .6) {
      const [m, d] = tune[idx]; bell(m + 12, next, .30, 2.6);
      for (let b = Math.ceil(pos - 1e-6); b < pos + d - 1e-6; b++) if (b >= 0) { const ch = bass[(b >> 2) % 16], i = b & 3; bell(ch[i] + 12, next + (b - pos) * beat, i ? .075 : .12, 2.2); }
      pos += d; next += d * beat;
      if (++idx === tune.length) { idx = 0; pos = -1; next += beat; }
    }
  }
  return {
    start() {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)(); bus = ac.createGain(); bus.gain.value = .42;
        const dl = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(); dl.delayTime.value = .29; fb.gain.value = .34; lp.frequency.value = 2400;
        bus.connect(ac.destination); bus.connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(ac.destination);
        next = ac.currentTime + 1.2; timer = setInterval(tick, 200); tick();
      } catch (e) { console.warn('Без музыки:', e.message); }
    },
    toggle() { on = !on; if (ac) on ? ac.resume() : ac.suspend(); return on; },
    hide(h) { if (ac && on) h ? ac.suspend() : ac.resume(); },
  };
})();
let music = song || box;

/* ---------- управление ---------- */
const READY = 9;
let mode = 'start', T = 0, clock = 0, last = 0, fTarget = 0, frames = 0, sum = 0, before = 0, settled = false, nextWave = 6.54;
const focusable = (el, on) => el.querySelectorAll('button').forEach(b => b.tabIndex = on ? 0 : -1);
const show = (el, on) => { el.classList.toggle('off', !on); focusable(el, on); };
const buzz = k => { try { Telegram.WebApp.HapticFeedback.impactOccurred(k); } catch { /* вне Telegram вибрации нет */ } };
$('#go').onclick = () => {
  if (mode !== 'start') return; mode = 'intro'; T = calm ? READY : 0; music.start(); buzz('medium');
  show(startEl, false); $('#sound').hidden = false; setTimeout(() => startEl.hidden = true, 800);
};
$('#sound').onclick = e => e.currentTarget.setAttribute('aria-pressed', music.toggle());
$('#toLetter').onclick = openLetter;
$('#toBouquet').onclick = closeLetter;
document.addEventListener('visibilitychange', () => music.hide(document.hidden));

let zoomTo = null;
function limitPan() { const m = (view.zoom - 1) / 2; view.x = clamp(view.x, -W * m, W * m); view.y = clamp(view.y, -H * m, H * m); }
function zoomAt(z, px, py) {
  z = clamp(z, 1, 7); const k = z / view.zoom, x = px - W / 2, y = py - H / 2;
  view.x = x - (x - view.x) * k; view.y = y - (y - view.y) * k; view.zoom = z; limitPan();
}
function resetZoom() { zoomTo = { z: 1, x: W / 2, y: H / 2 }; }
const ptr = new Map(); let tap = 0, moved = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; view.held = true; zoomTo = null; });
canvas.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p || mode !== 'idle') return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 2) {
    const o = [...ptr].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
    view.x += dx / 2; view.y += dy / 2; zoomAt(view.zoom * d1 / Math.max(20, d0), (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2);
  } else if (view.zoom > 1.05) { view.x += dx; view.y += dy; limitPan(); }
  else { view.dragYaw += dx / W * 3.2; view.dragPitch = clamp(view.dragPitch + dy / H * 1.4, -.3, .45); }
  p[0] = e.clientX; p[1] = e.clientY;
});
const lift_ = e => {
  if (!ptr.delete(e.pointerId)) return; view.held = ptr.size > 0;
  if (e.type === 'pointerup' && moved < 8 && mode === 'letter' && F === 1) return closeLetter(); // касание мимо листа
  if (e.type === 'pointerup' && !ptr.size && moved < 8 && mode === 'idle') {
    const now = performance.now();
    if (now - tap < 330) { zoomTo = view.zoom > 1.3 ? { z: 1, x: W / 2, y: H / 2 } : { z: 4, x: e.clientX, y: e.clientY }; tap = 0; } else { tap = now; waveAt = clock; }
  }
};
canvas.addEventListener('pointerup', lift_); canvas.addEventListener('pointercancel', lift_);
canvas.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'idle') { zoomTo = null; zoomAt(view.zoom * Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); } }, { passive: false });

let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { fit(); view.zoom = 1; view.x = view.y = 0; if (F > 0) aimLetter(); }, 120); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });

function step(dt) {
  clock += dt;
  if (mode !== 'start') T += dt;
  const heard = music.at?.(); if (heard != null && Math.abs(heard - T) < .8) T += (heard - T) * Math.min(1, dt * 1.5); // картинка держится за песню
  if (mode === 'intro' && T >= READY) { mode = 'idle'; measureSheet(); show(ui, true); $('#toLetter').tabIndex = 0; }
  if (T > nextWave && F === 0) { waveAt = clock; while (nextWave < T) nextWave += 8.208; }
  if (F !== fTarget) {
    const was = F; F = clamp(F + Math.sign(fTarget - F) * dt / (calm ? .5 : 3.6));
    if (was < .93 && F >= .93) { article.classList.remove('off'); article.removeAttribute('aria-hidden'); show(backEl, true); }
    if (F === 0) { show(ui, true); $('#toLetter').tabIndex = 0; waveAt = clock; }
  }
  if (!view.held) { // отпущенные цветы сами поворачиваются лицом
    view.dragYaw = ((view.dragYaw + Math.PI) % TAU + TAU) % TAU - Math.PI; const k = Math.exp(-dt * 1.2); view.dragYaw *= k; view.dragPitch *= k;
  }
  moveSheet(dt);
  hint.style.opacity = view.zoom > 1.15 || mode !== 'idle' || sheet.V > sheet.rest + 24 ? 0 : 1;
  if (zoomTo) { const z = view.zoom * Math.pow(zoomTo.z / view.zoom, 1 - Math.exp(-dt * 5)); zoomAt(z, zoomTo.x, zoomTo.y); if (Math.abs(z - zoomTo.z) < .01) { zoomAt(zoomTo.z, zoomTo.x, zoomTo.y); if (zoomTo.z === 1) view.x = view.y = 0; zoomTo = null; } }
}
const refit = () => { fit(); if (F > 0 && F < 1) aimLetter(); };
function loop(now) {
  const raw = (now - last) / 1000; last = now; step(Math.min(raw, .12));
  // Телефон не успевает — ступенью снижаем внутреннее разрешение света. Не помогло (экран сам держит 30 кадров) — возвращаем.
  if (!settled && mode !== 'start' && raw < .5) {
    sum += raw;
    if (++frames === 40) {
      const avg = sum / frames; frames = sum = 0;
      if (before && avg > before * .88) { level--; settled = true; refit(); }
      else if (avg > .024 && level < 3) { before = avg; level++; refit(); }
      else before = 0;
    }
  }
  draw(T, clock); requestAnimationFrame(loop);
}
fit();
{ // Пока открыт первый экран, примеряемся к видеокарте на полной сцене, чтобы не менять чёткость посреди цветения.
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  draw(14, 14); sync(); const t = performance.now(); draw(14.1, 14.1); draw(14.2, 14.2); sync(); const ms = (performance.now() - t) / 2;
  level = ms > 110 ? 3 : ms > 55 ? 2 : ms > 28 ? 1 : 0; if (level) fit();
}
requestAnimationFrame(t => { last = t; loop(t); });
})();
