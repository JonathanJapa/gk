'use client'

import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Conversation } from '@/lib/db/conversations'

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'agora'
  if (mins < 60) return `${mins}m atrás`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h atrás`
  return `${Math.floor(hrs / 24)}d atrás`
}

interface BriefingsTabProps {
  briefings: Conversation[]
  onSelect?: (conv: Conversation) => void
}

export default function BriefingsTab({ briefings, onSelect }: BriefingsTabProps) {
  const [selected, setSelected] = useState<Conversation | null>(null)

  if (briefings.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
        <p className="text-stone-500 text-sm font-mono uppercase tracking-widest mb-3">BRIEFINGS</p>
        <p className="text-stone-400 text-base max-w-sm leading-relaxed">
          Nenhum ProductBrief fechado ainda. Complete uma sessão com o ARCHON-01 para ver o brief aqui.
        </p>
      </div>
    )
  }

  if (selected) {
    return (
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-stone-800 bg-stone-950">
          <button
            onClick={() => setSelected(null)}
            className="text-stone-500 hover:text-stone-300 text-xs font-mono transition-colors"
          >
            ← voltar
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-stone-300 font-mono truncate">{selected.title}</p>
            <p className="text-[10px] text-stone-600 font-mono">{timeAgo(selected.updatedAt)}</p>
          </div>
          {onSelect && (
            <button
              onClick={() => onSelect(selected)}
              className="text-xs font-mono px-3 py-1 rounded bg-amber-900/20 border border-amber-800/40 text-amber-400 hover:bg-amber-900/40 transition-all"
            >
              → Empire Forge
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="max-w-3xl mx-auto md-prose">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {selected.closedBrief ?? ''}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
      <div className="max-w-3xl mx-auto">
        <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest mb-4">
          ProductBriefs fechados — {briefings.length}
        </p>
        <div className="flex flex-col gap-3">
          {briefings.map(b => (
            <div
              key={b.id}
              onClick={() => setSelected(b)}
              className="rounded-lg border border-stone-800 bg-stone-900 px-4 py-3 cursor-pointer hover:border-stone-700 transition-colors group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-stone-200 font-medium truncate group-hover:text-emerald-300 transition-colors">
                    {b.title}
                  </p>
                  <p className="text-[11px] text-stone-600 font-mono mt-0.5">
                    {timeAgo(b.updatedAt)} · {b.messages.length} mensagens
                  </p>
                </div>
                <span className="text-[10px] font-mono text-amber-600 bg-amber-900/10 border border-amber-900/20 px-2 py-0.5 rounded shrink-0 mt-0.5">
                  BRIEF
                </span>
              </div>
              {b.closedBrief && (
                <p className="text-xs text-stone-500 mt-2 line-clamp-2 leading-relaxed">
                  {b.closedBrief.slice(0, 120)}…
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
