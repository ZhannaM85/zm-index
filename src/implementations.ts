import { relative } from 'path';
import { openDb } from './db.js';
import { collectHeritage } from './heritage.js';

interface FileRow {
  path: string;
}

export function implementations(projectRoot: string, name: string): void {
  const db = openDb(projectRoot);
  const files = db.prepare('SELECT path FROM files ORDER BY path').all() as FileRow[];
  db.close();

  if (files.length === 0) {
    console.log('Index is empty — run zm-index rebuild first.');
    return;
  }

  const entries = collectHeritage(files.map(f => f.path));
  const results = entries.filter(e => e.implements.includes(name));

  if (results.length === 0) {
    console.log(`No implementations found for "${name}"`);
    return;
  }

  const nameWidth = Math.max(...results.map(r => r.name.length));

  for (const r of results) {
    const rel = relative(projectRoot, r.file).replace(/\\/g, '/');
    console.log(r.name.padEnd(nameWidth + 2) + `${rel}:${r.line}`);
  }
  console.log(`\n${results.length} implementation${results.length !== 1 ? 's' : ''} found`);
}
