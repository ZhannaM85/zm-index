import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'child_process';
import { rmSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const fixture = resolve(__dirname, '../fixtures/sample-project');
const cli = resolve(__dirname, '../../src/cli.ts');

function run(...args: string[]) {
  return spawnSync('node', ['--import', 'tsx/esm', cli, ...args], {
    cwd: fixture,
    encoding: 'utf8',
    env: { ...process.env },
  });
}

// rebuild must be first — all subsequent commands depend on a populated index
test('zm-index rebuild reports file count and symbol count', () => {
  const r = run('rebuild');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /✔/);
  assert.match(r.stdout, /\d+ symbol/);
});

test('zm-index rebuild --force re-processes unchanged files instead of skipping them', () => {
  const warm = run('rebuild');
  assert.equal(warm.status, 0, `stderr: ${warm.stderr}`);
  assert.match(warm.stdout, /unchanged/, 'expected a warm rebuild to report unchanged files');

  const forced = run('rebuild', '--force');
  assert.equal(forced.status, 0, `stderr: ${forced.stderr}`);
  assert.match(forced.stdout, /updated/, 'expected --force to report updated files');
  assert.doesNotMatch(forced.stdout, /unchanged/, 'expected --force to bypass the unchanged-file skip');
});

test('zm-index search UserService returns correct file and line', () => {
  const r = run('search', 'UserService');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /UserService/);
  assert.match(r.stdout, /user\.ts:7/);
});

test('zm-index search treats FTS5 punctuation as literal input', () => {
  for (const query of ['bg-primary/15', 'omits Steps/Sleep cards', 'a"b']) {
    const r = run('search', query);
    assert.equal(r.status, 0, `query: ${query}\nstderr: ${r.stderr}`);
    assert.match(r.stdout, /No symbols found/);
    assert.doesNotMatch(r.stderr, /fts5|SqliteError/i);
  }
});

test('query commands automatically index newly added files', () => {
  const addedFile = resolve(fixture, 'src/freshly-added.ts');
  try {
    writeFileSync(addedFile, 'export function FreshlyAddedSymbol() {}\n');
    const r = run('search', 'FreshlyAddedSymbol');
    assert.equal(r.status, 0, `stderr: ${r.stderr}`);
    assert.match(r.stdout, /Source files changed; updating the index/);
    assert.match(r.stdout, /FreshlyAddedSymbol/);
    assert.match(r.stdout, /freshly-added\.ts:1/);
  } finally {
    rmSync(addedFile, { force: true });
    run('rebuild');
  }
});

test('zm-index outline src/user.ts returns symbols sorted by line', () => {
  const r = run('outline', 'src/user.ts');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /UserService/);
  assert.match(r.stdout, /getUser/);

  const lines = r.stdout.trim().split('\n');
  const lineNums = lines.map(l => parseInt(l.trim().split(/\s+/)[0], 10)).filter(n => !isNaN(n));
  assert.ok(lineNums.length > 0, 'no line numbers found in outline output');
  for (let i = 1; i < lineNums.length; i++) {
    assert.ok(lineNums[i] >= lineNums[i - 1], `symbols out of order: ${lineNums[i - 1]} > ${lineNums[i]}`);
  }
});

test('zm-index file user finds user.ts by substring', () => {
  const r = run('file', 'user');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /user\.ts/);
});

test('zm-index file "*.ts" finds files by glob', () => {
  const r = run('file', '*.ts');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /user\.ts/);
  assert.match(r.stdout, /utils\.ts/);
});

test('zm-index class UserService finds the class definition', () => {
  const r = run('class', 'UserService');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /class/);
  assert.match(r.stdout, /user\.ts:7/);
});

test('zm-index class Repo finds the interface definition', () => {
  const r = run('class', 'Repo');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /interface/);
  assert.match(r.stdout, /components\.ts:1/);
});

test('zm-index hierarchy BaseComponent lists direct subclasses', () => {
  const r = run('hierarchy', 'BaseComponent');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /Subclasses:/);
  assert.match(r.stdout, /ButtonComponent/);
  assert.match(r.stdout, /ModalComponent/);
});

test('zm-index hierarchy ButtonComponent lists its superclass', () => {
  const r = run('hierarchy', 'ButtonComponent');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /Superclasses:/);
  assert.match(r.stdout, /BaseComponent/);
});

test('zm-index implementations Repo finds implementing classes', () => {
  const r = run('implementations', 'Repo');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /UserRepo/);
  assert.match(r.stdout, /CachedUserRepo/);
  assert.match(r.stdout, /implementations? found/);
});

test('zm-index usages UserService returns reference locations', () => {
  const r = run('usages', 'UserService');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /user\.ts/);
  assert.match(r.stdout, /usage/);
});

test('zm-index stats reports non-zero file and symbol counts', () => {
  const r = run('stats');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout, /Files:\s+[1-9]/);
  assert.match(r.stdout, /Symbols:\s+[1-9]/);
});

test('zm-index db-path prints a valid path ending in .db', () => {
  const r = run('db-path');
  assert.equal(r.status, 0, `stderr: ${r.stderr}`);
  assert.match(r.stdout.trim(), /\.db$/);
});
