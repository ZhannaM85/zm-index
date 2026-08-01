import { openDb } from './db.js';
import { rebuild } from './rebuild.js';
import { scanProject } from './scanner.js';
import type { FileEntry } from './scanner.js';

interface StoredFile {
  path: string;
  mtime: number;
  size: number;
}

export function ensureFreshIndex(projectRoot: string): void {
  const scannedFiles = scanProject(projectRoot);
  const db = openDb(projectRoot);
  const storedFiles = new Map<string, StoredFile>(
    (db.prepare('SELECT path, mtime, size FROM files').all() as StoredFile[])
      .map(file => [file.path, file])
  );
  db.close();

  if (!isStale(scannedFiles, storedFiles)) return;

  console.log('[zm-index] Source files changed; updating the index...');
  rebuild(projectRoot, false, false, scannedFiles);
}

function isStale(scannedFiles: FileEntry[], storedFiles: Map<string, StoredFile>): boolean {
  if (scannedFiles.length !== storedFiles.size) return true;

  return scannedFiles.some(file => {
    const stored = storedFiles.get(file.path);
    return !stored || stored.mtime !== file.mtime || stored.size !== file.size;
  });
}
