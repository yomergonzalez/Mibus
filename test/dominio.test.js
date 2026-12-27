// El Worker lee la web y los horarios de GitHub Pages. La dirección github.io lleva el nombre del repo y no
// redirige si se renombra: el 27-12-2026 dejó los horarios vacíos («No hay más buses ese día»). Va el dominio propio.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('el Worker y la web leen de corunauta.es, no de github.io/<repo>', () => {
  const base = 'https://' + lee('CNAME').trim() + '/';
  const w = lee('cloudflare/worker.js');
  assert.ok(w.includes("var APP_URL = '" + base + "'"));
  assert.ok(w.includes('var GTFS_BASE = "' + base + 'gtfs/"'));
  for (const f of ['cloudflare/worker.js', 'index.html']) assert.doesNotMatch(lee(f), /github\.io\/\w/, f);
});
