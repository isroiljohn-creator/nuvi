// Interfeysda osilib qolgan tugma, forma, maydon, havola yoki belgi boʻlmasin.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const P = new URL('../public/', import.meta.url), src = f => fs.readFileSync(new URL(f, P), 'utf8'), UI = ['app.js', 'ui.js', 'sales.js', 'learn.js', 'manage.js', 'sites.js', 'more.js', 'guruh.js', 'dars.js', 'ru.js', 'ish.js', 'bot.js', 'amo.js', 'start.js'], all = UI.map(src).join('\n');
const uses = (...re) => [...new Set(re.flatMap(r => [...all.matchAll(r)].map(m => m[1])))].filter(x => x && !/[${]/.test(x));
const keys = name => { // const X={ ... } ichidagi kalitlar
  const i = all.indexOf(`const ${name}={`); assert.ok(i > 0, name); let d = 0, out = [], j = all.indexOf('{', i), tok = '', q = null; const st = [];
  for (; j < all.length; j++) { const c = all[j]; if (q) { if (c === '\\') { j++; continue; } if (q === '`' && c === '$' && all[j + 1] === '{') { st.push(['`', d]); q = null; j++; d++; continue; } if (c === q) q = null; continue; }
    if (c === '/' && all[j + 1] === '*') { j = all.indexOf('*/', j) + 1; continue; } if (c === '/' && /[(,=:!&|?]/.test(all.slice(0, j).trimEnd().at(-1))) { let k = j + 1, cls = false; while (all[k] !== '/' || cls) { if (all[k] === '\\') k++; else if (all[k] === '[') cls = true; else if (all[k] === ']') cls = false; k++; } j = k; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; } if ('{[('.includes(c)) { d++; tok = ''; continue; } if ('}])'.includes(c)) { d--; if (st.length && st.at(-1)[1] === d && c === '}') { q = st.pop()[0]; } if (!d) break; continue; }
    if (d === 1) { if (c === ',') tok = ''; else if (c === ':') { if (/^\s*\w+$/.test(tok)) out.push(tok.trim()); tok = ' :'; } else if (!tok.startsWith(' :')) tok += c; } }
  return out; };
const more = n => [...all.matchAll(new RegExp(`\\b${n}\\.(\\w+)=`, 'g'))].map(m => m[1]);
const has = (used, have, extra = []) => assert.deepEqual(used.filter(x => !have.includes(x) && !extra.includes(x)), []);
test('har bir tugmaning ishlovchisi bor', () => has(uses(/data-a="([\w]+)"/g, /\ba:'(\w+)'/g), [...keys('A'), ...keys('M'), 'go', 'close', 'mclose', 'copy', 'vstart', 'ask', ...[...all.matchAll(/\b[AM]\.(\w+)=/g)].map(m => m[1])], ['mypay']));
test('har bir formaning ishlovchisi bor', () => has(uses(/data-f="(\w+)"/g), [...keys('F'), ...more('MF'), 'reply', 'note']));
test('har bir maydonning ishlovchisi bor', () => has(uses(/data-c="(\w+)[":]/g), [...keys('C'), ...more('MC')]));
test('har bir belgi chizilgan', () => { const c = {}; vm.createContext(c); vm.runInContext(src('brand.js') + ';this.IC=IC', c); has(uses(/ic\('(\w+)'\)/g), Object.keys(c.IC)); });
test('har bir ichki havola mavjud sahifaga olib boradi', () => { const v = [...all.matchAll(/V(?:\.|\[')([\w]+\/?)(?:'\])?=/g)].map(m => m[1]), x = [...all.matchAll(/\bX\.(\w+)=/g)].map(m => m[1]); has(uses(/href="#([\w]+)/g, /h:'([\w]+)[/']/g, /go\('([\w]+)/g), v); has(uses(/sozlama\/(\w+)/g), x); });
test('oʻzbekcha belgilar toʻgʻri: oʻ, gʻ, ʼ', () => { const s = all + src('privacy.html') + ['api', 'core', 'learn', 'hooks', 'auth', 'events', 'mcp', 'integrations', 'ai', 'util', 'cohort', 'exam', 'work', 'rop'].map(f => fs.readFileSync(new URL(`../server/${f}.js`, import.meta.url), 'utf8')).join(''); assert.deepEqual([...new Set((s.match(/\b\w*[oOgG]['’`]\w+/g) || []).filter(w => !/^(o|g)'/.test(w)))].slice(0, 5), []); });
test('tarixdagi har bir amal odam tilida', () => { const c = {}, m = src('manage.js'), i = m.indexOf('const ACT='); vm.createContext(c); vm.runInContext(m.slice(i, m.indexOf(';\n', i)) + ';this.o=ACT', c); const acts = ['api', 'core', 'learn', 'sites', 'cohort', 'exam', 'work', 'rop'].flatMap(f => [...fs.readFileSync(new URL(`../server/${f}.js`, import.meta.url), 'utf8').matchAll(/audit\([\w.]+, '(\w+)'/g)].map(x => x[1])); has([...new Set(acts)], Object.keys(c.o)); });
