import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { icon } from '../docs/icons.js';
import { rooms } from '../docs/rooms.js';

const languages = [
  ['zh','zh-Hans','简体中文'], ['fz','zh-Hant','繁體中文'], ['en','en','English'],
  ['ja','ja','日本語'], ['ko','ko','한국어'], ['de','de','Deutsch'],
  ['fr','fr','Français'], ['it','it','Italiano']
];
const root = new URL('../docs/', import.meta.url);
const template = readFileSync(new URL('page.html', import.meta.url), 'utf8');
const read = key => JSON.parse(readFileSync(new URL('lang/' + key + '.json', root), 'utf8'));
const folder = key => key === 'zh' ? '/' : '/' + key + '/';
const origin = 'https://room.hachile.org';
const reference = read('en');
const placeholders = text => (text.match(/{\w+}/g) || []).sort().join();
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

for (const [key, lang, name] of languages) {
  const strings = read(key);
  for (const [field, value] of Object.entries(reference)) {
    if (!strings[field]?.trim() || placeholders(value) !== placeholders(strings[field])) {
      throw new Error('Invalid translation: ' + key + '.' + field);
    }
  }
  const languageList = languages.map(([code, tag, label]) =>
    `<a href="${folder(code)}" lang="${tag}" hreflang="${tag}"${code === key ? ' aria-current="page"' : ''}>${label}${code === key ? icon('check') : ''}</a>`
  ).join('\n');
  const alternates = languages.map(([code, tag]) =>
    `<link rel="alternate" hreflang="${tag}" href="${origin}${folder(code)}">`
  ).join('\n  ');
  const data = { noticeTitle: {"zh": "使用条款与隐私说明", "fz": "使用條款與隱私說明", "en": "Terms and privacy", "ja": "利用規約とプライバシー", "ko": "이용약관 및 개인정보 처리 안내", "de": "Nutzungsbedingungen und Datenschutz", "fr": "Conditions et confidentialité", "it": "Condizioni e privacy"}[key],
    lang, localeName: name, languageList, alternates, canonical: origin + folder(key), localPath: folder(key),
    dictionary: JSON.stringify(strings).replaceAll('<','\\u003c'),
    campuses: ['siping','jiading'].map(code => `<option value="${code}">${escape(strings[code])}</option>`).join(''),
    buildings: [...new Set(rooms.map(r => r.building))].map(code =>
      `<option value="${code}">${escape(strings[code])}</option>`).join('')
  };
  const html = template.replace(/{{(\w+)(?::(\w+))?}}/g, (_, token, value) => {
    if (token === 'icon') return icon(value);
    if (Object.hasOwn(data, token)) return data[token];
    if (!Object.hasOwn(strings, token)) throw new Error('Unknown token: ' + token);
    return escape(strings[token]);
  });
  const path = new URL(folder(key).slice(1), root);
  mkdirSync(path, { recursive: true });
  writeFileSync(new URL('index.html', path), html);
}
console.log('Built', languages.length, 'languages for', rooms.length, 'spaces.');
