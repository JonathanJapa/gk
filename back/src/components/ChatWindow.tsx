'use client'

import { useEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Message } from '@/hooks/useChat'

interface ChatWindowProps {
  messages: Message[]
  isStreaming: boolean
  phase?: string
}

const EMPTY_LABELS: Record<string, { title: string; subtitle: string }> = {
  briefing: { title: 'ARCHON-01 · Ω', subtitle: 'Briefing de produto. Descreva o problema que quer resolver.' },
  techbriefing: { title: 'EMPIRE FORGE', subtitle: 'Cole o ProductBrief do ARCHON e inicie o briefing técnico.' },
  design: { title: 'DESIGN', subtitle: 'Arquitetura e especificação técnica.' },
  build: { title: 'BUILD', subtitle: 'Implementação guiada.' },
  ship: { title: 'SHIP', subtitle: 'Entrega e lições aprendidas.' },
  default: { title: 'ARCHON-01 · Ω', subtitle: 'Sistema online. Contexto aguardando. Inicie o ciclo.' },
}

export default function ChatWindow({ messages, isStreaming, phase = 'default' }: ChatWindowProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  if (messages.length === 0) {
    const label = EMPTY_LABELS[phase] ?? EMPTY_LABELS.default
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
        <p className="text-stone-500 text-sm font-mono uppercase tracking-widest mb-3">
          {label.title}
        </p>
        <p className="text-stone-400 text-base max-w-sm leading-relaxed">
          {label.subtitle}
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {messages.map((msg, i) => {
          const isUser = msg.role === 'user'
          const isLast = i === messages.length - 1

          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              {!isUser && (
                <span className="mr-2 mt-0.5 text-[10px] font-mono text-stone-500 uppercase tracking-widest select-none w-10 flex-shrink-0 pt-1">
                  Ω
                </span>
              )}

              <div
                className={[
                  'max-w-[75%] rounded-xl px-4 py-3 text-sm leading-relaxed',
                  isUser
                    ? 'bg-stone-800 text-stone-200 rounded-br-sm'
                    : msg.isError
                    ? 'bg-stone-900 border border-red-900/50 text-red-400'
                    : 'bg-stone-900 border border-stone-800 text-stone-300 rounded-bl-sm',
                ].join(' ')}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <div className="md-prose">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.content}
                    </ReactMarkdown>
                    {isStreaming && isLast && (
                      <span className="inline-block w-0.5 h-4 bg-emerald-500 animate-blink align-middle ml-0.5" />
                    )}
                  </div>
                )}
              </div>

              {isUser && (
                <span className="ml-2 mt-0.5 text-[10px] font-mono text-stone-500 uppercase tracking-widest select-none w-10 flex-shrink-0 pt-1 text-right">
                  você
                </span>
              )}
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
