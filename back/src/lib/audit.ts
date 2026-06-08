import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const AUDIT_FILE = path.join(process.cwd(), "data", "audit.jsonl");

interface AuditInput {
  phase?: string;
  model: string;
  inputSize: number;
  codeContextSize: number;
}

interface AuditEntry extends AuditInput {
  requestId: string;
  timestamp: string;
}

export async function appendAudit(input: AuditInput): Promise<string> {
  const requestId = crypto.randomUUID();
  const entry: AuditEntry = {
    requestId,
    timestamp: new Date().toISOString(),
    phase: input.phase,
    model: input.model,
    inputSize: input.inputSize,
    codeContextSize: input.codeContextSize,
  };

  try {
    await fs.mkdir(path.dirname(AUDIT_FILE), { recursive: true });
    await fs.appendFile(AUDIT_FILE, JSON.stringify(entry) + "\n", "utf-8");
  } catch {
    // Audit failures must never break the chat response
  }

  return requestId;
}
