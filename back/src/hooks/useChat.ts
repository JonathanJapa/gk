'use client'

import { useState, useCallback, useRef } from 'react'
import type { Conversation } from '@/lib/db/conversations'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  isError?: boolean
}

export type Phase = 'default' | 'briefing' | 'techbriefing' | 'design' | 'build' | 'ship'

let seq = 0
function uid() { return String(++seq) }

interface UseChatOptions {
  token?: string | null
  onConversationUpdate?: (id: string, patch: Partial<Omit<Conversation, 'id' | 'userId' | 'createdAt'>>) => Promise<unknown>
}

export function useChat(opts: UseChatOptions = {}) {
  const [messagesByPhase, setMessagesByPhase] = useState<Partial<Record<Phase, Message[]>>>({})
  const [isStreaming, setIsStreaming] = useState(false)
  const [phase, setPhaseState] = useState<Phase>('briefing')
  const [productBrief, setProductBrief] = useState('')
  const conversationIdRef = useRef<string | null>(null)
  const { token, onConversationUpdate } = opts

  const messages = messagesByPhase[phase] ?? []

  const setConversationId = useCallback((id: string | null) => {
    conversationIdRef.current = id
  }, [])

  // Load messages from a persisted conversation into the current phase
  const loadConversation = useCallback((conv: Conversation) => {
    setPhaseState(conv.phase)
    setMessagesByPhase(prev => ({ ...prev, [conv.phase]: conv.messages as Message[] }))
    setProductBrief(conv.productBrief ?? '')
    conversationIdRef.current = conv.id
  }, [])

  const setPhase = useCallback((newPhase: Phase) => {
    setPhaseState(newPhase)
  }, [])

  const transferToEmpireForge = useCallback((briefContent: string) => {
    setProductBrief(briefContent)
    setPhaseState('techbriefing')
  }, [])

  const clearPhase = useCallback((targetPhase?: Phase) => {
    const p = targetPhase ?? phase
    setMessagesByPhase(prev => ({ ...prev, [p]: [] }))
    if (p === 'techbriefing') setProductBrief('')
    conversationIdRef.current = null
  }, [phase])

  const sendMessage = async (content: string, analyze = false, projectId?: string) => {
    if (!content.trim() || isStreaming) return

    const currentMessages = messagesByPhase[phase] ?? []
    const userMsg: Message = { id: uid(), role: 'user', content: content.trim() }
    const assistantId = uid()
    const assistantMsg: Message = { id: assistantId, role: 'assistant', content: '' }

    const history = [...currentMessages, userMsg]
    setMessagesByPhase(prev => ({ ...prev, [phase]: [...history, assistantMsg] }))
    setIsStreaming(true)

    let finalContent = ''

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: history.map((m) => ({ role: m.role, content: m.content })),
          phase,
          ...(analyze && { analyze: true }),
          ...(projectId && { projectId }),
          ...(phase === 'techbriefing' && productBrief.trim() && { productBrief }),
        }),
      })

      if (!res.ok) {
        const errJson = (await res.json()) as { error?: string; hint?: string; model?: string }
        const text = errJson.hint ?? errJson.error ?? 'Aconteceu um erro desconhecido.'
        const modelInfo = errJson.model ? ` [modelo: ${errJson.model}]` : ''
        setMessagesByPhase(prev => ({
          ...prev,
          [phase]: (prev[phase] ?? []).map(m =>
            m.id === assistantId ? { ...m, content: text + modelInfo, isError: true } : m
          )
        }))
        return
      }

      if (!res.body) throw new Error('Resposta sem corpo.')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })
        finalContent += chunk
        setMessagesByPhase(prev => ({
          ...prev,
          [phase]: (prev[phase] ?? []).map(m =>
            m.id === assistantId ? { ...m, content: m.content + chunk } : m
          )
        }))
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      setMessagesByPhase(prev => ({
        ...prev,
        [phase]: (prev[phase] ?? []).map(m =>
          m.id === assistantId
            ? { ...m, content: `Erro de conexão: ${detail}`, isError: true }
            : m
        )
      }))
      return
    } finally {
      setIsStreaming(false)
    }

    // Persist the conversation after the stream completes
    if (onConversationUpdate && conversationIdRef.current) {
      const allMessages = [...history, { id: assistantId, role: 'assistant' as const, content: finalContent }]
      const title = history.find(m => m.role === 'user')?.content.slice(0, 60) ?? 'Nova conversa'
      void onConversationUpdate(conversationIdRef.current, {
        messages: allMessages,
        title,
        phase,
        productBrief: phase === 'techbriefing' ? productBrief : undefined,
      } as Parameters<typeof onConversationUpdate>[1])
    }
  }

  const analyze = (content: string, projectId?: string) =>
    sendMessage(content, true, projectId)

  return {
    messages,
    isStreaming,
    phase,
    setPhase,
    productBrief,
    setProductBrief,
    sendMessage,
    analyze,
    transferToEmpireForge,
    clearPhase,
    loadConversation,
    setConversationId,
  }
}
