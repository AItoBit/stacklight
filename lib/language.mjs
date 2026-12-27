// An independent recursive-descent reader. The Rattle frontend uses operator stacks.
// The constructors here map directly to the syntax in formal/src/Lib.antt.

export function parse(text) {
  let i = 0;
  function next() {
    while (i < text.length && /[ \t-\r]/.test(text[i])) i++;
    return text[i];
  }
  function fail(message) {
    throw new SyntaxError(message + ' at column ' + (i + 1));
  }
  function atom(depth) {
    const ch = next();
    if (ch === '(') {
      if (depth >= 256) fail('Parentheses nested too deeply');
      i++;
      const inner = sum(depth + 1);
      if (next() !== ')') fail("Expected ')'");
      i++;
      return inner;
    }
    if (ch === 'x') {
      i++;
      return { op: 'LOAD' };
    }
    if (ch >= '0' && ch <= '9') {
      const start = i;
      do { i++; } while (text[i] >= '0' && text[i] <= '9');
      return { op: 'PUSH', value: BigInt(text.slice(start, i)) };
    }
    fail("Expected a natural number, x or '('");
  }
  function product(depth) {
    let left = atom(depth);
    while (next() === '*') {
      i++;
      left = { op: 'MUL', left, right: atom(depth) };
    }
    return left;
  }
  function sum(depth) {
    let left = product(depth);
    while (next() === '+' || text[i] === '-') {
      const op = text[i++] === '+' ? 'ADD' : 'SUB';
      left = { op, left, right: product(depth) };
    }
    return left;
  }
  const tree = sum(0);
  if (next() !== undefined) fail("Expected an operator or end of input");
  return tree;
}

// Use an explicit work list, so a long chain of additions does not exhaust
// the host call stack. The right operand must be on top when SUB runs.
export function compile(tree) {
  const work = [tree];
  const lines = [];
  while (work.length) {
    const node = work.pop();
    if (typeof node === 'string') lines.push(node);
    else if (node.op === 'LOAD') lines.push('LOAD');
    else if (node.op === 'PUSH') lines.push('PUSH ' + node.value);
    else work.push(node.op, node.right, node.left);
  }
  return lines.join('\n') + '\n';
}

export function decode(text) {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines.map((line, i) => {
    if (/^PUSH (0|[1-9][0-9]*)$/.test(line)) return { op: 'PUSH', value: BigInt(line.slice(5)) };
    if (/^(LOAD|ADD|SUB|MUL)$/.test(line)) return { op: line };
    throw new SyntaxError('Invalid instruction on line ' + (i + 1));
  });
}

export function execute(text, x) {
  if (typeof x !== 'bigint' || x < 0n) throw new RangeError('x must be a natural number');
  const stack = [];
  for (const [i, { op, value }] of decode(text).entries()) {
    if (op === 'PUSH') stack.push(value);
    else if (op === 'LOAD') stack.push(x);
    else {
      if (stack.length < 2) throw new Error('Stack underflow on line ' + (i + 1));
      const b = stack.pop();
      const a = stack.pop();
      if (op === 'ADD') stack.push(a + b);
      if (op === 'MUL') stack.push(a * b);
      if (op === 'SUB') stack.push(a < b ? 0n : a - b);
    }
  }
  if (stack.length !== 1) throw new Error('Expected one final value, found ' + stack.length);
  return stack[0];
}
