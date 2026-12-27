import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { check } from '../lib/certificate.mjs';
import { compile, parse } from '../lib/language.mjs';

const options = { skip: process.env.ANTT ? false : 'Set ANTT to the checker executable' };
const fixture = suffix => readFileSync(new URL('../examples/polynomial.' + suffix, import.meta.url), 'utf8');
const source = fixture('sl').trim();
const bytecode = fixture('slb').replaceAll('\r\n', '\n');
const cli = fileURLToPath(new URL('../stacklight.mjs', import.meta.url));

test('example matches the portable compiler', () => {
  assert.equal(compile(parse(source)), bytecode);
});

test('checked mode releases the exact program accepted by AnTT', options, () => {
  const r = spawnSync(process.execPath, [cli, 'checked', source], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, bytecode);
});

test('AnTT rejects a well-formed program with one wrong opcode', options, () => {
  // Both programs return zero at x = 0. Agreement on that input is insufficient.
  const corrupt = bytecode.replace('ADD', 'SUB');
  assert.throws(() => check(source, corrupt), error => error.exitStatus === 1);
});
