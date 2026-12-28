// ¿Cuánta gente a la vez ve la hora real? Simulación, sin red: nunca llama a iTranvías.
//
//   node tools/simula-cupo.mjs                      → el worker.js del repo
//   git show main:cloudflare/worker.js > /tmp/antes.js
//   node tools/simula-cupo.mjs /tmp/antes.js        → lo compara con ese otro
//
// Ejecuta el worker.js de verdad con un reloj simulado, un D1 en memoria (node:sqlite) y un iTranvías
// falso que cumple sus límites (1/s, 4/min, 199/h, 1.999/día) y contesta 429 si se pasan.
// Supuestos, a la vista para poder cambiarlos:
// - La gente llega al azar, mira la app SESION min de media y elige parada según los buses que pasan
//   por ella (gtfs/). El 35 % mira 1 parada, el 35 % 2 y el 30 % 3, vecinas entre sí.
// - La web pregunta cada 30 s, y otra vez a los 8 s si solo hay horario (como refresh() en index.html).
// - Dos copias del Worker (isolates) se reparten las peticiones. ISOLATES=1 lo cambia.
// - iTranvías cuenta los últimos 60 s, los últimos 60 min… No sabemos si es así o por minuto de reloj:
//   VENTANA=reloj prueba lo segundo, que perdona más.
// Mide dos horas de un martes por la tarde, después de media hora de calentamiento.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SESION = 3, ISOLATES = Number(process.env.ISOLATES || 2), RELOJ = process.env.VENTANA === 'reloj', SEMILLAS = [1, 2, 3];
const GENTE = (process.env.GENTE || '1,2,3,4,5,6,8,10,20').split(',').map(Number);
const INICIO = Date.UTC(2026, 11, 29, 16, 0), CALIENTA = 30 * 60e3, DURA = 120 * 60e3;

// ---------- Reloj simulado ----------
const RD = globalThis.Date, realImmediate = setImmediate;
let ahora = INICIO, cola = [], nEv = 0;
globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(ahora); } static now() { return ahora; } };
function en(ms, fn) { const e = { t: ahora + Math.max(0, ms), n: nEv++, fn }; cola.push(e); return e; }
globalThis.setTimeout = (fn, ms = 0) => en(ms, fn);
globalThis.clearTimeout = (e) => { cola = cola.filter((x) => x !== e); };
async function corre(hasta) {
  for (;;) {
    await new Promise((r) => realImmediate(r)); // que acaben las promesas pendientes
    let k = -1;
    for (let i = 0; i < cola.length; i++) if (k < 0 || cola[i].t < cola[k].t || (cola[i].t === cola[k].t && cola[i].n < cola[k].n)) k = i;
    if (k < 0 || cola[k].t > hasta) return;
    const [e] = cola.splice(k, 1);
    ahora = Math.max(ahora, e.t);
    e.fn();
  }
}
function azar(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let rnd = azar(1);
Math.random = () => rnd();

// ---------- D1 en memoria ----------
function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, args = []) => ({
    bind: (...a) => st(sql, a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { db.prepare(sql).run(...args); return {}; }
  });
  return { prepare: (sql) => st(sql), async batch(l) { const out = []; for (const s of l) out.push(await s.all()); return out; } };
}

