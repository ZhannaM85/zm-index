import { basename, relative } from 'path';
import { openDb } from './db.js';

interface FileRow {
  path: string;
}

export function file(projectRoot: string, query: string): void {
  const db = openDb(projectRoot);
  const rows = db.prepare('SELECT path FROM files ORDER BY path').all() as FileRow[];
  db.close();

  if (rows.length === 0) {
    console.log('Index is empty — run zm-index rebuild first.');
    return;
  }

  const isGlob = /[*?]/.test(query);
  const matcher = isGlob ? globToRegExp(query) : null;
  const needle = query.toLowerCase();

  const matches = rows.filter(({ path }) => {
    const name = basename(path);
    return isGlob ? matcher!.test(name) : name.toLowerCase().includes(needle);
  });

  if (matches.length === 0) {
    console.log(`No files found matching "${query}"`);
    return;
  }

  for (const { path } of matches) {
    console.log(relative(projectRoot, path).replace(/\\/g, '/'));
  }
  console.log(`\n${matches.length} file${matches.length !== 1 ? 's' : ''} found`);
}

// translates a simple "*"/"?" glob (matched against the file's basename) into a regex
function globToRegExp(glob: string): RegExp {
  const pattern = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${pattern}$`, 'i');
}
