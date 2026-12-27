import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, parse } from './language.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const constructors = { ADD: 'plus', MUL: 'times', SUB: 'minus' };

// Serialize only constructors and canonical naturals. Never splice source
// text or unchecked instruction strings into a proof.
function expression(tree) {
  const todo = [tree];
  const parts = [];
  while (todo.length) {
    const node = todo.pop();
    if (typeof node === 'string') parts.push(node);
    else if (node.op === 'LOAD') parts.push('input');
    else if (node.op === 'PUSH') parts.push('(lit ' + node.value + ')');
    else todo.push(')', node.right, ' ', node.left, '(' + constructors[node.op] + ' ');
  }
  return parts.join('');
}

export function certificate(source, bytecode) {
  const tree = expression(parse(source));
  const code = decode(bytecode).map(({ op, value }) =>
    op === 'PUSH' ? 'push ' + value : op.toLowerCase());
  return [
    'from Prim.Native.Nat use ℕ',
    'from std.List use List, [], ◌∷◌',
    'from std.Path use refl, ◌≡◌',
    'from stacklight use Expr, lit, input, plus, minus, times, Instr, push, load, add, sub, mul,',
    '    eval, run, ok, certified',
    '',
    'abbrev source : Expr',
    'source = ' + tree,
    '',
    'abbrev program : List Instr',
    'program = ' + (code.length ? '[ ' + code.join(', ') + ' ]' : '[]'),
    '',
    'proof : (x : ℕ) → run program x [] ≡ ok [ eval source x ]',
    'proof = certified source program refl',
    '',
  ].join('\n');
}

// The proof is meaningful only if the real checker accepts it. Never fall
// back to testing an example or comparing the two programs in JavaScript.
export function check(source, bytecode) {
  const proof = certificate(source, bytecode);
  const formal = join(root, 'formal');
  const project = JSON.parse(readFileSync(join(formal, 'antt-project.json'), 'utf8'));
  const std = resolve(formal, project.mounts.std);
  const antt = process.env.ANTT || resolve(std, '../target/debug/antt');
  const build = join(root, 'build');
  mkdirSync(build, { recursive: true });
  const dir = mkdtempSync(join(build, 'proof-'));
  try {
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src/Lib.antt'), proof);
    writeFileSync(join(dir, 'antt-project.json'), JSON.stringify({
      name: 'witness',
      mounts: { stacklight: relative(dir, formal), std: relative(dir, std) },
      'native-extensions': ['nat'],
    }));
    const result = spawnSync(antt, ['check', '--no-cache', 'src'], { cwd: dir, encoding: 'utf8' });
    if (result.error) throw new Error('Cannot start AnTT. Set ANTT to its absolute path. ' + result.error.message);
    if (result.status !== 0) {
      const error = new Error('AnTT did not verify this certificate.\n' + result.stdout + result.stderr);
      error.exitStatus = result.status;
      throw error;
    }
    return proof;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
