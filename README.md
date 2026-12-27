# Stacklight

[![Verify](https://github.com/AItoBit/stacklight/actions/workflows/verify.yml/badge.svg)](https://github.com/AItoBit/stacklight/actions/workflows/verify.yml)

Stacklight compiles arithmetic expressions to stack bytecode. Its [AnTT core](formal/src/Lib.antt) defines the evaluator, compiler and virtual machine together with a proof that they agree for every expression and every natural input. A [Rattle frontend](rattle/src/main.rt) reads infix notation. You can check the exact instructions it writes against the theorem.

## Try it in a minute

Use Node.js 24. There are no package dependencies.

```sh
node stacklight.mjs run "(x + 2) * (x - 3)" 7
# 36
node stacklight.mjs compile "(x + 2) * (x - 3)"
node stacklight.mjs exec examples/polynomial.slb 2
# 0
node --test
```

The portable commands work on Windows, Linux and macOS. Tests that need a native compiler or AnTT skip when their environment variables are absent. The [full check](#check-the-proof) runs them all on Linux.

The same seven instructions handle every input. Here is the stack at `x = 7`, with its top on the right.

| Instruction | Stack after execution |
| --- | --- |
| `LOAD` | 7 |
| `PUSH 2` | 7, 2 |
| `ADD` | 9 |
| `LOAD` | 9, 7 |
| `PUSH 3` | 9, 7, 3 |
| `SUB` | 9, 4 |
| `MUL` | 36 |

## What is proved

Let `emit e k` prepend the instructions for expression `e` to any remaining program `k`. For every input `x` and initial stack `s`, the main lemma in [Lib.antt](formal/src/Lib.antt) is

```text
run (emit e k) x s ≡ run k x (eval e x ∷ s)
```

The proof proceeds by induction on the tree. For a subtraction, the left subtree leaves a value on the stack. The right subtree runs with that value underneath its own result. The machine pops the right operand first, so `SUB` computes the difference in source order. The induction hypotheses apply because they quantify over **both** the initial stack and the remaining program.

Taking the empty stack and empty continuation gives the compiler theorem.

```text
run (compile e) x [] ≡ ok [ eval e x ]
```

A compiled expression cannot underflow and always leaves exactly one value. The machine models underflow explicitly so an incorrect compiler cannot succeed by silently substituting zero.

### Checking one concrete output

The `verify` command independently parses the source and decodes the supplied bytecode. It generates an AnTT module containing those two concrete terms and applies `certified source program refl`. The checker must reduce the formal compiler's output to that exact instruction list. One accepted certificate covers **every** value of `x`.

This checks equality with this compiler's output. A different but equivalent optimization can fail that test. The theorem begins at the expression tree. The text parsers, certificate serializer, JavaScript runtime and native toolchains remain outside the proof. The project trusts AnTT and its native natural-number extension. It adds no axioms or proof holes.

## Check the proof

On x86-64 Linux, use Git, Node.js 24, a C toolchain and rustup with stable Rust. Start from the parent directory of your `stacklight` checkout. Fetch the pinned Rattle sources with Git so that library symlinks are preserved.

```sh
git clone --filter=blob:none --no-checkout https://github.com/anthropics/rattle.git upstream
git -C upstream checkout 3237c1496bb7566637d2bacf51c67d8c984d4e56
ln -s "$PWD/upstream/antt" antt
(cd antt && cargo build --locked -p antt --jobs 2)
cd stacklight
bash scripts/check.sh
```

The project expects `antt` next to `stacklight`. If you already cloned the upstream repository, placing this project at its root gives the same layout. Set `ANTT` to the absolute path of a different build of the same checker if needed.

```sh
node stacklight.mjs checked "x - 2"
node stacklight.mjs verify "(x + 2) * (x - 3)" examples/polynomial.slb
```

`checked` emits bytecode only after successful verification. `verify` prints the accepted proof. Both commands exit unsuccessfully if the checker is missing, rejects the certificate or reaches a resource limit. The regular `compile`, `run` and `exec` commands do not call AnTT.

The [Linux workflow](.github/workflows/verify.yml) runs the proof with the checker cache disabled. It compares two independently written frontends, checks the output of the compiled frontend, and requires AnTT to reject an example with one wrong opcode. The workflow packages the example bytecode, accepted certificate and a Git bundle of the checked source.

## Build the Rattle frontend

With a [bootstrapped Rattle checkout](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source) and Bazelisk available as `bazel`, link the upstream `rattle` directory alongside `stacklight`. Skip the link if it already exists. Run from the Stacklight root.

```sh
ln -s "$PWD/../upstream/rattle" ../rattle
(cd rattle && bazel build //:stacklightc)
export STACKLIGHTC="$PWD/rattle/bazel-bin/stacklightc"
"$STACKLIGHTC" < examples/polynomial.sl > program.slb
node stacklight.mjs verify "(x + 2) * (x - 3)" program.slb
bash scripts/check.sh
```

The frontend uses Rattle's Rust dialect. When `STACKLIGHTC` is unset, the check script strips the dialect directive and builds the same source with `rustc` for portability testing. CI exercises that path. A native Rattle build is a separate check.

## Language and bytecode

```text
sum     ::= product (("+" | "-") product)*
product ::= atom ("*" atom)*
atom    ::= decimal | "x" | "(" sum ")"
decimal ::= [0-9]+
```

- The Rattle frontend reads one line. Both readers accept spaces, tabs and leading zeroes. The portable reader limits parenthesis nesting to 256.
- Arithmetic uses natural numbers. Subtraction stops at zero, so `2 - 7 + 4` is `4`. Multiplication takes priority and binary operators associate left.
- Each instruction occupies one line. `PUSH n` requires a canonical decimal natural. `LOAD` pushes the supplied input. `ADD`, `SUB` and `MUL` consume two values and push one result.
- The portable VM uses JavaScript `BigInt` and rejects underflow, malformed instructions and a final stack of any size other than one. Finite machines and the proof checker have resource limits.

See the [source example](examples/polynomial.sl), [bytecode](examples/polynomial.slb) and [negative verification test](test/proof.test.mjs).
