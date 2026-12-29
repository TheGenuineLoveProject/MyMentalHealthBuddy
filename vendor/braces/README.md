# Local bounded-nesting braces fork

Derived from MIT-licensed `braces@3.0.3` (Jon Schlinkert,
https://github.com/micromatch/braces). This is not an upstream release.

GHSA-vfj7-8cjw-p6xm has no patched upstream release as of this repair.
This fork preserves the upstream compile/expand/parse/stringify/create API
and range behavior, but rejects AST nesting beyond 128 levels with a
controlled SyntaxError before any recursive walker runs. Both braces and
parentheses count toward the limit. Escaped, quoted, and character-class
delimiters retain upstream parsing behavior.

Public AST-taking APIs also validate nesting iteratively and reject cycles.
The hard safety limit cannot be disabled via caller options. Ordinary patterns
are unchanged; pathological nesting is deliberately rejected.

The upstream implementation is retained below with comments condensed.
Local additions are the parser depth check and the public AST validator.
The local package has a distinct name and explicitly patched version so it
cannot be mistaken for an upstream fix. Replace this override with a verified
upstream fix when one becomes available. Keep the regression tests.
