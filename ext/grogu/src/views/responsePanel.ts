import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { marked } from 'marked';

export class ResponsePanel {
  private static instance: ResponsePanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;

  private constructor(extensionUri: vscode.Uri, answer: string) {
    this.extensionUri = extensionUri;
    this.panel = vscode.window.createWebviewPanel(
      'groguResponse',
      'Grogu: Answer',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'resources')],
        retainContextWhenHidden: true,
      }
    );
    this.panel.onDidDispose(() => {
      ResponsePanel.instance = undefined;
    });
    this.render(answer);
  }

  static show(extensionUri: vscode.Uri, answer: string): void {
    if (ResponsePanel.instance) {
      ResponsePanel.instance.render(answer);
      ResponsePanel.instance.panel.reveal(vscode.ViewColumn.Beside, true);
    } else {
      ResponsePanel.instance = new ResponsePanel(extensionUri, answer);
    }
  }

  private render(answer: string): void {
    const htmlContent = marked(answer) as string;
    this.panel.webview.html = this.buildHtml(htmlContent);
  }

  private buildHtml(bodyContent: string): string {
    const webview = this.panel.webview;
    const resourcesPath = vscode.Uri.joinPath(this.extensionUri, 'resources', 'webview');
    const stylesUri = webview.asWebviewUri(vscode.Uri.joinPath(resourcesPath, 'styles.css'));

    const templatePath = path.join(this.extensionUri.fsPath, 'resources', 'webview', 'index.html');
    let template = fs.readFileSync(templatePath, 'utf8');

    template = template
      .replace('{{stylesUri}}', stylesUri.toString())
      .replace('{{content}}', bodyContent);

    return template;
  }
}
