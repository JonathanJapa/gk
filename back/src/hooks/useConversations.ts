'use client'

import { useState, useCallback } from 'react'
import type { Conversation, Phase } from '@/lib/db/conversations'

export type { Conversation, Phase }

export function useConversations(token: string | null) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  const headers = useCallback((): HeadersInit => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }), [token])

  const load = useCallback(async (projectId?: string | null) => {
    if (!token) return
    const qs = projectId !== undefined ? `?projectId=${encodeURIComponent(projectId ?? 'null')}` : ''
    const res = await fetch(`/api/conversations${qs}`, { headers: headers() })
    if (!res.ok) return
    const data = (await res.json()) as { conversations: Conversation[] }
    setConversations(data.conversations)
  }, [token, headers])

  const create = useCallback(async (projectId: string | null, phase: Phase): Promise<Conversation | null> => {
    if (!token) return null
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ projectId, phase }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { conversation: Conversation }
    setConversations(prev => [data.conversation, ...prev])
    setActiveId(data.conversation.id)
    return data.conversation
  }, [token, headers])

  const update = useCallback(async (id: string, patch: Partial<Omit<Conversation, 'id' | 'userId' | 'createdAt'>>): Promise<Conversation | null> => {
    if (!token) return null
    const res = await fetch(`/api/conversations/${id}`, {
      method: 'PUT',
      headers: headers(),
      body: JSON.stringify(patch),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { conversation: Conversation }
    setConversations(prev => prev.map(c => c.id === id ? data.conversation : c))
    return data.conversation
  }, [token, headers])

  const remove = useCallback(async (id: string) => {
    if (!token) return
    await fetch(`/api/conversations/${id}`, { method: 'DELETE', headers: headers() })
    setConversations(prev => prev.filter(c => c.id !== id))
    setActiveId(prev => prev === id ? null : prev)
  }, [token, headers])

  const active = conversations.find(c => c.id === activeId) ?? null

  return { conversations, activeId, active, setActiveId, load, create, update, remove }
}
