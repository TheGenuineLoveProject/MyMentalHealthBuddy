'use strict';
const stringify = require('./lib/stringify');
const compile = require('./lib/compile');
const expand = require('./lib/expand');
const parse = require('./lib/parse');
const { MAX_DEPTH } = require('./lib/constants');

// AST inputs bypass parse(), so enforce the same bound before recursive walkers.
const validate = ast => {
  const pending = [[ast, 0]];
  const seen = new Set();
  while (pending.length) {
    const [node, depth] = pending.pop();
    if (!node || typeof node !== 'object') throw new TypeError('Expected an AST node');
    if (depth > MAX_DEPTH) throw new SyntaxError('Brace AST exceeds maximum nesting depth');
    if (seen.has(node)) throw new SyntaxError('Brace AST contains repeated or cyclic nodes');
    seen.add(node);
    if (node.nodes) {
      for (const child of node.nodes) pending.push([child, depth + 1]);
    }
  }
  return ast;
};

const braces = (input, options = {}) => {
  let output = [];
  if (Array.isArray(input)) {
    for (const pattern of input) {
      const result = braces.create(pattern, options);
      if (Array.isArray(result)) output.push(...result);
      else output.push(result);
    }
  } else {
    output = [].concat(braces.create(input, options));
  }
  if (options && options.expand === true && options.nodupes === true) output = [...new Set(output)];
  return output;
};
braces.parse = (input, options = {}) => parse(input, options);
braces.stringify = (input, options = {}) =>
  stringify(validate(typeof input === 'string' ? braces.parse(input, options) : input), options);
braces.compile = (input, options = {}) =>
  compile(validate(typeof input === 'string' ? braces.parse(input, options) : input), options);
braces.expand = (input, options = {}) => {
  let result = expand(validate(typeof input === 'string' ? braces.parse(input, options) : input), options);
  if (options.noempty === true) result = result.filter(Boolean);
  if (options.nodupes === true) result = [...new Set(result)];
  return result;
};
braces.create = (input, options = {}) => {
  if (input === '' || input.length < 3) return [input];
  return options.expand !== true ? braces.compile(input, options) : braces.expand(input, options);
};
module.exports = braces;
