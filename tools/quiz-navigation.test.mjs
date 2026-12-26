// node --test tools/quiz-navigation.test.mjs (Node 22+). Drive the production
// page handlers with a minimal DOM, local storage, and a deterministic clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';

const read = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url)));
const questions = read('questions.json');
const copy = read('copy.json');
let instance = 0;

class Element {
  value = '';
  style = {};
  classList = new Set();
  listeners = new Map();
  children = [];
  constructor() { this.classList.remove = this.classList.delete; }
  set innerHTML(value) { this.children = []; }
  appendChild(child) { this.children.push(child); child.parentElement = this; }
  querySelectorAll(selector) { assert.equal(selector, '.option'); return this.children; }
  addEventListener(event, fn) { this.listeners.set(event, fn); }
  click() { assert.ok(this.listeners.has('click')); if (!this.disabled) this.listeners.get('click')(); }
}

async function page(t) {
  const els = new Map();
  const el = id => { if (!els.has(id)) els.set(id, new Element()); return els.get(id); };
  const store = new Map();
  let reports = 0;
  const globals = {
    document: { getElementById: el, createElement: () => new Element(),
      querySelectorAll: () => ['screen-intro','screen-quiz','screen-report'].map(el) },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k,v) => {
      store.set(k,v); if (k === 'psy_share_v1') reports++;
    } },
    location: { search: '' },
    window: { scrollTo() {} },
    fetch: async url => ({ json: async () => {
      if (url === './data/questions.json') return questions;
      assert.equal(url, './data/copy.json'); return copy;
    } }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await import('../app.js?navigation=' + ++instance);
  await setImmediate();
  el('startBtn').click();
  return { el, pick: i => el('options').children[i].click(),
    wait: (ms = 240) => t.mock.timers.tick(ms), at: n => assert.equal(el('qindex').textContent, '第 ' + n + ' 题'),
    answers: () => JSON.parse(store.get('psy_mvp_v1')).answers, reports: () => reports };
}

test('a single selection persists and advances one question', async t => {
  const p = await page(t);
  p.pick(1); p.at(1); p.wait(); p.at(2);
  assert.deepEqual(p.answers(), { [questions.questions[0].id]: questions.meta.likert[1].value });
});
test('rapid changes keep the last answer and advance only once', async t => {
  const p = await page(t);
  p.pick(0); p.pick(3); p.wait(); p.at(2);
  assert.deepEqual(p.answers(), { [questions.questions[0].id]: questions.meta.likert[3].value });
});
test('three taps on the same option do not skip unanswered questions', async t => {
  const p = await page(t);
  p.pick(2); p.pick(2); p.pick(2); p.wait(); p.at(2);
  assert.equal(Object.keys(p.answers()).length, 1);
});
test('a changed answer gets its own full 240ms window', async t => {
  const p = await page(t);
  p.pick(0); p.wait(200); p.pick(4); p.wait(40); p.at(1);
  assert.equal(p.answers()[questions.questions[0].id], questions.meta.likert[4].value);
  p.wait(199); p.at(1); p.wait(1); p.at(2); p.wait(); p.at(2);
});
test('previous cancels the pending advance without erasing either answer', async t => {
  const p = await page(t);
  p.pick(1); p.wait(); p.pick(2); p.el('prevBtn').click(); p.at(1); p.wait(); p.at(1);
  assert.equal(Object.keys(p.answers()).length, 2);
  p.pick(3); p.wait(); p.at(2);
});
test('restart cancels the old timer and keeps the new attempt at question one', async t => {
  const p = await page(t);
  p.pick(2); p.el('restartBtn').click(); p.wait(); p.at(1);
  assert.deepEqual(p.answers(), {});
  p.pick(1); p.wait(); p.at(2);
});
test('a double tap on the last question writes the completed report only once', async t => {
  const p = await page(t);
  for (let n = 1; n < questions.questions.length; n++) { p.pick(2); p.wait(); }
  p.at(35); p.pick(1); p.pick(3); p.wait();
  assert.ok(p.el('screen-report').classList.has('is-active'));
  assert.equal(p.reports(), 1);
  assert.equal(Object.keys(p.answers()).length, 35);
  assert.equal(p.answers()[questions.questions.at(-1).id], questions.meta.likert[3].value);
});
