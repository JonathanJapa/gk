import { type NextRequest, NextResponse } from "next/server";
import {
  listStoredContexts,
  readStoredContext,
  writeStoredContext,
  deleteProjectContext,
  parseCodeContext,
} from "@/lib/groguContext";

// GET — list all synced projects
export async function GET(): Promise<NextResponse> {
  // Trigger legacy migration if the new storage is empty
  if (listStoredContexts().length === 0) readStoredContext()
  const all = listStoredContexts()
  const projects = all
    .map(ctx => ({
      projectId: ctx.projectId,
      workspaceName: ctx.workspaceName ?? 'Projeto',
      workspacePath: ctx.workspacePath ?? '',
      fileCount: ctx.fileCount,
      updatedAt: ctx.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  return NextResponse.json({ projects })
}

// POST — Grogu full sync: saves per-project context
export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: {
    projectId: string
    codeContext: string
    fileCount: number
    workspaceName?: string
    workspacePath?: string
  }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  if (!body.projectId || typeof body.codeContext !== "string") {
    return NextResponse.json(
      { error: "projectId and codeContext required" },
      { status: 400 }
    )
  }

  const files = parseCodeContext(body.codeContext)
  writeStoredContext({
    projectId: body.projectId,
    workspaceName: body.workspaceName ?? 'Projeto',
    workspacePath: body.workspacePath ?? '',
    files,
    fileCount: body.fileCount ?? Object.keys(files).length,
    updatedAt: new Date().toISOString(),
    productReportStale: true,
  })

  return NextResponse.json({ ok: true, fileCount: Object.keys(files).length })
}

// DELETE — remove a specific project's context (?projectId=...)
export async function DELETE(req: NextRequest): Promise<NextResponse> {
  const projectId = req.nextUrl.searchParams.get("projectId")
  if (!projectId) {
    return NextResponse.json({ error: "projectId query param required" }, { status: 400 })
  }
  deleteProjectContext(projectId)
  return NextResponse.json({ ok: true })
}
