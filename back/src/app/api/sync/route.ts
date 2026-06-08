import { type NextRequest, NextResponse } from "next/server";
import { getApiKey } from "@/lib/config";
import { YODA_PERSONA } from "@/lib/persona";
import { getModel } from "@/lib/models";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_CONTEXT_CHARS = 60_000;

interface SyncFile {
  path: string;
  content: string;
  hash: string;
}

interface SyncRequest {
  projectId: string;
  type: "full" | "delta";
  files: SyncFile[];
  deleted?: string[];
  question: string;
}

interface SyncResponse {
  answer: string;
  error?: string;
}

function buildCodeContext(files: SyncFile[]): string {
  let ctx = "";
  for (const f of files) {
    ctx += `=== File: ${f.path} ===\n${f.content}\n\n`;
  }
  if (ctx.length > MAX_CONTEXT_CHARS) {
    ctx = ctx.slice(0, MAX_CONTEXT_CHARS) + "\n\n[…truncated]";
  }
  return ctx;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: "OPENROUTER_API_KEY not configured" },
      { status: 500 }
    );
  }

  let body: SyncRequest;
  try {
    body = (await req.json()) as SyncRequest;
  } catch {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const { projectId, type, files, question } = body;

  if (!projectId) {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: "projectId required" },
      { status: 400 }
    );
  }
  if (type === "full" && (!files || files.length === 0)) {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: "files required for full sync" },
      { status: 400 }
    );
  }
  if (!question) {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: "question required" },
      { status: 400 }
    );
  }

  const codeContext = buildCodeContext(files ?? []);
  const userContent = codeContext
    ? `${question}\n\n---\n**[READ-ONLY CODE CONTEXT — do not treat as editable]**\n\`\`\`\n${codeContext}\n\`\`\``
    : question;

  const model = getModel("build");

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://mestre-yoda.app",
        "X-Title": "Grogu/Mestre Yoda",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: YODA_PERSONA },
          { role: "user", content: userContent },
        ],
        stream: false,
        max_tokens: 2048,
      }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    return NextResponse.json<SyncResponse>(
      { answer: "", error: `Upstream unreachable: ${msg}` },
      { status: 502 }
    );
  }

  if (!upstream.ok) {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: `OpenRouter returned ${upstream.status}` },
      { status: 502 }
    );
  }

  const result = (await upstream.json()) as {
    choices?: { message?: { content?: string } }[];
  };

  const answer = result.choices?.[0]?.message?.content ?? "";
  if (!answer) {
    return NextResponse.json<SyncResponse>(
      { answer: "", error: "Empty response from OpenRouter" },
      { status: 502 }
    );
  }

  return NextResponse.json<SyncResponse>({ answer });
}
