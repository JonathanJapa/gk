import * as vscode from 'vscode';
import { analyzeCommand } from './commands/analyze';
import { startContextSync, syncNow } from './services/contextSync';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('grogu.analyze', () => analyzeCommand(context)),
    vscode.commands.registerCommand('grogu.sync', () => syncNow(context)),
  );

  startContextSync(context);
}

export function deactivate(): void {
  // nothing to clean up — webview panel and watcher dispose themselves
}