// ---------- Paradas y su horario ----------
const leido = new Map();
const lee = (f) => { if (!leido.has(f)) leido.set(f, fs.existsSync(path.join(REPO, f)) ? fs.readFileSync(path.join(REPO, f), 'utf8') : null); return leido.get(f); };
const idx = JSON.parse(lee('gtfs/index.json')), meta = JSON.parse(lee('gtfs/meta.json'));
// Con un gtfs/ nuevo que ya no cubra ese día, vale cualquier laborable: los buses falsos salen de aquí.
const TIPOS = (idx.dias['20261229'] || Object.values(idx.dias)[0]).map(String);
const paradas = [];
for (const f of fs.readdirSync(path.join(REPO, 'gtfs/stops'))) {
  const p = JSON.parse(lee('gtfs/stops/' + f)), pasos = [];
  for (const l in p.l) for (const t of TIPOS) for (const m of p.l[l][t] || []) if (m >= 960 && m < 1200) pasos.push([Number(l), m]);
  if (pasos.length && meta.pos[p.id]) paradas.push({ id: p.id, pos: meta.pos[p.id], pasos });
}
const total = paradas.reduce((a, p) => a + p.pasos.length, 0);
function eligeParadas() {
  let x = rnd() * total, p = paradas[0];
  for (p of paradas) if ((x -= p.pasos.length) < 0) break;
  const d = (q) => Math.hypot(q.pos[0] - p.pos[0], (q.pos[1] - p.pos[1]) * 0.73);
  const y = rnd(), n = y < 0.35 ? 1 : y < 0.7 ? 2 : 3;
  return [p, ...paradas.filter((q) => q !== p).sort((a, b) => d(a) - d(b)).slice(0, n - 1)].map((q) => q.id);
}

// ---------- iTranvías falso ----------
let llamadas = [], e429 = 0;
function itranvias(id) {
  const t = ahora, n = (ms) => llamadas.filter((x) => (RELOJ ? Math.floor(x / ms) === Math.floor(t / ms) : x > t - ms)).length;
  if (n(1000) >= 1 || n(60e3) >= 4 || n(3600e3) >= 199 || n(86400e3) >= 1999) { e429++; return new Response('429 Too Many Requests', { status: 429 }); }
  llamadas.push(t);
  const min = 17 * 60 + (t - INICIO) / 60000, lineas = {};
  const p = paradas.find((x) => x.id === id);
  for (const [l, m] of p ? p.pasos : []) {
    const falta = m + ((m * 7 + l) % 5) - 1 - min; // cada bus, entre 1 min antes y 3 después de su hora
    if (falta >= 0 && falta <= 40) (lineas[l] = lineas[l] || []).push({ bus: l + m, tiempo: String(Math.floor(falta)), distancia: '0' });
  }
  return Response.json({ buses: { parada: id, lineas: Object.entries(lineas).map(([l, buses]) => ({ linea: Number(l), buses: buses.slice(0, 3) })) } });
}
globalThis.fetch = async (u) => {
  u = String(u);
  const g = u.match(/\/(gtfs\/.+\.json)/);
  if (g) { const t = lee(g[1]); return t ? new Response(t) : new Response('', { status: 404 }); }
  if (!u.startsWith('https://itranvias.com/')) throw new Error('sin red: ' + u);
  await new Promise((r) => en(30 + rnd() * 120, r)); // la ida
  const r = itranvias(Number(new URL(u).searchParams.get('dato')));
  await new Promise((r) => en(200 + rnd() * 400, r)); // la vuelta
  return r;
};

