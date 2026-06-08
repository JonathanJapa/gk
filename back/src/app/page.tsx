'use client'

import ChatWindow from '@/components/ChatWindow'
import ChatInput from '@/components/ChatInput'
import PhaseSelector from '@/components/PhaseSelector'
import { useChat } from '@/hooks/useChat'

export default function Home() {
  const { messages, isStreaming, phase, setPhase, sendMessage } = useChat()

  return (
    <div className="flex h-full bg-stone-950 text-stone-200">
      <aside className="hidden md:flex flex-col w-52 flex-shrink-0 bg-stone-950 border-r border-stone-800 p-5 gap-8">
        <div>
          <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest mb-0.5">
            mentor
          </p>
          <h1 className="text-stone-200 text-base font-semibold tracking-wide">
            Mestre Yoda
          </h1>
        </div>

        <PhaseSelector phase={phase} onChange={setPhase} />
      </aside>

      <div className="flex flex-col flex-1 min-w-0">
        <header className="flex md:hidden items-center justify-between px-4 py-3 border-b border-stone-800">
          <h1 className="text-stone-200 text-sm font-semibold">Mestre Yoda</h1>
          <PhaseSelector phase={phase} onChange={setPhase} compact />
        </header>

        <ChatWindow messages={messages} isStreaming={isStreaming} />
        <ChatInput onSend={sendMessage} disabled={isStreaming} />
      </div>
    </div>
  )
}
