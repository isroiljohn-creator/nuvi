import test from 'node:test'; import assert from 'node:assert/strict';
import { access, RULES } from '../server/access.js';
const L = Array.from({ length: 24 }, (_, i) => ({ module: Math.floor(i / 4) })), now = Date.parse('2026-12-20'), P = 4800000;
const o = (x, r = {}) => access({ price: P, paid: 0, ...x }, L, { ...RULES, ...r }, now).open;
test('toʻlov ulushi', () => { assert.equal(o({}), 2); assert.equal(o({ paid: 2400000 }), 12); assert.equal(o({ paid: P }), 24); assert.equal(o({ paid: 799999 }), 2); assert.equal(o({ paid: 1600000 }), 8); });
test('faqat toʻliq', () => { assert.equal(o({ paid: 4799999 }, { mode: 'toliq' }), 2); assert.equal(o({ paid: P }, { mode: 'toliq' }), 24); });
test('kechikish: 3 kun imtiyoz', () => { const d = n => new Date(now - n * 864e5); assert.equal(o({ paid: 2400000, due_at: d(3) }), 12); assert.equal(o({ paid: 2400000, due_at: d(4) }), 2); assert.equal(o({ paid: 2400000, due_at: d(4) }, { late: false }), 12); assert.equal(o({ paid: P, due_at: d(40) }), 24); });
test('qoʻlda belgilash ustun', () => { assert.equal(o({ override: 'open' }), 24); assert.equal(o({ paid: P, override: 'close' }), 0); });
