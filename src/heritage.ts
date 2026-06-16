import { readFileSync } from 'fs';

export interface HeritageInfo {
  name: string;
  kind: 'class' | 'interface';
  file: string;
  line: number;
  extends: string[];
  implements: string[];
}

// captures "class Foo<T> extends Bar implements Baz, Qux {" and interface variants;
// the heritage clause is grabbed as raw text up to the body's opening brace and
// parsed separately so generics don't need to be balanced precisely
const DECLARATION_PATTERN = /\b(class|interface)\s+([A-Za-z_$][\w$]*)([^{;]*)\{/g;

export function collectHeritage(files: string[]): HeritageInfo[] {
  const results: HeritageInfo[] = [];

  for (const path of files) {
    let content: string;
    try {
      content = readFileSync(path, 'utf8');
    } catch {
      continue;
    }

    DECLARATION_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = DECLARATION_PATTERN.exec(content)) !== null) {
      const [, kind, name, clause] = match;
      const line = content.slice(0, match.index).split('\n').length;
      results.push({
        name,
        kind: kind as 'class' | 'interface',
        file: path,
        line,
        extends: extractNames(clause, 'extends'),
        implements: extractNames(clause, 'implements'),
      });
    }
  }

  return results;
}

function extractNames(clause: string, keyword: 'extends' | 'implements'): string[] {
  const pattern = new RegExp(`\\b${keyword}\\s+([^]*?)(?=\\b(?:extends|implements)\\b|$)`);
  const match = clause.match(pattern);
  if (!match) return [];
  return match[1]
    .split(',')
    .map(part => part.replace(/<[^>]*>/g, '').trim())
    .filter(Boolean);
}
