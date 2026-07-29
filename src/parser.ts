import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const Parser = require('tree-sitter');
const { typescript, tsx } = require('tree-sitter-typescript');
const Go = require('tree-sitter-go');
const python = require('tree-sitter-python');
const Rust = require('tree-sitter-rust');
const CSharp = require('tree-sitter-c-sharp');

const tsParser = new Parser();
tsParser.setLanguage(typescript);

const tsxParser = new Parser();
tsxParser.setLanguage(tsx);

const goParser = new Parser();
goParser.setLanguage(Go);

const pyParser = new Parser();
pyParser.setLanguage(python);

const rustParser = new Parser();
rustParser.setLanguage(Rust);

const csParser = new Parser();
csParser.setLanguage(CSharp);

const TSX_EXTENSIONS = new Set(['.tsx', '.jsx', '.vue', '.svelte']);

export interface ParseResult {
  tree: ReturnType<typeof tsParser.parse>;
  parser: typeof tsParser;
  skipReason?: undefined;
}

export interface SkipResult {
  skipReason: string;
}

// Limit to 512KB to handle real-world component files that are often 50-100KB.
// Increase if needed for your project; tree-sitter can handle larger inputs.
const TREE_SITTER_MAX_CHARS = 512 * 1024;

export function parse(filePath: string, source: string): ParseResult | SkipResult | null {
  if (source.length > TREE_SITTER_MAX_CHARS) {
    const reason = `file exceeds ${TREE_SITTER_MAX_CHARS} char limit (${source.length} chars)`;
    console.error(`[zm-index] Skipped ${filePath}: ${reason}`);
    return { skipReason: reason };
  }

  const ext = filePath.slice(filePath.lastIndexOf('.'));
  let parser: typeof tsParser;
  if (ext === '.go') {
    parser = goParser;
  } else if (ext === '.py') {
    parser = pyParser;
  } else if (ext === '.rs') {
    parser = rustParser;
  } else if (ext === '.cs') {
    parser = csParser;
  } else if (TSX_EXTENSIONS.has(ext)) {
    parser = tsxParser;
  } else {
    parser = tsParser;
  }
  try {
    // node-tree-sitter's string-input parse() reads through a fixed-size internal
    // buffer (defaults to ~32KB) and throws a bare "Invalid argument" — no path,
    // no size info — for any input that doesn't fit. Size the buffer to the actual
    // source length so files up to TREE_SITTER_MAX_CHARS parse instead of crashing.
    const tree = parser.parse(source, undefined, { bufferSize: source.length + 1 });
    return { tree, parser };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[zm-index] Skipped ${filePath}: ${msg}`);
    return { skipReason: msg };
  }
}
