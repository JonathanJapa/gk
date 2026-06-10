import * as vscode from 'vscode';
import * as fs from 'fs';
import { md5 } from '../utils/hash';
import type { FileEntry } from './cacheManager';

const MAX_FILE_SIZE = 100 * 1024; // 100 KB

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.svg',
  '.exe', '.dll', '.so', '.dylib', '.a', '.lib',
  '.zip', '.tar', '.gz', '.bz2', '.xz', '.7z', '.rar',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.mp3', '.mp4', '.wav', '.avi', '.mov', '.mkv',
  '.ttf', '.otf', '.woff', '.woff2', '.eot',
  '.class', '.pyc', '.pyo', '.map', '.wasm',
]);

export const DEFAULT_IGNORED_PATTERNS = [
  '**/node_modules/**',
  '**/.git/**',
  '**/*.lock',
  '**/package-lock.json',
  '**/.env*',
  // build outputs
  '**/dist/**',
  '**/build/**',
  '**/out/**',
  '**/.next/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/coverage/**',
  // data / cache / generated
  '**/data/**',
  '**/.mentor/**',
  '**/.cache/**',
  '**/*.min.js',
  '**/*.min.css',
  '**/*.chunk.js',
  '**/*.bundle.js',
  '**/*.map',
];

export async function collectFiles(
  folder: vscode.WorkspaceFolder,
  ignoredPatterns: string[]
): Promise<FileEntry[]> {
  const excludeGlob = `{${ignoredPatterns.join(',')}}`;
  const uris = await vscode.workspace.findFiles('**/*', excludeGlob);

  const results: FileEntry[] = [];
  let skipped = 0;

  for (const uri of uris) {
    const ext = uri.fsPath.substring(uri.fsPath.lastIndexOf('.')).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) continue;

    let stat: fs.Stats;
    try {
      stat = fs.statSync(uri.fsPath);
    } catch {
      continue;
    }

    if (stat.size > MAX_FILE_SIZE) {
      skipped++;
      continue;
    }

    let content: string;
    try {
      content = fs.readFileSync(uri.fsPath, 'utf8');
    } catch {
      continue;
    }

    const relativePath = vscode.workspace.asRelativePath(uri);
    results.push({ path: relativePath, content, hash: md5(content) });
  }

  return results;
}
