import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { compile, parse } from '../lib/language.mjs';

const binary = process.env.STACKLIGHTC;
const options = { skip: binary ? false : 'Set STACKLIGHTC to the compiled Rattle binary' };

function invoke(source) {
  const result = spawnSync(binary, [], {
    input: source + '\n',
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null, `Compiler crashed on ${JSON.stringify(source)}`);
  return result;
}

function expectCode(source, expected) {
  const { status, stdout, stderr } = invoke(source);
  assert.equal(status, 0, `Failed to compile ${JSON.stringify(source)}: ${stderr}`);
  assert.equal(stdout, expected, JSON.stringify(source));
}

test('Rattle emits canonical bytecode with left-to-right operands', options, () => {
  expectCode('000', 'PUSH 0\n');
  expectCode('00018446744073709551616', 'PUSH 18446744073709551616\n');
  expectCode(' ((x)) ', 'LOAD\n');
  expectCode('2 + 3 * 4', 'PUSH 2\nPUSH 3\nPUSH 4\nMUL\nADD\n');
  expectCode('(2 +\t3) * x', 'PUSH 2\nPUSH 3\nADD\nLOAD\nMUL\n');
  expectCode('x - 3 - 1', 'LOAD\nPUSH 3\nSUB\nPUSH 1\nSUB\n');
  expectCode('x - (3 - 1)', 'LOAD\nPUSH 3\nPUSH 1\nSUB\nSUB\n');
});

test('Rattle rejects malformed expressions without emitting partial code', options, () => {
  for (const source of [
    '', ' \t', '()', 'x +', '*2', '-x', '2 ** 3', 'x / 2', 'X', '12 34', '2x',
    'x(2)', '(x)1', '(1 + 2', '1 + 2)', '1 * 2 + 3 - @',
  ]) {
    const { status, stdout } = invoke(source);
    assert.ok(status > 0, `Unexpected success on ${JSON.stringify(source)}`);
    assert.equal(stdout, '', JSON.stringify(source));
  }
});

test('Rattle and the reference compiler agree on 30 generated expressions', options, () => {
  // A fixed seed keeps counterexamples reproducible on all platforms.
  let seed = 0x51ac;
  function choose(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 8) % n;
  }
  function expression(depth) {
    if (depth === 0) return choose(3) === 0 ? 'x' : String(choose(1000));
    const left = expression(depth - 1);
    const op = ['+', '-', '*'][choose(3)];
    const right = expression(choose(depth));
    const body = `${left} ${op} ${right}`;
    return choose(2) === 0 ? body : `(${body})`;
  }
  for (let i = 0; i < 30; i++) {
    const source = expression(1 + i % 5);
    expectCode(source, compile(parse(source)));
  }
});
