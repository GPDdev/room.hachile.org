import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const locales = {zh:'zh-Hans',fz:'zh-Hant',en:'en',ja:'ja',ko:'ko',de:'de',fr:'fr',it:'it'};
const folder = code => code === 'zh' ? '/' : '/' + code + '/';
const read = name => readFileSync(new URL('../docs/' + name,import.meta.url),'utf8');
test('each locale points to all eight local paths and carries its own translations', () => {
  for (const [code,lang] of Object.entries(locales)) {
    const page = read(folder(code).slice(1) + 'index.html');
    assert.ok(page.includes('<html lang="' + lang + '">'));
    assert.ok(page.includes('rel="canonical" href="https://room.hachile.org' + folder(code) + '"'));
    const dict = JSON.parse(read('lang/' + code + '.json'));
    const data = page.match(/<script id="i18n" type="application\/json">(.+)<\/script>/)[1];
    assert.deepEqual(JSON.parse(data),dict);
    assert.ok(page.includes('id="unigun"'));
    assert.match(dict.privacy, /UniGun/);
    assert.ok(page.includes('href="./terms.html"'));
    assert.match(read(folder(code).slice(1) + 'terms.html'), /UniGun/);
    assert.equal(page.match(/aria-current="page"/g).length,1);
    for (const [id,tag] of Object.entries(locales)) {
      assert.ok(page.includes('<a href="' + folder(id) + '" lang="' + tag + '"'));
    }
    for (const [,href] of page.matchAll(/<a href="([^"]+)"/g)) {
      assert.ok(href === './terms.html' || Object.keys(locales).map(folder).includes(href));
    }
  }
});
