import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

export interface FileEntry {
  path: string;
  content: string;
  hash: string;
}

interface ConfigData {
  project_id: string;
  created_at: string;
}

interface CacheData {
  files: Record<string, string>;
  last_sync: string;
}

export class CacheManager {
  private readonly mentorDir: string;
  private readonly configPath: string;
  private readonly cachePath: string;

  constructor(workspaceRoot: string) {
    this.mentorDir = path.join(workspaceRoot, '.mentor');
    this.configPath = path.join(this.mentorDir, 'config.json');
    this.cachePath = path.join(this.mentorDir, 'cache.json');
  }

  private ensureDir(): void {
    if (!fs.existsSync(this.mentorDir)) {
      fs.mkdirSync(this.mentorDir, { recursive: true });
    }
  }

  getOrCreateProjectId(): string {
    this.ensureDir();
    if (fs.existsSync(this.configPath)) {
      const data = JSON.parse(fs.readFileSync(this.configPath, 'utf8')) as ConfigData;
      return data.project_id;
    }
    const config: ConfigData = { project_id: uuidv4(), created_at: new Date().toISOString() };
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf8');
    return config.project_id;
  }

  getCachedHashes(): Map<string, string> {
    if (!fs.existsSync(this.cachePath)) {
      return new Map();
    }
    const data = JSON.parse(fs.readFileSync(this.cachePath, 'utf8')) as CacheData;
    return new Map(Object.entries(data.files));
  }

  updateCache(files: FileEntry[]): void {
    this.ensureDir();
    const fileMap: Record<string, string> = {};
    for (const f of files) {
      fileMap[f.path] = f.hash;
    }
    const cache: CacheData = { files: fileMap, last_sync: new Date().toISOString() };
    fs.writeFileSync(this.cachePath, JSON.stringify(cache, null, 2), 'utf8');
  }

  getChangedFiles(
    current: FileEntry[],
    cached: Map<string, string>
  ): { changed: FileEntry[]; deleted: string[] } {
    const currentPaths = new Set(current.map((f) => f.path));
    const changed = current.filter((f) => cached.get(f.path) !== f.hash);
    const deleted = [...cached.keys()].filter((p) => !currentPaths.has(p));
    return { changed, deleted };
  }
}
