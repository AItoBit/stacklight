# Stacklight

A verified expression compiler in AnTT, a Rattle frontend and checkable stack bytecode certificates.

The [compiler and proof](formal/src/Lib.antt) cover natural numbers, an input `x`, addition, truncated subtraction and multiplication. The theorem `correct` connects execution of the compiled program to evaluation of the source tree for every input.
