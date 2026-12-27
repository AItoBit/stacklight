#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { compile, execute, parse } from './lib/language.mjs';
import { check } from './lib/certificate.mjs';

const usage = [
  'Usage: node stacklight.mjs <command> ...',
  '  compile "EXPR"        Print bytecode',
  '  checked "EXPR"        Print bytecode only after AnTT verifies it',
  '  run "EXPR" X          Compile and run with x = X',
  '  exec FILE X           Execute bytecode from FILE with x = X',
  '  verify "EXPR" FILE    Verify FILE and print the accepted AnTT proof',
  'Use - for a bytecode file on standard input. X is a natural number.',
].join('\n');

function natural(text) {
  if (!/^[0-9]+$/.test(text)) throw new Error('x must be a natural number');
  return BigInt(text);
}

function read(path) {
  return readFileSync(path === '-' ? 0 : path, 'utf8');
}

function main([cmd, arg, value, ...extra]) {
  if (!cmd || cmd === '--help' || cmd === '-h') return usage + '\n';
  if (arg === undefined || extra.length) throw new Error(usage);
  if (value === undefined && (cmd === 'compile' || cmd === 'checked')) {
    const code = compile(parse(arg));
    if (cmd === 'checked') check(arg, code);
    return code;
  }
  if (value === undefined) throw new Error(usage);
  if (cmd === 'run') return execute(compile(parse(arg)), natural(value)) + '\n';
  if (cmd === 'exec') return execute(read(arg), natural(value)) + '\n';
  if (cmd === 'verify') return check(arg, read(value));
  throw new Error(usage);
}

try {
  process.stdout.write(main(process.argv.slice(2)));
} catch (error) {
  console.error('Stacklight: ' + error.message);
  process.exitCode = 1;
}
