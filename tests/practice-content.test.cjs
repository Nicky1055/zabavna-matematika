const test = require('node:test');
const assert = require('node:assert/strict');
const { arithmeticRound, numberChoices, logicRound, levelLabel } = require('../practice-content.js');

function seededRandom(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

function needsRegroup({ left, right, subtract }) {
  while (left || right) {
    const a = left % 10;
    const b = right % 10;
    if (subtract ? a < b : a + b > 9) return true;
    left = Math.floor(left / 10);
    right = Math.floor(right / 10);
  }
  return false;
}

test('all numeric ranges and levels generate six distinct, correctly labelled questions', () => {
  for (const range of [20, 100, 1000, 999999999999]) {
    for (const operation of ['add', 'subtract', 'mixed']) {
      for (const regroup of ['with', 'without', 'mixed']) {
        for (const random of [() => 0, () => .99999, ...Array.from({ length: 20 }, (_, i) => seededRandom(i + 1))]) {
          const tasks = arithmeticRound(range, operation, regroup, random);
          assert.equal(tasks.length, 6);
          assert.equal(new Set(tasks.map(task => `${task.left}:${task.right}:${task.subtract}`)).size, 6);
          for (const task of tasks) {
            assert.ok(task.left > 0 && task.left <= range && task.right > 0 && task.right <= range);
            assert.ok(task.answer >= 0 && task.answer <= range);
            if (range === 999999999999) assert.ok(task.left >= 1000);
            assert.equal(task.answer, task.subtract ? task.left - task.right : task.left + task.right);
            if (operation !== 'mixed') assert.equal(task.subtract, operation === 'subtract');
            if (regroup !== 'mixed') assert.equal(needsRegroup(task), regroup === 'with');
            const choices = numberChoices(task.answer, range, random);
            assert.equal(new Set(choices).size, 4);
            assert.ok(choices.includes(task.answer));
            assert.ok(choices.every(choice => choice >= 0 && choice <= range));
          }
          if (operation === 'mixed') assert.equal(new Set(tasks.map(task => task.subtract)).size, 2);
          if (regroup === 'mixed') assert.equal(new Set(tasks.map(needsRegroup)).size, 2);
          if (range === 999999999999) {
            assert.ok(tasks.some(task => task.left >= 1000000000 && task.left < 10000000000));
            assert.ok(tasks.some(task => task.left >= 100000000000));
          }
        }
      }
    }
  }
});

test('each grade has distinct original logic questions with a unique answer and explanation', () => {
  const allQuestions = new Set();
  for (const grade of [1, 2, 3, 4]) {
    const tasks = logicRound(grade, seededRandom(42));
    assert.equal(tasks.length, 6);
    for (const { prompt, choices, answer, explanation } of tasks) {
      assert.ok(!allQuestions.has(prompt));
      allQuestions.add(prompt);
      assert.equal(new Set(choices).size, 4);
      assert.equal(choices.filter(choice => choice === answer).length, 1);
      assert.ok(explanation.length > 10);
    }
    assert.equal(levelLabel(`grade:${grade}`), `${grade}. клас`);
  }
  assert.match(levelLabel('100:subtract:with'), /100.*изваждане.*заемане/);
  assert.match(levelLabel('999999999999:add:with'), /999\s999\s999\s999/);
});

test('the highest level also uses multi-digit second operands without carrying or borrowing', () => {
  for (const operation of ['add', 'subtract']) {
    const tasks = arithmeticRound(999999999999, operation, 'without', seededRandom(42));
    assert.ok(tasks.at(-1).right >= 1000000000);
  }
});
