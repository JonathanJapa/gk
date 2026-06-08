import * as vscode from 'vscode';
import { analyzeCommand } from './commands/analyze';

export function activate(context: vscode.ExtensionContext): void {
  const disposable = vscode.commands.registerCommand('grogu.analyze', () =>
    analyzeCommand(context)
  );
  context.subscriptions.push(disposable);
}

export function deactivate(): void {
  // nothing to clean up — webview panel disposes itself
}
