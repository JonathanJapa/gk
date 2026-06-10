'use client'

import { useEffect, useState, useCallback } from 'react'
import ChatWindow from '@/components/ChatWindow'
import ChatInput from '@/components/ChatInput'
import PhaseSelector from '@/components/PhaseSelector'
import LoginPage from '@/components/LoginPage'
import BriefingsTab from '@/components/BriefingsTab'
import { useChat } from '@/hooks/useChat'
import { useAuth } from '@/hooks/useAuth'
import { useConversations } from '@/hooks/useConversations'
import { useGroguStatus, type Project } from '@/hooks/useGroguStatus'
import type { Conversation } from '@/lib/db/conversations'

const ANALYZE_PROMPT =
  'Você recebeu o relatório de produto deste projeto. ' +
  'Mostre que absorveu: quais são as capacidades centrais do negócio, ' +
  'quais domínios de dados estão presentes, e quais lacunas ou riscos de produto você já consegue identificar. ' +
  'Fale em linguagem de negócio — nenhuma menção a tecnologia. ' +
  'Depois convide o engenheiro a trazer o problema que quer briefar hoje.'

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'agora'
  if (mins < 60) return `${mins}m atrás`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h atrás`
  return `${Math.floor(hrs / 24)}d atrás`
}

function ProjectItem({
  project,
  isActive,
  onSelect,
  onDelete,
}: {
  project: Project
  isActive: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  return (
    <div
      onClick={onSelect}
      className={[
        'group relative rounded px-2.5 py-2 cursor-pointer transition-colors text-xs',
        isActive
          ? 'bg-emerald-900/30 border border-emerald-900/60'
          : 'hover:bg-stone-900 border border-transparent',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={['font-mono truncate', isActive ? 'text-emerald-300' : 'text-stone-300'].join(' ')}
          title={project.workspacePath || project.workspaceName}
        >
          {isActive && <span className="text-emerald-500 mr-1">●</span>}
          {project.workspaceName}
        </span>
        <button
          onClick={e => { e.stopPropagation(); onDelete() }}
          title="Remover projeto"
          className="opacity-0 group-hover:opacity-100 text-stone-600 hover:text-red-400 transition-all text-[10px] shrink-0"
        >✕</button>
      </div>
      <div className="text-stone-600 mt-0.5 flex gap-2">
        <span>{project.fileCount} arquivo{project.fileCount !== 1 ? 's' : ''}</span>
        <span>{timeAgo(project.updatedAt)}</span>
      </div>
    </div>
  )
}

function ConversationItem({
  conv,
  isActive,
  onSelect,
  onDelete,
}: {
  conv: Conversation
  isActive: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  return (
    <div
      onClick={onSelect}
      className={[
        'group relative rounded px-2.5 py-2 cursor-pointer transition-colors text-xs',
        isActive
          ? 'bg-stone-800 border border-stone-700'
          : 'hover:bg-stone-900 border border-transparent',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-stone-300 font-mono truncate leading-tight" title={conv.title}>
          {conv.title}
        </span>
        <button
          onClick={e => { e.stopPropagation(); onDelete() }}
          className="opacity-0 group-hover:opacity-100 text-stone-600 hover:text-red-400 transition-all text-[10px] shrink-0 mt-0.5"
        >✕</button>
      </div>
      <div className="text-stone-600 mt-0.5 flex gap-2 items-center">
        {conv.closedBrief && (
          <span className="text-amber-700 text-[9px] font-mono">BRIEF</span>
        )}
        <span>{timeAgo(conv.updatedAt)}</span>
      </div>
    </div>
  )
}

// Detects if ARCHON produced a closed ProductBrief
function isClosedBrief(content: string): boolean {
  const c = content.toLowerCase()
  return (
    c.includes('intenção') &&
    c.includes('escopo') &&
    c.includes('changetype') &&
    (c.includes('viabilidade') || c.includes('gate'))
  )
}

const PHASE_LABELS: Record<string, string> = {
  default: 'Mentoria',
  briefing: 'ARCHON-01',
  techbriefing: 'EMPIRE FORGE',
  design: 'Design',
  build: 'Build',
  ship: 'Ship',
}

type ActiveTab = 'chat' | 'briefings'

export default function Home() {
  const auth = useAuth()
  const convManager = useConversations(auth.user?.token ?? null)
  const grogu = useGroguStatus()
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat')
  const [briefings, setBriefings] = useState<Conversation[]>([])

  const handleConversationUpdate = useCallback(
    async (id: string, patch: Partial<Omit<Conversation, 'id' | 'userId' | 'createdAt'>>) => {
      const updated = await convManager.update(id, patch)
      // If a closedBrief was just detected, mark it
      return updated
    },
    [convManager],
  )

  const {
    messages,
    isStreaming,
    phase,
    setPhase,
    productBrief,
    setProductBrief,
    sendMessage,
    analyze,
    transferToEmpireForge: transferToEF,
    clearPhase,
    loadConversation,
    setConversationId,
  } = useChat({
    token: auth.user?.token,
    onConversationUpdate: handleConversationUpdate,
  })

  const activeProject = grogu.projects.find(p => p.projectId === grogu.activeProjectId)

  // Load conversations for the active project
  useEffect(() => {
    if (!auth.user) return
    void convManager.load(grogu.activeProjectId)
  }, [auth.user, grogu.activeProjectId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load briefings separately (all projects)
  useEffect(() => {
    if (!auth.user) return
    fetch('/api/conversations', {
      headers: { Authorization: `Bearer ${auth.user.token}` },
    })
      .then(r => r.json())
      .then((data: { conversations: Conversation[] }) => {
        setBriefings(data.conversations.filter(c => c.closedBrief !== null))
      })
      .catch(() => {})
  }, [auth.user, convManager.conversations]) // refresh briefings when convs update

  // Create or select a conversation when starting a new chat
  const handleNewConversation = useCallback(async () => {
    clearPhase()
    if (!auth.user) return
    const conv = await convManager.create(grogu.activeProjectId, phase)
    if (conv) setConversationId(conv.id)
  }, [auth.user, clearPhase, convManager, grogu.activeProjectId, phase, setConversationId])

  // Load an existing conversation
  const handleSelectConversation = useCallback((conv: Conversation) => {
    loadConversation(conv)
    convManager.setActiveId(conv.id)
    setActiveTab('chat')
  }, [loadConversation, convManager])

  // Start send — ensure there's a conversation ID
  const handleSend = useCallback(async (content: string) => {
    if (!convManager.activeId && auth.user) {
      const conv = await convManager.create(grogu.activeProjectId, phase)
      if (conv) setConversationId(conv.id)
    }
    await sendMessage(content)
  }, [convManager, auth.user, grogu.activeProjectId, phase, setConversationId, sendMessage])

  const handleAnalyze = useCallback(async () => {
    if (!convManager.activeId && auth.user) {
      const conv = await convManager.create(grogu.activeProjectId, phase)
      if (conv) setConversationId(conv.id)
    }
    analyze(ANALYZE_PROMPT, grogu.activeProjectId ?? undefined)
  }, [convManager, auth.user, grogu.activeProjectId, phase, setConversationId, analyze])

  // Detect closed brief and persist it
  const lastAssistantMsg = phase === 'briefing'
    ? [...messages].reverse().find(m => m.role === 'assistant' && !m.isError)
    : undefined
  const showHandoff = !isStreaming && lastAssistantMsg != null && isClosedBrief(lastAssistantMsg.content)

  const handleTransferToEF = useCallback(async (content: string) => {
    // Mark the current conversation as having a closed brief
    if (convManager.activeId && auth.user) {
      void convManager.update(convManager.activeId, { closedBrief: content })
    }
    transferToEF(content)
    // Create a new techbriefing conversation
    if (auth.user) {
      const conv = await convManager.create(grogu.activeProjectId, 'techbriefing')
      if (conv) setConversationId(conv.id)
    }
  }, [convManager, auth.user, grogu.activeProjectId, transferToEF, setConversationId])

  const briefIsLocked = phase === 'techbriefing' && messages.length > 0

  // Show loading indicator while validating token
  if (auth.loading) {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center">
        <p className="text-stone-600 text-sm font-mono">Carregando…</p>
      </div>
    )
  }

  // Show login page if not authenticated
  if (!auth.user) {
    return <LoginPage onLogin={auth.login} onRegister={auth.register} />
  }

  return (
    <div className="flex h-full bg-stone-950 text-stone-200">
      {/* Sidebar */}
      <aside className="hidden md:flex flex-col w-60 flex-shrink-0 bg-stone-950 border-r border-stone-800 overflow-y-auto">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-stone-800">
          <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest mb-0.5">
            {phase === 'techbriefing' ? 'construção' : 'mentor'}
          </p>
          <div className="flex items-center justify-between">
            <h1 className="text-stone-200 text-base font-semibold tracking-wide">
              {PHASE_LABELS[phase] ?? phase}
            </h1>
            <button
              onClick={() => void auth.logout()}
              title={`Sair (${auth.user.username})`}
              className="text-[10px] font-mono text-stone-600 hover:text-stone-400 transition-colors"
            >
              {auth.user.username} ✕
            </button>
          </div>
        </div>

        <div className="px-4 py-3 flex flex-col gap-5 flex-1">
          <PhaseSelector phase={phase} onChange={setPhase} />

          {/* Tab switcher */}
          <div className="flex gap-1 text-[10px] font-mono">
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-2.5 py-1 rounded transition-colors ${activeTab === 'chat' ? 'bg-stone-800 text-stone-200' : 'text-stone-500 hover:text-stone-300'}`}
            >
              Chat
            </button>
            <button
              onClick={() => setActiveTab('briefings')}
              className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${activeTab === 'briefings' ? 'bg-stone-800 text-stone-200' : 'text-stone-500 hover:text-stone-300'}`}
            >
              Briefings
              {briefings.length > 0 && (
                <span className="bg-amber-900/40 text-amber-500 rounded px-1">{briefings.length}</span>
              )}
            </button>
          </div>

          {/* ProductBrief textarea — Empire Forge only */}
          {phase === 'techbriefing' && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest">ProductBrief</p>
                {briefIsLocked && (
                  <button
                    onClick={() => clearPhase('techbriefing')}
                    className="text-[10px] text-stone-600 hover:text-amber-400 font-mono transition-colors"
                  >
                    novo
                  </button>
                )}
              </div>
              <textarea
                value={productBrief}
                onChange={e => setProductBrief(e.target.value)}
                disabled={briefIsLocked}
                placeholder="Cole o ProductBrief do ARCHON-01… ou use o botão → Empire Forge na conversa."
                rows={8}
                className={[
                  'text-xs rounded px-2 py-1.5 resize-none leading-relaxed',
                  'bg-stone-900 border border-stone-700 text-stone-300 font-mono',
                  'placeholder:text-stone-600',
                  'focus:outline-none focus:border-amber-700',
                  briefIsLocked ? 'opacity-40 cursor-not-allowed' : '',
                ].join(' ')}
              />
              {briefIsLocked
                ? <p className="text-[10px] text-stone-600 font-mono">Brief ativo — clique "novo" para reiniciar</p>
                : productBrief.trim()
                ? <p className="text-[10px] text-emerald-700 font-mono">Brief carregado ✓</p>
                : null
              }
            </div>
          )}

          {/* Conversations list */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest">Conversas</p>
              <button
                onClick={() => void handleNewConversation()}
                disabled={isStreaming}
                className="text-[10px] font-mono text-stone-600 hover:text-emerald-400 transition-colors"
              >
                + nova
              </button>
            </div>
            {convManager.conversations.length === 0 ? (
              <p className="text-[10px] text-stone-600 font-mono leading-relaxed">
                Nenhuma conversa. Clique em "+ nova" para começar.
              </p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {convManager.conversations.map(conv => (
                  <ConversationItem
                    key={conv.id}
                    conv={conv}
                    isActive={conv.id === convManager.activeId}
                    onSelect={() => handleSelectConversation(conv)}
                    onDelete={() => void convManager.remove(conv.id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Projects */}
          <div className="flex flex-col gap-1.5">
            <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest">Projetos</p>
            {grogu.projects.length === 0 ? (
              <p className="text-[10px] text-stone-600 font-mono leading-relaxed">
                Nenhum projeto. Use o Grogu no VS Code.
              </p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {grogu.projects.map(project => (
                  <ProjectItem
                    key={project.projectId}
                    project={project}
                    isActive={project.projectId === grogu.activeProjectId}
                    onSelect={() => grogu.setActiveProjectId(project.projectId)}
                    onDelete={() => void grogu.deleteProject(project.projectId)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Bottom actions */}
          <div className="flex flex-col gap-2 mt-auto pb-4">
            <button
              onClick={handleAnalyze}
              disabled={isStreaming || !activeProject}
              title={!activeProject ? 'Selecione um projeto para analisar' : `Analisar ${activeProject.workspaceName}`}
              className={[
                'w-full text-left text-sm px-3 py-2 rounded transition-colors',
                activeProject && !isStreaming
                  ? 'bg-emerald-900/30 text-emerald-300 hover:bg-emerald-900/50 border border-emerald-900/60'
                  : 'bg-stone-900 text-stone-600 border border-stone-800 cursor-not-allowed',
              ].join(' ')}
            >
              {activeProject ? `Analisar ${activeProject.workspaceName}` : 'Analisar projeto'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Mobile header */}
        <header className="flex md:hidden items-center justify-between px-4 py-3 border-b border-stone-800">
          <h1 className="text-stone-200 text-sm font-semibold">{PHASE_LABELS[phase] ?? phase}</h1>
          <PhaseSelector phase={phase} onChange={setPhase} compact />
        </header>

        {activeTab === 'briefings' ? (
          <BriefingsTab
            briefings={briefings}
            onSelect={conv => {
              transferToEF(conv.closedBrief!)
              setActiveTab('chat')
            }}
          />
        ) : (
          <>
            <ChatWindow messages={messages} isStreaming={isStreaming} phase={phase} />

            {/* Handoff button — only when ARCHON produced a closed brief */}
            {showHandoff && (
              <div className="border-t border-stone-800/50 bg-stone-950 px-4 py-2 flex justify-center">
                <button
                  onClick={() => void handleTransferToEF(lastAssistantMsg.content)}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono
                    bg-amber-900/20 border border-amber-800/40 text-amber-400
                    hover:bg-amber-900/40 hover:border-amber-700/60 transition-all"
                >
                  Enviar para o Empire Forge →
                </button>
              </div>
            )}

            <ChatInput onSend={handleSend} disabled={isStreaming} phase={phase} />
          </>
        )}
      </div>
    </div>
  )
}
