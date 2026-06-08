import { type NextRequest, NextResponse } from "next/server";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const CONTEXT_PATH = join(process.cwd(), "data", "grogu-context.json");

interface GroguContext {
  projectId: string;
  codeContext: string;
  fileCount: number;
  updatedAt: string;
}

function readContext(): GroguContext | null {
  if (!existsSync(CONTEXT_PATH)) return null;
  try {
    return JSON.parse(readFileSync(CONTEXT_PATH, "utf-8")) as GroguContext;
  } catch {
    return null;
  }
}

function writeContext(ctx: GroguContext): void {
  const dir = join(process.cwd(), "data");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(CONTEXT_PATH, JSON.stringify(ctx, null, 2), "utf-8");
}

// GET — front retrieves latest Grogu context
export async function GET(): Promise<NextResponse> {
  const ctx = readContext();
  if (!ctx) {
    return NextResponse.json({ context: null });
  }
  return NextResponse.json({ context: ctx });
}

// POST — Grogu pushes workspace context after analysis
export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: { projectId: string; codeContext: string; fileCount: number };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.projectId || typeof body.codeContext !== "string") {
    return NextResponse.json(
      { error: "projectId and codeContext required" },
      { status: 400 }
    );
  }

  writeContext({
    projectId: body.projectId,
    codeContext: body.codeContext,
    fileCount: body.fileCount ?? 0,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true });
}

// DELETE — clear stored context
export async function DELETE(): Promise<NextResponse> {
  writeContext({ projectId: "", codeContext: "", fileCount: 0, updatedAt: "" });
  return NextResponse.json({ ok: true });
}
