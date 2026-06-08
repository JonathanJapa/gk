'use client'

import { useState } from 'react'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  isError?: boolean
}

type Phase = 'default' | 'briefing' | 'design' | 'build' | 'ship'

let seq = 0
function uid() {
  return String(++seq)
}

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [phase, setPhase] = useState<Phase>('default')

  const sendMessage = async (content: string) => {
    if (!content.trim() || isStreaming) return

    const userMsg: Message = { id: uid(), role: 'user', content: content.trim() }
    const assistantId = uid()
    const assistantMsg: Message = { id: assistantId, role: 'assistant', content: '' }

    const history = [...messages, userMsg]
    setMessages([...history, assistantMsg])
    setIsStreaming(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history.map((m) => ({ role: m.role, content: m.content })),
          phase,
        }),
      })

      if (!res.ok) {
        const errJson = (await res.json()) as { error?: string; hint?: string }
        const text = errJson.hint ?? errJson.error ?? 'Aconteceu um erro desconhecido.'
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: text, isError: true } : m))
        )
        return
      }

      if (!res.body) throw new Error('Resposta sem corpo.')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + chunk } : m
          )
        )
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `Falhar a conexão, ela fez: ${detail}`, isError: true }
            : m
        )
      )
    } finally {
      setIsStreaming(false)
    }
  }

  return { messages, isStreaming, phase, setPhase, sendMessage }
}
