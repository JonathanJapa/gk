import type { FileEntry } from './cacheManager';

export interface SyncRequest {
  projectId: string;
  type: 'full' | 'delta';
  files: FileEntry[];
  deleted: string[];
  question: string;
}

export interface SyncResponse {
  answer: string;
  error?: string;
}

export async function syncWithMentor(req: SyncRequest, apiUrl: string): Promise<SyncResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Mentor API returned ${response.status}: ${response.statusText}`);
    }

    const data = (await response.json()) as SyncResponse;
    if (data.error) {
      throw new Error(`Mentor API error: ${data.error}`);
    }
    return data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Grogu: Request timed out after 120s. Is the Mentor API running?');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
