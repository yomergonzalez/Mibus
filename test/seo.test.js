const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const PAGINAS = ['bus-personas-ciegas', 'asistentes-ia'];

test('seo: cada página está en el sitemap, enlazada desde la app y con su canonical', () => {
  const mapa = lee('sitemap.xml'), app = lee('index.html');
  for (const p of PAGINAS) {
    const url = 'https://corunauta.es/' + p + '/', html = lee(p + '/index.html');
    assert.ok(mapa.includes('<loc>' + url + '</loc>'), p);
    assert.ok(app.includes('href="' + p + '/"'), p);
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'), p);
    assert.equal(html.match(/<h1/g).length, 1, p);
  }
});

test('seo: los enlaces internos de las páginas existen', () => {
  for (const p of PAGINAS) {
    for (const [, href] of lee(p + '/index.html').matchAll(/href="(\.\.\/[^"]*)"/g)) {
      const f = path.join(__dirname, '..', p, href.split('?')[0]);
      assert.ok(fs.existsSync(href.split('?')[0].endsWith('/') ? path.join(f, 'index.html') : f), p + ' → ' + href);
    }
  }
});

test('agentes: llms.txt y la página nombran las herramientas que tiene /mcp/public, ni más ni menos', () => {
  const w = lee('cloudflare/worker.js');
  const pub = [...w.slice(w.indexOf('// MCP PÚBLICO')).matchAll(/^    name: "([a-z_]+)"/gm)].map((m) => m[1]).sort();
  assert.ok(pub.length >= 5);
  const llms = [...lee('llms.txt').matchAll(/^- ([a-z]+_[a-z]+):/gm)].map((m) => m[1]).sort();
  const pag = [...lee('asistentes-ia/index.html').matchAll(/<code>([a-z]+_[a-z]+)<\/code>/g)].map((m) => m[1]).sort();
  assert.deepEqual(llms, pub);
  assert.deepEqual(pag, pub);
  const url = JSON.parse(lee('server.json')).remotes[0].url;
  assert.ok(lee('llms.txt').includes(url) && lee('asistentes-ia/index.html').includes(url));
});
