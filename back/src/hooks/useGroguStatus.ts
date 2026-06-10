'use client'

import { useEffect, useState, useCallback } from 'react'

export interface Project {
  projectId: string
  workspaceName: string
  workspacePath: string
  fileCount: number
  updatedAt: string
}

export interface GroguStatus {
  projects: Project[]
  activeProjectId: string | null
  setActiveProjectId: (id: string) => void
  deleteProject: (id: string) => Promise<void>
  refresh: () => void
}

export function useGroguStatus(): GroguStatus {
  const [projects, setProjects] = useState<Project[]>([])
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/context')
      if (!res.ok) return
      const json = (await res.json()) as { projects: Project[] }
      setProjects(json.projects ?? [])
      setActiveProjectId(prev => {
        // Keep selection if it still exists, otherwise pick the most recent
        const ids = new Set((json.projects ?? []).map((p: Project) => p.projectId))
        if (prev && ids.has(prev)) return prev
        return json.projects?.[0]?.projectId ?? null
      })
    } catch {
      /* silently ignore — context is optional */
    }
  }, [])

  useEffect(() => {
    void load()
    // Re-poll every 10s to pick up new syncs from the extension
    const timer = setInterval(() => void load(), 10_000)
    return () => clearInterval(timer)
  }, [load])

  const deleteProject = useCallback(async (id: string) => {
    await fetch(`/api/context?projectId=${encodeURIComponent(id)}`, { method: 'DELETE' })
    setProjects(prev => prev.filter(p => p.projectId !== id))
    setActiveProjectId(prev => {
      if (prev !== id) return prev
      return projects.find(p => p.projectId !== id)?.projectId ?? null
    })
  }, [projects])

  return {
    projects,
    activeProjectId,
    setActiveProjectId,
    deleteProject,
    refresh: () => void load(),
  }
}
