#!/usr/bin/env node
import { program } from 'commander';
import { createRequire } from 'module';
import { ensureGitignore } from './gitignore.js';
import { rebuild } from './rebuild.js';
import { search } from './search.js';
import { outline } from './outline.js';
import { usages } from './usages.js';
import { callers } from './callers.js';
import { stats } from './stats.js';
import { dbPath } from './db-path.js';
import { init } from './init.js';
import { file } from './file.js';
import { findClass } from './class.js';
import { hierarchy } from './hierarchy.js';
import { implementations } from './implementations.js';
import { ensureFreshIndex } from './freshness.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };

function freshProjectRoot(): string {
  const projectRoot = process.cwd();
  ensureFreshIndex(projectRoot);
  return projectRoot;
}

program
  .name('zm-index')
  .description('Fast local code symbol index for AI coding assistants')
  .version(version);

program
  .command('rebuild')
  .description('Scan the project and build the symbol index from scratch')
  .option('--verbose', 'Print per-stage timing breakdown (scan / parse / DB write)')
  .option('--force', 'Force a full re-index, ignoring cached mtimes (e.g. after a zm-index upgrade)')
  .action((opts) => {
    ensureGitignore(process.cwd());
    rebuild(process.cwd(), !!opts.verbose, !!opts.force);
  });

program
  .command('search <symbol>')
  .description('Find any symbol by name')
  .action((symbol) => { search(freshProjectRoot(), symbol); });

program
  .command('file <query>')
  .description('Find files by name (substring or glob, e.g. "*.spec.ts")')
  .action((query) => { file(freshProjectRoot(), query); });

program
  .command('outline [file]')
  .description('List all symbols in a file, or all files with --all')
  .option('--all', 'outline every indexed file in the project')
  .action((file, opts) => { outline(freshProjectRoot(), opts.all ? undefined : file); });

program
  .command('class <name>')
  .description('Find a class or interface definition by name')
  .action((name) => { findClass(freshProjectRoot(), name); });

program
  .command('hierarchy <name>')
  .description('Show the inheritance tree (superclasses / subclasses) for a class or interface')
  .action((name) => { hierarchy(freshProjectRoot(), name); });

program
  .command('implementations <name>')
  .description('Find all classes that implement an interface')
  .action((name) => { implementations(freshProjectRoot(), name); });

program
  .command('usages <symbol>')
  .description('Find all references to a symbol')
  .action((symbol) => { usages(freshProjectRoot(), symbol); });

program
  .command('callers <function>')
  .description('Find all call sites of a function')
  .action((fn) => { callers(freshProjectRoot(), fn); });

program
  .command('stats')
  .description('Show index statistics for the current project')
  .action(() => { stats(freshProjectRoot()); });

program
  .command('db-path')
  .description('Print the path to the index database')
  .action(() => { dbPath(process.cwd()); });

program
  .command('init')
  .description('Print a CLAUDE.md snippet, or with --cursor write .cursor/rules/zm-index.mdc')
  .option('--write', 'append the snippet directly to CLAUDE.md')
  .option('--cursor', 'write .cursor/rules/zm-index.mdc for Cursor IDE')
  .action((opts) => { init(process.cwd(), !!opts.write, !!opts.cursor); });

program.parse();