// ---------- Una prueba: tanta gente a la vez ----------
let nMod = 0;
async function prueba(fichero, gente, semilla) {
  rnd = azar(semilla * 1000 + gente); ahora = INICIO; cola = []; llamadas = []; e429 = 0;
  const env = { DB: d1() }, ws = [];
  for (let i = 0; i < ISOLATES; i++) ws.push((await import(pathToFileURL(fichero).href + '?v=' + nMod++)).default);
  const fin = INICIO + CALIENTA + DURA, c = { real: 0, aprox: 0, horario: 0, vistas: 0, primeras: 0 }, distintas = new Set();
  const exp = (m) => -Math.log(1 - rnd()) * m;

  function persona() {
    const ids = eligeParadas(), hasta = ahora + exp(SESION * 60e3);
    let dato = null, reintento = false;
    const pide = async () => {
      if (ahora > hasta) return;
      const rs = await Promise.all(ids.map((id, i) => ws[Math.floor(rnd() * ISOLATES)]
        .fetch(new Request('https://w/api/stop?id=' + id + (i ? '&sec=1' : '')), env, { waitUntil() {} }).then((r) => r.json()).catch(() => ({ error: 1 }))));
      const j = rs[0], era = dato;
      dato = j.error ? { prog: true } : { prog: !!j.programado, desde: j.at - (j.edad_s || 0) * 1000 };
      if (ahora > INICIO + CALIENTA && !era) { c.vistas++; if (!dato.prog && ahora - dato.desde <= 180e3) c.primeras++; distintas.add(ids[0]); }
      if (rs.some((x) => x.programado || x.error) && !reintento) { reintento = true; en(8000, pide); } else if (!rs.some((x) => x.programado || x.error)) reintento = false;
    };
    const cada = () => { if (ahora > hasta) return; pide(); en(30e3, cada); };
    const mira = () => {
      if (ahora > hasta || ahora > fin) return;
      if (dato && ahora > INICIO + CALIENTA) c[dato.prog ? 'horario' : ahora - dato.desde <= 180e3 ? 'real' : 'aprox']++;
      en(5000, mira);
    };
    cada(); mira();
  }
  const llega = () => { if (ahora > fin) return; persona(); en(exp(SESION * 60e3 / gente), llega); };
  en(0, llega);
  await corre(fin);
  const n = c.real + c.aprox + c.horario || 1;
  let pico = 0;
  for (let i = 0; i < llamadas.length; i++) pico = Math.max(pico, llamadas.filter((t) => t >= llamadas[i] && t < llamadas[i] + 60e3).length);
  return { real: c.real / n, aprox: c.aprox / n, horario: c.horario / n, primera: c.primeras / (c.vistas || 1), hora: llamadas.length / (fin - INICIO) * 3600e3, pico, e429 };
}

// ---------- Cada cantidad de gente, en su proceso, tantos a la vez como núcleos ----------
if (process.env.UNA) {
  const [f, g] = JSON.parse(process.env.UNA), rs = [];
  for (const s of SEMILLAS) rs.push(await prueba(f, g, s));
  console.log(JSON.stringify(rs));
  process.exit(0);
}
const pct = (x) => Math.round(x * 100) + ' %';
const ficheros = [...process.argv.slice(2), path.join(REPO, 'cloudflare/worker.js')].map((f) => {
  // Copia .mjs: fuera del repo un .js se cargaría como CommonJS.
  const copia = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'simula-')), 'w.mjs');
  fs.copyFileSync(f, copia);
  return { f, copia, res: {} };
});
const tareas = GENTE.flatMap((g) => ficheros.map((x) => [x, g])).sort((a, b) => b[1] - a[1]);
const una = (x, g) => new Promise((ok, mal) => execFile(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)],
  { env: { ...process.env, UNA: JSON.stringify([x.copia, g]) } }, (e, out) => { if (e) mal(e); else { x.res[g] = JSON.parse(out); ok(); } }));
await Promise.all(Array.from({ length: os.availableParallelism() }, async () => { while (tareas.length) await una(...tareas.shift()); }));
for (const { f, res } of ficheros) {
  console.log('\n' + f + '\ngente  hora real  aprox.  horario  al abrir  consultas/h  máx/min  429');
  let aguanta = 0, sigue = true;
  for (const g of GENTE) {
    const rs = res[g], m = (k) => rs.reduce((a, r) => a + r[k], 0) / rs.length;
    if (sigue && m('real') >= 0.9) aguanta = g; else sigue = false;
    console.log(String(g).padStart(5), pct(m('real')).padStart(10), pct(m('aprox')).padStart(7), pct(m('horario')).padStart(8), pct(m('primera')).padStart(9),
      String(Math.round(m('hora'))).padStart(12), String(Math.max(...rs.map((r) => r.pico))).padStart(8), String(rs.reduce((a, r) => a + r.e429, 0)).padStart(4));
  }
  console.log('Con hora real el 90 % del tiempo o más: hasta ' + aguanta + ' personas a la vez.');
}
