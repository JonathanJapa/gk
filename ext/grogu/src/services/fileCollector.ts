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
  '.class', '.pyc', '.pyo',
]);

export async function collectFiles(
  folder: vscode.WorkspaceFolder,
  ignoredPatterns: string[]
): Promise<FileEntry[]> {
  const excludeGlob = `{${ignoredPatterns.join(',')}}`;
  const uris = await vscode.workspace.findFiles('**/*', excludeGlob);

  const results: FileEntry[] = [];
  const warnings: string[] = [];

  for (const uri of uris) {
    const ext = uri.fsPath.substring(uri.fsPath.lastIndexOf('.')).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) {
      continue;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(uri.fsPath);
    } catch {
      continue;
    }

    if (stat.size > MAX_FILE_SIZE) {
      const rel = vscode.workspace.asRelativePath(uri);
      warnings.push(rel);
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

  if (warnings.length > 0) {
    vscode.window.showWarningMessage(
      `Grogu: Skipped ${warnings.length} file(s) larger than 100KB: ${warnings.slice(0, 3).join(', ')}${warnings.length > 3 ? '...' : ''}`
    );
  }

  return results;
}
