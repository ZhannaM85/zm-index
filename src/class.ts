import { relative } from 'path';
import { openDb } from './db.js';

interface SymbolRow {
  name: string;
  kind: string;
  file: string;
  line: number;
}

const TYPE_KINDS = ['class', 'interface', 'struct', 'record'];

export function findClass(projectRoot: string, query: string): void {
  const db = openDb(projectRoot);
  const placeholders = TYPE_KINDS.map(() => '?').join(', ');

  // exact name match first
  let rows = db.prepare(`
    SELECT name, kind, file, line
    FROM symbols
    WHERE name = ? AND kind IN (${placeholders})
    ORDER BY file, line
  `).all(query, ...TYPE_KINDS) as SymbolRow[];

  // fall back to substring match if nothing matched exactly
  if (rows.length === 0) {
    rows = db.prepare(`
      SELECT name, kind, file, line
      FROM symbols
      WHERE name LIKE ? AND kind IN (${placeholders})
      ORDER BY file, line
    `).all(`%${query}%`, ...TYPE_KINDS) as SymbolRow[];
  }

  db.close();

  if (rows.length === 0) {
    console.log(`No class or interface found matching "${query}"`);
    return;
  }

  const kindWidth = Math.max(...rows.map(r => r.kind.length));
  const nameWidth = Math.max(...rows.map(r => r.name.length));

  for (const row of rows) {
    const rel = relative(projectRoot, row.file).replace(/\\/g, '/');
    console.log(
      row.kind.padEnd(kindWidth + 2) +
      row.name.padEnd(nameWidth + 2) +
      `${rel}:${row.line}`
    );
  }
}
