'use client'

import { useState, useRef, type KeyboardEvent } from 'react'

interface ChatInputProps {
  onSend: (content: string) => void
  disabled: boolean
  phase?: string
}

const PLACEHOLDERS: Record<string, string> = {
  briefing: 'Descreva o problema para o ARCHON-01…',
  techbriefing: 'Responda o Empire Forge…',
  design: 'Descreva a arquitetura…',
  build: 'Acompanhe o build…',
  ship: 'Documente a entrega…',
  default: 'Inicie o ciclo imperial…',
}

export default function ChatInput({ onSend, disabled, phase = 'default' }: ChatInputProps) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  const resize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 130) + 'px'
  }

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value)
    resize(e.target)
  }

  const submit = () => {
    if (!value.trim() || disabled) return
    onSend(value)
    setValue('')
    requestAnimationFrame(() => {
      if (ref.current) {
        ref.current.style.height = 'auto'
        ref.current.focus()
      }
    })
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="border-t border-stone-800 bg-stone-950 px-4 py-3">
      <div className="flex items-end gap-3 max-w-3xl mx-auto">
        <textarea
          ref={ref}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={PLACEHOLDERS[phase] ?? PLACEHOLDERS.default}
          rows={1}
          className={[
            'flex-1 resize-none rounded-lg px-4 py-2.5 text-sm',
            'bg-stone-900 border border-stone-700 text-stone-200',
            'placeholder:text-stone-600',
            'focus:outline-none focus:border-emerald-800',
            'transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
          ].join(' ')}
        />
        <button
          onClick={submit}
          disabled={disabled || !value.trim()}
          className={[
            'flex-shrink-0 px-4 py-2.5 rounded-lg text-sm font-medium',
            'bg-emerald-800 text-emerald-100 transition-colors',
            'hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed',
          ].join(' ')}
        >
          Enviar
        </button>
      </div>
    </div>
  )
}
