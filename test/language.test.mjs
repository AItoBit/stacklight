import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { parse, compile, execute, decode } from '../lib/language.mjs';
import { certificate } from '../lib/certificate.mjs';

const cli = fileURLToPath(new URL('../stacklight.mjs', import.meta.url));
const run = (source, x = 0n) => execute(compile(parse(source)), x);

test('multiplication binds tighter and subtraction associates left', () => {
  assert.equal(run('2 + 3 * 4'), 14n);
  assert.equal(run('(2 + 3) * 4'), 20n);
  assert.equal(run('10 - 5 - 2'), 3n);
  assert.equal(run('10 - (5 - 2)'), 7n);
  assert.equal(run('x - 10 + 3', 4n), 3n);
  assert.equal(run('(x + 2) * (x - 3)', 7n), 36n);
  assert.equal(run('0005 + \tx\r\n* 000', 100n), 5n);
});

test('natural numbers work beyond machine words', () => {
  assert.equal(run('18446744073709551616 * x', 2n ** 64n), 2n ** 128n);
  assert.equal(run('1 - x', 2n ** 90n), 0n);
  assert.throws(() => execute('LOAD', -1n), RangeError);
});

test('every two-operator tree over three atoms agrees with direct arithmetic', () => {
  const ops = {
    '+': (a, b) => a + b,
    '-': (a, b) => a > b ? a - b : 0n,
    '*': (a, b) => a * b,
  };
  const atoms = { '0': 0n, '3': 3n, x: 7n };
  for (const [a, u] of Object.entries(atoms))
    for (const [b, v] of Object.entries(atoms))
      for (const [c, w] of Object.entries(atoms))
        for (const [op, f] of Object.entries(ops))
          for (const [other, g] of Object.entries(ops)) {
            assert.equal(run('(' + a + op + b + ')' + other + c, 7n), g(f(u, v), w));
            assert.equal(run(a + op + '(' + b + other + c + ')', 7n), f(u, g(v, w)));
          }
});

test('long flat expressions compile without recursive tree traversal', () => {
  assert.equal(run(Array(10001).fill('1').join('+')), 10001n);
  assert.throws(() => parse('('.repeat(257) + 'x' + ')'.repeat(257)), /nested/);
});

test('syntax errors identify the location and leave no partial program', () => {
  for (const source of ['', '()', '23x', '2 3', 'x++1', '3)', '(4', 'x / 1', '-1', '0x10', 'λ']) {
    assert.throws(() => parse(source), /column/);
  }
  const r = spawnSync(process.execPath, [cli, 'compile', '1 + )'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /column 5/);
});

test('bytecode requires canonical instructions, operands and one final result', () => {
  assert.equal(execute('PUSH 9\r\nLOAD\r\nSUB\r\n', 4n), 5n);
  for (const invalid of ['PUSH -1', 'PUSH 07', 'LOAD 0', 'PUSH 2\n\nADD', 'SUB ', 'DIV']) {
    assert.throws(() => decode(invalid), SyntaxError);
  }
  assert.throws(() => execute('LOAD\nADD', 0n), /underflow on line 2/);
  assert.throws(() => execute('LOAD\nLOAD', 1n), /found 2/);
  assert.throws(() => execute('', 0n), /found 0/);
});

test('certificate includes the supplied program and an independently parsed tree', () => {
  const proof = certificate('001 - x * 2', 'PUSH 1\nLOAD\nPUSH 2\nMUL\nADD\n');
  assert.match(proof, /source = \(minus \(lit 1\) \(times input \(lit 2\)\)\)/);
  assert.match(proof, /program = \[ push 1, load, push 2, mul, add \]/);
  assert.match(proof, /certified source program refl/);
  assert.throws(() => certificate('x', 'LOAD\n-- comment'), SyntaxError);
  assert.throws(() => certificate('x\nfrom evil use bad', 'LOAD'), SyntaxError);
});

test('checked mode fails closed when the checker cannot start', () => {
  const r = spawnSync(process.execPath, [cli, 'checked', 'x'], {
    env: { ...process.env, ANTT: cli + '.missing' }, encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Cannot start AnTT/);
});
