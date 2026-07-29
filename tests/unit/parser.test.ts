import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/parser.ts';

test('files well over the old 32768-char native-buffer limit still parse successfully', () => {
  // node-tree-sitter's string-input parse() reads through a fixed-size internal buffer
  // (~32KB by default) and throws a bare "Invalid argument" for longer inputs unless an
  // explicit bufferSize is passed. Regression test for issue #51.
  let source = 'const dictionary = {\n';
  let i = 0;
  while (source.length < 100_000) {
    source += `  key${i}: "value number ${i}",\n`;
    i++;
  }
  source += '};\n';
  assert.ok(source.length > 32768, 'test fixture must exceed the old native-buffer limit');

  const result = parse('big-dictionary.ts', source);
  assert.ok(result, 'parse returned null');
  assert.ok(!('skipReason' in result), `file was unexpectedly skipped: ${'skipReason' in result ? result.skipReason : ''}`);
  assert.equal(result.tree.rootNode.hasError, false);
});

test('files over the configured size limit are still skipped with a clear reason', () => {
  const source = 'x'.repeat(600_000);
  const result = parse('too-big.ts', source);
  assert.ok(result);
  assert.ok('skipReason' in result, 'oversized file should be skipped');
  assert.match(result.skipReason, /exceeds .* char limit/);
});
