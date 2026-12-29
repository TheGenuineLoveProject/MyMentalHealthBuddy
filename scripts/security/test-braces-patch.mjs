import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const braces = require('../../vendor/braces');
const installed = require('braces');

test('installation uses the patched implementation', () => {
  assert.equal(installed, braces);
});

test('ordinary brace API and options retain upstream behavior', () => {
  assert.deepEqual(braces('src/{a,b}.js'), ['src/(a|b).js']);
  assert.deepEqual(braces.expand('src/{a,b}.js'), ['src/a.js', 'src/b.js']);
  assert.deepEqual(braces.expand('{01..03}'), ['01', '02', '03']);
  assert.deepEqual(braces.expand('{a..e..2}'), ['a', 'c', 'e']);
  assert.deepEqual(braces(['{a,b}', '{b,c}'], { expand: true, nodupes: true }), ['a', 'b', 'c']);
  assert.deepEqual(braces.expand('{,a,a}', { noempty: true, nodupes: true }), ['a']);
  assert.deepEqual(braces.expand('a/{b,{c,d}}'), ['a/b', 'a/c', 'a/d']);
  assert.equal(braces.stringify(braces.parse('a/{b,c}')), 'a/{b,c}');
  assert.equal(braces.compile(braces.parse('a/{b,c}')), 'a/(b|c)');
  assert.deepEqual(braces.expand(braces.parse('{1..3}')), ['1', '2', '3']);
  assert.deepEqual(braces.create(''), ['']);
  assert.deepEqual(braces.expand('${a,b}'), ['${a,b}']);
  assert.throws(() => braces.expand('{1..1001}'), RangeError);
});

test('all string entrypoints reject deep braces, parentheses and mixed nesting safely', () => {
  const payloads = [
    '{'.repeat(4000) + 'a,b' + '}'.repeat(4000),
    '('.repeat(4000) + 'x' + ')'.repeat(4000),
    '{('.repeat(2000) + 'a,b' + ')}'.repeat(2000),
    '{a,'.repeat(2000) + 'z' + '}'.repeat(2000),
    '{'.repeat(2000) + 'a,b' // unbalanced nesting
  ];
  for (const payload of payloads) {
    for (const fn of [braces, braces.create, braces.parse, braces.compile, braces.expand, braces.stringify]) {
      assert.throws(() => fn(payload), { name: 'SyntaxError', message: /nesting depth/ });
      assert.throws(() => fn(payload, { maxDepth: Infinity, maxLength: Infinity }), SyntaxError);
    }
  }
});

test('nesting boundary is bounded but realistic nested patterns work', () => {
  const pattern = n => '{'.repeat(n) + 'a,b' + '}'.repeat(n);
  assert.equal(braces.stringify(pattern(127)), pattern(127));
  assert.throws(() => braces.parse(pattern(128)), SyntaxError);
  assert.doesNotThrow(() => braces.compile(pattern(64)));
  assert.doesNotThrow(() => braces.expand(pattern(64)));
});

test('escaped, quoted and character-class delimiters are not nesting', () => {
  const escaped = '\\{'.repeat(1000);
  assert.equal(braces.stringify(escaped), '{'.repeat(1000));
  const quoted = '"' + '{'.repeat(1000) + '"';
  assert.equal(braces.stringify(quoted), '{'.repeat(1000));
  const bracketed = '[' + '{'.repeat(1000) + ']';
  assert.equal(braces.stringify(bracketed), bracketed);
});

test('direct AST entrypoints cannot bypass the depth guard', () => {
  let ast = { type: 'text', value: 'x' };
  for (let i = 0; i < 4000; i++) ast = { type: 'root', nodes: [ast] };
  for (const fn of [braces.compile, braces.expand, braces.stringify]) {
    assert.throws(() => fn(ast), { name: 'SyntaxError', message: /nesting depth/ });
  }
  const cyclic = { type: 'root', nodes: [] };
  cyclic.nodes.push(cyclic);
  for (const fn of [braces.compile, braces.expand, braces.stringify]) assert.throws(() => fn(cyclic), SyntaxError);
});
