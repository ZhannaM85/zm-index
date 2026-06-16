import { relative } from 'path';
import { openDb } from './db.js';
import { collectHeritage, HeritageInfo } from './heritage.js';

interface FileRow {
  path: string;
}

export function hierarchy(projectRoot: string, name: string): void {
  const db = openDb(projectRoot);
  const files = db.prepare('SELECT path FROM files ORDER BY path').all() as FileRow[];
  db.close();

  if (files.length === 0) {
    console.log('Index is empty — run zm-index rebuild first.');
    return;
  }

  const entries = collectHeritage(files.map(f => f.path));
  const byName = new Map(entries.map(e => [e.name, e]));
  const target = byName.get(name);
  const referenced = entries.some(e => e.extends.includes(name) || e.implements.includes(name));

  if (!target && !referenced) {
    console.log(`No class or interface found matching "${name}"`);
    return;
  }

  const loc = (e: HeritageInfo) => `${relative(projectRoot, e.file).replace(/\\/g, '/')}:${e.line}`;

  console.log(target ? `${name}  (${loc(target)})` : name);

  // walk up the extends chain to list superclasses, nearest first
  console.log('\nSuperclasses:');
  const superChain: HeritageInfo[] = [];
  const seenSuper = new Set<string>([name]);
  let current = target;
  while (current && current.extends.length > 0) {
    const parent = byName.get(current.extends[0]);
    if (!parent || seenSuper.has(parent.name)) break;
    superChain.push(parent);
    seenSuper.add(parent.name);
    current = parent;
  }
  if (superChain.length === 0) {
    console.log('  (none)');
  } else {
    for (const s of superChain) console.log(`  ${s.name}  (${loc(s)})`);
  }

  // walk down the extends chain to print a subclass tree
  console.log('\nSubclasses:');
  const visited = new Set<string>([name]);
  let printedAny = false;
  const printSubclasses = (parentName: string, depth: number): void => {
    const children = entries.filter(e => e.extends.includes(parentName) && !visited.has(e.name));
    for (const child of children) {
      visited.add(child.name);
      printedAny = true;
      console.log(`  ${'  '.repeat(depth)}${child.name}  (${loc(child)})`);
      printSubclasses(child.name, depth + 1);
    }
  };
  printSubclasses(name, 0);
  if (!printedAny) console.log('  (none)');
}
