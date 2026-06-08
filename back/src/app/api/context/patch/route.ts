import { type NextRequest, NextResponse } from "next/server";
import { readStoredContext, writeStoredContext } from "@/lib/groguContext";

interface PatchRequest {
  projectId: string;
  files: { path: string; content: string }[];
  deletedPaths?: string[];
}

// POST /api/context/patch — delta sync: merge only changed/added/deleted files
export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: PatchRequest;
  try {
    body = (await req.json()) as PatchRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.projectId || !Array.isArray(body.files)) {
    return NextResponse.json(
      { error: "projectId and files[] required" },
      { status: 400 }
    );
  }

  const existing = readStoredContext();
  // Start from existing files only if same project — otherwise reset
  const base = existing?.projectId === body.projectId ? { ...existing.files } : {};

  for (const { path, content } of body.files) {
    base[path] = content;
  }
  for (const path of body.deletedPaths ?? []) {
    delete base[path];
  }

  writeStoredContext({
    projectId: body.projectId,
    files: base,
    fileCount: Object.keys(base).length,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({
    ok: true,
    fileCount: Object.keys(base).length,
    added: body.files.length,
    deleted: body.deletedPaths?.length ?? 0,
  });
}
