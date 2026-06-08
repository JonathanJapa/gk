import * as vscode from 'vscode';
import { CacheManager } from '../services/cacheManager';
import { collectFiles } from '../services/fileCollector';
import { syncWithMentor } from '../services/apiClient';
import { ResponsePanel } from '../views/responsePanel';

export async function analyzeCommand(context: vscode.ExtensionContext): Promise<void> {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    vscode.window.showErrorMessage('Grogu: No workspace open. Please open a folder first.');
    return;
  }

  const workspace = workspaceFolders[0];

  const question = await vscode.window.showInputBox({
    prompt: 'Ask Grogu about your code',
    placeHolder: 'What does this code do? Any issues? How can I improve it?',
  });

  if (!question || question.trim() === '') {
    return;
  }

  const config = vscode.workspace.getConfiguration('grogu');
  const apiUrl = config.get<string>('apiUrl', 'http://localhost:8080/sync');
  const ignoredPatterns = config.get<string[]>('ignoredPatterns', [
    'node_modules/**', '.git/**', '*.lock', '.env*', 'dist/**', 'build/**', '.mentor/**',
  ]);

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'Grogu',
      cancellable: false,
    },
    async (progress) => {
      progress.report({ message: 'Collecting files...' });

      const cache = new CacheManager(workspace.uri.fsPath);
      const allFiles = await collectFiles(workspace, ignoredPatterns);
      const cachedHashes = cache.getCachedHashes();
      const isFirstSync = cachedHashes.size === 0;

      let filesToSend = allFiles;
      let deleted: string[] = [];

      if (!isFirstSync) {
        const diff = cache.getChangedFiles(allFiles, cachedHashes);
        filesToSend = diff.changed;
        deleted = diff.deleted;
      }

      const projectId = cache.getOrCreateProjectId();

      progress.report({ message: 'Asking Mentor API...' });

      try {
        const response = await syncWithMentor(
          {
            projectId,
            type: isFirstSync ? 'full' : 'delta',
            files: filesToSend,
            deleted,
            question: question.trim(),
          },
          apiUrl
        );

        cache.updateCache(allFiles);
        ResponsePanel.show(context.extensionUri, response.answer);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Grogu: ${message}`);
      }
    }
  );
}
