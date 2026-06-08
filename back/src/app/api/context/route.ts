import { type NextRequest, NextResponse } from "next/server";
import {
  readGroguContext,
  readStoredContext,
  writeStoredContext,
  parseCodeContext,
} from "@/lib/groguContext";

// GET — front retrieves Grogu context metadata (badge) + codeContext for legacy callers
export async function GET(): Promise<NextResponse> {
  const ctx = readGroguContext();
  if (!ctx) return NextResponse.json({ context: null });
  return NextResponse.json({
    context: {
      projectId: ctx.projectId,
      fileCount: ctx.fileCount,
      updatedAt: ctx.updatedAt,
      codeContext: ctx.codeContext,
    },
  });
}

// POST — Grogu full sync: replaces all stored files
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

  const files = parseCodeContext(body.codeContext);
  writeStoredContext({
    projectId: body.projectId,
    files,
    fileCount: body.fileCount ?? Object.keys(files).length,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, fileCount: Object.keys(files).length });
}

// DELETE — clear stored context
export async function DELETE(): Promise<NextResponse> {
  const existing = readStoredContext();
  if (existing) {
    writeStoredContext({ projectId: "", files: {}, fileCount: 0, updatedAt: "" });
  }
  return NextResponse.json({ ok: true });
}
