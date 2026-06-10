import { readFileSync } from "fs";
import { join } from "path";

interface KBEntry {
  id: string;
  file: string;
  triggers: string[];
}

// Registry: add a new KB = add one entry here + create the markdown file.
// No other code needs to change.
const KB_INDEX: KBEntry[] = [
  {
    id: "orquestracao-agentes-llm",
    file: "kb/orquestracao-agentes-llm.md",
    triggers: [
      "routing",
      "roteamento",
      "tool-call",
      "handoff",
      "orquestração",
      "orchestrat",
      "multi-agent",
      "agente especialista",
      "camada de especialist",
    ],
  },
  {
    id: "persistencia-json-nodejs",
    file: "kb/persistencia-json-nodejs.md",
    triggers: [
      "json",
      ".json",
      "arquivo de dados",
      "persist",
      "salva",
      "grava",
      "append",
      "historico.json",
      "subscriptions.json",
      "dados.json",
      "sqlite",
      "concorrência",
      "concorrent",
      "race condition",
      "writeFile",
      "fs.write",
      "armazenar",
      "armazenamento",
    ],
  },
];

export function loadMatchingKBs(searchText: string): string {
  const lower = searchText.toLowerCase();
  const sections: string[] = [];

  for (const entry of KB_INDEX) {
    const matched = entry.triggers.some((t) => lower.includes(t.toLowerCase()));
    if (!matched) continue;

    try {
      const content = readFileSync(
        join(process.cwd(), entry.file),
        "utf-8"
      );
      sections.push(content);
    } catch {
      // KB file missing — skip silently, never break the request
    }
  }

  return sections.join("\n\n---\n\n");
}
