// Run offline with node --test tests/scheduler.test.cjs.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');
const sources = ['vendor/ts-fsrs.min.js', 'scheduler.js']
  .map(name => readFileSync(join(__dirname, '../src', name), 'utf8')).join('\n');
const schedule = vm.runInThisContext('(() => {\n"use strict";\n' + sources + '\nreturn scheduleReview; })()');
const start = Date.UTC(2026, 0, 5, 7);
const minute = 60_000, day = 1440 * minute;

// Fixtures from npm ts-fsrs@6.0.1, independent of the bundled definition:
// await DefaultScheduler({version:'FSRS-7', desiredRetention:.95, allowModelOverride:false}).
// Start with newCard({now:new Date(start)}) then call review at the previous
// dueAt + delay, using [Rating.Again, Rating.Good, Rating.Easy, Rating.Hard].
function compare(history) {
  let previous;
  for (const [grade, delay, interval, s, q, d, a, i] of history) {
    const now = (previous?.d ?? start) + delay;
    const next = schedule(previous, grade, now, 0);
    assert.deepEqual(next, {d:now + interval, f:{v:7, s, q, d, a, i, t:now}});
    previous = JSON.parse(JSON.stringify(next));
  }
}

test('all four grades on a new card match FSRS-7', () => {
  compare([[0, 0, 60000, 0.1104, 0.08832, 6.1686, 1, 0]]);
  compare([[1, 0, 600000, 3.9221, 3.13768, 3.53072398, 1, 1]]);
  compare([[2, 0, 1136426609, 11.7841, 9.42728, 1, 2, 0]]);
  compare([[3, 0, 330000, 2.2395, 1.7916, 5.26127831, 1, 0]]);
});

test('learning, delayed reviews, lapses and relearning match the reference after a save/load', () => {
  compare([
    [1, 0, 600000, 3.9221, 3.13768, 3.53072398, 1, 1],
    [1, 0, 147709452, 5.69148946, 32.23815599, 3.49771674, 2, 0],
    [3, 900000, 162673661, 8.85646697, 150.36502896, 6.09766451, 2, 0],
    [2, 0, 599672771, 13.87610222, 295.11945773, 4.45902198, 2, 0],
    [0, day, 600000, 2.97233949, 0.89096201, 9.11186822, 3, 0],
    [1, 0, day, 3.96096262, 9.2211054, 9.02304954, 2, 0],
    [2, day, 3 * day, 6.81364713, 59.62311738, 8.53957427, 2, 0],
    [1, 0, 2 * day, 11.13207056, 135.25023806, 8.45647853, 2, 0]
  ]);
});

test('extra practice never delays a review, and only the first miss triggers relearning', () => {
  const previous = Object.freeze(schedule(undefined, 2, start));
  Object.freeze(previous.f);
  for (const grade of [1, 2, 3]) assert.deepEqual(schedule(previous, grade, start + minute), previous);
  const miss = schedule(previous, 0, start + minute);
  assert.equal(miss.d, start + 11 * minute);
  assert.equal(miss.f.a, 3);
  assert.deepEqual(schedule(miss, 0, start + 2 * minute), miss);
  assert.deepEqual(schedule(miss, 1, start + 3 * minute), miss);
  assert.ok(schedule(miss, 1, miss.d).d > miss.d);
  const first = schedule(undefined, 0, start);
  assert.deepEqual(schedule(first, 0, start + 20_000), first);
  assert.equal(schedule(previous, 0, previous.d - 30_000).d, previous.d);
});

test('a shorter maximum gap only caps the due date, including during bonus practice', () => {
  const full = schedule(undefined, 2, start);
  const capped = schedule(undefined, 2, start, 1440);
  assert.equal(capped.d, start + day);
  assert.deepEqual(capped.f, full.f);
  assert.equal(schedule(full, 1, start + minute, 1440).d, start + day + minute);
  assert.equal(schedule(capped, 2, capped.d, 1440).d, capped.d + day);
  assert.equal(schedule(undefined, 1, start, 2).d, start + 2 * minute);
});

test('legacy cards migrate on use without losing their schedule or mutating progress', () => {
  const legacy = Object.freeze({b:4, d:start, n:6, c:5});
  const early = schedule(legacy, 1, start - day);
  assert.equal(early.d, legacy.d);
  assert.equal(early.f.a, 2);
  assert.equal(early.f.t, start - 7 * day);
  const due = schedule(legacy, 1, start);
  assert.deepEqual(due, schedule(early, 1, start));
  assert.ok(due.d > start + day);
  assert.deepEqual(schedule({...legacy, f:{v:7, s:-1}}, 1, start), due);
  assert.deepEqual(schedule({b:1, d:start, n:1, c:1}, 1, start),
    schedule(schedule(undefined, 1, start - 10 * minute), 1, start));
  assert.deepEqual(schedule({b:0, d:0, n:0, c:0}, 1, start), schedule(undefined, 1, start));
});
